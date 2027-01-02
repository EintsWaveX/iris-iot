/**
 * A candidate's own application and results.
 *
 * GET  me        my candidacy, documents and envelopes
 * POST ticket    { kind, ukuran, sha256, halaman? }  where to PUT one PDF
 * POST apply     { biodata, docs: [{ kind, tiket }], consent: true }
 * POST document  { kind, tiket }  confirm a (re)upload
 * POST withdraw  step back from the process
 * GET  envelopes      one exists only once its stage is locked and its reveal time has passed; a sealed one carries no result
 * POST envelope-open  the result
 */
// ===== Imports =====

import { and, eq } from "drizzle-orm";
import { getSessionSecret, writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { envelopeVisible } from "../../../src/lib/recruitment/admission/cutting.js";
import { lite } from "../../../src/lib/recruitment/banner.js";
import { gateOpen, nextPublicEvent } from "../../../src/lib/recruitment/gates.js";
import { FORMULIR } from "../../../src/lib/recruitment/google-form.js";
import type { DocKind, EventLite, RecEvent } from "../../../src/lib/recruitment/types.js";
import { cekBiodata } from "../../../src/lib/recruitment/validate.js";
import {
    recAcceptance,
    recCandidate,
    recDocument,
    recStageResult,
    type RecCandidateRow,
} from "../../../src/lib/schema.js";
import { kunciRekrutmen } from "../../../src/lib/tp/r2.js";
import { jsonBody, pgErrorCode, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { simpanSiap, tiketUnggah } from "../tp/storage.js";
import { muatAkhir } from "./admission-candidate.js";
import { tahapDari } from "./cutting.js";
import {
    berkasTiba,
    kandidatSendiri,
    muatAmplop,
    muatDokumen,
    muatEdisiHidup,
    muatEvents,
    muatEventSendiri,
    muatKandidat,
    muatStanding,
    setelahBerkas,
    simpanDokumen,
    wajibEdisi,
} from "./data.js";
import { pastikanHasil } from "./practice-samples.js";
import { aturanDokumen, bacaSetting } from "./settings.js";
import { buatTiketRek, cekParamTiket } from "./uploads.js";

// ===== Helpers =====

/* ================================================================= POST */

/** Out, accepted or withdrawn, as far as the candidate knows: a closed envelope is not given away. */
const selesai = async (db: Db, events: RecEvent[], k: RecCandidateRow, now: Date) =>
    ["withdrawn", "out", "accepted"].includes((await muatStanding(db, events, k, now, true)).status);

// ===== Handlers =====

export async function handleSaya(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await muatEdisiHidup(db);
    if (!edisi) {
        return void res.status(200).json({
            ok: true,
            edition: null,
            candidate: null,
            documents: [],
            envelopes: [],
            pending: [],
            akhir: null,
            daftarOpen: false,
            now: new Date().toISOString(),
        });
    }
    const now = new Date();
    const events = await muatEvents(db, edisi.id);
    const k = await muatKandidat(db, edisi.id, s.nim);
    const amplop = k ? await muatAmplop(db, k.id, now) : { envelopes: [], pending: [] };
    // Status and stage as the candidate has seen them: an envelope not opened yet changes nothing here.
    const lihat = k ? await muatStanding(db, events, k, now, true) : null;
    const berkasDibuka = amplop.envelopes.some((a) => a.stage === "berkas" && a.opened);
    res.status(200).json({
        ok: true,
        edition: edisi,
        candidate: k ? { ...kandidatSendiri(k), status: lihat!.status, stage: lihat!.stage } : null,
        // The ids are the candidate's own: berkas answers 404 for anyone else's.
        // The Admin's mark on each file reaches the CaAs while a fix is asked, and once their Berkas envelope is opened.
        documents: k
            ? (await muatDokumen(db, k.id)).map((d) => ({
                  ...d,
                  verdict: lihat?.status === "revision" || berkasDibuka ? (d.verdict ?? null) : null,
              }))
            : [],
        envelopes: amplop.envelopes,
        pending: amplop.pending,
        akhir: k && lihat!.status === "accepted" ? await muatAkhir(db, edisi.id, k.id, now) : null,
        daftarOpen: gateOpen(events, "daftar", now),
        words: await bacaSetting(db, "words"),
        now: now.toISOString(),
    });
}

/** Step 1 of an upload: where to PUT one PDF. */
export async function handleTiket(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const aturan = await aturanDokumen(db);
    const p = cekParamTiket(jsonBody(req), aturan.batas);
    if (!p.ok) return tolak(res, p.kode, 400);
    const now = new Date();
    const k = await muatKandidat(db, edisi.id, s.nim);
    const events = await muatEvents(db, edisi.id);
    if (k && (await selesai(db, events, k, now))) return tolak(res, "status_salah", 409);
    // Registration is open, or Admin asked this candidate for a revision.
    if (!gateOpen(events, "daftar", now) && k?.status !== "revision") return tolak(res, "jendela_tutup", 409);
    if (!k && !aturan.required.includes(p.kind)) return tolak(res, "format_salah", 400);
    if (!simpanSiap()) return tolak(res, "penyimpanan_mati", 503);

    const kunci = kunciRekrutmen(edisi.id, s.nim, p.kind, p.sha256);
    if (k) {
        const [ada] = await db
            .select({ sha256: recDocument.sha256 })
            .from(recDocument)
            .where(and(eq(recDocument.candidateId, k.id), eq(recDocument.kind, p.kind)))
            .limit(1);
        if (ada?.sha256 === p.sha256) return void res.status(200).json({ ok: true, sama: true });
    }
    const put = await tiketUnggah({ kunci, ukuran: p.ukuran, sha256: p.sha256, halaman: p.halaman });
    const tiket = await buatTiketRek(getSessionSecret(), {
        k: kunci,
        n: p.ukuran,
        s: p.sha256,
        h: p.halaman,
        nim: s.nim,
        ed: edisi.id,
        kind: p.kind,
    });
    res.status(200).json({ ok: true, sama: false, url: put.url, tiket });
}

/** The application: biodata, the three PDFs already in R2, and the consent. */
export async function handleDaftar(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    // The team's Google Form is the way in; the Panitia add each candidate.
    if (FORMULIR) return tolak(res, "daftar_lewat_formulir", 409, { url: FORMULIR.url });
    const b = jsonBody(req);
    if (b.consent !== true) return tolak(res, "data_salah", 400, { field: "consent" });
    const bio = cekBiodata(b.biodata);
    if (!bio.ok) return tolak(res, "data_salah", 400, { field: bio.field });
    const docs = Array.isArray(b.docs) ? b.docs : [];
    const jenis = docs.map((d: unknown) => (d as { kind?: unknown })?.kind);
    const wajib = (await aturanDokumen(db)).required;
    if (docs.length !== wajib.length || wajib.some((k) => !jenis.includes(k)) || new Set(jenis).size !== jenis.length)
        return tolak(res, "data_salah", 400, { field: "docs" });

    if (!gateOpen(await muatEvents(db, edisi.id), "daftar", new Date())) return tolak(res, "jendela_tutup", 409);
    // Anyone with an oprec account may apply, on the practicum roster or not.
    if (await muatKandidat(db, edisi.id, s.nim)) return tolak(res, "sudah_daftar", 409);

    const berkas: { kind: DocKind; k: string; n: number; s: string }[] = [];
    for (const d of docs as { kind: DocKind; tiket: unknown }[]) {
        const t = await berkasTiba(res, d, { nim: s.nim, ed: edisi.id }, { kind: d.kind });
        if (!t) return;
        berkas.push({ kind: d.kind, k: t.k, n: t.n, s: t.s });
    }

    let baris;
    try {
        baris = await db.transaction(async (tx) => {
            const [k] = await tx
                .insert(recCandidate)
                .values({ editionId: edisi.id, nim: s.nim, biodata: bio.biodata })
                .returning();
            await tx.insert(recDocument).values(
                berkas.map((f) => ({
                    candidateId: k.id,
                    kind: f.kind,
                    r2Key: f.k,
                    size: f.n,
                    sha256: f.s,
                })),
            );
            return k;
        });
    } catch (e) {
        if (pgErrorCode(e) === "23505") return tolak(res, "sudah_daftar", 409);
        throw e;
    }
    await writeAudit(s.nim, "rec_daftar", { edition: edisi.id });
    res.status(200).json({ ok: true, candidate: kandidatSendiri(baris) });
}

/** Step 2: a (re)uploaded PDF becomes the candidate's document of that kind. */
export async function handleDokumen(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const b = jsonBody(req);
    const k = await muatKandidat(db, edisi.id, s.nim);
    if (!k) return tolak(res, "tidak_ditemukan", 404);
    const events = await muatEvents(db, edisi.id);
    const now = new Date();
    if (await selesai(db, events, k, now)) return tolak(res, "status_salah", 409);
    if (!gateOpen(events, "daftar", now) && k.status !== "revision") return tolak(res, "jendela_tutup", 409);

    const t = await berkasTiba(res, b, { nim: s.nim, ed: edisi.id });
    if (!t) return;

    const d = await simpanDokumen(db, k.id, t);
    const status = await setelahBerkas(db, k, await aturanDokumen(db));
    await writeAudit(s.nim, "rec_dokumen", { kind: t.kind, ukuran: t.n });
    res.status(200).json({
        ok: true,
        document: { kind: d.kind, size: d.size, uploadedAt: d.uploadedAt.toISOString(), note: d.note },
        status,
    });
}

export async function handleMundur(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const k = await muatKandidat(db, edisi.id, s.nim);
    if (!k) return tolak(res, "tidak_ditemukan", 404);
    if (await selesai(db, await muatEvents(db, edisi.id), k, new Date())) return tolak(res, "status_salah", 409);
    // An Asisten account outlives the application: the committee ends that one.
    const [jadi] = await db
        .select({ nim: recAcceptance.promotedNim })
        .from(recAcceptance)
        .where(eq(recAcceptance.candidateId, k.id))
        .limit(1);
    if (jadi?.nim) return tolak(res, "status_salah", 409);
    await db.update(recCandidate).set({ status: "withdrawn" }).where(eq(recCandidate.id, k.id));
    await writeAudit(s.nim, "rec_mundur", { edition: edisi.id });
    res.status(200).json({ ok: true, status: "withdrawn" });
}

/** GET envelopes: the candidate's own inbox. Sealed ones carry no result. */
export async function handleAmplop(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const k = await muatKandidat(db, edisi.id, s.nim);
    const now = new Date();
    const a = k ? await muatAmplop(db, k.id, now) : { envelopes: [], pending: [] };
    res.status(200).json({ ok: true, ...a, now: now.toISOString() });
}

/** POST envelope-open { stage }: stamps opened_at and finally answers the result. */
export async function handleAmplopBuka(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const stage = tahapDari(jsonBody(req).stage);
    if (!stage) return void tolak(res, "data_salah", 400, { field: "stage" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const k = await muatKandidat(db, edisi.id, s.nim);
    if (!k) return void tolak(res, "tidak_ditemukan", 404);
    const now = new Date();
    // Free mode (Mode Latihan): an envelope that does not exist yet is made, so there is always one to read.
    await pastikanHasil(db, k.id, stage, s.nim);
    const [r] = await db
        .select()
        .from(recStageResult)
        .where(and(eq(recStageResult.candidateId, k.id), eq(recStageResult.stage, stage)))
        .limit(1);
    // Before the time, or unlocked, it looks exactly like no envelope at all.
    if (!r || !r.proposal || r.proposal === "tahan" || !envelopeVisible(r, now))
        return void tolak(res, "tidak_ditemukan", 404);
    const dibuka = r.openedAt ?? now;
    if (!r.openedAt) await db.update(recStageResult).set({ openedAt: dibuka }).where(eq(recStageResult.id, r.id));
    const events = await muatEvents(db, edisi.id);
    let next: EventLite | null = null;
    if (r.proposal === "lolos") {
        // Not this announcement itself (it runs all day; the last stage's ends them all), nor registration, nor
        // a Pilih Jadwal: the reveal names the pick window in a line of its own.
        const sesudah = events.filter(
            (e) =>
                !e.gates.includes("daftar") &&
                e.kind !== "pick" &&
                !(e.kind === "announcement" && (e.stage === stage || stage === "penerimaan")),
        );
        const e = nextPublicEvent(
            sesudah,
            now,
            await muatEventSendiri(db, k.id, await muatStanding(db, events, k, now, true)),
        );
        next = e ? lite(e) : null;
    }
    res.status(200).json({
        ok: true,
        stage,
        result: r.proposal,
        openedAt: dibuka.toISOString(),
        next,
    });
}
