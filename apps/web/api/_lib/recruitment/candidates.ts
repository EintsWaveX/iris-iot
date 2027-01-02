/**
 * The candidates as the Panitia sees them (by seat, src/lib/recruitment/rights.ts).
 *
 * GET  candidates[?stage=&status=&q=]  the list
 * GET  candidate?id=   one candidate; biodata and documents only with the documents right
 * GET  berkas?id=      a PDF (a redirect to a 10 minute link): a candidate's own, or any with the documents right
 * POST review          { id, decision: approve | revision, note? }
 */
// ===== Imports =====

import { and, asc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { standing } from "../../../src/lib/recruitment/admission/standing.js";
import {
    CANDIDATE_STATUS,
    DOC_KINDS,
    DOC_VERDICTS,
    STAGES,
    type CandidateRow,
    type DocKind,
} from "../../../src/lib/recruitment/types.js";
import {
    praktikan,
    recAccount,
    recCandidate,
    recDocument,
    recPair,
    recSlotAssignment,
    recSlotExaminer,
} from "../../../src/lib/schema.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { urlBaca } from "../tp/storage.js";
import { namaKandidat } from "./accounts.js";
import { kodePerNim } from "./cutting.js";
import { muatRiwayat } from "./cutting-detail.js";
import {
    berkasDikunci,
    hitungDokumen,
    muatBerkas,
    muatEvents,
    muatHasilBanyak,
    muatStanding,
    wajibEdisi,
} from "./data.js";
import { muatPelaku, wajibHak } from "./rights.js";
import { aturanDokumen } from "./settings.js";

// ===== Helpers =====

function saring(v: unknown): string {
    return typeof v === "string" ? v : "";
}

/** An examiner of the slot this document's candidate sits in (Wawancara or Mengajar) may read the file. */
async function bolehLihatBerkasSlot(db: Db, nim: string, docId: number): Promise<boolean> {
    const rows = await db
        .select({ n: recSlotExaminer.slotId })
        .from(recSlotExaminer)
        .innerJoin(recSlotAssignment, eq(recSlotAssignment.slotId, recSlotExaminer.slotId))
        .innerJoin(recDocument, eq(recDocument.candidateId, recSlotAssignment.candidateId))
        .where(
            and(
                eq(recDocument.id, docId),
                inArray(recSlotAssignment.stage, ["wawancara", "mengajar"]),
                eq(recSlotExaminer.asistenNim, nim),
                inArray(recSlotExaminer.role, ["penguji", "pj_dalam"]),
            ),
        )
        .limit(1);
    if (rows.length) return true;
    const sebaris = alias(recSlotAssignment, "sebaris");
    const pasangan = await db
        .select({ n: recPair.slotId })
        .from(recPair)
        // The CaAs of the pair or anybody else there now, as long as the pair's own CaAs still sits in that shift.
        .innerJoin(sebaris, and(eq(sebaris.slotId, recPair.slotId), eq(sebaris.candidateId, recPair.candidateId)))
        .innerJoin(recSlotAssignment, eq(recSlotAssignment.slotId, recPair.slotId))
        .innerJoin(recDocument, eq(recDocument.candidateId, recSlotAssignment.candidateId))
        .where(and(eq(recDocument.id, docId), eq(recPair.asistenNim, nim)))
        .limit(1);
    return pasangan.length > 0;
}

// ===== Handlers =====

export async function handleDaftarKandidat(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "candidates")) return;
    const stage = saring(req.query.stage);
    const status = saring(req.query.status);
    const q = saring(req.query.q).trim().slice(0, 40);
    if (stage && !(STAGES as readonly string[]).includes(stage))
        return tolak(res, "data_salah", 400, { field: "stage" });
    if (status && !(CANDIDATE_STATUS as readonly string[]).includes(status))
        return tolak(res, "data_salah", 400, { field: "status" });
    const cocok = q ? `%${q.replace(/[\\%_]/g, "\\$&")}%` : "";
    const rows = await db
        .select({
            id: recCandidate.id,
            nim: recCandidate.nim,
            kode: recCandidate.kode,
            nama: namaKandidat,
            status: recCandidate.status,
            stage: recCandidate.currentStage,
            appliedAt: recCandidate.appliedAt,
            biodata: recCandidate.biodata,
            ipk: recCandidate.ipkX100,
            potensiCut: recCandidate.potensiCut,
            revisions: recCandidate.revisionRound,
        })
        .from(recCandidate)
        .leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))
        .leftJoin(praktikan, eq(praktikan.nim, recCandidate.nim))
        .where(
            and(
                eq(recCandidate.editionId, edisi.id),
                q
                    ? or(ilike(namaKandidat, cocok), ilike(recCandidate.nim, cocok), ilike(recCandidate.kode, cocok))
                    : undefined,
            ),
        )
        .orderBy(asc(recCandidate.appliedAt), asc(recCandidate.id));
    const ids = rows.map((r) => r.id);
    const aturan = await aturanDokumen(db);
    const jumlah = await hitungDokumen(db, ids, aturan.required);
    // Stage and status as the results make them (a revealed Lolos moves a
    // candidate on, a revealed Gagal puts them out), so the filters read the same.
    const now = new Date();
    const events = await muatEvents(db, edisi.id);
    const hasil = await muatHasilBanyak(db, ids);
    const candidates: CandidateRow[] = rows
        .map((r) => {
            const st = standing({ status: r.status, currentStage: r.stage }, hasil.get(r.id) ?? [], events, now);
            return {
                id: r.id,
                nim: r.nim,
                kode: r.kode,
                nama: r.nama ?? "",
                kelas: r.biodata?.kelas ?? null,
                angkatan: r.biodata?.angkatan ?? null,
                status: st.status,
                stage: st.stage,
                appliedAt: r.appliedAt.toISOString(),
                docs: jumlah.get(r.id) ?? 0,
                prodi: r.biodata?.prodi ?? null,
                ipk: r.ipk === null ? null : r.ipk / 100,
                potensiCut: r.potensiCut,
                revisions: r.revisions,
            };
        })
        .filter((c) => (!stage || c.stage === stage) && (!status || c.status === status));
    res.status(200).json({ ok: true, candidates });
}

export async function handleKandidatRinci(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const id = Number(req.query.id);
    if (!Number.isInteger(id) || id <= 0) return tolak(res, "data_salah", 400, { field: "id" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "candidates")) return;
    const [r] = await db
        .select({ k: recCandidate, nama: namaKandidat, namaRoster: praktikan.nama })
        .from(recCandidate)
        .leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))
        .leftJoin(praktikan, eq(praktikan.nim, recCandidate.nim))
        .where(and(eq(recCandidate.id, id), eq(recCandidate.editionId, edisi.id)))
        .limit(1);
    if (!r) return tolak(res, "tidak_ditemukan", 404);
    const k = r.k;
    const lengkap = !!p?.hak.documents;
    const dokumen = lengkap ? await muatBerkas(db, k.id) : null;
    const aturan = await aturanDokumen(db);
    const events = await muatEvents(db, edisi.id);
    const st = await muatStanding(db, events, k, new Date());
    res.status(200).json({
        ok: true,
        candidate: {
            id: k.id,
            nim: k.nim,
            kode: k.kode,
            nama: r.nama ?? "",
            // The practicum roster's name for this NIM, if any: a name that differs
            // from the account's is the sign of someone signing up as another (Berkas review).
            namaRoster: r.namaRoster ?? null,
            kelas: k.biodata?.kelas ?? null,
            angkatan: k.biodata?.angkatan ?? null,
            status: st.status,
            stage: st.stage,
            appliedAt: k.appliedAt.toISOString(),
            docs: dokumen ? dokumen.filter((d) => aturan.required.includes(d.kind)).length : 0,
            prodi: k.biodata?.prodi ?? null,
            ipk: k.ipkX100 === null ? null : k.ipkX100 / 100,
            potensiCut: k.potensiCut,
            revisions: k.revisionRound,
            reviewNote: k.reviewNote,
            reviewedBy: k.reviewedBy && ((await kodePerNim(db, [k.reviewedBy])).get(k.reviewedBy) ?? null),
            reviewedAt: k.reviewedAt ? k.reviewedAt.toISOString() : null,
            berkasScore: lengkap ? k.berkasScore : null,
            panitiaNote: k.panitiaNote,
        },
        biodata: lengkap ? k.biodata : null,
        documents: dokumen,
        berkasLocked: await berkasDikunci(db, k.id),
        riwayat: await muatRiwayat(db, k, events),
    });
}

/** A PDF as a 10 minute link, after the rights check: a candidate's own, or the documents right. */
export async function handleBerkas(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const id = Number(req.query.id);
    if (!Number.isInteger(id) || id <= 0) return tolak(res, "data_salah", 400, { field: "id" });
    const db = getDb();
    const [d] = await db
        .select({
            kind: recDocument.kind,
            r2Key: recDocument.r2Key,
            prevR2Key: recDocument.prevR2Key,
            nim: recCandidate.nim,
            editionId: recCandidate.editionId,
        })
        .from(recDocument)
        .innerJoin(recCandidate, eq(recCandidate.id, recDocument.candidateId))
        .where(eq(recDocument.id, id))
        .limit(1);
    if (!d) return tolak(res, "tidak_ditemukan", 404);
    if (s.role === "praktikan") {
        // Another candidate's file looks exactly like no file.
        if (d.nim !== s.nim) return tolak(res, "tidak_ditemukan", 404);
    } else {
        const p = await muatPelaku(db, d.editionId, s.nim);
        // The documents right, or an examiner (interviewer, inside PJ) who sits with this candidate in a slot:
        // the interview sheet has a Berkas button, and the form says to open the files before the interview.
        const pewawancara = await bolehLihatBerkasSlot(db, s.nim, id);
        if (!pewawancara && !wajibHak(res, p, "documents")) return;
        await writeAudit(s.nim, "rec_berkas_baca", { id, nim: d.nim, kind: d.kind });
    }
    // v=1 is the file a re-upload replaced; there is only one earlier version.
    const lama = req.query.v === "1";
    if (lama && !d.prevR2Key) return tolak(res, "tidak_ditemukan", 404);
    let url: string;
    try {
        url = await urlBaca({
            kunci: lama ? d.prevR2Key! : d.r2Key,
            nama: `${d.kind}_${d.nim}.pdf`,
            mime: "application/pdf",
            unduh: req.query.unduh === "1",
        });
    } catch {
        return tolak(res, "penyimpanan_mati", 503);
    }
    res.statusCode = 302;
    res.setHeader("Location", url);
    res.setHeader("Cache-Control", "private, no-store");
    res.end();
}

/** Admin or the Ketua: approve an application or bounce it back with a note. */
export async function handleTinjau(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "approve")) return;
    const b = jsonBody(req);
    const id = Number(b.id);
    if (!Number.isInteger(id) || id <= 0) return tolak(res, "data_salah", 400, { field: "id" });
    if (!["approve", "revision", "withdraw", "mark"].includes(b.decision as string))
        return tolak(res, "data_salah", 400, { field: "decision" });
    const catatan = typeof b.note === "string" ? b.note.trim() : "";
    if (catatan.length > 500) return tolak(res, "data_salah", 400, { field: "note" });
    if (b.decision === "revision" && !catatan) return tolak(res, "data_salah", 400, { field: "note" });
    // An optional Nilai Berkas, and Sesuai or Perbaiki for each file.
    let skor: number | null | undefined;
    if (b.score !== undefined) {
        if (b.score !== null && !(Number.isInteger(b.score) && (b.score as number) >= 0 && (b.score as number) <= 100))
            return tolak(res, "data_salah", 400, { field: "score" });
        skor = b.score as number | null;
    }
    const vonis: [DocKind, "ok" | "fix" | null][] = [];
    if (b.files !== undefined) {
        if (typeof b.files !== "object" || b.files === null || Array.isArray(b.files))
            return tolak(res, "data_salah", 400, { field: "files" });
        for (const [kind, v] of Object.entries(b.files as Record<string, unknown>)) {
            if (!(DOC_KINDS as readonly string[]).includes(kind) || (v !== null && !DOC_VERDICTS.includes(v as never)))
                return tolak(res, "data_salah", 400, { field: "files" });
            vonis.push([kind as DocKind, v as "ok" | "fix" | null]);
        }
    }

    const [k] = await db
        .select()
        .from(recCandidate)
        .where(and(eq(recCandidate.id, id), eq(recCandidate.editionId, edisi.id)))
        .limit(1);
    if (!k) return tolak(res, "tidak_ditemukan", 404);
    if (!["applied", "revision", "approved"].includes(k.status)) return tolak(res, "status_salah", 409);
    // A decision about a file that was replaced or taken off meanwhile is not about what is there now.
    if (typeof b.seen === "object" && b.seen !== null) {
        const kini = new Map((await muatBerkas(db, k.id)).map((d) => [d.kind as string, d.uploadedAt]));
        if (Object.entries(b.seen).some(([kind, at]) => kini.get(kind) !== at)) return tolak(res, "berubah", 409);
    }
    if ((b.decision === "withdraw" || b.decision === "revision") && (await berkasDikunci(db, k.id)))
        return tolak(res, "terkunci", 409);
    // Batalkan Persetujuan (mockup): an approval goes back to waiting while the CaAs is still at the document check.
    if (b.decision === "withdraw") {
        if (k.status !== "approved") return tolak(res, "status_salah", 409);
        await db
            .update(recCandidate)
            .set({ status: "applied", reviewNote: null, reviewedBy: null, reviewedAt: null })
            .where(eq(recCandidate.id, k.id));
        await writeAudit(s.nim, "rec_tinjau", { id: k.id, nim: k.nim, status: "applied" });
        return void res.status(200).json({ ok: true, status: "applied" });
    }
    if (b.decision === "approve") {
        const wajib = (await aturanDokumen(db)).required;
        const n = (await hitungDokumen(db, [k.id], wajib)).get(k.id) ?? 0;
        if (n < wajib.length) return tolak(res, "berkas_kurang", 409);
    }
    // `mark` keeps the marks and the score as they are made; it decides nothing.
    const status = b.decision === "approve" ? "approved" : b.decision === "revision" ? "revision" : k.status;
    const set = {
        ...(b.decision !== "mark" && {
            status,
            reviewNote: catatan || null,
            reviewedBy: s.nim,
            reviewedAt: new Date(),
        }),
        ...(skor !== undefined && { berkasScore: skor }),
        // Each new ask counts once; editing the note of an ask already open does not.
        ...(status === "revision" &&
            k.status !== "revision" && { revisionRound: sql`${recCandidate.revisionRound} + 1` }),
    };
    if (Object.keys(set).length) await db.update(recCandidate).set(set).where(eq(recCandidate.id, k.id));
    for (const [kind, v] of vonis)
        await db
            .update(recDocument)
            .set({ verdict: v })
            .where(and(eq(recDocument.candidateId, k.id), eq(recDocument.kind, kind)));
    if (b.decision !== "mark") await writeAudit(s.nim, "rec_tinjau", { id: k.id, nim: k.nim, status });
    res.status(200).json({ ok: true, status });
}
