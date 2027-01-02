/**
 * Sending a sheet, and taking it back.
 *
 * POST iv-sheet-send    { id, stage }
 * POST iv-sheet-reopen  { id, stage }  take my sheet back to edit it (Mengajar: a control seat opens the pair's)
 * POST iv-sheet-reset   { id, stage, scope: "start" | "all", preview? }  a control seat starts one CaAs over
 */
// ===== Imports =====

import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { formDari, sheetMissing, type LembarStage } from "../../../src/lib/recruitment/interview/interview.js";
import { skorDari } from "../../../src/lib/recruitment/interview/teaching.js";
import { recIvAudio, recSheet, recSheetShared } from "../../../src/lib/schema.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import {
    antreTahap,
    bukaAkses,
    duduksusulan,
    sheetBolehKirim,
    tahapTerkirim,
    tandaiEdit,
    type Akses,
} from "./interview-common.js";

// ===== Helpers =====

/**
 * Mengajar: the pair sends the one sheet they wrote together, whoever of them presses first. The examiners' own rows
 * are written along with it, so the sheet stays theirs when somebody takes their place or the CaAs is moved.
 */
async function kirimAjar(res: ApiResponse, s: SessionPayload, a: Akses) {
    const stage: LembarStage = "mengajar";
    const di = and(eq(recSheetShared.candidateId, a.kandidat.id), eq(recSheetShared.stage, stage));
    const susulan = await duduksusulan(a, stage);
    const now = new Date();
    const gagal = await getDb().transaction(async (tx) => {
        await antreTahap(tx, a.edisiId, stage);
        if (await tahapTerkirim(tx, a.edisiId, stage)) return { kode: "tahap_terkirim" };
        const [sd] = await tx.select().from(recSheetShared).where(di).for("update");
        if (sd?.sentAt) return { kode: "terkirim" };
        const status = sd?.caseInfo?.status;
        if (status === "gugur" || (status === "susulan" && !susulan)) return { kode: "ada_kasus" };
        const skor = skorDari(sd?.answers ?? {}, a.t.params);
        const kurang = [
            ...(a.t.ajar!.wajibNilai ? a.t.params.filter((x) => !(x.key in skor)).map((x) => x.key) : []),
            ...(sd?.verdict ? [] : ["verdict"]),
        ];
        if (!sd || !sheetBolehKirim(kurang)) return { kode: "belum_lengkap", kurang };
        await tx
            .update(recSheetShared)
            .set({ sentAt: now, sentBy: s.nim, form: sd.form ?? formDari(a.t) })
            .where(di);
        await tx
            .insert(recSheet)
            .values(
                a.crew.map((graderNim) => ({
                    candidateId: a.kandidat.id,
                    stage,
                    graderNim,
                    levels: {},
                    sentAt: now,
                    updatedAt: now,
                })),
            )
            .onConflictDoUpdate({
                target: [recSheet.candidateId, recSheet.stage, recSheet.graderNim],
                set: { sentAt: now, updatedAt: now },
            });
        return null;
    });
    if (gagal) {
        const { kode, ...lain } = gagal;
        return void tolak(res, kode, 409, lain);
    }
    await writeAudit(s.nim, "rec_iv_kirim", { stage, candidateId: a.kandidat.id });
    return void res.status(200).json({ ok: true });
}

/** Opening a sent sheet of Mengajar again: a control seat only, and not while the recap is with the Cutting. */
async function bukaAjar(res: ApiResponse, s: SessionPayload, a: Akses) {
    if (!a.penuh) return void tolak(res, "tanpa_hak", 403);
    const stage: LembarStage = "mengajar";
    const now = new Date();
    const tutup = await getDb().transaction(async (tx) => {
        await antreTahap(tx, a.edisiId, stage);
        if (await tahapTerkirim(tx, a.edisiId, stage)) return true;
        await tx
            .update(recSheetShared)
            .set({ sentAt: null, sentBy: null })
            .where(and(eq(recSheetShared.candidateId, a.kandidat.id), eq(recSheetShared.stage, stage)));
        await tx
            .update(recSheet)
            .set({ sentAt: null, editedAt: now, editCount: sql`${recSheet.editCount} + 1` })
            .where(and(eq(recSheet.candidateId, a.kandidat.id), eq(recSheet.stage, stage), isNotNull(recSheet.sentAt)));
    });
    if (tutup) return void tolak(res, "tahap_terkirim", 409);
    await writeAudit(s.nim, "rec_iv_buka", { stage, candidateId: a.kandidat.id });
    return void res.status(200).json({ ok: true });
}

/** The edit mark for pulling a sent sheet back; nothing when the sheet was not sent. */
async function tandaiTarik(candidateId: number, stage: LembarStage, grader: string, now: Date) {
    const [r] = await getDb()
        .select()
        .from(recSheet)
        .where(and(eq(recSheet.candidateId, candidateId), eq(recSheet.stage, stage), eq(recSheet.graderNim, grader)))
        .limit(1);
    return r?.sentAt ? tandaiEdit(r, now) : {};
}

// ===== Handlers =====

export async function handleSheetSend(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const a = await bukaAkses(res, s, b.stage, b.id, true);
    if (!a) return;
    if (!a.penguji) return void tolak(res, "tanpa_hak", 403);
    if (a.t.ajar) return kirimAjar(res, s, a);
    const db = getDb();
    const stage = b.stage as LembarStage;
    const [shared] = await db
        .select()
        .from(recSheetShared)
        .where(and(eq(recSheetShared.candidateId, a.kandidat.id), eq(recSheetShared.stage, stage)))
        .limit(1);
    const [mine] = await db
        .select()
        .from(recSheet)
        .where(and(eq(recSheet.candidateId, a.kandidat.id), eq(recSheet.stage, stage), eq(recSheet.graderNim, s.nim)))
        .limit(1);
    const kurang = sheetMissing(
        { levels: mine?.levels ?? {}, concl: shared?.concl ?? {}, verdict: shared?.verdict ?? null },
        a.t.params,
    );
    if (!sheetBolehKirim(kurang)) return void tolak(res, "belum_lengkap", 409, { kurang });
    const now = new Date();
    await db
        .update(recSheet)
        .set({
            sentAt: now,
            updatedAt: now,
            // Sent again after being pulled back or changed: the edit mark moves to this send.
            ...(mine && mine.editCount > 0 ? tandaiEdit(mine, now) : {}),
        })
        .where(and(eq(recSheet.candidateId, a.kandidat.id), eq(recSheet.stage, stage), eq(recSheet.graderNim, s.nim)));
    if (shared && !shared.form)
        await db
            .update(recSheetShared)
            .set({ form: formDari(a.t) })
            .where(and(eq(recSheetShared.id, shared.id), isNull(recSheetShared.form)));
    await writeAudit(s.nim, "rec_iv_kirim", { stage, candidateId: a.kandidat.id });
    return void res.status(200).json({ ok: true });
}

export async function handleSheetReopen(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const a = await bukaAkses(res, s, b.stage, b.id, true);
    if (!a) return;
    if (a.t.ajar) return bukaAjar(res, s, a);
    // My own sheet needs me to examine the CaAs; another examiner's (`grader`) needs the control seats.
    const grader = typeof b.grader === "string" && b.grader.trim() ? b.grader.trim() : s.nim;
    if (grader === s.nim ? !a.penguji : !a.penuh) return void tolak(res, "tanpa_hak", 403);
    const jam = new Date();
    await getDb()
        .update(recSheet)
        .set({
            sentAt: null,
            updatedAt: jam,
            // Only a sheet that was sent counts: pulling back one still being written is not an edit.
            ...(await tandaiTarik(a.kandidat.id, b.stage as LembarStage, grader, jam)),
        })
        .where(
            and(
                eq(recSheet.candidateId, a.kandidat.id),
                eq(recSheet.stage, b.stage as LembarStage),
                eq(recSheet.graderNim, grader),
            ),
        );
    await writeAudit(s.nim, "rec_iv_buka", {
        stage: b.stage,
        candidateId: a.kandidat.id,
        ...(grader !== s.nim ? { grader } : {}),
    });
    return void res.status(200).json({ ok: true });
}

/**
 * A control seat starts one CaAs's interview over: what was left by testing, or a sheet opened by mistake.
 * `scope: "start"` only stops the running clock (Mulai Wawancara is back to not started); `scope: "all"`
 * also clears the shared sheet (answers, conclusions, verdict, berita acara, the recording mark, the case),
 * every examiner's levels and sent marks, and the voice recording parts of that CaAs. `preview: true`
 * only counts. What is cleared goes into the audit row, so it can be read back. The stage result, the slot
 * and the attendance are not touched: this is the sheet, not the CaAs's standing.
 */
export async function handleSheetReset(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const a = await bukaAkses(res, s, b.stage, b.id, true);
    if (!a) return;
    if (!a.penuh) return void tolak(res, "tanpa_hak", 403);
    if (b.scope !== "start" && b.scope !== "all") return void tolak(res, "data_salah", 400, { field: "scope" });
    const scope: "start" | "all" = b.scope;
    const stage = b.stage as LembarStage;
    const db = getDb();
    const cand = a.kandidat.id;
    const [shared] = await db
        .select()
        .from(recSheetShared)
        .where(and(eq(recSheetShared.candidateId, cand), eq(recSheetShared.stage, stage)))
        .limit(1);
    const sheets = await db
        .select()
        .from(recSheet)
        .where(and(eq(recSheet.candidateId, cand), eq(recSheet.stage, stage)));
    const audio = await db
        .select({
            id: recIvAudio.id,
            by: recIvAudio.recordedBy,
            ms: recIvAudio.durationMs,
            size: recIvAudio.size,
            at: recIvAudio.startedAt,
        })
        .from(recIvAudio)
        .where(and(eq(recIvAudio.candidateId, cand), eq(recIvAudio.stage, stage)));
    const count = {
        started: !!shared?.startedAt,
        answers: Object.values(shared?.answers ?? {}).filter((v) => String(v).trim()).length,
        conclusions: Object.values(shared?.concl ?? {}).filter((v) => String(v).trim()).length,
        verdict: shared?.verdict ?? null,
        case: !!shared?.caseInfo,
        levels: sheets.filter((r) => Object.keys(r.levels ?? {}).length).length,
        sent: sheets.filter((r) => r.sentAt).length,
        audio: audio.length,
    };
    if (b.preview === true) return void res.status(200).json({ ok: true, scope, count });
    const tutup = await db.transaction(async (tx) => {
        await antreTahap(tx, a.edisiId, stage);
        if (await tahapTerkirim(tx, a.edisiId, stage)) return true;
        if (scope === "start") {
            await tx
                .update(recSheetShared)
                .set({
                    startedAt: null,
                    updatedBy: s.nim,
                    updatedAt: new Date(),
                    // The pauses belong to the clock that is stopped here.
                    ...(a.t.ajar && {
                        answers: sql`${recSheetShared.answers} || '{"_jeda":""}'::jsonb`,
                    }),
                })
                .where(and(eq(recSheetShared.candidateId, cand), eq(recSheetShared.stage, stage)));
            return;
        }
        await tx.delete(recSheet).where(and(eq(recSheet.candidateId, cand), eq(recSheet.stage, stage)));
        // The sheet goes, the committee's Catatan Khusus stays: it was never the interview's.
        const [sisa] = await tx
            .delete(recSheetShared)
            .where(and(eq(recSheetShared.candidateId, cand), eq(recSheetShared.stage, stage)))
            .returning({ catatan: recSheetShared.catatan });
        if (Object.keys(sisa?.catatan ?? {}).length)
            await tx.insert(recSheetShared).values({
                candidateId: cand,
                stage,
                catatan: sisa.catatan,
                version: (shared?.version ?? 0) + 1,
                updatedBy: s.nim,
            });
        await tx.delete(recIvAudio).where(and(eq(recIvAudio.candidateId, cand), eq(recIvAudio.stage, stage)));
    });
    if (tutup) return void tolak(res, "tahap_terkirim", 409);
    await writeAudit(s.nim, "rec_iv_reset", {
        stage,
        candidateId: cand,
        scope,
        count,
        // Kept so a reset can be read back: the shared sheet, each examiner's levels, the audio parts' sizes.
        before: {
            shared: shared
                ? {
                      answers: shared.answers,
                      skipped: shared.skipped,
                      concl: shared.concl,
                      other: shared.other,
                      verdict: shared.verdict,
                      ba: shared.ba,
                      recording: shared.recording,
                      startedAt: shared.startedAt,
                      caseInfo: shared.caseInfo,
                  }
                : null,
            sheets: sheets.map((r) => ({ grader: r.graderNim, levels: r.levels, sentAt: r.sentAt })),
            audio,
        },
    });
    return void res.status(200).json({ ok: true, scope, count });
}
