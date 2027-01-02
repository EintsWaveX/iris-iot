/**
 * POST /api/session/schedule: every change to the schedule (the jadwal right, checked by the caller). Each writes `audit`.
 *
 * { semester, hari, slot, ubah, geser? }  one slot (slot-edit.ts)
 * { semester, pindah: { dari: {hari, slot}, ke: {hari, slot} } }  a slot to a free day and session (slot-edit.ts)
 * { semester, teksDefault, ... }   the paste import; a slot keeps the module lists that still fit it
 * { semester, bergilir }           Per Modul's switch
 * { semester, pasanganModul: [{ hari, slot, modul }] }  Per Modul's lists, each slot's replaced whole; a module the slot
 *                                  already taught keeps its list
 * { semester, jumlahModul }        Per Modul's module count, 1 to 8; lists past it stay saved, unused
 * { semester, tundaModul: { senin, tunda } }  Deteksi Modul Otomatis (the Admin tier): postpones the week starting that
 *                                  Monday, or brings it back (module-postpone.ts)
 */
// ===== Imports =====

import { eq, inArray } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { boleh, hakPenuh } from "../../../src/lib/rights.js";
import { rencanaImpor, type RencanaImpor } from "../../../src/lib/schedule/import.js";
import { buildJadwal, semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { daftarModul, kolam, listSah, type AsistenModul } from "../../../src/lib/schedule/per-module.js";
import { hariIniWib } from "../../../src/lib/schedule/timetable.js";
import { seninSah } from "../../../src/lib/schedule/week.js";
import { asisten, audit, jadwal } from "../../../src/lib/schema.js";
import { tambahHari } from "../../../src/lib/tp/tp.js";
import { jsonBody, posInt, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { aturBergilir, aturJumlah, jumlahSah, konteksModul, modulDiajar } from "./module-pairing.js";
import { aturTunda } from "./module-postpone.js";
import { pindahSlot, ubahSlot } from "./slot-edit.js";
import { SEMESTER_RE } from "../../../src/lib/guards.js";

// ===== Helpers =====

/**
 * Deteksi Modul Otomatis: the Admin tier postpones a
 * week of the current semester (this week or a later one), or brings it
 * back while it hasn't ended.
 */
async function tundaModul(
    res: ApiResponse,
    db: Db,
    session: SessionPayload,
    semester: string,
    x: Record<string, unknown>,
) {
    const o = await muatOrang(session.nim);
    if (!o || !hakPenuh(o)) return tolak(res, "tidak_berhak", 403);
    const senin = typeof x.senin === "string" ? x.senin : "";
    if (!seninSah(senin) || typeof x.tunda !== "boolean") return tolak(res, "format_salah", 400);
    const hariIni = hariIniWib();
    if (semester !== semesterDariTanggal(hariIni) || tambahHari(senin, 5) < hariIni)
        return tolak(res, "format_salah", 400);
    await aturTunda(db, { semester, senin, tunda: x.tunda, nim: session.nim, hariIni });
    await writeAudit(session.nim, "jadwal_tunda_modul", { semester, senin, tunda: x.tunda });
    res.status(200).json({ ok: true });
}

/**
 * Jadwal › Per Modul (the jadwal right): the semester's switch, or the
 * module lists of some slots. Each slot's `modul` replaces its lists whole
 * ("1" to "4"; a module left out or null goes back to the default), and
 * every code must be one of the slot's own default Asisten.
 */
async function aturPasangan(
    res: ApiResponse,
    db: Db,
    session: SessionPayload,
    semester: string,
    body: Record<string, unknown>,
    kodePj?: string,
) {
    const o = await muatOrang(session.nim);
    if (!o || !(boleh(o, "jadwal") || kodePj)) return tolak(res, "tidak_berhak", 403);
    // The switch and the module count are the whole semester's.
    if (kodePj && (body.pasanganModul === undefined || body.bergilir !== undefined || body.jumlahModul !== undefined))
        return tolak(res, "tidak_berhak", 403);
    if (typeof body.bergilir === "boolean") {
        await aturBergilir(db, semester, body.bergilir, session.nim);
        await writeAudit(session.nim, "jadwal_pasangan_modul", { semester, bergilir: body.bergilir });
        res.status(200).json({ ok: true, bergilir: body.bergilir });
        return;
    }
    if (body.jumlahModul !== undefined) {
        const n = body.jumlahModul;
        if (typeof n !== "number" || jumlahSah(n) !== n) return tolak(res, "format_salah", 400);
        await aturJumlah(db, semester, n, session.nim);
        await writeAudit(session.nim, "jadwal_jumlah_modul", { semester, jumlahModul: n });
        res.status(200).json({ ok: true, jumlahModul: n });
        return;
    }
    const daftar = body.pasanganModul;
    if (!Array.isArray(daftar) || !daftar.length || daftar.length > 24) return tolak(res, "format_salah", 400);
    const sah = daftarModul((await konteksModul(db, semester)).jumlah).map(String);
    const rows = await db.select().from(jadwal).where(eq(jadwal.semester, semester));
    const diajar = await modulDiajar(db, rows);
    const simpan: { id: number; hari: number; slot: number; am: AsistenModul }[] = [];
    for (const x of daftar as Record<string, unknown>[]) {
        const hari = posInt(x?.hari);
        const slot = posInt(x?.slot);
        const row = rows.find((r) => r.hari === hari && r.slot === slot);
        if (!hari || !slot || !row) return tolak(res, "slot_tidak_ada");
        if (kodePj && row.pj?.toUpperCase() !== kodePj) return tolak(res, "tidak_berhak", 403);
        const modul = x.modul;
        if (!modul || typeof modul !== "object" || Array.isArray(modul)) return tolak(res, "format_salah", 400);
        const pool = kolam(row.asisten);
        // Lists past the module count stay saved for when it grows again.
        const am: AsistenModul = Object.fromEntries(
            Object.entries(row.asistenModul ?? {}).filter(([m]) => !sah.includes(m)),
        );
        for (const [m, list] of Object.entries(modul as Record<string, unknown>)) {
            if (!sah.includes(m)) return tolak(res, "format_salah", 400);
            if (list === null) continue;
            if (!listSah(list, row.jumlahKelompok, pool)) return tolak(res, "kode_di_luar_slot");
            am[m] = list.map((k) => k.toUpperCase());
        }
        for (const m of diajar.get(row.id) ?? []) {
            const sebelum = row.asistenModul?.[String(m)] ?? null;
            if (JSON.stringify(am[String(m)] ?? null) !== JSON.stringify(sebelum))
                return tolak(res, "modul_sudah_berjalan");
        }
        simpan.push({ id: row.id, hari: row.hari, slot: row.slot, am });
    }
    await db.transaction(async (tx) => {
        for (const x of simpan)
            await tx
                .update(jadwal)
                .set({ asistenModul: x.am, diubahPada: new Date(), diubahOleh: session.nim })
                .where(eq(jadwal.id, x.id));
    });
    await writeAudit(session.nim, "jadwal_pasangan_modul", {
        semester,
        slot: simpan.map((x) => ({ hari: x.hari, slot: x.slot, modul: x.am })),
    });
    res.status(200).json({ ok: true, disimpan: simpan.length });
}

// ===== Handlers =====

/**
 * `kodePj` is set when the caller holds the jadwal right in no way but as the
 * Person in Charge of some slots: they may edit those slots (and their Per
 * Modul lists) and nothing else.
 */
export async function handleSchedulePost(req: ApiRequest, res: ApiResponse, session: SessionPayload, kodePj?: string) {
    const body = jsonBody(req);
    const semester = typeof body.semester === "string" ? body.semester : "";
    if (!SEMESTER_RE.test(semester)) return tolak(res, "format_salah", 400);
    const db = getDb();

    // A PJ-only caller reaches exactly two actions, each judged per slot; any
    // other field in the body, alone or beside them, is refused.
    if (kodePj) {
        const lain =
            body.bergilir !== undefined ||
            body.jumlahModul !== undefined ||
            body.tundaModul !== undefined ||
            body.pindah !== undefined ||
            body.teksDefault !== undefined;
        if (lain) return tolak(res, "tanpa_hak", 403);
        if (body.pasanganModul !== undefined && body.ubah === undefined)
            return aturPasangan(res, db, session, semester, body, kodePj);
        if (body.ubah && typeof body.ubah === "object" && body.pasanganModul === undefined)
            return ubahSlot(res, db, session, semester, body, kodePj);
        return tolak(res, "tanpa_hak", 403);
    }

    if (typeof body.bergilir === "boolean" || body.pasanganModul !== undefined || body.jumlahModul !== undefined) {
        return aturPasangan(res, db, session, semester, body, kodePj);
    }
    if (body.tundaModul && typeof body.tundaModul === "object") {
        return tundaModul(res, db, session, semester, body.tundaModul as Record<string, unknown>);
    }
    if (body.ubah && typeof body.ubah === "object") {
        return ubahSlot(res, db, session, semester, body, kodePj);
    }
    if (body.pindah && typeof body.pindah === "object") {
        return pindahSlot(res, db, session, semester, body.pindah as Record<string, unknown>);
    }

    // Paste import (preview, or replace the whole semester when simpan).
    const teksDefault = typeof body.teksDefault === "string" ? body.teksDefault : "";
    const teksPengganti = typeof body.teksPengganti === "string" ? body.teksPengganti : "";
    if (!teksDefault.trim() || teksDefault.length > 50_000 || teksPengganti.length > 50_000)
        return tolak(res, "format_salah", 400);
    const kode = (await db.select({ kode: asisten.kode }).from(asisten)).map((r) => r.kode);
    const hasil = buildJadwal(teksDefault, teksPengganti, kode);
    const adaPengganti = teksPengganti.trim() !== "";
    /** What the import does, in words the preview and the answer share. */
    const ringkas = (r: RencanaImpor, rows: { id: number; hari: number; slot: number }[]) => ({
        ubah: r.ubah.length,
        tambah: r.tambah.length,
        tutup: rows.filter((x) => r.tutup.includes(x.id)).map(({ hari, slot }) => ({ hari, slot })),
        pasanganDibuang: r.pasanganDibuang,
        pjLepas: r.pjLepas,
        lebih: r.lebih,
    });
    /** The schedule a preview was made from: a save is refused once anybody changed it. */
    const dasar = (rows: { id: number; diubahPada: Date }[]) =>
        rows
            .map((x) => `${x.id}:${+x.diubahPada}`)
            .sort()
            .join();
    if (!body.simpan) {
        const rows = await db.select().from(jadwal).where(eq(jadwal.semester, semester));
        res.status(200).json({
            ok: true,
            pratinjau: hasil,
            rencana: ringkas(rencanaImpor(rows, hasil.slot, adaPengganti), rows),
            dasar: dasar(rows),
        });
        return;
    }
    if (hasil.slot.length === 0) {
        res.status(200).json({ ok: false, kode: "jadwal_kosong", pratinjau: hasil });
        return;
    }
    const rencana = await db.transaction(async (tx) => {
        const lama = await tx.select().from(jadwal).where(eq(jadwal.semester, semester)).for("update");
        if (body.dasar !== dasar(lama)) return null;
        const r = rencanaImpor(lama, hasil.slot, adaPengganti);
        const oleh = { diubahOleh: session.nim, diubahPada: new Date() };
        for (const u of r.ubah)
            await tx
                .update(jadwal)
                .set({ ...u.set, ...oleh })
                .where(eq(jadwal.id, u.id));
        if (r.tutup.length)
            await tx
                .update(jadwal)
                .set({ status: "kosong", ...oleh })
                .where(inArray(jadwal.id, r.tutup));
        if (r.tambah.length) await tx.insert(jadwal).values(r.tambah.map((x) => ({ semester, ...x, ...oleh })));
        const tersentuh = new Set([...r.tutup, ...r.ubah.map((u) => u.id)]);
        await tx.insert(audit).values({
            aktorNim: session.nim,
            aksi: "jadwal_impor",
            // The rows as they were: an import over the wrong semester can be put back from here.
            detail: JSON.stringify({
                semester,
                slot: hasil.slot.length,
                pasanganDibuang: r.pasanganDibuang,
                lama: lama.filter((x) => tersentuh.has(x.id)),
            }),
        });
        return ringkas(r, lama);
    });
    if (!rencana) return tolak(res, "jadwal_berubah");
    res.status(200).json({
        ok: true,
        disimpan: hasil.slot.length,
        pratinjau: hasil,
        pasanganDibuang: rencana.pasanganDibuang,
        rencana,
    });
}
