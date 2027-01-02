/**
 * The violations a candidate's page reports, and the warnings it acknowledges.
 *
 * POST test-strike   { id, kinds, at, back?, part? }
 * POST test-warning  the seat has read a pengawas' message
 */
// ===== Imports =====

import { and, eq, isNull, sql } from "drizzle-orm";
import { normalize } from "../../../src/lib/recruitment/exam/room.js";
import { STRIKE_KINDS } from "../../../src/lib/recruitment/exam/seat-lockdown.js";
import { PART_KEYS, type ExamConfig, type PartKey } from "../../../src/lib/recruitment/exam/types.js";
import { strikeWeight } from "../../../src/lib/recruitment/exam/violations.js";
import { recExamSeat, recSeatWarning, recStrike } from "../../../src/lib/schema.js";
import { jsonBody } from "../shared/http.js";
import { antreUjian, muatConfig, sudahMasuk } from "./room-common.js";
import { GANDA_ID } from "./seat-answers.js";
import { num, tolakKursi, type Konteks } from "./seat-common.js";
import { poinKursi } from "./violations.js";

// ===== Types =====

/** What the page is told after a strike: the seat's points in the part and the warning level. */
interface Tally {
    points: number;
    level: number;
    warned: boolean;
    body: {
        points: number;
        level: number;
        cut: number;
        warned: boolean;
        /** The recorded warning's id, so the page can say it saw it */
        warningId: number | null;
    };
}

// ===== Constants =====

const STRIKE_ID_RE = /^[A-Za-z0-9_-]{4,40}$/;

/** The strike kinds a page may report; `ganda` is the API's own */
const KINDS_PAGE: readonly string[] = STRIKE_KINDS.filter((k) => k !== "ganda");

// ===== Helpers =====

/**
 * The seat's counted points in a part from what is stored (forgiven strikes count for nothing) plus
 * the strikes past the cap. When the level has risen past every automatic warning this seat already
 * got in the part, one is recorded, so a level is shown once however many strikes arrive.
 */
async function tallyKursi(
    k: Konteks,
    rules: ExamConfig["violations"],
    part: PartKey,
    overflow: number,
): Promise<Tally> {
    const { db, seat } = k;
    const { points, level, cut } = await poinKursi(db, seat!.id, part, overflow, rules);
    const [prev] = await db
        .select({ level: sql<number>`coalesce(max(${recSeatWarning.level}), 0)::int` })
        .from(recSeatWarning)
        .where(
            and(eq(recSeatWarning.seatId, seat!.id), eq(recSeatWarning.part, part), eq(recSeatWarning.source, "auto")),
        );
    const warned = level > (prev?.level ?? 0);
    let warningId: number | null = null;
    if (warned) {
        const [ins] = await db
            .insert(recSeatWarning)
            .values({
                seatId: seat!.id,
                part,
                source: "auto",
                level,
                points,
                cut,
                text: `Peringatan ${level}: ${points} poin pelanggaran di ${part}`,
            })
            .returning({ id: recSeatWarning.id });
        warningId = ins?.id ?? null;
    }
    return { points, level, warned, body: { points, level, cut, warned, warningId } };
}

// ===== Handlers =====

export async function kejadian(k: Konteks) {
    const { req, res, db, seat, room } = k;
    if (!seat || !room || !sudahMasuk(seat.checkin)) return void tolakKursi(res, "belum_masuk");
    const b = jsonBody(req);
    // A reloaded page ends the kejadian its earlier life left open: the absence ends when the page is back.
    if (b.resume === true) {
        const back = new Date();
        const closed = await db
            .update(recStrike)
            .set({ backAt: back })
            .where(and(eq(recStrike.seatId, seat.id), isNull(recStrike.backAt)))
            .returning({ id: recStrike.id, clientId: recStrike.clientId });
        if (closed.length)
            antreUjian(res, seat.roomId, [
                { j: "pelanggaran", s: seat.id, d: { s: seat.id, resume: true, back: back.getTime() } },
            ]);
        return void res.status(200).json({ ok: true, closed: closed.length });
    }
    const kinds = Array.isArray(b.kinds) ? [...new Set(b.kinds.map(String))] : [];
    if (
        typeof b.id !== "string" ||
        !STRIKE_ID_RE.test(b.id) ||
        // `ganda-...` is the id the API makes for itself (answer); a page cannot name, extend or close one.
        b.id.startsWith(GANDA_ID) ||
        !kinds.length ||
        kinds.length > STRIKE_KINDS.length ||
        !kinds.every((x) => KINDS_PAGE.includes(x))
    )
        return void tolakKursi(res, "data_salah");
    const now = Date.now();
    const at = num(b.at);
    if (at === undefined) return void tolakKursi(res, "data_salah", { field: "at" });
    const state = normalize(room.state, now);
    // Only while the parts run: leaving fullscreen in Persiapan is not a kejadian.
    if (state.stage !== "parts" && state.stage !== "spin") return void res.status(200).json({ ok: true });
    const part: PartKey =
        typeof b.part === "string" && (PART_KEYS as readonly string[]).includes(b.part)
            ? (b.part as PartKey)
            : (state.cur ?? "logika");
    const mulai = Math.min(at, now);
    const balik = num(b.back);
    const back = balik === undefined ? null : Math.min(Math.max(balik, mulai), now);

    // The rules (which kinds count, the cap, the warning levels) are the edition's settings
    const rules = (await muatConfig(db, k.edisiId)).violations;

    const lihat = async () =>
        (
            await db
                .select({ id: recStrike.id, kinds: recStrike.kinds, backAt: recStrike.backAt })
                .from(recStrike)
                .where(and(eq(recStrike.seatId, seat.id), eq(recStrike.clientId, b.id as string)))
                .limit(1)
        )[0];
    let ada = await lihat();
    if (!ada) {
        const [n] = await db
            .select({ n: sql<number>`count(*)::int` })
            .from(recStrike)
            .where(and(eq(recStrike.seatId, seat.id), eq(recStrike.part, part)));
        // Past the cap the records stop but the strike still counts: the overflow goes up
        if ((n?.n ?? 0) >= rules.capPerPart) {
            // Only a strike that would have counted adds to the overflow: a copy attempt (weight 0) is just dropped
            const adds = strikeWeight(kinds, rules) > 0 ? 1 : 0;
            if (adds)
                await db
                    .update(recExamSeat)
                    .set({
                        strikeOverflow: sql`jsonb_set(${recExamSeat.strikeOverflow}, ARRAY[${part}]::text[], to_jsonb(coalesce((${recExamSeat.strikeOverflow}->>${part})::int, 0) + 1), true)`,
                    })
                    .where(eq(recExamSeat.id, seat.id));
            const over = {
                ...seat.strikeOverflow,
                [part]: (seat.strikeOverflow?.[part] ?? 0) + adds,
            };
            const tally = await tallyKursi(k, rules, part, over[part] ?? 0);
            antreUjian(res, seat.roomId, [
                {
                    j: "pelanggaran",
                    s: seat.id,
                    d: { s: seat.id, overflow: true, part, points: tally.points, level: tally.level },
                },
            ]);
            return void res.status(200).json({ ok: true, capped: true, ...tally.body });
        }
        const [baru] = await db
            .insert(recStrike)
            .values({
                seatId: seat.id,
                roomId: seat.roomId,
                part,
                clientId: b.id,
                kinds,
                at: new Date(mulai),
                backAt: back === null ? null : new Date(back),
            })
            .onConflictDoNothing()
            .returning({ id: recStrike.id });
        // Another request of the same page wrote it first: treat this one as an extension of it.
        if (!baru) ada = await lihat();
    }
    let kindsOut = kinds;
    let backOut = back;
    if (ada) {
        // A kejadian only grows: a page can add kinds and set the return once, never take either back.
        kindsOut = [...new Set([...ada.kinds, ...kinds])];
        backOut = ada.backAt ? ada.backAt.getTime() : back;
        await db
            .update(recStrike)
            .set({
                kinds: kindsOut,
                ...(back !== null ? { backAt: sql`coalesce(${recStrike.backAt}, ${new Date(back)})` } : {}),
            })
            .where(eq(recStrike.id, ada.id));
    }
    const tally = await tallyKursi(k, rules, part, seat.strikeOverflow?.[part] ?? 0);
    antreUjian(res, seat.roomId, [
        {
            j: "pelanggaran",
            s: seat.id,
            d: {
                s: seat.id,
                id: b.id,
                kinds: kindsOut,
                at: mulai,
                back: backOut,
                part,
                points: tally.points,
                level: tally.level,
            },
        },
        ...(tally.warned ? [{ j: "kursi" as const, s: seat.id, d: { warn: { part, ...tally.body } } }] : []),
    ]);
    res.status(200).json({ ok: true, ...tally.body });
}

/** `test-warning { id }`: the seat acknowledged a warning, so it stops coming back with the view. */
export async function lihatPeringatan(k: Konteks) {
    const { req, res, db, seat } = k;
    const id = jsonBody(req).id;
    if (typeof id !== "number" || !Number.isInteger(id) || id < 1) return void tolakKursi(res, "data_salah");
    if (!seat) return void tolakKursi(res, "belum_masuk");
    const seen = await db
        .update(recSeatWarning)
        .set({ seenAt: new Date() })
        .where(and(eq(recSeatWarning.id, id), eq(recSeatWarning.seatId, seat.id), isNull(recSeatWarning.seenAt)))
        .returning({ id: recSeatWarning.id });
    res.status(200).json({ ok: true, seen: seen.length });
}
