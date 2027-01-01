/**
 * The question bank and the parts config (S3, prompt 09, EXAM-ENGINE 1, 2 and
 * 10.3). Everything here needs the `bank` right (Akademik and the Ketua) except
 * one read a seat may make during its running part: a picture of a question it
 * was dealt (`media`). There are no references: candidates open nothing.
 *
 * GET  exam-config       { config, locked, pools }
 * POST exam-config-save  { config }
 * GET  questions         ?part=&lang=&status=  the list, without bodies
 * GET  question          ?id=  one question with its key and its log
 * POST question-save     { id?, part, lang, format, title, body, answer, status, note? }
 * POST question-delete   { id }
 * POST bank-import       { text, dry, note? }  Markdown + YAML (bank-io.ts)
 * GET  bank-export       ?part=  text/markdown
 * POST bank-seed         { }  installs the default bank, skipping what is there
 * POST media-ticket      { mime, size, sha256 }  a relay PUT address for a picture
 * GET  media             ?key=  302 to a 10 minute link
 *
 * The rules (what may change once a question was shown, what a running room
 * freezes) are src/lib/recruitment/bank-rules.ts; this file reads rows and asks.
 */
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../src/lib/auth.js";
import { getDb } from "../../src/lib/db.js";
import type { ApiRequest, ApiResponse } from "./http.js";
import { jsonBody, noStore, pgErrorCode, posInt, tolak } from "./http.js";
import {
    asisten,
    recAnswer,
    recCandidate,
    recExamConfig,
    recCProblem,
    recExamRoom,
    recExamSeat,
    recQuestion,
    recQuestionLog,
    type RecQuestionRow,
} from "../../src/lib/schema.js";
import {
    type ExamConfig,
    type Lang,
    type Phase1Part,
    type Question,
    type SeatDraw,
} from "../../src/lib/recruitment/exam-types.js";
import { validateQuestion } from "../../src/lib/recruitment/formats.js";
import { validateConfig } from "../../src/lib/recruitment/room.js";
import { parseBank, writeBank, type ExportItem, type ImportError } from "../../src/lib/recruitment/bank-io.js";
import {
    canon,
    cleanQuestion,
    isFormat,
    isLang,
    isPart,
    judgeSave,
    langsOf,
    poolCounts,
    MAX_TITLE,
    type QuestionState,
    type StoredState,
} from "../../src/lib/recruitment/bank-rules.js";
import { SEED_MD } from "../../src/lib/recruitment/seed-bank.js";
import {
    bacaMasalah,
    cekMasalah,
    daftarMasalah,
    eksporMasalah,
    hapusMasalah,
    imporMasalah,
    simpanMasalah,
} from "./recruitment-lc-problems.js";
import { SEED_PROBLEMS } from "../../src/lib/recruitment/seed-problems.js";
import { C_LIMITS, repairHiddenTests } from "../../src/lib/recruitment/c-problem.js";
import { BANK_GAMBAR, REK_BANK_RE, kunciBank } from "../../src/lib/tp-r2.js";
import { wajibEdisi, type Db } from "./recruitment-data.js";
import { bacaSetting, tulisSetting } from "./recruitment-settings.js";
import { muatPelaku, wajibHak, type PelakuServer } from "./recruitment-rights.js";
import { muatConfig } from "./recruitment-room.js";
import { denganKunciNilai, nilaiBeku } from "./recruitment-score.js";
import { muatKursiSendiri } from "./recruitment-seat.js";
import { ambil, kepala, simpan, simpanSiap, tiketUnggah, urlBaca } from "./tp-simpan.js";

/** What the handler reaches outside the database, so a test can stand in for it. */
export const dep = {
    simpanSiap,
    kepala,
    simpan,
    ambil,
    tiketUnggah,
    urlBaca,
};

const STATUS: Record<string, number> = {
    tanpa_hak: 403,
    tidak_ada: 404,
    format_salah: 400,
    data_salah: 400,
    bahasa_salah: 400,
    struktur_terkunci: 409,
    perlu_catatan: 400,
    ruang_berjalan: 409,
    sudah_tampil: 409,
    terkunci: 409,
    nilai_final: 409,
    versi_lama: 409,
    sudah_ada: 409,
    gambar_hilang: 400,
    terlalu_besar: 413,
    belum_diatur: 503,
    tidak_aman: 502,
};
const galat = (res: ApiResponse, kode: string, extra: Record<string, unknown> = {}) =>
    tolak(res, kode, STATUS[kode] ?? 400, extra);
const textOf = (v: unknown): string => (Array.isArray(v) ? String(v[0] ?? "") : String(v ?? ""));

/* ---------------------------------------------------------------- entry */

export async function handleBank(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const aksi = String(req.query.aksi ?? "");
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const asistenSesi = s.role === "asisten";
    const p = asistenSesi ? await muatPelaku(db, edisi.id, s.nim) : null;

    // The one read a seat may make during its running part.
    if (aksi === "media") return media(req, res, db, edisi.id, s, p);

    if (!asistenSesi) return galat(res, "tanpa_hak");
    if (!wajibHak(res, p, "bank")) return;
    noStore(res);
    const k: Konteks = { req, res, db, edisiId: edisi.id, nim: s.nim, p: p! };
    switch (aksi) {
        case "exam-config":
            return bacaConfig(k);
        case "exam-config-save":
            return simpanConfig(k);
        case "questions":
            return daftarSoal(k);
        case "question":
            return bacaSoal(k);
        case "question-save":
            return simpanSoal(k);
        case "question-delete":
            return hapusSoal(k);
        case "problems":
            return daftarMasalah(k);
        case "problem":
            return bacaMasalah(k);
        case "problem-save":
            return simpanMasalah(k);
        case "problem-check":
            return cekMasalah(k);
        case "problem-delete":
            return hapusMasalah(k);
        case "problem-import":
            return imporMasalah(k);
        case "problem-export":
            return eksporMasalah(k);
        case "bank-import":
            return impor(k);
        case "bank-export":
            return ekspor(k);
        case "bank-seed":
            return pasangBawaan(k);
        case "media-ticket":
            return tiketGambar(k);
    }
    return galat(res, "aksi_tak_dikenal");
}

interface Konteks {
    req: ApiRequest;
    res: ApiResponse;
    db: Db;
    edisiId: number;
    nim: string;
    p: PelakuServer;
}

/* -------------------------------------------------------------- helpers */

/** A real room of the edition is in persiapan, a part or the spins (1.4). */
export async function ruangBerjalan(db: Db, edisiId: number): Promise<boolean> {
    const [r] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(recExamRoom)
        .where(
            and(
                eq(recExamRoom.editionId, edisiId),
                eq(recExamRoom.rehearsal, false),
                sql`${recExamRoom.state}->>'stage' in ('prep', 'parts', 'spin')`,
            ),
        );
    return (r?.n ?? 0) > 0;
}

const asQuestion = (r: RecQuestionRow): Question =>
    ({
        id: r.id,
        part: r.part,
        lang: r.lang,
        format: r.format,
        version: r.version,
        body: r.body,
        answer: r.answer,
    }) as Question;

const stateOf = (r: RecQuestionRow): StoredState => ({
    part: r.part,
    lang: r.lang,
    format: r.format,
    title: r.title,
    status: r.status,
    body: r.body,
    answer: r.answer,
    shown: r.shownAt !== null,
    sample: r.sample,
});

function summary(r: RecQuestionRow, seats = 0) {
    return {
        id: r.id,
        part: r.part,
        lang: r.lang,
        format: r.format,
        title: r.title,
        status: r.status,
        sample: r.sample,
        version: r.version,
        shown: r.shownAt !== null,
        /** How many real seats were dealt it (rehearsal rooms do not count) */
        seats,
        voided: r.voidedAt !== null,
        updatedAt: r.updatedAt.toISOString(),
    };
}

/**
 * Every question id a seat was dealt, bonus round included. A seat's draw also
 * holds the Live Coding hand (`problems`, no `items`), so each entry is checked.
 */
function soalDiDraw(draw: SeatDraw): number[] {
    return Object.values(draw).flatMap((d) => {
        const x = d as { items?: { q: number }[]; bonus?: { q: number }[] } | undefined;
        // Live Coding's entry has no `items`, and its `bonus` is a list of problem ids.
        if (!Array.isArray(x?.items)) return [];
        return [...x.items, ...(Array.isArray(x.bonus) ? x.bonus : [])].map((i) => i.q);
    });
}

/** Seats dealt each question, from the draws kept on the seats of real (not rehearsal) rooms. */
async function kursiPerSoal(db: Db, edisiId: number): Promise<Map<number, number>> {
    const r = await db.execute(sql`
    select (it->>'q')::int as q, count(*)::int as n
    from rec_exam_seat s
    join rec_exam_room m on m.id = s.room_id and m.edition_id = ${edisiId} and m.rehearsal = false
    cross join lateral jsonb_each(s.draw) d(part, entry)
    cross join lateral jsonb_array_elements(coalesce(d.entry->'items', '[]'::jsonb)) it
    group by 1`);
    const rows = (Array.isArray(r) ? r : ((r as { rows?: unknown[] } | undefined)?.rows ?? [])) as {
        q: number;
        n: number;
    }[];
    return new Map(rows.map((x) => [Number(x.q), Number(x.n)]));
}

function full(r: RecQuestionRow) {
    return {
        ...summary(r),
        body: r.body,
        answer: r.answer,
        voidNote: r.voidNote,
    };
}

async function muatSemua(db: Db, edisiId: number): Promise<RecQuestionRow[]> {
    return db
        .select()
        .from(recQuestion)
        .where(eq(recQuestion.editionId, edisiId))
        .orderBy(asc(recQuestion.part), asc(recQuestion.lang), asc(recQuestion.id));
}

/* --------------------------------------------------------------- config */

async function bacaConfig(k: Konteks) {
    const config = await muatConfig(k.db, k.edisiId);
    const [row] = await k.db
        .select({ lockedAt: recExamConfig.lockedAt })
        .from(recExamConfig)
        .where(eq(recExamConfig.editionId, k.edisiId))
        .limit(1);
    const rows = await k.db
        .select({
            part: recQuestion.part,
            lang: recQuestion.lang,
            status: recQuestion.status,
            sample: recQuestion.sample,
            voided: sql<boolean>`${recQuestion.voidedAt} is not null`,
        })
        .from(recQuestion)
        .where(eq(recQuestion.editionId, k.edisiId));
    k.res.status(200).json({
        ok: true,
        config,
        locked: row?.lockedAt != null,
        pools: poolCounts(rows, config),
        running: await ruangBerjalan(k.db, k.edisiId),
    });
}

async function simpanConfig(k: Konteks) {
    const b = jsonBody(k.req);
    const next = b.config as ExamConfig | undefined;
    if (!next || typeof next !== "object" || next.v !== 2) return galat(k.res, "format_salah");
    const errors = validateConfig(next);
    if (errors.length) return galat(k.res, "format_salah", { errors });
    await muatConfig(k.db, k.edisiId); // makes the row on the first visit
    const kode = await k.db.transaction(async (raw) => {
        const tx = raw as unknown as Db;
        const [row] = await tx
            .select({ lockedAt: recExamConfig.lockedAt })
            .from(recExamConfig)
            .where(eq(recExamConfig.editionId, k.edisiId))
            .for("update");
        const old = await muatConfig(tx, k.edisiId);
        // `dari` is what the form was opened with: a colleague's newer numbers are not written back over.
        if (b.dari !== undefined && canon(b.dari) !== canon(old)) return "versi_lama";
        // After the first real Start only what does not change anyone's test may change: the budget and
        // how many programs the judge runs at once (EXAM-ENGINE 2).
        const sama = {
            ...next,
            budgetMin: old.budgetMin,
            livecode: { ...next.livecode, workers: old.livecode.workers },
        };
        if (row?.lockedAt && canon(sama) !== canon(old)) return "terkunci";
        await tx
            .update(recExamConfig)
            .set({ config: next, updatedBy: k.nim, updatedAt: new Date() })
            .where(eq(recExamConfig.editionId, k.edisiId));
        // The Cutting's line is on the test's scale: 1,800 of 4,000 becomes 450 of 1,000.
        const cutting = next.total === old.total ? {} : await bacaSetting(tx, "cutting");
        const tes = cutting.tes_tulis;
        if (tes) {
            const minScore = Math.round((tes.minScore * next.total) / old.total);
            await tulisSetting(tx, "cutting", { ...cutting, tes_tulis: { ...tes, minScore } }, k.nim);
        }
        return null;
    });
    if (kode) return galat(k.res, kode);
    await writeAudit(k.nim, "rec_exam_config", { edition: k.edisiId });
    k.res.status(200).json({ ok: true, config: next });
}

/* ------------------------------------------------------------ questions */

async function daftarSoal(k: Konteks) {
    const part = textOf(k.req.query.part);
    const lang = textOf(k.req.query.lang);
    const status = textOf(k.req.query.status);
    const rows = (await muatSemua(k.db, k.edisiId)).filter(
        (r) => (!part || r.part === part) && (!lang || r.lang === lang) && (!status || r.status === status),
    );
    const kursi = await kursiPerSoal(k.db, k.edisiId);
    k.res.status(200).json({
        ok: true,
        questions: rows.map((r) => summary(r, kursi.get(r.id) ?? 0)),
    });
}

async function bacaSoal(k: Konteks) {
    const id = posInt(k.req.query.id);
    if (!id) return galat(k.res, "data_salah");
    const [r] = await k.db
        .select()
        .from(recQuestion)
        .where(and(eq(recQuestion.id, id), eq(recQuestion.editionId, k.edisiId)))
        .limit(1);
    if (!r) return galat(k.res, "tidak_ada");
    const log = await k.db
        .select({
            id: recQuestionLog.id,
            who: recQuestionLog.who,
            nama: asisten.nama,
            kind: recQuestionLog.kind,
            note: recQuestionLog.note,
            at: recQuestionLog.at,
        })
        .from(recQuestionLog)
        .leftJoin(asisten, eq(asisten.nim, recQuestionLog.who))
        .where(eq(recQuestionLog.questionId, id))
        .orderBy(asc(recQuestionLog.at));
    k.res.status(200).json({
        ok: true,
        question: full(r),
        log: log.map((l) => ({ ...l, at: l.at.toISOString() })),
    });
}

interface SoalMasuk {
    id?: number;
    part: Phase1Part;
    lang: Lang;
    format: Question["format"];
    title: string;
    status: "draft" | "ready";
    body: unknown;
    answer: unknown;
    sample?: boolean;
    note?: string;
    /** The version the editor loaded: when it is behind the stored one, someone saved in between */
    baseVersion?: number;
}

type Hasil =
    | {
          ok: true;
          kind: "create" | "save" | "key" | "status" | "same";
          row: RecQuestionRow | null;
          id?: number;
      }
    | { ok: false; kode: string; errors?: unknown };

const bankKey = (edisiId: number, key: string) =>
    REK_BANK_RE.test(key) && key.startsWith(`recruitment/${edisiId}/bank/`);

/** Every rule of a save, then (unless `dry`) the write; one place for question-save and the import. */
async function simpanSatu(
    db: Db,
    edisiId: number,
    nim: string,
    m: SoalMasuk,
    o: { dry: boolean; running: boolean; langs: Record<Phase1Part, Lang[]> },
): Promise<Hasil> {
    if (!isPart(m.part) || !isLang(m.lang) || !isFormat(m.format)) return { ok: false, kode: "format_salah" };
    const title = typeof m.title === "string" ? m.title.trim() : "";
    if (!title || title.length > MAX_TITLE)
        return { ok: false, kode: "format_salah", errors: [{ field: "title", kode: "judul_kosong" }] };
    if (m.status !== "draft" && m.status !== "ready") return { ok: false, kode: "format_salah" };
    const clean = cleanQuestion(m.format, m.body, m.answer);
    if (!clean) return { ok: false, kode: "format_salah" };
    const q = {
        id: m.id ?? 0,
        version: 1,
        part: m.part,
        lang: m.lang,
        format: m.format,
        ...clean,
    } as Question;
    const errors = validateQuestion(q);
    if (errors.length) return { ok: false, kode: "format_salah", errors };
    const images = (clean.body as { images?: { key: string }[] }).images ?? [];
    if (images.some((i) => !bankKey(edisiId, i.key))) return { ok: false, kode: "gambar_hilang" };

    if (images.length && dep.simpanSiap()) {
        for (const i of images) {
            const h = await dep.kepala(i.key).catch(() => ({ ada: false }));
            if (!h.ada) return { ok: false, kode: "gambar_hilang" };
        }
    }

    let old: RecQuestionRow | null = null;
    if (m.id !== undefined) {
        const [r] = await db
            .select()
            .from(recQuestion)
            .where(and(eq(recQuestion.id, m.id), eq(recQuestion.editionId, edisiId)))
            .limit(1);
        if (!r) return { ok: false, kode: "tidak_ada" };
        if (m.baseVersion !== undefined && m.baseVersion !== r.version) return { ok: false, kode: "versi_lama" };
        old = r;
    }
    const next: QuestionState = {
        part: m.part,
        lang: m.lang,
        format: m.format,
        title,
        status: m.status,
        body: clean.body,
        answer: clean.answer,
    };
    const v = judgeSave(old ? stateOf(old) : null, next, {
        roomRunning: o.running,
        note: m.note,
        langs: o.langs,
    });
    if (!v.ok) return v;
    if (o.dry || v.kind === "same") return { ok: true, kind: v.kind, row: old, id: old?.id };

    const now = new Date();
    if (!old) {
        const [row] = await db
            .insert(recQuestion)
            .values({
                editionId: edisiId,
                part: next.part,
                lang: next.lang,
                format: next.format,
                title,
                body: next.body,
                answer: next.answer,
                status: next.status,
                sample: m.sample === true,
                createdBy: nim,
                updatedBy: nim,
                updatedAt: now,
            })
            .returning();
        await db.insert(recQuestionLog).values({
            questionId: row.id,
            who: nim,
            kind: "save",
            before: null,
            after: { title, status: next.status },
            note: m.note ?? null,
            at: now,
        });
        return { ok: true, kind: "create", row, id: row.id };
    }
    // The version guard: of two editors saving the same question, one wins and the other rereads.
    const [row] = await db
        .update(recQuestion)
        .set({
            part: next.part,
            lang: next.lang,
            format: next.format,
            title,
            body: next.body,
            answer: next.answer,
            status: next.status,
            sample: false,
            version: old.version + 1,
            updatedBy: nim,
            updatedAt: now,
        })
        .where(and(eq(recQuestion.id, old.id), eq(recQuestion.version, old.version)))
        .returning();
    if (!row) return { ok: false, kode: "versi_lama" };
    const kind = v.kind === "key" ? "key" : v.kind === "status" ? "status" : "save";
    await db.insert(recQuestionLog).values({
        questionId: old.id,
        who: nim,
        kind,
        before: { title: old.title, status: old.status, body: old.body, answer: old.answer },
        after: { title, status: next.status, body: next.body, answer: next.answer },
        note: m.note?.trim() || null,
        at: now,
    });
    return { ok: true, kind: v.kind, row, id: old.id };
}

async function simpanSoal(k: Konteks) {
    const b = jsonBody(k.req);
    const id = b.id === undefined || b.id === null ? undefined : posInt(b.id);
    if (b.id !== undefined && b.id !== null && !id) return galat(k.res, "data_salah");
    // Finalkan froze the scores: a question that was dealt keeps its key (EXAM-ENGINE 4.3).
    // The freeze is read under the score lock, with the write inside it, so a Finalkan that
    // commits between the two cannot be missed.
    const r = await denganKunciNilai(k.db, k.edisiId, async (tx) => {
        if (id && (await nilaiBeku(tx, k.edisiId))) {
            const [ada] = await tx
                .select({ shownAt: recQuestion.shownAt })
                .from(recQuestion)
                .where(and(eq(recQuestion.id, id), eq(recQuestion.editionId, k.edisiId)))
                .limit(1);
            if (ada?.shownAt) return null;
        }
        const config = await muatConfig(tx, k.edisiId);
        return simpanSatu(
            tx,
            k.edisiId,
            k.nim,
            {
                id: id ?? undefined,
                part: b.part as Phase1Part,
                lang: b.lang as Lang,
                format: b.format as Question["format"],
                title: b.title as string,
                status: b.status as "draft" | "ready",
                body: b.body,
                answer: b.answer,
                note: typeof b.note === "string" ? b.note : undefined,
                baseVersion: typeof b.version === "number" && Number.isInteger(b.version) ? b.version : undefined,
            },
            { dry: false, running: await ruangBerjalan(tx, k.edisiId), langs: langsOf(config) },
        );
    });
    if (r === null) return galat(k.res, "nilai_final");
    if (!r.ok) return galat(k.res, r.kode, r.errors ? { errors: r.errors } : {});
    const row = r.row!;
    k.res.status(200).json({
        ok: true,
        kind: r.kind,
        question: full(row),
    });
}

/**
 * Whether any seat holds the question: an answer row, or a draw that names it.
 * A practice room draws and answers without setting `shownAt` (it never locks a
 * question), but those rows still point at it, and the answer's foreign key
 * would refuse the delete.
 */
async function dipakaiSeat(db: Db, edisiId: number, questionId: number): Promise<boolean> {
    const [jawab] = await db
        .select({ seatId: recAnswer.seatId })
        .from(recAnswer)
        .where(eq(recAnswer.questionId, questionId))
        .limit(1);
    if (jawab) return true;
    const seats = await db
        .select({ draw: recExamSeat.draw })
        .from(recExamSeat)
        .where(eq(recExamSeat.editionId, edisiId));
    return seats.some((x) => soalDiDraw(x.draw).includes(questionId));
}

async function hapusSoal(k: Konteks) {
    const id = posInt(jsonBody(k.req).id);
    if (!id) return galat(k.res, "data_salah");
    const [r] = await k.db
        .select()
        .from(recQuestion)
        .where(and(eq(recQuestion.id, id), eq(recQuestion.editionId, k.edisiId)))
        .limit(1);
    if (!r) return galat(k.res, "tidak_ada");
    if (r.shownAt || (await dipakaiSeat(k.db, k.edisiId, id))) return galat(k.res, "sudah_tampil");
    if (r.status === "ready" && (await ruangBerjalan(k.db, k.edisiId))) return galat(k.res, "ruang_berjalan");
    try {
        await k.db.delete(recQuestion).where(eq(recQuestion.id, id));
    } catch (e) {
        // A seat answered it between the check and the delete: rec_answer holds it.
        if (pgErrorCode(e) === "23503") return galat(k.res, "sudah_tampil");
        throw e;
    }
    await writeAudit(k.nim, "rec_soal_hapus", { id, title: r.title });
    k.res.status(200).json({ ok: true });
}

/* ------------------------------------------------------ import / export */

const MAX_IMPORT = 2_500_000;
const MAX_ITEMS = 400;

interface ItemHasil {
    index: number;
    line: number;
    title: string;
    action: "create" | "update" | "same" | "error";
    id?: number;
    errors: (ImportError & { detail?: string })[];
}

async function impor(k: Konteks) {
    const b = jsonBody(k.req);
    const text = typeof b.text === "string" ? b.text : null;
    if (text === null) return galat(k.res, "data_salah");
    if (text.length > MAX_IMPORT) return galat(k.res, "terlalu_besar");
    const dry = b.dry !== false;
    const note = typeof b.note === "string" ? b.note : undefined;
    const all = await muatSemua(k.db, k.edisiId);
    const byId = new Map(all.map((r) => [r.id, r]));
    const parsed = parseBank(text, {
        stored: (id) => (byId.has(id) ? asQuestion(byId.get(id)!) : undefined),
    });
    if (parsed.length > MAX_ITEMS) return galat(k.res, "terlalu_besar");
    const config = await muatConfig(k.db, k.edisiId);
    const running = await ruangBerjalan(k.db, k.edisiId);
    const langs = langsOf(config);

    const run = async (db: Db) => {
        const out: ItemHasil[] = [];
        for (const it of parsed) {
            const base = { index: it.index, line: it.line, title: it.title };
            if (!it.draft) {
                out.push({ ...base, action: "error", errors: it.errors });
                continue;
            }
            const d = it.draft;
            if (d.id !== undefined && !byId.has(d.id)) {
                out.push({
                    ...base,
                    action: "error",
                    errors: [{ line: it.line, kode: "id_tak_dikenal", field: "id" }],
                });
                continue;
            }
            const r = await simpanSatu(
                db,
                k.edisiId,
                k.nim,
                {
                    id: d.id,
                    part: d.part,
                    lang: d.lang,
                    format: d.format,
                    title: d.title,
                    status: d.status,
                    body: d.body,
                    answer: d.answer,
                    sample: d.sample,
                    note,
                },
                { dry, running, langs },
            );
            if (!r.ok) {
                const errs = Array.isArray(r.errors)
                    ? (r.errors as { field: string; kode: string }[]).map((e) => ({
                          line: it.line,
                          kode: e.kode,
                          field: e.field,
                      }))
                    : [{ line: it.line, kode: r.kode }];
                out.push({ ...base, action: "error", errors: errs });
            } else
                out.push({
                    ...base,
                    action: r.kind === "create" ? "create" : r.kind === "same" ? "same" : "update",
                    id: r.id,
                    errors: [],
                });
        }
        return out;
    };
    // A real import reads the freeze under the score lock, in the transaction it writes in.
    const items = dry
        ? await run(k.db)
        : await denganKunciNilai(k.db, k.edisiId, async (tx) => ((await nilaiBeku(tx, k.edisiId)) ? null : run(tx)));
    if (items === null) return galat(k.res, "nilai_final");
    if (!dry)
        await writeAudit(k.nim, "rec_bank_impor", {
            n: items.filter((i) => i.action !== "error" && i.action !== "same").length,
        });
    k.res.status(200).json({
        ok: true,
        dry,
        items,
        counts: {
            create: items.filter((i) => i.action === "create").length,
            update: items.filter((i) => i.action === "update").length,
            same: items.filter((i) => i.action === "same").length,
            error: items.filter((i) => i.action === "error").length,
        },
    });
}

async function ekspor(k: Konteks) {
    const part = textOf(k.req.query.part);
    if (part && !isPart(part)) return galat(k.res, "data_salah");
    const rows = (await muatSemua(k.db, k.edisiId)).filter((r) => r.voidedAt === null && (!part || r.part === part));
    const items: ExportItem[] = rows.map((r) => ({
        id: r.id,
        part: r.part,
        lang: r.lang,
        format: r.format,
        title: r.title,
        status: r.status,
        sample: r.sample,
        body: r.body,
        answer: r.answer,
    })) as ExportItem[];
    const teks = writeBank(items);
    k.res.setHeader("Content-Type", "text/markdown; charset=utf-8");
    k.res.setHeader("Content-Disposition", `attachment; filename="bank-soal-${part || "semua"}.md"`);
    k.res.status(200);
    k.res.end(teks);
}

/** Installs the default bank; what is already there (same part, language and title, still a seed) is skipped. */
async function pasangBawaan(k: Konteks) {
    const r = await pasangBawaanKe(k.db, k.edisiId, k.nim);
    k.res.status(200).json({ ok: true, ...r });
}

/** The install itself, also used to fill the Mode Latihan edition with the sample bank. */
export async function pasangBawaanKe(db: Db, edisiId: number, nim: string) {
    const k = { db, edisiId, nim };
    const config = await muatConfig(k.db, k.edisiId);
    const have = await muatSemua(k.db, k.edisiId);
    const key = (part: string, lang: string, title: string) => `${part}|${lang}|${title}`;
    const taken = new Set(have.map((r) => key(r.part, r.lang, r.title)));
    const items = parseBank(SEED_MD);
    const running = await ruangBerjalan(k.db, k.edisiId);
    let created = 0;
    let skipped = 0;
    let updated = 0;
    let removed = 0;
    const failed: string[] = [];
    // A default installed earlier that the bank changed or dropped since (5 Nov 2026: the bitwise
    // questions were replaced): while it is still an untouched seed (sample, version 1, never dealt,
    // not voided) it follows the bank; one someone edited keeps their edit. Nothing moves while a
    // real room runs, because a ready question is locked then.
    const untouched = (r: RecQuestionRow) => r.sample && r.version === 1 && r.shownAt === null && r.voidedAt === null;
    const inBank = new Set<string>();
    await k.db.transaction(async (tx) => {
        for (const it of items) {
            const d = it.draft;
            if (!d) {
                failed.push(it.title || `#${it.index}`);
                continue;
            }
            inBank.add(key(d.part, d.lang, d.title));
            if (taken.has(key(d.part, d.lang, d.title))) {
                const old = have.find((r) => key(r.part, r.lang, r.title) === key(d.part, d.lang, d.title));
                const clean = cleanQuestion(d.format, d.body, d.answer);
                if (
                    old &&
                    clean &&
                    !running &&
                    untouched(old) &&
                    (old.format !== d.format ||
                        old.status !== d.status ||
                        canon(old.body) !== canon(clean.body) ||
                        canon(old.answer) !== canon(clean.answer))
                ) {
                    const now = new Date();
                    await tx
                        .update(recQuestion)
                        .set({
                            format: d.format,
                            status: d.status,
                            body: clean.body,
                            answer: clean.answer,
                            updatedBy: nim,
                            updatedAt: now,
                        })
                        .where(and(eq(recQuestion.id, old.id), eq(recQuestion.version, 1)));
                    await tx.insert(recQuestionLog).values({
                        questionId: old.id,
                        who: nim,
                        kind: "save",
                        before: { title: old.title, status: old.status, body: old.body, answer: old.answer },
                        after: { title: d.title, status: d.status, body: clean.body, answer: clean.answer },
                        note: "Soal bawaan diperbarui",
                        at: now,
                    });
                    updated++;
                    continue;
                }
                skipped++;
                continue;
            }
            const r = await simpanSatu(
                tx as unknown as Db,
                k.edisiId,
                k.nim,
                { ...d, id: undefined, sample: true },
                { dry: false, running, langs: langsOf(config) },
            );
            if (r.ok) created++;
            else failed.push(`${d.title}: ${r.kode}`);
        }
        // The untouched defaults the bank no longer has go away (a title that was renamed lands here).
        if (!failed.length && !running) {
            for (const r of have) {
                if (!untouched(r) || inBank.has(key(r.part, r.lang, r.title))) continue;
                if (await dipakaiSeat(tx as unknown as Db, k.edisiId, r.id)) continue;
                await tx.delete(recQuestion).where(eq(recQuestion.id, r.id));
                await writeAudit(nim, "rec_soal_hapus", { id: r.id, title: r.title, bawaan: true });
                removed++;
            }
        }
    });
    // The default Live Coding problems: their expected outputs come from reference solutions
    // built with gcc (scripts/rec-problems.py), so they are installed as already checked.
    const havePr = await k.db.select().from(recCProblem).where(eq(recCProblem.editionId, k.edisiId));
    const takenPr = new Map(havePr.map((r) => [r.title, r]));
    const newPr = SEED_PROBLEMS.filter((p) => !takenPr.has(p.title));
    if (newPr.length)
        await k.db.insert(recCProblem).values(
            newPr.map((p) => ({
                editionId: k.edisiId,
                title: p.title,
                tier: p.tier,
                body: p.body,
                limits: p.limits,
                samples: p.samples,
                tests: p.tests,
                reference: p.reference,
                status: "ready" as const,
                sample: true,
                checkedAt: new Date(),
                checkOk: true,
                createdBy: k.nim,
                updatedBy: k.nim,
            })),
        );
    // A default problem installed earlier whose samples or tests changed (4 Nov 2026: a sample was
    // also a hidden test): refresh it while no real seat has been dealt it. A problem someone
    // edited by hand keeps their edit, since only untouched defaults (version 1) are refreshed.
    let refreshed = 0;
    for (const p of SEED_PROBLEMS) {
        const r = takenPr.get(p.title);
        if (!r || !r.sample || r.shownAt !== null || r.version !== 1) continue;
        const same =
            JSON.stringify([r.tier, r.samples, r.tests, r.body.statement, r.reference]) ===
            JSON.stringify([p.tier, p.samples, p.tests, p.body.statement, p.reference]);
        if (same) continue;
        await k.db
            .update(recCProblem)
            .set({
                tier: p.tier,
                body: p.body,
                limits: p.limits,
                samples: p.samples,
                tests: p.tests,
                reference: p.reference,
                checkedAt: new Date(),
                checkOk: true,
                updatedBy: k.nim,
                updatedAt: new Date(),
            })
            .where(eq(recCProblem.id, r.id));
        refreshed++;
    }
    // A problem, edited by hand or not, whose hidden tests repeat a shown sample (or each other) cannot be
    // checked: validateProblem refuses it ("tes_sama_contoh"). Mend it here (5 Nov 2026): drop the repeats and,
    // when the reference solution is still the default one, fill back up from the default's tests, whose
    // outputs that same reference produced. Problems already dealt to a seat are left alone (their tests are
    // locked). A mended problem gets a new version so an editor open on the old one reloads.
    let mended = 0;
    const seedByTitle = new Map(SEED_PROBLEMS.map((p) => [p.title, p]));
    const nowRows = await k.db.select().from(recCProblem).where(eq(recCProblem.editionId, k.edisiId));
    for (const r of nowRows) {
        if (r.shownAt !== null) continue;
        const seed = seedByTitle.get(r.title);
        const spare = seed && seed.reference === r.reference ? seed.tests : [];
        const fix = repairHiddenTests({ samples: r.samples, tests: r.tests }, spare);
        if (fix.dropped === 0) continue;
        // fewer than the minimum left and nothing to fill with: it needs the Akademik's hands and a new check
        const short = fix.tests.length < C_LIMITS.tests.min;
        await k.db
            .update(recCProblem)
            .set({
                tests: fix.tests,
                ...(short ? { status: "draft" as const, checkOk: null, checkedAt: null } : {}),
                version: r.version + 1,
                updatedBy: nim,
                updatedAt: new Date(),
            })
            .where(and(eq(recCProblem.id, r.id), eq(recCProblem.version, r.version)));
        await writeAudit(nim, "rec_masalah_ubah", {
            id: r.id,
            mended: { dropped: fix.dropped, added: fix.added },
        });
        mended++;
    }
    return { created, skipped, updated, removed, failed, problems: newPr.length, refreshed, mended };
}

/* --------------------------------------------------------------- images */

const MIME_EXT: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/svg+xml": "svg",
};
const GAMBAR_MAKS = 2 * 1024 * 1024;

async function tiketGambar(k: Konteks) {
    const b = jsonBody(k.req);
    const ext = typeof b.mime === "string" ? MIME_EXT[b.mime] : undefined;
    const size = b.size;
    const sha = typeof b.sha256 === "string" ? b.sha256.toLowerCase() : "";
    if (!ext || !(BANK_GAMBAR as readonly string[]).includes(ext)) return galat(k.res, "format_salah");
    if (typeof size !== "number" || !Number.isInteger(size) || size < 8 || !/^[0-9a-f]{64}$/.test(sha))
        return galat(k.res, "data_salah");
    if (size > GAMBAR_MAKS) return galat(k.res, "terlalu_besar");
    if (!dep.simpanSiap()) return galat(k.res, "belum_diatur");
    const key = kunciBank(k.edisiId, sha, ext);
    const ada = await dep.kepala(key).catch(() => ({ ada: false }));
    if (ada.ada) return void k.res.status(200).json({ ok: true, key, sama: true });
    const put = await dep.tiketUnggah({ kunci: key, ukuran: size, sha256: sha, halaman: 1 });
    k.res.status(200).json({ ok: true, key, sama: false, url: put.url });
}

async function media(
    req: ApiRequest,
    res: ApiResponse,
    db: Db,
    edisiId: number,
    s: SessionPayload,
    p: PelakuServer | null,
) {
    const key = textOf(req.query.key);
    if (!bankKey(edisiId, key)) return galat(res, "data_salah");
    let ok = false;
    if (s.role === "asisten") ok = !!p?.hak.bank;
    else ok = await seatPunyaGambar(db, edisiId, s.nim, key);
    if (!ok) return galat(res, "tanpa_hak");
    if (!dep.simpanSiap()) return galat(res, "belum_diatur");
    const ext = key.slice(key.lastIndexOf(".") + 1);
    const mime = Object.entries(MIME_EXT).find(([, e]) => e === ext)?.[0] ?? "application/octet-stream";
    const url = await dep.urlBaca({ kunci: key, nama: `gambar.${ext}`, mime });
    res.setHeader("Location", url);
    res.setHeader("Cache-Control", "private, max-age=300");
    res.status(302);
    res.end();
}

/** A seat may load a picture only while a question that uses it is in its draw. */
async function seatPunyaGambar(db: Db, edisiId: number, nim: string, key: string): Promise<boolean> {
    const [cand] = await db
        .select({ id: recCandidate.id })
        .from(recCandidate)
        .where(and(eq(recCandidate.editionId, edisiId), eq(recCandidate.nim, nim)))
        .limit(1);
    if (!cand) return false;
    const { seat } = await muatKursiSendiri(db, edisiId, cand.id);
    if (!seat) return false;
    const ids = soalDiDraw(seat.draw);
    if (!ids.length) return false;
    const rows = await db
        .select({ body: recQuestion.body })
        .from(recQuestion)
        .where(and(inArray(recQuestion.id, ids), eq(recQuestion.editionId, edisiId)));
    return rows.some((r) => ((r.body as { images?: { key: string }[] }).images ?? []).some((i) => i.key === key));
}
