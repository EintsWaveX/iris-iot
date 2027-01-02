/**
 * Dealing a part's questions to a seat, and what the seat sends back.
 *
 * POST test-answer   { part, q, value, rev, tab }
 * POST test-bonus    { part }   ask for the bonus round: the part's other questions, on top of the cap
 * POST test-submit   { part }   Kumpulkan
 */
// ===== Imports =====

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Db } from "../../../src/lib/db.js";
import { bonusQuota, OFFER, type BonusQuote } from "../../../src/lib/recruitment/exam/bonus.js";
import { drawBonus, drawPart, drawSeed, DrawShort } from "../../../src/lib/recruitment/exam/draw.js";
import { checkValue, credit } from "../../../src/lib/recruitment/exam/formats.js";
import { isOne } from "../../../src/lib/recruitment/exam/frac.js";
import { answerOpen, normalize, seatLeft } from "../../../src/lib/recruitment/exam/room.js";
import {
    PHASE1_PARTS,
    type ExamConfig,
    type Phase1Part,
    type Question,
    type SeatDraw,
    type Value,
} from "../../../src/lib/recruitment/exam/types.js";
import {
    recAnswer,
    recExamConfig,
    recExamSeat,
    recQuestion,
    recStrike,
    type RecExamRoomRow,
    type RecExamSeatRow,
} from "../../../src/lib/schema.js";
import { jsonBody } from "../shared/http.js";
import { antreUjian, muatConfig, sudahMasuk } from "./room-common.js";
import { asQuestion } from "./bank-common.js";
import { TAB_RE, tolakKursi, type Konteks } from "./seat-common.js";

// ===== Constants =====

/** A second tab's answer within this long of the last one is a `ganda` kejadian (7) */
const GANDA_MS = 60_000;

/** The prefix of the ids the API gives its own `ganda` kejadian */
export const GANDA_ID = "ganda-";

// ===== Helpers =====

/**
 * Writes the seat's draw for a part once: the statement only writes while that
 * part's key is absent, so two tabs racing end up with the same row (the draw
 * depends on the salt, the seat and the part only, so both compute the same).
 * The first real draw also locks each question's structure (`shown_at`).
 */
export async function tulisDraw(
    db: Db,
    edisiId: number,
    seat: RecExamSeatRow,
    room: RecExamRoomRow,
    part: Phase1Part,
    config: ExamConfig,
    now: number,
): Promise<NonNullable<SeatDraw[Phase1Part]> | null> {
    const [conf] = await db
        .select({ salt: recExamConfig.salt })
        .from(recExamConfig)
        .where(eq(recExamConfig.editionId, edisiId))
        .limit(1);
    if (!conf) return null;
    const pool = await db
        .select()
        .from(recQuestion)
        .where(
            and(
                eq(recQuestion.editionId, edisiId),
                eq(recQuestion.part, part),
                eq(recQuestion.status, "ready"),
                isNull(recQuestion.voidedAt),
            ),
        );
    let items;
    try {
        items = drawPart(await drawSeed(conf.salt, seat.id, part), config.parts[part], pool.map(asQuestion));
    } catch (e) {
        if (e instanceof DrawShort) return null;
        throw e;
    }
    const entry = { at: now, room: seat.roomId, items };
    const [w] = await db
        .update(recExamSeat)
        .set({
            draw: sql`jsonb_set(${recExamSeat.draw}, ARRAY[${part}]::text[], ${JSON.stringify(entry)}::jsonb, true)`,
        })
        .where(and(eq(recExamSeat.id, seat.id), sql`not jsonb_exists(${recExamSeat.draw}, ${part})`))
        .returning({ id: recExamSeat.id });
    if (!w) {
        const [again] = await db
            .select({ draw: recExamSeat.draw })
            .from(recExamSeat)
            .where(eq(recExamSeat.id, seat.id))
            .limit(1);
        return again?.draw[part] ?? null;
    }
    if (!room.rehearsal && items.length)
        await db
            .update(recQuestion)
            .set({ shownAt: new Date(now) })
            .where(
                and(
                    inArray(
                        recQuestion.id,
                        items.map((i) => i.q),
                    ),
                    isNull(recQuestion.shownAt),
                ),
            );
    return entry;
}

/**
 * How many bonus questions this seat gets right now (bonus.ts): its time left in question-lengths,
 * plus the dealt questions it got fully right, minus those it answered wrong, minus those it left
 * blank. Read from its stored answers and the current keys; a voided question is not
 * counted at all.
 */
async function kuotaBonus(
    db: Db,
    seat: RecExamSeatRow,
    part: Phase1Part,
    run: {
        durMs: number;
        extra: Record<string, number>;
        usedMs: number;
        mark: number | null;
        state: string;
    },
    config: ExamConfig,
    rest: number,
    now: number,
): Promise<BonusQuote> {
    const draw = seat.draw[part];
    const ids = (draw?.items ?? []).map((i) => i.q);
    const rows = ids.length ? await db.select().from(recQuestion).where(inArray(recQuestion.id, ids)) : [];
    const by = new Map(rows.map((r) => [r.id, r]));
    const ans = await db
        .select({ q: recAnswer.questionId, value: recAnswer.value })
        .from(recAnswer)
        .where(and(eq(recAnswer.seatId, seat.id), eq(recAnswer.part, part)));
    let correct = 0;
    let wrong = 0;
    for (const a of ans) {
        const r = by.get(a.q);
        if (!r || r.voidedAt !== null || a.value == null) continue;
        if (isOne(credit(asQuestion(r), a.value))) correct++;
        else wrong++;
    }
    // Every dealt question that still counts (it exists and is not voided) and was neither right
    // nor wrong is blank: never answered, or answered with nothing.
    const counted = ids.filter((id) => {
        const r = by.get(id);
        return !!r && r.voidedAt === null;
    }).length;
    const blank = Math.max(0, counted - correct - wrong);
    const plan = config.parts[part];
    return bonusQuota({
        leftMs: seatLeft(run as Parameters<typeof seatLeft>[0], seat.id, now),
        perQuestionMs: (plan.minutes * 60_000) / Math.max(1, plan.shown),
        correct,
        wrong,
        blank,
        rest,
    });
}

/** The seat's row of a draw, with the question, or the error to answer */
async function soalKursi(
    k: Konteks,
    part: Phase1Part,
    q: number,
): Promise<{ question: Question; voided: boolean } | { kode: string }> {
    const { db, seat, room } = k;
    if (!seat || !room || !sudahMasuk(seat.checkin)) return { kode: "belum_masuk" };
    const draw = seat.draw[part];
    if (!draw || ![...draw.items, ...(draw.bonus ?? [])].some((i) => i.q === q)) return { kode: "soal_tak_dikenal" };
    if (draw.room !== seat.roomId) return { kode: "bagian_ruang_lain" };
    const [row] = await db.select().from(recQuestion).where(eq(recQuestion.id, q)).limit(1);
    if (!row) return { kode: "soal_tak_dikenal" };
    return { question: asQuestion(row), voided: row.voidedAt !== null };
}

// ===== Handlers =====

export async function jawab(k: Konteks) {
    const { req, res, db, seat, room } = k;
    const b = jsonBody(req);
    const part = b.part as Phase1Part;
    const q = Number(b.q);
    if (!(PHASE1_PARTS as readonly string[]).includes(part) || !Number.isInteger(q) || q < 1)
        return void tolakKursi(res, "data_salah");
    if (typeof b.tab !== "string" || !TAB_RE.test(b.tab)) return void tolakKursi(res, "data_salah", { field: "tab" });
    if (b.value !== null && (typeof b.value !== "object" || Array.isArray(b.value)))
        return void tolakKursi(res, "nilai_salah");
    const sd = await soalKursi(k, part, q);
    if ("kode" in sd) return void tolakKursi(res, sd.kode);
    if (!seat || !room) return void tolakKursi(res, "belum_masuk");
    if (seat.heldAt) return void tolakKursi(res, "bagian_ditahan");
    const now = Date.now();
    if (seat.done[part] != null) return void tolakKursi(res, "sudah_kumpul");
    if (!answerOpen(room.state, seat.id, part, now)) return void tolakKursi(res, "waktu_habis");
    if (sd.voided) return void tolakKursi(res, "soal_batal");
    // The bonus quote was issued: the dealt questions are final, only bonus questions take answers
    const dr = seat.draw[part];
    if (dr?.lockedAt && dr.items.some((i) => i.q === q)) return void tolakKursi(res, "jawaban_dikunci");
    if (!checkValue(sd.question, b.value)) return void tolakKursi(res, "nilai_salah");

    const value = b.value as Value;
    // The rev this answer was typed on. An older one never replaces what another device left since;
    // the same tab may repeat itself, because the reply to its first try can have been lost.
    const rev = Number.isInteger(b.rev) ? (b.rev as number) : 0;
    const [row] = await db
        .insert(recAnswer)
        .values({ seatId: seat.id, questionId: q, part, value, rev: 1, tab: b.tab, at: new Date(now) })
        .onConflictDoUpdate({
            target: [recAnswer.seatId, recAnswer.questionId],
            set: { value, rev: sql`${recAnswer.rev} + 1`, tab: b.tab, at: new Date(now) },
            setWhere: sql`${recAnswer.rev} <= ${rev} or ${recAnswer.tab} = ${b.tab}`,
        })
        .returning({ rev: recAnswer.rev });
    if (!row) {
        const [ada] = await db
            .select({ value: recAnswer.value, rev: recAnswer.rev })
            .from(recAnswer)
            .where(and(eq(recAnswer.seatId, seat.id), eq(recAnswer.questionId, q)))
            .limit(1);
        return void tolakKursi(res, "basi", { value: ada?.value ?? null, rev: ada?.rev ?? 0 });
    }

    // A second tab or device within a minute of the last write: last write wins, the page is
    // warned and the pengawas sees a `ganda` kejadian.
    const lain = !!seat.tab && seat.tab !== b.tab && !!seat.tabAt && now - seat.tabAt.getTime() < GANDA_MS;
    await db
        .update(recExamSeat)
        .set({ tab: b.tab, tabAt: new Date(now), lastSeenAt: new Date(now) })
        .where(eq(recExamSeat.id, seat.id));
    if (lain) {
        const id = `${GANDA_ID}${b.tab}-${Math.floor(now / GANDA_MS)}`;
        const [ins] = await db
            .insert(recStrike)
            .values({
                seatId: seat.id,
                roomId: seat.roomId,
                part,
                clientId: id,
                kinds: ["ganda"],
                at: new Date(now),
                backAt: new Date(now),
            })
            .onConflictDoNothing()
            .returning({ id: recStrike.id });
        if (ins)
            antreUjian(res, seat.roomId, [
                {
                    j: "pelanggaran",
                    s: seat.id,
                    d: { s: seat.id, id, kinds: ["ganda"], at: now, back: now },
                },
            ]);
    }
    res.status(200).json({ ok: true, rev: row.rev, at: now, ...(lain ? { warn: "tab_lain" } : {}) });
}

/**
 * The bonus round: when a seat is about to hand in and still has `bonusMin` minutes, it may ask
 * for every other question of the part. They are dealt once, kept on the seat, answered like the
 * rest and scored on top of the cap (recruitment/exam/score-table.ts). Refused when the round is off, taken,
 * the part is handed in or over, or too little time is left.
 */
export async function mintaBonus(k: Konteks) {
    const { req, res, db, seat, room, edisiId } = k;
    const b = jsonBody(req);
    const part = b.part as Phase1Part;
    if (!(PHASE1_PARTS as readonly string[]).includes(part)) return void tolakKursi(res, "data_salah");
    if (!seat || !room || !sudahMasuk(seat.checkin)) return void tolakKursi(res, "belum_masuk");
    if (seat.heldAt) return void tolakKursi(res, "bagian_ditahan");
    const draw = seat.draw[part];
    if (!draw) return void tolakKursi(res, "soal_tak_dikenal");
    if (draw.room !== seat.roomId) return void tolakKursi(res, "bagian_ruang_lain");
    const now = Date.now();
    if (seat.done[part] != null) return void tolakKursi(res, "sudah_kumpul");
    const state = normalize(room.state, now);
    const run = state.runs[part];
    if (!run || state.cur !== part || run.state !== "running") return void tolakKursi(res, "waktu_habis");
    if (draw.bonus) return void res.status(200).json({ ok: true });
    const config = await muatConfig(db, edisiId);
    const minLeft = config.parts[part].bonusMin * 60_000;
    if (minLeft <= 0) return void tolakKursi(res, "bonus_mati");
    // Once a quote exists the dealt answers are already locked, so the offer must stay open:
    // refusing it now for lack of time would lock the seat out of both the answers and the bonus.
    if (!draw.quote && seatLeft(run, seat.id, now) < minLeft) return void tolakKursi(res, "bonus_telat");
    const [conf] = await db
        .select({ salt: recExamConfig.salt })
        .from(recExamConfig)
        .where(eq(recExamConfig.editionId, edisiId))
        .limit(1);
    if (!conf) return void tolakKursi(res, "bank_kurang");
    const pool = await db
        .select()
        .from(recQuestion)
        .where(
            and(
                eq(recQuestion.editionId, edisiId),
                eq(recQuestion.part, part),
                eq(recQuestion.status, "ready"),
                isNull(recQuestion.voidedAt),
            ),
        );
    const all = drawBonus(
        await drawSeed(conf.salt, seat.id, part),
        pool.map(asQuestion),
        new Set(draw.items.map((i) => i.q)),
    );
    if (!all.length) return void tolakKursi(res, "bank_kurang");
    // The first request fixes the quote and locks the dealt answers. Showing how many were right and
    // wrong while they could still change would let a seat probe the key: ask, change one answer,
    // ask again. So there is one quote per seat and part, stored, and the answers stop first.
    let quote = draw.quote;
    if (!quote) {
        await db
            .update(recExamSeat)
            .set({
                draw: sql`jsonb_set(${recExamSeat.draw}, ARRAY[${part}, 'lockedAt']::text[], ${String(now)}::jsonb, true)`,
            })
            .where(and(eq(recExamSeat.id, seat.id), sql`not jsonb_exists(${recExamSeat.draw} -> ${part}, 'lockedAt')`));
        const fresh = await kuotaBonus(db, seat, part, run, config, all.length, now);
        const [saved] = await db
            .update(recExamSeat)
            .set({
                draw: sql`jsonb_set(${recExamSeat.draw}, ARRAY[${part}, 'quote']::text[], ${JSON.stringify(fresh)}::jsonb, true)`,
            })
            .where(and(eq(recExamSeat.id, seat.id), sql`not jsonb_exists(${recExamSeat.draw} -> ${part}, 'quote')`))
            .returning({ id: recExamSeat.id });
        if (saved) quote = fresh;
        else {
            // Another tab fixed it first: that one stands
            const [again] = await db
                .select({ draw: recExamSeat.draw })
                .from(recExamSeat)
                .where(eq(recExamSeat.id, seat.id))
                .limit(1);
            quote = again?.draw[part]?.quote ?? fresh;
        }
    }
    if (b.dry === true) return void res.status(200).json({ ok: true, quote: OFFER });
    if (quote.quota < 1) return void tolakKursi(res, "bonus_kosong");
    const items = all.slice(0, Math.min(quote.quota, all.length));
    // Only the first writer wins: two tabs asking at once end with one bonus list
    await db
        .update(recExamSeat)
        .set({
            draw: sql`jsonb_set(jsonb_set(${recExamSeat.draw}, ARRAY[${part}, 'bonus']::text[], ${JSON.stringify(items)}::jsonb, true), ARRAY[${part}, 'bonusAt']::text[], ${String(now)}::jsonb, true)`,
            lastSeenAt: new Date(now),
        })
        .where(and(eq(recExamSeat.id, seat.id), sql`not jsonb_exists(${recExamSeat.draw} -> ${part}, 'bonus')`));
    if (!room.rehearsal)
        await db
            .update(recQuestion)
            .set({ shownAt: new Date(now) })
            .where(
                and(
                    inArray(
                        recQuestion.id,
                        items.map((i) => i.q),
                    ),
                    isNull(recQuestion.shownAt),
                ),
            );
    res.status(200).json({ ok: true });
}

export async function kumpulkan(k: Konteks) {
    const { req, res, db, seat, room } = k;
    const part = jsonBody(req).part as Phase1Part;
    if (!(PHASE1_PARTS as readonly string[]).includes(part)) return void tolakKursi(res, "data_salah");
    if (!seat || !room || !sudahMasuk(seat.checkin)) return void tolakKursi(res, "belum_masuk");
    if (seat.heldAt) return void tolakKursi(res, "bagian_ditahan");
    const draw = seat.draw[part];
    if (!draw) return void tolakKursi(res, "soal_tak_dikenal");
    if (draw.room !== seat.roomId) return void tolakKursi(res, "bagian_ruang_lain");
    const now = Date.now();
    if (seat.done[part] != null) return void res.status(200).json({ ok: true, done: seat.done[part] });
    if (!answerOpen(room.state, seat.id, part, now)) return void tolakKursi(res, "waktu_habis");
    await db
        .update(recExamSeat)
        .set({
            done: sql`jsonb_set(${recExamSeat.done}, ARRAY[${part}]::text[], ${String(now)}::jsonb, true)`,
            lastSeenAt: new Date(now),
        })
        .where(eq(recExamSeat.id, seat.id));
    // Handing the part in ends any absence still open in it: nothing after this is the seat's to answer for
    const closed = await db
        .update(recStrike)
        .set({ backAt: new Date(now) })
        .where(and(eq(recStrike.seatId, seat.id), eq(recStrike.part, part), isNull(recStrike.backAt)))
        .returning({ id: recStrike.id });
    antreUjian(res, seat.roomId, [
        { j: "kursi", s: seat.id, d: { seq: room.state.seq, done: { ...seat.done, [part]: now } } },
        ...(closed.length
            ? [{ j: "pelanggaran" as const, s: seat.id, d: { s: seat.id, resume: true, back: now } }]
            : []),
    ]);
    res.status(200).json({ ok: true, done: now });
}
