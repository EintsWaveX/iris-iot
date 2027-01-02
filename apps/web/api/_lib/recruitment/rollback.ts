/**
 * Rollback for the Oprec panel, for testing and quick fixes of a slip. The Ketua, Akademik and Admin seats (and hakPenuh) hold
 * it: the cuttingLock right for Cutting and CaAs, the accept right for Penerimaan (rollback-acceptance.ts).
 *
 * POST cut-unlock-force    { stage, confirm, preview? }   unlock a stage, even after its reveal
 * POST cut-clear           { stage, confirm }             empty the proposals of an unlocked stage
 * POST envelope-reset      { stage, candidateId? }        seal an opened envelope again
 * POST candidate-reinstate { id }                         a withdrawn CaAs back in
 * POST candidate-reset     { id, toStage, confirm, preview? }  one CaAs back to a stage
 */
// ===== Imports =====

import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { konfirmasiCocok, tahapMulai, tahapSesudah } from "../../../src/lib/recruitment/rollback.js";
import { CUT_STAGES, type CutStage } from "../../../src/lib/recruitment/types.js";
import { recCandidate, recStageResult } from "../../../src/lib/schema.js";
import { tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { antreCutting } from "./cutting-decide.js";
import { handleBatalAsisten, handleBukaEdisi } from "./rollback-acceptance.js";
import { awal, hitung, idKandidat, N, rencanakan, ringkas, type Q } from "./rollback-plan.js";
import { tahap as stageOf } from "./slots.js";

// ===== Constants =====

export const ROLLBACK_POST: Record<string, (req: ApiRequest, res: ApiResponse, s: SessionPayload) => Promise<void>> = {
    "cut-unlock-force": handleBukaPaksa,
    "cut-clear": handleKosongkan,
    "envelope-reset": handleResetAmplop,
    "pn-undo": handleBatalAsisten,
    "pn-reopen": handleBukaEdisi,
    "candidate-reinstate": handlePulihkan,
    "candidate-reset": handleResetKandidat,
};

// ===== Helpers =====

const tahapCut = (v: unknown): CutStage | null =>
    typeof v === "string" && (CUT_STAGES as readonly string[]).includes(v) ? (v as CutStage) : null;

// ===== Handlers =====

/** POST cut-unlock-force { stage, confirm, preview? }: unlock a locked stage at any time. */
async function handleBukaPaksa(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const a = await awal(req, res, s, "cuttingLock");
    if (!a) return;
    const { db, edisi, b } = a;
    const stage = tahapCut(b.stage);
    if (!stage) return void tolak(res, "data_salah", 400, { field: "stage" });
    // Penerimaan made Asisten rows: that one has its own undo.
    if (stage === "penerimaan") return void tolak(res, "pakai_pn_undo", 409);
    const semua = await idKandidat(db, edisi.id);
    const kunci = semua.length
        ? await db
              .select({
                  id: recStageResult.id,
                  cid: recStageResult.candidateId,
                  buka: recStageResult.openedAt,
              })
              .from(recStageResult)
              .where(
                  and(
                      inArray(recStageResult.candidateId, semua),
                      eq(recStageResult.stage, stage),
                      eq(recStageResult.locked, true),
                  ),
              )
        : [];
    if (!kunci.length) return void tolak(res, "belum_dikunci", 409);
    const ids = kunci.map((r) => r.cid);
    const rencana = await rencanakan(db, edisi.id, ids, tahapSesudah(stage), tahapSesudah(stage), true);
    rencana.counts.opened += kunci.filter((r) => r.buka).length;
    // The final list hangs on every stage before it: that one is opened first (pn-undo).
    const akhir = (q: Q) =>
        hitung(
            q
                .select({ n: N })
                .from(recStageResult)
                .where(
                    and(
                        inArray(recStageResult.candidateId, semua),
                        eq(recStageResult.stage, "penerimaan"),
                        eq(recStageResult.locked, true),
                    ),
                ),
        );
    const dikonfirmasi = await akhir(db);
    if (dikonfirmasi) rencana.blokir.push({ kode: "penerimaan_terkunci", n: dikonfirmasi });
    if (b.preview === true)
        return void res.status(200).json({
            ok: true,
            preview: true,
            stage,
            locked: kunci.length,
            counts: rencana.counts,
            blocked: rencana.blokir,
        });
    if (!konfirmasiCocok(b.confirm, stage)) return void tolak(res, "perlu_konfirmasi", 400);
    if (rencana.blokir.length) return void tolak(res, "terblokir", 409, { blocked: rencana.blokir });
    const dibuka = await db.transaction(async (tx) => {
        // After whoever is confirming the final list this moment.
        await antreCutting(tx, edisi.id, "penerimaan");
        if (await akhir(tx)) return false;
        await rencana.jalankan(tx);
        await tx
            .update(recStageResult)
            .set({ locked: false, lockedBy: null, lockedAt: null, revealAt: null, openedAt: null })
            .where(
                inArray(
                    recStageResult.id,
                    kunci.map((r) => r.id),
                ),
            );
        return true;
    });
    if (!dibuka) return void tolak(res, "penerimaan_terkunci", 409);
    await writeAudit(s.nim, "rec_rollback_buka", {
        stage,
        n: kunci.length,
        counts: ringkas(rencana.counts),
    });
    res.status(200).json({ ok: true, stage, unlocked: kunci.length, counts: rencana.counts });
}

/** POST cut-clear { stage, confirm }: empty every proposal of a stage that is not locked. */
async function handleKosongkan(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const a = await awal(req, res, s, "cuttingLock");
    if (!a) return;
    const { db, edisi, b } = a;
    const stage = tahapCut(b.stage);
    if (!stage) return void tolak(res, "data_salah", 400, { field: "stage" });
    if (!konfirmasiCocok(b.confirm, stage)) return void tolak(res, "perlu_konfirmasi", 400);
    const semua = await idKandidat(db, edisi.id);
    const kosong = await db.transaction(async (tx) => {
        // After whoever is locking or proposing: a locked row never loses its decision.
        await antreCutting(tx, edisi.id, stage);
        const di = semua.length
            ? await tx
                  .select({
                      id: recStageResult.id,
                      locked: recStageResult.locked,
                      p: recStageResult.proposal,
                  })
                  .from(recStageResult)
                  .where(and(inArray(recStageResult.candidateId, semua), eq(recStageResult.stage, stage)))
            : [];
        if (di.some((r) => r.locked)) return null;
        const isi = di.filter((r) => r.p !== null);
        if (isi.length)
            await tx
                .update(recStageResult)
                .set({ proposal: null, proposedBy: null, note: null })
                .where(
                    inArray(
                        recStageResult.id,
                        isi.map((r) => r.id),
                    ),
                );
        return isi.length;
    });
    if (kosong === null) return void tolak(res, "terkunci", 409);
    await writeAudit(s.nim, "rec_rollback_kosong", { stage, n: kosong });
    res.status(200).json({ ok: true, stage, cleared: kosong });
}

/** POST envelope-reset { stage, candidateId? }: seal opened envelopes again, one CaAs or the whole stage. */
async function handleResetAmplop(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const a = await awal(req, res, s, "cuttingLock");
    if (!a) return;
    const { db, edisi, b } = a;
    const stage = tahapCut(b.stage);
    if (!stage) return void tolak(res, "data_salah", 400, { field: "stage" });
    let ids = await idKandidat(db, edisi.id);
    if (b.candidateId !== undefined) {
        const id = Number(b.candidateId);
        if (!Number.isInteger(id) || !ids.includes(id)) return void tolak(res, "tidak_ditemukan", 404);
        ids = [id];
    }
    const buka = ids.length
        ? await db
              .update(recStageResult)
              .set({ openedAt: null })
              .where(
                  and(
                      inArray(recStageResult.candidateId, ids),
                      eq(recStageResult.stage, stage),
                      isNotNull(recStageResult.openedAt),
                  ),
              )
              .returning({ id: recStageResult.id })
        : [];
    await writeAudit(s.nim, "rec_rollback_amplop", {
        stage,
        candidateId: b.candidateId ?? null,
        n: buka.length,
    });
    res.status(200).json({ ok: true, stage, sealed: buka.length });
}

/** POST candidate-reinstate { id }: a withdrawn CaAs back in, where they were. */
async function handlePulihkan(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const a = await awal(req, res, s, "cuttingLock");
    if (!a) return;
    const { db, edisi, b } = a;
    const id = Number(b.id);
    if (!Number.isInteger(id) || id <= 0) return void tolak(res, "data_salah", 400, { field: "id" });
    const [k] = await db
        .select({ id: recCandidate.id, nim: recCandidate.nim, status: recCandidate.status })
        .from(recCandidate)
        .where(and(eq(recCandidate.id, id), eq(recCandidate.editionId, edisi.id)))
        .limit(1);
    if (!k) return void tolak(res, "tidak_ditemukan", 404);
    if (k.status !== "withdrawn") return void tolak(res, "status_salah", 409);
    // One who already holds a locked result was approved on the way; the rest wait for review again.
    const sudahMaju = await hitung(
        db
            .select({ n: N })
            .from(recStageResult)
            .where(and(eq(recStageResult.candidateId, k.id), eq(recStageResult.locked, true))),
    );
    const status = sudahMaju > 0 ? "approved" : "applied";
    await db.update(recCandidate).set({ status }).where(eq(recCandidate.id, k.id));
    await writeAudit(s.nim, "rec_rollback_pulihkan", { id: k.id, nim: k.nim, status });
    res.status(200).json({ ok: true, status });
}

/** POST candidate-reset { id, toStage, confirm, preview? }: one CaAs back to a stage, without its outcome. */
async function handleResetKandidat(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const a = await awal(req, res, s, "cuttingLock");
    if (!a) return;
    const { db, edisi, b } = a;
    const id = Number(b.id);
    const tahap = stageOf(b.toStage);
    if (!Number.isInteger(id) || id <= 0) return void tolak(res, "data_salah", 400, { field: "id" });
    if (!tahap) return void tolak(res, "data_salah", 400, { field: "toStage" });
    const [k] = await db
        .select({ id: recCandidate.id, nim: recCandidate.nim })
        .from(recCandidate)
        .where(and(eq(recCandidate.id, id), eq(recCandidate.editionId, edisi.id)))
        .limit(1);
    if (!k) return void tolak(res, "tidak_ditemukan", 404);
    // Their outcome at `tahap` and everything after it goes; what they did AT `tahap` stays.
    const rencana = await rencanakan(db, edisi.id, [k.id], tahapMulai(tahap), tahapSesudah(tahap), false);
    if (b.preview === true)
        return void res.status(200).json({
            ok: true,
            preview: true,
            nim: k.nim,
            toStage: tahap,
            counts: rencana.counts,
            blocked: rencana.blokir,
        });
    if (!konfirmasiCocok(b.confirm, k.nim)) return void tolak(res, "perlu_konfirmasi", 400);
    if (rencana.blokir.length) return void tolak(res, "terblokir", 409, { blocked: rencana.blokir });
    await db.transaction(async (tx) => rencana.jalankan(tx));
    await writeAudit(s.nim, "rec_rollback_kandidat", {
        id: k.id,
        nim: k.nim,
        toStage: tahap,
        counts: ringkas(rencana.counts),
    });
    res.status(200).json({ ok: true, toStage: tahap, counts: rencana.counts });
}
