/**
 * Preparation: the semester's Praktikan, and the Praktikum Susulan drafts.
 *
 * GET  praktikan   the semester's list, each with the slot and group they sit in
 * POST praktikan { rows: [{ nim, nama, kelas }] }   adds people (by hand, pasted or from an XLSX read in the browser); existing
 *                  NIMs and bad rows are skipped and reported
 * GET  susulan     the open drafts
 * POST susulan { tanggal, mulai, modul, jumlahKelompok }   a new draft (status terjadwal)
 * POST susulan { tanggal, mulai, lanjutanDari, kelompok: [nomor] }   the groups of an ended session that didn't finish carry
 *                  on: their members, numbered from 1 in the order given, and the module of that session
 * POST susulan { aksi: "batal", id }      cancels a draft at once, never one that has started
 * POST susulan { aksi: "pulihkan", id }   the toast's Urungkan: a cancelled draft that never started is a draft again
 */
// ===== Imports =====

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { isKelas, type Kelas } from "../../../src/lib/language.js";
import { bolehPenuh } from "../../../src/lib/rights.js";
import { semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { hariIniWib, KELOMPOK_MAKS } from "../../../src/lib/schedule/timetable.js";
import { asisten, praktikan, rosterSlot, rosterSusulan, sesi, sesiAnggota } from "../../../src/lib/schema.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { DATE_RE, TIME_RE, NIM_RE } from "../../../src/lib/guards.js";

// ===== Helpers =====

export const semesterIni = () => semesterDariTanggal(hariIniWib());

/** Cancelling a draft (picked the wrong date or module) and its undo. */
async function susulanBatal(res: ApiResponse, session: SessionPayload, aksi: "batal" | "pulihkan", id: number) {
    if (!Number.isInteger(id) || id <= 0) return tolak(res, "format_salah");
    const orang = await muatOrang(session.nim);
    if (!orang || !bolehPenuh(orang, "pair")) {
        return res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "pair" });
    }
    const db = getDb();
    const [row] = await db
        .select({ status: sesi.status, jenis: sesi.jenis, mulaiPada: sesi.mulaiPada })
        .from(sesi)
        .where(eq(sesi.id, id))
        .limit(1);
    const dari = aksi === "batal" ? "terjadwal" : "batal";
    if (!row || row.jenis !== "susulan" || row.mulaiPada !== null) {
        return tolak(res, "sesi_tidak_ada");
    }
    if (row.status !== dari) return tolak(res, "sudah_berubah");
    try {
        await db
            .update(sesi)
            .set({ status: aksi === "batal" ? "batal" : "terjadwal" })
            .where(and(eq(sesi.id, id), eq(sesi.status, dari)));
    } catch {
        return tolak(res, "sudah_ada");
    }
    await writeAudit(session.nim, aksi === "batal" ? "susulan_batal" : "susulan_pulih", {
        sesiId: id,
    });
    res.status(200).json({ ok: true });
}

// ===== Handlers =====

export async function handlePraktikanGet(_req: ApiRequest, res: ApiResponse) {
    const db = getDb();
    const semester = semesterIni();
    const rows = await db
        .select({
            nim: praktikan.nim,
            nama: praktikan.nama,
            kelas: praktikan.kelas,
            hari: rosterSlot.hari,
            slot: rosterSlot.slot,
            nomor: rosterSlot.kelompokNomor,
        })
        .from(praktikan)
        .leftJoin(rosterSlot, and(eq(rosterSlot.nim, praktikan.nim), eq(rosterSlot.semester, semester)))
        .where(eq(praktikan.semester, semester))
        .orderBy(asc(praktikan.nama));
    // The Asisten registered as Praktikan too (batch 2024): listed with their
    // code, never free for a group.
    const tim = await db
        .select({ nim: asisten.nim, kode: asisten.kode })
        .from(asisten)
        .where(inArray(asisten.status, ["aktif", "cuti"]));
    const kodeOf = new Map(tim.map((a) => [a.nim, a.kode.toUpperCase()]));
    res.status(200).json({
        ok: true,
        praktikan: rows.map((r) => ({
            nim: r.nim,
            nama: r.nama,
            kelas: r.kelas,
            tempat: r.hari ? { hari: r.hari, slot: r.slot, nomor: r.nomor } : null,
            asisten: kodeOf.get(r.nim) ?? null,
        })),
    });
}

export async function handlePraktikanPost(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    if (!Array.isArray(body.rows) || body.rows.length === 0 || body.rows.length > 2000) {
        return tolak(res, "format_salah");
    }
    const db = getDb();
    const semester = semesterIni();
    const terima: { nim: string; nama: string; kelas: Kelas }[] = [];
    const dilewati: { nim: string; alasan: string }[] = [];
    const seen = new Set<string>();
    for (const r of body.rows as unknown[]) {
        const x = r as { nim?: unknown; nama?: unknown; kelas?: unknown };
        const nim = typeof x.nim === "string" ? x.nim.trim() : "";
        const nama = typeof x.nama === "string" ? x.nama.trim().replace(/\s+/g, " ") : "";
        const kelas: Kelas = isKelas(x.kelas) ? x.kelas : "reguler";
        if (!NIM_RE.test(nim)) dilewati.push({ nim, alasan: "nim_salah" });
        else if (nama.length < 2 || nama.length > 120) dilewati.push({ nim, alasan: "nama_kosong" });
        else if (seen.has(nim)) dilewati.push({ nim, alasan: "ganda" });
        else {
            seen.add(nim);
            terima.push({ nim, nama, kelas });
        }
    }
    let ditambah = 0;
    if (terima.length) {
        const ada = new Set(
            (
                await db
                    .select({ nim: praktikan.nim })
                    .from(praktikan)
                    .where(
                        inArray(
                            praktikan.nim,
                            terima.map((t) => t.nim),
                        ),
                    )
            ).map((r) => r.nim),
        );
        const baru = terima.filter((t) => {
            if (ada.has(t.nim)) dilewati.push({ nim: t.nim, alasan: "sudah_ada" });
            return !ada.has(t.nim);
        });
        if (baru.length) {
            await db
                .insert(praktikan)
                .values(baru.map((b) => ({ ...b, semester, dibuatOleh: session.nim })))
                .onConflictDoNothing();
            ditambah = baru.length;
        }
    }
    await writeAudit(session.nim, "praktikan_tambah", { ditambah, dilewati: dilewati.length });
    res.status(200).json({ ok: true, ditambah, dilewati });
}

export async function handleSusulanGet(_req: ApiRequest, res: ApiResponse) {
    const rows = await getDb()
        .select({
            id: sesi.id,
            tanggal: sesi.tanggal,
            mulai: sesi.mulai,
            modul: sesi.modul,
            jumlahKelompok: sesi.jumlahKelompok,
            lanjutanDari: sesi.lanjutanDari,
            // How many Praktikan its roster holds, for Home's draft picker. `${sesi}.id`, not `${sesi.id}`: without a join
            // drizzle writes a bare "id", which inside the subquery is the subquery's own.
            praktikan: sql<number>`(select count(*)::int from ${rosterSusulan} r where r.sesi_id = ${sesi}.id)`,
        })
        .from(sesi)
        .where(and(eq(sesi.status, "terjadwal"), eq(sesi.jenis, "susulan")))
        .orderBy(asc(sesi.tanggal), asc(sesi.mulai));
    res.status(200).json({ ok: true, draf: rows });
}

export async function handleSusulanPost(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    if (body.aksi === "batal" || body.aksi === "pulihkan") {
        return susulanBatal(res, session, body.aksi, Number(body.id));
    }
    const tanggal = typeof body.tanggal === "string" ? body.tanggal : "";
    const mulai = typeof body.mulai === "string" ? body.mulai : "";
    // Carrying groups over from an ended session (c-next).
    const dari = Number(body.lanjutanDari);
    const lanjut = Number.isInteger(dari) && dari > 0;
    const pilih = Array.isArray(body.kelompok)
        ? [...new Set(body.kelompok.map(Number))].filter((n) => Number.isInteger(n) && n >= 1 && n <= KELOMPOK_MAKS)
        : [];
    let asal: { modul: number; status: string; jenis: string } | null = null;
    if (lanjut) {
        [asal] = await getDb()
            .select({ modul: sesi.modul, status: sesi.status, jenis: sesi.jenis })
            .from(sesi)
            .where(eq(sesi.id, dari))
            .limit(1);
        if (!asal || asal.status !== "selesai") return tolak(res, "sesi_tidak_ada");
        if (asal.jenis === "tot") return tolak(res, "sesi_tot");
        if (pilih.length === 0) return tolak(res, "format_salah");
    }
    const modul = asal ? asal.modul : Number(body.modul);
    const jumlah = lanjut ? pilih.length : Number(body.jumlahKelompok ?? 5);
    if (
        !DATE_RE.test(tanggal) ||
        !TIME_RE.test(mulai) ||
        ![1, 2, 3, 4].includes(modul) ||
        !Number.isInteger(jumlah) ||
        jumlah < 1 ||
        jumlah > KELOMPOK_MAKS
    ) {
        return tolak(res, "format_salah");
    }
    const orang = await muatOrang(session.nim);
    if (!orang || !bolehPenuh(orang, "pair")) {
        return res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "pair" });
    }
    try {
        const db = getDb();
        const { id, disalin } = await db.transaction(async (tx) => {
            const [row] = await tx
                .insert(sesi)
                .values({
                    tanggal,
                    mulai,
                    modul,
                    status: "terjadwal",
                    jenis: "susulan",
                    jumlahKelompok: jumlah,
                    lanjutanDari: lanjut ? dari : null,
                })
                .returning({ id: sesi.id });
            if (!lanjut) return { id: row.id, disalin: 0 };
            const orang = await tx
                .select({ nim: sesiAnggota.nim, nama: sesiAnggota.nama, nomor: sesiAnggota.kelompokNomor })
                .from(sesiAnggota)
                .where(and(eq(sesiAnggota.sesiId, dari), inArray(sesiAnggota.kelompokNomor, pilih)))
                .orderBy(asc(sesiAnggota.kelompokNomor), asc(sesiAnggota.nim));
            if (orang.length) {
                await tx.insert(rosterSusulan).values(
                    orang.map((o, i) => ({
                        sesiId: row.id,
                        kelompokNomor: pilih.indexOf(o.nomor) + 1,
                        nim: o.nim,
                        nama: o.nama,
                        urutan: i,
                    })),
                );
            }
            return { id: row.id, disalin: orang.length };
        });
        await writeAudit(session.nim, "susulan_draf", {
            sesiId: id,
            tanggal,
            mulai,
            modul,
            ...(lanjut ? { lanjutanDari: dari, kelompok: pilih } : {}),
        });
        res.status(200).json({ ok: true, id, disalin });
    } catch {
        tolak(res, "sudah_ada");
    }
}
