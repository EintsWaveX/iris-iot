/**
 * The question bank and the parts config. Everything here needs the `bank` right (Akademik and the Ketua) except one read a
 * seat may make during its running part: a picture of a question it was dealt (`media`). There are no references:
 * candidates open nothing.
 *
 * GET  exam-config       { config, locked, pools }
 * POST exam-config-save  { config }
 * GET  questions         ?part=&lang=&status=  the list, without bodies
 * GET  question          ?id=  one question with its key and its log
 * POST media-ticket      { mime, size, sha256 }  a relay PUT address for a picture
 * GET  media             ?key=  302 to a 10 minute link
 *
 * Saving and deleting a question is bank-save.ts; import, export and the default bank are bank-import.ts. The rules (what
 * may change once a question was shown, what a running room freezes) are src/lib/recruitment/exam/bank-rules.ts.
 */
// ===== Imports =====

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { canon, poolCounts } from "../../../src/lib/recruitment/exam/bank-rules.js";
import { validateConfig } from "../../../src/lib/recruitment/exam/room.js";
import type { ExamConfig } from "../../../src/lib/recruitment/exam/types.js";
import { asisten, recCandidate, recExamConfig, recQuestion, recQuestionLog } from "../../../src/lib/schema.js";
import { BANK_GAMBAR, kunciBank } from "../../../src/lib/tp/r2.js";
import { jsonBody, noStore, posInt, type ApiRequest, type ApiResponse } from "../shared/http.js";
import {
    bankKey,
    dep,
    full,
    galat,
    muatSemua,
    ruangBerjalan,
    soalDiDraw,
    summary,
    textOf,
    type Konteks,
} from "./bank-common.js";
import { ekspor, impor, pasangBawaan } from "./bank-import.js";
import { hapusSoal, simpanSoal } from "./bank-save.js";
import { wajibEdisi } from "./data.js";
import {
    bacaMasalah,
    cekMasalah,
    daftarMasalah,
    eksporMasalah,
    hapusMasalah,
    imporMasalah,
    simpanMasalah,
} from "./livecode-problems.js";
import { muatPelaku, wajibHak, type PelakuServer } from "./rights.js";
import { muatConfig } from "./room-common.js";
import { muatKursiSendiri } from "./seat-common.js";
import { bacaSetting, tulisSetting } from "./settings.js";

// ===== Constants =====

const MIME_EXT: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/svg+xml": "svg",
};

const GAMBAR_MAKS = 2 * 1024 * 1024;

// ===== Helpers =====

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
        // how many programs the judge runs at once.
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

// ===== Handlers =====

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
