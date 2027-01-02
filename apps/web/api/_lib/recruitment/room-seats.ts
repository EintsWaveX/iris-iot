/**
 * What the pengawas and the Master do to one seat, and the seat that follows its candidate to another room.
 *
 * POST room-note    { id, candidateId, text }  a pengawas' note on a seat
 * POST room-help    { id, candidateId }  a pengawas goes to the CaAs who called
 * POST room-strike  { id, seatId, strikeId, excuse, reason? }  forgive a violation (or take it back); it stops counting
 * POST room-warn    { id, seatId, text }  a message to one seat, shown until it acknowledges
 * POST room-hold    { id, seatId, hold }  the Master holds a seat (answers refused) or releases it, giving the time back
 * POST room-penalty { id, seatId, part, state | clear, pct?, note? }  decide a seat's suggested cut (the board right)
 * POST room-seat-reset { id, candidateId }  one CaAs's seat back to nothing, not while a part runs (cuttingLock)
 */
// ===== Imports =====

import { eq, and, inArray, sql, desc, isNull, gte, asc } from "drizzle-orm";
import type { Db } from "../../../src/lib/db.js";
import { writeAudit } from "../../../src/lib/auth.js";
import type { ConsoleNote } from "../../../src/lib/recruitment/exam/room-api.js";
import type { PesanUjian } from "../../../src/lib/recruitment/exam/room-relay.js";
import { normalize, heldRunMs, act } from "../../../src/lib/recruitment/exam/room.js";
import { PART_KEYS } from "../../../src/lib/recruitment/exam/types.js";
import type { RoomState, PartKey } from "../../../src/lib/recruitment/exam/types.js";
import {
    recExamRoom,
    recExamSeat,
    recCandidate,
    recSeatNote,
    recExamLog,
    recStrike,
    recSeatWarning,
    recSeatPenalty,
} from "../../../src/lib/schema.js";
import { tolak, jsonBody } from "../shared/http.js";
import {
    idOk,
    muatRuang,
    muatPengawas,
    bisaMenonton,
    antreUjian,
    namaAsisten,
    muatConfig,
    pesanRuang,
    ruangBerjalan,
} from "./room-common.js";
import type { Ctx } from "./room-common.js";
import { konteksAksi, tulisAksi, Kalah } from "./room-control.js";
import { adaKerjaan } from "./room-setup.js";
import { denganKunciNilai, nilaiBeku } from "./score-data.js";
import { poinKursi } from "./violations.js";

// ===== Helpers =====

/** A candidate of this edition: a note may only name one (a stray id would fail on the key with a 500). */
async function kandidatAda(db: Db, edisiId: number, candidateId: number): Promise<boolean> {
    const [k] = await db
        .select({ id: recCandidate.id })
        .from(recCandidate)
        .where(and(eq(recCandidate.id, candidateId), eq(recCandidate.editionId, edisiId)))
        .limit(1);
    return !!k;
}

/** The seat of this room, or null */
async function kursiRuang(db: Db, id: number, seatId: number) {
    const [seat] = await db
        .select({
            id: recExamSeat.id,
            heldAt: recExamSeat.heldAt,
            strikeOverflow: recExamSeat.strikeOverflow,
        })
        .from(recExamSeat)
        .where(and(eq(recExamSeat.id, seatId), eq(recExamSeat.roomId, id)))
        .limit(1);
    return seat ?? null;
}

/**
 * After a candidate's tes_tulis assignment changed (Plotting's move, Auto Isi
 * and its Urungkan, a decided request, a pick): their real seat follows to
 * the room of the new slot, when both exist. A practice seat stays where it is. With no room to follow to (the slot has
 * none yet, or the candidate was taken out) a seat that never drew, handed in
 * or struck is dropped, since the check-in makes it again; one that did is
 * kept where it is, because its draw is the candidate's and Susulan needs it.
 *
 * A seat is never touched while its current room, or the room it would go
 * to, has a part running: it stays where it is. Returns
 * `{ tetap: true }` then, so the caller can say so in its audit line and
 * answer. Pass the transaction the assignment was written in.
 *
 * `lepas`: the CaAs is taken out of a room, not sent to one. A seat that already sat the test in a
 * finished room then stays there with everything it handed in.
 */
export async function sinkronKursi(
    db: Pick<Db, "select" | "update" | "delete">,
    candidateId: number,
    slotId: number | null,
    now = Date.now(),
    lepas = false,
): Promise<{ tetap: boolean }> {
    const kursi = await db
        .select({
            id: recExamSeat.id,
            roomId: recExamSeat.roomId,
            draw: recExamSeat.draw,
            done: recExamSeat.done,
        })
        .from(recExamSeat)
        .where(and(eq(recExamSeat.candidateId, candidateId), eq(recExamSeat.rehearsal, false)));
    if (!kursi.length) return { tetap: false };
    let tujuan: { id: number; state: RoomState } | null = null;
    if (slotId !== null) {
        [tujuan = null] = await db
            .select({ id: recExamRoom.id, state: recExamRoom.state })
            .from(recExamRoom)
            .where(and(eq(recExamRoom.slotId, slotId), eq(recExamRoom.rehearsal, false)))
            .limit(1);
    }
    let tetap = false;
    for (const k of kursi) {
        const [dari] = await db
            .select({ state: recExamRoom.state })
            .from(recExamRoom)
            .where(eq(recExamRoom.id, k.roomId))
            .limit(1);
        if ((dari && ruangBerjalan(dari.state, now)) || (tujuan && ruangBerjalan(tujuan.state, now))) {
            tetap = true;
            continue;
        }
        if (lepas && dari?.state.stage === "finished" && Object.keys(k.draw).length) continue;
        if (tujuan) {
            await db.update(recExamSeat).set({ roomId: tujuan.id }).where(eq(recExamSeat.id, k.id));
            continue;
        }
        if (Object.keys(k.draw).length || Object.keys(k.done).length) continue;
        const kena = await db.select({ id: recStrike.id }).from(recStrike).where(eq(recStrike.seatId, k.id)).limit(1);
        if (kena.length) continue;
        await db.delete(recExamSeat).where(eq(recExamSeat.id, k.id));
    }
    return { tetap };
}

// ===== Handlers =====

/**
 * room-seat-reset { id, candidateId }: take one CaAs's seat in a room back to nothing, so they
 * check in and draw again. The answers, strikes, Live Coding and submissions of that seat go with it (they
 * hang off the seat). Ketua, Akademik and Admin (cuttingLock), and never while a part is running.
 */
export async function resetKursi({ req, res, s, db, edisi, p }: Ctx) {
    if (!p.hak.cuttingLock) return void tolak(res, "tanpa_hak", 403, { hak: "cuttingLock" });
    const b = jsonBody(req);
    const id = Number(b.id);
    const candidateId = Number(b.candidateId);
    if (!idOk(id) || !idOk(candidateId)) return void tolak(res, "data_salah", 400);
    const muat = await muatRuang(db, edisi.id, id);
    if (!muat) return void tolak(res, "tidak_ditemukan", 404);
    const { room } = muat;
    const tolakan = await denganKunciNilai(db, edisi.id, async (tx) => {
        // The room is read again under its lock: a Start in the same moment must not find the seat gone.
        const [kini] = await tx
            .select({ state: recExamRoom.state })
            .from(recExamRoom)
            .where(eq(recExamRoom.id, id))
            .for("update");
        const [seat] = await tx
            .select({ id: recExamSeat.id })
            .from(recExamSeat)
            .where(and(eq(recExamSeat.roomId, id), eq(recExamSeat.candidateId, candidateId)))
            .limit(1);
        if (!kini || !seat) return "tidak_ditemukan";
        if (kini.state.stage === "parts" || kini.state.stage === "spin") return "ruang_berjalan";
        if (!room.rehearsal) {
            if (await nilaiBeku(tx, edisi.id)) return "nilai_final";
            // After the test what a CaAs handed in is their result, not a seat to use again.
            if (kini.state.stage === "finished" && (await adaKerjaan(tx, [seat.id]))) return "ruang_ada_jawaban";
        }
        await tx.delete(recExamSeat).where(eq(recExamSeat.id, seat.id));
        return null;
    });
    if (tolakan) return void tolak(res, tolakan, tolakan === "tidak_ditemukan" ? 404 : 409);
    await writeAudit(s.nim, "rec_kursi_reset", { room: id, candidateId, rehearsal: room.rehearsal });
    return void res.status(200).json({ ok: true });
}

export async function catat({ req, res, s, db, edisi, p }: Ctx) {
    const b = jsonBody(req);
    const id = Number(b.id);
    const candidateId = Number(b.candidateId);
    if (!idOk(id) || !idOk(candidateId)) return void tolak(res, "data_salah", 400);
    if (typeof b.text !== "string" || b.text.length > 1000)
        return void tolak(res, "data_salah", 400, { field: "text" });
    const r = await muatRuang(db, edisi.id, id);
    if (!r) return void tolak(res, "tidak_ditemukan", 404);
    const pengawas = await muatPengawas(db, r.room);
    if (!bisaMenonton(p, pengawas, s.nim)) return void tolak(res, "tanpa_hak", 403);
    if (!(await kandidatAda(db, edisi.id, candidateId))) return void tolak(res, "tidak_ditemukan", 404);
    const isi = b.text.trim();
    if (!isi) {
        await db
            .delete(recSeatNote)
            .where(
                and(
                    eq(recSeatNote.roomId, id),
                    eq(recSeatNote.candidateId, candidateId),
                    eq(recSeatNote.authorNim, s.nim),
                ),
            );
    } else {
        await db
            .insert(recSeatNote)
            .values({ roomId: id, candidateId, authorNim: s.nim, text: isi })
            .onConflictDoUpdate({
                target: [recSeatNote.roomId, recSeatNote.candidateId, recSeatNote.authorNim],
                set: { text: isi, updatedAt: new Date() },
            });
    }
    antreUjian(res, id, [{ j: "catatan", s: null, d: { candidateId } }]);
    const notes = await db.select().from(recSeatNote).where(eq(recSeatNote.roomId, id));
    const nm = await namaAsisten(
        db,
        notes.map((n) => n.authorNim),
    );
    res.status(200).json({
        ok: true,
        notes: notes.map<ConsoleNote>((n) => ({
            candidateId: n.candidateId,
            authorNim: n.authorNim,
            authorNama: nm.get(n.authorNim)?.nama ?? n.authorNim,
            text: n.text,
            at: n.updatedAt.getTime(),
            mine: n.authorNim === s.nim,
        })),
    });
}

/** `room-help`: somebody goes to the CaAs who called. The first one answers it, for every console. */
export async function jawabPanggilan({ req, res, s, db, edisi, p }: Ctx) {
    const b = jsonBody(req);
    const id = Number(b.id);
    const candidateId = Number(b.candidateId);
    if (!idOk(id) || !idOk(candidateId)) return void tolak(res, "data_salah", 400);
    const r = await muatRuang(db, edisi.id, id);
    if (!r) return void tolak(res, "tidak_ditemukan", 404);
    const pengawas = await muatPengawas(db, r.room);
    if (!bisaMenonton(p, pengawas, s.nim)) return void tolak(res, "tanpa_hak", 403);
    const sudah = await db.transaction(async (tx) => {
        await tx.select({ id: recExamRoom.id }).from(recExamRoom).where(eq(recExamRoom.id, id)).for("update");
        const [akhir] = await tx
            .select({ act: recExamLog.act })
            .from(recExamLog)
            .where(
                and(
                    eq(recExamLog.roomId, id),
                    inArray(recExamLog.act, ["panggil", "datang"]),
                    sql`${recExamLog.params}->>'candidateId' = ${String(candidateId)}`,
                ),
            )
            .orderBy(desc(recExamLog.at), desc(recExamLog.id))
            .limit(1);
        if (akhir?.act !== "panggil") return true;
        await tx
            .insert(recExamLog)
            .values({ roomId: id, at: new Date(), who: s.nim, act: "datang", params: { candidateId } });
        return false;
    });
    if (!sudah) antreUjian(res, id, [{ j: "catatan", s: null, d: { candidateId } }]);
    res.status(200).json({ ok: true, sudah });
}

/**
 * `room-strike`: staff forgive one violation, with a reason, or take the forgiveness back. A forgiven strike stays in the list but counts for no points, no warning and no cut. The
 * answer carries the seat's new points in that part, and the room hears it.
 */
export async function maafkan({ req, res, s, db, edisi, p }: Ctx) {
    const b = jsonBody(req);
    const id = Number(b.id);
    const seatId = Number(b.seatId);
    if (!idOk(id) || !idOk(seatId) || typeof b.strikeId !== "string" || !b.strikeId)
        return void tolak(res, "data_salah", 400);
    const excuse = b.excuse === true;
    const reason = typeof b.reason === "string" ? b.reason.trim() : "";
    if (excuse && (reason.length < 3 || reason.length > 300))
        return void tolak(res, "data_salah", 400, { field: "reason" });
    const r = await muatRuang(db, edisi.id, id);
    if (!r) return void tolak(res, "tidak_ditemukan", 404);
    const pengawas = await muatPengawas(db, r.room);
    if (!bisaMenonton(p, pengawas, s.nim)) return void tolak(res, "tanpa_hak", 403);
    const [seat] = await db
        .select({ id: recExamSeat.id, strikeOverflow: recExamSeat.strikeOverflow })
        .from(recExamSeat)
        .where(and(eq(recExamSeat.id, seatId), eq(recExamSeat.roomId, id)))
        .limit(1);
    if (!seat) return void tolak(res, "tidak_ditemukan", 404);
    const strikeId = b.strikeId;
    const row = await denganKunciNilai(db, edisi.id, async (tx) => {
        if (!r.room.rehearsal && (await nilaiBeku(tx, edisi.id))) return "nilai_final";
        const [kena] = await tx
            .update(recStrike)
            .set(
                excuse
                    ? { excusedBy: s.nim, excusedAt: new Date(), excuseReason: reason }
                    : { excusedBy: null, excusedAt: null, excuseReason: null },
            )
            .where(and(eq(recStrike.seatId, seatId), eq(recStrike.roomId, id), eq(recStrike.clientId, strikeId)))
            .returning({ part: recStrike.part });
        if (kena)
            await tx.insert(recExamLog).values({
                roomId: id,
                at: new Date(),
                who: s.nim,
                act: "maafkan",
                params: { seatId, part: kena.part, excuse, reason: excuse ? reason : null },
            });
        return kena;
    });
    if (row === "nilai_final") return void tolak(res, row, 409);
    if (!row) return void tolak(res, "tidak_ditemukan", 404);
    const rules = (await muatConfig(db, edisi.id)).violations;
    const tally = await poinKursi(db, seatId, row.part, seat.strikeOverflow?.[row.part] ?? 0, rules);
    antreUjian(res, id, [
        {
            j: "pelanggaran",
            s: seatId,
            d: {
                s: seatId,
                id: b.strikeId,
                excused: excuse,
                part: row.part,
                points: tally.points,
                level: tally.level,
            },
        },
    ]);
    res.status(200).json({ ok: true, part: row.part, ...tally });
}

/**
 * `room-warn`: a pengawas sends one seat a message. It is kept as a staff warning, the
 * seat sees it as a dialog it must acknowledge, and it comes back with the view until it does.
 */
export async function peringatkan({ req, res, s, db, edisi, p }: Ctx) {
    const b = jsonBody(req);
    const id = Number(b.id);
    const seatId = Number(b.seatId);
    if (!idOk(id) || !idOk(seatId)) return void tolak(res, "data_salah", 400);
    const text = typeof b.text === "string" ? b.text.trim() : "";
    if (!text || text.length > 300) return void tolak(res, "data_salah", 400, { field: "text" });
    const r = await muatRuang(db, edisi.id, id);
    if (!r) return void tolak(res, "tidak_ditemukan", 404);
    const pengawas = await muatPengawas(db, r.room);
    if (!bisaMenonton(p, pengawas, s.nim)) return void tolak(res, "tanpa_hak", 403);
    if (!(await kursiRuang(db, id, seatId))) return void tolak(res, "tidak_ditemukan", 404);
    await db.insert(recSeatWarning).values({
        seatId,
        part: r.room.state.cur,
        source: "staff",
        level: 0,
        text,
        byNim: s.nim,
    });
    antreUjian(res, id, [{ j: "kursi", s: seatId, d: { warn: { staff: true } } }]);
    res.status(200).json({ ok: true });
}

/**
 * `room-hold`: the Master holds a seat, so its answers are refused and the page shows a hold card,
 * then releases it. A release gives back the time the part's clock ran meanwhile, by the
 * rule of a time gift (whole minutes, 1 to 30, rounded up); a part that ended is never reopened by it.
 * The seat is let go in the same transaction as the credit: a Master action in the same moment must
 * not leave it free with its time lost, and two releases must not pay twice.
 */
export async function tahanKursi({ req, res, s, db, edisi, p }: Ctx) {
    const b = jsonBody(req);
    const id = Number(b.id);
    const seatId = Number(b.seatId);
    if (!idOk(id) || !idOk(seatId) || typeof b.hold !== "boolean") return void tolak(res, "data_salah", 400);
    for (let coba = 0; coba < 3; coba++) {
        const r = await muatRuang(db, edisi.id, id);
        if (!r) return void tolak(res, "tidak_ditemukan", 404);
        const pengawas = await muatPengawas(db, r.room);
        if (!bisaMenonton(p, pengawas, s.nim)) return void tolak(res, "tanpa_hak", 403);
        if (r.room.state.master?.nim !== s.nim) return void tolak(res, "bukan_master", 403);
        const seat = await kursiRuang(db, id, seatId);
        if (!seat) return void tolak(res, "tidak_ditemukan", 404);
        const now = Date.now();
        // Room first, then the seat, as every other write here: the other way round two of them wait for each other.
        const kunciRuang = (tx: Pick<Db, "select">) =>
            tx.select({ id: recExamRoom.id }).from(recExamRoom).where(eq(recExamRoom.id, id)).for("update");
        const catatLog = (tx: Pick<Db, "insert">, act: string, params: object) =>
            tx.insert(recExamLog).values({ roomId: id, at: new Date(now), who: s.nim, act, params });
        if (b.hold) {
            await db.transaction(async (tx) => {
                await kunciRuang(tx);
                const baru = await tx
                    .update(recExamSeat)
                    .set({ heldAt: new Date(now) })
                    .where(and(eq(recExamSeat.id, seatId), isNull(recExamSeat.heldAt)))
                    .returning({ id: recExamSeat.id });
                if (baru.length) await catatLog(tx, "tahan", { seatId });
            });
            antreUjian(res, id, [{ j: "kursi", s: seatId, d: { held: true } }]);
            return void res.status(200).json({ ok: true });
        }
        if (!seat.heldAt) return void res.status(200).json({ ok: true, creditedMs: 0 });
        const state = normalize(r.room.state, now);
        const run = state.cur ? state.runs[state.cur] : undefined;
        let creditedMs = 0;
        let next: RoomState | null = null;
        if (state.stage === "parts" && run && run.state !== "ended") {
            const jeda = await db
                .select({ act: recExamLog.act, at: recExamLog.at, params: recExamLog.params })
                .from(recExamLog)
                .where(
                    and(
                        eq(recExamLog.roomId, id),
                        inArray(recExamLog.act, ["pause", "resume", "reopen", "seat-time"]),
                        gte(recExamLog.at, seat.heldAt),
                    ),
                )
                .orderBy(asc(recExamLog.at), asc(recExamLog.id));
            const lama = heldRunMs(
                seat.heldAt.getTime(),
                run,
                jeda.map((x) => ({
                    act: x.act,
                    at: x.at.getTime(),
                    berakhir: (x.params as { berakhir?: number } | null)?.berakhir,
                })),
                now,
            );
            const deltaMs = Math.min(30, Math.ceil(lama / 60_000)) * 60_000;
            const ctx = await konteksAksi(db, edisi.id, r.room, r.slot, pengawas, s.nim, null, now);
            const hasil =
                deltaMs > 0 &&
                act(r.room.state, { act: "seat-time", seatId, deltaMs, kembali: true, seq: r.room.state.seq }, ctx);
            if (hasil && hasil.ok) {
                next = hasil.state;
                creditedMs = deltaMs;
            }
        }
        try {
            const lepas = await db.transaction(async (tx) => {
                await kunciRuang(tx);
                const kena = await tx
                    .update(recExamSeat)
                    .set({ heldAt: null })
                    .where(and(eq(recExamSeat.id, seatId), eq(recExamSeat.heldAt, seat.heldAt!)))
                    .returning({ id: recExamSeat.id });
                if (!kena.length) return false;
                if (next)
                    await tulisAksi(
                        tx,
                        r.room,
                        next,
                        s.nim,
                        "seat-time",
                        { seatId, deltaMs: creditedMs, held: true },
                        {},
                        now,
                    );
                await catatLog(tx, "lepas", { seatId, creditedMs });
                return true;
            });
            // Somebody released it in the same moment, and paid its time.
            if (!lepas) return void res.status(200).json({ ok: true, creditedMs: 0 });
        } catch (e) {
            // The room moved on first: count again from what is true now.
            if (e instanceof Kalah) continue;
            throw e;
        }
        const pesan: PesanUjian[] = [];
        const cur = next?.cur ? next.runs[next.cur] : undefined;
        if (next) pesan.push(pesanRuang(id, next, now));
        pesan.push({
            j: "kursi",
            s: seatId,
            d: {
                held: false,
                ...(next ? { seq: next.seq, extraMs: cur?.extra[String(seatId)] ?? 0 } : {}),
            },
        });
        antreUjian(res, id, pesan);
        return void res.status(200).json({ ok: true, creditedMs });
    }
    tolak(res, "versi_lama", 409);
}

/**
 * `room-penalty`: decide a seat's suggested score cut for one part. Applied cuts that
 * many percent off the part's score, waived leaves it whole, clear puts it back to pending. This
 * is for the people who run the edition (the board right), never for a pengawas alone.
 */
export async function putuskanPotongan({ req, res, s, db, edisi, p }: Ctx) {
    const b = jsonBody(req);
    const id = Number(b.id);
    const seatId = Number(b.seatId);
    if (!idOk(id) || !idOk(seatId)) return void tolak(res, "data_salah", 400);
    if (!p.penuh && !p.hak.board) return void tolak(res, "tanpa_hak", 403);
    if (!(PART_KEYS as readonly string[]).includes(String(b.part)))
        return void tolak(res, "data_salah", 400, { field: "part" });
    const part = b.part as PartKey;
    const clear = b.clear === true;
    const state = String(b.state);
    if (!clear && state !== "applied" && state !== "waived")
        return void tolak(res, "data_salah", 400, { field: "state" });
    const pct = state === "waived" ? 0 : Number(b.pct);
    if (!clear && (!Number.isInteger(pct) || pct < 0 || pct > 100))
        return void tolak(res, "data_salah", 400, { field: "pct" });
    const note = typeof b.note === "string" ? b.note.trim().slice(0, 300) : "";
    const r = await muatRuang(db, edisi.id, id);
    if (!r) return void tolak(res, "tidak_ditemukan", 404);
    const seat = await kursiRuang(db, id, seatId);
    if (!seat) return void tolak(res, "tidak_ditemukan", 404);
    const rules = (await muatConfig(db, edisi.id)).violations;
    const beku = await denganKunciNilai(db, edisi.id, async (tx) => {
        if (!r.room.rehearsal && (await nilaiBeku(tx, edisi.id))) return true;
        if (clear)
            await tx
                .delete(recSeatPenalty)
                .where(and(eq(recSeatPenalty.seatId, seatId), eq(recSeatPenalty.part, part)));
        else {
            const { cut } = await poinKursi(tx, seatId, part, seat.strikeOverflow?.[part] ?? 0, rules);
            const isi = {
                state: state as "applied" | "waived",
                pct,
                // The suggestion they saw: a violation that came in while they decided asks again.
                saran: Math.min(cut, Number.isInteger(b.saran) ? Number(b.saran) : cut),
                byNim: s.nim,
                note: note || null,
                at: new Date(),
            };
            await tx
                .insert(recSeatPenalty)
                .values({ seatId, part, ...isi })
                .onConflictDoUpdate({
                    target: [recSeatPenalty.seatId, recSeatPenalty.part],
                    set: isi,
                });
        }
        await tx.insert(recExamLog).values({
            roomId: id,
            at: new Date(),
            who: s.nim,
            act: "potongan",
            params: { seatId, part, state: clear ? null : state, pct: clear ? 0 : pct },
        });
        return false;
    });
    if (beku) return void tolak(res, "nilai_final", 409);
    antreUjian(res, id, [
        {
            j: "pelanggaran",
            s: seatId,
            d: {
                s: seatId,
                penalty: clear ? { part, state: null, pct: 0 } : { part, state, pct },
            },
        },
    ]);
    res.status(200).json({ ok: true });
}
