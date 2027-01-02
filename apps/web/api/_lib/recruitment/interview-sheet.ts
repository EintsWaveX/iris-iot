/**
 * One CaAs's sheet.
 *
 * GET  iv-sheet?id=&stage=  the shared part, my levels, the template
 * POST iv-sheet-save        { id, stage, shared?, levels? }  autosave
 * GET  iv-tes?id=           the CaAs's written test, for the interviewers
 */
// ===== Imports =====

import { and, asc, eq, isNull, ne, sql } from "drizzle-orm";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import {
    formDari,
    SHEET_CONCL_MAX,
    SHEET_TEXT_MAX,
    type LembarStage,
    type Verdict,
} from "../../../src/lib/recruitment/interview/interview.js";
import type { Biodata } from "../../../src/lib/recruitment/types.js";
import { recAttendance, recDocument, recSheet, recSheetShared } from "../../../src/lib/schema.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatEvents } from "./data.js";
import { bukaAkses, duduksusulan, kodeMap, muatTiba, tandaiEdit } from "./interview-common.js";
import { muatMakeupCtx } from "./makeup-offer.js";
import { muatNilaiCutting, muatRinciTes } from "./score-data.js";
import { bacaSetting } from "./settings.js";
import { namaPerNim } from "./tubes-teams.js";
import { SHEET_VERDICTS } from "../../../src/lib/schema/recruitment-interview.js";

// ===== Constants =====

const MAX_TEXT = SHEET_TEXT_MAX;

// ===== Helpers =====

const bersih = (v: unknown, max = MAX_TEXT): string | null => (typeof v === "string" && v.length <= max ? v : null);

/**
 * When each special card applies to a CaAs. fm comes from the attendance. a24 (angkatan 24 taking the IoT course)
 * and te (Teknik Elektro taking the IoT practicum) come from the form the CaAs filled in; null means the form did
 * not say, and the card then shows anyway with a "check the data" note, because asking is cheaper than skipping.
 */
export function kondisiKhusus(
    bio: Pick<Biodata, "angkatan" | "prodi" | "mkIot" | "praktikumIot">,
    fm: boolean,
): { fm: boolean; a24: boolean | null; te: boolean | null } {
    return {
        fm,
        a24: bio.angkatan === 2024 ? (bio.mkIot ?? null) : false,
        te: bio.prodi === undefined ? null : bio.prodi === "te" ? (bio.praktikumIot ?? null) : false,
    };
}

// ===== Handlers =====

export async function handleSheet(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const a = await bukaAkses(res, s, req.query?.stage, req.query?.id, false);
    if (!a) return;
    const db = getDb();
    const stage = req.query!.stage as LembarStage;
    const [shared] = await db
        .select()
        .from(recSheetShared)
        .where(and(eq(recSheetShared.candidateId, a.kandidat.id), eq(recSheetShared.stage, stage)))
        .limit(1);
    const sheets = await db
        .select()
        .from(recSheet)
        .where(and(eq(recSheet.candidateId, a.kandidat.id), eq(recSheet.stage, stage)));
    const kode = await kodeMap(db);
    const mine = sheets.find((r) => r.graderNim === s.nim);
    const semuaKirim = a.crew.length > 0 && a.crew.every((n) => sheets.find((r) => r.graderNim === n)?.sentAt);
    const events = await muatEvents(db, a.edisiId);
    const fm = events.find((e) => e.stage === "first_meet");
    const hadirFm = fm
        ? (
              await db
                  .select({ id: recAttendance.id })
                  .from(recAttendance)
                  .where(
                      and(
                          eq(recAttendance.candidateId, a.kandidat.id),
                          eq(recAttendance.eventId, fm.id),
                          ne(recAttendance.via, "uji"),
                      ),
                  )
                  .limit(1)
          ).length > 0
        : true;
    const nama = (await namaPerNim(db, [a.kandidat.nim])).get(a.kandidat.nim) ?? a.kandidat.nim;
    // The real written and coding scores, for the one interview card that shows them.
    const nilaiAll = stage === "wawancara" ? (await muatNilaiCutting(db, a.edisiId)).byCandidate : null;
    const nilaiTes = nilaiAll?.get(a.kandidat.id) ?? null;
    // The rank by Tes Tulis total among the candidates that have one ("Peringkat 12 dari 78").
    const totals = nilaiAll ? [...nilaiAll.values()].map((x) => x.total).filter((x): x is number => x !== null) : [];
    const rank = nilaiTes && nilaiTes.total !== null ? totals.filter((x) => x > nilaiTes.total!).length + 1 : null;
    // When the CaAs scanned in for this stage, and the files the examiners may open (the Berkas button).
    const tiba = await muatTiba(db, a.edisiId, stage, [{ id: a.kandidat.id, eventId: a.tempat?.slot.eventId ?? null }]);
    const hurufVarian = a.tempat?.slot.booths[a.tempat.index].varian ?? null;
    const mctx = await muatMakeupCtx(db, a.edisiId, stage as Parameters<typeof muatMakeupCtx>[2]);
    const docRules = await bacaSetting(db, "docs");
    const berkas = (
        await db
            .select({ id: recDocument.id, kind: recDocument.kind })
            .from(recDocument)
            .where(eq(recDocument.candidateId, a.kandidat.id))
            .orderBy(asc(recDocument.id))
    ).map((d) => ({
        id: d.id,
        kind: d.kind,
        label: docRules.find((x) => x.kind === d.kind)?.label ?? { id: d.kind, en: d.kind },
    }));
    // A sheet that was sent names who sent it, also after the CaAs was given another pair.
    const pengirim = a.t.ajar && shared?.sentAt ? sheets.filter((r) => r.sentAt).map((r) => r.graderNim) : [];
    return void res.status(200).json({
        ok: true,
        here: tiba.get(a.kandidat.id) ?? null,
        makeup: mctx.event?.startsOn ?? null,
        cutting: events.find((e) => e.kind === "cutting" && e.stage === stage)?.startsOn ?? null,
        files: berkas,
        scores: nilaiTes ? { total: nilaiTes.total, parts: nilaiTes.parts, rank, of: totals.length } : null,
        template: a.t,
        candidate: {
            id: a.kandidat.id,
            nim: a.kandidat.nim,
            kode: a.kandidat.kode,
            nama,
            kelas: a.kandidat.bio.kelas,
        },
        slot: a.tempat && {
            id: a.tempat.slot.id,
            room: a.tempat.slot.room,
            startsAt: a.tempat.slot.startsAt.toISOString(),
            endsAt: a.tempat.slot.endsAt.toISOString(),
            booth: a.tempat.index + 1,
            eventId: a.tempat.slot.eventId,
        },
        pair: (pengirim.length ? pengirim : a.crew).map((n) => ({
            nim: n,
            kode: kode.get(n) ?? n,
            sent: !!sheets.find((r) => r.graderNim === n)?.sentAt,
        })),
        penuh: a.penuh,
        penguji: a.penguji,
        me: s.nim,
        cond: kondisiKhusus(a.kandidat.bio, !hadirFm),
        locked: a.terkunci,
        ...(a.t.ajar && {
            tahap: a.tahap,
            susulan: await duduksusulan(a, stage),
            sent: shared?.sentAt
                ? { at: shared.sentAt.toISOString(), by: kode.get(shared.sentBy ?? "") ?? shared.sentBy }
                : null,
            varian: hurufVarian && {
                huruf: hurufVarian,
                isi: a.varian ? ((await bacaSetting(db, "varian")).isi[hurufVarian] ?? "") : "",
            },
        }),
        shared: shared
            ? {
                  answers: shared.answers,
                  skipped: shared.skipped,
                  concl: shared.concl,
                  other: shared.other,
                  verdict: shared.verdict,
                  ba: shared.ba,
                  recording: shared.recording,
                  startedAt: shared.startedAt?.toISOString() ?? null,
                  case: shared.caseInfo,
                  version: shared.version,
              }
            : null,
        mine: {
            levels: mine?.levels ?? {},
            sentAt: mine?.sentAt?.toISOString() ?? null,
            editedAt: mine?.editedAt?.toISOString() ?? null,
            edits: mine?.editCount ?? 0,
        },
        // The other examiners' levels stay hidden until every sheet is in.
        others:
            semuaKirim || !a.t.hideLevels || a.penuh
                ? sheets
                      .filter((r) => r.graderNim !== s.nim && (r.sentAt || a.penuh))
                      .map((r) => ({
                          kode: kode.get(r.graderNim) ?? r.graderNim,
                          levels: r.levels,
                          sentAt: r.sentAt?.toISOString() ?? null,
                      }))
                : [],
    });
}

export async function handleSheetSave(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const a = await bukaAkses(res, s, b.stage, b.id, true);
    if (!a) return;
    const db = getDb();
    const stage = b.stage as LembarStage;
    const sh = (b.shared ?? {}) as Record<string, unknown>;
    const upd: Partial<typeof recSheetShared.$inferInsert> = {};
    const qIds = new Set(a.t.questions.map((q) => q.id));
    const pKeys = new Set(a.t.params.map((x) => x.key));
    // Only the keys sent are written, and the database merges them into the row in one
    // statement (jsonb ||), so two examiners saving at once never drop each other's keys.
    if (sh.answers !== undefined) {
        if (typeof sh.answers !== "object" || sh.answers === null || Array.isArray(sh.answers))
            return void tolak(res, "data_salah", 400, { field: "answers" });
        const merged: Record<string, string> = {};
        for (const [k, v] of Object.entries(sh.answers as Record<string, unknown>)) {
            // Cards of the template, and the examiner's own marks (underscore) are the only keys.
            if (!qIds.has(k) && !k.startsWith("_")) continue;
            const t = bersih(v);
            if (t === null) return void tolak(res, "data_salah", 400, { field: "answers" });
            merged[k] = t;
        }
        upd.answers = merged;
    }
    // One mark per question, put on or taken off by itself.
    let lewat: [string, boolean][] = [];
    if (sh.skip !== undefined) {
        if (typeof sh.skip !== "object" || sh.skip === null || Array.isArray(sh.skip))
            return void tolak(res, "data_salah", 400, { field: "skip" });
        const isi = Object.entries(sh.skip as Record<string, unknown>).filter(([k]) => qIds.has(k));
        if (isi.some(([, v]) => typeof v !== "boolean")) return void tolak(res, "data_salah", 400, { field: "skip" });
        lewat = isi as [string, boolean][];
        if (lewat.length) upd.skipped = lewat.filter(([, v]) => v).map(([k]) => k);
    }
    if (sh.concl !== undefined) {
        if (typeof sh.concl !== "object" || sh.concl === null || Array.isArray(sh.concl))
            return void tolak(res, "data_salah", 400, { field: "concl" });
        const merged: Record<string, string> = {};
        for (const [k, v] of Object.entries(sh.concl as Record<string, unknown>)) {
            if (!pKeys.has(k)) continue;
            const t = bersih(v, SHEET_CONCL_MAX);
            if (t === null) return void tolak(res, "data_salah", 400, { field: "concl" });
            merged[k] = t;
        }
        upd.concl = merged;
    }
    if (sh.other !== undefined) {
        const t = bersih(sh.other);
        if (t === null) return void tolak(res, "data_salah", 400, { field: "other" });
        upd.other = t;
    }
    if (sh.ba !== undefined) {
        const t = bersih(sh.ba);
        if (t === null) return void tolak(res, "data_salah", 400, { field: "ba" });
        upd.ba = t;
    }
    if (sh.verdict !== undefined) {
        if (sh.verdict !== null && !(SHEET_VERDICTS as readonly unknown[]).includes(sh.verdict))
            return void tolak(res, "data_salah", 400, { field: "verdict" });
        upd.verdict = sh.verdict as Verdict | null;
    }
    if (typeof sh.recording === "boolean") upd.recording = sh.recording;
    // From here on the CaAs keeps this form, whatever happens to the template.
    if (sh.start === true) {
        upd.startedAt = new Date();
        upd.form = formDari(a.t);
    }
    // Levels are checked before anything is written, so a refused level never leaves a half-saved sheet.
    let levelsBaru: Record<string, number> | null = null;
    if (b.levels !== undefined) {
        if (!a.penguji) return void tolak(res, "tanpa_hak", 403);
        if (typeof b.levels !== "object" || b.levels === null || Array.isArray(b.levels))
            return void tolak(res, "data_salah", 400, { field: "levels" });
        levelsBaru = {};
        for (const p of a.t.params) {
            const v = (b.levels as Record<string, unknown>)[p.key];
            if (v === undefined) continue;
            if (typeof v !== "number" || !Number.isInteger(v) || v < p.min || v > p.max)
                return void tolak(res, "data_salah", 400, { field: `levels.${p.key}` });
            levelsBaru[p.key] = v;
        }
    }
    // So does an answer given before Mulai: a question deleted afterwards still takes what is typed. A mark of one's own (_lab) does not.
    if (
        levelsBaru ||
        lewat.length ||
        Object.keys(upd.concl ?? {}).length ||
        // Mengajar's own notes and scores (all with an underscore) are written on the form too.
        Object.keys(upd.answers ?? {}).some((k) => !k.startsWith("_") || a.t.ajar)
    )
        upd.form = formDari(a.t);
    const now = new Date();
    // Changing a sheet that is already sent leaves a mark (when, and which sitting), shown to the Penilaian.
    const [ownRow] = a.penguji
        ? await db
              .select()
              .from(recSheet)
              .where(
                  and(
                      eq(recSheet.candidateId, a.kandidat.id),
                      eq(recSheet.stage, stage),
                      eq(recSheet.graderNim, s.nim),
                  ),
              )
              .limit(1)
        : [];
    const [old] = await db
        .select()
        .from(recSheetShared)
        .where(and(eq(recSheetShared.candidateId, a.kandidat.id), eq(recSheetShared.stage, stage)))
        .limit(1);
    const beda = (x: unknown, y: unknown) => JSON.stringify(x) !== JSON.stringify(y);
    // Answers and conclusions arrive as the keys that changed, so each key is compared with the row.
    const kunciBeda = (kirim?: Record<string, string>, ada?: Record<string, string>) =>
        kirim !== undefined && Object.entries(kirim).some(([k, v]) => (ada?.[k] ?? "") !== v);
    const diubah =
        (levelsBaru !== null && Object.entries(levelsBaru).some(([k, v]) => ownRow?.levels?.[k] !== v)) ||
        kunciBeda(upd.answers, old?.answers) ||
        kunciBeda(upd.concl, old?.concl) ||
        lewat.some(([k, v]) => !!old?.skipped.includes(k) !== v) ||
        (["other", "ba", "verdict", "recording"] as const).some((k) => k in upd && beda(upd[k], old?.[k]));
    const [row] = await db
        .insert(recSheetShared)
        .values({
            candidateId: a.kandidat.id,
            stage,
            ...upd,
            version: 1,
            updatedBy: s.nim,
            updatedAt: now,
        })
        .onConflictDoUpdate({
            target: [recSheetShared.candidateId, recSheetShared.stage],
            set: {
                ...upd,
                ...(upd.answers ? { answers: sql`${recSheetShared.answers} || excluded.answers` } : {}),
                ...(upd.concl ? { concl: sql`${recSheetShared.concl} || excluded.concl` } : {}),
                ...(upd.skipped
                    ? {
                          skipped: sql`(${recSheetShared.skipped} - ${sql.param(lewat.map(([k]) => k))}::text[]) || excluded.skipped`,
                      }
                    : {}),
                // The first Start stays; a second press never moves it.
                ...(upd.startedAt
                    ? {
                          startedAt: sql`coalesce(${recSheetShared.startedAt}, excluded.started_at)`,
                      }
                    : {}),
                ...(upd.form ? { form: sql`coalesce(${recSheetShared.form}, excluded.form)` } : {}),
                version: sql`${recSheetShared.version} + 1`,
                updatedBy: s.nim,
                updatedAt: now,
            },
            // In the same statement: what arrives after the pair's sheet went in is told so, never lost in silence.
            setWhere: isNull(recSheetShared.sentAt),
        })
        .returning({ version: recSheetShared.version });
    if (!row) return void tolak(res, "terkirim", 409);
    if (levelsBaru) {
        const [mine] = await db
            .select()
            .from(recSheet)
            .where(
                and(eq(recSheet.candidateId, a.kandidat.id), eq(recSheet.stage, stage), eq(recSheet.graderNim, s.nim)),
            )
            .limit(1);
        const lv = { ...(mine?.levels ?? {}), ...levelsBaru };
        await db
            .insert(recSheet)
            .values({ candidateId: a.kandidat.id, stage, graderNim: s.nim, levels: lv, updatedAt: now })
            .onConflictDoUpdate({
                target: [recSheet.candidateId, recSheet.stage, recSheet.graderNim],
                set: { levels: lv, updatedAt: now },
            });
    }
    if (ownRow?.sentAt && diubah)
        await db.update(recSheet).set(tandaiEdit(ownRow, now)).where(eq(recSheet.id, ownRow.id));
    return void res.status(200).json({ ok: true, version: row.version });
}

/**
 * The Tes Tulis and Koding result of the CaAs, for the one interview card that tells it to them: every
 * part with its score and how many answers were right, partly right, wrong and empty, and the Live Coding
 * problems with the tests they passed. No question text. Fetched only when the examiner presses the reveal
 * button, so opening a sheet stays light.
 */
export async function handleTes(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    if (req.query?.stage !== "wawancara") return void tolak(res, "data_salah", 400);
    const a = await bukaAkses(res, s, req.query.stage, req.query?.id, false);
    if (!a) return;
    const tes = await muatRinciTes(getDb(), a.edisiId, a.kandidat.id);
    return void res.status(200).json({
        ok: true,
        tes: tes ? { ...tes, parts: tes.parts.map((p) => ({ ...p, questions: [] })) } : null,
    });
}
