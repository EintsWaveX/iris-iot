/**
 * A session's incident log (sesi_kejadian), which Reports reads: one line per change, and a group's first pairing.
 */
// ===== Imports =====

import { and, asc, eq, sql } from "drizzle-orm";
import { getDb, type Db } from "../../../src/lib/db.js";
import { kelompok, sesiKejadian } from "../../../src/lib/schema.js";

// ===== Constants =====

/** Shortest reason a pairing change accepts (the dialog's own rule). */
export const ALASAN_MIN = 5;

// ===== Functions =====

/**
 * One line in a session's incident log (Reports › Incidents). Kinds the
 * system writes: mulai, akhiri, batal, siarkan, lanjutkan, durasi,
 * pasangan, akun_seelabs (old logs also hold tangan and tangan_jawab,
 * the raised hands). Asisten write "catatan".
 * Best effort: a failed log line never fails the action it describes.
 */
export async function catatKejadian(
    sesiId: number,
    jenis: string,
    detail: Record<string, unknown>,
    aktorNim: string,
): Promise<void> {
    try {
        await getDb().insert(sesiKejadian).values({ sesiId, jenis, detail, aktorNim });
    } catch (err) {
        console.error("[kejadian] log line failed:", jenis, err);
    }
}

/** One pairing change, with the group's first pairing for the log line. */
export async function catatPasangan(
    db: Db,
    p: {
        sesiId: number;
        kelompokId: number;
        dari: string | null;
        ke: string | null;
        alasan: string | null;
        aktorNim: string;
    },
) {
    const [g] = await db.select({ nomor: kelompok.nomor }).from(kelompok).where(eq(kelompok.id, p.kelompokId)).limit(1);
    const [pertama] = await db
        .select({ detail: sesiKejadian.detail })
        .from(sesiKejadian)
        .where(
            and(
                eq(sesiKejadian.sesiId, p.sesiId),
                eq(sesiKejadian.jenis, "pasangan"),
                sql`${sesiKejadian.detail}->>'kelompokId' = ${String(p.kelompokId)}`,
            ),
        )
        .orderBy(asc(sesiKejadian.pada), asc(sesiKejadian.id))
        .limit(1);
    const d = pertama?.detail as { dari?: string | null; ke?: string | null } | undefined;
    const awal = d ? (d.dari ?? d.ke ?? null) : (p.dari ?? p.ke);
    await db.insert(sesiKejadian).values({
        sesiId: p.sesiId,
        jenis: "pasangan",
        detail: {
            kelompokId: p.kelompokId,
            nomor: g?.nomor ?? null,
            dari: p.dari,
            ke: p.ke,
            awal,
            alasan: p.alasan,
        },
        aktorNim: p.aktorNim,
    });
}
