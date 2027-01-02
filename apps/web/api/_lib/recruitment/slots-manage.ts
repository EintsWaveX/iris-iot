/**
 * The Panitia (the Plotting right) sets up the slots.
 *
 * POST slot-set       make, edit or delete a slot, or move anyone
 * POST slot-autofill  Auto Isi: everyone without a slot gets one
 */
// ===== Imports =====

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { addDays } from "../../../src/lib/recruitment/calendar.js";
import { bebas } from "../../../src/lib/recruitment/free-mode.js";
import { tanggalWib } from "../../../src/lib/recruitment/gates.js";
import { autoFill, bisaDipilih, pickEvent, pickWindow, slotAcara } from "../../../src/lib/recruitment/slots.js";
import type { SlotSeat } from "../../../src/lib/recruitment/types.js";
import {
    recCandidate,
    recEvent,
    recEventLog,
    recSlot,
    recSlotAssignment,
    recSlotChange,
} from "../../../src/lib/schema.js";
import { jsonBody, pgErrorCode, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatEvents, wajibEdisi } from "./data.js";
import { kosongkanRuang, type RuangDb } from "./delete-rooms.js";
import { muatPelaku, wajibHak } from "./rights.js";
import { sinkronKursi } from "./room-seats.js";
import { antrePlotting, info, muatPeserta, tahap, waktu } from "./slots.js";

// ===== Helpers =====

function cekSlot(b: Record<string, unknown>, penuh: boolean) {
    const out: { room?: string; startsAt?: Date; endsAt?: Date; capacity?: number } = {};
    if (penuh || b.room !== undefined) {
        if (typeof b.room !== "string" || !b.room.trim() || b.room.trim().length > 24) return null;
        out.room = b.room.trim();
    }
    if (penuh || b.startsAt !== undefined) {
        const t = waktu(b.startsAt);
        if (!t) return null;
        out.startsAt = t;
    }
    if (penuh || b.endsAt !== undefined) {
        const t = waktu(b.endsAt);
        if (!t) return null;
        out.endsAt = t;
    }
    if (penuh || b.capacity !== undefined) {
        if (!Number.isInteger(b.capacity) || (b.capacity as number) < 0 || (b.capacity as number) > 200) return null;
        out.capacity = b.capacity as number;
    }
    return out;
}

async function hitungKursi(db: Pick<Db, "select">, slotId: number): Promise<number> {
    const [{ n }] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(recSlotAssignment)
        .where(eq(recSlotAssignment.slotId, slotId));
    return n;
}

// ===== Handlers =====

/** POST slot-set { op: create | edit | delete | move | window, ... } */
export async function handleAtur(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "plotting")) return;
    const now = new Date();
    const events = await muatEvents(db, edisi.id);

    if (b.op === "create") {
        const stage = tahap(b.stage);
        const nilai = cekSlot(b, true);
        if (!stage || !nilai) return void tolak(res, "data_salah", 400);
        if (nilai.endsAt! <= nilai.startsAt!) return void tolak(res, "data_salah", 400, { field: "endsAt" });
        // The evening belongs to the stage's event of that day, unless one is named.
        let eventId: number | null = null;
        if (b.eventId !== undefined && b.eventId !== null) {
            eventId = Number(b.eventId);
            if (!events.some((e) => e.id === eventId)) return void tolak(res, "data_salah", 400, { field: "eventId" });
        } else {
            eventId = slotAcara(stage, nilai.startsAt!, events);
        }
        const [r] = await db
            .insert(recSlot)
            .values({
                editionId: edisi.id,
                stage,
                eventId,
                room: nilai.room!,
                startsAt: nilai.startsAt!,
                endsAt: nilai.endsAt!,
                capacity: nilai.capacity!,
            })
            .returning();
        await writeAudit(s.nim, "rec_slot_buat", { id: r.id, stage });
        return void res.status(200).json({ ok: true, slot: { ...info(r), taken: 0 } });
    }

    if (b.op === "edit" || b.op === "delete") {
        const id = Number(b.id);
        if (!Number.isInteger(id) || id <= 0) return void tolak(res, "data_salah", 400, { field: "id" });
        const nilai = b.op === "edit" ? cekSlot(b, false) : {};
        if (!nilai) return void tolak(res, "data_salah", 400);
        type Hasil = {
            salah?: [kode: string, status: number, lain?: Record<string, unknown>];
            slot?: SlotSeat;
        };
        const [asal] = await db
            .select({ stage: recSlot.stage })
            .from(recSlot)
            .where(and(eq(recSlot.id, id), eq(recSlot.editionId, edisi.id)))
            .limit(1);
        if (!asal) return void tolak(res, "tidak_ditemukan", 404);
        const { salah, slot } = await db.transaction(async (tx): Promise<Hasil> => {
            await antrePlotting(tx, edisi.id, asal.stage);
            // Under the room's row lock, so a CaAs who picks it in this moment is counted or finds it gone.
            const [r] = await tx
                .select()
                .from(recSlot)
                .where(and(eq(recSlot.id, id), eq(recSlot.editionId, edisi.id)))
                .for("update");
            if (!r) return { salah: ["tidak_ditemukan", 404] };
            const terisi = await hitungKursi(tx, r.id);
            if (b.op === "delete") {
                if (terisi > 0 && !bebas()) return { salah: ["slot_terisi", 409] };
                // A room made from this slot goes with it (cascade), but what hangs off the room does not: clear it first,
                // or a strike or a judge job in the room makes the delete fail (Latihan's free mode skips the seats check above).
                await kosongkanRuang(tx as unknown as RuangDb, { slotIds: [r.id] });
                await tx.delete(recSlot).where(eq(recSlot.id, r.id));
                return {};
            }
            // The Stepper never goes below the seats taken.
            if (nilai.capacity !== undefined && nilai.capacity < terisi && !bebas())
                return { salah: ["slot_terisi", 409, { taken: terisi }] };
            if ((nilai.endsAt ?? r.endsAt) <= (nilai.startsAt ?? r.startsAt))
                return { salah: ["data_salah", 400, { field: "endsAt" }] };
            const [baru] = await tx.update(recSlot).set(nilai).where(eq(recSlot.id, r.id)).returning();
            return { slot: { ...info(baru), taken: terisi } };
        });
        if (salah) return void tolak(res, ...salah);
        await writeAudit(s.nim, b.op === "delete" ? "rec_slot_hapus" : "rec_slot_ubah", { id });
        return void res.status(200).json({ ok: true, ...(slot && { slot }) });
    }

    if (b.op === "move") {
        const stage = tahap(b.stage);
        const candidateId = Number(b.candidateId);
        const tujuan = b.toSlot === null ? null : Number(b.toSlot);
        if (!stage || !Number.isInteger(candidateId) || candidateId <= 0) return void tolak(res, "data_salah", 400);
        if (tujuan !== null && (!Number.isInteger(tujuan) || tujuan <= 0))
            return void tolak(res, "data_salah", 400, { field: "toSlot" });
        // Where the screen showed them: elsewhere by now means a colleague, or the CaAs, was first.
        const dari = b.from === undefined || b.from === null ? b.from : Number(b.from);
        const [k] = await db
            .select({ id: recCandidate.id })
            .from(recCandidate)
            .where(and(eq(recCandidate.id, candidateId), eq(recCandidate.editionId, edisi.id)))
            .limit(1);
        if (!k) return void tolak(res, "tidak_ditemukan", 404);
        let kode = "ok";
        const kursiTetap: number[] = [];
        try {
            await db.transaction(async (tx) => {
                await antrePlotting(tx, edisi.id, stage);
                const [punya] = await tx
                    .select({ id: recSlotAssignment.id, slotId: recSlotAssignment.slotId })
                    .from(recSlotAssignment)
                    .where(and(eq(recSlotAssignment.candidateId, k.id), eq(recSlotAssignment.stage, stage)))
                    .limit(1);
                if (dari !== undefined && dari !== (punya?.slotId ?? null)) return void (kode = "berubah");
                if (tujuan === null) {
                    await tx
                        .delete(recSlotAssignment)
                        .where(and(eq(recSlotAssignment.candidateId, k.id), eq(recSlotAssignment.stage, stage)));
                } else {
                    const [ke] = await tx
                        .select()
                        .from(recSlot)
                        .where(and(eq(recSlot.id, tujuan), eq(recSlot.editionId, edisi.id)))
                        .for("update");
                    if (!ke || ke.stage !== stage) return void (kode = "slot_salah");
                    const [{ n }] = await tx
                        .select({ n: sql<number>`count(*)::int` })
                        .from(recSlotAssignment)
                        .where(eq(recSlotAssignment.slotId, ke.id));
                    if (punya?.slotId === ke.id) return;
                    // Panitia may go over a full slot, but they say so first.
                    if (n >= ke.capacity && b.over !== true && !bebas()) return void (kode = "penuh");
                    if (punya)
                        await tx
                            .update(recSlotAssignment)
                            .set({
                                slotId: ke.id,
                                via: "panitia",
                                by: s.nim,
                                at: now,
                                // Two CaAs of one session never teach with the same code variant.
                                varian: sql`case when exists (select 1 from rec_slot_assignment x where x.slot_id = ${ke.id} and x.varian = rec_slot_assignment.varian) then null else varian end`,
                            })
                            .where(eq(recSlotAssignment.id, punya.id));
                    else
                        await tx.insert(recSlotAssignment).values({
                            slotId: ke.id,
                            candidateId: k.id,
                            stage,
                            via: "panitia",
                            by: s.nim,
                            at: now,
                        });
                }
                if (stage === "tes_tulis" && (await sinkronKursi(tx, k.id, tujuan)).tetap) kursiTetap.push(k.id);
                // Whatever they asked for no longer applies once Panitia placed them.
                await tx
                    .update(recSlotChange)
                    .set({ status: "withdrawn", decidedBy: s.nim, decidedAt: now, note: "Dipindah Panitia" })
                    .where(
                        and(
                            eq(recSlotChange.candidateId, k.id),
                            eq(recSlotChange.stage, stage),
                            eq(recSlotChange.status, "open"),
                        ),
                    );
            });
        } catch (e) {
            // The CaAs picked a seat in the same moment.
            if (pgErrorCode(e) !== "23505") throw e;
            kode = "berubah";
        }
        if (kode !== "ok") return void tolak(res, kode, kode === "slot_salah" ? 404 : 409);
        await writeAudit(s.nim, "rec_slot_pindah", {
            candidateId: k.id,
            stage,
            to: tujuan,
            ...(kursiTetap.length ? { kursiTetap } : {}),
        });
        return void res.status(200).json({ ok: true, ...(kursiTetap.length ? { kursiTetap } : {}) });
    }

    if (b.op === "window") {
        const stage = tahap(b.stage);
        const e = stage ? pickEvent(events, stage) : null;
        if (!stage || !e || (b.mode !== "extend" && b.mode !== "close")) return void tolak(res, "data_salah", 400);
        const { tanggal, jam } = tanggalWib(now);
        const lama = e;
        let akhir: string;
        let jamAkhir: string;
        if (b.mode === "extend") {
            // One more day, counted from today when the window had already run out.
            akhir = addDays(e.endsOn >= tanggal ? e.endsOn : tanggal, 1);
            jamAkhir = "23:59";
        } else {
            const { opensAt } = pickWindow(e);
            if (now < opensAt) return void tolak(res, "jendela_tutup", 409);
            akhir = tanggal;
            jamAkhir = jam;
            // The window cannot end at or before the moment it opened.
            if (akhir === e.startsOn && jamAkhir <= (e.dayStart ?? "00:00"))
                return void tolak(res, "jendela_tutup", 409);
        }
        await db
            .update(recEvent)
            .set({ dayStart: e.dayStart ?? "00:00", endsOn: akhir, dayEnd: jamAkhir, updatedBy: s.nim, updatedAt: now })
            .where(and(eq(recEvent.id, e.id), eq(recEvent.editionId, edisi.id)));
        await db.insert(recEventLog).values({
            editionId: edisi.id,
            eventId: e.id,
            who: s.nim,
            before: lama,
            after: { ...lama, dayStart: e.dayStart ?? "00:00", endsOn: akhir, dayEnd: jamAkhir },
        });
        await writeAudit(s.nim, "rec_jendela_pilih", { stage, mode: b.mode });
        return void res.status(200).json({ ok: true, endsOn: akhir, dayEnd: jamAkhir });
    }

    tolak(res, "data_salah", 400, { field: "op" });
}

/** POST slot-autofill { stage, undo? }: Auto Isi for those who did not pick, or one Urungkan of the last run. */
export async function handleIsiOtomatis(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const stage = tahap(b.stage);
    if (!stage) return void tolak(res, "data_salah", 400, { field: "stage" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "plotting")) return;
    const now = new Date();

    const kursiTetap: number[] = [];
    if (b.undo !== undefined) {
        const at = waktu(b.undo);
        if (!at) return void tolak(res, "data_salah", 400, { field: "undo" });
        const slots = await db
            .select({ id: recSlot.id })
            .from(recSlot)
            .where(and(eq(recSlot.editionId, edisi.id), eq(recSlot.stage, stage)));
        if (slots.length) {
            const ids = slots.map((x) => x.id);
            const kena = and(
                inArray(recSlotAssignment.slotId, ids),
                eq(recSlotAssignment.via, "auto"),
                eq(recSlotAssignment.at, at),
            );
            await db.transaction(async (tx) => {
                await antrePlotting(tx, edisi.id, stage);
                const dicabut = await tx
                    .select({ c: recSlotAssignment.candidateId })
                    .from(recSlotAssignment)
                    .where(kena);
                await tx.delete(recSlotAssignment).where(kena);
                if (stage === "tes_tulis")
                    for (const x of dicabut) if ((await sinkronKursi(tx, x.c, null)).tetap) kursiTetap.push(x.c);
            });
        }
        await writeAudit(s.nim, "rec_isi_batal", {
            stage,
            ...(kursiTetap.length ? { kursiTetap } : {}),
        });
        return void res.status(200).json({
            ok: true,
            placed: 0,
            left: 0,
            at: null,
            ...(kursiTetap.length ? { kursiTetap } : {}),
        });
    }

    const events = await muatEvents(db, edisi.id);
    let hasil = { placed: [] as { candidateId: number; slotId: number }[], left: [] as number[] };
    await db.transaction(async (tx) => {
        await antrePlotting(tx, edisi.id, stage);
        // Lock the stage's slots in id order so two runs (or a pick) cannot interleave their counts.
        const kunci = (
            await tx
                .select()
                .from(recSlot)
                .where(and(eq(recSlot.editionId, edisi.id), eq(recSlot.stage, stage)))
                .orderBy(asc(recSlot.id))
                .for("update")
        ).filter((x) => bisaDipilih(info(x), events, now));
        const hitung = !kunci.length
            ? []
            : await tx
                  .select({ slotId: recSlotAssignment.slotId, n: sql<number>`count(*)::int` })
                  .from(recSlotAssignment)
                  .where(
                      inArray(
                          recSlotAssignment.slotId,
                          kunci.map((x) => x.id),
                      ),
                  )
                  .groupBy(recSlotAssignment.slotId);
        const peta = new Map(hitung.map((h) => [h.slotId, h.n]));
        // Through tx, so the slot rows locked above never wait on a second pool connection.
        const peserta = await muatPeserta(tx as unknown as Db, edisi.id, stage, events, now);
        const sudah = await tx
            .select({ c: recSlotAssignment.candidateId })
            .from(recSlotAssignment)
            .where(eq(recSlotAssignment.stage, stage));
        const punya = new Set(sudah.map((x) => x.c));
        const belum = peserta.filter((c) => !punya.has(c.candidateId)).map((c) => ({ id: c.candidateId, nim: c.nim }));
        hasil = autoFill(
            belum,
            kunci.map((x) => ({ ...info(x), taken: peta.get(x.id) ?? 0 })),
        );
        if (hasil.placed.length)
            await tx.insert(recSlotAssignment).values(
                hasil.placed.map((x) => ({
                    slotId: x.slotId,
                    candidateId: x.candidateId,
                    stage,
                    via: "auto" as const,
                    by: s.nim,
                    at: now,
                })),
            );
        if (stage === "tes_tulis")
            for (const x of hasil.placed)
                if ((await sinkronKursi(tx, x.candidateId, x.slotId)).tetap) kursiTetap.push(x.candidateId);
    });
    await writeAudit(s.nim, "rec_isi_otomatis", {
        stage,
        placed: hasil.placed.length,
        ...(kursiTetap.length ? { kursiTetap } : {}),
    });
    res.status(200).json({
        ok: true,
        placed: hasil.placed.length,
        left: hasil.left.length,
        at: hasil.placed.length ? now.toISOString() : null,
        ...(kursiTetap.length ? { kursiTetap } : {}),
    });
}
