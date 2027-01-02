/**
 * The read-back as the pages show it: per session, per Asisten, and the Admins' Periksa SeeLabs.
 */
// ===== Imports =====

import { eq, ne, or, sql } from "drizzle-orm";
import type { Db } from "../../../src/lib/db.js";
import { semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { hariIniWib } from "../../../src/lib/schedule/timetable.js";
import { seelabsBaca, seelabsBapBeda, seelabsLepas, sesi, unitBayar } from "../../../src/lib/schema.js";
import { bacakuUntuk, kolomBeda, nilaiTersimpan } from "../../../src/lib/seelabs/readback.js";
import { muatSeelabs } from "./export.js";

// ===== Functions =====

/** What a Periksa Sekarang pressed on one session adds: its module (this
 *  semester's only) and the accounts its groups were read or paid through. */
export async function bacaanSesi(db: Db, sesiId: number): Promise<{ modul?: number; akun: string[] }> {
    const [s] = await db
        .select({ modul: sesi.modul, tanggal: sesi.tanggal, jenis: sesi.jenis })
        .from(sesi)
        .where(eq(sesi.id, sesiId))
        .limit(1);
    if (!s || s.jenis === "tot" || semesterDariTanggal(s.tanggal) !== semesterDariTanggal(hariIniWib()))
        return { akun: [] };
    const [dibaca, dibayar] = await Promise.all([
        db.select({ akun: seelabsBaca.akunNim }).from(seelabsBaca).where(eq(seelabsBaca.sesiId, sesiId)),
        db
            .select({ akun: sql<string>`coalesce(${unitBayar.nimAkunSeelabs}, ${unitBayar.nimPenilai})` })
            .from(unitBayar)
            .where(eq(unitBayar.sesiId, sesiId)),
    ]);
    return { modul: s.modul, akun: [...new Set([...dibaca, ...dibayar].map((r) => r.akun))] };
}

/** Every group's read state for one session, beside IRIS's own values (Penilaian). */
export async function bacaSesi(db: Db, sesiId: number) {
    const [rows, data] = await Promise.all([
        db.select().from(seelabsBaca).where(eq(seelabsBaca.sesiId, sesiId)),
        muatSeelabs(db, sesiId),
    ]);
    return rows.map((r) => {
        const g = data?.kelompok.find((x) => x.nomor === r.kelompokNomor);
        return {
            nomor: r.kelompokNomor,
            status: r.status,
            akunNim: r.akunNim,
            dibacaPada: r.dibacaPada.toISOString(),
            seelabs: r.seelabs,
            iris: Object.fromEntries((g?.baris ?? []).map((b) => [b.nim, nilaiTersimpan(b.skor)])),
            nama: Object.fromEntries((g?.baris ?? []).map((b) => [b.nim, b.nama])),
        };
    });
}

/** Periksa SeeLabs › Cocokkan Nilai: this semester's groups by read state, and each group SeeLabs flags with where it
 *  differs (one load per flagged session; the rest are counted only). */
export async function cocokSemester(db: Db) {
    const semester = semesterDariTanggal(hariIniWib());
    const rows = (
        await db
            .select({ r: seelabsBaca, tanggal: sesi.tanggal })
            .from(seelabsBaca)
            .innerJoin(sesi, eq(sesi.id, seelabsBaca.sesiId))
    ).filter((x) => semesterDariTanggal(x.tanggal) === semester);
    const hitung = { sama: 0, beda: 0, hilang: 0, hanya_seelabs: 0 };
    for (const { r } of rows) hitung[r.status] += 1;
    const flag = rows.map((x) => x.r).filter((r) => r.status !== "sama");
    const data = new Map(
        (await Promise.all([...new Set(flag.map((f) => f.sesiId))].map((id) => muatSeelabs(db, id))))
            .filter((d): d is NonNullable<typeof d> => !!d)
            .map((d) => [d.sesi.id, d]),
    );
    const baris = flag.flatMap((f) => {
        const d = data.get(f.sesiId);
        if (!d) return [];
        const g = d.kelompok.find((x) => x.nomor === f.kelompokNomor);
        const iris = Object.fromEntries((g?.baris ?? []).map((b) => [b.nim, nilaiTersimpan(b.skor)]));
        const nama = new Map((g?.baris ?? []).map((b) => [b.nim, b.nama]));
        return [
            {
                sesiId: f.sesiId,
                nomor: f.kelompokNomor,
                modul: d.sesi.modul,
                tanggal: d.sesi.tanggal,
                slot: d.sesi.slot,
                jenis: d.sesi.jenis,
                status: f.status,
                penilai: g?.penilai ?? null,
                beda: kolomBeda(iris, f.seelabs).map((x) => ({ ...x, nama: nama.get(x.nim) ?? x.nim })),
            },
        ];
    });
    const terakhir = rows.reduce<Date | null>((a, { r }) => (!a || r.dibacaPada > a ? r.dibacaPada : a), null);
    return { dibaca: terakhir?.toISOString() ?? null, hitung, baris };
}

/** My inbox's read-back rows: flagged groups I score, and Rekap BAP flags
 *  where I hold the account or scored a unit. */
export async function bacaku(db: Db, nim: string) {
    const flag = await db.select().from(seelabsBaca).where(ne(seelabsBaca.status, "sama"));
    const sesiIds = [...new Set(flag.map((f) => f.sesiId))];
    const data = (await Promise.all(sesiIds.map((id) => muatSeelabs(db, id)))).filter(
        (d): d is NonNullable<typeof d> => !!d,
    );
    const sesiOf = new Map(data.map((d) => [d.sesi.id, d]));
    const grup = flag
        .filter((f) => sesiOf.has(f.sesiId))
        .map((f) => {
            const d = sesiOf.get(f.sesiId)!;
            return {
                sesiId: f.sesiId,
                kelompokNomor: f.kelompokNomor,
                modul: d.sesi.modul,
                tanggal: d.sesi.tanggal,
                status: f.status,
                dibacaPada: f.dibacaPada.toISOString(),
                penilai: d.kelompok.find((g) => g.nomor === f.kelompokNomor)?.penilai ?? null,
            };
        });
    const bap = await db
        .select()
        .from(seelabsBapBeda)
        .where(or(eq(seelabsBapBeda.akunNim, nim), sql`${nim} = any(${seelabsBapBeda.penilai})`));
    return {
        beda: bacakuUntuk(grup, nim),
        bap: bap.map((b) => ({ ...b, dibacaPada: b.dibacaPada.toISOString() })),
    };
}

/** Bayar's Admin cards: every Rekap BAP flag and every unplaced SeeLabs score. */
export async function bacaAdmin(db: Db) {
    const [bap, lepas] = await Promise.all([db.select().from(seelabsBapBeda), db.select().from(seelabsLepas)]);
    return {
        bedaBap: bap.map((b) => ({ ...b, dibacaPada: b.dibacaPada.toISOString() })),
        lepas: lepas.map((l) => ({ ...l, dibacaPada: l.dibacaPada.toISOString() })),
    };
}
