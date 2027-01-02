/**
 * The interview sheet is shared by the pair of examiners of a booth, so it is
 * edited from two screens at once. Two rules keep them from overwriting each
 * other (pure, tested in __tests__/recruitment-iv-sync.test.ts):
 *
 * - sending: `sheetDelta` returns only what changed since the last sync, so a
 *   stale copy of a field the other examiner just filled never goes back up;
 * - receiving: `mixSheet` takes the other's value for every field this
 *   examiner has not touched since the last sync, and keeps the typed one.
 */
import type { Verdict } from "./interview";

export interface SheetBase {
    answers: Record<string, string>;
    skipped: string[];
    concl: Record<string, string>;
    other: string;
    verdict: Verdict | null;
    ba: string;
    recording: boolean;
    levels: Record<string, number>;
}

/** The shape of the `iv-sheet` answer that matters here. */
interface SheetSource {
    shared: {
        answers: Record<string, string>;
        skipped: string[];
        concl: Record<string, string>;
        other: string;
        verdict: Verdict | null;
        ba: string;
        recording: boolean;
    } | null;
    mine: { levels: Record<string, number> };
}

/** The sheet as the server holds it (and the examiner's own levels). */
export function baseOf(d: SheetSource | null): SheetBase {
    const s = d?.shared;
    return {
        answers: s?.answers ?? {},
        skipped: s?.skipped ?? [],
        concl: s?.concl ?? {},
        other: s?.other ?? "",
        verdict: s?.verdict ?? null,
        ba: s?.ba ?? "",
        recording: s?.recording ?? false,
        levels: d?.mine.levels ?? {},
    };
}

const sameLevels = (a: Record<string, number>, b: Record<string, number>) =>
    [...Object.keys(a), ...Object.keys(b)].every((k) => a[k] === b[k]);

const diffMap = (cur: Record<string, string>, old: Record<string, string>) =>
    Object.fromEntries(Object.entries(cur).filter(([k, v]) => v !== (old[k] ?? "")));

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * What to send: only the fields (and, for the two maps, the keys) that differ
 * from `old`. `next` is the base once the send succeeds. Null when nothing
 * changed.
 */
export function sheetDelta(
    old: SheetBase,
    cur: SheetBase,
): {
    body: { shared: Record<string, unknown>; levels?: Record<string, number> };
    next: SheetBase;
} | null {
    const shared: Record<string, unknown> = {};
    const next: SheetBase = { ...old };
    const a = diffMap(cur.answers, old.answers);
    if (Object.keys(a).length) {
        shared.answers = a;
        next.answers = { ...old.answers, ...a };
    }
    const c = diffMap(cur.concl, old.concl);
    if (Object.keys(c).length) {
        shared.concl = c;
        next.concl = { ...old.concl, ...c };
    }
    // Mark by mark, like the answers: a whole list would undo the mark the other examiner made meanwhile.
    const skip = [...new Set([...cur.skipped, ...old.skipped])].filter(
        (k) => cur.skipped.includes(k) !== old.skipped.includes(k),
    );
    if (skip.length) {
        shared.skip = Object.fromEntries(skip.map((k) => [k, cur.skipped.includes(k)]));
        next.skipped = cur.skipped;
    }
    if (cur.other !== old.other) {
        shared.other = cur.other;
        next.other = cur.other;
    }
    if (cur.verdict !== old.verdict) {
        shared.verdict = cur.verdict;
        next.verdict = cur.verdict;
    }
    if (cur.ba !== old.ba) {
        shared.ba = cur.ba;
        next.ba = cur.ba;
    }
    if (cur.recording !== old.recording) {
        shared.recording = cur.recording;
        next.recording = cur.recording;
    }
    // Not as text: the database answers the keys in its own order.
    const lvChanged = !sameLevels(cur.levels, old.levels);
    if (lvChanged) next.levels = cur.levels;
    if (!Object.keys(shared).length && !lvChanged) return null;
    return { body: { shared, ...(lvChanged ? { levels: cur.levels } : {}) }, next };
}

function mixMap<V extends string | number>(
    loc: Record<string, V>,
    old: Record<string, V>,
    nu: Record<string, V>,
): { out: Record<string, V>; changed: boolean } {
    const out = { ...loc };
    let changed = false;
    for (const k of new Set([...Object.keys(old), ...Object.keys(nu)])) {
        // Typed here since the last sync: keep it.
        if ((loc[k] ?? "") !== (old[k] ?? "")) continue;
        if ((nu[k] ?? "") !== (loc[k] ?? "")) changed = true;
        if (k in nu) out[k] = nu[k];
        else delete out[k];
    }
    return { out, changed };
}

function mixOne<T>(loc: T, old: T, nu: T): { out: T; changed: boolean } {
    if (!same(loc, old)) return { out: loc, changed: false };
    return { out: nu, changed: !same(nu, loc) };
}

/** The skip marks: one touched here since the last sync stays as it is here, every other follows the server. */
function mixSkip(loc: string[], old: string[], nu: string[]): { out: string[]; changed: boolean } {
    const out = [...new Set([...loc, ...nu])].filter((k) =>
        (loc.includes(k) === old.includes(k) ? nu : loc).includes(k),
    );
    return { out, changed: out.length !== loc.length || out.some((k) => !loc.includes(k)) };
}

/**
 * The screen after the other examiner's save arrives. `loc` is what is on
 * screen, `old` the last sync, `nu` what the server holds now. `changed` is
 * true when something on screen was replaced by the other's value.
 */
export function mixSheet(
    loc: Omit<SheetBase, "levels">,
    old: SheetBase,
    nu: SheetBase,
): { next: Omit<SheetBase, "levels">; changed: boolean } {
    const answers = mixMap(loc.answers, old.answers, nu.answers);
    const concl = mixMap(loc.concl, old.concl, nu.concl);
    const skipped = mixSkip(loc.skipped, old.skipped, nu.skipped);
    const other = mixOne(loc.other, old.other, nu.other);
    const verdict = mixOne(loc.verdict, old.verdict, nu.verdict);
    const ba = mixOne(loc.ba, old.ba, nu.ba);
    const recording = mixOne(loc.recording, old.recording, nu.recording);
    return {
        next: {
            answers: answers.out,
            concl: concl.out,
            skipped: skipped.out,
            other: other.out,
            verdict: verdict.out,
            ba: ba.out,
            recording: recording.out,
        },
        changed: [answers, concl, skipped, other, verdict, ba, recording].some((x) => x.changed),
    };
}

/** mixSheet with the reader's own levels: whatever was not touched here since `old` follows `nu`. */
export function mixAll(loc: SheetBase, old: SheetBase, nu: SheetBase): { next: SheetBase; changed: boolean } {
    const m = mixSheet(loc, old, nu);
    return {
        next: { ...m.next, levels: mixMap(loc.levels, old.levels, nu.levels).out },
        changed: m.changed,
    };
}

/* ------------------------------------------------------------ how fast typing is shared */

/** After a word ends (a space or punctuation), a save goes out this soon. */
export const SAVE_WORD_MS = 250;
/** Otherwise a save waits for this short pause in typing. */
export const SAVE_PAUSE_MS = 450;
/** Typing without a pause still goes out this often, counted from the first unsaved change. */
export const SAVE_MAX_MS = 1000;
/** After a failed save the next try waits this long. */
export const SAVE_RETRY_MS = 4000;
/** The other examiner's change is asked for at most this often. */
export const SYNC_EVERY_MS = 200;

/** Does this text end on a finished word (whitespace or a closing punctuation mark)? */
export const endsWord = (text: string): boolean => /[\s.,;:!?)\]]$/.test(text);

/**
 * How long to wait before the next autosave: soon after a word, a short pause otherwise, never longer than
 * SAVE_MAX_MS since the first change that is still unsaved (`pendingMs`), and a long wait after a failure.
 */
export function saveDelay(wordEnd: boolean, pendingMs: number, failed: boolean): number {
    if (failed) return SAVE_RETRY_MS;
    const wait = wordEnd ? SAVE_WORD_MS : SAVE_PAUSE_MS;
    return Math.max(0, Math.min(wait, SAVE_MAX_MS - pendingMs));
}
