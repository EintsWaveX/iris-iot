/**
 * What every exam room action needs: the room and its pengawas, who may watch or lead it, the exam's config,
 * the Live Coding steps a room asks for, and the messages to the relay room.
 */
// ===== Imports =====

import { createHmac } from "node:crypto";
import { eq, inArray, and, sql, isNull, asc } from "drizzle-orm";
import type { Db } from "../../../src/lib/db.js";
import type { SessionPayload } from "../../../src/lib/auth.js";
import type { PesanAliran } from "../../../src/lib/live/session-stream.js";
import { upgradeConfig } from "../../../src/lib/recruitment/exam/config.js";
import { problemShortfall, drawSeed, drawProblems, DrawShort } from "../../../src/lib/recruitment/exam/draw.js";
import { belumDikirim } from "../../../src/lib/recruitment/exam/marking.js";
import type { RoomSlotInfo, ConsoleView, PoolCount } from "../../../src/lib/recruitment/exam/room-api.js";
import { ruangUjian, roomPublic } from "../../../src/lib/recruitment/exam/room-relay.js";
import type { PesanUjian } from "../../../src/lib/recruitment/exam/room-relay.js";
import type { SeatCheckin } from "../../../src/lib/recruitment/exam/room-types.js";
import { roomView } from "../../../src/lib/recruitment/exam/room.js";
import { PHASE1_PARTS, LANG_OF_PART, DEFAULT_EXAM_CONFIG } from "../../../src/lib/recruitment/exam/types.js";
import type { Protocol, ExamConfig, Phase1Part, RoomState } from "../../../src/lib/recruitment/exam/types.js";
import { bebas } from "../../../src/lib/recruitment/free-mode.js";
import { tanggalWib } from "../../../src/lib/recruitment/gates.js";
import { bolehDuduk, bolehJadiMaster } from "../../../src/lib/recruitment/rights.js";
import {
    recExamSeat,
    recCDraft,
    recCSubmission,
    recCProblem,
    recExamConfig,
    recExamRoom,
    recSlot,
    asisten,
    recSlotExaminer,
    recQuestion,
} from "../../../src/lib/schema.js";
import type { RecSlotRow, RecExamRoomRow } from "../../../src/lib/schema.js";
import { konsolEnv } from "../pc/pc-console.js";
import { antreAliran } from "../pc/streams.js";
import { tutupRuangLokal, relayLamaMenyala } from "../shared/broadcast-bridge.js";
import type { ApiResponse, ApiRequest } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { sapuKlaim } from "./livecode-judge.js";
import { muatPelaku } from "./rights.js";
import type { PelakuServer } from "./rights.js";

// ===== Types =====

/**
 * What a room needs from Live Coding: the protocol each seat was dealt (for the
 * hotspot count), whether Start is possible, and the effects `act()` asks for.
 */
interface RoomHooks {
    protokol(db: Db, roomId: number): Promise<Map<number, Protocol>>;
    topikSiap(db: Db, editionId: number): Promise<boolean>;
    spinRest(db: Db, roomId: number): Promise<void>;
    lcClose(db: Db, roomId: number): Promise<void>;
    reroll(db: Db, roomId: number, seatId: number, what: "topic" | "protocol", reason: string): Promise<void>;
}

export interface Pengawas {
    nim: string;
    nama: string;
    kode: string;
    status: string | null;
    badges: readonly string[];
}

export interface Ctx {
    req: ApiRequest;
    res: ApiResponse;
    s: SessionPayload;
    db: Db;
    edisi: { id: number };
    p: PelakuServer;
}

// ===== Constants =====

/** No ping from the Master for this long makes the Master stale */
export const MASTER_BASI_MS = 60_000;

export const roomHooks: RoomHooks = {
    protokol: async () => new Map(),
    // Live Coding may start only when the ready, checked C problems cover what a seat is dealt;
    // otherwise every seat gets `soal_kurang` while the clock runs.
    topikSiap: async (db, edisiId) => {
        const config = await muatConfig(db, edisiId);
        if (!config.order.includes("livecode")) return true;
        return problemShortfall(config.livecode.draw, await soalCSiap(db, edisiId)).length === 0;
    },
    // The hand is dealt on a seat's first read, so a seat that never turned its cards over still gets
    // one the moment it opens Live Coding: nothing to do here when the spin ends.
    spinRest: async () => undefined,
    // When the room closes, hand in what the seats left unsent, and let go of the judge jobs a dead lab
    // PC left claimed (the waiting ones are let go of after a grace time, see sapuJudgeMati).
    lcClose: async (db, roomId) => {
        await serahkanDraf(db, roomId);
        await sapuKlaim(db);
    },
    // Deal the seat another Live Coding hand: the next attempt of the same seeded draw.
    reroll: async (db, roomId, seatId, what) => {
        if (what !== "topic") return;
        const [seat] = await db
            .select({
                id: recExamSeat.id,
                editionId: recExamSeat.editionId,
                draw: recExamSeat.draw,
                rehearsal: recExamSeat.rehearsal,
            })
            .from(recExamSeat)
            .where(and(eq(recExamSeat.id, seatId), eq(recExamSeat.roomId, roomId)))
            .limit(1);
        if (!seat) return;
        const lc = (
            seat.draw as {
                livecode?: { problems?: number[]; attempt?: number; prev?: number[][] };
            }
        ).livecode;
        const [conf] = await db
            .select({ salt: recExamConfig.salt })
            .from(recExamConfig)
            .where(eq(recExamConfig.editionId, seat.editionId))
            .limit(1);
        if (!conf) return;
        const config = await muatConfig(db, seat.editionId);
        const pool = await soalCSiap(db, seat.editionId);
        const old = lc?.problems ?? [];
        let attempt = lc?.attempt ?? 0;
        let ids: number[] = old;
        // The seat's own seed, like its first hand: with the bare salt two neighbours got the same problems.
        const seed = await drawSeed(conf.salt, seat.id, "livecode");
        try {
            // A few tries: a small pool can deal the same hand again, and then the seat has nothing better.
            for (let i = 0; i < 8; i++) {
                attempt++;
                ids = drawProblems(seed, config.livecode.draw, pool, attempt);
                if (!old.length || ids.some((x) => !old.includes(x))) break;
            }
        } catch (e) {
            if (e instanceof DrawShort) return;
            throw e;
        }
        const dealt = {
            at: Date.now(),
            room: roomId,
            problems: ids,
            attempt,
            prev: [...(lc?.prev ?? []), ...(old.length ? [old] : [])],
        };
        await db
            .update(recExamSeat)
            .set({
                draw: sql`jsonb_set(${recExamSeat.draw}, '{livecode}', ${JSON.stringify(dealt)}::jsonb, true)`,
            })
            .where(eq(recExamSeat.id, seat.id));
        if (!seat.rehearsal)
            await db
                .update(recCProblem)
                .set({ shownAt: new Date() })
                .where(and(inArray(recCProblem.id, ids), isNull(recCProblem.shownAt)));
    },
};

const STATUS: Record<string, number> = {
    bukan_master: 403,
    bukan_pengawas: 403,
    tidak_boleh_master: 403,
    tanpa_hak: 403,
    kursi_tak_dikenal: 404,
    tidak_ditemukan: 404,
    perlu_alasan: 400,
    nilai_salah: 400,
    data_salah: 400,
};

// ===== Functions =====

/**
 * Code the seats of a finished room typed and never sent goes to the judge by itself. It is marked, so it can
 * add points and never cost any. A second time finds the same code sent already.
 */
async function serahkanDraf(db: Db, roomId: number): Promise<void> {
    const seats = await db
        .select({ id: recExamSeat.id, editionId: recExamSeat.editionId, draw: recExamSeat.draw })
        .from(recExamSeat)
        .where(eq(recExamSeat.roomId, roomId));
    if (!seats.length || !(await bacaConfig(db, seats[0].editionId)).livecode.autoSubmit) return;
    const ids = seats.map((s) => s.id);
    const [draf, kirim, soal] = await Promise.all([
        db.select().from(recCDraft).where(inArray(recCDraft.seatId, ids)),
        db
            .select({
                seatId: recCSubmission.seatId,
                problemId: recCSubmission.problemId,
                code: recCSubmission.code,
            })
            .from(recCSubmission)
            .where(and(inArray(recCSubmission.seatId, ids), eq(recCSubmission.kind, "submit"))),
        db
            .select({ id: recCProblem.id, body: recCProblem.body })
            .from(recCProblem)
            .where(eq(recCProblem.editionId, seats[0].editionId)),
    ]);
    const mulai = new Map(soal.map((p) => [p.id, p.body.starter]));
    const sisa = seats.flatMap(({ id, draw }) => {
        const lc = (draw as { livecode?: { problems?: number[]; bonus?: number[] } }).livecode;
        const dealt = [...(lc?.problems ?? []), ...(lc?.bonus ?? [])];
        return belumDikirim(
            draf.filter((x) => x.seatId === id),
            kirim.filter((x) => x.seatId === id),
            new Map(dealt.map((p) => [p, mulai.get(p) ?? ""])),
        );
    });
    if (sisa.length)
        await db.insert(recCSubmission).values(
            sisa.map(({ seatId, problemId, code }) => ({
                kind: "submit" as const,
                seatId,
                roomId,
                problemId,
                code,
                otomatis: true,
            })),
        );
}

/** The ready, checked C problems of the edition: what Live Coding can deal from. */
async function soalCSiap(db: Db, edisiId: number) {
    return db
        .select({ id: recCProblem.id, tier: recCProblem.tier })
        .from(recCProblem)
        .where(and(eq(recCProblem.editionId, edisiId), eq(recCProblem.status, "ready"), eq(recCProblem.checkOk, true)));
}

export const statusUntuk = (kode: string) => STATUS[kode] ?? 409;

/** The relay room's messages, sent with the write's topics once the answer is out. */
export function antreUjian(res: ApiResponse, roomId: number, m: PesanUjian[]): void {
    antreAliran(res, ruangUjian(roomId), m as unknown as PesanAliran[]);
}

export const ms = (d: Date | null | undefined) => (d ? d.getTime() : null);

export const nimOk = (v: unknown): v is string => typeof v === "string" && /^[0-9A-Za-z]{2,16}$/.test(v);

export const idOk = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;

/** A checked in seat passed all three steps: full screen, connection and name. */
export const sudahMasuk = (c: SeatCheckin | null | undefined): boolean =>
    !!c && !!c.fullscreen && !!c.connection && !!c.name;

export const slotInfo = (r: RecSlotRow): RoomSlotInfo => ({
    id: r.id,
    room: r.room,
    startsAt: r.startsAt.toISOString(),
    endsAt: r.endsAt.toISOString(),
    capacity: r.capacity,
});

/**
 * Whether the room may be opened now: its slot is today, or it is a practice room, or the request is
 * in Mode Latihan, where no time gate blocks anything (free mode).
 */
export const isHariIni = (slot: RecSlotRow | null, rehearsal: boolean, now: number): boolean =>
    rehearsal || !slot || bebas() ? true : tanggalWib(slot.startsAt).tanggal === tanggalWib(new Date(now)).tanggal;

export async function muatRuang(
    db: Db,
    edisiId: number,
    id: number,
): Promise<{ room: RecExamRoomRow; slot: RecSlotRow | null } | null> {
    const [room] = await db
        .select()
        .from(recExamRoom)
        .where(and(eq(recExamRoom.id, id), eq(recExamRoom.editionId, edisiId)))
        .limit(1);
    if (!room) return null;
    let slot: RecSlotRow | null = null;
    if (room.slotId !== null) {
        [slot = null] = await db.select().from(recSlot).where(eq(recSlot.id, room.slotId)).limit(1);
    }
    return { room, slot };
}

/**
 * The pengawas of a room, with their names: the slot's examiners for a real
 * room, the NIMs kept in the room's own state for a practice room (it has no
 * slot). Asisten who have left the lab drop out of both.
 */
export async function muatPengawas(db: Db, room: Pick<RecExamRoomRow, "slotId" | "state">): Promise<Pengawas[]> {
    const slotId = room.slotId;
    if (slotId === null) {
        const nims = [...new Set(room.state.latihanPengawas ?? [])];
        if (!nims.length) return [];
        const rows = await db
            .select({
                nim: asisten.nim,
                nama: asisten.nama,
                kode: asisten.kode,
                status: asisten.status,
                badges: asisten.badges,
            })
            .from(asisten)
            .where(inArray(asisten.nim, nims))
            .orderBy(asc(asisten.nama));
        return rows.filter((x) => bolehDuduk(x.status));
    }
    return db
        .select({
            nim: asisten.nim,
            nama: asisten.nama,
            kode: asisten.kode,
            status: asisten.status,
            badges: asisten.badges,
        })
        .from(recSlotExaminer)
        .innerJoin(asisten, eq(asisten.nim, recSlotExaminer.asistenNim))
        .where(and(eq(recSlotExaminer.slotId, slotId), eq(recSlotExaminer.role, "pengawas")))
        .orderBy(asc(asisten.nama));
}

export async function namaAsisten(db: Db, nims: string[]): Promise<Map<string, { nama: string; kode: string }>> {
    const uniq = [...new Set(nims)];
    if (!uniq.length) return new Map();
    const rows = await db
        .select({ nim: asisten.nim, nama: asisten.nama, kode: asisten.kode })
        .from(asisten)
        .where(inArray(asisten.nim, uniq));
    return new Map(rows.map((r) => [r.nim, { nama: r.nama, kode: r.kode }]));
}

/**
 * Who may press Jadi Master: plotted as pengawas for this room and an active Asisten (the Pencipta
 * too). A practice room: anyone plotted as its pengawas, or holding the plotPengawas or bank right.
 */
export async function bisaJadiMaster(
    db: Db,
    edisiId: number,
    room: RecExamRoomRow,
    pengawas: Pengawas[],
    nim: string,
): Promise<boolean> {
    if (!room.rehearsal) {
        const p = pengawas.find((x) => x.nim === nim);
        return !!p && bolehJadiMaster({ badges: p.badges, status: p.status ?? undefined });
    }
    // A practice room is looser: anyone with the plotting or bank right may run it, plotted or not.
    const orang = await muatOrang(nim);
    if (!orang || !(orang.status === "aktif" || orang.status === "cuti")) return false;
    if (pengawas.some((x) => x.nim === nim)) return true;
    const p = await muatPelaku(db, edisiId, nim);
    return !!p && (p.penuh || p.hak.plotPengawas || p.hak.bank);
}

export function bisaMenonton(p: PelakuServer | null, pengawas: Pengawas[], nim: string): boolean {
    if (!p) return false;
    return p.penuh || p.hak.bank || p.hak.plotPengawas || p.hak.kitLoans || pengawas.some((x) => x.nim === nim);
}

/** The bank's readiness per part and language against what a room draws. */
export async function muatKesiapan(
    db: Db,
    edisiId: number,
    config: ExamConfig,
): Promise<NonNullable<ConsoleView["pool"]>> {
    const rows = await db
        .select({ part: recQuestion.part, lang: recQuestion.lang, n: sql<number>`count(*)::int` })
        .from(recQuestion)
        .where(
            and(
                eq(recQuestion.editionId, edisiId),
                eq(recQuestion.status, "ready"),
                sql`${recQuestion.voidedAt} is null`,
            ),
        )
        .groupBy(recQuestion.part, recQuestion.lang);
    const siap = (part: Phase1Part) => rows.filter((r) => r.part === part).reduce((a, r) => a + r.n, 0);
    const out: NonNullable<ConsoleView["pool"]> = {};
    for (const part of PHASE1_PARTS) {
        const counts: PoolCount[] = [{ lang: LANG_OF_PART[part], shown: config.parts[part].shown, ready: siap(part) }];
        out[part] = { ok: counts.every((c) => c.ready >= c.shown), counts };
    }
    // Live Coding counts too: a room whose C problems cannot cover one seat's draw is not ready.
    if (config.order.includes("livecode")) {
        const problems = await soalCSiap(db, edisiId);
        const draw = config.livecode.draw;
        out.livecode = {
            ok: problemShortfall(draw, problems).length === 0,
            counts: [{ lang: "c", shown: draw.easy + draw.medium + draw.hard, ready: problems.length }],
        };
    }
    return out;
}

/** The edition's config for reading (scoring): the default when no row exists yet, and it never writes. */
export async function bacaConfig(db: Db, edisiId: number): Promise<ExamConfig> {
    const [r] = await db
        .select({ config: recExamConfig.config })
        .from(recExamConfig)
        .where(eq(recExamConfig.editionId, edisiId))
        .limit(1);
    return r ? upgradeConfig(r.config) : structuredClone(DEFAULT_EXAM_CONFIG);
}

/** The edition's parts config; the first call makes the default with its salt. */
export async function muatConfig(db: Db, edisiId: number): Promise<ExamConfig> {
    const [r] = await db
        .select({ config: recExamConfig.config })
        .from(recExamConfig)
        .where(eq(recExamConfig.editionId, edisiId))
        .limit(1);
    if (r) return upgradeConfig(r.config);
    const salt = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join(
        "",
    );
    await db
        .insert(recExamConfig)
        .values({ editionId: edisiId, config: DEFAULT_EXAM_CONFIG, salt })
        .onConflictDoNothing();
    return DEFAULT_EXAM_CONFIG;
}

/** Closes every socket of the room after Finish (code 4000); quietly nothing without a relay. */
export async function tutupRuangUjian(roomId: number): Promise<void> {
    const ruang = ruangUjian(roomId);
    tutupRuangLokal(ruang);
    const env = konsolEnv();
    if (!env || !relayLamaMenyala()) return;
    const ts = Math.floor(Date.now() / 1000);
    const tanda = createHmac("sha256", env.secret).update(`ujian|tutup|${ruang}||${ts}`).digest("hex");
    try {
        await fetch(`${env.relay.replace(/^ws/, "http")}/ujian/${ruang}/tutup`, {
            method: "POST",
            headers: { "x-ujian-ts": String(ts), "x-ujian-tanda": tanda },
            body: "",
            signal: AbortSignal.timeout(1500),
        });
    } catch {
        // The seats' own timers and their next fetch tell them.
    }
}

/** The sockets of a room hear it in this order: the room, then the rest. */
export const pesanRuang = (roomId: number, state: RoomState, now: number): PesanUjian => ({
    j: "ruang",
    s: null,
    d: roomPublic(state, now),
});

export const bisaSetup = (p: PelakuServer) => p.penuh || p.hak.plotPengawas;

/** A room with a part under way: its seats are not moved . */
export function ruangBerjalan(state: RoomState, now: number): boolean {
    const v = roomView(state, now).view;
    return v === "part-running" || v === "livecode-running" || v === "part-paused" || v === "part-ended";
}
