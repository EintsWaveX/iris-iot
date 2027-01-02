/**
 * Scores, voids and Finalkan. A candidate never reaches any of this: the router asks for an Asisten session and this file
 * asks for a seat on the committee.
 *
 * GET  scores           ?roomId=  { final, rows, rooms, can, blockers }  the Panitia
 * GET  score-stats      per question N, M, p, w and the most picked wrong answer  (bank)
 * POST question-void    { id, note }  takes a question out of every denominator  (bank)
 * POST question-unvoid  { id, note }  (bank)
 * POST score-finalize   { note? }  freezes the scores  (bank)
 * POST score-unfreeze   { note }  brings provisional reads back  (bank)
 *
 * Void, key fixes and the like are refused while frozen (`nilai_final`).
 */
// ===== Imports =====

import { and, eq, isNull } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { capsOf } from "../../../src/lib/recruitment/exam/config.js";
import type {
    FinalBlocker,
    FreezeResponse,
    ScoresResponse,
    StatsResponse,
    VoidResponse,
} from "../../../src/lib/recruitment/exam/score-api.js";
import { bebas } from "../../../src/lib/recruitment/free-mode.js";
import {
    recCandidate,
    recExamRoom,
    recQuestion,
    recQuestionLog,
    recScoreFreeze,
    recSlot,
    recSlotAssignment,
    type RecScoreFreezeRow,
} from "../../../src/lib/schema.js";
import { jsonBody, noStore, posInt, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { wajibEdisi } from "./data.js";
import { anggotaPanitia, muatPelaku, wajibHak, type PelakuServer } from "./rights.js";
import { bacaConfig } from "./room-common.js";
import { denganKunciNilai, hitungSekarang, infoBeku, muatBeku, nilaiBeku } from "./score-data.js";
import type { KonteksMasalah } from "./livecode-problems.js";

// ===== Constants =====

const STATUS: Record<string, number> = {
    tanpa_hak: 403,
    tidak_ada: 404,
    data_salah: 400,
    perlu_catatan: 400,
    nilai_final: 409,
    sudah_final: 409,
    belum_final: 409,
    beku_lain: 409,
    sudah_batal: 409,
    tidak_batal: 409,
    ruang_terbuka: 409,
    ruang_belum_selesai: 409,
    nilai_lc_kurang: 409,
    potongan_menunggu: 409,
    tanpa_kursi: 409,
    slot_tanpa_ruang: 409,
    peserta_tanpa_kursi: 409,
};

const NOTE_MAX = 500;

// ===== Helpers =====

const galat = (res: ApiResponse, kode: string, extra: Record<string, unknown> = {}) =>
    tolak(res, kode, STATUS[kode] ?? 400, extra);

async function halangan(
    db: Db,
    edisiId: number,
    hitung: Awaited<ReturnType<typeof hitungSekarang>>,
): Promise<FinalBlocker[]> {
    // Free mode (Mode Latihan): Finalkan has no preconditions, so it can be tried at any point.
    if (bebas()) return [];
    const out: FinalBlocker[] = [];
    if (hitung.kursi.length === 0) return [{ kode: "tanpa_kursi" }];
    const ruang = await db
        .select({ id: recExamRoom.id, slotId: recExamRoom.slotId, state: recExamRoom.state })
        .from(recExamRoom)
        .where(and(eq(recExamRoom.editionId, edisiId), eq(recExamRoom.rehearsal, false)));
    const adaKursi = new Set(hitung.kursi.map((k) => k.roomId));
    const terbuka = ruang.filter((r) => ["prep", "parts", "spin"].includes(r.state.stage)).length;
    if (terbuka) out.push({ kode: "ruang_terbuka", rooms: terbuka });
    const belum = ruang.filter(
        (r) => adaKursi.has(r.id) && !["prep", "parts", "spin", "finished"].includes(r.state.stage),
    ).length;
    if (belum) out.push({ kode: "ruang_belum_selesai", rooms: belum });
    const lc = hitung.rows.filter((r) => r.liveFlag === "belum" || r.liveFlag === "rubrik").length;
    if (lc) out.push({ kode: "nilai_lc_kurang", seats: lc });
    // A suggested violation cut nobody decided: applied or waived, but not left hanging
    const potongan = hitung.rows.filter((r) => (r.penalty?.pending.length ?? 0) > 0).length;
    if (potongan) out.push({ kode: "potongan_menunggu", seats: potongan });
    // The whole cohort: everyone plotted to a Tes Tulis evening, not only those who got a seat.
    const plotRows = await db
        .select({
            slotId: recSlotAssignment.slotId,
            candidateId: recSlotAssignment.candidateId,
            status: recCandidate.status,
        })
        .from(recSlotAssignment)
        .innerJoin(recSlot, eq(recSlot.id, recSlotAssignment.slotId))
        .innerJoin(recCandidate, eq(recCandidate.id, recSlotAssignment.candidateId))
        .where(and(eq(recSlot.editionId, edisiId), eq(recSlot.stage, "tes_tulis")));
    // Someone who withdrew, or was put out, is no longer waited for.
    const plot = plotRows.filter((x) => x.status !== "withdrawn" && x.status !== "out");
    const tanpaRuang = new Set(plot.map((x) => x.slotId));
    for (const r of ruang) if (r.slotId !== null) tanpaRuang.delete(r.slotId);
    if (tanpaRuang.size) out.push({ kode: "slot_tanpa_ruang", slots: tanpaRuang.size });
    const duduk = new Set(hitung.kursi.map((k) => k.candidateId));
    const tanpaKursi = new Set(plot.filter((x) => !duduk.has(x.candidateId)).map((x) => x.candidateId));
    if (tanpaKursi.size) out.push({ kode: "peserta_tanpa_kursi", candidates: tanpaKursi.size });
    return out;
}

async function bacaNilai(req: ApiRequest, res: ApiResponse, db: Db, edisiId: number, p: PelakuServer) {
    const bank = p.hak.bank || p.penuh;
    const roomQ = req.query.roomId;
    const roomId = roomQ === undefined ? null : posInt(roomQ);
    if (roomQ !== undefined && roomId === null) return galat(res, "data_salah");
    const beku = await muatBeku(db, edisiId);
    const hitung = beku ? null : await hitungSekarang(db, edisiId);
    const semua = beku ? beku.scores : hitung!.rows;
    const rooms = await db
        .select({ id: recExamRoom.id, title: recExamRoom.title })
        .from(recExamRoom)
        .where(and(eq(recExamRoom.editionId, edisiId), eq(recExamRoom.rehearsal, false)));
    const adaKursi = new Set(semua.map((r) => r.roomId));
    const body: ScoresResponse = {
        ok: true,
        final: beku ? await infoBeku(db, beku) : null,
        rows: roomId ? semua.filter((r) => r.roomId === roomId) : semua,
        caps: capsOf(await bacaConfig(db, edisiId)),
        rooms: rooms
            .filter((r) => adaKursi.has(r.id))
            .map((r) => ({ id: r.id, title: r.title }))
            .sort((a, b) => a.id - b.id),
        can: { bank, board: p.hak.board || p.penuh },
        // Only the people who can press Finalkan are told what stops them.
        blockers: bank && hitung ? await halangan(db, edisiId, hitung) : [],
        now: new Date().toISOString(),
    };
    res.status(200).json(body);
}

async function bacaStatistik(k: KonteksMasalah) {
    const beku = await muatBeku(k.db, k.edisiId);
    const hitung = beku ? null : await hitungSekarang(k.db, k.edisiId);
    const rows = beku ? beku.scores : hitung!.rows;
    const started = { logika: 0, fitb: 0, kodingan: 0 };
    for (const r of rows)
        for (const part of Object.keys(started) as (keyof typeof started)[])
            if (r.parts[part].flag !== "absent") started[part]++;
    const body: StatsResponse = {
        ok: true,
        final: beku ? await infoBeku(k.db, beku) : null,
        stats: beku ? beku.stats : hitung!.stats,
        started,
    };
    k.res.status(200).json(body);
}

const catatan = (v: unknown): string | null => {
    const t = typeof v === "string" ? v.trim() : "";
    return t.length > 0 && t.length <= NOTE_MAX ? t : null;
};

async function batalkan(k: KonteksMasalah, batal: boolean) {
    const b = jsonBody(k.req);
    const id = posInt(b.id);
    if (!id) return galat(k.res, "data_salah");
    const note = catatan(b.note);
    if (!note) return galat(k.res, "perlu_catatan");
    const now = new Date();
    const hasil = await denganKunciNilai(k.db, k.edisiId, async (tx) => {
        if (await nilaiBeku(tx, k.edisiId)) return "nilai_final";
        const [r] = await tx
            .select()
            .from(recQuestion)
            .where(and(eq(recQuestion.id, id), eq(recQuestion.editionId, k.edisiId)))
            .limit(1);
        if (!r) return "tidak_ada";
        const sudah = r.voidedAt !== null;
        if (batal && sudah) return "sudah_batal";
        if (!batal && !sudah) return "tidak_batal";
        await tx
            .update(recQuestion)
            .set(
                batal
                    ? { voidedAt: now, voidedBy: k.nim, voidNote: note, updatedAt: now }
                    : { voidedAt: null, voidedBy: null, voidNote: null, updatedAt: now },
            )
            .where(eq(recQuestion.id, id));
        await tx.insert(recQuestionLog).values({
            questionId: id,
            who: k.nim,
            kind: batal ? "void" : "unvoid",
            before: { voided: sudah, note: r.voidNote },
            after: { voided: batal },
            note,
        });
        return r;
    });
    if (typeof hasil === "string") return galat(k.res, hasil);
    await writeAudit(k.nim, batal ? "rec_soal_batal" : "rec_soal_pulih", {
        id,
        title: hasil.title,
        note,
    });
    const body: VoidResponse = {
        ok: true,
        question: { id, voided: batal, voidNote: batal ? note : null },
    };
    k.res.status(200).json(body);
}

async function finalkan(k: KonteksMasalah) {
    const b = jsonBody(k.req);
    const note = b.note === undefined || b.note === null || b.note === "" ? null : catatan(b.note);
    if (b.note !== undefined && b.note !== null && b.note !== "" && !note) return galat(k.res, "data_salah");
    // Paksa Finalkan: freeze although something still stops it. It needs a note (who decided, and why), the
    // blockers it passed are recorded in the audit, and a freeze can be undone with Buka Beku. With no seat
    // at all there is nothing to freeze, so that one is never forced.
    const paksa = b.force === true;
    if (paksa && !note) return galat(k.res, "perlu_catatan");
    let hasil:
        | { kode: string; blockers?: FinalBlocker[] }
        | {
              baris: RecScoreFreezeRow;
              hitung: Awaited<ReturnType<typeof hitungSekarang>>;
              dilewati: FinalBlocker[];
          };
    try {
        // Under the score lock, so a void or a Live Coding sheet cannot land between the numbers and the freeze.
        hasil = await denganKunciNilai(k.db, k.edisiId, async (tx) => {
            if (await nilaiBeku(tx, k.edisiId)) return { kode: "sudah_final" };
            const hitung = await hitungSekarang(tx, k.edisiId);
            const hal = await halangan(tx, k.edisiId, hitung);
            const tegas = hal.filter((x) => !paksa || x.kode === "tanpa_kursi");
            if (tegas.length) return { kode: tegas[0].kode, blockers: hal };
            const [baris] = await tx
                .insert(recScoreFreeze)
                .values({
                    editionId: k.edisiId,
                    by: k.nim,
                    note,
                    scores: hitung.rows,
                    stats: hitung.stats,
                })
                .returning();
            return { baris, hitung, dilewati: hal };
        });
    } catch (e) {
        // The one-live-freeze index: still the last word if a writer slips past the lock.
        if (/rec_score_freeze_hidup|unique|duplicate/i.test(String((e as Error)?.message ?? e)))
            return galat(k.res, "sudah_final");
        throw e;
    }
    if ("kode" in hasil) return galat(k.res, hasil.kode, hasil.blockers ? { blockers: hasil.blockers } : {});
    await writeAudit(k.nim, "rec_nilai_final", {
        edition: k.edisiId,
        seats: hasil.hitung.rows.length,
        note,
        ...(paksa ? { forced: true, blockers: hasil.dilewati } : {}),
    });
    const body: FreezeResponse = { ok: true, freeze: await infoBeku(k.db, hasil.baris) };
    k.res.status(200).json(body);
}

async function bukaBeku(k: KonteksMasalah) {
    const isi = jsonBody(k.req);
    const note = catatan(isi.note);
    if (!note) return galat(k.res, "perlu_catatan");
    const beku = await muatBeku(k.db, k.edisiId);
    if (!beku) return galat(k.res, "belum_final");
    // Asked about a freeze that somebody reopened and replaced meanwhile.
    if (posInt(isi.id) !== beku.id) return galat(k.res, "beku_lain");
    const [ok] = await k.db
        .update(recScoreFreeze)
        .set({ supersededAt: new Date(), supersededBy: k.nim, unfreezeNote: note })
        .where(and(eq(recScoreFreeze.id, beku.id), isNull(recScoreFreeze.supersededAt)))
        .returning({ id: recScoreFreeze.id });
    if (!ok) return galat(k.res, "belum_final");
    await writeAudit(k.nim, "rec_nilai_buka", { freeze: beku.id, note });
    const body: FreezeResponse = { ok: true, freeze: null };
    k.res.status(200).json(body);
}

// ===== Handlers =====

export async function handleScore(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const aksi = String(req.query.aksi ?? "");
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = s.role === "asisten" ? await muatPelaku(db, edisi.id, s.nim) : null;
    // Panitia only: a seat on the committee, or every right. Never a candidate.
    if (!anggotaPanitia(p)) return galat(res, "tanpa_hak");
    noStore(res);
    if (aksi === "scores") return bacaNilai(req, res, db, edisi.id, p!);
    if (!wajibHak(res, p, "bank")) return;
    const k: KonteksMasalah = { req, res, db, edisiId: edisi.id, nim: s.nim };
    switch (aksi) {
        case "score-stats":
            return bacaStatistik(k);
        case "question-void":
            return batalkan(k, true);
        case "question-unvoid":
            return batalkan(k, false);
        case "score-finalize":
            return finalkan(k);
        case "score-unfreeze":
            return bukaBeku(k);
    }
    return galat(res, "aksi_tak_dikenal");
}
