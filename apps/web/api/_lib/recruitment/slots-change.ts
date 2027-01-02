/**
 * Changing a picked slot: by request until H-1 23.59.
 *
 * POST slot-change  a candidate asks
 * POST slot-decide  the Panitia (the Plotting right) answers
 */
// ===== Imports =====

import { and, eq, sql } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { pickEligible } from "../../../src/lib/recruitment/admission/standing.js";
import { bebas } from "../../../src/lib/recruitment/free-mode.js";
import { bisaDipilih, judgeChange, judgeDecision } from "../../../src/lib/recruitment/slots.js";
import type { SlotChangeStatus } from "../../../src/lib/recruitment/types.js";
import { recCandidate, recSlot, recSlotAssignment, recSlotChange } from "../../../src/lib/schema.js";
import { jsonBody, pgErrorCode, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatEvents, muatKandidat, wajibEdisi } from "./data.js";
import { muatPelaku, wajibHak } from "./rights.js";
import { sinkronKursi } from "./room-seats.js";
import { bacaSetting } from "./settings.js";
import { antrePlotting, info, posisi, tahap } from "./slots.js";

// ===== Handlers =====

/** POST slot-change { toSlot, reason } or { withdraw: true, stage? }: one open request at a time per stage. */
export async function handleUbah(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const k = await muatKandidat(db, edisi.id, s.nim);
    if (!k) return void tolak(res, "tidak_ditemukan", 404);
    const now = new Date();

    if (b.withdraw === true) {
        const punyaku = and(
            eq(recSlotChange.candidateId, k.id),
            eq(recSlotChange.status, "open"),
            b.stage === undefined ? undefined : eq(recSlotChange.stage, tahap(b.stage) ?? "berkas"),
        );
        const [buka] = await db.select().from(recSlotChange).where(punyaku).limit(1);
        if (!buka) return void tolak(res, "tidak_ditemukan", 404);
        // Still open when it is written: the Panitia may have decided it a moment ago.
        const [u] = await db
            .update(recSlotChange)
            .set({ status: "withdrawn", decidedAt: now })
            .where(and(eq(recSlotChange.id, buka.id), punyaku))
            .returning({ id: recSlotChange.id });
        if (!u) return void tolak(res, "sudah_diputus", 409);
        return void res.status(200).json({ ok: true, status: "withdrawn" });
    }

    const toId = Number(b.toSlot);
    if (!Number.isInteger(toId) || toId <= 0) return void tolak(res, "data_salah", 400, { field: "toSlot" });
    const alasan = typeof b.reason === "string" ? b.reason.trim() : "";
    const { ubahHari, alasanMin } = await bacaSetting(db, "plotting");
    if (alasan.length < alasanMin || alasan.length > 200)
        return void tolak(res, "data_salah", 400, { field: "reason" });

    const [ke] = await db
        .select()
        .from(recSlot)
        .where(and(eq(recSlot.id, toId), eq(recSlot.editionId, edisi.id)))
        .limit(1);
    const events = await muatEvents(db, edisi.id);
    const st = await posisi(db, events, k, now);
    if (ke && !pickEligible(st, ke.stage)) return void tolak(res, "bukan_peserta", 403);
    const [punya] = ke
        ? await db
              .select({ a: recSlotAssignment, slot: recSlot })
              .from(recSlotAssignment)
              .innerJoin(recSlot, eq(recSlot.id, recSlotAssignment.slotId))
              .where(and(eq(recSlotAssignment.candidateId, k.id), eq(recSlotAssignment.stage, ke.stage)))
              .limit(1)
        : [];
    const [buka] = ke
        ? await db
              .select({ id: recSlotChange.id })
              .from(recSlotChange)
              .where(
                  and(
                      eq(recSlotChange.candidateId, k.id),
                      eq(recSlotChange.stage, ke.stage),
                      eq(recSlotChange.status, "open"),
                  ),
              )
              .limit(1)
        : [];
    const [{ n }] = ke
        ? await db
              .select({ n: sql<number>`count(*)::int` })
              .from(recSlotAssignment)
              .where(eq(recSlotAssignment.slotId, ke.id))
        : [{ n: 0 }];
    const kode = judgeChange({
        now,
        from: punya ? info(punya.slot) : null,
        to: ke && bisaDipilih(info(ke), events, now) ? info(ke) : null,
        hasOpen: !!buka,
        takenTo: n,
        ubahHari,
    });
    if (kode !== "ok") return void tolak(res, kode, kode === "slot_salah" ? 404 : 409);
    // Free mode (Mode Latihan): with no pick to change, the request simply takes the seat.
    if (bebas() && !punya) {
        await db.insert(recSlotAssignment).values({
            slotId: ke!.id,
            candidateId: k.id,
            stage: ke!.stage,
            via: "self",
            by: s.nim,
            at: now,
        });
        await writeAudit(s.nim, "rec_pilih", { slotId: ke!.id });
        return void res.status(200).json({ ok: true, status: "approved" });
    }
    // Free mode: a request that is still open gives way to the new one.
    if (bebas() && buka)
        await db
            .update(recSlotChange)
            .set({ status: "withdrawn", decidedAt: now })
            .where(eq(recSlotChange.id, buka.id));
    try {
        await db.insert(recSlotChange).values({
            candidateId: k.id,
            stage: ke!.stage,
            fromSlot: punya!.slot.id,
            toSlot: ke!.id,
            reason: alasan,
        });
    } catch (e) {
        if (pgErrorCode(e) === "23505") return void tolak(res, "sudah_ada_permintaan", 409);
        // The room was deleted between the check above and the insert.
        if (pgErrorCode(e) === "23503") return void tolak(res, "slot_salah", 404);
        throw e;
    }
    await writeAudit(s.nim, "rec_ubah_jadwal", { from: punya!.slot.id, to: ke!.id });
    res.status(200).json({ ok: true, status: "open" });
}

/** POST slot-decide { id, approve, over?, note? } */
export async function handleKeputusan(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const id = Number(b.id);
    if (!Number.isInteger(id) || id <= 0) return void tolak(res, "data_salah", 400, { field: "id" });
    if (typeof b.approve !== "boolean") return void tolak(res, "data_salah", 400, { field: "approve" });
    let catatan: string | null = null;
    if (b.note !== undefined && b.note !== null) {
        if (typeof b.note !== "string" || b.note.trim().length > 200)
            return void tolak(res, "data_salah", 400, { field: "note" });
        catatan = b.note.trim() || null;
    }
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "plotting")) return;
    const now = new Date();

    let kode = "ok";
    const kursiTetap: number[] = [];
    const [asal] = await db
        .select({ stage: recSlotChange.stage })
        .from(recSlotChange)
        .where(eq(recSlotChange.id, id))
        .limit(1);
    if (!asal) return void tolak(res, "tidak_ditemukan", 404);
    await db.transaction(async (tx) => {
        await antrePlotting(tx, edisi.id, asal.stage);
        const [m] = await tx
            .select({ m: recSlotChange, edisi: recCandidate.editionId })
            .from(recSlotChange)
            .innerJoin(recCandidate, eq(recCandidate.id, recSlotChange.candidateId))
            .where(eq(recSlotChange.id, id))
            .limit(1)
            // The CaAs may be taking it back right now.
            .for("update", { of: recSlotChange });
        if (!m || m.edisi !== edisi.id) return void (kode = "tidak_ditemukan");
        if (m.m.status !== "open") return void (kode = "status_salah");
        if (b.approve === false) {
            await tx
                .update(recSlotChange)
                .set({ status: "declined", decidedBy: s.nim, decidedAt: now, note: catatan })
                .where(eq(recSlotChange.id, id));
            return;
        }
        // Its room was deleted since: only declining is left.
        if (!m.m.toSlot) return void (kode = "status_salah");
        const [ke] = await tx.select().from(recSlot).where(eq(recSlot.id, m.m.toSlot)).for("update");
        const [{ n }] = await tx
            .select({ n: sql<number>`count(*)::int` })
            .from(recSlotAssignment)
            .where(eq(recSlotAssignment.slotId, m.m.toSlot));
        const [punya] = await tx
            .select({ id: recSlotAssignment.id, slotId: recSlotAssignment.slotId })
            .from(recSlotAssignment)
            .where(and(eq(recSlotAssignment.candidateId, m.m.candidateId), eq(recSlotAssignment.stage, m.m.stage)))
            .limit(1);
        // Moved by Panitia since they asked: the request no longer says where they are.
        if (!ke || !punya || punya.slotId !== m.m.fromSlot) return void (kode = "status_salah");
        // The evening they asked for began while the request waited.
        if (ke.startsAt <= now && !bebas()) return void (kode = "lewat_batas");
        const j = judgeDecision({
            approve: true,
            capacity: ke.capacity,
            taken: n,
            over: b.over === true || bebas(),
        });
        if (j !== "ok") return void (kode = j);
        await tx
            .update(recSlotAssignment)
            .set({ slotId: ke.id, via: "panitia", by: s.nim, at: now })
            .where(eq(recSlotAssignment.id, punya.id));
        if (m.m.stage === "tes_tulis" && (await sinkronKursi(tx, m.m.candidateId, ke.id)).tetap)
            kursiTetap.push(m.m.candidateId);
        await tx
            .update(recSlotChange)
            .set({ status: "approved", decidedBy: s.nim, decidedAt: now, note: catatan })
            .where(eq(recSlotChange.id, id));
    });
    if (kode !== "ok") return void tolak(res, kode, kode === "tidak_ditemukan" ? 404 : 409);
    await writeAudit(s.nim, "rec_putus_ubah", {
        id,
        approve: b.approve,
        over: b.over === true,
        ...(kursiTetap.length ? { kursiTetap } : {}),
    });
    res.status(200).json({
        ok: true,
        status: (b.approve ? "approved" : "declined") as SlotChangeStatus,
        ...(kursiTetap.length ? { kursiTetap } : {}),
    });
}
