/**
 * The TP settings as they are stored in `pengaturan`, and the window of one module that follows from them:
 * - tp_jendela  the semester's default window and each module's own
 * - tp_kecuali  the registered Praktikan left out of TP
 */
// ===== Imports =====

import { eq, inArray, sql } from "drizzle-orm";
import type { Db, Tx } from "../../../src/lib/db.js";
import { semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { hariIniWib } from "../../../src/lib/schedule/timetable.js";
import { asisten, pengaturan, tpPerpanjang } from "../../../src/lib/schema.js";
import { keadaanJendela, POLA_BAWAAN, type JendelaTp, type PolaJendela } from "../../../src/lib/tp/tp.js";

// ===== Types =====

/** A registered Praktikan left out of TP (counts, expected files). */
interface Kecuali {
    nim: string;
    alasan: string;
    oleh: string;
    pada: string;
}

export interface KecualiSet {
    semester: string;
    daftar: Kecuali[];
}

interface JendelaSet {
    semester: string;
    pola: PolaJendela;
    modul: Record<string, JendelaTp>;
}

export interface SetTp {
    semester: string;
    jendela: JendelaSet;
    kecuali: Kecuali[];
}

// ===== Constants =====

export const KUNCI_TP = {
    jendela: "tp_jendela",
    kecuali: "tp_kecuali",
} as const;

// ===== Functions =====

export async function petaKode(db: Db): Promise<Map<string, string>> {
    const rows = await db.select({ nim: asisten.nim, kode: asisten.kode }).from(asisten);
    return new Map(rows.map((a) => [a.nim, a.kode.toUpperCase()]));
}

export function ringkasJendela(set: SetTp, m: number) {
    const j = jendelaUntuk(set, m);
    return { jendela: j, keadaan: keadaanJendela(j) };
}

export async function bacaSet(db: Db | Tx): Promise<SetTp> {
    const semester = semesterDariTanggal(hariIniWib());
    const rows = await db
        .select({ kunci: pengaturan.kunci, nilai: pengaturan.nilai })
        .from(pengaturan)
        .where(inArray(pengaturan.kunci, Object.values(KUNCI_TP)));
    const v = (k: string) => rows.find((r) => r.kunci === k)?.nilai as unknown;
    const j = v(KUNCI_TP.jendela) as Partial<JendelaSet> | undefined;
    const kec = v(KUNCI_TP.kecuali) as KecualiSet | undefined;
    return {
        semester,
        // A new semester starts from the default pattern with no windows.
        jendela:
            j && j.semester === semester
                ? { semester, pola: j.pola ?? POLA_BAWAAN, modul: j.modul ?? {} }
                : { semester, pola: j?.pola ?? POLA_BAWAAN, modul: {} },
        kecuali: kec && kec.semester === semester ? (kec.daftar ?? []) : [],
    };
}

/** The NIMs left out of TP this semester. */
export const nimKecuali = (set: SetTp) => new Set(set.kecuali.map((k) => k.nim));

export async function tulisSet(db: Db | Tx, kunci: string, nilaiBaru: unknown, oleh: string | null) {
    await db
        .insert(pengaturan)
        .values({ kunci, nilai: nilaiBaru as object, diubahOleh: oleh, diubahPada: new Date() })
        .onConflictDoUpdate({
            target: pengaturan.kunci,
            set: { nilai: nilaiBaru as object, diubahOleh: oleh, diubahPada: new Date() },
        });
}

/** Changes one of them, one person at a time: `change` gets what is stored by then, so nobody's save undoes another's. */
export function ubahSet<T extends object>(db: Db, kunci: string, oleh: string, change: (set: SetTp) => T): Promise<T> {
    return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${kunci}))`);
        const nilai = change(await bacaSet(tx));
        await tulisSet(tx, kunci, nilai, oleh);
        return nilai;
    });
}

/** The per Praktikan extensions on each module, NIM to the date (tp_perpanjang). */
export async function perpanjangTp(db: Db, set: SetTp): Promise<Map<number, Map<string, string>>> {
    const out = new Map<number, Map<string, string>>();
    for (const p of await db
        .select({ modul: tpPerpanjang.modul, nim: tpPerpanjang.nim, sampai: tpPerpanjang.sampai })
        .from(tpPerpanjang)
        .where(eq(tpPerpanjang.semester, set.semester))) {
        const per = out.get(p.modul) ?? new Map<string, string>();
        per.set(p.nim, p.sampai.toISOString());
        out.set(p.modul, per);
    }
    return out;
}

/** A module's window, as IRIS keeps it. */
export function jendelaUntuk(set: SetTp, modul: number): (JendelaTp & { sumber: "iris" }) | null {
    const j = set.jendela.modul[String(modul)];
    return j ? { ...j, sumber: "iris" } : null;
}
