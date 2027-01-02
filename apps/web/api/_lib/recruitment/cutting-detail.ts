/**
 * GET cutting-detail: one candidate's record in every stage so far.
 */
// ===== Imports =====

import { and, desc, eq, inArray, lte, ne } from "drizzle-orm";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { tanggalWib } from "../../../src/lib/recruitment/gates.js";
import {
    checkCatatan,
    formOf,
    isIvStage,
    labelOf,
    NOTE_ROLES,
} from "../../../src/lib/recruitment/interview/interview.js";
import { ringkasAjar } from "../../../src/lib/recruitment/interview/teaching.js";
import {
    CUT_STAGES,
    type CandidateDetailResponse,
    type CutDetailResponse,
    type RecEvent,
} from "../../../src/lib/recruitment/types.js";
import {
    praktikan,
    recAccount,
    recAttendance,
    recCandidate,
    recSheetShared,
    recStageProposalLog,
    recStageResult,
} from "../../../src/lib/schema.js";
import { tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { namaKandidat } from "./accounts.js";
import { hadirFm, hadirTt, kodePerNim, skalaDari, tahapDari } from "./cutting.js";
import { muatBerkas, muatEvents, wajibEdisi } from "./data.js";
import { muatNilaiCut } from "./interview-scores.js";
import { muatPelaku, wajibHak } from "./rights.js";
import { muatNilaiCutting, muatRinciTes } from "./score-data.js";
import { aturanDokumen, bacaSetting } from "./settings.js";
import { muatNilaiTubes } from "./tubes-scores.js";
import { muatKonteks } from "./tubes.js";

// ===== Helpers =====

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

// ===== Handlers =====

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
