/**
 * What every action of a candidate's own seat needs: the seat and its room, and how it refuses.
 */
// ===== Imports =====

import { and, desc, eq, inArray } from "drizzle-orm";
import type { SessionPayload } from "../../../src/lib/auth.js";
import type { Db } from "../../../src/lib/db.js";
import type { SeatSelf } from "../../../src/lib/recruitment/exam/seat-types.js";
import { PHASE1_PARTS, type Question, type RoomState } from "../../../src/lib/recruitment/exam/types.js";
import { bebas } from "../../../src/lib/recruitment/free-mode.js";
import {
    recExamRoom,
    recExamSeat,
    recSlotAssignment,
    type RecExamRoomRow,
    type RecExamSeatRow,
} from "../../../src/lib/schema.js";
import { tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { sudahMasuk } from "./room-common.js";
import type { RecQuestionRow } from "../../../src/lib/schema/recruitment-exam.js";

// ===== Types =====

export interface Konteks {
    req: ApiRequest;
    res: ApiResponse;
    s: SessionPayload;
    db: Db;
    edisiId: number;
    cand: { id: number };
    /** The seat the runner serves, or null before the first check-in */
    seat: RecExamSeatRow | null;
    /** The seat's room, or the room of the candidate's Tes Tulis slot */
    room: RecExamRoomRow | null;
}

// ===== Constants =====

export const TAB_RE = /^[A-Za-z0-9_-]{4,64}$/;

const STATUS: Record<string, number> = {
    belum_masuk: 403,
    bukan_peserta: 403,
    ruang_belum_dibuka: 409,
    ruang_selesai: 409,
    langkah_belum: 409,
    waktu_habis: 409,
    bagian_ditahan: 409,
    sudah_kumpul: 409,
    bagian_ruang_lain: 409,
    soal_tak_dikenal: 404,
    soal_batal: 409,
    bank_kurang: 409,
    nilai_salah: 400,
    data_salah: 400,
};

const OPEN: ReadonlySet<RoomState["stage"]> = new Set(["prep", "parts", "spin"]);

// ===== Functions =====

export const tolakKursi = (res: ApiResponse, kode: string, extra: Record<string, unknown> = {}) =>
    tolak(res, kode, STATUS[kode] ?? 409, extra);

/**
 * The candidate's seat and room. Seats come from the candidate's own rows only;
 * a candidate with no seat yet gets the room of their Tes Tulis slot, so the
 * page can show the evening and the first check-in can make the seat.
 */
export async function muatKursiSendiri(
    db: Db,
    edisiId: number,
    candidateId: number,
): Promise<{ seat: RecExamSeatRow | null; room: RecExamRoomRow | null }> {
    const seats = await db
        .select()
        .from(recExamSeat)
        .where(and(eq(recExamSeat.editionId, edisiId), eq(recExamSeat.candidateId, candidateId)));
    const [asg] = await db
        .select({ slotId: recSlotAssignment.slotId })
        .from(recSlotAssignment)
        .where(and(eq(recSlotAssignment.candidateId, candidateId), eq(recSlotAssignment.stage, "tes_tulis")))
        .limit(1);
    const ids = [...new Set(seats.map((x) => x.roomId))];
    const rooms: RecExamRoomRow[] = ids.length
        ? await db.select().from(recExamRoom).where(inArray(recExamRoom.id, ids))
        : [];
    if (asg && !rooms.some((r) => r.slotId === asg.slotId)) {
        const [r] = await db
            .select()
            .from(recExamRoom)
            .where(and(eq(recExamRoom.editionId, edisiId), eq(recExamRoom.slotId, asg.slotId)))
            .limit(1);
        if (r) rooms.push(r);
    }
    const stageOf = (id: number) => rooms.find((r) => r.id === id)?.state.stage ?? "setup";
    const seat = pickSeat(seats, stageOf);
    if (seat) {
        // A leftover practice seat must not hide the real evening: when the room of the
        // candidate's own slot is open and they have no seat in it yet, serve that room so the
        // first check-in makes the real seat. A practice room mid-part still wins.
        const nyata = asg ? rooms.find((r) => r.slotId === asg.slotId && !r.rehearsal) : undefined;
        if (
            seat.rehearsal &&
            nyata &&
            ["prep", "parts", "spin"].includes(nyata.state.stage) &&
            !seats.some((x) => x.roomId === nyata.id) &&
            !["parts", "spin"].includes(stageOf(seat.roomId))
        )
            return { seat: null, room: nyata };
        return { seat, room: rooms.find((r) => r.id === seat.roomId) ?? null };
    }
    const dariSlot = asg ? (rooms.find((r) => r.slotId === asg.slotId) ?? null) : null;
    if (dariSlot || !bebas()) return { seat: null, room: dariSlot };
    // Free mode (Mode Latihan): with no Tes Tulis slot, the newest room that has not finished is theirs.
    const terbaru = await db
        .select()
        .from(recExamRoom)
        .where(eq(recExamRoom.editionId, edisiId))
        .orderBy(desc(recExamRoom.id))
        .limit(20);
    return { seat: null, room: terbaru.find((r) => r.state.stage !== "finished") ?? null };
}

export function selfOf(seat: RecExamSeatRow, state: RoomState): SeatSelf {
    const cur = state.cur;
    const extra = cur ? (state.runs[cur]?.extra[String(seat.id)] ?? 0) : 0;
    const started: SeatSelf["started"] = {};
    for (const p of PHASE1_PARTS) {
        const d = seat.draw[p];
        if (d) started[p] = d.room;
    }
    return {
        id: seat.id,
        roomId: seat.roomId,
        rehearsal: seat.rehearsal,
        checkin: seat.checkin,
        checkedIn: sudahMasuk(seat.checkin),
        done: seat.done,
        extraMs: extra,
        started,
        heldAt: seat.heldAt ? seat.heldAt.getTime() : null,
    };
}

export const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

export function pickSeat<T extends { roomId: number; rehearsal: boolean }>(
    seats: readonly T[],
    stageOf: (roomId: number) => RoomState["stage"],
): T | null {
    if (!seats.length) return null;
    const open = seats.filter((s) => OPEN.has(stageOf(s.roomId)));
    const pool = open.length ? open : seats;
    return pool.find((s) => !s.rehearsal) ?? pool[0];
}
