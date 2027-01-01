/**
 * Recruitment reads shared by the routes: the live edition, its calendar,
 * who sits where, and a candidate's own row. Rows become the shapes of
 * src/lib/recruitment/types.ts here and nowhere else.
 */
import { and, asc, desc, eq, inArray, isNotNull, notInArray, sql } from "drizzle-orm";
import { getDb } from "../../src/lib/db.js";
import { getSessionSecret } from "../../src/lib/auth.js";
import {
    recAcceptance,
    asisten,
    recCandidate,
    recCommittee,
    recDocument,
    recEdition,
    recEvent,
    recMakeup,
    recSlot,
    recSlotAssignment,
    recStageResult,
    type RecCandidateRow,
    type RecEventRow,
} from "../../src/lib/schema.js";
import type {
    CandidateSelf,
    CandidateStatus,
    CommitteeDivision,
    EditionInfo,
    BerkasFile,
    CutStage,
    EnvelopeView,
    RecDocument,
    RecEvent,
    SeatRow,
    StageKey,
} from "../../src/lib/recruitment/types.js";
import { CUT_STAGES, STAGES } from "../../src/lib/recruitment/types.js";
import { envelopeVisible } from "../../src/lib/recruitment/cutting.js";
import { reached, standing, type ResultLite, type Standing } from "../../src/lib/recruitment/standing.js";
import { bacaTiketRek, periksaBerkas, type TiketRek } from "./recruitment-unggah.js";
import { konteksLatihan } from "./recruitment-latihan-ctx.js";
import { tolak, type ApiResponse } from "./http.js";
import { SimpanGalat } from "./tp-simpan.js";

export type Db = ReturnType<typeof getDb>;

/** The live edition, or a 404 answer and null. */
export async function wajibEdisi(res: ApiResponse, db: Db): Promise<EditionInfo | null> {
    const e = await muatEdisiHidup(db);
    if (!e) tolak(res, "tidak_ada_edisi", 404);
    return e;
}

/** The edition people are using now: the newest one that is live. */
export async function muatEdisiHidup(db: Db): Promise<EditionInfo | null> {
    // Mode Latihan: an Asisten in practice works on the practice edition (recruitment-latihan.ts).
    const latihan = konteksLatihan();
    if (latihan) return latihan.edisi;
    const [r] = await db
        .select({
            id: recEdition.id,
            year: recEdition.year,
            title: recEdition.title,
            status: recEdition.status,
        })
        .from(recEdition)
        .where(eq(recEdition.status, "live"))
        .orderBy(desc(recEdition.year))
        .limit(1);
    return r ?? null;
}

/** A next edition has been created but not opened: the banner says "segera". */
export async function adaEdisiDraft(db: Db): Promise<boolean> {
    const [r] = await db.select({ id: recEdition.id }).from(recEdition).where(eq(recEdition.status, "draft")).limit(1);
    return !!r;
}

export function eventDariRow(r: RecEventRow): RecEvent {
    return {
        id: r.id,
        kind: r.kind,
        title: r.title,
        startsOn: r.startsOn,
        endsOn: r.endsOn,
        dayStart: r.dayStart,
        dayEnd: r.dayEnd,
        place: r.place,
        internal: r.internal,
        audience: r.audience,
        gates: Array.isArray(r.gates) ? r.gates : [],
        stage: r.stage,
        color: r.color,
        sort: r.sort,
        versi: r.updatedAt?.toISOString(),
    };
}

export async function muatEvents(db: Db, edisiId: number): Promise<RecEvent[]> {
    const rows = await db
        .select()
        .from(recEvent)
        .where(eq(recEvent.editionId, edisiId))
        .orderBy(asc(recEvent.startsOn), asc(recEvent.sort), asc(recEvent.id));
    return rows.map(eventDariRow);
}

export interface Kursi {
    division: CommitteeDivision;
    isKoor: boolean;
    title: string | null;
}

export async function muatKursi(db: Db, edisiId: number, nim: string): Promise<Kursi | null> {
    const [r] = await db
        .select({
            division: recCommittee.division,
            isKoor: recCommittee.isKoor,
            title: recCommittee.title,
        })
        .from(recCommittee)
        .where(and(eq(recCommittee.editionId, edisiId), eq(recCommittee.asistenNim, nim)))
        .limit(1);
    if (r) return r;
    // Practice: whoever is practicing holds every Panitia right on the practice edition (the Ketua's).
    const latihan = konteksLatihan();
    if (latihan && latihan.mode === "asisten" && latihan.edisi.id === edisiId && latihan.nim === nim)
        return { division: "ketua", isKoor: false, title: "Latihan" };
    return null;
}

export async function muatKursiSemua(db: Db, edisiId: number): Promise<SeatRow[]> {
    const rows = await db
        .select({
            nim: recCommittee.asistenNim,
            nama: asisten.nama,
            kode: asisten.kode,
            division: recCommittee.division,
            isKoor: recCommittee.isKoor,
            title: recCommittee.title,
        })
        .from(recCommittee)
        .innerJoin(asisten, eq(asisten.nim, recCommittee.asistenNim))
        .where(eq(recCommittee.editionId, edisiId))
        .orderBy(asc(recCommittee.division), desc(recCommittee.isKoor), asc(asisten.kode));
    return rows;
}

/**
 * The Asisten the Ketua may seat: everyone not inactive or alumni (on leave
 * is not special-cased, user 2026-10-23). Only a caller with the board or
 * seatKetua right ever gets this list.
 */
export async function muatKolam(db: Db): Promise<{ nim: string; nama: string; kode: string }[]> {
    return db
        .select({ nim: asisten.nim, nama: asisten.nama, kode: asisten.kode })
        .from(asisten)
        .where(notInArray(asisten.status, ["nonaktif", "alumni"]))
        .orderBy(asc(asisten.kode));
}

/** A candidate's row for one NIM. The caller names the NIM; nothing here widens it. */
export async function muatKandidat(db: Db, edisiId: number, nim: string): Promise<RecCandidateRow | null> {
    const [r] = await db
        .select()
        .from(recCandidate)
        .where(and(eq(recCandidate.editionId, edisiId), eq(recCandidate.nim, nim)))
        .limit(1);
    // A second look in code: whatever the query returned, it is this NIM's.
    return r && r.nim === nim ? r : null;
}

export function kandidatSendiri(r: RecCandidateRow): CandidateSelf {
    return {
        id: r.id,
        status: r.status,
        stage: r.currentStage,
        appliedAt: r.appliedAt.toISOString(),
        biodata: r.biodata,
        reviewNote: r.reviewNote,
    };
}

export async function muatDokumen(db: Db, kandidatId: number): Promise<(RecDocument & { id: number })[]> {
    const rows = await db
        .select({
            id: recDocument.id,
            kind: recDocument.kind,
            size: recDocument.size,
            uploadedAt: recDocument.uploadedAt,
            note: recDocument.note,
            verdict: recDocument.verdict,
        })
        .from(recDocument)
        .where(eq(recDocument.candidateId, kandidatId))
        .orderBy(asc(recDocument.kind));
    return rows.map((d) => ({ ...d, uploadedAt: d.uploadedAt.toISOString() }));
}

/** Accepted, and said no after the announcement: the only reason somebody comes off the locked list. */
const MENOLAK = sql<boolean>`${recStageResult.stage} = 'penerimaan' and coalesce(${recAcceptance.decision} = 'tolak', false)`;

/** Every stage result of one candidate, as the standing and the envelope read it. */
async function muatHasil(db: Db, kandidatId: number): Promise<(ResultLite & { id: number })[]> {
    return db
        .select({
            id: recStageResult.id,
            stage: recStageResult.stage,
            proposal: recStageResult.proposal,
            locked: recStageResult.locked,
            revealAt: recStageResult.revealAt,
            openedAt: recStageResult.openedAt,
            declined: MENOLAK,
        })
        .from(recStageResult)
        .leftJoin(recAcceptance, eq(recAcceptance.candidateId, recStageResult.candidateId))
        .where(eq(recStageResult.candidateId, kandidatId));
}

/** The stage results of many candidates at once, by candidate id. */
export async function muatHasilBanyak(db: Db, ids: number[]): Promise<Map<number, (ResultLite & { id: number })[]>> {
    const peta = new Map<number, (ResultLite & { id: number })[]>();
    if (!ids.length) return peta;
    const rows = await db
        .select({
            id: recStageResult.id,
            candidateId: recStageResult.candidateId,
            stage: recStageResult.stage,
            proposal: recStageResult.proposal,
            locked: recStageResult.locked,
            revealAt: recStageResult.revealAt,
            openedAt: recStageResult.openedAt,
            declined: MENOLAK,
        })
        .from(recStageResult)
        .leftJoin(recAcceptance, eq(recAcceptance.candidateId, recStageResult.candidateId))
        .where(inArray(recStageResult.candidateId, ids));
    for (const { candidateId, ...r } of rows) {
        const ada = peta.get(candidateId);
        if (ada) ada.push(r);
        else peta.set(candidateId, [r]);
    }
    return peta;
}

/**
 * Where a candidate stands. By default as the server sees it (a revealed
 * result counts), which authorises picking and attending. `seen` is for the
 * candidate's own page and banner: a result counts once they opened it.
 */
export async function muatStanding(
    db: Db,
    events: readonly RecEvent[],
    k: Pick<RecCandidateRow, "id" | "status" | "currentStage">,
    now: Date,
    seen = false,
): Promise<Standing> {
    return standing(k, await muatHasil(db, k.id), events, now, { seen });
}

/** Do they know they reached this stage? Until its envelope is opened, no answer may tell (tubes, Susulan). */
export async function tahuSampai(
    db: Db,
    events: readonly RecEvent[],
    k: Pick<RecCandidateRow, "id" | "status" | "currentStage">,
    stage: StageKey,
    now: Date,
): Promise<boolean> {
    return reached(await muatStanding(db, events, k, now, true), stage);
}

const CUT: readonly string[] = CUT_STAGES;
const urutTahap = (x: { stage: string }, y: { stage: string }) =>
    STAGES.indexOf(x.stage as CutStage) - STAGES.indexOf(y.stage as CutStage);

/** The envelopes a candidate may see (revealed), and the ones still waiting (no result). */
export async function muatAmplop(
    db: Db,
    kandidatId: number,
    now: Date,
): Promise<{ envelopes: EnvelopeView[]; pending: { stage: CutStage; revealAt: string }[] }> {
    const rows = (await muatHasil(db, kandidatId)).filter(
        // A Tahan is never locked in; if one ever is, it has no envelope to show.
        (r) => r.locked && r.revealAt && CUT.includes(r.stage) && r.proposal !== "tahan",
    );
    const envelopes: EnvelopeView[] = [];
    const pending: { stage: CutStage; revealAt: string }[] = [];
    for (const r of rows) {
        const stage = r.stage as CutStage;
        if (!envelopeVisible(r, now)) {
            pending.push({ stage, revealAt: r.revealAt!.toISOString() });
            continue;
        }
        const buka = !!r.openedAt;
        envelopes.push({
            stage,
            opened: buka,
            // A sealed envelope carries nothing about the result.
            result: buka && r.proposal !== "tahan" ? r.proposal : null,
            revealAt: r.revealAt!.toISOString(),
            openedAt: r.openedAt?.toISOString() ?? null,
            through: STAGES.slice(0, STAGES.indexOf(stage)),
        });
    }
    return { envelopes: envelopes.sort(urutTahap), pending: pending.sort(urutTahap) };
}

/** When the candidate's latest opened Gagal was revealed, for the thank-you line (7 days from it). */
export async function muatWaktuGagal(db: Db, kandidatId: number, now: Date): Promise<Date | null> {
    const [r] = await db
        .select({ at: sql<Date | null>`max(${recStageResult.revealAt})` })
        .from(recStageResult)
        .where(
            and(
                eq(recStageResult.candidateId, kandidatId),
                eq(recStageResult.locked, true),
                eq(recStageResult.proposal, "gagal"),
                isNotNull(recStageResult.openedAt),
                sql`${recStageResult.revealAt} <= ${now.toISOString()}`,
            ),
        );
    return r?.at ? new Date(r.at) : null;
}

/**
 * The events a candidate sits in (their slots), and the Susulan of a stage they
 * were offered and did not decline: the calendar shows these to them (audience
 * own, offered). Only up to the stage they know they reached (`lihat`, a `seen`
 * standing): a seat in the next one would tell what the closed envelope holds.
 */
export async function muatEventSendiri(db: Db, kandidatId: number, lihat: Standing): Promise<number[]> {
    const rows = await db
        .select({ eventId: recSlot.eventId, stage: recSlot.stage })
        .from(recSlotAssignment)
        .innerJoin(recSlot, eq(recSlot.id, recSlotAssignment.slotId))
        .where(eq(recSlotAssignment.candidateId, kandidatId));
    const ids = rows
        .filter((r) => reached(lihat, r.stage))
        .map((r) => r.eventId)
        .filter((v): v is number => v !== null);
    const tawaran = await db
        .select({ id: recEvent.id, stage: recEvent.stage })
        .from(recMakeup)
        .innerJoin(recCandidate, eq(recCandidate.id, recMakeup.candidateId))
        .innerJoin(
            recEvent,
            and(
                eq(recEvent.editionId, recCandidate.editionId),
                eq(recEvent.stage, recMakeup.stage),
                eq(recEvent.kind, "makeup"),
            ),
        )
        .where(and(eq(recMakeup.candidateId, kandidatId), inArray(recMakeup.status, ["tawar", "ya"])));
    return [...new Set([...ids, ...tawaran.filter((r) => r.stage && reached(lihat, r.stage)).map((r) => r.id)])];
}

/**
 * What a new file does to the candidate's status. A changed file needs a fresh
 * look from Admin, so it goes back to `applied`; a revision only once every
 * file marked for a fix was replaced and no required one is missing (a file never
 * sent has no row to mark), since the upload is open to them just for as long as
 * the revision is.
 */
export async function setelahBerkas(
    db: Db,
    k: Pick<RecCandidateRow, "id" | "status">,
    /** What Atur Berkas asks for now (aturanDokumen) */
    { semua, required: wajib }: { semua: readonly string[]; required: readonly string[] },
): Promise<CandidateStatus> {
    if (k.status !== "revision" && k.status !== "approved") return k.status;
    if (k.status === "approved" && (await berkasDikunci(db, k.id))) return k.status;
    if (k.status === "revision") {
        const [sisa] = await db
            .select({ id: recDocument.id })
            .from(recDocument)
            .where(
                and(
                    eq(recDocument.candidateId, k.id),
                    eq(recDocument.verdict, "fix"),
                    // A mark on a document no longer asked for cannot be answered.
                    inArray(recDocument.kind, [...semua] as never),
                ),
            )
            .limit(1);
        if (sisa) return k.status;
        if (((await hitungDokumen(db, [k.id], wajib)).get(k.id) ?? 0) < wajib.length) return k.status;
    }
    await db.update(recCandidate).set({ status: "applied" }).where(eq(recCandidate.id, k.id));
    return "applied";
}

/** The Cutting of Berkas holds this CaAs's result: from then on a file decides nothing about them. */
export async function berkasDikunci(db: Db, kandidatId: number): Promise<boolean> {
    const [r] = await db
        .select({ id: recStageResult.id })
        .from(recStageResult)
        .where(
            and(
                eq(recStageResult.candidateId, kandidatId),
                eq(recStageResult.stage, "berkas"),
                eq(recStageResult.locked, true),
            ),
        )
        .limit(1);
    return !!r;
}

/** Step 2 of an upload: the ticket is this person's and the PDF is in storage. Null when refused, with the answer sent. */
export async function berkasTiba(
    res: ApiResponse,
    dari: { tiket?: unknown; kind?: unknown },
    milik: { nim: string; ed: number },
    extra: Record<string, unknown> = {},
): Promise<TiketRek | null> {
    const t = await bacaTiketRek(dari.tiket, getSessionSecret());
    if (!t || t.nim !== milik.nim || t.ed !== milik.ed || t.kind !== dari.kind) {
        tolak(res, "tiket_salah", 400, extra);
        return null;
    }
    const hasil = await periksaBerkas(t).catch((e: unknown) => {
        if (e instanceof SimpanGalat) return "mati" as const;
        throw e;
    });
    if (hasil === "ok") return t;
    if (hasil === "mati") tolak(res, "penyimpanan_mati", 503);
    else tolak(res, hasil === "bukan_pdf" ? "bukan_pdf" : "berkas_kurang", 422, extra);
    return null;
}

/**
 * An uploaded PDF becomes the candidate's document of that kind, unchecked. The file it
 * replaces stays reachable for Admin as V1; the same bytes sent again are no new version.
 */
export async function simpanDokumen(db: Db, kandidatId: number, t: TiketRek) {
    const [lama] = await db
        .select()
        .from(recDocument)
        .where(and(eq(recDocument.candidateId, kandidatId), eq(recDocument.kind, t.kind)))
        .limit(1);
    const nilai = { r2Key: t.k, size: t.n, sha256: t.s, uploadedAt: new Date(), verdict: null };
    const gantian =
        lama && lama.sha256 !== t.s
            ? {
                  prevR2Key: lama.r2Key,
                  prevSize: lama.size,
                  prevSha256: lama.sha256,
                  prevUploadedAt: lama.uploadedAt,
              }
            : {};
    const [d] = await db
        .insert(recDocument)
        .values({ candidateId: kandidatId, kind: t.kind, ...nilai })
        .onConflictDoUpdate({
            target: [recDocument.candidateId, recDocument.kind],
            set: { ...nilai, ...gantian },
        })
        .returning();
    return d;
}

/** The files as Admin checks them: with the verdict and whether a re-upload replaced an earlier one. */
export async function muatBerkas(db: Db, kandidatId: number): Promise<BerkasFile[]> {
    const rows = await db
        .select({
            id: recDocument.id,
            kind: recDocument.kind,
            size: recDocument.size,
            uploadedAt: recDocument.uploadedAt,
            note: recDocument.note,
            verdict: recDocument.verdict,
            prevR2Key: recDocument.prevR2Key,
            prevUploadedAt: recDocument.prevUploadedAt,
        })
        .from(recDocument)
        .where(eq(recDocument.candidateId, kandidatId))
        .orderBy(asc(recDocument.kind));
    return rows.map((d) => ({
        id: d.id,
        kind: d.kind,
        size: d.size,
        uploadedAt: d.uploadedAt.toISOString(),
        note: d.note,
        verdict: d.verdict,
        hasPrev: !!d.prevR2Key,
        prevUploadedAt: d.prevUploadedAt ? d.prevUploadedAt.toISOString() : null,
    }));
}

/** Counts of the required documents per candidate. */
export async function hitungDokumen(db: Db, ids: number[], jenis: readonly string[]): Promise<Map<number, number>> {
    if (!ids.length) return new Map();
    const rows = await db
        .select({ id: recDocument.candidateId, n: sql<number>`count(*)::int` })
        .from(recDocument)
        .where(
            and(
                inArray(recDocument.candidateId, ids),
                inArray(recDocument.kind, jenis as (typeof recDocument.kind.enumValues)[number][]),
            ),
        )
        .groupBy(recDocument.candidateId);
    return new Map(rows.map((r) => [r.id, r.n]));
}
