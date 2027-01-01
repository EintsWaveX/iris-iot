/**
 * Tambah CaAs (user, 2026-10-25): while the team's Google Form is the way in
 * (src/lib/recruitment/formulir.ts), the Pencipta and the Admin tier
 * (hakPenuh) add each candidate by hand: the form's answers as the biodata, then
 * each PDF downloaded from the form's Drive and uploaded again here. IRIS makes
 * the Kode CaAs they sign in with (recruitment-akun.ts); the Panitia send it.
 *
 * POST /api/recruitment/candidate-add       { nim, nama, biodata, ubah? }  answers the code
 * POST /api/recruitment/candidate-ticket    { id, kind, ukuran, sha256, halaman? }
 * POST /api/recruitment/candidate-document  { id, kind, tiket }
 * POST /api/recruitment/candidate-delete    { id }  a CaAs added by mistake (nothing opened yet)
 *
 * No calendar window: the Panitia keep typing in late arrivals of the form
 * after registration closes. The PDFs go through the same tickets, relay and
 * byte check as a candidate's own upload, keyed under the candidate's NIM.
 */
import { and, eq, sql } from "drizzle-orm";
import type { ApiRequest, ApiResponse } from "./http.js";
import { jsonBody, pgErrorCode, tolak } from "./http.js";
import { getDb } from "../../src/lib/db.js";
import { writeAudit, type SessionPayload, getSessionSecret } from "../../src/lib/auth.js";
import {
    asisten,
    recAccount,
    recAcceptance,
    recCandidate,
    recDocument,
    recStageResult,
    recTeam,
} from "../../src/lib/schema.js";
import { cekNama, cekNimOprec } from "../../src/lib/recruitment/akun.js";
import { daftarAngkatan } from "../../src/lib/recruitment/pendaftaran.js";
import { cekBiodataFormulir } from "../../src/lib/recruitment/validate.js";
import { DOC_KINDS, type CandidateStatus, type DocKind } from "../../src/lib/recruitment/types.js";
import { kunciRekrutmen } from "../../src/lib/tp-r2.js";
import {
    berkasDikunci,
    berkasTiba,
    muatKandidat,
    setelahBerkas,
    simpanDokumen,
    wajibEdisi,
    type Db,
} from "./recruitment-data.js";
import { pembagiKode } from "./recruitment-akun.js";
import { konteksLatihan } from "./recruitment-latihan-ctx.js";
import { muatPelaku, wajibHak, type PelakuServer } from "./recruitment-rights.js";
import { aturanDokumen, bacaSetting } from "./recruitment-settings.js";
import { buatTiketRek, cekParamTiket } from "./recruitment-unggah.js";
import { simpanSiap, tiketUnggah } from "./tp-simpan.js";

/**
 * Who may add and correct a CaAs by hand (user, 2026-10-28): the Ketua and
 * Admin seats (the documents right) and hakPenuh. Otherwise a 403 written here.
 */
async function wajibPenuh(res: ApiResponse, db: Db, edisiId: number, s: SessionPayload): Promise<PelakuServer | null> {
    const p = await muatPelaku(db, edisiId, s.nim);
    if (p && (p.penuh || p.hak.documents)) return p;
    tolak(res, "tanpa_hak", 403);
    return null;
}

interface KandidatRingkas {
    id: number;
    nim: string;
    status: CandidateStatus;
}

async function kandidatId(db: Db, edisiId: number, id: unknown): Promise<KandidatRingkas | null> {
    if (!Number.isInteger(id) || (id as number) <= 0) return null;
    const [k] = await db
        .select({ id: recCandidate.id, nim: recCandidate.nim, status: recCandidate.status })
        .from(recCandidate)
        .where(and(eq(recCandidate.id, id as number), eq(recCandidate.editionId, edisiId)))
        .limit(1);
    return k ?? null;
}

/**
 * Take a CaAs out of the edition, for one added by mistake (a typo in the NIM,
 * a double entry). Everything of theirs goes with them (documents, slots, seats,
 * sheets, results). Refused once they are an Asisten, once an envelope of
 * theirs was opened, since that is a decision a person already saw, or while
 * they lead a Tubes group. The PDFs in
 * R2 are removed with the edition's cleanup. The oprec account goes too when it
 * was made by hand for this CaAs (never signed in to, and no other edition row
 * holds the NIM), so the same NIM can be added again; an account somebody used
 * stays (Reset Akun is its own thing).
 */
export async function handleHapusKandidat(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    if (!(await wajibPenuh(res, db, edisi.id, s))) return;
    const k = await kandidatId(db, edisi.id, jsonBody(req).id);
    if (!k) return tolak(res, "tidak_ditemukan", 404);
    if (k.status === "accepted") return tolak(res, "sudah_jadi_asisten", 409);
    const [dibuka] = await db
        .select({ id: recStageResult.id })
        .from(recStageResult)
        .where(and(eq(recStageResult.candidateId, k.id), sql`${recStageResult.openedAt} is not null`))
        .limit(1);
    const [jadi] = await db
        .select({ id: recAcceptance.candidateId })
        .from(recAcceptance)
        .where(and(eq(recAcceptance.candidateId, k.id), sql`${recAcceptance.promotedAt} is not null`))
        .limit(1);
    if (dibuka || jadi) return tolak(res, "sudah_ada_hasil", 409);
    // A group goes with its leader, scores and files included: another one has to lead it first.
    const [hilang] = await db
        .delete(recCandidate)
        .where(
            and(
                eq(recCandidate.id, k.id),
                sql`not exists (select 1 from ${recTeam} where ${recTeam.leaderId} = ${k.id})`,
            ),
        )
        .returning({ id: recCandidate.id });
    if (!hilang) return tolak(res, "pimpin_kelompok", 409);
    const [lain] = await db
        .select({ id: recCandidate.id })
        .from(recCandidate)
        .where(eq(recCandidate.nim, k.nim))
        .limit(1);
    let akunDihapus = false;
    if (!lain) {
        const [akun] = await db
            .select({ masuk: recAccount.lastSigninAt })
            .from(recAccount)
            .where(eq(recAccount.nim, k.nim))
            .limit(1);
        if (akun && akun.masuk === null) {
            await db.delete(recAccount).where(eq(recAccount.nim, k.nim));
            akunDihapus = true;
        }
    }
    await writeAudit(s.nim, "rec_kandidat_hapus", {
        id: k.id,
        nim: k.nim,
        status: k.status,
        akun: akunDihapus,
    });
    return void res.status(200).json({ ok: true });
}

/**
 * Take one uploaded file off a CaAs (a wrong PDF put in by hand). Full rights only.
 * Their approval stands only while the required files are all there, so removing a
 * required one sends an approved CaAs back to waiting, until Berkas is locked.
 * The PDF in R2 stays until the edition's cleanup (the key is its hash, and a
 * twin upload may share it).
 */
export async function handleHapusBerkas(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    if (!(await wajibPenuh(res, db, edisi.id, s))) return;
    const b = jsonBody(req);
    const k = await kandidatId(db, edisi.id, b.id);
    if (!k) return tolak(res, "tidak_ditemukan", 404);
    if (typeof b.kind !== "string" || !(DOC_KINDS as readonly string[]).includes(b.kind))
        return tolak(res, "data_salah", 400, { field: "kind" });
    const kind = b.kind as DocKind;
    const [ada] = await db
        .select({ id: recDocument.id })
        .from(recDocument)
        .where(and(eq(recDocument.candidateId, k.id), eq(recDocument.kind, kind)))
        .limit(1);
    if (!ada) return tolak(res, "tidak_ditemukan", 404);
    await db.delete(recDocument).where(eq(recDocument.id, ada.id));
    let status: CandidateStatus = k.status;
    if (k.status === "approved" && (await aturanDokumen(db)).required.includes(kind)) {
        if (!(await berkasDikunci(db, k.id))) {
            await db
                .update(recCandidate)
                .set({ status: "applied", reviewNote: null, reviewedBy: null, reviewedAt: null })
                .where(eq(recCandidate.id, k.id));
            status = "applied";
        }
    }
    await writeAudit(s.nim, "rec_berkas_hapus", { id: k.id, nim: k.nim, kind, status });
    return void res.status(200).json({ ok: true, status });
}

/** Catatan Panitia: a free note on a candidate that only the Panitia read. An empty text clears it. */
export async function handleCatatanKandidat(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "candidates")) return;
    const b = jsonBody(req);
    const k = await kandidatId(db, edisi.id, b.id);
    if (!k) return tolak(res, "tidak_ditemukan", 404);
    const teks = typeof b.note === "string" ? b.note.trim() : "";
    if (teks.length > 2000) return tolak(res, "data_salah", 400, { field: "note" });
    // `dari` is the note the writer started from: a colleague's newer one is never written over unseen.
    const dari = typeof b.dari === "string" ? b.dari.trim() : null;
    const [ditulis] = await db
        .update(recCandidate)
        .set({ panitiaNote: teks || null })
        .where(
            and(
                eq(recCandidate.id, k.id),
                dari === null ? undefined : sql`coalesce(${recCandidate.panitiaNote}, '') = ${dari}`,
            ),
        )
        .returning({ id: recCandidate.id });
    if (!ditulis) {
        const [kini] = await db
            .select({ note: recCandidate.panitiaNote })
            .from(recCandidate)
            .where(eq(recCandidate.id, k.id))
            .limit(1);
        return tolak(res, "berubah", 409, { note: kini?.note ?? "" });
    }
    await writeAudit(s.nim, "rec_kandidat_catatan", { id: k.id, kosong: !teks });
    return void res.status(200).json({ ok: true });
}

/**
 * IPK and Potensi Cut on a candidate (the sheet's IPK column and POTENSI-CUT status).
 * Either may be sent alone. IPK is a number from 0 to 4 with at most two decimals, or null to clear it.
 */
export async function handleMetaKandidat(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "candidates")) return;
    const b = jsonBody(req);
    const k = await kandidatId(db, edisi.id, b.id);
    if (!k) return tolak(res, "tidak_ditemukan", 404);
    const set: { ipkX100?: number | null; potensiCut?: boolean } = {};
    if (b.ipk !== undefined) {
        if (b.ipk === null) set.ipkX100 = null;
        else {
            const n = typeof b.ipk === "number" ? b.ipk : Number.NaN;
            const x100 = Math.round(n * 100);
            if (!Number.isFinite(n) || n < 0 || n > 4 || Math.abs(n * 100 - x100) > 1e-6)
                return tolak(res, "data_salah", 400, { field: "ipk" });
            set.ipkX100 = x100;
        }
    }
    if (b.potensiCut !== undefined) {
        if (typeof b.potensiCut !== "boolean") return tolak(res, "data_salah", 400, { field: "potensiCut" });
        set.potensiCut = b.potensiCut;
    }
    if (!Object.keys(set).length) return tolak(res, "data_salah", 400, { field: "ipk" });
    await db.update(recCandidate).set(set).where(eq(recCandidate.id, k.id));
    await writeAudit(s.nim, "rec_kandidat_meta", { id: k.id, ...set });
    return void res.status(200).json({ ok: true });
}

/** A candidate from the Google Form, or a correction of one already added (`ubah`). */
export async function handleTambahKandidat(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    if (!(await wajibPenuh(res, db, edisi.id, s))) return;
    const b = jsonBody(req);
    const nim = typeof b.nim === "string" ? b.nim.trim() : b.nim;
    if (!cekNimOprec(nim)) return tolak(res, "data_salah", 400, { field: "nim" });
    const nama = cekNama(b.nama);
    if (!nama) return tolak(res, "data_salah", 400, { field: "nama" });
    const ubah = b.ubah === true;
    const set = await bacaSetting(db, "kodeCaas");
    const lama = await muatKandidat(db, edisi.id, nim);
    const punya = ubah ? lama?.biodata.angkatan : undefined;
    const bio = cekBiodataFormulir(
        b.biodata,
        set.jurusan.map((j) => j.prodi),
        [...daftarAngkatan(await bacaSetting(db, "pendaftaran")), ...(punya ? [punya] : [])],
    );
    if (!bio.ok) return tolak(res, "data_salah", 400, { field: bio.field });

    // Asisten are never candidates.
    const [a] = await db.select({ nim: asisten.nim }).from(asisten).where(eq(asisten.nim, nim)).limit(1);
    if (a) return tolak(res, "nim_asisten", 409);

    if (ubah && !lama) return tolak(res, "tidak_ditemukan", 404);
    if (!ubah && lama) return tolak(res, "sudah_daftar", 409, { id: lama.id });

    let baris: { id: number; kode: string | null } | null;
    try {
        baris = await db.transaction(async (tx) => {
            const beri = await pembagiKode(tx, edisi.id, set);
            // Read again under a lock: Ganti Kode may have just given a new one.
            const [kini] = lama
                ? await tx
                      .select({ kode: recCandidate.kode, biodata: recCandidate.biodata })
                      .from(recCandidate)
                      .where(eq(recCandidate.id, lama.id))
                      .for("update")
                : [];
            // A code once given stays, also when the jurusan is corrected: the CaAs may have it already.
            const kode = kini?.kode ?? beri(bio.biodata.prodi);
            if (!kode && !lama) return null;
            const akun = tx.insert(recAccount).values({ nim, nama });
            // The account is shared with the live edition: practice may add one, never rename one.
            await (konteksLatihan()
                ? akun.onConflictDoNothing()
                : akun.onConflictDoUpdate({ target: recAccount.nim, set: { nama } }));
            if (lama) {
                await tx
                    .update(recCandidate)
                    .set({ biodata: { ...kini?.biodata, ...bio.biodata }, kode })
                    .where(eq(recCandidate.id, lama.id));
                return { id: lama.id, kode };
            }
            const [k] = await tx
                .insert(recCandidate)
                .values({ editionId: edisi.id, nim, biodata: bio.biodata, kode })
                .returning({ id: recCandidate.id });
            return { id: k.id, kode };
        });
    } catch (e) {
        if (pgErrorCode(e) === "23505") return tolak(res, "sudah_daftar", 409);
        throw e;
    }
    if (!baris) return tolak(res, "kode_habis", 409, { prodi: true });
    // Never the code.
    await writeAudit(s.nim, ubah ? "rec_kandidat_ubah" : "rec_kandidat_tambah", {
        nim,
        id: baris.id,
    });
    res.status(200).json({ ok: true, candidate: { ...baris, nim, nama } });
}

/** Step 1 of a Panitia upload: where to PUT one PDF for this candidate. */
export async function handleTiketPanitia(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    if (!(await wajibPenuh(res, db, edisi.id, s))) return;
    const b = jsonBody(req);
    const k = await kandidatId(db, edisi.id, b.id);
    if (!k) return tolak(res, "tidak_ditemukan", 404);
    const aturan = await aturanDokumen(db);
    const p = cekParamTiket(b, aturan.batas);
    if (!p.ok) return tolak(res, p.kode, 400);
    if (!aturan.semua.includes(p.kind)) return tolak(res, "format_salah", 400);
    if (!simpanSiap()) return tolak(res, "penyimpanan_mati", 503);

    const [ada] = await db
        .select({ sha256: recDocument.sha256 })
        .from(recDocument)
        .where(and(eq(recDocument.candidateId, k.id), eq(recDocument.kind, p.kind)))
        .limit(1);
    if (ada?.sha256 === p.sha256) return void res.status(200).json({ ok: true, sama: true });
    const kunci = kunciRekrutmen(edisi.id, k.nim, p.kind, p.sha256);
    const put = await tiketUnggah({ kunci, ukuran: p.ukuran, sha256: p.sha256, halaman: p.halaman });
    const tiket = await buatTiketRek(getSessionSecret(), {
        k: kunci,
        n: p.ukuran,
        s: p.sha256,
        h: p.halaman,
        nim: k.nim,
        ed: edisi.id,
        kind: p.kind,
    });
    res.status(200).json({ ok: true, sama: false, url: put.url, tiket });
}

/** Step 2: the uploaded PDF becomes the candidate's document of that kind. */
export async function handleDokumenPanitia(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    if (!(await wajibPenuh(res, db, edisi.id, s))) return;
    const b = jsonBody(req);
    const k = await kandidatId(db, edisi.id, b.id);
    if (!k) return tolak(res, "tidak_ditemukan", 404);
    const t = await berkasTiba(res, b, { nim: k.nim, ed: edisi.id });
    if (!t) return;

    const d = await simpanDokumen(db, k.id, t);
    const status = await setelahBerkas(db, k, await aturanDokumen(db));
    await writeAudit(s.nim, "rec_dokumen_panitia", { nim: k.nim, kind: t.kind, ukuran: t.n });
    res.status(200).json({
        ok: true,
        document: {
            id: d.id,
            kind: d.kind,
            size: d.size,
            uploadedAt: d.uploadedAt.toISOString(),
            note: d.note,
        },
        status,
    });
}
