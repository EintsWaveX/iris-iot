/**
 * Who may run a session: its own people.
 */
// ===== Imports =====

import { and, eq } from "drizzle-orm";
import { getDb, type Db } from "../../../src/lib/db.js";
import { bolehPenuh } from "../../../src/lib/rights.js";
import { orangTanggal } from "../../../src/lib/schedule/week.js";
import { sesi, sesiAsisten } from "../../../src/lib/schema.js";
import { currentSesi } from "../../../src/lib/session/sessions.js";
import { jadwalUntuk, muatMinggu } from "../schedule/week.js";
import type { ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";

// ===== Functions =====

/**
 * May this person run a session: end, extend, cancel, resume, announce,
 * write group notes (an Asisten off the slot could end someone
 * else's class)? The same people as pairing changes: the slot's own
 * Asisten and substitutes, anyone holding a group in it, and the full
 * `pair` right. A TOT session is everyone's practice. `sesiId` null means
 * the running session; no session lets the action answer for itself.
 */
export async function cekKendaliSesi(res: ApiResponse, nim: string, sesiId: number | null): Promise<boolean> {
    const hak = await hakKendaliSesi(nim, sesiId);
    if (hak === "ok") return true;
    res.status(403).json({ ok: false, kode: hak, hak: "pair" });
    return false;
}

/** cekKendaliSesi without the answer, for screens that hide the controls. */
export async function hakKendaliSesi(nim: string, sesiId: number | null): Promise<"ok" | "tanpa_hak" | "bukan_slotmu"> {
    const db = getDb();
    const s =
        sesiId === null
            ? await currentSesi()
            : (
                  await db
                      .select({ id: sesi.id, tanggal: sesi.tanggal, slot: sesi.slot, jenis: sesi.jenis })
                      .from(sesi)
                      .where(eq(sesi.id, sesiId))
                      .limit(1)
              )[0];
    if (!s || s.jenis === "tot") return "ok";
    const slotRow = await jadwalUntuk(db, s.tanggal, s.slot);
    const hariItu = await orangSesi(db, slotRow, s.tanggal);
    return cekPasangan(db, nim, s.id, (kode) => {
        const k = kode.toUpperCase();
        return (
            !!slotRow &&
            (slotRow.asisten.some((x) => x.toUpperCase() === k) ||
                slotRow.pengganti.some((p) => p.kode.toUpperCase() === k) ||
                hariItu.has(k))
        );
    });
}

/** Who covers or helps the slot on the session's date:
 *  they run it like its own Asisten, even before holding a group. */
export async function orangSesi(
    db: Db,
    slotRow: Awaited<ReturnType<typeof jadwalUntuk>>,
    tanggal: string,
): Promise<Set<string>> {
    if (!slotRow) return new Set();
    const m = (await muatMinggu(db, [slotRow], tanggal)).get(slotRow.id);
    return m ? orangTanggal(m.kursi, m.tugas) : new Set();
}

/**
 * May this person change pairings in this session? The full `pair` right
 * may anywhere; the own-slot right needs them on the slot's schedule
 * (`diSlot`) or already holding a group in this session.
 */
export async function cekPasangan(
    db: Db,
    nim: string,
    sesiId: number,
    diSlot: (kode: string) => boolean,
): Promise<"ok" | "tanpa_hak" | "bukan_slotmu"> {
    const orang = await muatOrang(nim);
    if (!orang) return "tanpa_hak";
    if (bolehPenuh(orang, "pair")) return "ok";
    if (diSlot(orang.kode)) return "ok";
    const [pegang] = await db
        .select({ id: sesiAsisten.id })
        .from(sesiAsisten)
        .where(and(eq(sesiAsisten.sesiId, sesiId), eq(sesiAsisten.asistenNim, nim)))
        .limit(1);
    return pegang ? "ok" : "bukan_slotmu";
}
