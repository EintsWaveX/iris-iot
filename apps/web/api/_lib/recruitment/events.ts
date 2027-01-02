/**
 * The edition's calendar (Ketua and Acara). Editing or deleting an event whose stage has started asks for
 * `confirm: true` and is written to rec_event_log.
 *
 * POST event-save    { id?, ...event, confirm? }
 * POST event-move    { id, startsOn, endsOn, confirm? }
 * POST event-delete  { id, confirm? }
 */
// ===== Imports =====

import { and, count, eq, inArray, ne, sql } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { revealAtFor } from "../../../src/lib/recruitment/admission/cutting.js";
import { lite } from "../../../src/lib/recruitment/banner.js";
import { tahapSudahMulai } from "../../../src/lib/recruitment/gates.js";
import { presentasiEvent } from "../../../src/lib/recruitment/tubes/tubes.js";
import type { EventSaveRequest, RecEvent } from "../../../src/lib/recruitment/types.js";
import { cekEvent } from "../../../src/lib/recruitment/validate.js";
import {
    recAttendance,
    recCandidate,
    recEvent,
    recEventLog,
    recSlot,
    recStageResult,
} from "../../../src/lib/schema.js";
import { tanggalValid } from "../../../src/lib/team/lab-profile.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { eventDariRow, muatEvents, wajibEdisi } from "./data.js";
import { muatPelaku, wajibHak } from "./rights.js";
import { geserMeja } from "./tubes-common.js";

// ===== Types =====

type Perubahan = Omit<RecEvent, "id" | "sort" | "versi"> & { sort?: number };

// ===== Helpers =====

/**
 * The sealed envelopes that wait for this Pengumuman: locked, still closed, and set to its old time.
 * One with a time of its own (a rehearsal) or already open stays as it is.
 */
function amplopIkut(
    db: Pick<Db, "select">,
    edisiId: number,
    events: RecEvent[],
    lama: RecEvent | null,
    baru: Perubahan | null,
    now: Date,
) {
    if (!lama || !baru) return [];
    const sesudah = events.map((e) => (e.id === lama.id ? { ...e, ...baru } : e));
    return [...new Set([lama, baru].flatMap((e) => (e.kind === "announcement" ? e.stage : null)))]
        .filter((s) => s !== null)
        .flatMap((stage) => {
            const dari = revealAtFor(events, stage);
            const ke = revealAtFor(sesudah, stage);
            if (!dari || !ke || dari <= now || +dari === +ke) return [];
            const milikEdisi = db
                .select({ id: recCandidate.id })
                .from(recCandidate)
                .where(eq(recCandidate.editionId, edisiId));
            return {
                ke,
                // Whoever may lock a stage's results decides when they open, not everyone who may edit the calendar.
                hak: stage === "penerimaan" ? ("accept" as const) : ("cuttingLock" as const),
                yang: and(
                    eq(recStageResult.stage, stage),
                    eq(recStageResult.locked, true),
                    eq(recStageResult.revealAt, dari),
                    inArray(recStageResult.candidateId, milikEdisi),
                ),
            };
        });
}

/**
 * Writes one calendar change. When the event's stage has started it needs
 * `confirm: true` first, and the before and after go to rec_event_log.
 * An event someone else changed meanwhile is refused with `berubah`.
 */
async function ubahKalender(
    res: ApiResponse,
    s: SessionPayload,
    b: Record<string, unknown>,
    jalan: (
        events: RecEvent[],
    ) => { lama: RecEvent | null; baru: Perubahan | null; dulu?: EventSaveRequest["dulu"] } | "tidak_ada",
) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "calendar")) return;
    const events = await muatEvents(db, edisi.id);
    const hasil = jalan(events);
    if (hasil === "tidak_ada") return tolak(res, "tidak_ditemukan", 404);
    const { lama, baru, dulu } = hasil;
    const berubah = async () => {
        const kini = (await muatEvents(db, edisi.id)).find((e) => e.id === lama!.id) ?? null;
        return tolak(res, "berubah", 409, { event: kini });
    };
    if (lama && b.versi !== undefined && b.versi !== lama.versi) return berubah();
    // Deleting an event deletes its attendance and unties its rooms, and no undo brings those back.
    if (lama && !baru) {
        const [[h], [r]] = await Promise.all([
            db
                .select({ n: count() })
                .from(recAttendance)
                .where(and(eq(recAttendance.eventId, lama.id), ne(recAttendance.via, "uji"))),
            db.select({ n: count() }).from(recSlot).where(eq(recSlot.eventId, lama.id)),
        ]);
        if (h?.n || r?.n) return tolak(res, "acara_dipakai", 409, { hadir: h?.n ?? 0, ruang: r?.n ?? 0 });
    }
    const now = new Date();
    const hitung = async (daftar: ReturnType<typeof amplopIkut>) => {
        let n = 0;
        for (const a of daftar) {
            const [x] = await db.select({ n: count() }).from(recStageResult).where(a.yang);
            n += x?.n ?? 0;
        }
        return n;
    };
    const semua = amplopIkut(db, edisi.id, events, lama, baru, now);
    // One locked after this count stays on its time: `ikut` leaves out what the caller may not move.
    if (await hitung(semua.filter((a) => !p!.hak[a.hak]))) return tolak(res, "amplop_hak", 403);
    // A time that has passed would open the sealed results at once, and no undo closes them again.
    const terbuka = await hitung(semua.filter((a) => a.ke <= now));
    if (terbuka) return tolak(res, "amplop_lewat", 409, { amplop: terbuka });
    const ikut = semua.filter((a) => a.ke > now && p!.hak[a.hak]);
    const mulai = (!!lama && tahapSudahMulai(events, lama, now)) || (!!baru && tahapSudahMulai(events, baru, now));
    if (mulai && b.confirm !== true) {
        return tolak(res, "perlu_konfirmasi", 409, {
            event: lite((lama ?? { ...baru!, id: 0, sort: 0 }) as RecEvent),
            amplop: await hitung(ikut),
        });
    }

    let tersimpan: RecEvent | null = null;
    let amplop = 0;
    const ditulis = {
        updatedBy: s.nim,
        updatedAt: now,
    };
    // The version goes into the write itself: two saves at the same instant cannot both pass the check above.
    const versiIni = lama && [
        eq(recEvent.id, lama.id),
        eq(recEvent.editionId, edisi.id),
        sql`date_trunc('milliseconds', ${recEvent.updatedAt}) = ${lama.versi}::timestamptz`,
    ];
    if (baru && lama) {
        const r = await db.transaction(async (tx) => {
            const [x] = await tx
                .update(recEvent)
                .set({ ...baru, color: baru.color, ...ditulis })
                .where(and(...versiIni!))
                .returning();
            if (x)
                for (const a of ikut)
                    amplop += (
                        await tx
                            .update(recStageResult)
                            .set({ revealAt: a.ke })
                            .where(a.yang)
                            .returning({ id: recStageResult.candidateId })
                    ).length;
            if (x && lama.id === presentasiEvent(events)?.id) await geserMeja(tx as unknown as Db, edisi.id, baru);
            return x;
        });
        if (!r) return berubah();
        tersimpan = eventDariRow(r);
    } else if (baru) {
        const sort = Math.max(-1, ...events.map((e) => e.sort)) + 1;
        if (dulu) {
            const [x] = await db.select({ n: sql<string>`last_value` }).from(sql`rec_event_id_seq`);
            if (dulu.id > Number(x?.n ?? 0)) return tolak(res, "data_salah", 400, { field: "dulu" });
        }
        const [r] = await db
            .insert(recEvent)
            .values({ ...baru, sort, ...dulu, editionId: edisi.id, ...ditulis })
            .onConflictDoNothing()
            .returning();
        if (!r) return tolak(res, "berubah", 409, { event: events.find((e) => e.id === dulu?.id) ?? null });
        tersimpan = eventDariRow(r);
    } else if (lama) {
        const hilang = await db
            .delete(recEvent)
            .where(and(...versiIni!))
            .returning({ id: recEvent.id });
        if (!hilang.length) return berubah();
    }
    if (mulai) {
        await db.insert(recEventLog).values({
            editionId: edisi.id,
            eventId: (lama ?? tersimpan)!.id,
            who: s.nim,
            before: lama,
            after: tersimpan,
        });
    }
    await writeAudit(s.nim, lama && !baru ? "rec_acara_hapus" : "rec_acara_simpan", {
        id: (lama ?? tersimpan)!.id,
        title: (lama ?? tersimpan)!.title,
        logged: mulai,
        amplop,
    });
    res.status(200).json({ ok: true, event: tersimpan, logged: mulai, amplop });
}

// ===== Handlers =====

export async function handleAcaraSimpan(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const bersih = cekEvent(b);
    if (!bersih.ok) return tolak(res, "data_salah", 400, { field: bersih.field });
    const id = b.id === undefined || b.id === null ? null : Number(b.id);
    if (id !== null && (!Number.isInteger(id) || id <= 0)) return tolak(res, "data_salah", 400, { field: "id" });
    const d = b.dulu as EventSaveRequest["dulu"];
    if (d && !(Number.isInteger(d.id) && d.id > 0 && Number.isInteger(d.sort) && d.sort >= 0))
        return tolak(res, "data_salah", 400, { field: "dulu" });
    const dulu = d && { id: d.id, sort: d.sort };
    return ubahKalender(res, s, b, (events) => {
        const lama = id === null ? null : (events.find((e) => e.id === id) ?? null);
        if (id !== null && !lama) return "tidak_ada";
        const gates =
            b.gates !== undefined
                ? bersih.event.gates
                : (lama?.gates ?? (bersih.event.kind === "registration" ? (["daftar"] as const) : []));
        return { lama, baru: { ...bersih.event, gates: [...gates] }, dulu };
    });
}

export async function handleAcaraGeser(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const id = Number(b.id);
    if (!Number.isInteger(id) || id <= 0) return tolak(res, "data_salah", 400, { field: "id" });
    if (!tanggalValid(b.startsOn)) return tolak(res, "data_salah", 400, { field: "startsOn" });
    if (!tanggalValid(b.endsOn) || b.endsOn < b.startsOn) return tolak(res, "data_salah", 400, { field: "endsOn" });
    return ubahKalender(res, s, b, (events) => {
        const lama = events.find((e) => e.id === id);
        if (!lama) return "tidak_ada";
        const { id: _id, sort: _sort, versi: _versi, ...sisa } = lama;
        return { lama, baru: { ...sisa, startsOn: b.startsOn as string, endsOn: b.endsOn as string } };
    });
}

export async function handleAcaraHapus(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const id = Number(b.id);
    if (!Number.isInteger(id) || id <= 0) return tolak(res, "data_salah", 400, { field: "id" });
    return ubahKalender(res, s, b, (events) => {
        const lama = events.find((e) => e.id === id);
        return lama ? { lama, baru: null } : "tidak_ada";
    });
}
