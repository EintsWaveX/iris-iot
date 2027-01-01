/** The quiz's question bank in the database (src/lib/kuis/bank.ts). It holds the right answers: only who may edit it, and the game's server, read it. */
import { eq } from "drizzle-orm";
import { SOAL_MODUL4 } from "../../src/content/kuis/modul4.js";
import type { getDb } from "../../src/lib/db.js";
import { cekBank, KUNCI_SOAL_KUIS } from "../../src/lib/kuis/bank.js";
import type { SoalKuis } from "../../src/lib/kuis/types.js";
import { asisten, pengaturan } from "../../src/lib/schema.js";

interface BankKuis {
    soal: readonly SoalKuis[];
    /** When and by whom it was saved; null while it is still the built-in one. */
    pada: string | null;
    oleh: string | null;
}

export async function bacaBankKuis(db: ReturnType<typeof getDb>): Promise<BankKuis> {
    const [r] = await db
        .select({ nilai: pengaturan.nilai, pada: pengaturan.diubahPada, oleh: asisten.kode })
        .from(pengaturan)
        .leftJoin(asisten, eq(asisten.nim, pengaturan.diubahOleh))
        .where(eq(pengaturan.kunci, KUNCI_SOAL_KUIS));
    return {
        soal: cekBank(r?.nilai) ?? SOAL_MODUL4,
        pada: r?.pada.toISOString() ?? null,
        oleh: r?.oleh?.toUpperCase() ?? null,
    };
}
