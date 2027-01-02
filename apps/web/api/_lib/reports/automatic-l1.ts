/**
 * L1 (Jurnal Praktikum) from the system, as the rubric has it:
 * the group's correct blanks over all the module's blanks times 90. One
 * source for every reader of a session's scores: the score table, Kirim
 * Nilai (which stores it) and the SeeLabs export.
 */
import { and, eq, ne, sql } from "drizzle-orm";
import type { Db } from "../../../src/lib/db.js";
import { jawaban, kelompok } from "../../../src/lib/schema.js";
import { l1Otomatis } from "../../../src/lib/scores/rubric.js";
import { jumlahCelahModul, kodeModul } from "../module/active-code.js";

/** The module's blank count, and each group's right blanks by group number (a group that answered nothing is
 *  missing from the map; read it as 0). */
export async function blankCounts(
    db: Db,
    sesiId: number,
    modul: number,
): Promise<{ total: number; benar: Map<number, number> }> {
    const total = jumlahCelahModul(await kodeModul(modul));
    const rows = await db
        .select({
            nomor: kelompok.nomor,
            benar: sql<number>`count(*) filter (where ${jawaban.benar})::int`,
        })
        .from(jawaban)
        .innerJoin(kelompok, eq(kelompok.id, jawaban.kelompokId))
        .where(and(eq(jawaban.sesiId, sesiId), ne(jawaban.isi, "")))
        .groupBy(kelompok.nomor);
    return { total, benar: new Map(rows.map((r) => [r.nomor, r.benar])) };
}

/** The automatic L1 of every group of a session, by group number. A group
 *  with no right blank is missing from the map; read it as 0. */
export async function l1PerKelompok(db: Db, sesiId: number, modul: number): Promise<Map<number, number>> {
    const { total, benar } = await blankCounts(db, sesiId, modul);
    return new Map([...benar].map(([nomor, b]) => [nomor, l1Otomatis(b, total)]));
}
