/**
 * Cutting: a stage's candidates with their scores and attendance. The result of a candidate is private to them and to the
 * Panitia with the cuttingPropose right.
 *
 * GET  results  the stage's table
 */
// ===== Imports =====

import { and, eq, inArray, ne, sql } from "drizzle-orm";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { revealAtFor, tally } from "../../../src/lib/recruitment/admission/cutting.js";
import { cuttingPool, standing } from "../../../src/lib/recruitment/admission/standing.js";
import { isIvStage } from "../../../src/lib/recruitment/interview/interview.js";
import { cuttingFor } from "../../../src/lib/recruitment/settings.js";
import {
    CUT_STAGES,
    type CutRowView,
    type CutStage,
    type Proposal,
    type RecEvent,
} from "../../../src/lib/recruitment/types.js";
import {
    asisten,
    praktikan,
    recAccount,
    recAttendance,
    recCandidate,
    recDocument,
    recStageResult,
} from "../../../src/lib/schema.js";
import { tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { namaKandidat } from "./accounts.js";
import { muatEvents, muatHasilBanyak, wajibEdisi } from "./data.js";
import { tahapTerkirim } from "./interview-common.js";
import { muatNilaiCut } from "./interview-scores.js";
import { muatPelaku, wajibHak } from "./rights.js";
import { bacaConfig } from "./room-common.js";
import { muatNilaiCutting } from "./score-data.js";
import { aturanDokumen, bacaSetting } from "./settings.js";
import { muatNilaiTubes } from "./tubes-scores.js";
import { muatKonteks, muatTubesCutting } from "./tubes.js";

// ===== Types =====

interface PoolRow {
    id: number;
    nim: string;
    kode: string | null;
    nama: string;
    kelas: string | null;
    status: string;
    score: number | null;
    docs: number;
    result: {
        proposal: Proposal | null;
        proposedBy: string | null;
        note: string | null;
        locked: boolean;
        lockedBy: string | null;
        lockedAt: Date | null;
        revealAt: Date | null;
        openedAt: Date | null;
    } | null;
    fm: boolean;
    tt: boolean;
    ipk: number | null;
    potensiCut: boolean;
    revisions: number;
    panitiaNote: string | null;
}

// ===== Helpers =====

/** What the deck aims for at each Cutting: the editors' numbers (Atur Titik Awal), else PRD 3, Targets. */
async function targetDari(db: Db, stage: CutStage): Promise<{ min: number; max: number } | null> {
    const c = cuttingFor(await bacaSetting(db, "cutting"), stage);
    return c ? { min: c.targetMin, max: c.targetMax } : null;
}

export function tahapDari(v: unknown): CutStage | null {
    return typeof v === "string" && (CUT_STAGES as readonly string[]).includes(v) ? (v as CutStage) : null;
}

/** The kode (3 letters) of each Asisten NIM, for "proposed by". */
export async function kodePerNim(db: Db, nims: string[]): Promise<Map<string, string>> {
    const unik = [...new Set(nims.filter(Boolean))];
    if (!unik.length) return new Map();
    const rows = await db
        .select({ nim: asisten.nim, kode: asisten.kode })
        .from(asisten)
        .where(inArray(asisten.nim, unik));
    return new Map(rows.map((r) => [r.nim, r.kode]));
}

/** Events whose attendance counts toward a stage's board: First Meet, and the Tes Tulis evenings. */
export const hadirFm = (e: RecEvent) => e.stage === "first_meet";

export const hadirTt = (e: RecEvent) => e.stage === "tes_tulis" && (e.kind === "test" || e.kind === "makeup");

/** Everyone on a stage's board, with their result row if any. */
export async function muatPool(
    db: Db,
    edisiId: number,
    stage: CutStage,
    events: RecEvent[],
    now: Date,
): Promise<PoolRow[]> {
    const kand = await db
        .select({
            id: recCandidate.id,
            nim: recCandidate.nim,
            kode: recCandidate.kode,
            nama: namaKandidat,
            biodata: recCandidate.biodata,
            status: recCandidate.status,
            stage: recCandidate.currentStage,
            score: recCandidate.berkasScore,
            ipkX100: recCandidate.ipkX100,
            potensiCut: recCandidate.potensiCut,
            revisions: recCandidate.revisionRound,
            panitiaNote: recCandidate.panitiaNote,
        })
        .from(recCandidate)
        .leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))
        .leftJoin(praktikan, eq(praktikan.nim, recCandidate.nim))
        .where(eq(recCandidate.editionId, edisiId));
    const ids = kand.map((k) => k.id);
    const hasil = await muatHasilBanyak(db, ids);
    const barisHasil = ids.length
        ? await db
              .select()
              .from(recStageResult)
              .where(and(inArray(recStageResult.candidateId, ids), eq(recStageResult.stage, stage)))
        : [];
    const peta = new Map(barisHasil.map((r) => [r.candidateId, r]));
    const jenisDokumen = ids.length
        ? await db
              .select({ id: recDocument.candidateId, n: sql<number>`count(*)::int` })
              .from(recDocument)
              .where(
                  and(
                      inArray(recDocument.candidateId, ids),
                      inArray(recDocument.kind, (await aturanDokumen(db)).required as never),
                  ),
              )
              .groupBy(recDocument.candidateId)
        : [];
    const jumlah = new Map(jenisDokumen.map((r) => [r.id, r.n]));
    const eventFm = events.filter(hadirFm).map((e) => e.id);
    const eventTt = events.filter(hadirTt).map((e) => e.id);
    const semuaEvent = [...eventFm, ...eventTt];
    const hadir = semuaEvent.length
        ? await db
              .select({ c: recAttendance.candidateId, e: recAttendance.eventId })
              .from(recAttendance)
              // A test scan (via "uji", from the QR wall's test mode) is never real attendance
              .where(and(inArray(recAttendance.eventId, semuaEvent), ne(recAttendance.via, "uji")))
        : [];
    const fm = new Set(hadir.filter((h) => eventFm.includes(h.e)).map((h) => h.c));
    const tt = new Set(hadir.filter((h) => eventTt.includes(h.e)).map((h) => h.c));
    const out: PoolRow[] = [];
    for (const k of kand) {
        const st = standing({ status: k.status, currentStage: k.stage }, hasil.get(k.id) ?? [], events, now);
        const r = peta.get(k.id) ?? null;
        if (!cuttingPool(st, stage, !!r)) continue;
        out.push({
            id: k.id,
            nim: k.nim,
            kode: k.kode,
            nama: k.nama ?? "",
            kelas: k.biodata?.kelas ?? null,
            status: k.status,
            score: k.score,
            docs: jumlah.get(k.id) ?? 0,
            result: r
                ? {
                      proposal: r.proposal,
                      proposedBy: r.proposedBy,
                      note: r.note,
                      locked: r.locked,
                      lockedBy: r.lockedBy,
                      lockedAt: r.lockedAt,
                      revealAt: r.revealAt,
                      openedAt: r.openedAt,
                  }
                : null,
            fm: fm.has(k.id),
            tt: tt.has(k.id),
            ipk: k.ipkX100 === null ? null : k.ipkX100 / 100,
            potensiCut: k.potensiCut,
            revisions: k.revisions,
            panitiaNote: k.panitiaNote,
        });
    }
    return out.sort((a, b) => (a.nim < b.nim ? -1 : 1));
}

/** The stages whose scores reach the Cutting as one recap (`stage-send`). */
export const pakaiRekap = (stage: CutStage): stage is "tubes" | "mengajar" => stage === "tubes" || stage === "mengajar";

/** What each stage's score is out of. */
export const skalaDari = async (db: Db, edisiId: number, stage: CutStage): Promise<number> =>
    stage === "tes_tulis" ? (await bacaConfig(db, edisiId)).total : 100;

// ===== Handlers =====

/** GET results?stage=: the Panitia board. */
export async function handleHasil(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const stage = tahapDari(req.query.stage);
    if (!stage) return void tolak(res, "data_salah", 400, { field: "stage" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "cuttingPropose")) return;
    const now = new Date();
    const events = await muatEvents(db, edisi.id);
    const pool = await muatPool(db, edisi.id, stage, events, now);
    const kode = await kodePerNim(
        db,
        pool.flatMap((r) => [r.result?.proposedBy ?? ""]),
    );
    // Tes Tulis reads the exam's scores; a candidate with no seat has none.
    const nilai = stage === "tes_tulis" ? await muatNilaiCutting(db, edisi.id) : null;
    // Wawancara reads the sent sheets: the mean of the examiners, out of 100. Mengajar has a verdict and no score.
    const iv =
        isIvStage(stage) && stage !== "tubes"
            ? new Map((await muatNilaiCut(db, edisi.id, stage)).map((x) => [x.id, x]))
            : null;
    const belumDikirim = pakaiRekap(stage) && !(await tahapTerkirim(db, edisi.id, stage));
    const waw =
        stage === "mengajar"
            ? new Map((await muatNilaiCut(db, edisi.id, "wawancara")).map((x) => [x.id, x.mean]))
            : null;
    // Tubes also shows the team, topic, submission and whether they came; the total is each member's own.
    const kon = stage === "tubes" ? await muatKonteks(res) : null;
    const [tubes, nilaiTb] = kon ? await Promise.all([muatTubesCutting(kon), muatNilaiTubes(kon)]) : [null, null];
    const rows: CutRowView[] = pool.map((r) => ({
        id: r.id,
        nim: r.nim,
        kode: r.kode,
        nama: r.nama,
        kelas: r.kelas,
        fm: r.fm,
        // For an interview or teaching board "tt" reads "sat the session": in a slot and not put off by a case.
        tt: nilaiTb ? nilaiTb.get(r.id)?.hadir === "hadir" : iv ? iv.has(r.id) && !iv.get(r.id)?.case?.status : r.tt,
        iv: iv?.has(r.id)
            ? {
                  mean: iv.get(r.id)!.mean,
                  spread: iv.get(r.id)!.spread,
                  wide: iv.get(r.id)!.wide,
                  flag: iv.get(r.id)!.flag,
                  label: iv.get(r.id)!.label,
                  red: iv.get(r.id)!.red,
                  plus: iv.get(r.id)!.plus,
                  verdict: iv.get(r.id)!.verdict,
                  suggested: iv.get(r.id)!.suggested,
                  sheets: iv.get(r.id)!.sheets.length,
                  expected: iv.get(r.id)!.expected,
                  case: iv.get(r.id)!.case,
                  ...(waw && { waw: waw.get(r.id) ?? null }),
              }
            : null,
        ...(stage === "tubes"
            ? {
                  tubes: {
                      ...(tubes?.get(r.id) ?? { team: null, topic: null, submission: null }),
                      hadir: nilaiTb?.get(r.id)?.hadir ?? null,
                  },
              }
            : {}),
        // Logika, FITB, Debugging, Live Coding and the total, from the exam engine.
        parts: nilai?.byCandidate.get(r.id)?.parts ?? [null, null, null, null],
        total: iv
            ? iv.get(r.id)?.mean != null
                ? Math.round(iv.get(r.id)!.mean!)
                : null
            : (nilaiTb?.get(r.id)?.total ?? nilai?.byCandidate.get(r.id)?.total ?? null),
        berkas: stage === "berkas" ? { status: r.status as never, score: r.score, docs: r.docs } : null,
        ipk: r.ipk,
        potensiCut: r.potensiCut,
        revisions: r.revisions,
        // The Catatan Panitia, cut short: enough for a row; the drawer loads the whole text.
        panitiaNote: r.panitiaNote ? r.panitiaNote.slice(0, 140) : null,
        hasPanitiaNote: !!r.panitiaNote,
        proposal: r.result?.proposal ?? null,
        proposedBy: r.result?.proposedBy ? (kode.get(r.result.proposedBy) ?? null) : null,
        note: r.result?.note ?? null,
        locked: !!r.result?.locked,
        opened: r.result?.locked && r.result.revealAt && r.result.revealAt <= now ? !!r.result.openedAt : null,
    }));
    const terkunci = pool.find((r) => r.result?.locked)?.result ?? null;
    const sisa = terkunci ? pool.filter((r) => !r.result?.locked).length : 0;
    const kodeKunci = terkunci?.lockedBy
        ? ((await kodePerNim(db, [terkunci.lockedBy])).get(terkunci.lockedBy) ?? null)
        : null;
    const default_ = revealAtFor(events, stage);
    res.status(200).json({
        ok: true,
        stage,
        rows,
        tally: tally(rows),
        lock: {
            locked: !!terkunci && sisa === 0,
            sisa,
            lockedBy: kodeKunci,
            lockedAt: terkunci?.lockedAt?.toISOString() ?? null,
            revealAt: terkunci?.revealAt?.toISOString() ?? null,
            defaultRevealAt: default_ ? default_.toISOString() : null,
            revealed: !!terkunci?.revealAt && terkunci.revealAt <= now,
            opened: pool.filter((r) => r.result?.locked && r.result.openedAt).length,
        },
        target: await targetDari(db, stage),
        skala: await skalaDari(db, edisi.id, stage),
        scoreFinal: nilai ? nilai.final : null,
        ...(pakaiRekap(stage) && { belumDikirim }),
        ...(stage === "mengajar" && {
            hasil: (await bacaSetting(db, stage)).ajar!.hasil,
        }),
        now: now.toISOString(),
    });
}
