/**
 * The robot's queue: the switch and key it runs under, whose account sends a score, and adding a job.
 */
// ===== Imports =====

import { and, eq, sql } from "drizzle-orm";
import { writeAudit } from "../../../src/lib/auth.js";
import type { Db } from "../../../src/lib/db.js";
import { pengaturan, seelabsAkses, seelabsBaca, seelabsTugas } from "../../../src/lib/schema.js";
import {
    ALAMAT_SEELABS,
    barisPerKlp,
    barisRobot,
    KUNCI_ROBOT,
    PRAKTIKUM_SEELABS,
    shiftSusulan,
    sufiksSah,
    type AlamatSeelabs,
    type JenisTugas,
    type KunciRobot,
} from "../../../src/lib/seelabs/robot.js";
import { sidikPayload } from "../../../src/lib/seelabs/seelabs.js";
import { siarkan } from "../shared/broadcast.js";
import { muatSeelabs, sesiTot } from "./export.js";

// ===== Types =====

interface Antre {
    jenis: JenisTugas;
    akunNim: string;
    oleh: string;
    isi?: Record<string, unknown>;
    sesiId?: number | null;
    kelompokNomor?: number | null;
    klp?: string | null;
    sidik?: string | null;
    tundaDetik?: number;
}

type HasilAntreNilai =
    | { antre: true; tugas: number[] }
    | {
          antre: false;
          alasan:
              | "robot_mati"
              | "sesi_tot"
              | "tanpa_akun"
              | "akun_belum_terhubung"
              | "klp_tidak_dikenal"
              | "sudah_tersimpan"
              | "tidak_ada";
      };

// ===== Constants =====

/** What follows the NIM in the Laboran's default SeeLabs password, unless
 *  changed. Server only: no browser bundle may carry it (the
 *  site goes in front of every student through the LMS). */
const SUFIKS_BAWAAN = "1715";

// ===== Functions =====

export async function bacaKunci<T>(db: Db, kunci: string): Promise<T | null> {
    const [r] = await db
        .select({ nilai: pengaturan.nilai })
        .from(pengaturan)
        .where(eq(pengaturan.kunci, kunci))
        .limit(1);
    return (r?.nilai as T | undefined) ?? null;
}

export async function aturanRobot(db: Db) {
    const [robot, kunci, alamat, sufiks] = await Promise.all([
        bacaKunci<{ nyala?: boolean }>(db, KUNCI_ROBOT.robot),
        bacaKunci<KunciRobot>(db, KUNCI_ROBOT.kunci),
        bacaKunci<AlamatSeelabs>(db, KUNCI_ROBOT.alamat),
        bacaKunci<{ sufiks?: string }>(db, KUNCI_ROBOT.sufiks),
    ]);
    return {
        // On unless switched off; nothing runs anyway before a key is approved.
        nyala: robot?.nyala !== false,
        kunci,
        alamat: alamat && ALAMAT_SEELABS.includes(alamat) ? alamat : ("kampus" as AlamatSeelabs),
        sufiks: sufiksSah(sufiks?.sufiks) ? sufiks.sufiks : SUFIKS_BAWAAN,
    };
}

/** Queues one job, replacing the same thing still waiting. */
export async function antre(db: Db, a: Antre): Promise<number> {
    await db
        .update(seelabsTugas)
        .set({ status: "batal", selesai: new Date() })
        .where(
            and(
                eq(seelabsTugas.status, "antre"),
                eq(seelabsTugas.jenis, a.jenis),
                eq(seelabsTugas.akunNim, a.akunNim),
                sql`coalesce(${seelabsTugas.sesiId}, 0) = ${a.sesiId ?? 0}`,
                sql`coalesce(${seelabsTugas.kelompokNomor}, 0) = ${a.kelompokNomor ?? 0}`,
                sql`coalesce(${seelabsTugas.klp}, '') = ${a.klp ?? ""}`,
            ),
        );
    const [row] = await db
        .insert(seelabsTugas)
        .values({
            jenis: a.jenis,
            akunNim: a.akunNim,
            oleh: a.oleh,
            isi: a.isi ?? {},
            sesiId: a.sesiId ?? null,
            kelompokNomor: a.kelompokNomor ?? null,
            klp: a.klp ?? null,
            sidik: a.sidik ?? null,
            jalanPada: new Date(Date.now() + (a.tundaDetik ?? 0) * 1000),
        })
        .returning({ id: seelabsTugas.id });
    return row.id;
}

export async function aksesDari(db: Db, nim: string) {
    const [r] = await db.select().from(seelabsAkses).where(eq(seelabsAkses.nim, nim)).limit(1);
    return r ?? null;
}

/**
 * The account a group's save goes through. A group SeeLabs already holds
 * (the read-back found it, whatever the status but "hilang") belongs to the
 * account that read it: only that account's Lihat Nilai has the entry, so a
 * save through another one would put the group in as a new, late input
 * instead of editing it. Otherwise the group's own account.
 */
async function akunKirim(db: Db, sesiId: number, nomor: number, akunKelompok: string | null) {
    const [r] = await db
        .select({ akun: seelabsBaca.akunNim, status: seelabsBaca.status })
        .from(seelabsBaca)
        .where(and(eq(seelabsBaca.sesiId, sesiId), eq(seelabsBaca.kelompokNomor, nomor)))
        .limit(1);
    return r && r.status !== "hilang" ? r.akun : akunKelompok;
}

/**
 * Whether a group may be sent at all: its SeeLabs account (the holder's, or
 * the lender picked) must be connected, whatever the robot's switch says.
 * Null when it may; a TOT session never goes to SeeLabs, so it always may.
 */
export async function akunBelumSiap(
    db: Db,
    sesiId: number,
    nomor: number,
): Promise<"tanpa_akun" | "akun_belum_terhubung" | null> {
    if (await sesiTot(db, sesiId)) return null;
    const data = await muatSeelabs(db, sesiId);
    const g = data?.kelompok.find((x) => x.nomor === nomor);
    const akun = await akunKirim(db, sesiId, nomor, g?.akun ?? null);
    if (!akun) return "tanpa_akun";
    const akses = await aksesDari(db, akun);
    return akses && akses.status === "aktif" ? null : "akun_belum_terhubung";
}

/**
 * After Kirim Nilai (tundaDetik 0) or a score edit after it (JEDA_SUNTING_DETIK):
 * one nilai job per SeeLabs KLP of the group, through the group's account
 * (its holder, or the lender picked). Never for a TOT session.
 */
export async function antreNilai(
    db: Db,
    sesiId: number,
    nomor: number,
    oleh: string,
    tundaDetik = 0,
    /** Kirim Ulang ke SeeLabs: send even a group marked saved. */
    paksa = false,
): Promise<HasilAntreNilai> {
    const aturan = await aturanRobot(db);
    if (!aturan.nyala || !aturan.kunci) return { antre: false, alasan: "robot_mati" };
    if (await sesiTot(db, sesiId)) return { antre: false, alasan: "sesi_tot" };
    const data = await muatSeelabs(db, sesiId);
    const g = data?.kelompok.find((x) => x.nomor === nomor);
    if (!data || !g) return { antre: false, alasan: "tidak_ada" };
    const akun = await akunKirim(db, sesiId, nomor, g.akun);
    if (!akun) return { antre: false, alasan: "tanpa_akun" };
    const akses = await aksesDari(db, akun);
    if (!akses || akses.status !== "aktif") return { antre: false, alasan: "akun_belum_terhubung" };
    if (g.status === "terkirim" && !paksa) return { antre: false, alasan: "sudah_tersimpan" };

    const sidik = sidikPayload(g.baris, data.sesi.modul);
    const praktikum = PRAKTIKUM_SEELABS[data.sesi.kelas as keyof typeof PRAKTIKUM_SEELABS] ?? PRAKTIKUM_SEELABS.reguler;

    // Susulan has its own SeeLabs menu (Input Nilai Susulan): people sit there by NIM, not by
    // their regular KLP, and the form wants the day and the shift. One job for the group.
    if (data.sesi.jenis === "susulan") {
        if (!g.baris.length) return { antre: false, alasan: "tidak_ada" };
        const id = await antre(db, {
            jenis: "nilai",
            akunNim: akun,
            oleh,
            sesiId,
            kelompokNomor: nomor,
            sidik,
            tundaDetik,
            isi: {
                praktikum,
                susulan: true,
                tanggal: data.sesi.tanggal,
                shift: shiftSusulan(data.sesi.slot, data.sesi.mulai),
                modul: data.sesi.modul,
                baris: g.baris.map((b) => barisRobot(b.nim, b.skor)),
            },
        });
        await siarkan(["seelabs"]);
        return { antre: true, tugas: [id] };
    }

    const { perKlp, tanpaKlp } = barisPerKlp(g.baris.map((b) => ({ nim: b.nim, klp: b.klp ?? null, skor: b.skor })));
    if (tanpaKlp.length || !perKlp.size) return { antre: false, alasan: "klp_tidak_dikenal" };
    const tugas: number[] = [];
    for (const [klp, baris] of perKlp) {
        tugas.push(
            await antre(db, {
                jenis: "nilai",
                akunNim: akun,
                oleh,
                sesiId,
                kelompokNomor: nomor,
                klp,
                sidik,
                tundaDetik,
                isi: { praktikum, klp: Number(klp), modul: data.sesi.modul, baris },
            }),
        );
    }
    await siarkan(["seelabs"]);
    return { antre: true, tugas };
}

/**
 * Whether a nilai job still goes through its group's account in that
 * session: the holder's own, or the lender they picked. A group that changed
 * hands since the job was queued records only under the new account.
 * Other jobs are always their own account's.
 */
export async function akunMasihSah(db: Db, t: typeof seelabsTugas.$inferSelect): Promise<boolean> {
    if (t.jenis !== "nilai" || !t.sesiId || !t.kelompokNomor) return true;
    const g = (await muatSeelabs(db, t.sesiId))?.kelompok.find((x) => x.nomor === t.kelompokNomor);
    return !!g && (await akunKirim(db, t.sesiId, t.kelompokNomor, g.akun)) === t.akunNim;
}

/** Ends a nilai job whose group changed account and queues the group's
 *  save again through the account it has now (none when it has none). */
export async function pindahAkun(db: Db, t: typeof seelabsTugas.$inferSelect, oleh: string) {
    await db
        .update(seelabsTugas)
        .set({ status: "batal", galatKode: "akun_berubah", selesai: new Date() })
        .where(eq(seelabsTugas.id, t.id));
    await writeAudit(oleh, "seelabs_akun_berubah", {
        tugas: t.id,
        sesiId: t.sesiId,
        kelompok: t.kelompokNomor,
        akun: t.akunNim,
    });
    return antreNilai(db, t.sesiId!, t.kelompokNomor!, oleh);
}
