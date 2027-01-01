/**
 * Cutting and the envelopes (S2). The Panitia propose Lolos or Gagal per
 * candidate, the Ketua locks a stage with the reveal time copied from its
 * Pengumuman, and a candidate's envelope exists only once the stage is locked
 * and now is past that time (src/lib/recruitment/cutting.ts). A sealed
 * envelope carries no result; the result comes back from envelope-open.
 *
 * The result of a candidate is private to them and to the Panitia with the
 * cuttingPropose right: `results` is a Panitia route and never answers a
 * Praktikan session.
 */
import { aturanDokumen, bacaSetting } from "./recruitment-settings.js";
import { and, desc, eq, inArray, lte, ne, sql } from "drizzle-orm";
import type { ApiRequest, ApiResponse } from "./http.js";
import { jsonBody, tolak } from "./http.js";
import { writeAudit, type SessionPayload } from "../../src/lib/auth.js";
import { getDb } from "../../src/lib/db.js";
import {
    asisten,
    praktikan,
    recAccount,
    recAttendance,
    recCandidate,
    recDocument,
    recSheetShared,
    recStageProposalLog,
    recStageResult,
} from "../../src/lib/schema.js";
import { canLock, canUnlock, envelopeVisible, revealAtFor, tally } from "../../src/lib/recruitment/cutting.js";
import { bebas } from "../../src/lib/recruitment/bebas.js";
import { nextPublicEvent, tanggalWib } from "../../src/lib/recruitment/gates.js";
import { cuttingPool, standing } from "../../src/lib/recruitment/standing.js";
import { lengkapiUsulan, pastikanHasil } from "./recruitment-latihan-contoh.js";
import {
    type CandidateDetailResponse,
    CUT_STAGES,
    PROPOSALS,
    type CutDetailResponse,
    type CutRowView,
    type CutStage,
    type EventLite,
    type Proposal,
    type ProposeRequest,
    type RecEvent,
} from "../../src/lib/recruitment/types.js";
import { lite } from "../../src/lib/recruitment/banner.js";
import {
    muatAmplop,
    muatEventSendiri,
    muatEvents,
    muatHasilBanyak,
    muatBerkas,
    muatKandidat,
    muatStanding,
    wajibEdisi,
    type Db,
} from "./recruitment-data.js";
import { muatPelaku, wajibHak } from "./recruitment-rights.js";
import { antre, namaKandidat } from "./recruitment-akun.js";
import { muatNilaiCutting, muatRinciTes } from "./recruitment-score.js";
import { bacaConfig } from "./recruitment-room.js";
import { ringkasAjar } from "../../src/lib/recruitment/mengajar.js";
import { antreTahap, muatNilaiCut, tahapTerkirim } from "./recruitment-s4.js";
import { NOTE_ROLES, checkCatatan, formOf, isIvStage, labelOf } from "../../src/lib/recruitment/interview.js";
import { muatKonteks, muatTubesCutting } from "./recruitment-s7.js";
import { muatNilaiTubes } from "./recruitment-tubes-nilai.js";
import { cuttingFor } from "../../src/lib/recruitment/settings.js";

/** What the deck aims for at each Cutting: the editors' numbers (Atur Titik Awal), else PRD 3, Targets. */
async function targetDari(db: Db, stage: CutStage): Promise<{ min: number; max: number } | null> {
    const c = cuttingFor(await bacaSetting(db, "cutting"), stage);
    return c ? { min: c.targetMin, max: c.targetMax } : null;
}

function tahapDari(v: unknown): CutStage | null {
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
const hadirFm = (e: RecEvent) => e.stage === "first_meet";
const hadirTt = (e: RecEvent) => e.stage === "tes_tulis" && (e.kind === "test" || e.kind === "makeup");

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

/** Everyone on a stage's board, with their result row if any. */
async function muatPool(db: Db, edisiId: number, stage: CutStage, events: RecEvent[], now: Date): Promise<PoolRow[]> {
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
const pakaiRekap = (stage: CutStage): stage is "tubes" | "mengajar" => stage === "tubes" || stage === "mengajar";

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
    // Tes Tulis reads the exam's scores (prompt 13); a candidate with no seat has none.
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

/** What each stage's score is out of. */
const skalaDari = async (db: Db, edisiId: number, stage: CutStage): Promise<number> =>
    stage === "tes_tulis" ? (await bacaConfig(db, edisiId)).total : 100;

/** First Meet and the test evenings so far: when and how they checked in; an evening already over with no row is a miss. */
async function muatKehadiran(db: Db, kandidatId: number, events: RecEvent[]): Promise<CutDetailResponse["attendance"]> {
    const hariIni = tanggalWib(new Date()).tanggal;
    const relevan = events.filter((e) => hadirFm(e) || hadirTt(e));
    const hadirRows = relevan.length
        ? await db
              .select()
              .from(recAttendance)
              .where(
                  and(
                      eq(recAttendance.candidateId, kandidatId),
                      inArray(
                          recAttendance.eventId,
                          relevan.map((e) => e.id),
                      ),
                      ne(recAttendance.via, "uji"),
                  ),
              )
        : [];
    const hadirPer = new Map(hadirRows.map((h) => [h.eventId, h]));
    const kodeNim = await kodePerNim(
        db,
        hadirRows.map((h) => h.by ?? ""),
    );
    return relevan
        .filter((e) => hadirPer.has(e.id) || e.startsOn < hariIni)
        .sort((a, b) => (a.startsOn < b.startsOn ? -1 : a.startsOn > b.startsOn ? 1 : 0))
        .map((e) => {
            const h = hadirPer.get(e.id);
            return {
                title: e.title,
                stage: e.stage,
                kind: e.kind,
                on: e.startsOn,
                at: h ? h.at.toISOString() : null,
                via: h ? h.via : null,
                by: h?.by ? (kodeNim.get(h.by) ?? null) : null,
                reason: h?.reason ?? null,
            };
        });
}

/** What happened to one CaAs so far, oldest first. A result counts from its announcement, never before. */
export async function muatRiwayat(
    db: Db,
    k: Pick<typeof recCandidate.$inferSelect, "id" | "appliedAt" | "status" | "reviewedBy" | "reviewedAt">,
    events: RecEvent[],
): Promise<CandidateDetailResponse["riwayat"]> {
    const hasil = await db
        .select()
        .from(recStageResult)
        .where(
            and(
                eq(recStageResult.candidateId, k.id),
                eq(recStageResult.locked, true),
                lte(recStageResult.revealAt, new Date()),
            ),
        );
    const oleh = await kodePerNim(db, [k.reviewedBy ?? ""]);
    const gagal = hasil.find((h) => h.proposal === "gagal")?.revealAt?.toISOString();
    const daftar = tanggalWib(k.appliedAt).tanggal;
    const baris: CandidateDetailResponse["riwayat"] = [
        { apa: "daftar", stage: null, judul: null, at: k.appliedAt.toISOString(), by: null },
        ...(k.reviewedAt && k.status === "approved"
            ? [
                  {
                      apa: "berkas" as const,
                      stage: "berkas" as const,
                      judul: null,
                      at: k.reviewedAt.toISOString(),
                      by: oleh.get(k.reviewedBy ?? "") ?? null,
                  },
              ]
            : []),
        // Nobody is absent from a Susulan (few are called to it), nor before they applied, nor after they stopped. When somebody
        // withdrew is not known, so for them no absence is told at all.
        ...(await muatKehadiran(db, k.id, events))
            .filter(
                (h) =>
                    h.at ||
                    (h.kind !== "makeup" && k.status !== "withdrawn" && h.on >= daftar && !(gagal && h.on > gagal)),
            )
            .map((h) => ({
                apa: h.at ? ("hadir" as const) : ("alpa" as const),
                stage: h.stage,
                judul: h.title,
                at: h.at ?? h.on,
                by: h.by,
            })),
        ...hasil.flatMap((h) =>
            h.proposal === "lolos" || h.proposal === "gagal"
                ? [
                      {
                          apa: h.proposal,
                          stage: h.stage,
                          judul: null,
                          at: h.revealAt!.toISOString(),
                          by: null,
                      },
                  ]
                : [],
        ),
    ];
    return baris.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/**
 * GET cutting-detail?id=&stage=: the whole picture of one candidate for the Cutting drawer. Read only. The
 * Berkas files need the documents right; everything else needs only cuttingPropose, which every seat that
 * proposes also holds together with the candidates right.
 */
export async function handleCuttingRinci(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const stage = tahapDari(req.query.stage);
    if (!stage) return void tolak(res, "data_salah", 400, { field: "stage" });
    const id = Number(req.query.id);
    if (!Number.isInteger(id) || id <= 0) return void tolak(res, "data_salah", 400, { field: "id" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "cuttingPropose")) return;
    const [r] = await db
        .select({ k: recCandidate, nama: namaKandidat })
        .from(recCandidate)
        .leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))
        .leftJoin(praktikan, eq(praktikan.nim, recCandidate.nim))
        .where(and(eq(recCandidate.id, id), eq(recCandidate.editionId, edisi.id)))
        .limit(1);
    if (!r) return void tolak(res, "tidak_ditemukan", 404);
    const k = r.k;
    const events = await muatEvents(db, edisi.id);

    // Berkas files, with the verdicts Admin gave (only for those who may open documents).
    const aturan = await aturanDokumen(db);
    const berkas = p?.hak.documents ? await muatBerkas(db, k.id) : null;
    const files = berkas
        ? berkas
              .filter((d) => aturan.required.includes(d.kind))
              .map((d) => ({ kind: d.kind, verdict: d.verdict, note: d.note, replaced: d.hasPrev }))
        : null;

    const attendance = await muatKehadiran(db, k.id, events);

    // The trail: each earlier stage's score and result.
    const awal = CUT_STAGES.slice(0, CUT_STAGES.indexOf(stage));
    const hasilTahap = await db.select().from(recStageResult).where(eq(recStageResult.candidateId, k.id));
    const hasilPer = new Map(hasilTahap.map((h) => [h.stage as string, h]));
    const nilaiTes = awal.includes("tes_tulis") ? await muatNilaiCutting(db, edisi.id) : null;
    const kon = stage === "tubes" || awal.includes("tubes") ? await muatKonteks(res) : null;
    const nilaiTb = kon && (await muatNilaiTubes(kon)).get(k.id);
    const trail: CutDetailResponse["trail"] = [];
    for (const t of awal) {
        const h = hasilPer.get(t);
        let score: number | null = null;
        let verdict: "lolos" | "ragu" | "cut" | null = null;
        if (t === "berkas") score = p?.hak.documents ? k.berkasScore : null;
        else if (t === "tes_tulis") score = nilaiTes?.byCandidate.get(k.id)?.total ?? null;
        else if (t === "tubes") score = nilaiTb?.total ?? null;
        else if (isIvStage(t)) {
            const rows = await muatNilaiCut(db, edisi.id, t);
            const x = rows.find((y) => y.id === k.id);
            score = x?.mean != null ? Math.round(x.mean) : null;
            verdict = x?.verdict ?? null;
        }
        trail.push({
            stage: t,
            score,
            max: await skalaDari(db, edisi.id, t),
            verdict,
            proposal: h?.proposal ?? null,
            locked: !!h?.locked,
        });
    }

    // Interview and teaching: this stage's sheets and the examiners' shared conclusions.
    let iv: CutDetailResponse["iv"] = null;
    if (stage === "tubes") {
        if (nilaiTb && nilaiTb.total !== null) {
            const { total, sheets, expected, hadir, p: pemahaman, k: pengerjaan, sistem, bonus } = nilaiTb;
            iv = {
                ...{ mean: total, spread: null, wide: false, flag: false, verdict: null, suggested: null },
                ...{ sheets, expected, case: null, conclusions: [], catatan: null },
                tubes: { hadir, p: pemahaman, k: pengerjaan, sistem, bonus },
            };
        }
    } else if (isIvStage(stage)) {
        const rows = await muatNilaiCut(db, edisi.id, stage);
        const x = rows.find((y) => y.id === k.id);
        if (x) {
            const t = await bacaSetting(db, stage);
            const [bersama] = await db
                .select({
                    concl: recSheetShared.concl,
                    catatan: recSheetShared.catatan,
                    form: recSheetShared.form,
                    answers: recSheetShared.answers,
                    other: recSheetShared.other,
                    ba: recSheetShared.ba,
                    sentAt: recSheetShared.sentAt,
                })
                .from(recSheetShared)
                .where(and(eq(recSheetShared.candidateId, k.id), eq(recSheetShared.stage, stage)))
                .limit(1);
            // Catatan Khusus, written out for the drawer: the ticked notes by name, who wrote what, the conclusion.
            const ct = t.tags ? checkCatatan(bersama?.catatan, t.tags) : null;
            const penulis = ct ? await kodePerNim(db, Object.keys(ct.notes)) : new Map<string, string>();
            iv = {
                mean: x.mean,
                spread: x.spread,
                wide: x.wide,
                flag: x.flag,
                verdict: x.verdict,
                suggested: x.suggested,
                sheets: x.sheets,
                expected: x.expected,
                case: x.case,
                ajar:
                    stage === "mengajar" && bersama?.sentAt
                        ? ringkasAjar(formOf(t, bersama.form).params, bersama)
                        : undefined,
                conclusions: formOf(t, bersama?.form).params.map((q) => ({
                    label: { id: q.label.id, en: q.label.en },
                    text: bersama?.concl?.[q.key]?.trim() ?? "",
                })),
                catatan:
                    ct && t.tags
                        ? {
                              label: labelOf(ct, t.tags),
                              manual: ct.label !== null,
                              red: t.tags.red.filter((g) => ct.red.includes(g.key)).map((g) => g.label),
                              plus: t.tags.plus.filter((g) => ct.plus.includes(g.key)).map((g) => g.label),
                              notes: Object.entries(ct.notes).map(([key, text]) => ({
                                  who: NOTE_ROLES.some((n) => n === key) ? key : (penulis.get(key) ?? key),
                                  text,
                              })),
                              final: ct.final,
                          }
                        : null,
            };
        }
    }

    // History of this stage, newest first.
    const log = await db
        .select()
        .from(recStageProposalLog)
        .where(and(eq(recStageProposalLog.candidateId, k.id), eq(recStageProposalLog.stage, stage)))
        .orderBy(desc(recStageProposalLog.at), desc(recStageProposalLog.id))
        .limit(30);
    const kodeLog = await kodePerNim(
        db,
        log.map((l) => l.byNim),
    );

    const body: CutDetailResponse = {
        ok: true,
        stage,
        candidate: {
            id: k.id,
            nim: k.nim,
            nama: r.nama ?? "",
            kelas: k.biodata?.kelas ?? null,
            angkatan: k.biodata?.angkatan ?? null,
            prodi: k.biodata?.prodi ?? null,
            status: k.status,
            ipk: k.ipkX100 === null ? null : k.ipkX100 / 100,
            potensiCut: k.potensiCut,
            revisions: k.revisionRound,
            reviewNote: k.reviewNote,
            reviewedBy: k.reviewedBy ? ((await kodePerNim(db, [k.reviewedBy])).get(k.reviewedBy) ?? null) : null,
            reviewedAt: k.reviewedAt ? k.reviewedAt.toISOString() : null,
            berkasScore: p?.hak.documents ? k.berkasScore : null,
            panitiaNote: k.panitiaNote,
            canEditNote: !!p?.hak.candidates,
        },
        files,
        attendance,
        trail,
        iv,
        history: log.map((l) => ({
            proposal: l.proposal,
            by: kodeLog.get(l.byNim) ?? l.byNim,
            at: l.at.toISOString(),
            note: l.note,
        })),
        // Tes Tulis: the whole result behind the score, part by part and question by question
        ...(stage === "tes_tulis" ? { tes: await muatRinciTes(db, edisi.id, k.id) } : {}),
    };
    res.status(200).json(body);
}

/** Somebody else changed a row between our read and our write. */
class Keduluan extends Error {}
/** Runs the writes in one transaction; false, with nothing written, when one threw `Keduluan`. */
const semuaAtauBatal = (db: Db, tulis: (tx: Parameters<Parameters<Db["transaction"]>[0]>[0]) => Promise<void>) =>
    db.transaction(tulis).then(
        () => true,
        (e) => {
            if (e instanceof Keduluan) return false;
            throw e;
        },
    );

/** What decides on one stage goes one at a time (proposing, locking, emptying), so each sees what the one before it did. */
export const antreCutting = (tx: Pick<Db, "execute">, edisiId: number, stage: CutStage) =>
    antre(tx, `rec-cutting|${edisiId}|${stage}`);

/** POST propose { stage, items: [{ id, proposal?, note? }] }: what is left out stays as it is. */
export async function handleUsul(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const stage = tahapDari(b.stage);
    if (!stage) return void tolak(res, "data_salah", 400, { field: "stage" });
    const items = Array.isArray(b.items) ? b.items : null;
    if (!items || !items.length || items.length > 300) return void tolak(res, "data_salah", 400, { field: "items" });
    const bersih: ProposeRequest["items"] = [];
    const dilihat = new Set<number>();
    for (const it of items as Record<string, unknown>[]) {
        const id = Number(it?.id);
        if (!Number.isInteger(id) || id <= 0 || dilihat.has(id))
            return void tolak(res, "data_salah", 400, { field: "items" });
        dilihat.add(id);
        if (it.proposal === undefined && it.note === undefined)
            return void tolak(res, "data_salah", 400, { field: "items" });
        if (it.proposal != null && !(PROPOSALS as readonly unknown[]).includes(it.proposal))
            return void tolak(res, "data_salah", 400, { field: "proposal" });
        let catatan = it.note as string | null | undefined;
        if (it.note !== undefined && it.note !== null) {
            if (typeof it.note !== "string" || it.note.trim().length > 200)
                return void tolak(res, "data_salah", 400, { field: "note" });
            catatan = it.note.trim() || null;
        }
        bersih.push({
            id,
            proposal: it.proposal as Proposal | null | undefined,
            note: catatan,
            dari: typeof it.dari === "string" ? it.dari.trim() : undefined,
        });
    }
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "cuttingPropose")) return;
    const now = new Date();
    const events = await muatEvents(db, edisi.id);
    const pool = await muatPool(db, edisi.id, stage, events, now);
    const ada = new Set(pool.map((r) => r.id));
    if (bersih.some((i) => !ada.has(i.id))) return void tolak(res, "tidak_ditemukan", 404);

    const ditimpa: { id: number; by: string }[] = [];
    let catatanBaru: string | null = null;
    const tertulis = await semuaAtauBatal(db, async (tx) => {
        await antreCutting(tx, edisi.id, stage);
        const kini = new Map(
            (
                await tx
                    .select()
                    .from(recStageResult)
                    .where(
                        and(
                            inArray(
                                recStageResult.candidateId,
                                bersih.map((i) => i.id),
                            ),
                            eq(recStageResult.stage, stage),
                        ),
                    )
            ).map((r) => [r.candidateId, r]),
        );
        for (const i of bersih) {
            const lama = kini.get(i.id);
            // Only the locked ones refuse: somebody added after the lock can still be decided. Free mode takes every one.
            if (lama?.locked && !bebas()) throw new Keduluan();
            // A note never goes over what a colleague wrote after this one was opened.
            const catatan = lama?.note ?? "";
            if (i.dari !== undefined && i.dari !== catatan && i.note !== (catatan || null)) {
                catatanBaru = catatan;
                throw new Keduluan();
            }
            if (
                i.proposal !== undefined &&
                lama?.proposal &&
                lama.proposedBy &&
                lama.proposedBy !== s.nim &&
                lama.proposal !== i.proposal
            )
                ditimpa.push({ id: i.id, by: lama.proposedBy });
            const nilai = {
                ...(i.proposal !== undefined && {
                    proposal: i.proposal,
                    proposedBy: i.proposal ? s.nim : null,
                }),
                ...(i.note !== undefined && { note: i.note }),
            };
            await tx
                .insert(recStageResult)
                .values({ candidateId: i.id, stage, ...nilai })
                .onConflictDoUpdate({
                    target: [recStageResult.candidateId, recStageResult.stage],
                    set: nilai,
                });
            // History: only a real change is written (the sheet's "Terapkan" resends untouched rows).
            const dulu = { proposal: lama?.proposal ?? null, note: lama?.note ?? null };
            const proposal = i.proposal === undefined ? dulu.proposal : i.proposal;
            const note = i.note === undefined ? dulu.note : i.note;
            if (proposal !== dulu.proposal || note !== dulu.note)
                await tx.insert(recStageProposalLog).values({ candidateId: i.id, stage, proposal, byNim: s.nim, note });
        }
    });
    if (!tertulis)
        return void (catatanBaru === null
            ? tolak(res, "terkunci", 409)
            : tolak(res, "berubah", 409, { note: catatanBaru }));
    const kode = await kodePerNim(
        db,
        ditimpa.map((d) => d.by),
    );
    await writeAudit(s.nim, "rec_usul", { stage, n: bersih.length, ditimpa: ditimpa.length });
    res.status(200).json({
        ok: true,
        changed: bersih.length,
        overwrote: ditimpa.map((d) => ({ id: d.id, by: kode.get(d.by) ?? "" })),
        now: new Date().toISOString(),
    });
}

/** POST lock { stage, revealAt? } (Ketua): everyone not locked yet; those added after a lock open with the others. */
export async function handleKunci(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const stage = tahapDari(b.stage);
    if (!stage) return void tolak(res, "data_salah", 400, { field: "stage" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "cuttingLock")) return;
    const now = new Date();
    const events = await muatEvents(db, edisi.id);
    const pool = await muatPool(db, edisi.id, stage, events, now);
    // Tubes and Mengajar are decided on their recap, and that must not be on its way back while the lock goes on.
    const perluRekap = pakaiRekap(stage) && !bebas();
    if (perluRekap && !(await tahapTerkirim(db, edisi.id, stage))) return void tolak(res, "rekap_belum", 409);
    // Free mode: locking a locked stage locks it again, and a lock with proposals missing fills them first.
    const dulu = bebas() ? null : (pool.find((r) => r.result?.locked)?.result ?? null);
    const sisa = dulu ? pool.filter((r) => !r.result?.locked) : pool;
    if (dulu && !sisa.length) return void tolak(res, "terkunci", 409);
    const cek = canLock(sisa.map((r) => ({ proposal: r.result?.proposal ?? null })));
    // Someone on Tahan has not been decided yet, so the stage cannot go to its announcement (in every mode).
    if (cek.tahan > 0) return void tolak(res, "ada_tahan", 409, { tahan: cek.tahan });
    if (!cek.ok) return void tolak(res, "belum_lengkap", 409, { missing: cek.missing });
    if (bebas())
        await lengkapiUsulan(
            db,
            stage,
            pool.map((r) => r.id),
            s.nim,
        );

    // Free mode: the envelopes open as it locks, not on the Pengumuman day.
    let buka = bebas() ? now : (dulu?.revealAt ?? revealAtFor(events, stage));
    if (!dulu && b.revealAt !== undefined) {
        // A rehearsal: the Ketua brings the reveal to a time of their choosing, never to the past.
        const t = typeof b.revealAt === "string" ? new Date(b.revealAt) : null;
        if (!t || Number.isNaN(t.getTime()) || t.getTime() < now.getTime() - 60_000)
            return void tolak(res, "data_salah", 400, { field: "revealAt" });
        buka = t;
    }
    if (!buka) return void tolak(res, "tanpa_pengumuman", 409);
    const nilai = { locked: true, lockedBy: s.nim, lockedAt: now, revealAt: buka };
    const milik = and(
        inArray(
            recStageResult.candidateId,
            sisa.map((r) => r.id),
        ),
        eq(recStageResult.stage, stage),
    );
    const terkunci = await semuaAtauBatal(db, async (tx) => {
        if (!sisa.length) return;
        if (perluRekap) {
            await antreTahap(tx, edisi.id, stage);
            if (!(await tahapTerkirim(tx, edisi.id, stage))) throw new Keduluan();
        }
        await antreCutting(tx, edisi.id, stage);
        // A proposal may have been taken back, or put on Tahan, since it was read above.
        const jadi = await tx
            .update(recStageResult)
            .set(nilai)
            .where(
                and(
                    milik,
                    inArray(recStageResult.proposal, ["lolos", "gagal"]),
                    bebas() ? undefined : eq(recStageResult.locked, false),
                ),
            )
            .returning({ id: recStageResult.id });
        if (jadi.length !== sisa.length) throw new Keduluan();
    });
    if (!terkunci) return void tolak(res, "belum_lengkap", 409);
    await writeAudit(s.nim, "rec_kunci", { stage, n: sisa.length, revealAt: buka.toISOString() });
    res.status(200).json({ ok: true, locked: true, revealAt: buka.toISOString() });
}

/** POST unlock { stage } (Ketua), only before the reveal time. */
export async function handleBukaKunci(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const stage = tahapDari(b.stage);
    if (!stage) return void tolak(res, "data_salah", 400, { field: "stage" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "cuttingLock")) return;
    const now = new Date();
    const events = await muatEvents(db, edisi.id);
    const pool = await muatPool(db, edisi.id, stage, events, now);
    const terkunci = pool.filter((r) => r.result?.locked);
    if (!terkunci.length) return void tolak(res, "belum_dikunci", 409);
    // One row past its time ends the chance for the whole stage: the envelopes may be out.
    if (terkunci.some((r) => !canUnlock({ locked: true, revealAt: r.result!.revealAt }, now)))
        return void tolak(res, "lewat_waktu", 409);
    // The final list hangs on it: that one is opened first (pn-undo).
    if (stage === "mengajar") {
        const [akhir] = await db
            .select({ id: recStageResult.id })
            .from(recStageResult)
            .innerJoin(recCandidate, eq(recCandidate.id, recStageResult.candidateId))
            .where(
                and(
                    eq(recCandidate.editionId, edisi.id),
                    eq(recStageResult.stage, "penerimaan"),
                    eq(recStageResult.locked, true),
                ),
            )
            .limit(1);
        if (akhir) return void tolak(res, "penerimaan_terkunci", 409);
    }
    await db
        .update(recStageResult)
        .set({
            locked: false,
            lockedBy: null,
            lockedAt: null,
            revealAt: null,
            // Free mode: an unlock after the reveal also seals the envelopes again.
            ...(bebas() ? { openedAt: null } : {}),
        })
        .where(
            and(
                inArray(
                    recStageResult.candidateId,
                    terkunci.map((r) => r.id),
                ),
                eq(recStageResult.stage, stage),
            ),
        );
    await writeAudit(s.nim, "rec_buka_kunci", { stage });
    res.status(200).json({ ok: true, locked: false, revealAt: null });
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
