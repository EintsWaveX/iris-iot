/**
 * Penilaian: what every sheet of a stage adds up to, and the committee's notes on a CaAs.
 *
 * GET  iv-nilai?stage=   sheets, mean, spread, verdict (Ketua, Akademik, Admin)
 * GET  iv-catatan?id=    the notes on one CaAs
 * POST iv-catatan-save
 */
// ===== Imports =====

import { and, asc, eq, inArray, ne, or, sql } from "drizzle-orm";
import { getDb, type Db } from "../../../src/lib/db.js";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import {
    checkCatatan,
    crewOf,
    FINAL_MAX,
    formOf,
    isLabel,
    labelOf,
    levelsDone,
    meanScore,
    NOTE_MAX,
    sheetScore,
    spreadScore,
    suggestVerdict,
    type Catatan,
    type Label,
    type LembarStage,
    type IvScoreLine,
} from "../../../src/lib/recruitment/interview/interview.js";
import { recCandidate, recSheet, recSheetShared, recStageResult, type SheetCase } from "../../../src/lib/schema.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { wajibEdisi } from "./data.js";
import {
    bolehNilai,
    kodeMap,
    muatSlotCrew,
    sheetTertutup,
    tahapLembar,
    tahapTerkirim,
    tempatKandidat,
    type Booth,
    type SlotCrew,
} from "./interview-common.js";
import { muatBarisMakeup, muatMakeupCtx, posisiMakeup } from "./makeup-offer.js";
import { anggotaPanitia, muatPelaku } from "./rights.js";
import { muatNilaiCutting } from "./score-data.js";
import { bacaSetting } from "./settings.js";
import { namaPerNim } from "./tubes-teams.js";

// ===== Types =====

interface NilaiBaris extends IvScoreLine {
    /** Mengajar has no score: its sheet is in, or not */
    dikirim?: boolean;
}

type PeranCatatan = "penguji" | "pjDalam" | "pjLuar" | "lain";

// ===== Helpers =====

/**
 * What the case of a sheet comes to once the Susulan is counted: a CaAs who
 * declined it, or let the deadline pass, is Gugur; one who sat it (a sent
 * sheet) no longer carries the case.
 */
function kasusAkhir(info: SheetCase | null, makeup: string, sudahDinilai: boolean): NilaiBaris["case"] {
    if (!info) return null;
    if (info.status !== "susulan") return { kind: info.kind, status: info.status };
    if (makeup === "mundur") return { kind: info.kind, status: "gugur" };
    if (sudahDinilai) return null;
    return { kind: info.kind, status: "susulan" };
}

/**
 * Who sits in no shift (any more) but has a sheet that was sent (or taken back since) or a record: they stay listed. Presentasi is left out,
 * its sheets belong to a team.
 */
async function tanpaKursi(db: Db, edisiId: number, stage: LembarStage, slots: SlotCrew[]): Promise<Booth[]> {
    const duduk = new Set(slots.flatMap((x) => x.booths.map((b) => b.id)));
    const rows = await db
        .select({
            id: recCandidate.id,
            nim: recCandidate.nim,
            kode: recCandidate.kode,
            bio: recCandidate.biodata,
        })
        .from(recCandidate)
        .where(
            and(
                eq(recCandidate.editionId, edisiId),
                ne(recCandidate.status, "withdrawn"),
                or(
                    sql`exists (select 1 from rec_sheet x where x.candidate_id = ${recCandidate}.id and x.stage = ${stage} and (x.sent_at is not null or x.edited_at is not null))`,
                    sql`exists (select 1 from rec_sheet_shared x where x.candidate_id = ${recCandidate}.id and x.stage = ${stage} and x.case_info is not null and x.case_info <> 'null'::jsonb)`,
                ),
            ),
        )
        .orderBy(asc(recCandidate.id));
    const lepas = rows.filter((r) => !duduk.has(r.id));
    const nama = await namaPerNim(
        db,
        lepas.map((r) => r.nim),
    );
    return lepas.map((r) => ({
        id: r.id,
        nim: r.nim,
        kode: r.kode,
        nama: nama.get(r.nim) ?? r.nim,
        kelas: r.bio.kelas,
        pair: [],
    }));
}

/** Every CaAs of the stage with the sent sheets, the mean and the verdict. Used by Penilaian and Cutting. */
export async function muatNilaiTahap(db: Db, edisiId: number, stage: LembarStage): Promise<NilaiBaris[]> {
    const kini = await bacaSetting(db, stage);
    // Who withdrew is owed nothing here, with or without a seat.
    const slots = (await muatSlotCrew(db, edisiId, stage)).map((sl) => ({
        ...sl,
        booths: sl.booths.filter((b) => !b.mundur),
    }));
    const lepas = await tanpaKursi(db, edisiId, stage, slots);
    const kandIds = [...slots.flatMap((x) => x.booths), ...lepas].map((b) => b.id);
    if (!kandIds.length) return [];
    const sheets = await db
        .select()
        .from(recSheet)
        .where(and(inArray(recSheet.candidateId, kandIds), eq(recSheet.stage, stage)));
    const shared = await db
        .select()
        .from(recSheetShared)
        .where(and(inArray(recSheetShared.candidateId, kandIds), eq(recSheetShared.stage, stage)));
    const kode = await kodeMap(db);
    // Presentasi has no Susulan (no makeup event for the stage, so the context is empty).
    const mkStage = stage as Parameters<typeof muatMakeupCtx>[2];
    const mctx = await muatMakeupCtx(db, edisiId, mkStage);
    const mrows = await muatBarisMakeup(db, mkStage, kandIds);
    const now = new Date();
    const out: NilaiBaris[] = [];
    const duduk: { bth: Booth; sl: SlotCrew | null }[] = [
        ...slots.flatMap((sl) => sl.booths.map((bth) => ({ bth, sl }))),
        ...lepas.map((bth) => ({ bth, sl: null })),
    ];
    for (const { bth, sl } of duduk) {
        const sd = shared.find((r) => r.candidateId === bth.id);
        const t = formOf(kini, sd?.form);
        const masuk = t.ajar ? !!sd?.sentAt : undefined;
        const dikirim = sheets.filter(
            (r) => r.candidateId === bth.id && r.sentAt && (t.ajar || levelsDone(r.levels, t.params)),
        );
        const crew = sl ? crewOf(sl, bth, t) : dikirim.map((r) => r.graderNim);
        const lv = dikirim.map((r) => ({
            by: kode.get(r.graderNim) ?? r.graderNim,
            levels: r.levels,
            editedAt: r.editedAt?.toISOString() ?? null,
            edits: r.editCount,
        }));
        const mean = t.ajar ? null : meanScore(lv, t.params, t.floor);
        const spread = t.ajar ? null : spreadScore(lv, t.params, t.floor);
        const sug = mean === null ? null : suggestVerdict(mean, lv, t);
        const ct = checkCatatan(sd?.catatan, t.tags);
        out.push({
            id: bth.id,
            nim: bth.nim,
            nama: bth.nama,
            slotId: sl?.id ?? null,
            sheets: lv.map((x) => ({
                by: x.by,
                score: sheetScore(x.levels, t.params, t.floor),
                editedAt: x.editedAt,
                edits: x.edits,
            })),
            // The pair that is set counts; one examiner alone is a pair too.
            expected: t.mode === "panel" && sl ? Math.max(crew.length, t.per) : crew.length,
            mean,
            spread,
            wide: spread !== null && spread >= t.wide,
            flag: sug?.flag ?? false,
            verdict: sd?.verdict ?? null,
            suggested: sug?.verdict ?? null,
            red: ct.red.length,
            plus: ct.plus.length,
            label: t.tags ? labelOf(ct, t.tags) : null,
            case: kasusAkhir(
                sd?.caseInfo ?? null,
                posisiMakeup(mctx, mrows.get(bth.id), sl?.startsAt ?? null, now).state,
                masuk ?? mean !== null,
            ),
            ...(masuk !== undefined && { dikirim: masuk }),
        });
    }
    return out;
}

/** The same for the Cutting and what comes after it: Mengajar says nothing before its recap is sent. */
export const muatNilaiCut = async (db: Db, edisiId: number, stage: LembarStage): Promise<NilaiBaris[]> =>
    stage === "mengajar" && !(await tahapTerkirim(db, edisiId, stage)) ? [] : muatNilaiTahap(db, edisiId, stage);

/**
 * A Catatan as the screens read it: the notes as a list (an examiner's NIM shown as their code), and which one is
 * the reader's own. `mijnKey` is the key the reader's own note is kept under.
 */
function tampilCatatan(c: Catatan, kode: Map<string, string>, mijnKey: string) {
    const roles = ["pjDalam", "pjLuar", "lain"];
    return {
        red: c.red,
        plus: c.plus,
        label: c.label,
        final: c.final,
        notes: Object.entries(c.notes).map(([key, text]) => ({
            key,
            who: roles.includes(key) ? key : (kode.get(key) ?? key),
            text,
            mine: key === mijnKey,
        })),
    };
}

/**
 * Who may touch a CaAs's Catatan Khusus: the examiners of the booth, the PJ of its room, any committee member, and
 * the control seats (who may also set the label and the conclusion). Anyone else is refused. The sheet itself stays
 * closed to a PJ; only this note is open to them.
 */
async function bukaCatatan(res: ApiResponse, s: SessionPayload, stageRaw: unknown, idRaw: unknown, tulis: boolean) {
    if (!tahapLembar(stageRaw)) return void tolak(res, "data_salah", 400);
    const id = Number(idRaw);
    if (!Number.isInteger(id) || id <= 0) return void tolak(res, "data_salah", 400);
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    const [k] = await db
        .select({ id: recCandidate.id, nim: recCandidate.nim })
        .from(recCandidate)
        .where(and(eq(recCandidate.id, id), eq(recCandidate.editionId, edisi.id)))
        .limit(1);
    if (!k) return void tolak(res, "kandidat_tidak_ada", 404);
    const t = await bacaSetting(db, stageRaw);
    if (!t.tags) return void tolak(res, "tanpa_catatan", 404);
    const tempat = await tempatKandidat(db, edisi.id, stageRaw, k.id, t);
    const semua = bolehNilai(p);
    let peran: PeranCatatan | null = null;
    if (tempat?.crew.includes(s.nim)) peran = "penguji";
    else if (tempat?.slot.pjIn.includes(s.nim)) peran = "pjDalam";
    else if (tempat?.slot.pjOut.includes(s.nim)) peran = "pjLuar";
    else if (anggotaPanitia(p)) peran = "lain";
    if (!peran && !semua) return void tolak(res, "tanpa_hak", 403);
    if (tulis && !semua) {
        const [hasil] = await db
            .select({ locked: recStageResult.locked })
            .from(recStageResult)
            .where(and(eq(recStageResult.candidateId, k.id), eq(recStageResult.stage, stageRaw)))
            .limit(1);
        if (sheetTertutup(true, !!hasil?.locked)) return void tolak(res, "terkunci", 409);
    }
    const mijnKey = peran === "penguji" ? s.nim : (peran ?? "lain");
    return {
        db,
        t,
        tags: t.tags,
        stage: stageRaw,
        edisiId: edisi.id,
        kandidat: k,
        semua,
        peran,
        mijnKey,
    };
}

// ===== Handlers =====

export async function handleNilai(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const stage = String(req.query?.stage ?? "");
    if (!tahapLembar(stage)) return void tolak(res, "data_salah", 400);
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    const t = await bacaSetting(db, stage);
    const rows = await muatNilaiTahap(db, edisi.id, stage);
    if (!bolehNilai(p)) {
        // Lembarku: an examiner without the Penilaian right sees only the sheets they sent themselves,
        // and which partners have sent too (their levels stay hidden).
        const kode = await kodeMap(db);
        const saya = kode.get(s.nim) ?? s.nim;
        const slots = await muatSlotCrew(db, edisi.id, stage);
        const where = new Map(slots.flatMap((sl) => sl.booths.map((b) => [b.id, sl] as const)));
        const mine = rows.filter((r) => r.sheets.some((x) => x.by === saya));
        return void res.status(200).json({
            ok: true,
            mine: true,
            rows: mine.map((r) => ({
                id: r.id,
                nama: r.nama,
                room: where.get(r.id)?.room ?? null,
                startsAt: where.get(r.id)?.startsAt.toISOString() ?? null,
                score: r.sheets.find((x) => x.by === saya)?.score ?? 0,
                verdict: r.verdict,
                others: r.sheets.filter((x) => x.by !== saya).map((x) => x.by),
            })),
        });
    }
    const perPenguji = new Map<string, { n: number; sum: number }>();
    for (const r of rows)
        for (const x of r.sheets) {
            const c = perPenguji.get(x.by) ?? { n: 0, sum: 0 };
            c.n++;
            c.sum += x.score;
            perPenguji.set(x.by, c);
        }
    const all = rows.map((r) => r.mean).filter((m): m is number => m !== null);
    // What the mockup's Penilaian shows beside the numbers: where and when each CaAs sat, the Tes Tulis total
    // (context only), each examiner's levels with the shared conclusions (the Rincian), and who has not sent yet.
    const slots = await muatSlotCrew(db, edisi.id, stage);
    const kandIds = rows.map((r) => r.id);
    const sheetRows = kandIds.length
        ? await db
              .select()
              .from(recSheet)
              .where(and(inArray(recSheet.candidateId, kandIds), eq(recSheet.stage, stage)))
        : [];
    const sharedRows = kandIds.length
        ? await db
              .select()
              .from(recSheetShared)
              .where(and(inArray(recSheetShared.candidateId, kandIds), eq(recSheetShared.stage, stage)))
        : [];
    const kode = await kodeMap(db);
    const tes = stage === "wawancara" ? (await muatNilaiCutting(db, edisi.id)).byCandidate : null;
    const where = new Map<number, { room: string; startsAt: string; booth: number; crew: string[] }>();
    for (const sl of slots)
        sl.booths.forEach((b, i) =>
            where.set(b.id, {
                room: sl.room,
                startsAt: sl.startsAt.toISOString(),
                booth: i + 1,
                crew: crewOf(sl, b, t).map((n) => kode.get(n) ?? n),
            }),
        );
    const rinci = rows.map((r) => {
        const w = where.get(r.id);
        const sd = sharedRows.find((x) => x.candidateId === r.id);
        const form = formOf(t, sd?.form);
        const sent = sheetRows.filter((x) => x.candidateId === r.id && x.sentAt && levelsDone(x.levels, form.params));
        const byKode = sent.map((x) => ({
            by: kode.get(x.graderNim) ?? x.graderNim,
            levels: x.levels,
            at: x.sentAt ? x.sentAt.toISOString() : null,
            editedAt: x.editedAt ? x.editedAt.toISOString() : null,
            edits: x.editCount,
        }));
        return {
            ...r,
            room: w?.room ?? null,
            startsAt: w?.startsAt ?? null,
            booth: w?.booth ?? null,
            total: tes?.get(r.id)?.total ?? null,
            // Only when it differs from today's template: the Rincian reads the levels by it.
            params: sd?.form && JSON.stringify(sd.form.params) !== JSON.stringify(t.params) ? sd.form.params : null,
            detail: byKode,
            concl: sd?.concl ?? {},
            ba: sd?.ba ?? "",
            ct: t.tags ? tampilCatatan(checkCatatan(sd?.catatan, t.tags), kode, "") : null,
            waiting: (w?.crew ?? []).filter((c) => !byKode.some((x) => x.by === c)),
        };
    });
    return void res.status(200).json({
        ok: true,
        me: kode.get(s.nim) ?? null,
        cut: t.cut,
        wide: t.wide,
        per: t.per,
        flag: t.flag,
        tags: t.tags,
        example: t.params.some((x) => x.example),
        params: t.params,
        levels: t.levels,
        rows: rinci,
        penguji: [...perPenguji.entries()].map(([by, c]) => ({ by, n: c.n, avg: c.sum / c.n })),
        avg: all.length ? all.reduce((a, x) => a + x, 0) / all.length : null,
    });
}

export async function handleCatatan(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const a = await bukaCatatan(res, s, req.query?.stage, req.query?.id, false);
    if (!a) return;
    const [sd] = await a.db
        .select({ catatan: recSheetShared.catatan })
        .from(recSheetShared)
        .where(and(eq(recSheetShared.candidateId, a.kandidat.id), eq(recSheetShared.stage, a.stage)))
        .limit(1);
    const c = checkCatatan(sd?.catatan, a.tags);
    const kode = await kodeMap(a.db);
    const nama = (await namaPerNim(a.db, [a.kandidat.nim])).get(a.kandidat.nim) ?? a.kandidat.nim;
    return void res.status(200).json({
        ok: true,
        nama,
        tags: a.tags,
        catatan: tampilCatatan(c, kode, a.mijnKey),
        auto: labelOf({ ...c, label: null }, a.tags),
        label: labelOf(c, a.tags),
        peran: a.peran,
        semua: a.semua,
        mijnKey: a.mijnKey,
    });
}

/**
 * One change at a time, so two people writing about the same CaAs never overwrite each other: tick (or untick)
 * a red note or plus point, write your own note, and (control seats only) set the label, the conclusion or
 * someone else's note. The row is locked while it is read and written back.
 */
export async function handleCatatanSave(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const a = await bukaCatatan(res, s, b.stage, b.id, true);
    if (!a) return;
    const tick = b.tick as { list?: unknown; key?: unknown; on?: unknown } | undefined;
    if (tick !== undefined) {
        const ok =
            (tick.list === "red" || tick.list === "plus") &&
            typeof tick.key === "string" &&
            typeof tick.on === "boolean" &&
            a.tags[tick.list].some((x) => x.key === tick.key);
        if (!ok) return void tolak(res, "data_salah", 400, { field: "tick" });
    }
    if (b.note !== undefined && (typeof b.note !== "string" || b.note.length > NOTE_MAX))
        return void tolak(res, "data_salah", 400, { field: "note" });
    // Only a control seat writes under another name; everyone else writes under their own.
    if (b.noteKey !== undefined && !a.semua) return void tolak(res, "tanpa_hak", 403);
    const noteKey = typeof b.noteKey === "string" ? b.noteKey : a.mijnKey;
    if (!/^[A-Za-z0-9_-]{1,24}$/.test(noteKey)) return void tolak(res, "data_salah", 400);
    if (b.label !== undefined && b.label !== null && !isLabel(b.label))
        return void tolak(res, "data_salah", 400, { field: "label" });
    if (b.final !== undefined && (typeof b.final !== "string" || b.final.length > FINAL_MAX))
        return void tolak(res, "data_salah", 400, { field: "final" });
    if ((b.label !== undefined || b.final !== undefined) && !a.semua) return void tolak(res, "tanpa_hak", 403);
    const now = new Date();
    const saved = await a.db.transaction(async (tx) => {
        const [row] = await tx
            .select({ catatan: recSheetShared.catatan })
            .from(recSheetShared)
            .where(and(eq(recSheetShared.candidateId, a.kandidat.id), eq(recSheetShared.stage, a.stage)))
            .limit(1)
            .for("update");
        const c = checkCatatan(row?.catatan, a.tags);
        if (tick) {
            const list = tick.list as "red" | "plus";
            const rest = c[list].filter((k) => k !== tick.key);
            c[list] = tick.on ? [...rest, tick.key as string] : rest;
        }
        if (typeof b.note === "string") {
            const text = b.note.trim();
            if (text) c.notes[noteKey] = text;
            else delete c.notes[noteKey];
        }
        if (b.label !== undefined) c.label = b.label as Label | null;
        if (typeof b.final === "string") c.final = b.final.trim();
        const next = checkCatatan(c, a.tags);
        await tx
            .insert(recSheetShared)
            .values({ candidateId: a.kandidat.id, stage: a.stage, catatan: next, updatedAt: now })
            .onConflictDoUpdate({
                target: [recSheetShared.candidateId, recSheetShared.stage],
                set: { catatan: next },
            });
        return next;
    });
    await writeAudit(s.nim, "rec_iv_catatan", {
        stage: a.stage,
        candidateId: a.kandidat.id,
        peran: a.peran,
    });
    const kode = await kodeMap(a.db);
    return void res.status(200).json({
        ok: true,
        catatan: tampilCatatan(saved, kode, a.mijnKey),
        auto: labelOf({ ...saved, label: null }, a.tags),
        label: labelOf(saved, a.tags),
    });
}
