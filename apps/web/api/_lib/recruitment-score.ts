/**
 * Scores, voids and Finalkan (S3, prompt 13, EXAM-ENGINE 4 and 10.3). Every
 * number is computed on read from the raw answers, the current keys and the
 * current voids (src/lib/recruitment/score-table.ts); Finalkan freezes them
 * into a rec_score_freeze row and the reads follow the freeze until an
 * unfreeze. A candidate never reaches any of this: the router asks for an
 * Asisten session and this file asks for a seat on the committee.
 *
 * GET  scores           ?roomId=  { final, rows, rooms, can, blockers }  the Panitia
 * GET  score-stats      per question N, M, p, w and the most picked wrong answer  (bank)
 * POST question-void    { id, note }  takes a question out of every denominator  (bank)
 * POST question-unvoid  { id, note }  (bank)
 * POST score-finalize   { note? }  freezes the scores  (bank)
 * POST score-unfreeze   { note }  brings provisional reads back  (bank)
 *
 * Void, key fixes and the like are refused while frozen (`nilai_final`).
 */
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { bebas } from "../../src/lib/recruitment/bebas.js";
import { writeAudit, type SessionPayload } from "../../src/lib/auth.js";
import { getDb } from "../../src/lib/db.js";
import type { ApiRequest, ApiResponse } from "./http.js";
import { jsonBody, noStore, posInt, tolak } from "./http.js";
import {
    asisten,
    recAccount,
    recAnswer,
    recCandidate,
    recExamRoom,
    recExamSeat,
    recCProblem,
    recCSubmission,
    recQuestion,
    recQuestionLog,
    recScoreFreeze,
    recSeatPenalty,
    recStrike,
    recSlot,
    recSlotAssignment,
    praktikan,
    type RecScoreFreezeRow,
} from "../../src/lib/schema.js";
import type { PartKey, Question, Value } from "../../src/lib/recruitment/exam-types.js";
import { perluKeputusan, seatViolations } from "../../src/lib/recruitment/violations.js";
import type { Run } from "../../src/lib/recruitment/c-problem.js";
import { capsOf, defaultQuestionPoints, penaltyOf, problemWorth } from "../../src/lib/recruitment/exam-config.js";
import { bonusWorth } from "../../src/lib/recruitment/bonus.js";
import { assemble, type QuestionIn, type SeatIn } from "../../src/lib/recruitment/score-table.js";
import type {
    FinalBlocker,
    FreezeInfo,
    FreezeResponse,
    ScoresResponse,
    StatsResponse,
    TesDetail,
    VoidResponse,
} from "../../src/lib/recruitment/score-api.js";
import { wajibEdisi, type Db } from "./recruitment-data.js";
import { muatPelaku, wajibHak, anggotaPanitia, type PelakuServer } from "./recruitment-rights.js";
import { namaKandidat } from "./recruitment-akun.js";
import { bacaConfig } from "./recruitment-room.js";
import { sapuJudgeMati, sapuKlaim } from "./recruitment-lc-judge.js";

const STATUS: Record<string, number> = {
    tanpa_hak: 403,
    tidak_ada: 404,
    data_salah: 400,
    perlu_catatan: 400,
    nilai_final: 409,
    sudah_final: 409,
    belum_final: 409,
    beku_lain: 409,
    sudah_batal: 409,
    tidak_batal: 409,
    ruang_terbuka: 409,
    ruang_belum_selesai: 409,
    nilai_lc_kurang: 409,
    potongan_menunggu: 409,
    tanpa_kursi: 409,
    slot_tanpa_ruang: 409,
    peserta_tanpa_kursi: 409,
};
const galat = (res: ApiResponse, kode: string, extra: Record<string, unknown> = {}) =>
    tolak(res, kode, STATUS[kode] ?? 400, extra);

const NOTE_MAX = 500;

/* ---------------------------------------------------------------- loading */

/** The edition's live freeze, or null while scores are provisional. */
async function muatBeku(db: Db, edisiId: number): Promise<RecScoreFreezeRow | null> {
    const [r] = await db
        .select()
        .from(recScoreFreeze)
        .where(and(eq(recScoreFreeze.editionId, edisiId), isNull(recScoreFreeze.supersededAt)))
        .limit(1);
    return r ?? null;
}

/** True while Finalkan holds; key fixes and voids ask this before they write. */
export const nilaiBeku = async (db: Db, edisiId: number): Promise<boolean> => (await muatBeku(db, edisiId)) !== null;

const KUNCI_NILAI = 7102;

/**
 * One transaction that holds the edition's score lock, for every write that
 * must not land on a state Finalkan has just changed: Finalkan itself, a void
 * or unvoid, a Live Coding sheet and a key edit on a dealt question. The lock
 * is taken first and the freeze is read after it, so of two writers racing
 * the later one reads what the earlier one committed (a freeze that appeared
 * after its check can no longer be missed). It is transaction-scoped and
 * keyed by edition, and nothing else waits on it.
 */
export function denganKunciNilai<T>(db: Db, edisiId: number, fn: (tx: Db) => Promise<T>): Promise<T> {
    return db.transaction(async (raw) => {
        const tx = raw as unknown as Db;
        await tx.execute(sql`select pg_advisory_xact_lock(${KUNCI_NILAI}, ${edisiId})`);
        return fn(tx);
    });
}

/** Everything a computation reads, as the pure table wants it. */
async function muatMasukan(db: Db, edisiId: number) {
    // A judge that is gone must not hold the scores (and Finalkan) for ever: let go of the jobs it will never answer.
    await sapuKlaim(db);
    await sapuJudgeMati(db);
    const seatRows = await db
        .select({
            id: recExamSeat.id,
            candidateId: recExamSeat.candidateId,
            roomId: recExamSeat.roomId,
            draw: recExamSeat.draw,
            strikeOverflow: recExamSeat.strikeOverflow,
        })
        .from(recExamSeat)
        .where(and(eq(recExamSeat.editionId, edisiId), eq(recExamSeat.rehearsal, false)));
    const seatIds = seatRows.map((r) => r.id);

    const jawaban = seatIds.length
        ? await db
              .select({ seatId: recAnswer.seatId, q: recAnswer.questionId, value: recAnswer.value })
              .from(recAnswer)
              .where(inArray(recAnswer.seatId, seatIds))
        : [];
    const nilaiPerKursi = new Map<number, Map<number, Value>>();
    for (const a of jawaban) {
        const m = nilaiPerKursi.get(a.seatId) ?? new Map<number, Value>();
        m.set(a.q, a.value);
        nilaiPerKursi.set(a.seatId, m);
    }

    const soal = await db.select().from(recQuestion).where(eq(recQuestion.editionId, edisiId));
    const bank: QuestionIn[] = soal.map((r) => ({
        id: r.id,
        title: r.title,
        lang: r.lang,
        voided: r.voidedAt !== null,
        points: (r.body as { points?: number }).points,
        question: {
            id: r.id,
            part: r.part,
            lang: r.lang,
            format: r.format,
            version: r.version,
            body: r.body,
            answer: r.answer,
        } as Question,
    }));

    const kandidat = seatRows.length
        ? await db
              .select({ id: recCandidate.id, nim: recCandidate.nim, nama: namaKandidat })
              .from(recCandidate)
              .leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))
              .leftJoin(praktikan, eq(praktikan.nim, recCandidate.nim))
              .where(eq(recCandidate.editionId, edisiId))
        : [];
    const peta = new Map(kandidat.map((k) => [k.id, k]));

    // Violations (9 Nov 2026): what the rules suggest per part, and what a pengawas decided about it.
    // A part whose suggested cut is above 0 with no decision is pending; an applied cut comes off the score.
    const config = await bacaConfig(db, edisiId);
    const [pelanggaran, putusan] = seatIds.length
        ? await Promise.all([
              db
                  .select({
                      seatId: recStrike.seatId,
                      part: recStrike.part,
                      kinds: recStrike.kinds,
                      excusedAt: recStrike.excusedAt,
                  })
                  .from(recStrike)
                  .where(inArray(recStrike.seatId, seatIds)),
              db.select().from(recSeatPenalty).where(inArray(recSeatPenalty.seatId, seatIds)),
          ])
        : [[], []];
    const kursi: SeatIn[] = seatRows.map((r) => {
        const sarankan = seatViolations(
            pelanggaran
                .filter((x) => x.seatId === r.id)
                .map((x) => ({ part: x.part, kinds: x.kinds, excused: !!x.excusedAt })),
            r.strikeOverflow ?? {},
            config.violations,
        );
        const applied: Partial<Record<PartKey, number>> = {};
        const milik = putusan.filter((x) => x.seatId === r.id);
        for (const d of milik) if (d.state === "applied" && d.pct > 0) applied[d.part] = d.pct;
        const pending = (Object.keys(sarankan) as PartKey[]).filter((part) =>
            perluKeputusan(
                sarankan[part]?.cut ?? 0,
                milik.find((d) => d.part === part),
            ),
        );
        return {
            seatId: r.id,
            candidateId: r.candidateId,
            roomId: r.roomId,
            nim: peta.get(r.candidateId)?.nim ?? "",
            nama: peta.get(r.candidateId)?.nama ?? "",
            draw: r.draw,
            values: nilaiPerKursi.get(r.id) ?? new Map(),
            ...(pending.length || Object.keys(applied).length ? { penalty: { applied, pending } } : {}),
        };
    });

    // Live Coding in C: the hand each seat was dealt, the Submits the judge finished, and who still waits.
    const tier = new Map(
        (
            await db
                .select({
                    id: recCProblem.id,
                    tier: recCProblem.tier,
                    body: recCProblem.body,
                    title: recCProblem.title,
                })
                .from(recCProblem)
                .where(eq(recCProblem.editionId, edisiId))
        ).map((r) => [r.id, r]),
    );
    const hand = new Map<
        number,
        { problemId: number; points: number; bonus?: boolean; own?: boolean; title?: string }[]
    >();
    for (const r of seatRows) {
        const lc = (r.draw as { livecode?: { problems?: number[]; bonus?: number[] } }).livecode;
        const dealt = lc?.problems;
        if (!dealt?.length) continue;
        const entry = (id: number, bonus: boolean) => {
            const t = tier.get(id);
            return t
                ? [
                      {
                          problemId: id,
                          points: bonus
                              ? bonusWorth(problemWorth(config, t.tier, t.body.points), config.bonus.nilaiPersen)
                              : problemWorth(config, t.tier, t.body.points),
                          ...(bonus ? { bonus } : {}),
                          ...(t.body.points !== undefined ? { own: true } : {}),
                          title: t.title,
                      },
                  ]
                : [];
        };
        hand.set(r.id, [
            ...dealt.flatMap((id) => entry(id, false)),
            ...(lc?.bonus ?? []).flatMap((id) => entry(id, true)),
        ]);
    }
    const runs = new Map<number, (Run & { problemId: number })[]>();
    const waiting = new Set<number>();
    const subs = seatIds.length
        ? await db
              .select({
                  seatId: recCSubmission.seatId,
                  problemId: recCSubmission.problemId,
                  status: recCSubmission.status,
                  passed: recCSubmission.passed,
                  total: recCSubmission.total,
                  at: recCSubmission.requestedAt,
                  auto: recCSubmission.otomatis,
              })
              .from(recCSubmission)
              .where(and(inArray(recCSubmission.seatId, seatIds), eq(recCSubmission.kind, "submit")))
        : [];
    for (const r of subs) {
        if (r.seatId === null) continue;
        if (r.status === "antre" || r.status === "diambil") waiting.add(r.seatId);
        if (r.status === "selesai" && r.passed !== null && r.total) {
            const l = runs.get(r.seatId) ?? [];
            const { problemId, passed, total, auto } = r;
            l.push({ problemId, passed, total, auto, at: r.at.getTime() });
            runs.set(r.seatId, l);
        }
    }
    return { kursi, bank, live: { hand, runs, waiting, penalty: penaltyOf(config) } };
}

/** The scores right now, from the answers and the keys as they stand. */
async function hitungSekarang(db: Db, edisiId: number) {
    const m = await muatMasukan(db, edisiId);
    const config = await bacaConfig(db, edisiId);
    const caps = capsOf(config);
    return {
        ...assemble(m.kursi, m.bank, m.live, caps, defaultQuestionPoints(config), undefined, config.bonus.nilaiPersen),
        kursi: m.kursi,
    };
}

const infoBeku = async (db: Db, f: RecScoreFreezeRow): Promise<FreezeInfo> => {
    const [a] = await db.select({ nama: asisten.nama }).from(asisten).where(eq(asisten.nim, f.by)).limit(1);
    return { id: f.id, at: f.at.toISOString(), by: f.by, byName: a?.nama ?? null, note: f.note };
};

/**
 * The totals the Cutting board shows for Tes Tulis, by candidate id: the
 * frozen ones after Finalkan, the provisional ones before. The test total is
 * null while a seat's Live Coding is still waiting for sheets, so a
 * threshold is never drawn over half a score.
 */
export async function muatNilaiCutting(db: Db, edisiId: number) {
    const beku = await muatBeku(db, edisiId);
    const rows = beku ? beku.scores : (await hitungSekarang(db, edisiId)).rows;
    const out = new Map<number, { parts: [number, number, number, number | null]; total: number | null }>();
    for (const r of rows) {
        const tunggu = r.liveFlag === "belum" || r.liveFlag === "rubrik";
        out.set(r.candidateId, {
            parts: [r.parts.logika.score, r.parts.fitb.score, r.parts.kodingan.score, tunggu ? null : r.livecode],
            total: tunggu ? null : r.total,
        });
    }
    return { final: beku !== null, byCandidate: out };
}

/**
 * Everything behind one candidate's Tes Tulis score, for the Cutting drawer (15 Nov 2026): every
 * part with each question's result, and the Live Coding problems. The question lines are worked out
 * from the answers and keys as they stand; after Finalkan the part scores, the Live Coding score and
 * the total are the frozen ones, so the drawer never disagrees with the board. Null when the
 * candidate has no seat (never sat the test). Panitia only: the router asks for an Asisten session.
 */
export async function muatRinciTes(db: Db, edisiId: number, candidateId: number): Promise<TesDetail | null> {
    const m = await muatMasukan(db, edisiId);
    const seat = m.kursi.find((k) => k.candidateId === candidateId);
    if (!seat) return null;
    const config = await bacaConfig(db, edisiId);
    const caps = capsOf(config);
    const a = assemble(
        m.kursi,
        m.bank,
        m.live,
        caps,
        defaultQuestionPoints(config),
        seat.seatId,
        config.bonus.nilaiPersen,
    );
    const beku = await muatBeku(db, edisiId);
    const row = beku ? (beku.scores.find((r) => r.candidateId === candidateId) ?? null) : null;
    const now = a.rows.find((r) => r.seatId === seat.seatId);
    const src = row ?? now;
    if (!src || !a.detail) return null;
    const parts = a.detail.parts.map((p) => {
        const f = src.parts[p.part];
        const { flag: _f, cut: _c, was: _w, ...rest } = p;
        return {
            ...rest,
            score: f.score,
            ...(f.flag ? { flag: f.flag } : {}),
            ...(f.cut !== undefined ? { cut: f.cut, was: f.was } : {}),
        };
    });
    return {
        final: beku !== null,
        seatId: seat.seatId,
        roomId: seat.roomId,
        total: src.total,
        phase1: src.phase1,
        caps,
        parts,
        live: {
            score: src.livecode,
            cap: caps.livecode,
            ...(src.liveFlag ? { flag: src.liveFlag } : {}),
            ...(src.liveCut ? { cut: src.liveCut } : {}),
            problems: a.detail.liveProblems,
        },
        pending: src.penalty?.pending ?? [],
    };
}

/* ---------------------------------------------------------------- blockers */

async function halangan(
    db: Db,
    edisiId: number,
    hitung: Awaited<ReturnType<typeof hitungSekarang>>,
): Promise<FinalBlocker[]> {
    // Free mode (Mode Latihan): Finalkan has no preconditions, so it can be tried at any point.
    if (bebas()) return [];
    const out: FinalBlocker[] = [];
    if (hitung.kursi.length === 0) return [{ kode: "tanpa_kursi" }];
    const ruang = await db
        .select({ id: recExamRoom.id, slotId: recExamRoom.slotId, state: recExamRoom.state })
        .from(recExamRoom)
        .where(and(eq(recExamRoom.editionId, edisiId), eq(recExamRoom.rehearsal, false)));
    const adaKursi = new Set(hitung.kursi.map((k) => k.roomId));
    const terbuka = ruang.filter((r) => ["prep", "parts", "spin"].includes(r.state.stage)).length;
    if (terbuka) out.push({ kode: "ruang_terbuka", rooms: terbuka });
    const belum = ruang.filter(
        (r) => adaKursi.has(r.id) && !["prep", "parts", "spin", "finished"].includes(r.state.stage),
    ).length;
    if (belum) out.push({ kode: "ruang_belum_selesai", rooms: belum });
    const lc = hitung.rows.filter((r) => r.liveFlag === "belum" || r.liveFlag === "rubrik").length;
    if (lc) out.push({ kode: "nilai_lc_kurang", seats: lc });
    // A suggested violation cut nobody decided: applied or waived, but not left hanging (9 Nov 2026)
    const potongan = hitung.rows.filter((r) => (r.penalty?.pending.length ?? 0) > 0).length;
    if (potongan) out.push({ kode: "potongan_menunggu", seats: potongan });
    // The whole cohort: everyone plotted to a Tes Tulis evening, not only those who got a seat.
    const plotRows = await db
        .select({
            slotId: recSlotAssignment.slotId,
            candidateId: recSlotAssignment.candidateId,
            status: recCandidate.status,
        })
        .from(recSlotAssignment)
        .innerJoin(recSlot, eq(recSlot.id, recSlotAssignment.slotId))
        .innerJoin(recCandidate, eq(recCandidate.id, recSlotAssignment.candidateId))
        .where(and(eq(recSlot.editionId, edisiId), eq(recSlot.stage, "tes_tulis")));
    // Someone who withdrew, or was put out, is no longer waited for.
    const plot = plotRows.filter((x) => x.status !== "withdrawn" && x.status !== "out");
    const tanpaRuang = new Set(plot.map((x) => x.slotId));
    for (const r of ruang) if (r.slotId !== null) tanpaRuang.delete(r.slotId);
    if (tanpaRuang.size) out.push({ kode: "slot_tanpa_ruang", slots: tanpaRuang.size });
    const duduk = new Set(hitung.kursi.map((k) => k.candidateId));
    const tanpaKursi = new Set(plot.filter((x) => !duduk.has(x.candidateId)).map((x) => x.candidateId));
    if (tanpaKursi.size) out.push({ kode: "peserta_tanpa_kursi", candidates: tanpaKursi.size });
    return out;
}

/* ---------------------------------------------------------------- entry */

export async function handleScore(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const aksi = String(req.query.aksi ?? "");
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = s.role === "asisten" ? await muatPelaku(db, edisi.id, s.nim) : null;
    // Panitia only: a seat on the committee, or every right. Never a candidate.
    if (!anggotaPanitia(p)) return galat(res, "tanpa_hak");
    noStore(res);
    if (aksi === "scores") return bacaNilai(req, res, db, edisi.id, p!);
    if (!wajibHak(res, p, "bank")) return;
    const k: Konteks = { req, res, db, edisiId: edisi.id, nim: s.nim };
    switch (aksi) {
        case "score-stats":
            return bacaStatistik(k);
        case "question-void":
            return batalkan(k, true);
        case "question-unvoid":
            return batalkan(k, false);
        case "score-finalize":
            return finalkan(k);
        case "score-unfreeze":
            return bukaBeku(k);
    }
    return galat(res, "aksi_tak_dikenal");
}

interface Konteks {
    req: ApiRequest;
    res: ApiResponse;
    db: Db;
    edisiId: number;
    nim: string;
}

/* ---------------------------------------------------------------- reads */

async function bacaNilai(req: ApiRequest, res: ApiResponse, db: Db, edisiId: number, p: PelakuServer) {
    const bank = p.hak.bank || p.penuh;
    const roomQ = req.query.roomId;
    const roomId = roomQ === undefined ? null : posInt(roomQ);
    if (roomQ !== undefined && roomId === null) return galat(res, "data_salah");
    const beku = await muatBeku(db, edisiId);
    const hitung = beku ? null : await hitungSekarang(db, edisiId);
    const semua = beku ? beku.scores : hitung!.rows;
    const rooms = await db
        .select({ id: recExamRoom.id, title: recExamRoom.title })
        .from(recExamRoom)
        .where(and(eq(recExamRoom.editionId, edisiId), eq(recExamRoom.rehearsal, false)));
    const adaKursi = new Set(semua.map((r) => r.roomId));
    const body: ScoresResponse = {
        ok: true,
        final: beku ? await infoBeku(db, beku) : null,
        rows: roomId ? semua.filter((r) => r.roomId === roomId) : semua,
        caps: capsOf(await bacaConfig(db, edisiId)),
        rooms: rooms
            .filter((r) => adaKursi.has(r.id))
            .map((r) => ({ id: r.id, title: r.title }))
            .sort((a, b) => a.id - b.id),
        can: { bank, board: p.hak.board || p.penuh },
        // Only the people who can press Finalkan are told what stops them.
        blockers: bank && hitung ? await halangan(db, edisiId, hitung) : [],
        now: new Date().toISOString(),
    };
    res.status(200).json(body);
}

async function bacaStatistik(k: Konteks) {
    const beku = await muatBeku(k.db, k.edisiId);
    const hitung = beku ? null : await hitungSekarang(k.db, k.edisiId);
    const rows = beku ? beku.scores : hitung!.rows;
    const started = { logika: 0, fitb: 0, kodingan: 0 };
    for (const r of rows)
        for (const part of Object.keys(started) as (keyof typeof started)[])
            if (r.parts[part].flag !== "absent") started[part]++;
    const body: StatsResponse = {
        ok: true,
        final: beku ? await infoBeku(k.db, beku) : null,
        stats: beku ? beku.stats : hitung!.stats,
        started,
    };
    k.res.status(200).json(body);
}

/* --------------------------------------------------------------- writes */

const catatan = (v: unknown): string | null => {
    const t = typeof v === "string" ? v.trim() : "";
    return t.length > 0 && t.length <= NOTE_MAX ? t : null;
};

async function batalkan(k: Konteks, batal: boolean) {
    const b = jsonBody(k.req);
    const id = posInt(b.id);
    if (!id) return galat(k.res, "data_salah");
    const note = catatan(b.note);
    if (!note) return galat(k.res, "perlu_catatan");
    const now = new Date();
    const hasil = await denganKunciNilai(k.db, k.edisiId, async (tx) => {
        if (await nilaiBeku(tx, k.edisiId)) return "nilai_final";
        const [r] = await tx
            .select()
            .from(recQuestion)
            .where(and(eq(recQuestion.id, id), eq(recQuestion.editionId, k.edisiId)))
            .limit(1);
        if (!r) return "tidak_ada";
        const sudah = r.voidedAt !== null;
        if (batal && sudah) return "sudah_batal";
        if (!batal && !sudah) return "tidak_batal";
        await tx
            .update(recQuestion)
            .set(
                batal
                    ? { voidedAt: now, voidedBy: k.nim, voidNote: note, updatedAt: now }
                    : { voidedAt: null, voidedBy: null, voidNote: null, updatedAt: now },
            )
            .where(eq(recQuestion.id, id));
        await tx.insert(recQuestionLog).values({
            questionId: id,
            who: k.nim,
            kind: batal ? "void" : "unvoid",
            before: { voided: sudah, note: r.voidNote },
            after: { voided: batal },
            note,
        });
        return r;
    });
    if (typeof hasil === "string") return galat(k.res, hasil);
    await writeAudit(k.nim, batal ? "rec_soal_batal" : "rec_soal_pulih", {
        id,
        title: hasil.title,
        note,
    });
    const body: VoidResponse = {
        ok: true,
        question: { id, voided: batal, voidNote: batal ? note : null },
    };
    k.res.status(200).json(body);
}

async function finalkan(k: Konteks) {
    const b = jsonBody(k.req);
    const note = b.note === undefined || b.note === null || b.note === "" ? null : catatan(b.note);
    if (b.note !== undefined && b.note !== null && b.note !== "" && !note) return galat(k.res, "data_salah");
    // Paksa Finalkan: freeze although something still stops it. It needs a note (who decided, and why), the
    // blockers it passed are recorded in the audit, and a freeze can be undone with Buka Beku. With no seat
    // at all there is nothing to freeze, so that one is never forced.
    const paksa = b.force === true;
    if (paksa && !note) return galat(k.res, "perlu_catatan");
    let hasil:
        | { kode: string; blockers?: FinalBlocker[] }
        | {
              baris: RecScoreFreezeRow;
              hitung: Awaited<ReturnType<typeof hitungSekarang>>;
              dilewati: FinalBlocker[];
          };
    try {
        // Under the score lock, so a void or a Live Coding sheet cannot land between the numbers and the freeze.
        hasil = await denganKunciNilai(k.db, k.edisiId, async (tx) => {
            if (await nilaiBeku(tx, k.edisiId)) return { kode: "sudah_final" };
            const hitung = await hitungSekarang(tx, k.edisiId);
            const hal = await halangan(tx, k.edisiId, hitung);
            const tegas = hal.filter((x) => !paksa || x.kode === "tanpa_kursi");
            if (tegas.length) return { kode: tegas[0].kode, blockers: hal };
            const [baris] = await tx
                .insert(recScoreFreeze)
                .values({
                    editionId: k.edisiId,
                    by: k.nim,
                    note,
                    scores: hitung.rows,
                    stats: hitung.stats,
                })
                .returning();
            return { baris, hitung, dilewati: hal };
        });
    } catch (e) {
        // The one-live-freeze index: still the last word if a writer slips past the lock.
        if (/rec_score_freeze_hidup|unique|duplicate/i.test(String((e as Error)?.message ?? e)))
            return galat(k.res, "sudah_final");
        throw e;
    }
    if ("kode" in hasil) return galat(k.res, hasil.kode, hasil.blockers ? { blockers: hasil.blockers } : {});
    await writeAudit(k.nim, "rec_nilai_final", {
        edition: k.edisiId,
        seats: hasil.hitung.rows.length,
        note,
        ...(paksa ? { forced: true, blockers: hasil.dilewati } : {}),
    });
    const body: FreezeResponse = { ok: true, freeze: await infoBeku(k.db, hasil.baris) };
    k.res.status(200).json(body);
}

async function bukaBeku(k: Konteks) {
    const isi = jsonBody(k.req);
    const note = catatan(isi.note);
    if (!note) return galat(k.res, "perlu_catatan");
    const beku = await muatBeku(k.db, k.edisiId);
    if (!beku) return galat(k.res, "belum_final");
    // Asked about a freeze that somebody reopened and replaced meanwhile.
    if (posInt(isi.id) !== beku.id) return galat(k.res, "beku_lain");
    const [ok] = await k.db
        .update(recScoreFreeze)
        .set({ supersededAt: new Date(), supersededBy: k.nim, unfreezeNote: note })
        .where(and(eq(recScoreFreeze.id, beku.id), isNull(recScoreFreeze.supersededAt)))
        .returning({ id: recScoreFreeze.id });
    if (!ok) return galat(k.res, "belum_final");
    await writeAudit(k.nim, "rec_nilai_buka", { freeze: beku.id, note });
    const body: FreezeResponse = { ok: true, freeze: null };
    k.res.status(200).json(body);
}
