/**
 * Who sits where in the Panitia.
 *
 * GET  committee
 * POST seat    { nim, division, isKoor?, title? }
 * POST unseat  { nim }
 */
// ===== Imports =====

import { and, eq } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { bolehDuduk } from "../../../src/lib/recruitment/rights.js";
import { DIVISIONS, type CommitteeDivision } from "../../../src/lib/recruitment/types.js";
import { cekNimRek } from "../../../src/lib/recruitment/validate.js";
import { recCommittee } from "../../../src/lib/schema.js";
import { jsonBody, pgErrorCode, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { antre } from "./accounts.js";
import { muatKolam, muatKursiSemua, wajibEdisi } from "./data.js";
import { anggotaPanitia, muatPelaku } from "./rights.js";

// ===== Helpers =====

/** One change to the committee's seats at a time, so a star or a move never crosses a colleague's. */
const antreKursi = (tx: Pick<Db, "execute">, edisiId: number) => antre(tx, `rec-kursi|${edisiId}`);

/** The seat as it is written: in practice `muatKursi` gives whoever practices the Ketua's seat, which is on no list. */
async function kursiTertulis(tx: Pick<Db, "select">, edisiId: number, nim: string) {
    const [r] = await tx
        .select({ division: recCommittee.division, title: recCommittee.title })
        .from(recCommittee)
        .where(and(eq(recCommittee.editionId, edisiId), eq(recCommittee.asistenNim, nim)))
        .limit(1);
    return r ?? null;
}

// ===== Handlers =====

export async function handlePanitia(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!anggotaPanitia(p)) return tolak(res, "tanpa_hak", 403);
    const seats = await muatKursiSemua(db, edisi.id);
    // Whoever may seat people also needs the Asisten to pick from.
    const boleh = !!p && (p.hak.board || p.hak.seatKetua);
    res.status(200).json({ ok: true, seats, ...(boleh ? { pool: await muatKolam(db) } : {}) });
}

export async function handleDuduk(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!p || (!p.hak.board && !p.hak.seatKetua)) return tolak(res, "tanpa_hak", 403);
    const b = jsonBody(req);
    if (!cekNimRek(b.nim)) return tolak(res, "data_salah", 400, { field: "nim" });
    if (!(DIVISIONS as readonly unknown[]).includes(b.division))
        return tolak(res, "data_salah", 400, { field: "division" });
    const division = b.division as CommitteeDivision;
    if (b.isKoor !== undefined && typeof b.isKoor !== "boolean")
        return tolak(res, "data_salah", 400, { field: "isKoor" });
    let judul: string | null = null;
    if (b.title !== undefined && b.title !== null) {
        if (typeof b.title !== "string" || b.title.trim().length > 40)
            return tolak(res, "data_salah", 400, { field: "title" });
        judul = b.title.trim() || null;
    }
    // Only the Pencipta and Admin tier seat the Ketua; the Ketua seats the rest.
    if (division === "ketua" && !p.hak.seatKetua) return tolak(res, "tanpa_hak", 403, { hak: "seatKetua" });
    if (division !== "ketua" && !p.hak.board) return tolak(res, "tanpa_hak", 403, { hak: "board" });

    const target = await muatOrang(b.nim);
    if (!target || !bolehDuduk(target.status)) return tolak(res, "bukan_asisten", 404);
    const bintang = division === "ketua" || division === "wakil" ? false : b.isKoor === true;

    let tolakan: [kode: string, status: number, extra?: Record<string, unknown>] | null;
    try {
        tolakan = await db.transaction(async (tx) => {
            await antreKursi(tx, edisi.id);
            const lama = await kursiTertulis(tx, edisi.id, target.nim);
            if (lama?.division === "ketua" && !p.hak.seatKetua) return ["tanpa_hak", 403, { hak: "seatKetua" }];
            if (b.dari !== undefined && b.dari !== (lama?.division ?? null)) return ["berubah", 409];
            // A star or a click in the same division leaves the title as it is, unless one is sent.
            const title = b.title === undefined && lama?.division === division ? lama.title : judul;
            if (bintang)
                await tx
                    .update(recCommittee)
                    .set({ isKoor: false })
                    .where(and(eq(recCommittee.editionId, edisi.id), eq(recCommittee.division, division)));
            const isi = { division, isKoor: bintang, title, seatedBy: s.nim };
            await tx
                .insert(recCommittee)
                .values({ editionId: edisi.id, asistenNim: target.nim, ...isi })
                .onConflictDoUpdate({
                    target: [recCommittee.editionId, recCommittee.asistenNim],
                    set: { ...isi, seatedAt: new Date() },
                });
            return null;
        });
    } catch (e) {
        if (pgErrorCode(e) === "23505") return tolak(res, "ketua_sudah_ada", 409);
        throw e;
    }
    if (tolakan) return tolak(res, ...tolakan);
    await writeAudit(s.nim, "rec_duduk", { nim: target.nim, division, isKoor: bintang });
    res.status(200).json({ ok: true, seats: await muatKursiSemua(db, edisi.id) });
}

export async function handleCabut(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!p || (!p.hak.board && !p.hak.seatKetua)) return tolak(res, "tanpa_hak", 403);
    const b = jsonBody(req);
    if (!cekNimRek(b.nim)) return tolak(res, "data_salah", 400, { field: "nim" });
    const nim = b.nim;
    const hasil = await db.transaction(async (tx) => {
        await antreKursi(tx, edisi.id);
        const kursi = await kursiTertulis(tx, edisi.id, nim);
        if (b.dari !== undefined && b.dari !== (kursi?.division ?? null)) return "berubah";
        if (!kursi) return "tidak_ditemukan";
        if (kursi.division === "ketua" && !p.hak.seatKetua) return "tanpa_hak";
        await tx
            .delete(recCommittee)
            .where(and(eq(recCommittee.editionId, edisi.id), eq(recCommittee.asistenNim, nim)));
        return kursi;
    });
    if (hasil === "berubah") return tolak(res, hasil, 409);
    if (hasil === "tidak_ditemukan") return tolak(res, hasil, 404);
    if (hasil === "tanpa_hak") return tolak(res, hasil, 403, { hak: "seatKetua" });
    await writeAudit(s.nim, "rec_cabut", { nim, division: hasil.division });
    res.status(200).json({ ok: true, seats: await muatKursiSemua(db, edisi.id) });
}
