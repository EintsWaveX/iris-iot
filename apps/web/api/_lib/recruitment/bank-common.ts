/**
 * What the question bank's files share: a question's row as the list and the editor see it, and the running room check.
 */
// ===== Imports =====

import { and, asc, eq, sql } from "drizzle-orm";
import type { Db } from "../../../src/lib/db.js";
import type { StoredState } from "../../../src/lib/recruitment/exam/bank-rules.js";
import type { Question, SeatDraw } from "../../../src/lib/recruitment/exam/types.js";
import { recExamRoom, recQuestion, type RecQuestionRow } from "../../../src/lib/schema.js";
import { REK_BANK_RE } from "../../../src/lib/tp/r2.js";
import { tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { ambil, kepala, simpan, simpanSiap, tiketUnggah, urlBaca } from "../tp/storage.js";
import type { PelakuServer } from "./rights.js";

// ===== Types =====

export interface Konteks {
    req: ApiRequest;
    res: ApiResponse;
    db: Db;
    edisiId: number;
    nim: string;
    p: PelakuServer;
}

// ===== Constants =====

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

// ===== Functions =====

export const galat = (res: ApiResponse, kode: string, extra: Record<string, unknown> = {}) =>
    tolak(res, kode, STATUS[kode] ?? 400, extra);

export const textOf = (v: unknown): string => (Array.isArray(v) ? String(v[0] ?? "") : String(v ?? ""));

/** A real room of the edition is in persiapan, a part or the spins. */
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

export const asQuestion = (r: RecQuestionRow): Question =>
    ({
        id: r.id,
        part: r.part,
        lang: r.lang,
        format: r.format,
        version: r.version,
        body: r.body,
        answer: r.answer,
    }) as Question;

export const stateOf = (r: RecQuestionRow): StoredState => ({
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

export function summary(r: RecQuestionRow, seats = 0) {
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
export function soalDiDraw(draw: SeatDraw): number[] {
    return Object.values(draw).flatMap((d) => {
        const x = d as { items?: { q: number }[]; bonus?: { q: number }[] } | undefined;
        // Live Coding's entry has no `items`, and its `bonus` is a list of problem ids.
        if (!Array.isArray(x?.items)) return [];
        return [...x.items, ...(Array.isArray(x.bonus) ? x.bonus : [])].map((i) => i.q);
    });
}

export function full(r: RecQuestionRow) {
    return {
        ...summary(r),
        body: r.body,
        answer: r.answer,
        voidNote: r.voidNote,
    };
}

export async function muatSemua(db: Db, edisiId: number): Promise<RecQuestionRow[]> {
    return db
        .select()
        .from(recQuestion)
        .where(eq(recQuestion.editionId, edisiId))
        .orderBy(asc(recQuestion.part), asc(recQuestion.lang), asc(recQuestion.id));
}

export const bankKey = (edisiId: number, key: string) =>
    REK_BANK_RE.test(key) && key.startsWith(`recruitment/${edisiId}/bank/`);
