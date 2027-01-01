/**
 * The group range a running session's lists keep to right now (parallel sessions, src/lib/sesi-paralel.ts):
 * null for a lone session from 0, which lists every active group as it always did.
 */
import { sesiBerjalanSemua } from "../../src/lib/sesi.js";
import { saringNomor } from "../../src/lib/sesi-paralel.js";

export async function rentangSesi(s: {
    kelompokDari: number;
    jumlahKelompok: number;
}): Promise<{ dari: number; sampai: number } | null> {
    return saringNomor(s, (await sesiBerjalanSemua()).length);
}
