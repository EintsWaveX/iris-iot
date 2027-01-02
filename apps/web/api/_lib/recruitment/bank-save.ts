/**
 * Saving and deleting one question.
 *
 * POST question-save    { id?, part, lang, format, title, body, answer, status, note? }
 * POST question-delete  { id }
 */
// ===== Imports =====

import { and, eq } from "drizzle-orm";
import { writeAudit } from "../../../src/lib/auth.js";
import type { Db } from "../../../src/lib/db.js";
import {
    cleanQuestion,
    isFormat,
    isLang,
    isPart,
    judgeSave,
    langsOf,
    MAX_TITLE,
    type QuestionState,
} from "../../../src/lib/recruitment/exam/bank-rules.js";
import { validateQuestion } from "../../../src/lib/recruitment/exam/formats.js";
import type { Lang, Phase1Part, Question } from "../../../src/lib/recruitment/exam/types.js";
import { recAnswer, recExamSeat, recQuestion, recQuestionLog, type RecQuestionRow } from "../../../src/lib/schema.js";
import { jsonBody, pgErrorCode, posInt } from "../shared/http.js";
import { bankKey, dep, full, galat, ruangBerjalan, soalDiDraw, stateOf, type Konteks } from "./bank-common.js";
import { muatConfig } from "./room-common.js";
import { denganKunciNilai, nilaiBeku } from "./score-data.js";

// ===== Types =====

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

// ===== Functions =====

/** Every rule of a save, then (unless `dry`) the write; one place for question-save and the import. */
export async function simpanSatu(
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

export async function simpanSoal(k: Konteks) {
    const b = jsonBody(k.req);
    const id = b.id === undefined || b.id === null ? undefined : posInt(b.id);
    if (b.id !== undefined && b.id !== null && !id) return galat(k.res, "data_salah");
    // Finalkan froze the scores: a question that was dealt keeps its key.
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
export async function dipakaiSeat(db: Db, edisiId: number, questionId: number): Promise<boolean> {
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

export async function hapusSoal(k: Konteks) {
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
