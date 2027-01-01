/**
 * The candidate funnel for Ringkasan: for each stage, how many have reached
 * it, how many are in it now, and how many are through it. Counted from the
 * candidate list the Panitia member may see; withdrawn candidates never count.
 * Pure.
 */
import { addDays } from "./calendar.js";
import { tanggalWib } from "./gates.js";
import { STAGES, type CandidateRow, type StageKey } from "./types.js";

interface FunnelRow {
    stage: StageKey;
    /** Reached this stage or went past it */
    reached: number;
    /** Sitting in this stage now (not cut, not withdrawn) */
    here: number;
    /** Went past it */
    through: number;
    /** Cut in this stage */
    out: number;
}

export function funnelOf(rows: readonly CandidateRow[]): FunnelRow[] {
    const live = rows.filter((c) => c.status !== "withdrawn");
    return STAGES.map((stage, i) => {
        const idx = (c: CandidateRow) => STAGES.indexOf(c.stage);
        const reached = live.filter((c) => idx(c) >= i).length;
        const here = live.filter((c) => idx(c) === i && c.status !== "out").length;
        const out = live.filter((c) => idx(c) === i && c.status === "out").length;
        return { stage, reached, here, through: live.filter((c) => idx(c) > i).length, out };
    });
}

/** The Berkas state of the applicants: how many wait, need a fix, are verified, or were cut there. */
export function berkasCounts(rows: readonly CandidateRow[]) {
    const live = rows.filter((c) => c.status !== "withdrawn");
    const n = (f: (c: CandidateRow) => boolean) => live.filter(f).length;
    const waiting = n((c) => c.status === "applied");
    const fix = n((c) => c.status === "revision");
    const out = n((c) => c.status === "out" && c.stage === "berkas");
    return { total: live.length, waiting, fix, verified: live.length - waiting - fix - out, out };
}

/** Sign-ups per WIB day over the last `n` days, today last. */
export function perHari(rows: readonly CandidateRow[], hariIni: string, n: number): number[] {
    const hari = rows.filter((c) => c.appliedAt).map((c) => tanggalWib(new Date(c.appliedAt)).tanggal);
    return Array.from({ length: n }, (_, i) => {
        const d = addDays(hariIni, i - n + 1);
        return hari.filter((h) => h === d).length;
    });
}
