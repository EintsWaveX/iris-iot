/**
 * The turns of the SeeLabs gate: one Asisten at a time. The partial unique index on
 * `seelabs_giliran` is the lock; everything here only asks and writes. A turn ends by itself when its times have
 * passed: whoever looks next writes that down, with the moment it really ended.
 */
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "../../../src/lib/db.js";
import { asisten, pengaturan, seelabsGiliran, sesiPutus } from "../../../src/lib/schema.js";
import { berakhir, uraiSetGerbang, type CaraSelesai, type SetGerbang } from "../../../src/lib/seelabs/gate.js";
import { kunciGiliran } from "./gate-crypto.js";
import { siarkan } from "../shared/broadcast.js";
import { readSiteState, runningMaintenance, SITE_KEYS } from "../../../src/lib/site-state.js";

export const KUNCI_SET_GERBANG = "seelabs_gerbang";

export interface GiliranBuka {
    id: number;
    nim: string;
    kode: string;
    nama: string;
    /** Never leaves the server. */
    kunci: string;
    mulai: Date;
    aktif: Date;
    denyut: Date;
    tutup: Date | null;
}

export interface KeadaanGerbang {
    set: SetGerbang;
    giliran: GiliranBuka | null;
}

/** Ends a turn, once, and throws its key away. False when it had ended already. */
export async function akhiri(
    id: number,
    cara: CaraSelesai,
    selesai: Date,
    oleh: string | null = null,
): Promise<boolean> {
    const baris = await getDb()
        .update(seelabsGiliran)
        .set({ selesai, cara, oleh, kunci: null })
        .where(and(eq(seelabsGiliran.id, id), isNull(seelabsGiliran.selesai)))
        .returning({ id: seelabsGiliran.id });
    if (baris.length) await siarkan(["seelabs"]);
    return baris.length > 0;
}

/**
 * The settings and the open turn, as they are now: read for every request that passes the gate. A turn is over when
 * its time is, when the gate or the site is closed, and when ZSH ended that person's sign-ins (Keluarkan, a new password).
 */
export async function keadaanGerbang(kini = new Date()): Promise<KeadaanGerbang> {
    const db = getDb();
    const [setelan, [g]] = await Promise.all([
        db
            .select({ kunci: pengaturan.kunci, nilai: pengaturan.nilai })
            .from(pengaturan)
            .where(inArray(pengaturan.kunci, [KUNCI_SET_GERBANG, SITE_KEYS.maintenance])),
        db
            .select({
                id: seelabsGiliran.id,
                nim: seelabsGiliran.nim,
                kode: asisten.kode,
                nama: asisten.nama,
                status: asisten.status,
                kunci: seelabsGiliran.kunci,
                mulai: seelabsGiliran.mulai,
                aktif: seelabsGiliran.aktif,
                denyut: seelabsGiliran.denyut,
                tutup: seelabsGiliran.tutup,
                putus: sesiPutus.sejak,
            })
            .from(seelabsGiliran)
            .innerJoin(asisten, eq(asisten.nim, seelabsGiliran.nim))
            .leftJoin(sesiPutus, eq(sesiPutus.siapa, seelabsGiliran.nim))
            .where(isNull(seelabsGiliran.selesai))
            .limit(1),
    ]);
    const nilai = (kunci: string) => setelan.find((s) => s.kunci === kunci)?.nilai;
    const set = uraiSetGerbang(nilai(KUNCI_SET_GERBANG));
    if (!g) return { set, giliran: null };
    const akhir = berakhir(g, set);
    const { status, kunci, putus, ...sisa } = g;
    const lewat = akhir.pada <= kini;
    const keluar = putus !== null && putus >= g.mulai;
    const situs = readSiteState({ [SITE_KEYS.maintenance]: nilai(SITE_KEYS.maintenance) }, kini.getTime());
    const rawat = runningMaintenance(situs, kini.getTime()) !== null;
    if (lewat || keluar || rawat || !set.nyala || status !== "aktif" || !kunci) {
        const cara = lewat ? akhir.cara : keluar ? "keluar" : "mati";
        await akhiri(g.id, cara, lewat ? akhir.pada : kini);
        return { set, giliran: null };
    }
    return { set, giliran: { ...sisa, kunci } };
}

/** Takes the turn if nobody has it. What comes back may be somebody else's: compare the NIM. */
export async function ambilGiliran(nim: string, kini = new Date()): Promise<KeadaanGerbang> {
    const k = await keadaanGerbang(kini);
    if (!k.set.nyala || k.giliran) return k;
    await getDb()
        .insert(seelabsGiliran)
        .values({ nim, kunci: kunciGiliran(), mulai: kini, aktif: kini, denyut: kini })
        .onConflictDoNothing();
    return keadaanGerbang(kini);
}

/** A sign of life from the gate's bar. `aktif`: a key or a click since the last one. */
export async function catatDenyut(id: number, aktif: boolean, kini = new Date()): Promise<void> {
    await getDb()
        .update(seelabsGiliran)
        .set({ denyut: kini, tutup: null, ...(aktif && { aktif: kini }) })
        .where(and(eq(seelabsGiliran.id, id), isNull(seelabsGiliran.selesai)));
}

/** A SeeLabs tab closed. Another tab's next sign of life takes this back. */
export async function catatTutup(id: number, kini = new Date()): Promise<void> {
    await getDb()
        .update(seelabsGiliran)
        .set({ tutup: kini })
        .where(and(eq(seelabsGiliran.id, id), isNull(seelabsGiliran.selesai)));
}

/** Signed out of IRIS: that person's turn ends with it. */
export async function akhiriMilik(nim: string): Promise<void> {
    const { giliran } = await keadaanGerbang();
    if (giliran?.nim === nim) await akhiri(giliran.id, "keluar", new Date());
}

/** Who used it, from when to when, and how it ended; the newest first. */
export async function riwayatGiliran(batas = 20) {
    return getDb()
        .select({
            id: seelabsGiliran.id,
            kode: asisten.kode,
            nama: asisten.nama,
            mulai: seelabsGiliran.mulai,
            selesai: seelabsGiliran.selesai,
            cara: seelabsGiliran.cara,
            oleh: seelabsGiliran.oleh,
        })
        .from(seelabsGiliran)
        .innerJoin(asisten, eq(asisten.nim, seelabsGiliran.nim))
        .orderBy(desc(seelabsGiliran.id))
        .limit(batas);
}
