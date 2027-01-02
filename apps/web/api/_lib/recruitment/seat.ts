/**
 * The candidate's exam runner: which action goes where, what the page shows, checking in and calling an Asisten.
 * Everyone here is signed in with an oprec account, and every action takes the seat from that session (NIM to
 * candidate to seat), never from the request, so a seat can only ever reach its own draw and answers.
 *
 * GET  test          the room, the seat, tonight's plan and, while a part runs for this seat,
 *                    its questions as toView made them (no key) and its answers
 * GET  test-ticket   a relay ticket for the seat's socket
 * POST test-checkin  { step: fullscreen | connection | name, tab, info? }
 * POST test-help     {}   Panggil Asisten: one line in the room log, once a minute
 * POST test-answer, test-bonus, test-submit   seat-answers.ts
 * POST test-strike, test-warning              seat-strikes.ts
 *
 * The room's rules stay in src/lib/recruitment/exam/room.ts (answerOpen, seatLeft, normalize): these files read
 * rows and ask them, they never restate a timer.
 */
// ===== Imports =====

import { and, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { getDb, type Db } from "../../../src/lib/db.js";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { acakId } from "../../../src/lib/live/tickets.js";
import { toView } from "../../../src/lib/recruitment/exam/formats.js";
import { seatHotspotId } from "../../../src/lib/recruitment/exam/hotspot.js";
import {
    roomPublic,
    ruangUjian,
    tandaTiketUjian,
    UJIAN_TIKET_DETIK,
} from "../../../src/lib/recruitment/exam/room-relay.js";
import type { SeatCheckin } from "../../../src/lib/recruitment/exam/room-types.js";
import { normalize, seatLeft } from "../../../src/lib/recruitment/exam/room.js";
import type {
    PartView,
    PlanPart,
    QuestionView,
    RoomInfo,
    TestView,
} from "../../../src/lib/recruitment/exam/seat-types.js";
import type { ExamConfig, PartKey, Phase1Part, RoomState } from "../../../src/lib/recruitment/exam/types.js";
import {
    recAnswer,
    recCandidate,
    recExamLog,
    recExamSeat,
    recQuestion,
    recSeatWarning,
    recSlot,
    type RecExamRoomRow,
    type RecExamSeatRow,
} from "../../../src/lib/schema.js";
import { ruangEnv } from "../pc/pc-console.js";
import { alamatRuang } from "../shared/broadcast-bridge.js";
import { jsonBody, noStore, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { wajibEdisi } from "./data.js";
import { judgeSiap } from "./livecode-room.js";
import { antreUjian, muatConfig } from "./room-common.js";
import { jawab, kumpulkan, mintaBonus, tulisDraw } from "./seat-answers.js";
import { asQuestion } from "./bank-common.js";
import { muatKursiSendiri, num, selfOf, TAB_RE, tolakKursi, type Konteks } from "./seat-common.js";
import { kejadian, lihatPeringatan } from "./seat-strikes.js";
import { poinKursi } from "./violations.js";

// ===== Constants =====

const PANGGIL_JEDA_MS = 60_000;

// ===== Helpers =====

const minutesOf = (c: ExamConfig, p: PartKey) => (p === "livecode" ? c.livecode.minutes : c.parts[p].minutes);

function planOf(config: ExamConfig): PlanPart[] {
    return config.order.map((key) => ({
        key,
        minutes: minutesOf(config, key),
        count:
            key === "livecode"
                ? Object.values(config.livecode.draw).reduce((a, n) => a + n, 0)
                : config.parts[key].shown,
    }));
}

async function infoOf(db: Db, room: RecExamRoomRow): Promise<RoomInfo> {
    let startsAt: string | null = null;
    let endsAt: string | null = null;
    if (room.slotId !== null) {
        const [sl] = await db.select().from(recSlot).where(eq(recSlot.id, room.slotId)).limit(1);
        if (sl) {
            startsAt = sl.startsAt.toISOString();
            endsAt = sl.endsAt.toISOString();
        }
    }
    return { id: room.id, title: room.title, rehearsal: room.rehearsal, startsAt, endsAt };
}

/**
 * The part the seat is working now, with its draw written the first time and
 * only while this seat still has time, or null:
 * no part running, handed in, time over, or started in another room.
 */
async function bagianKerja(
    db: Db,
    edisiId: number,
    seat: RecExamSeatRow,
    room: RecExamRoomRow,
    state: RoomState,
    config: ExamConfig,
    now: number,
): Promise<PartView | null> {
    const key = state.cur;
    if (state.stage !== "parts" || !key || key === "livecode") return null;
    const run = state.runs[key];
    if (!run || run.state === "ended" || seat.done[key] != null) return null;
    const draw = seat.draw[key];
    if (draw && draw.room !== seat.roomId) return null;
    if (seatLeft(run, seat.id, now) <= 0) return null;
    const entry = draw ?? (await tulisDraw(db, edisiId, seat, room, key, config, now));
    if (!entry) return null;
    const all = [...entry.items, ...(entry.bonus ?? [])];
    const ids = all.map((i) => i.q);
    const rows = ids.length ? await db.select().from(recQuestion).where(inArray(recQuestion.id, ids)) : [];
    const byId = new Map(rows.map((r) => [r.id, r]));
    const baseIds = new Set(entry.items.map((i) => i.q));
    const items: QuestionView[] = all.map((it) => {
        const r = byId.get(it.q);
        const voided = !r || r.voidedAt !== null;
        return {
            q: it.q,
            lang: it.lang,
            voided,
            ...(baseIds.has(it.q) ? {} : { bonus: true }),
            view: voided ? null : toView(asQuestion(r), it.perm),
        };
    });
    const ans = await db
        .select({ q: recAnswer.questionId, value: recAnswer.value, rev: recAnswer.rev })
        .from(recAnswer)
        .where(and(eq(recAnswer.seatId, seat.id), eq(recAnswer.part, key)));
    const answers: PartView["answers"] = {};
    for (const a of ans) answers[a.q] = { value: a.value, rev: a.rev };
    const minLeftMs = config.parts[key].bonusMin * 60_000;
    const taken = !!entry.bonus;
    let count = 0;
    if (minLeftMs > 0 && !taken) {
        const rest = await db
            .select({ id: recQuestion.id })
            .from(recQuestion)
            .where(
                and(
                    eq(recQuestion.editionId, edisiId),
                    eq(recQuestion.part, key),
                    eq(recQuestion.status, "ready"),
                    isNull(recQuestion.voidedAt),
                ),
            );
        count = rest.filter((x) => !baseIds.has(x.id)).length;
    }
    return {
        key,
        items,
        bonus: { count, taken, quoted: !!entry.lockedAt, minLeftMs, ...config.bonus },
        answers,
    };
}

// ===== Handlers =====

export async function handleSeat(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const aksi = String(req.query.aksi ?? "");
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const [cand] = await db
        .select({ id: recCandidate.id })
        .from(recCandidate)
        .where(and(eq(recCandidate.editionId, edisi.id), eq(recCandidate.nim, s.nim)))
        .limit(1);
    if (!cand) return void tolakKursi(res, "bukan_peserta");
    const { seat, room } = await muatKursiSendiri(db, edisi.id, cand.id);
    const k: Konteks = { req, res, s, db, edisiId: edisi.id, cand, seat, room };
    switch (aksi) {
        case "test":
            return bacaTes(k);
        case "test-ticket":
            return tiket(k);
        case "test-checkin":
            return masuk(k);
        case "test-answer":
            return jawab(k);
        case "test-strike":
            return kejadian(k);
        case "test-bonus":
            return mintaBonus(k);
        case "test-submit":
            return kumpulkan(k);
        case "test-warning":
            return lihatPeringatan(k);
        case "test-help":
            return panggilAsisten(k);
    }
    return void tolak(res, "aksi_tidak_dikenal", 404);
}

async function bacaTes(k: Konteks) {
    const { res, db, edisiId, seat, room, s } = k;
    noStore(res);
    const now = Date.now();
    const base = { ok: true as const, now, me: { nim: s.nim, nama: s.nama } };
    if (!room) {
        const v: TestView = {
            ...base,
            room: null,
            info: null,
            seat: null,
            plan: [],
            jam: null,
            part: null,
            hotspot: null,
            closedElsewhere: [],
            judge: false,
            violation: null,
            warnings: [],
        };
        return void res.status(200).json(v);
    }
    const config = await muatConfig(db, edisiId);
    const state = normalize(room.state, now);
    const self = seat ? selfOf(seat, state) : null;
    let part: PartView | null = null;
    let closedElsewhere: Phase1Part[] = [];
    if (seat && self?.checkedIn) {
        closedElsewhere = (Object.entries(self.started) as [Phase1Part, number][])
            .filter(([, r]) => r !== seat.roomId)
            .map(([p]) => p);
        part = await bagianKerja(db, edisiId, seat, room, state, config, now);
    }
    const mine = room.hotspots.find((h) => seat && h.id === seatHotspotId(seat.id));
    const v: TestView = {
        ...base,
        room: roomPublic(state, now),
        info: await infoOf(db, room),
        seat: self,
        plan: planOf(config),
        jam: config.jam,
        part,
        hotspot: mine ? { ssid: mine.ssid } : null,
        closedElsewhere,
        judge: await judgeSiap(db, now),
        violation: null,
        warnings: [],
    };
    if (seat && state.cur && (state.stage === "parts" || state.stage === "spin")) {
        const rules = config.violations;
        const t = await poinKursi(db, seat.id, state.cur, seat.strikeOverflow?.[state.cur] ?? 0, rules);
        v.violation = {
            part: state.cur,
            ...t,
            rule: { free: rules.free, step: rules.step, max: rules.max, warnAt: rules.warnAt },
        };
    }
    if (seat) {
        const w = await db
            .select({
                id: recSeatWarning.id,
                part: recSeatWarning.part,
                source: recSeatWarning.source,
                level: recSeatWarning.level,
                points: recSeatWarning.points,
                cut: recSeatWarning.cut,
                text: recSeatWarning.text,
            })
            .from(recSeatWarning)
            .where(and(eq(recSeatWarning.seatId, seat.id), isNull(recSeatWarning.seenAt)))
            .orderBy(recSeatWarning.at);
        v.warnings = w;
    }
    res.status(200).json(v);
}

async function tiket({ req, res, s, seat, room }: Konteks) {
    noStore(res);
    if (!seat || !room) return void tolakKursi(res, "belum_masuk");
    const env = ruangEnv();
    if (!env) return void res.status(200).json({ ok: false, kode: "relay_belum_diatur" });
    const ruang = ruangUjian(room.id);
    const t = await tandaTiketUjian(
        {
            v: 1,
            p: "ujian",
            r: ruang,
            peran: "kursi",
            s: seat.id,
            u: s.nim,
            exp: Math.floor(Date.now() / 1000) + UJIAN_TIKET_DETIK,
            n: acakId(),
        },
        env.secret,
    );
    const url = alamatRuang(req, "ujian", ruang, env.relay, req.query.lama === "1");
    if (!url) return void res.status(200).json({ ok: false, kode: "relay_belum_diatur" });
    res.status(200).json({ ok: true, url, tiket: t });
}

async function masuk(k: Konteks) {
    const { req, res, db, edisiId, cand, room } = k;
    const b = jsonBody(req);
    const step = b.step;
    if (step !== "fullscreen" && step !== "connection" && step !== "name")
        return void tolakKursi(res, "data_salah", { field: "step" });
    if (typeof b.tab !== "string" || !TAB_RE.test(b.tab)) return void tolakKursi(res, "data_salah", { field: "tab" });
    if (!room) return void tolakKursi(res, "ruang_belum_dibuka");
    const now = Date.now();
    const stage = normalize(room.state, now).stage;
    if (stage === "setup") return void tolakKursi(res, "ruang_belum_dibuka");
    if (stage === "finished") return void tolakKursi(res, "ruang_selesai");

    let seat = k.seat;
    if (!seat) {
        // The first step makes the seat, in the room of the candidate's slot.
        await db
            .insert(recExamSeat)
            .values({
                editionId: edisiId,
                roomId: room.id,
                candidateId: cand.id,
                rehearsal: room.rehearsal,
            })
            .onConflictDoNothing();
        [seat = null] = await db
            .select()
            .from(recExamSeat)
            .where(
                and(
                    eq(recExamSeat.editionId, edisiId),
                    eq(recExamSeat.candidateId, cand.id),
                    eq(recExamSeat.rehearsal, room.rehearsal),
                ),
            )
            .limit(1);
        if (!seat) return void tolakKursi(res, "bukan_peserta");
    }
    if (step === "name" && !(seat.checkin.fullscreen && seat.checkin.connection))
        return void tolakKursi(res, "langkah_belum");

    const patch: SeatCheckin =
        step === "fullscreen"
            ? { fullscreen: now }
            : step === "name"
              ? { name: now }
              : {
                    connection: {
                        at: now,
                        rttMs: num((b.info as Record<string, unknown> | undefined)?.rttMs),
                        offsetMs: num((b.info as Record<string, unknown> | undefined)?.offsetMs),
                        chromium:
                            typeof (b.info as Record<string, unknown> | undefined)?.chromium === "boolean"
                                ? ((b.info as Record<string, unknown>).chromium as boolean)
                                : undefined,
                    },
                };
    const [upd] = await db
        .update(recExamSeat)
        .set({
            checkin: sql`${recExamSeat.checkin} || ${JSON.stringify(patch)}::jsonb`,
            tab: b.tab,
            tabAt: new Date(now),
            lastSeenAt: new Date(now),
        })
        .where(eq(recExamSeat.id, seat.id))
        .returning();
    const after = upd ?? seat;
    antreUjian(res, after.roomId, [{ j: "kursi", s: after.id, d: { seq: room.state.seq, checkin: after.checkin } }]);
    res.status(200).json({ ok: true, seat: selfOf(after, normalize(room.state, now)) });
}

/** `test-help`: the CaAs asks for an Asisten, before or after the check-in. The log keeps the id, not the name. */
async function panggilAsisten({ res, db, cand, room }: Konteks) {
    const stage = room?.state.stage;
    if (!room || stage === "setup") return void tolakKursi(res, "ruang_belum_dibuka");
    if (stage === "finished") return void tolakKursi(res, "ruang_selesai");
    const now = Date.now();
    // Once a minute, but a call after somebody came is a new one.
    const [akhir] = await db
        .select({ act: recExamLog.act })
        .from(recExamLog)
        .where(
            and(
                eq(recExamLog.roomId, room.id),
                inArray(recExamLog.act, ["panggil", "datang"]),
                gt(recExamLog.at, new Date(now - PANGGIL_JEDA_MS)),
                sql`${recExamLog.params}->>'candidateId' = ${String(cand.id)}`,
            ),
        )
        .orderBy(desc(recExamLog.at), desc(recExamLog.id))
        .limit(1);
    const baru = akhir?.act !== "panggil";
    if (baru) {
        await db.insert(recExamLog).values({
            roomId: room.id,
            at: new Date(now),
            who: "caas",
            act: "panggil",
            params: { candidateId: cand.id },
        });
        antreUjian(res, room.id, [{ j: "catatan", s: null, d: { candidateId: cand.id } }]);
    }
    res.status(200).json({ ok: true, baru });
}
