/**
 * The special cases of a turn: late, absent, excused.
 *
 * POST iv-case        { id, stage, kind, minutes?, why? }
 * POST iv-case-clear  { id, stage }  take a wrong record back
 */
// ===== Imports =====

import { and, eq, isNull } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import {
    caseKindsFor,
    caseOutcome,
    EXCUSE_WHY,
    LATE_WHY,
    type CaseKind,
    type LembarStage,
} from "../../../src/lib/recruitment/interview/interview.js";
import { recMakeup, recSheetShared, type SheetCase } from "../../../src/lib/schema.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { antreTahap, bukaAkses, duduksusulan, tahapTerkirim } from "./interview-common.js";

// ===== Constants =====

/** The kinds that are about coming at all */
const KASUS_DATANG = ["telat", "absen"];

// ===== Handlers =====

export async function handleCase(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const a = await bukaAkses(res, s, b.stage, b.id, true, true);
    if (!a) return;
    if (!a.penguji && !a.penuh && !KASUS_DATANG.includes(String(b.kind))) return void tolak(res, "tanpa_hak", 403);
    if (!(caseKindsFor(b.stage as LembarStage) as readonly unknown[]).includes(b.kind))
        return void tolak(res, "data_salah", 400, { field: "kind" });
    const kind = b.kind as CaseKind;
    const minutes = b.minutes === undefined ? undefined : Number(b.minutes);
    if (minutes !== undefined && !(Number.isInteger(minutes) && minutes >= 0 && minutes <= 240))
        return void tolak(res, "data_salah", 400, { field: "minutes" });
    const why = b.why === undefined ? undefined : String(b.why);
    const ok =
        why === undefined ||
        (kind === "telat" && (LATE_WHY as readonly string[]).includes(why)) ||
        (kind === "absen" &&
            (a.t.ajar ? why === "tanpa" || a.alasan.includes(why) : (EXCUSE_WHY as readonly string[]).includes(why)));
    if (!ok) return void tolak(res, "data_salah", 400, { field: "why" });
    const out = caseOutcome({ kind, minutes, why }, a.t);
    const info: SheetCase = {
        kind,
        ...(minutes !== undefined ? { minutes } : {}),
        ...(why ? { why } : {}),
        status: out.status,
        note: out.code,
        by: s.nim,
        at: new Date().toISOString(),
    };
    const stage = b.stage as LembarStage;
    const tutup = await getDb().transaction(async (tx) => {
        await antreTahap(tx, a.edisiId, stage);
        if (await tahapTerkirim(tx, a.edisiId, stage)) return "tahap_terkirim";
        // Who only records arrivals does not write over what the pair recorded.
        if (!a.penguji && !a.penuh) {
            const [ada] = await tx
                .select({ info: recSheetShared.caseInfo })
                .from(recSheetShared)
                .where(and(eq(recSheetShared.candidateId, a.kandidat.id), eq(recSheetShared.stage, stage)));
            if (ada?.info && !KASUS_DATANG.includes(ada.info.kind)) return "tanpa_hak";
        }
        const [row] = await tx
            .insert(recSheetShared)
            .values({ candidateId: a.kandidat.id, stage, caseInfo: info, updatedBy: s.nim })
            .onConflictDoUpdate({
                target: [recSheetShared.candidateId, recSheetShared.stage],
                set: { caseInfo: info, updatedBy: s.nim, updatedAt: new Date() },
                setWhere: isNull(recSheetShared.sentAt),
            })
            .returning({ id: recSheetShared.id });
        return row ? null : "terkirim";
    });
    if (tutup) return void tolak(res, tutup, tutup === "tanpa_hak" ? 403 : 409);
    await writeAudit(s.nim, "rec_iv_kasus", {
        stage,
        candidateId: a.kandidat.id,
        kind,
        status: out.status,
    });
    return void res.status(200).json({ ok: true, outcome: out });
}

/**
 * Batalkan Catatan: a wrong record is taken back and the CaAs's score counts again. The old record goes to the
 * audit. Somebody who already sits a Susulan seat is released on the Susulan board first; an offer without a
 * seat goes with the record.
 */
export async function handleCaseClear(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const a = await bukaAkses(res, s, b.stage, b.id, true, true);
    if (!a) return;
    const db = getDb();
    const stage = b.stage as LembarStage;
    const di = and(eq(recSheetShared.candidateId, a.kandidat.id), eq(recSheetShared.stage, stage));
    const [ada] = await db.select({ info: recSheetShared.caseInfo }).from(recSheetShared).where(di);
    if (!ada?.info) return void res.status(200).json({ ok: true });
    if (!a.penguji && !a.penuh && !KASUS_DATANG.includes(ada.info.kind)) return void tolak(res, "tanpa_hak", 403);
    if (ada.info.status === "susulan" && (await duduksusulan(a, stage))) return void tolak(res, "sudah_susulan", 409);
    const tutup = await db.transaction(async (tx) => {
        await antreTahap(tx, a.edisiId, stage);
        if (await tahapTerkirim(tx, a.edisiId, stage)) return true;
        await tx.update(recSheetShared).set({ caseInfo: null, updatedBy: s.nim, updatedAt: new Date() }).where(di);
        await tx.delete(recMakeup).where(and(eq(recMakeup.candidateId, a.kandidat.id), eq(recMakeup.stage, stage)));
    });
    if (tutup) return void tolak(res, "tahap_terkirim", 409);
    await writeAudit(s.nim, "rec_iv_kasus_batal", {
        stage,
        candidateId: a.kandidat.id,
        before: ada.info,
    });
    return void res.status(200).json({ ok: true });
}
