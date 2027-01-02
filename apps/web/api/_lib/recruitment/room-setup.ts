/**
 * Making, changing and deleting an exam room (the right plotPengawas).
 *
 * POST room-setup   { slotId?, rehearsal?, title?, pengawas, hotspots? }
 * POST room-delete  { id }  a room nobody has run, or a practice room that is not running
 */
// ===== Imports =====

import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "../../../src/lib/db.js";
import { writeAudit } from "../../../src/lib/auth.js";
import { acakId } from "../../../src/lib/live/tickets.js";
import { seatHotspotId, validHotspot, toView } from "../../../src/lib/recruitment/exam/hotspot.js";
import type { RoomHotspot } from "../../../src/lib/recruitment/exam/room-types.js";
import { newRoomState } from "../../../src/lib/recruitment/exam/room.js";
import { contohBiodata } from "../../../src/lib/recruitment/practice.js";
import { bolehDuduk } from "../../../src/lib/recruitment/rights.js";
import {
    recSlot,
    recExamRoom,
    asisten,
    recExamSeat,
    recSlotExaminer,
    recCandidate,
    recStrike,
    recAccount,
    recAnswer,
    recCSubmission,
    recLivecode,
    recCompileJob,
    recMqttJob,
    recSlotAssignment,
} from "../../../src/lib/schema.js";
import type { RecSlotRow, RecExamRoomRow } from "../../../src/lib/schema.js";
import { tolak, jsonBody } from "../shared/http.js";
import { bungkus } from "../shared/secrets.js";
import { konteksLatihan } from "./practice-context.js";
import {
    idOk,
    bisaSetup,
    nimOk,
    muatRuang,
    muatPengawas,
    ruangBerjalan,
    namaAsisten,
    tutupRuangUjian,
} from "./room-common.js";
import type { Ctx } from "./room-common.js";

// ===== Types =====

type Susun = { ok: true; value: RoomHotspot[] } | { ok: false; field: string; kode: string };

// ===== Constants =====

const LABEL_HOTSPOT = "rec-hotspot";

// ===== Helpers =====

/**
 * The hotspots the Panitia typed, merged with what is stored: a missing
 * password keeps the sealed one, a row a candidate typed stays as they typed
 * it (only its removal counts), and every password is sealed here.
 */
export function susunHotspot(
    roomId: number,
    lama: readonly RoomHotspot[],
    masuk: unknown,
    seatIds: readonly number[],
    newId: () => string = () =>
        `h-${acakId()
            .replace(/[^A-Za-z0-9]/g, "")
            .slice(0, 6)}`,
): Susun {
    if (!Array.isArray(masuk) || masuk.length > 40) return { ok: false, field: "hotspots", kode: "data_salah" };
    const out: RoomHotspot[] = [];
    const pakai = new Set<string>();
    for (const [i, x] of (masuk as Record<string, unknown>[]).entries()) {
        const field = `hotspots.${i}`;
        const seat = x?.owner && typeof x.owner === "object" ? Number((x.owner as { seat?: unknown }).seat) : null;
        const id = seat !== null ? seatHotspotId(seat) : typeof x?.id === "string" ? x.id : newId();
        if (pakai.has(id) || !/^[A-Za-z0-9-]{1,24}$/.test(id)) return { ok: false, field, kode: "data_salah" };
        pakai.add(id);
        const ada = lama.find((h) => h.id === id);
        if (ada?.by === "cand") {
            out.push(ada);
            continue;
        }
        if (seat !== null && !(idOk(seat) && seatIds.includes(seat)))
            return { ok: false, field: `${field}.owner`, kode: "kursi_tak_dikenal" };
        if (seat === null && !(typeof x?.owner === "string" && /^[A-Za-z0-9]{1,8}$/.test(x.owner)))
            return { ok: false, field: `${field}.owner`, kode: "data_salah" };
        const pass = typeof x?.pass === "string" && x.pass !== "" ? x.pass : undefined;
        const salah = validHotspot(String(x?.ssid ?? ""), pass);
        if (salah.length) return { ok: false, field: `${field}.${salah[0].field}`, kode: salah[0].kode };
        if (!pass && !ada?.pass) return { ok: false, field: `${field}.pass`, kode: "sandi_salah" };
        const cap = Number(x?.cap);
        if (seat === null && !(Number.isInteger(cap) && cap >= 1 && cap <= 30))
            return { ok: false, field: `${field}.cap`, kode: "data_salah" };
        out.push({
            id,
            owner: seat !== null ? { seat } : (x.owner as string),
            ssid: String(x.ssid).trim(),
            pass: pass ? bungkus(pass, `${roomId}:${id}`, LABEL_HOTSPOT) : ada!.pass,
            cap: seat !== null ? 0 : cap,
            ...(seat !== null ? { by: "master" as const } : {}),
        });
    }
    return { ok: true, value: out };
}

/** Whether any of these seats holds a saved answer or a Submit. */
export async function adaKerjaan(db: Pick<Db, "select">, ids: number[]): Promise<boolean> {
    const [[jawab], [kirim]] = await Promise.all([
        db
            .select({ n: sql<number>`count(*)::int` })
            .from(recAnswer)
            .where(inArray(recAnswer.seatId, ids)),
        db
            .select({ n: sql<number>`count(*)::int` })
            .from(recCSubmission)
            .where(and(inArray(recCSubmission.seatId, ids), eq(recCSubmission.kind, "submit"))),
    ]);
    return Number(jawab?.n ?? 0) + Number(kirim?.n ?? 0) > 0;
}

// ===== Handlers =====

export async function aturRuang({ req, res, s, db, edisi, p }: Ctx) {
    if (!bisaSetup(p)) return void tolak(res, "tanpa_hak", 403, { hak: "plotPengawas" });
    const b = jsonBody(req);
    const rehearsal = b.rehearsal === true;
    const slotId = b.slotId === undefined || b.slotId === null ? null : Number(b.slotId);
    if (slotId !== null && !idOk(slotId)) return void tolak(res, "data_salah", 400, { field: "slotId" });
    if (!rehearsal && slotId === null) return void tolak(res, "data_salah", 400, { field: "slotId" });
    if (rehearsal && slotId !== null) return void tolak(res, "data_salah", 400, { field: "slotId" });
    const roomId = b.id === undefined ? null : Number(b.id);
    if (roomId !== null && !idOk(roomId)) return void tolak(res, "data_salah", 400, { field: "id" });
    const pengawas = b.pengawas === undefined ? null : b.pengawas;
    if (pengawas !== null && (!Array.isArray(pengawas) || !pengawas.every(nimOk) || pengawas.length > 20))
        return void tolak(res, "data_salah", 400, { field: "pengawas" });
    // The proctors the page showed: when a colleague changed them meanwhile, neither list may win unseen.
    const dari = b.dari;
    if (dari !== undefined && !(Array.isArray(dari) && dari.every(nimOk)))
        return void tolak(res, "data_salah", 400, { field: "dari" });
    // Practice only: who tries the exam (their sample CaAs gets a seat in this room).
    const pesertaRaw = b.peserta === undefined ? [] : b.peserta;
    if (!Array.isArray(pesertaRaw) || !pesertaRaw.every(nimOk) || pesertaRaw.length > 40)
        return void tolak(res, "data_salah", 400, { field: "peserta" });
    const peserta = [...new Set(pesertaRaw as string[])];
    // Practice only: who leaves this room (their practice seat goes, and what hangs off it).
    const lepasRaw = b.lepas === undefined ? [] : b.lepas;
    if (!Array.isArray(lepasRaw) || !lepasRaw.every(nimOk) || lepasRaw.length > 40)
        return void tolak(res, "data_salah", 400, { field: "lepas" });
    const lepas = [...new Set(lepasRaw as string[])].filter((n) => !peserta.includes(n));
    const tanpaKandidat: string[] = [];
    const sedangJalan: string[] = [];

    let slot: RecSlotRow | null = null;
    if (slotId !== null) {
        [slot = null] = await db
            .select()
            .from(recSlot)
            .where(and(eq(recSlot.id, slotId), eq(recSlot.editionId, edisi.id), eq(recSlot.stage, "tes_tulis")))
            .limit(1);
        if (!slot) return void tolak(res, "slot_salah", 404);
    }
    let room: RecExamRoomRow | null = null;
    if (roomId !== null) room = (await muatRuang(db, edisi.id, roomId))?.room ?? null;
    else if (slot) [room = null] = await db.select().from(recExamRoom).where(eq(recExamRoom.slotId, slot.id)).limit(1);
    if (roomId !== null && !room) return void tolak(res, "tidak_ditemukan", 404);
    if (room && room.state.stage === "finished") return void tolak(res, "tahap_salah", 409);

    if (pengawas !== null) {
        const aktif = pengawas.length
            ? await db
                  .select({ nim: asisten.nim, status: asisten.status })
                  .from(asisten)
                  .where(inArray(asisten.nim, pengawas))
            : [];
        const bukan = pengawas.find((n) => !aktif.some((a) => a.nim === n && bolehDuduk(a.status)));
        if (bukan) return void tolak(res, "bukan_pengawas", 400, { nim: bukan });
    }
    const title =
        typeof b.title === "string" && b.title.trim()
            ? b.title.trim().slice(0, 60)
            : (room?.title ?? slot?.room ?? "Ruang Latihan");

    let hasil: RecExamRoomRow | null = room;
    let galat: { field: string; kode: string; kini?: string[] } | null = null;
    await db.transaction(async (tx) => {
        if (!room) {
            const [baru] = await tx
                .insert(recExamRoom)
                .values({
                    editionId: edisi.id,
                    slotId,
                    title,
                    rehearsal,
                    state: newRoomState(),
                    hotspots: [],
                    createdBy: s.nim,
                })
                .returning();
            hasil = baru;
        }
        const r = hasil!;
        if (room && pengawas !== null && dari !== undefined) {
            await tx.select().from(recExamRoom).where(eq(recExamRoom.id, r.id)).for("update");
            const kini = (await muatPengawas(tx as unknown as Db, r)).map((x) => x.nim);
            if (kini.length !== dari.length || kini.some((n) => !dari.includes(n)))
                return void (galat = { field: "dari", kode: "berubah", kini });
        }
        if (b.hotspots !== undefined) {
            const seatRows = await tx
                .select({ id: recExamSeat.id })
                .from(recExamSeat)
                .where(eq(recExamSeat.roomId, r.id));
            const susun = susunHotspot(
                r.id,
                r.hotspots,
                b.hotspots,
                seatRows.map((x) => x.id),
            );
            if (!susun.ok) return void (galat = susun);
            await tx
                .update(recExamRoom)
                .set({ hotspots: susun.value, updatedAt: new Date() })
                .where(eq(recExamRoom.id, r.id));
        }
        if (room && b.title !== undefined) {
            await tx.update(recExamRoom).set({ title, updatedAt: new Date() }).where(eq(recExamRoom.id, r.id));
        }
        if (pengawas !== null) {
            const uniq = [...new Set(pengawas)];
            // The room moves on: a Master action that read the state before this must not write it back.
            const naikSeq = sql`jsonb_set(${recExamRoom.state}, '{seq}', to_jsonb((${recExamRoom.state}->>'seq')::int + 1))`;
            if (r.slotId !== null) {
                await tx
                    .delete(recSlotExaminer)
                    .where(and(eq(recSlotExaminer.slotId, r.slotId), eq(recSlotExaminer.role, "pengawas")));
                if (uniq.length)
                    await tx.insert(recSlotExaminer).values(uniq.map((n) => ({ slotId: r.slotId!, asistenNim: n })));
            } else {
                // A practice room has no slot: its pengawas live in its own state.
                await tx
                    .update(recExamRoom)
                    .set({
                        state: sql`jsonb_set(${naikSeq}, '{latihanPengawas}', ${JSON.stringify(uniq)}::jsonb, true)`,
                        updatedAt: new Date(),
                    })
                    .where(eq(recExamRoom.id, r.id));
            }
            // Someone taken off the pengawas can no longer hold the Master seat of a real room.
            if (r.slotId !== null && r.state.master && !uniq.includes(r.state.master.nim))
                await tx
                    .update(recExamRoom)
                    .set({ state: sql`jsonb_set(${naikSeq}, '{master}', 'null'::jsonb, true)` })
                    .where(eq(recExamRoom.id, r.id));
        }
        if (lepas.length && r.rehearsal && room) {
            // Only while nothing is on the clock: a seat mid-part keeps its place.
            if (ruangBerjalan(r.state, Date.now())) return void (galat = { field: "lepas", kode: "ruang_berjalan" });
            const keluar = await tx
                .select({ id: recCandidate.id })
                .from(recCandidate)
                .where(and(eq(recCandidate.editionId, edisi.id), inArray(recCandidate.nim, lepas)));
            if (keluar.length) {
                const kursi = await tx
                    .select({ id: recExamSeat.id })
                    .from(recExamSeat)
                    .where(
                        and(
                            eq(recExamSeat.roomId, r.id),
                            eq(recExamSeat.rehearsal, true),
                            inArray(
                                recExamSeat.candidateId,
                                keluar.map((k) => k.id),
                            ),
                        ),
                    );
                if (kursi.length) {
                    const ids = kursi.map((k) => k.id);
                    await tx.delete(recStrike).where(inArray(recStrike.seatId, ids));
                    await tx.delete(recExamSeat).where(inArray(recExamSeat.id, ids));
                }
            }
        }
        if (peserta.length && r.rehearsal) {
            const cands = await tx
                .select({ id: recCandidate.id, nim: recCandidate.nim })
                .from(recCandidate)
                .where(and(eq(recCandidate.editionId, edisi.id), inArray(recCandidate.nim, peserta)));
            const orangDi = await namaAsisten(tx as unknown as Db, peserta);
            for (const nim of peserta) {
                let k = cands.find((c) => c.nim === nim);
                if (!k) {
                    // In Mode Latihan an Asisten who joined after the edition was made has no sample CaAs yet:
                    // make one now, on the test stage, so they can be seated and practice as a CaAs.
                    const nm = orangDi.get(nim);
                    if (!konteksLatihan() || !nm) {
                        tanpaKandidat.push(nim);
                        continue;
                    }
                    await tx.insert(recAccount).values({ nim, nama: nm.nama }).onConflictDoNothing();
                    [k] = await tx
                        .insert(recCandidate)
                        .values({
                            editionId: edisi.id,
                            nim,
                            biodata: contohBiodata(nim, nm.nama),
                            status: "approved" as const,
                            currentStage: "tes_tulis" as const,
                            reviewedBy: s.nim,
                            reviewedAt: new Date(),
                        })
                        .returning({ id: recCandidate.id, nim: recCandidate.nim });
                }
                const [lama] = await tx
                    .select({ id: recExamSeat.id, roomId: recExamSeat.roomId })
                    .from(recExamSeat)
                    .where(
                        and(
                            eq(recExamSeat.editionId, edisi.id),
                            eq(recExamSeat.candidateId, k.id),
                            eq(recExamSeat.rehearsal, true),
                        ),
                    )
                    .limit(1);
                if (lama?.roomId === r.id) continue;
                if (lama) {
                    // One practice seat per person: start over in this room, unless the old one is mid-part.
                    const dari = await muatRuang(tx as unknown as Db, edisi.id, lama.roomId);
                    if (dari && ruangBerjalan(dari.room.state, Date.now())) {
                        sedangJalan.push(nim);
                        continue;
                    }
                    await tx.delete(recExamSeat).where(eq(recExamSeat.id, lama.id));
                }
                await tx
                    .insert(recExamSeat)
                    .values({ editionId: edisi.id, roomId: r.id, candidateId: k.id, rehearsal: true });
            }
        }
    });
    if (galat) {
        const g = galat as { field: string; kode: string };
        return void tolak(res, g.kode, ["ruang_berjalan", "berubah"].includes(g.kode) ? 409 : 400, g);
    }
    await writeAudit(s.nim, room ? "rec_ruang_ubah" : "rec_ruang_buat", { id: hasil!.id, slotId });
    const sesudah = await muatRuang(db, edisi.id, hasil!.id);
    const fin = sesudah?.room ?? hasil!;
    const pe = await muatPengawas(db, fin);
    res.status(200).json({
        ok: true,
        room: { id: fin.id, title: fin.title, rehearsal: fin.rehearsal },
        pengawas: pe.map((x) => ({ nim: x.nim, nama: x.nama, kode: x.kode })),
        hotspots: fin.hotspots.map(toView),
        peserta: { noCandidate: tanpaKandidat, busy: sedangJalan },
    });
}

/**
 * Delete a room completely: the room, its seats and everything that hangs off them. A room made by
 * mistake goes whatever its state (open, running, even a part ended): only a real room whose
 * candidates already have saved answers or judged submissions stays, since deleting it would throw
 * their work away. A practice room counts toward nobody's score, so it always goes.
 */
export async function hapusRuang({ req, res, s, db, edisi, p }: Ctx) {
    if (!bisaSetup(p)) return void tolak(res, "tanpa_hak", 403, { hak: "plotPengawas" });
    const id = Number(jsonBody(req).id);
    if (!idOk(id)) return void tolak(res, "data_salah", 400, { field: "id" });
    const muat = await muatRuang(db, edisi.id, id);
    if (!muat) return void tolak(res, "tidak_ditemukan", 404);
    const { room } = muat;
    if (!room.rehearsal) {
        const kursi = await db.select({ id: recExamSeat.id }).from(recExamSeat).where(eq(recExamSeat.roomId, room.id));
        // Submits stay with the room they were sent in, also when their seat moved on.
        const [kiriman] = await db
            .select({ id: recCSubmission.id })
            .from(recCSubmission)
            .where(eq(recCSubmission.roomId, room.id))
            .limit(1);
        if (
            kiriman ||
            (kursi.length &&
                (await adaKerjaan(
                    db,
                    kursi.map((k) => k.id),
                )))
        )
            return void tolak(res, "ruang_ada_jawaban", 409);
    }
    // The slot the room was made from goes with it, so the evening shows nothing of it. Only an empty one:
    // a slot with candidates seated in it is their booking, and Plotting keeps those (same rule as slot_terisi).
    let slotDihapus = false;
    await db.transaction(async (tx) => {
        await tx.delete(recStrike).where(eq(recStrike.roomId, room.id));
        await tx.delete(recCSubmission).where(eq(recCSubmission.roomId, room.id));
        await tx.delete(recLivecode).where(eq(recLivecode.roomId, room.id));
        await tx.delete(recCompileJob).where(eq(recCompileJob.roomId, room.id));
        await tx.delete(recMqttJob).where(eq(recMqttJob.roomId, room.id));
        await tx.delete(recExamSeat).where(eq(recExamSeat.roomId, room.id));
        await tx.delete(recExamRoom).where(eq(recExamRoom.id, room.id));
        if (room.slotId === null) return;
        const [[duduk], [lain]] = await Promise.all([
            tx
                .select({ n: sql<number>`count(*)::int` })
                .from(recSlotAssignment)
                .where(eq(recSlotAssignment.slotId, room.slotId)),
            tx
                .select({ n: sql<number>`count(*)::int` })
                .from(recExamRoom)
                .where(eq(recExamRoom.slotId, room.slotId)),
        ]);
        if (Number(duduk?.n ?? 0) > 0 || Number(lain?.n ?? 0) > 0) return;
        await tx.delete(recSlotExaminer).where(eq(recSlotExaminer.slotId, room.slotId));
        await tx.delete(recSlot).where(eq(recSlot.id, room.slotId));
        slotDihapus = true;
    });
    await writeAudit(s.nim, "rec_ruang_hapus", {
        id: room.id,
        title: room.title,
        rehearsal: room.rehearsal,
        slotId: slotDihapus ? room.slotId : null,
    });
    // Seats that were connected to the room are let go; quietly nothing without a relay.
    await tutupRuangUjian(room.id);
    return void res.status(200).json({ ok: true, slotDihapus });
}
