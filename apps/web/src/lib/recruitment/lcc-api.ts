/**
 * What a seat sees of Live Coding in C (B7.4): the shape of `GET lcc` and
 * `POST lcc-send`, shared by api/_lib/recruitment-lcc.ts and the runner.
 * Types and pure mappers only, browser safe. Nothing in it can carry a hidden
 * test, an expected output of a hidden test or the reference solution: the
 * server builds these from the problem's public part and the judge's verdicts.
 */
import type { CSample, CProblemText, TestVerdict, Verdict } from "./c-problem.js";
import { NO_PENALTY, livecodeResult, type Penalty } from "./c-problem.js";
import type { Tier } from "./exam-types.js";

export interface LccProblem {
    id: number;
    title: string;
    tier: Tier;
    /** A bonus problem (4 Nov 2026): dealt when the seat asked for the bonus round, scored on top of the cap */
    bonus?: boolean;
    /** What a full pass of this problem is worth */
    points: number;
    text: CProblemText;
    en?: CProblemText;
    samples: CSample[];
    starter: string;
    /** Number of hidden tests, so the candidate sees "7 / 10 test" without seeing a test */
    tests: number;
    limits: { timeMs: number; memKb: number };
}

/** One Run Sample or Submit as the seat sees it. */
export interface LccSub {
    id: number;
    kind: "run" | "submit";
    status: "antre" | "diambil" | "selesai" | "gagal";
    /** Verdict per test, in order; empty while waiting or after a compile error */
    verdicts: Verdict[];
    passed: number | null;
    total: number | null;
    /** The compiler's words, only when it failed */
    compileLog: string | null;
    /** Why the judge could not finish (agen_diam and the like) */
    kode: string | null;
    at: number;
}

/** A problem's state with its points, for the server and the panel: never sent to a seat. */
interface LccProblemStateFull {
    /** The newest Run Sample and the newest Submit, whatever their state */
    run: LccSub | null;
    submit: LccSub | null;
    /**
     * The best finished Submit's tests passed, and what that is worth after the penalty: `fails`
     * failed Submits counted, `lost` percent taken off (c-problem.ts Penalty)
     */
    best: { passed: number; total: number; got: number; fails: number; lost: number } | null;
    /** Where a waiting job stands in the room's queue, counting from 1 */
    position: number | null;
}

/**
 * What a seat gets of a problem (15 Nov 2026): only that a Submit was judged. Never the tests it
 * passed, the points, what a failed Submit cost, or any total: a candidate must never learn their
 * Tes Tulis score, in any form. A Run Sample still shows its sample tests (they are never scored).
 */
export interface LccProblemState extends Omit<LccProblemStateFull, "best"> {
    /** A Submit of this problem was judged */
    sent: boolean;
}

/** The seat's view of the states: the points and the penalty are left out. */
export function stateForSeat(state: Record<number, LccProblemStateFull>): Record<number, LccProblemState> {
    const out: Record<number, LccProblemState> = {};
    for (const [id, s] of Object.entries(state))
        out[Number(id)] = {
            run: s.run,
            submit: s.submit ? { ...s.submit, verdicts: [], passed: null, total: null } : null,
            position: s.position,
            sent: s.best !== null,
        };
    return out;
}

export interface LccBonus {
    /** Problems still left to offer; 0 when there are none or the round was taken */
    count: number;
    taken: boolean;
    /** Time the seat needs left, ms; 0 means the round is off */
    minLeftMs: number;
    /** As in BonusInfo */
    tanya: number;
    nilaiPersen: number;
}

export interface LccSelf {
    /** spin: the hand is shown, work: the editor is open */
    fase: "spin" | "kerja";
    /** During the spin without texts, samples and starters */
    hand: LccProblem[];
    /** The seat's own code as last kept on the server, by problem */
    drafts: Record<number, { code: string; rev: number }>;
    bonus: LccBonus;
    /** The seat pressed Selesai */
    done: boolean;
    state: Record<number, LccProblemState>;
    /** The Live Coding minutes from the exam settings */
    minutes: number;
    /** What a failed Submit costs, from the exam settings, so the page can say so */
    penalty: Penalty;
    /** Code that was never sent goes to the judge at the end of the test */
    autoSubmit: boolean;
    /** False when the PC agent has not said it can judge: a banner, the code is still kept */
    judgeReady: boolean;
    /** Every job waiting or being judged, in all rooms: with a job's `position`, "number 3 of 7" */
    queueTotal: number;
}

export interface LccSendReply {
    id: number;
    replaced: boolean;
}

/* ------------------------------------------------------ the panel's room view */

export interface LccRoomProblem {
    problemId: number;
    title: string;
    points: number;
    got: number;
    passed: number | null;
    total: number | null;
    /** Failed Submits counted and the percent they took off */
    fails: number;
    lost: number;
}

export interface LccRoomSeat {
    seatId: number;
    no: number | null;
    nama: string;
    /** The seat was dealt a hand */
    dealt: boolean;
    problems: LccRoomProblem[];
    /** Points from the best Submit of each problem */
    got: number;
    /** Submits and Run Samples waiting at the judge */
    waiting: number;
    /** Submits the judge never answered */
    macet: number;
    /** The newest thing the seat sent, in ms, or null */
    lastAt: number | null;
    /** Dealt problems with code the CaAs wrote and never sent */
    draf: number;
}

/** `GET lcc-room?id=`: the judge, its queue and every seat's results, for the room's staff. */
export interface LccRoom {
    judgeReady: boolean;
    /** The Judge card: who answers, how fast, with what limits. Null where the lab PC does not say. */
    info: {
        host: string | null;
        gcc: string | null;
        sandbox: string | null;
        workers: number;
        /** Typical time of a judged run (ms), from the last 60 */
        avgMs: number | null;
        timeMs: number | null;
        memKb: number | null;
        /** May change the workers (the bank right) */
        canWorkers: boolean;
    };
    queue: { waiting: number; running: number };
    cap: number;
    /** Submits of this room that no judge answered: they can be judged again */
    macet: number;
    seats: LccRoomSeat[];
}

/* ---------------------------------------------------------------- mapping */

export interface SubRow {
    id: number;
    problemId: number;
    kind: "run" | "submit" | "check";
    status: LccSub["status"];
    passed: number | null;
    total: number | null;
    kode: string | null;
    requestedAt: Date;
    otomatis: boolean;
    outcome: { compile: { ok: boolean; log: string }; verdicts: TestVerdict[] } | null;
}

export function toSub(r: SubRow): LccSub | null {
    if (r.kind === "check") return null;
    return {
        id: r.id,
        kind: r.kind,
        status: r.status,
        verdicts: r.outcome?.verdicts.map((v) => v.v) ?? [],
        passed: r.passed,
        total: r.total,
        compileLog: r.outcome && !r.outcome.compile.ok ? r.outcome.compile.log : null,
        kode: r.kode,
        at: r.requestedAt.getTime(),
    };
}

/**
 * The seat's state for each dealt problem from its submissions (newest
 * first in `rows`), plus the points total. A run or submit still waiting is
 * the newest of its kind; the best Submit is the best FINISHED one.
 */
export function stateOf(
    hand: readonly { id: number; points: number }[],
    rows: readonly SubRow[],
    position: (subId: number) => number | null,
    penalty: Penalty = NO_PENALTY,
): { state: Record<number, LccProblemStateFull>; total: number } {
    const state: Record<number, LccProblemStateFull> = {};
    const live = livecodeResult(
        hand.map((h) => ({
            problemId: h.id,
            points: h.points,
            runs: rows
                .filter((r) => r.kind === "submit" && r.status === "selesai" && r.total && r.passed !== null)
                .filter((r) => r.problemId === h.id)
                .map((r) => ({
                    passed: r.passed ?? 0,
                    total: r.total ?? 0,
                    at: r.requestedAt.getTime(),
                    auto: r.otomatis,
                })),
        })),
        penalty,
    );
    for (const h of hand) {
        const mine = rows.filter((r) => r.problemId === h.id);
        const run = mine.find((r) => r.kind === "run") ?? null;
        const submit = mine.find((r) => r.kind === "submit") ?? null;
        const best = live.problems.find((p) => p.problemId === h.id);
        const waiting = [run, submit].find((r) => r && (r.status === "antre" || r.status === "diambil"));
        state[h.id] = {
            run: run ? toSub(run) : null,
            submit: submit ? toSub(submit) : null,
            best: best?.best
                ? {
                      passed: best.best.passed,
                      total: best.best.total,
                      got: best.got,
                      fails: best.fails,
                      lost: best.lost,
                  }
                : null,
            position: waiting ? position(waiting.id) : null,
        };
    }
    return { state, total: live.total };
}

/** `GET lcc-judge`: the lab PC's judge, for the panel header. */
export interface LccJudge {
    judgeReady: boolean;
    /** Seconds since the judge's newest heartbeat, null when it never reported */
    ageSec: number | null;
    /** Seconds since the judge last finished a job (a Run, a Submit or a check), null when it never did */
    lastJudgedSec: number | null;
}
