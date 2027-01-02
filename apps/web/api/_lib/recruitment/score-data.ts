/**
 * The exam's scores as data. Every number is computed on read from the raw answers, the current keys and the current voids
 * (src/lib/recruitment/exam/score-table.ts); Finalkan freezes them into a rec_score_freeze row and the reads follow the
 * freeze until an unfreeze.
 */
// ===== Imports =====

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Db } from "../../../src/lib/db.js";
import { bonusWorth } from "../../../src/lib/recruitment/exam/bonus.js";
import { capsOf, defaultQuestionPoints, penaltyOf, problemWorth } from "../../../src/lib/recruitment/exam/config.js";
import type { FreezeInfo, TesDetail } from "../../../src/lib/recruitment/exam/score-api.js";
import { assemble, type QuestionIn, type SeatIn } from "../../../src/lib/recruitment/exam/score-table.js";
import type { PartKey, Question, Value } from "../../../src/lib/recruitment/exam/types.js";
import { perluKeputusan, seatViolations } from "../../../src/lib/recruitment/exam/violations.js";
import type { Run } from "../../../src/lib/recruitment/livecode/c-problem.js";
import {
    asisten,
    praktikan,
    recAccount,
    recAnswer,
    recCandidate,
    recCProblem,
    recCSubmission,
    recExamSeat,
    recQuestion,
    recScoreFreeze,
    recSeatPenalty,
    recStrike,
    type RecScoreFreezeRow,
} from "../../../src/lib/schema.js";
import { namaKandidat } from "./accounts.js";
import { sapuJudgeMati, sapuKlaim } from "./livecode-judge.js";
import { bacaConfig } from "./room-common.js";

// ===== Constants =====

const KUNCI_NILAI = 7102;

// ===== Functions =====

/** The edition's live freeze, or null while scores are provisional. */
export async function muatBeku(db: Db, edisiId: number): Promise<RecScoreFreezeRow | null> {
    const [r] = await db
        .select()
        .from(recScoreFreeze)
        .where(and(eq(recScoreFreeze.editionId, edisiId), isNull(recScoreFreeze.supersededAt)))
        .limit(1);
    return r ?? null;
}

/** True while Finalkan holds; key fixes and voids ask this before they write. */
export const nilaiBeku = async (db: Db, edisiId: number): Promise<boolean> => (await muatBeku(db, edisiId)) !== null;

/**
 * One transaction that holds the edition's score lock, for every write that
 * must not land on a state Finalkan has just changed: Finalkan itself, a void
 * or unvoid, a Live Coding sheet and a key edit on a dealt question. The lock
 * is taken first and the freeze is read after it, so of two writers racing
 * the later one reads what the earlier one committed (a freeze that appeared
 * after its check can no longer be missed). It is transaction-scoped and
 * keyed by edition, and nothing else waits on it.
 */
export function denganKunciNilai<T>(db: Db, edisiId: number, fn: (tx: Db) => Promise<T>): Promise<T> {
    return db.transaction(async (raw) => {
        const tx = raw as unknown as Db;
        await tx.execute(sql`select pg_advisory_xact_lock(${KUNCI_NILAI}, ${edisiId})`);
        return fn(tx);
    });
}

/** Everything a computation reads, as the pure table wants it. */
async function muatMasukan(db: Db, edisiId: number) {
    // A judge that is gone must not hold the scores (and Finalkan) for ever: let go of the jobs it will never answer.
    await sapuKlaim(db);
    await sapuJudgeMati(db);
    const seatRows = await db
        .select({
            id: recExamSeat.id,
            candidateId: recExamSeat.candidateId,
            roomId: recExamSeat.roomId,
            draw: recExamSeat.draw,
            strikeOverflow: recExamSeat.strikeOverflow,
        })
        .from(recExamSeat)
        .where(and(eq(recExamSeat.editionId, edisiId), eq(recExamSeat.rehearsal, false)));
    const seatIds = seatRows.map((r) => r.id);

    const jawaban = seatIds.length
        ? await db
              .select({ seatId: recAnswer.seatId, q: recAnswer.questionId, value: recAnswer.value })
              .from(recAnswer)
              .where(inArray(recAnswer.seatId, seatIds))
        : [];
    const nilaiPerKursi = new Map<number, Map<number, Value>>();
    for (const a of jawaban) {
        const m = nilaiPerKursi.get(a.seatId) ?? new Map<number, Value>();
        m.set(a.q, a.value);
        nilaiPerKursi.set(a.seatId, m);
    }

    const soal = await db.select().from(recQuestion).where(eq(recQuestion.editionId, edisiId));
    const bank: QuestionIn[] = soal.map((r) => ({
        id: r.id,
        title: r.title,
        lang: r.lang,
        voided: r.voidedAt !== null,
        points: (r.body as { points?: number }).points,
        question: {
            id: r.id,
            part: r.part,
            lang: r.lang,
            format: r.format,
            version: r.version,
            body: r.body,
            answer: r.answer,
        } as Question,
    }));

    const kandidat = seatRows.length
        ? await db
              .select({ id: recCandidate.id, nim: recCandidate.nim, nama: namaKandidat })
              .from(recCandidate)
              .leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))
              .leftJoin(praktikan, eq(praktikan.nim, recCandidate.nim))
              .where(eq(recCandidate.editionId, edisiId))
        : [];
    const peta = new Map(kandidat.map((k) => [k.id, k]));

    // Violations: what the rules suggest per part, and what a pengawas decided about it.
    // A part whose suggested cut is above 0 with no decision is pending; an applied cut comes off the score.
    const config = await bacaConfig(db, edisiId);
    const [pelanggaran, putusan] = seatIds.length
        ? await Promise.all([
              db
                  .select({
                      seatId: recStrike.seatId,
                      part: recStrike.part,
                      kinds: recStrike.kinds,
                      excusedAt: recStrike.excusedAt,
                  })
                  .from(recStrike)
                  .where(inArray(recStrike.seatId, seatIds)),
              db.select().from(recSeatPenalty).where(inArray(recSeatPenalty.seatId, seatIds)),
          ])
        : [[], []];
    const kursi: SeatIn[] = seatRows.map((r) => {
        const sarankan = seatViolations(
            pelanggaran
                .filter((x) => x.seatId === r.id)
                .map((x) => ({ part: x.part, kinds: x.kinds, excused: !!x.excusedAt })),
            r.strikeOverflow ?? {},
            config.violations,
        );
        const applied: Partial<Record<PartKey, number>> = {};
        const milik = putusan.filter((x) => x.seatId === r.id);
        for (const d of milik) if (d.state === "applied" && d.pct > 0) applied[d.part] = d.pct;
        const pending = (Object.keys(sarankan) as PartKey[]).filter((part) =>
            perluKeputusan(
                sarankan[part]?.cut ?? 0,
                milik.find((d) => d.part === part),
            ),
        );
        return {
            seatId: r.id,
            candidateId: r.candidateId,
            roomId: r.roomId,
            nim: peta.get(r.candidateId)?.nim ?? "",
            nama: peta.get(r.candidateId)?.nama ?? "",
            draw: r.draw,
            values: nilaiPerKursi.get(r.id) ?? new Map(),
            ...(pending.length || Object.keys(applied).length ? { penalty: { applied, pending } } : {}),
        };
    });

    // Live Coding in C: the hand each seat was dealt, the Submits the judge finished, and who still waits.
    const tier = new Map(
        (
            await db
                .select({
                    id: recCProblem.id,
                    tier: recCProblem.tier,
                    body: recCProblem.body,
                    title: recCProblem.title,
                })
                .from(recCProblem)
                .where(eq(recCProblem.editionId, edisiId))
        ).map((r) => [r.id, r]),
    );
    const hand = new Map<
        number,
        { problemId: number; points: number; bonus?: boolean; own?: boolean; title?: string }[]
    >();
    for (const r of seatRows) {
        const lc = (r.draw as { livecode?: { problems?: number[]; bonus?: number[] } }).livecode;
        const dealt = lc?.problems;
        if (!dealt?.length) continue;
        const entry = (id: number, bonus: boolean) => {
            const t = tier.get(id);
            return t
                ? [
                      {
                          problemId: id,
                          points: bonus
                              ? bonusWorth(problemWorth(config, t.tier, t.body.points), config.bonus.nilaiPersen)
                              : problemWorth(config, t.tier, t.body.points),
                          ...(bonus ? { bonus } : {}),
                          ...(t.body.points !== undefined ? { own: true } : {}),
                          title: t.title,
                      },
                  ]
                : [];
        };
        hand.set(r.id, [
            ...dealt.flatMap((id) => entry(id, false)),
            ...(lc?.bonus ?? []).flatMap((id) => entry(id, true)),
        ]);
    }
    const runs = new Map<number, (Run & { problemId: number })[]>();
    const waiting = new Set<number>();
    const subs = seatIds.length
        ? await db
              .select({
                  seatId: recCSubmission.seatId,
                  problemId: recCSubmission.problemId,
                  status: recCSubmission.status,
                  passed: recCSubmission.passed,
                  total: recCSubmission.total,
                  at: recCSubmission.requestedAt,
                  auto: recCSubmission.otomatis,
              })
              .from(recCSubmission)
              .where(and(inArray(recCSubmission.seatId, seatIds), eq(recCSubmission.kind, "submit")))
        : [];
    for (const r of subs) {
        if (r.seatId === null) continue;
        if (r.status === "antre" || r.status === "diambil") waiting.add(r.seatId);
        if (r.status === "selesai" && r.passed !== null && r.total) {
            const l = runs.get(r.seatId) ?? [];
            const { problemId, passed, total, auto } = r;
            l.push({ problemId, passed, total, auto, at: r.at.getTime() });
            runs.set(r.seatId, l);
        }
    }
    return { kursi, bank, live: { hand, runs, waiting, penalty: penaltyOf(config) } };
}

/** The scores right now, from the answers and the keys as they stand. */
export async function hitungSekarang(db: Db, edisiId: number) {
    const m = await muatMasukan(db, edisiId);
    const config = await bacaConfig(db, edisiId);
    const caps = capsOf(config);
    return {
        ...assemble(m.kursi, m.bank, m.live, caps, defaultQuestionPoints(config), undefined, config.bonus.nilaiPersen),
        kursi: m.kursi,
    };
}

export const infoBeku = async (db: Db, f: RecScoreFreezeRow): Promise<FreezeInfo> => {
    const [a] = await db.select({ nama: asisten.nama }).from(asisten).where(eq(asisten.nim, f.by)).limit(1);
    return { id: f.id, at: f.at.toISOString(), by: f.by, byName: a?.nama ?? null, note: f.note };
};

/**
 * The totals the Cutting board shows for Tes Tulis, by candidate id: the
 * frozen ones after Finalkan, the provisional ones before. The test total is
 * null while a seat's Live Coding is still waiting for sheets, so a
 * threshold is never drawn over half a score.
 */
export async function muatNilaiCutting(db: Db, edisiId: number) {
    const beku = await muatBeku(db, edisiId);
    const rows = beku ? beku.scores : (await hitungSekarang(db, edisiId)).rows;
    const out = new Map<number, { parts: [number, number, number, number | null]; total: number | null }>();
    for (const r of rows) {
        const tunggu = r.liveFlag === "belum" || r.liveFlag === "rubrik";
        out.set(r.candidateId, {
            parts: [r.parts.logika.score, r.parts.fitb.score, r.parts.kodingan.score, tunggu ? null : r.livecode],
            total: tunggu ? null : r.total,
        });
    }
    return { final: beku !== null, byCandidate: out };
}

/**
 * Everything behind one candidate's Tes Tulis score, for the Cutting drawer: every
 * part with each question's result, and the Live Coding problems. The question lines are worked out
 * from the answers and keys as they stand; after Finalkan the part scores, the Live Coding score and
 * the total are the frozen ones, so the drawer never disagrees with the board. Null when the
 * candidate has no seat (never sat the test). Panitia only: the router asks for an Asisten session.
 */
export async function muatRinciTes(db: Db, edisiId: number, candidateId: number): Promise<TesDetail | null> {
    const m = await muatMasukan(db, edisiId);
    const seat = m.kursi.find((k) => k.candidateId === candidateId);
    if (!seat) return null;
    const config = await bacaConfig(db, edisiId);
    const caps = capsOf(config);
    const a = assemble(
        m.kursi,
        m.bank,
        m.live,
        caps,
        defaultQuestionPoints(config),
        seat.seatId,
        config.bonus.nilaiPersen,
    );
    const beku = await muatBeku(db, edisiId);
    const row = beku ? (beku.scores.find((r) => r.candidateId === candidateId) ?? null) : null;
    const now = a.rows.find((r) => r.seatId === seat.seatId);
    const src = row ?? now;
    if (!src || !a.detail) return null;
    const parts = a.detail.parts.map((p) => {
        const f = src.parts[p.part];
        const { flag: _f, cut: _c, was: _w, ...rest } = p;
        return {
            ...rest,
            score: f.score,
            ...(f.flag ? { flag: f.flag } : {}),
            ...(f.cut !== undefined ? { cut: f.cut, was: f.was } : {}),
        };
    });
    return {
        final: beku !== null,
        seatId: seat.seatId,
        roomId: seat.roomId,
        total: src.total,
        phase1: src.phase1,
        caps,
        parts,
        live: {
            score: src.livecode,
            cap: caps.livecode,
            ...(src.liveFlag ? { flag: src.liveFlag } : {}),
            ...(src.liveCut ? { cut: src.liveCut } : {}),
            problems: a.detail.liveProblems,
        },
        pending: src.penalty?.pending ?? [],
    };
}
