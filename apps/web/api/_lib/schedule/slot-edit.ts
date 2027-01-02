/**
 * One slot's changes.
 *
 * - ubah: class, status (aktif, segera, kosong with warnaKosong, or libur for that date only), group count, the semester's
 *   Asisten per group (from now on: sessions already held keep who taught them), ranked substitutes, the start window, and
 *   `minggu`: each group's kind on that date (tetap, pengganti, sukarela, izin) and who covers. With Pasangan per Modul on,
 *   `modulDaftar: { modul, list }` is that date's module list (Per Modul's rules, never a taught module).
 * - pindah: the slot goes to a free day and session with its roster, and its holidays, covers and izin still to come.
 */
// ===== Imports =====

import { and, eq, gte, ne } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import type { Db } from "../../../src/lib/db.js";
import { isKelas } from "../../../src/lib/language.js";
import { boleh } from "../../../src/lib/rights.js";
import { hariDariTanggal, semesterDariTanggal, type TagPengganti } from "../../../src/lib/schedule/parser.js";
import { kolam, listSah, MODUL_MAKS, saringModul, type AsistenModul } from "../../../src/lib/schedule/per-module.js";
import { hariIniWib, KELOMPOK_MAKS } from "../../../src/lib/schedule/timetable.js";
import {
    aturLibur,
    daftarLibur,
    geserDari,
    pasanganSemester,
    sidikMinggu,
    tanggalMinggu,
} from "../../../src/lib/schedule/week.js";
import { asisten, izin, jadwal, penugasanSlot, rosterKelompok, rosterSlot, sesi } from "../../../src/lib/schema.js";
import { JENDELA_MAX, JENDELA_MIN } from "../../../src/lib/session/start-rules.js";
import { tambahHari } from "../../../src/lib/tp/tp.js";
import { posInt, tolak, type ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { konteksModul, modulDiajar } from "./module-pairing.js";
import { bacaGeser, lockSlot, muatMinggu } from "./week.js";
import { type JadwalRow } from "../../../src/lib/schema/schedule.js";

// ===== Types =====

type KindKursi = "tetap" | "pengganti" | "sukarela" | "izin";

interface KursiBaru {
    nomor: number;
    jenis: KindKursi;
    /** The cover for pengganti, sukarela or izin (a code; "" for none). */
    kode: string;
    /** izin: how the cover came. */
    ganti?: "pengganti" | "sukarela";
}

// ===== Functions =====

function bacaKursi(v: unknown, n: number): KursiBaru[] | null {
    if (!Array.isArray(v)) return null;
    const out: KursiBaru[] = [];
    for (const x of v) {
        const r = x as { nomor?: unknown; jenis?: unknown; kode?: unknown; ganti?: unknown };
        const nomor = posInt(r.nomor);
        if (!nomor || nomor > n) return null;
        if (!["tetap", "pengganti", "sukarela", "izin"].includes(r.jenis as string)) return null;
        if (r.ganti !== undefined && r.ganti !== "pengganti" && r.ganti !== "sukarela") return null;
        out.push({
            nomor,
            jenis: r.jenis as KindKursi,
            kode: typeof r.kode === "string" ? r.kode.trim().toUpperCase() : "",
            ganti: r.ganti,
        });
    }
    return out;
}

export async function ubahSlot(
    res: ApiResponse,
    db: Db,
    session: SessionPayload,
    semester: string,
    body: Record<string, unknown>,
    kodePj?: string,
) {
    const hari = posInt(body.hari);
    const slot = posInt(body.slot);
    const geser = bacaGeser(body.geser);
    const ubah = body.ubah as Record<string, unknown>;
    if (!hari || hari > 6 || !slot || slot > 4 || geser === null) return tolak(res, "format_salah", 400);
    // A PJ-only caller: this slot must be one they are the PJ of.
    if (kodePj) {
        const [milik] = await db
            .select({ pj: jadwal.pj })
            .from(jadwal)
            .where(and(eq(jadwal.semester, semester), eq(jadwal.hari, hari), eq(jadwal.slot, slot)))
            .limit(1);
        if (milik?.pj?.toUpperCase() !== kodePj) return tolak(res, "tanpa_hak", 403);
    }
    const patch: Partial<typeof jadwal.$inferInsert> = {
        diubahPada: new Date(),
        diubahOleh: session.nim,
    };
    const kini = semesterDariTanggal(hariIniWib());
    const tanggal = tanggalMinggu(hari, hariIniWib(), geser);

    if (ubah.kelas !== undefined) {
        if (!isKelas(ubah.kelas)) return tolak(res, "format_salah", 400);
        patch.kelas = ubah.kelas;
    }
    let libur: boolean | null = null;
    if (ubah.status !== undefined) {
        const st = ubah.status;
        if (st === "libur") {
            if (semester !== kini) return tolak(res, "format_salah", 400);
            libur = true;
        } else if (st === "aktif" || st === "segera" || st === "kosong") {
            patch.status = st;
            libur = false;
        } else return tolak(res, "format_salah", 400);
        if (st === "kosong") {
            const w = ubah.warnaKosong;
            if (w !== "oranye" && w !== "merah") return tolak(res, "format_salah", 400);
            patch.warnaKosong = w;
        }
    }
    if (ubah.jumlahKelompok !== undefined) {
        const n = posInt(ubah.jumlahKelompok);
        if (!n || n > KELOMPOK_MAKS) return tolak(res, "format_salah", 400);
        patch.jumlahKelompok = n;
    }
    if (ubah.asisten !== undefined) {
        if (
            !Array.isArray(ubah.asisten) ||
            ubah.asisten.length > KELOMPOK_MAKS ||
            !ubah.asisten.every((k) => typeof k === "string")
        )
            return tolak(res, "format_salah", 400);
        patch.asisten = (ubah.asisten as string[]).map((k) => k.trim().toUpperCase());
    }
    // The slot's Person in Charge: one of its own default people, or none.
    // Judged after this save's asisten change, below.
    let pjBaru: string | null | undefined;
    if (ubah.pj !== undefined) {
        if (ubah.pj === null || ubah.pj === "") pjBaru = null;
        else if (typeof ubah.pj === "string" && ubah.pj.trim()) pjBaru = ubah.pj.trim().toUpperCase();
        else return tolak(res, "format_salah", 400);
    }
    if (pjBaru !== undefined || patch.asisten !== undefined) {
        const [ada] = await db
            .select({ asisten: jadwal.asisten, pj: jadwal.pj })
            .from(jadwal)
            .where(and(eq(jadwal.semester, semester), eq(jadwal.hari, hari), eq(jadwal.slot, slot)))
            .limit(1);
        const pool = kolam(patch.asisten ?? ada?.asisten ?? []);
        if (pjBaru) {
            if (!pool.includes(pjBaru)) return tolak(res, "format_salah", 400);
            patch.pj = pjBaru;
        } else if (pjBaru === null) patch.pj = null;
        // A PJ the new people list no longer holds goes back to none.
        else if (ada?.pj && !pool.includes(ada.pj.toUpperCase())) patch.pj = null;
    }
    if (ubah.pengganti !== undefined) {
        const p = ubah.pengganti;
        const tags: TagPengganti[] = ["fit", "a24", null];
        if (!Array.isArray(p) || !p.every((x) => x && typeof x.kode === "string" && tags.includes(x.tag ?? null)))
            return tolak(res, "format_salah", 400);
        patch.pengganti = p.map((x) => ({ kode: String(x.kode).toUpperCase(), tag: x.tag ?? null }));
    }
    if (ubah.jendela !== undefined) {
        if (ubah.jendela === null) {
            patch.jendelaMulaiMenit = null;
            patch.jendelaDiaturOleh = null;
        } else {
            const m = Number(ubah.jendela);
            if (!Number.isInteger(m) || m < JENDELA_MIN || m > JENDELA_MAX) return tolak(res, "format_salah", 400);
            patch.jendelaMulaiMenit = m;
            patch.jendelaDiaturOleh = session.nim;
        }
    }

    // The date's module list from the drawer (Pasangan per Modul on): Per
    // Modul's rules, checked against the slot as this save leaves it.
    let modulBaru: { modul: number; list: string[] } | null = null;
    if (ubah.modulDaftar !== undefined) {
        const x = (ubah.modulDaftar ?? {}) as { modul?: unknown; list?: unknown };
        const modul = posInt(x.modul);
        if (!modul || modul > MODUL_MAKS || !Array.isArray(x.list)) return tolak(res, "format_salah", 400);
        const o = await muatOrang(session.nim);
        if (!o || !(boleh(o, "jadwal") || kodePj)) return tolak(res, "tanpa_hak", 403);
        const konteks = await konteksModul(db, semester);
        if (!konteks.aktif) return tolak(res, "pasangan_mati");
        if (modul > konteks.jumlah) return tolak(res, "format_salah", 400);
        const [lama] = await db
            .select()
            .from(jadwal)
            .where(and(eq(jadwal.semester, semester), eq(jadwal.hari, hari), eq(jadwal.slot, slot)));
        if (!lama) return tolak(res, "slot_tidak_ada");
        if (((await modulDiajar(db, [lama])).get(lama.id) ?? []).includes(modul))
            return tolak(res, "modul_sudah_berjalan");
        const list = (x.list as unknown[]).map((k) => (typeof k === "string" ? k.trim().toUpperCase() : k));
        const n = patch.jumlahKelompok ?? lama.jumlahKelompok;
        if (!listSah(list, n, kolam(patch.asisten ?? lama.asisten))) return tolak(res, "kode_di_luar_slot");
        modulBaru = { modul, list };
    }

    // Codes must be known people, and none of them on leave or inactive.
    const orang = await db.select({ nim: asisten.nim, kode: asisten.kode, status: asisten.status }).from(asisten);
    const byKode = new Map(orang.map((o) => [o.kode.toUpperCase(), o]));
    for (const k of patch.asisten ?? []) {
        if (!k) continue;
        const o = byKode.get(k);
        if (!o) return tolak(res, "kode_tidak_dikenal");
    }

    // The seats are saved whole, so what they were arranged on must still be there.
    const sidik = (ubah.minggu as { sidik?: unknown } | undefined)?.sidik;
    if (sidik !== undefined && semester === kini) {
        const [lama] = await db
            .select()
            .from(jadwal)
            .where(and(eq(jadwal.semester, semester), eq(jadwal.hari, hari), eq(jadwal.slot, slot)));
        if (lama && sidikMinggu((await muatMinggu(db, [lama], hariIniWib(), geser)).get(lama.id)!) !== sidik)
            return tolak(res, "slot_berubah");
    }

    const [row] = await db
        .insert(jadwal)
        // A slot nobody made yet shows as Tidak Ada Praktikum, so that is what it stays unless the save says otherwise.
        .values({ semester, hari, slot, status: "kosong", warnaKosong: "oranye", ...patch })
        .onConflictDoUpdate({ target: [jadwal.semester, jadwal.hari, jadwal.slot], set: patch })
        .returning();

    // New default people or group count: module lists that no longer fit
    // go back to the default.
    let pasanganDibuang = 0;
    let am: AsistenModul = row.asistenModul ?? {};
    if (patch.asisten !== undefined || patch.jumlahKelompok !== undefined) {
        const r = saringModul(row.asistenModul, row.jumlahKelompok, row.asisten);
        pasanganDibuang = r.dibuang;
        am = r.tetap;
        if (r.dibuang && !modulBaru) await db.update(jadwal).set({ asistenModul: am }).where(eq(jadwal.id, row.id));
    }
    // Then the date's module: a list equal to the default is the default.
    if (modulBaru) {
        const bawaan = pasanganSemester(row.asisten, row.jumlahKelompok).map((k) => k ?? "");
        am = { ...am };
        if (modulBaru.list.join(",") === bawaan.join(",")) delete am[String(modulBaru.modul)];
        else am[String(modulBaru.modul)] = modulBaru.list;
        await db.update(jadwal).set({ asistenModul: am }).where(eq(jadwal.id, row.id));
    }

    // The holiday, for that date only (each week can have its own).
    if (libur !== null) {
        const liburTanggal = aturLibur(row.liburTanggal, tanggal, libur, hariIniWib());
        // A holiday on a No Practicum slot makes it a running slot again.
        const status = libur && row.status === "kosong" ? "aktif" : row.status;
        if (liburTanggal !== row.liburTanggal || status !== row.status)
            await db.update(jadwal).set({ liburTanggal, status }).where(eq(jadwal.id, row.id));
    }

    // The next date's seats.
    if (ubah.minggu !== undefined && semester === kini) {
        const kursi = bacaKursi((ubah.minggu as { kursi?: unknown })?.kursi, row.jumlahKelompok);
        if (!kursi) return tolak(res, "format_salah", 400);
        // Optional: the helpers without a group, as the whole list (Tim's
        // slot board); absent, they're left as they are.
        const bantuRaw = (ubah.minggu as { bantu?: unknown })?.bantu;
        let bantu: { kode: string; jenis: "pengganti" | "sukarela" }[] | null = null;
        if (bantuRaw !== undefined) {
            if (!Array.isArray(bantuRaw)) return tolak(res, "format_salah", 400);
            bantu = [];
            for (const x of bantuRaw) {
                const r = x as { kode?: unknown; jenis?: unknown };
                if (typeof r.kode !== "string" || (r.jenis !== "pengganti" && r.jenis !== "sukarela"))
                    return tolak(res, "format_salah", 400);
                bantu.push({ kode: r.kode.trim().toUpperCase(), jenis: r.jenis });
            }
        }
        for (const kode of [...kursi.map((k) => k.kode), ...(bantu ?? []).map((b) => b.kode)]) {
            if (!kode) continue;
            const o = byKode.get(kode);
            if (!o) return tolak(res, "kode_tidak_dikenal");
            if (o.status !== "aktif") return tolak(res, "orang_tidak_aktif");
        }
        await simpanMinggu(db, session.nim, row, geser, kursi, byKode, bantu);
    }

    await writeAudit(session.nim, "jadwal_ubah", {
        semester,
        hari,
        slot,
        ubah,
        tanggal,
        ...(pasanganDibuang ? { pasanganDibuang } : {}),
    });
    res.status(200).json({ ok: true, tanggal, id: row.id, pasanganDibuang });
}

/** Moves a slot to a free day and session of the same semester. A target
 *  holding a No Practicum row with no roster gives way; one that runs, or
 *  a slot whose session is running now, refuses. */
export async function pindahSlot(
    res: ApiResponse,
    db: Db,
    session: SessionPayload,
    semester: string,
    pindah: Record<string, unknown>,
) {
    const sel = (v: unknown) => {
        const x = (v ?? {}) as { hari?: unknown; slot?: unknown };
        const hari = posInt(x.hari);
        const slot = posInt(x.slot);
        return hari && hari <= 6 && slot && slot <= 4 ? { hari, slot } : null;
    };
    const dari = sel(pindah.dari);
    const ke = sel(pindah.ke);
    if (!dari || !ke) return tolak(res, "format_salah", 400);
    if (dari.hari === ke.hari && dari.slot === ke.slot) return tolak(res, "format_salah", 400);
    const di = (h: number, s: number) => and(eq(jadwal.semester, semester), eq(jadwal.hari, h), eq(jadwal.slot, s));
    const [asal] = await db.select().from(jadwal).where(di(dari.hari, dari.slot)).limit(1);
    if (!asal) return tolak(res, "slot_tidak_ada");
    const [tuju] = await db.select().from(jadwal).where(di(ke.hari, ke.slot)).limit(1);
    const rosterDi = (h: number, s: number) =>
        db
            .select({ id: rosterSlot.id })
            .from(rosterSlot)
            .where(and(eq(rosterSlot.semester, semester), eq(rosterSlot.hari, h), eq(rosterSlot.slot, s)))
            .limit(1);
    if (tuju && (tuju.status !== "kosong" || (await rosterDi(ke.hari, ke.slot)).length))
        return tolak(res, "slot_terisi");
    const hariIni = hariIniWib();
    const kini = semesterDariTanggal(hariIni);
    if (semester === kini) {
        const jalan = await db
            .select({ tanggal: sesi.tanggal })
            .from(sesi)
            .where(and(eq(sesi.status, "berjalan"), eq(sesi.slot, dari.slot)));
        if (jalan.some((x) => hariDariTanggal(x.tanggal) === dari.hari)) return tolak(res, "sesi_berjalan");
    }

    // A date still to come keeps its calendar week. When the new day of this
    // week is already behind us, that meeting no longer happens: null.
    const geserKe = (tgl: string) => {
        if (geserDari(dari.hari, hariIni, tgl) === null) return null;
        const baru = tambahHari(tgl, ke.hari - dari.hari);
        return baru >= hariIni ? baru : null;
    };
    await db.transaction(async (tx) => {
        if (tuju) {
            await tx.delete(jadwal).where(eq(jadwal.id, tuju.id));
            await tx
                .delete(rosterKelompok)
                .where(
                    and(
                        eq(rosterKelompok.semester, semester),
                        eq(rosterKelompok.hari, ke.hari),
                        eq(rosterKelompok.slot, ke.slot),
                    ),
                );
        }
        const libur = daftarLibur(asal.liburTanggal)
            .map(geserKe)
            .filter((x): x is string => !!x);
        await tx
            .update(jadwal)
            .set({
                hari: ke.hari,
                slot: ke.slot,
                liburTanggal: libur.length ? libur.sort().join(",") : null,
                diubahPada: new Date(),
                diubahOleh: session.nim,
            })
            .where(eq(jadwal.id, asal.id));
        await tx
            .update(rosterSlot)
            .set({ hari: ke.hari, slot: ke.slot })
            .where(
                and(eq(rosterSlot.semester, semester), eq(rosterSlot.hari, dari.hari), eq(rosterSlot.slot, dari.slot)),
            );
        await tx
            .update(rosterKelompok)
            .set({ hari: ke.hari, slot: ke.slot })
            .where(
                and(
                    eq(rosterKelompok.semester, semester),
                    eq(rosterKelompok.hari, dari.hari),
                    eq(rosterKelompok.slot, dari.slot),
                ),
            );
        // Covers and izin still to come follow the slot; the past stays.
        const tugas = await tx
            .select({ id: penugasanSlot.id, tanggal: penugasanSlot.tanggal })
            .from(penugasanSlot)
            .where(and(eq(penugasanSlot.jadwalId, asal.id), gte(penugasanSlot.tanggal, hariIni)));
        for (const x of tugas) {
            const baru = geserKe(x.tanggal);
            if (baru) await tx.update(penugasanSlot).set({ tanggal: baru }).where(eq(penugasanSlot.id, x.id));
            else await tx.delete(penugasanSlot).where(eq(penugasanSlot.id, x.id));
        }
        const iz = await tx
            .select({ id: izin.id, tanggal: izin.tanggal })
            .from(izin)
            .where(and(eq(izin.jadwalId, asal.id), gte(izin.tanggal, hariIni)));
        for (const x of iz) {
            const baru = geserKe(x.tanggal);
            if (baru) await tx.update(izin).set({ tanggal: baru }).where(eq(izin.id, x.id));
            else await tx.delete(izin).where(eq(izin.id, x.id));
        }
    });
    await writeAudit(session.nim, "jadwal_pindah", { semester, dari, ke });
    res.status(200).json({ ok: true, id: asal.id });
}

/**
 * A seat or Izin changed for a date whose session of this slot already
 * ended: its Bayar stamp is cleared, so the lazy rebuild (api/_lib/team/payments.ts
 * reads a null bayar_sinkron_pada) judges it again with the new people.
 */
export async function bayarUlangSlot(db: Db, jadwalId: number, tanggal: string): Promise<void> {
    const [j] = await db.select({ slot: jadwal.slot }).from(jadwal).where(eq(jadwal.id, jadwalId)).limit(1);
    if (!j) return;
    await db
        .update(sesi)
        .set({ bayarSinkronPada: null })
        .where(
            and(
                eq(sesi.tanggal, tanggal),
                eq(sesi.slot, j.slot),
                eq(sesi.jenis, "reguler"),
                eq(sesi.status, "selesai"),
            ),
        );
}

/** Writes one date's seats: izin rows for excused Asisten, accepted cover
 *  rows for the seats taken by someone else, and clears what no longer
 *  applies. Volunteer offers still waiting are left alone. */
async function simpanMinggu(
    db: Db,
    oleh: string,
    j: JadwalRow,
    geser: number,
    kursi: KursiBaru[],
    byKode: Map<string, { nim: string; kode: string; status: string }>,
    bantu: { kode: string; jenis: "pengganti" | "sukarela" }[] | null = null,
) {
    const m = (await muatMinggu(db, [j], hariIniWib(), geser)).get(j.id)!;
    const tanggal = m.tanggal;
    const tetapOf = new Map(m.kursi.map((k) => [k.nomor, k.tetap]));
    const izinKode = new Set<string>();
    const duduk = new Map<string, { nomor: number; jenis: "pengganti" | "sukarela" }>();
    for (const k of kursi) {
        if (k.jenis === "izin") {
            const t = tetapOf.get(k.nomor);
            if (t) izinKode.add(t);
            // Unsaid, an accepted volunteer stays one.
            const lama = m.tugas.find((x) => x.status === "diterima" && x.kode.toUpperCase() === k.kode);
            const jenis = k.ganti ?? (lama?.jenis === "sukarela" ? "sukarela" : "pengganti");
            if (k.kode) duduk.set(k.kode, { nomor: k.nomor, jenis });
        } else if ((k.jenis === "pengganti" || k.jenis === "sukarela") && k.kode) {
            duduk.set(k.kode, { nomor: k.nomor, jenis: k.jenis });
        }
    }

    await db.transaction(async (tx) => {
        await lockSlot(tx, j.id);
        // izin: open for the excused, cancelled for the rest.
        for (const kode of izinKode) {
            const o = byKode.get(kode);
            if (!o) continue;
            const cover = [...duduk.entries()].find(([, d]) => tetapOf.get(d.nomor) === kode)?.[0];
            const penggantiNim = cover ? (byKode.get(cover)?.nim ?? null) : null;
            // Still looking for cover keeps the broadcast ("dicari").
            const lama = m.izin.find((x) => x.nim === o.nim);
            const status = !penggantiNim && lama?.status === "dicari" ? "dicari" : "aktif";
            await tx
                .insert(izin)
                .values({ nim: o.nim, jadwalId: j.id, tanggal, status, penggantiNim, dibuatOleh: oleh })
                .onConflictDoUpdate({
                    target: [izin.nim, izin.jadwalId, izin.tanggal],
                    set: { status, penggantiNim },
                });
        }
        for (const x of m.izin) {
            if (!izinKode.has(x.kode) && x.status !== "dibatalkan")
                await tx.update(izin).set({ status: "dibatalkan" }).where(eq(izin.id, x.id));
        }

        // Seats: accepted rows for everyone seated by this edit.
        const seatedNim = new Set<string>();
        for (const [kode, d] of duduk) {
            const o = byKode.get(kode);
            if (!o) continue;
            seatedNim.add(o.nim);
            // Nobody else keeps that seat.
            await tx
                .update(penugasanSlot)
                .set({ kelompokNomor: null })
                .where(
                    and(
                        eq(penugasanSlot.jadwalId, j.id),
                        eq(penugasanSlot.tanggal, tanggal),
                        eq(penugasanSlot.kelompokNomor, d.nomor),
                        ne(penugasanSlot.nim, o.nim),
                    ),
                );
            await tx
                .insert(penugasanSlot)
                .values({
                    jadwalId: j.id,
                    tanggal,
                    kelompokNomor: d.nomor,
                    nim: o.nim,
                    jenis: d.jenis,
                    status: "diterima",
                    dimintaOleh: oleh,
                    dikonfirmasiOleh: oleh,
                })
                .onConflictDoUpdate({
                    target: [penugasanSlot.jadwalId, penugasanSlot.tanggal, penugasanSlot.nim],
                    set: {
                        kelompokNomor: d.nomor,
                        jenis: d.jenis,
                        status: "diterima",
                        dikonfirmasiOleh: oleh,
                    },
                });
        }
        // Accepted covers this edit no longer seats: substitutes go, volunteers
        // stay as helpers without a group.
        for (const t of m.tugas) {
            if (t.status !== "diterima" || seatedNim.has(t.nim) || t.kelompokNomor == null) continue;
            if (t.jenis === "sukarela")
                await tx.update(penugasanSlot).set({ kelompokNomor: null }).where(eq(penugasanSlot.id, t.id));
            else await tx.delete(penugasanSlot).where(eq(penugasanSlot.id, t.id));
        }
        // The helpers without a group, when the caller sent the whole list.
        if (bantu) {
            const mau = new Map(
                bantu
                    .map((b) => [byKode.get(b.kode)?.nim, b.jenis] as const)
                    .filter((x): x is [string, "pengganti" | "sukarela"] => !!x[0] && !seatedNim.has(x[0])),
            );
            for (const t of m.tugas)
                if (t.status === "diterima" && t.kelompokNomor == null && !mau.has(t.nim))
                    await tx.delete(penugasanSlot).where(eq(penugasanSlot.id, t.id));
            for (const [nim, jenis] of mau)
                await tx
                    .insert(penugasanSlot)
                    .values({
                        jadwalId: j.id,
                        tanggal,
                        kelompokNomor: null,
                        nim,
                        jenis,
                        status: "diterima",
                        dimintaOleh: oleh,
                        dikonfirmasiOleh: oleh,
                    })
                    .onConflictDoUpdate({
                        target: [penugasanSlot.jadwalId, penugasanSlot.tanggal, penugasanSlot.nim],
                        set: { kelompokNomor: null, jenis, status: "diterima", dikonfirmasiOleh: oleh },
                    });
        }
    });
    await bayarUlangSlot(db, j.id, tanggal);
}
