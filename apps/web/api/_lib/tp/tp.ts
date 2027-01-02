/**
 * Tugas Pendahuluan: the groups, seats and scores the TP pages read, and the total that goes into the session's scores.
 */
// ===== Imports =====

import { and, asc, eq, inArray, ne } from "drizzle-orm";
import type { Db } from "../../../src/lib/db.js";
import { semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { mingguModulSemua } from "../../../src/lib/schedule/per-module.js";
import { hariIniWib } from "../../../src/lib/schedule/timetable.js";
import { gantiKursi, pemegangTpKursi, tanggalMinggu, type GantiKursi } from "../../../src/lib/schedule/week.js";
import {
    asisten,
    jadwal,
    nilai,
    praktikan,
    rosterKelompok,
    rosterSlot,
    sesi,
    sesiAnggota,
    tpJejak,
    tpKiriman,
    tpNilai,
} from "../../../src/lib/schema.js";
import {
    jendelaPribadi,
    masukPerpanjangan,
    nomorUntuk,
    poinNomor,
    statusTp,
    tambahHari,
    telatMenit,
    totalTp,
    TP_MENUNGGU,
    tpLengkap,
    type StatusTp,
} from "../../../src/lib/tp/tp.js";
import { bacaTunda } from "../schedule/module-postpone.js";
import { muatTanggal } from "../schedule/week.js";
import { jendelaUntuk, nimKecuali, perpanjangTp, type SetTp } from "./stored-settings.js";

// ===== Types =====

/** A row of a TP file's history (tp_jejak): names and sizes, no links. */
interface Jejak {
    semester: string;
    modul: number;
    nim: string;
    jenis: "baru" | "ganti" | "tarik" | "unggah";
    sumber: "lms" | "iris";
    berkas: { nama: string; ukuran: number }[];
    dikirimPada: Date | null;
}

/* ===================================================== groups and holders */

interface AnggotaTp {
    nim: string;
    nama: string;
    status: StatusTp;
    total: number | null;
    dinilai: number;
    jumlah: number;
    dikirimPada: string | null;
    telatMenit: number | null;
    /** Their own extension's end, when the file came in on it. */
    perpanjangan: string | null;
    /** Their own extension's end, used or not (Siapa Sudah dan Belum: "Diperpanjang sampai …"). */
    panjangSampai: string | null;
    terimaTelat: boolean | null;
    berkas: number;
    kirimanId: number | null;
    /** Left out of TP (Pengaturan TP › Peserta TP): shown, never counted. */
    kecuali: boolean;
}

interface KelompokTp {
    nomor: number;
    klp: string | null;
    pemegang: { nim: string; kode: string; nama: string } | null;
    milikku: boolean;
    /** Codes of Asisten whose scores stand here though the seat is another's:
     *  given before the Per Modul list changed, or before a cover took it. */
    nilaiLain: string[];
    /** The grader covers the seat on the practicum date (null: their own). */
    ganti: GantiKursi | null;
    anggota: AnggotaTp[];
}

interface SlotTp {
    hari: number;
    slot: number;
    kelas: string;
    tanggal: string;
    sesiId: number | null;
    kelompok: KelompokTp[];
}

export interface Kursi {
    jadwalId: number;
    hari: number;
    slot: number;
    kelas: string;
    tanggal: string;
    sesiId: number | null;
    /** nomor -> who grades the TP (null: nobody): the Per Modul seat, or a
     *  Substitute or Volunteer seated there on the practicum date */
    pemegang: Map<number, string | null>;
    /** nomor -> that cover's kind and whose seat it is */
    ganti: Map<number, GantiKursi>;
    /** nomor -> members */
    anggota: Map<number, { nim: string; nama: string }[]>;
    klp: Map<number, string | null>;
}

interface SkorBaris {
    nim: string;
    nomor: number;
    skor: number;
    catatan: string | null;
    diubahOleh: string;
}

// ===== Functions =====

/** Writes history rows; a failure here never stops the upload. */
export async function catatJejak(db: Db, rows: Jejak[]): Promise<void> {
    if (!rows.length) return;
    try {
        await db.insert(tpJejak).values(
            rows.map((r) => ({
                ...r,
                berkas: r.berkas.map((b) => ({ nama: b.nama, ukuran: b.ukuran })),
            })),
        );
    } catch (e) {
        console.error("[tp] history row not written:", e);
    }
}

/** The NIMs of the Asisten still on the team (active or on leave): someone
 *  registered as a Praktikan too is not counted as one. */
export async function nimAsistenTim(db: Db): Promise<Set<string>> {
    const rows = await db
        .select({ nim: asisten.nim })
        .from(asisten)
        .where(inArray(asisten.status, ["aktif", "cuti"]));
    return new Set(rows.map((r) => r.nim));
}

/** Each slot's groups and holders for a module's practicum week. */
export async function kursiModul(db: Db, set: SetTp, modul: number): Promise<Kursi[]> {
    const hariIni = hariIniWib();
    // The module's practicum week, moved past a postponed week (Jadwal's
    // Deteksi Modul Otomatis).
    const tunda = (await bacaTunda(db, set.semester)).map((x) => x.senin);
    const w = mingguModulSemua(
        Object.fromEntries(
            Object.entries(set.jendela.modul).map(([m, x]) => [Number(m), x ? { buka: x.buka, tutup: x.tutup } : null]),
        ),
        tunda,
    )[modul];
    const rows = await db
        .select()
        .from(jadwal)
        .where(and(eq(jadwal.semester, set.semester), ne(jadwal.status, "kosong")))
        .orderBy(asc(jadwal.hari), asc(jadwal.slot));
    if (!rows.length) return [];
    const tanggalOf = new Map(
        rows.map((r) => [r.id, w ? tambahHari(w.senin, r.hari - 1) : tanggalMinggu(r.hari, hariIni, 0)]),
    );
    const tanggalan = [...new Set(tanggalOf.values())];
    const sesiRows = await db
        .select({ id: sesi.id, tanggal: sesi.tanggal, slot: sesi.slot })
        .from(sesi)
        .where(
            and(
                inArray(sesi.tanggal, tanggalan),
                eq(sesi.modul, modul),
                eq(sesi.jenis, "reguler"),
                inArray(sesi.status, ["berjalan", "selesai"]),
            ),
        );
    const sesiOf = new Map(sesiRows.map((s) => [`${s.tanggal}|${s.slot}`, s.id]));
    const sesiIds = sesiRows.map((s) => s.id);
    const [snap, kodeRows, minggu, roster, klpRows] = await Promise.all([
        sesiIds.length
            ? db
                  .select({
                      sesiId: sesiAnggota.sesiId,
                      nomor: sesiAnggota.kelompokNomor,
                      nim: sesiAnggota.nim,
                      nama: sesiAnggota.nama,
                  })
                  .from(sesiAnggota)
                  .where(inArray(sesiAnggota.sesiId, sesiIds))
            : Promise.resolve([]),
        db.select({ nim: asisten.nim, kode: asisten.kode }).from(asisten),
        muatTanggal(db, rows, tanggalOf, new Map(rows.map((r) => [r.id, modul]))),
        db
            .select({
                hari: rosterSlot.hari,
                slot: rosterSlot.slot,
                nomor: rosterSlot.kelompokNomor,
                nim: rosterSlot.nim,
                nama: praktikan.nama,
                urutan: rosterSlot.urutan,
            })
            .from(rosterSlot)
            .innerJoin(praktikan, eq(praktikan.nim, rosterSlot.nim))
            .where(eq(rosterSlot.semester, set.semester))
            .orderBy(asc(rosterSlot.urutan), asc(rosterSlot.nim)),
        db
            .select({
                hari: rosterKelompok.hari,
                slot: rosterKelompok.slot,
                nomor: rosterKelompok.nomor,
                klp: rosterKelompok.klpSeelabs,
                aktif: rosterKelompok.aktif,
            })
            .from(rosterKelompok)
            .where(eq(rosterKelompok.semester, set.semester)),
    ]);
    const nimOfKode = new Map(kodeRows.map((a) => [a.kode.toUpperCase(), a.nim]));
    const out: Kursi[] = [];
    for (const r of rows) {
        const tanggal = tanggalOf.get(r.id)!;
        const sid = sesiOf.get(`${tanggal}|${r.slot}`) ?? null;
        const pemegang = new Map<number, string | null>();
        const ganti = new Map<number, GantiKursi>();
        const anggota = new Map<number, { nim: string; nama: string }[]>();
        const klp = new Map<number, string | null>();
        for (const k of klpRows.filter((x) => x.hari === r.hari && x.slot === r.slot)) klp.set(k.nomor, k.klp);
        // The TP is the Per Modul seat's, unless a
        // Substitute or Volunteer holds the seat on the practicum date: then it
        // is theirs. An izin alone or a take-over in the
        // session never moves it.
        for (const k of minggu.get(r.id)?.kursi ?? []) {
            const kode = pemegangTpKursi(k);
            pemegang.set(k.nomor, kode ? (nimOfKode.get(kode.toUpperCase()) ?? null) : null);
            const g = gantiKursi(k);
            if (g) ganti.set(k.nomor, g);
        }
        if (sid) {
            for (const a of snap.filter((x) => x.sesiId === sid))
                anggota.set(a.nomor, [...(anggota.get(a.nomor) ?? []), { nim: a.nim, nama: a.nama }]);
        } else {
            for (const a of roster.filter((x) => x.hari === r.hari && x.slot === r.slot))
                anggota.set(a.nomor, [...(anggota.get(a.nomor) ?? []), { nim: a.nim, nama: a.nama }]);
        }
        if (!anggota.size) continue;
        out.push({
            jadwalId: r.id,
            hari: r.hari,
            slot: r.slot,
            kelas: r.kelas,
            tanggal,
            sesiId: sid,
            pemegang,
            ganti,
            anggota,
            klp,
        });
    }
    return out;
}

/** Why "Pegang Kelompok Ini" is refused, or null: the group must be in that session and nobody may
 *  hold its TP. `row`: the presser's own penugasan_slot row there that date (one row per person per session date); only
 *  an accepted helper with no group may take one, as the Jadwal's bantu/minta refuse anyone already on the slot — a
 *  pending request, an offer the PJ has not answered or a regular seat is never overwritten. */
export function pegangTolak(
    k: Kursi | undefined,
    nomor: number,
    row: { jenis: string; status: string; kelompokNomor: number | null } | undefined,
): "tidak_ditemukan" | "sudah_dipegang" | "sudah_di_slot" | null {
    if (!k?.anggota.has(nomor)) return "tidak_ditemukan";
    if (k.pemegang.get(nomor)) return "sudah_dipegang";
    const helper = row?.status === "diterima" && row.kelompokNomor == null && row.jenis !== "tetap";
    return row && !helper ? "sudah_di_slot" : null;
}

/** Who holds `nim`'s TP for `modul`: their group's Per Modul seat, or the
 *  cover seated there on the practicum date (nim null when nobody). Null when the Praktikan is in no group. */
export async function pemegangTp(
    db: Db,
    set: SetTp,
    modul: number,
    nim: string,
): Promise<{ nim: string | null } | null> {
    for (const k of await kursiModul(db, set, modul))
        for (const [nomor, list] of k.anggota)
            if (list.some((a) => a.nim === nim)) return { nim: k.pemegang.get(nomor) ?? null };
    return null;
}

/** "Soal paling sulit sejauh ini" (Penilaian v2): the question whose graded answers reach the lowest share of its points;
 *  null under five graded files. A tie goes to the lower number. */
export function hardestQuestion(
    rows: { nim: string; nomor: number; skor: number }[],
): { nomor: number; rata: number; maks: number; n: number } | null {
    const n = new Set(rows.map((r) => r.nim)).size;
    if (n < 5) return null;
    const sums = new Map<number, { total: number; count: number }>();
    for (const r of rows) {
        const s = sums.get(r.nomor) ?? { total: 0, count: 0 };
        s.total += r.skor;
        s.count += 1;
        sums.set(r.nomor, s);
    }
    let best: { nomor: number; share: number; mean: number } | null = null;
    for (const [nomor, { total, count }] of [...sums].sort((a, b) => a[0] - b[0])) {
        const mean = total / count;
        const share = mean / poinNomor(nomor);
        if (!best || share < best.share) best = { nomor, share, mean };
    }
    if (!best) return null;
    return {
        nomor: best.nomor,
        rata: Math.round(best.mean * 10) / 10,
        maks: poinNomor(best.nomor),
        n,
    };
}

export async function skorModul(db: Db, semester: string, modul: number, nims?: string[]) {
    const rows: SkorBaris[] = await db
        .select({
            nim: tpNilai.nim,
            nomor: tpNilai.nomor,
            skor: tpNilai.skor,
            catatan: tpNilai.catatan,
            diubahOleh: tpNilai.diubahOleh,
        })
        .from(tpNilai)
        .where(
            and(
                eq(tpNilai.semester, semester),
                eq(tpNilai.modul, modul),
                ...(nims ? [inArray(tpNilai.nim, nims.length ? nims : ["-"])] : []),
            ),
        );
    const per = new Map<string, Record<number, number>>();
    for (const r of rows) per.set(r.nim, { ...(per.get(r.nim) ?? {}), [r.nomor]: r.skor });
    return { rows, per };
}

/** The TP tab's groups for one module. */
export async function kelompokTp(db: Db, set: SetTp, modul: number, meNim: string) {
    const j = jendelaUntuk(set, modul);
    const [kursi, kiriman, skor, kodeRows, perpanjang] = await Promise.all([
        kursiModul(db, set, modul),
        db
            .select()
            .from(tpKiriman)
            .where(and(eq(tpKiriman.semester, set.semester), eq(tpKiriman.modul, modul))),
        skorModul(db, set.semester, modul),
        db.select({ nim: asisten.nim, kode: asisten.kode, nama: asisten.nama }).from(asisten),
        perpanjangTp(db, set),
    ]);
    const orang = new Map(kodeRows.map((a) => [a.nim, a]));
    const kirOf = new Map(kiriman.map((k) => [k.nim, k]));
    const sampaiOf = perpanjang.get(modul) ?? new Map<string, string>();
    const dipakai = new Set<string>();
    const kec = nimKecuali(set);
    const satu = (a: { nim: string; nama: string }): AnggotaTp => {
        dipakai.add(a.nim);
        const k = kirOf.get(a.nim);
        const nomor = nomorUntuk(a.nim);
        const s = skor.per.get(a.nim) ?? {};
        const pada = k?.dikirimPada?.toISOString() ?? null;
        const sampai = sampaiOf.get(a.nim);
        const telat = telatMenit(pada, j && jendelaPribadi(j, sampai));
        const panjang = masukPerpanjangan(pada, j, sampai);
        return {
            nim: a.nim,
            nama: a.nama,
            status: statusTp({
                adaBerkas: !!k?.berkas.length,
                tanda: k?.tanda ?? null,
                telat: telat !== null,
                panjang,
                lengkap: tpLengkap(s, nomor),
            }),
            perpanjangan: panjang ? sampai! : null,
            panjangSampai: sampai ?? null,
            total: totalTp(s, nomor),
            dinilai: nomor.filter((no) => s[no] != null).length,
            jumlah: nomor.length,
            dikirimPada: k?.dikirimPada?.toISOString() ?? null,
            telatMenit: telat,
            terimaTelat: k?.terimaTelat ?? null,
            berkas: k?.berkas.length ?? 0,
            kirimanId: k?.id ?? null,
            kecuali: kec.has(a.nim),
        };
    };
    const slot: SlotTp[] = kursi.map((k) => ({
        hari: k.hari,
        slot: k.slot,
        kelas: k.kelas,
        tanggal: k.tanggal,
        sesiId: k.sesiId,
        kelompok: [...k.anggota.keys()]
            .sort((a, b) => a - b)
            .map((nomor) => {
                const p = k.pemegang.get(nomor) ?? null;
                const o = p ? orang.get(p) : undefined;
                const nims = new Set(k.anggota.get(nomor)!.map((a) => a.nim));
                const lain = p
                    ? skor.rows
                          .filter((r) => nims.has(r.nim) && r.diubahOleh !== p)
                          .map((r) => orang.get(r.diubahOleh)?.kode.toUpperCase())
                          .filter((x): x is string => !!x)
                    : [];
                return {
                    nomor,
                    klp: k.klp.get(nomor) ?? null,
                    pemegang: p ? { nim: p, kode: o?.kode.toUpperCase() ?? p, nama: o?.nama ?? p } : null,
                    milikku: p === meNim,
                    nilaiLain: [...new Set(lain)].sort(),
                    ganti: p ? (k.ganti.get(nomor) ?? null) : null,
                    anggota: k.anggota.get(nomor)!.map(satu),
                };
            }),
    }));
    // Files from Praktikan in no group yet (placed later, or a typo'd NIM).
    const nama = await db
        .select({ nim: praktikan.nim, nama: praktikan.nama })
        .from(praktikan)
        .where(eq(praktikan.semester, set.semester));
    const namaOf = new Map(nama.map((p) => [p.nim, p.nama]));
    const tanpa = kiriman
        .filter((k) => !dipakai.has(k.nim) && !orang.has(k.nim))
        .map((k) => satu({ nim: k.nim, nama: namaOf.get(k.nim) ?? k.nim }));
    const semua = [...slot.flatMap((s) => s.kelompok.flatMap((g) => g.anggota)), ...tanpa].filter((a) => !a.kecuali);
    const dinilai = new Set(semua.filter((a) => a.status === "nilai").map((a) => a.nim));
    return {
        slot,
        tanpaKelompok: tanpa,
        // The zeros stored for who sent nothing, or was refused, say nothing about a question.
        sulit: hardestQuestion(skor.rows.filter((r) => dinilai.has(r.nim))),
        hitung: {
            peserta: semua.length,
            masuk: semua.filter((a) => a.berkas > 0).length,
            dinilai: semua.filter((a) => a.status === "nilai" || a.status === "kosong").length,
            perluNilaiku: slot
                .flatMap((s) => s.kelompok.filter((g) => g.milikku))
                .flatMap((g) => g.anggota)
                .filter((a) => !a.kecuali && TP_MENUNGGU.includes(a.status)).length,
        },
    };
}

/* ======================================================= scores to nilai */

/**
 * Writes a Praktikan's TP total into the TP component of their session of
 * that module (found through the session's roster snapshot), once every
 * question they answer is scored. Returns the total or null.
 */
export async function tulisTotal(
    db: Db,
    semester: string,
    modul: number,
    nim: string,
    oleh: string,
): Promise<number | null> {
    const { per } = await skorModul(db, semester, modul, [nim]);
    const s = per.get(nim) ?? {};
    const nomor = nomorUntuk(nim);
    if (!tpLengkap(s, nomor)) return null;
    const total = totalTp(s, nomor)!;
    const sesiRows = await db
        .select({ id: sesi.id })
        .from(sesiAnggota)
        .innerJoin(sesi, eq(sesi.id, sesiAnggota.sesiId))
        .where(
            and(
                eq(sesiAnggota.nim, nim),
                eq(sesi.modul, modul),
                ne(sesi.jenis, "tot"),
                inArray(sesi.status, ["berjalan", "selesai"]),
            ),
        );
    for (const r of sesiRows)
        await db
            .insert(nilai)
            .values({ sesiId: r.id, nim, komponen: "TP", skor: total, diubahOleh: oleh })
            .onConflictDoUpdate({
                target: [nilai.sesiId, nilai.nim, nilai.komponen],
                set: { skor: total, diubahOleh: oleh, diubahPada: new Date() },
            });
    return total;
}

/** At session start: TP totals graded before the session go into its
 *  table (fields already typed are left alone). Best effort. */
export async function isiTpSesi(db: Db, sesiId: number): Promise<void> {
    try {
        const [s] = await db.select().from(sesi).where(eq(sesi.id, sesiId)).limit(1);
        if (!s || s.jenis === "tot") return;
        const semester = semesterDariTanggal(s.tanggal);
        const anggota = await db
            .select({ nim: sesiAnggota.nim })
            .from(sesiAnggota)
            .where(eq(sesiAnggota.sesiId, sesiId));
        const nims = anggota.map((a) => a.nim);
        if (!nims.length) return;
        const { per } = await skorModul(db, semester, s.modul, nims);
        const rows = nims
            .map((nim) => ({ nim, s: per.get(nim) ?? {}, nomor: nomorUntuk(nim) }))
            .filter((x) => tpLengkap(x.s, x.nomor))
            .map((x) => ({
                sesiId,
                nim: x.nim,
                komponen: "TP" as const,
                skor: totalTp(x.s, x.nomor)!,
                diubahOleh: "tp",
            }));
        if (rows.length) await db.insert(nilai).values(rows).onConflictDoNothing();
    } catch (e) {
        console.error("[api/tp] TP into the new session failed:", e);
    }
}

/** NIMs of a session whose TP comes from TP grading (all scored). */
export async function tpDariPenilaian(db: Db, sesiId: number): Promise<string[]> {
    const [s] = await db
        .select({ tanggal: sesi.tanggal, modul: sesi.modul })
        .from(sesi)
        .where(eq(sesi.id, sesiId))
        .limit(1);
    if (!s) return [];
    const { per } = await skorModul(db, semesterDariTanggal(s.tanggal), s.modul);
    return [...per].filter(([nim, sk]) => tpLengkap(sk, nomorUntuk(nim))).map(([nim]) => nim);
}
