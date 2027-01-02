/**
 * One examiner's sheet and what follows from several: the score, the suggested verdict, the red flag, the notes, and what is
 * still missing before it can be sent.
 */
// ===== Imports =====

import { isObj } from "../../guards.js";
import type { IvFlag, IvFloor, IvParam, IvTag, IvTags, IvTemplate } from "./template.js";

// ===== Types =====

export type Verdict = "lolos" | "ragu" | "cut";

export interface SheetLevels {
    by: string;
    levels: Record<string, number>;
}

interface Suggestion {
    verdict: Verdict;
    /** A red flag was raised (shown even when the score alone already says Ragu-ragu or Fix Cut) */
    flag: boolean;
}

export type Label = (typeof LABELS)[number];

/** What the committee wrote about one CaAs at one stage, beside the sheets. */
export interface Catatan {
    /** Keys of the red notes ticked */
    red: string[];
    /** Keys of the plus points ticked */
    plus: string[];
    /** A label picked by hand; it replaces the automatic one */
    label: Label | null;
    /** Notes by who wrote them: an examiner's NIM, "pjDalam", "pjLuar" or "lain" */
    notes: Record<string, string>;
    /** The conclusion of the committee */
    final: string;
}

interface SheetDraft {
    levels: Record<string, number>;
    concl: Record<string, string>;
    verdict: Verdict | null;
}

/** One examiner's levels, as a read-only view lists them. */
interface ViewSheet {
    kode: string;
    levels: Record<string, number>;
    sentAt: string | null;
}

// ===== Constants =====

const LABELS = ["jago", "perhatian", "banyak", "standar"] as const;

export const CATATAN_EMPTY: Catatan = { red: [], plus: [], label: null, notes: {}, final: "" };

/** The note a person may leave under their own name, and the roles that are not an examiner. */
export const NOTE_ROLES = ["pjDalam", "pjLuar", "lain"] as const;

export const NOTE_MAX = 800;

export const FINAL_MAX = 1500;

/**
 * What the sheet's save endpoint accepts (iv-sheet-save). One text over its limit makes the server refuse the
 * WHOLE autosave, so nothing else on the sheet is saved either; the inputs hold the same limits so that
 * can never be typed. A note or a question is stored as JSON, so its draft keeps room for that.
 */
export const SHEET_TEXT_MAX = 4000;

export const SHEET_CONCL_MAX = 1000;

export const SHEET_DRAFT_MAX = 600;

// ===== Functions =====

/**
 * Weighted level per parameter, out of 100. Parameters not yet set are left out. With floor "min" the lowest
 * level counts as 0 (level 1 of 5 scores 0); with "zero" the score is the weighted level over the top level
 * (level 1 of 5 scores 20), which is the workbook's (sum of weight x level) / 5 x 100.
 */
export function sheetScore(levels: Record<string, number>, params: readonly IvParam[], floor: IvFloor = "min"): number {
    let num = 0;
    let den = 0;
    for (const p of params) {
        const v = levels[p.key];
        if (typeof v !== "number") continue;
        num += floor === "zero" ? (p.weight * v) / p.max : (p.weight * (v - p.min)) / (p.max - p.min);
        den += p.weight;
    }
    return den ? Math.round((100 * num) / den) : 0;
}

/** Every parameter has a level inside its range. */
export const levelsDone = (levels: Record<string, number>, params: readonly IvParam[]): boolean =>
    params.every((p) => {
        const v = levels[p.key];
        return Number.isInteger(v) && v >= p.min && v <= p.max;
    });

export const verdictOf = (mean: number, cut: readonly [number, number]): Verdict =>
    mean >= cut[0] ? "lolos" : mean >= cut[1] ? "ragu" : "cut";

export const meanScore = (
    sheets: readonly SheetLevels[],
    params: readonly IvParam[],
    floor: IvFloor = "min",
): number | null =>
    sheets.length ? sheets.reduce((a, s) => a + sheetScore(s.levels, params, floor), 0) / sheets.length : null;

/** The gap between the highest and lowest examiner, or null with fewer than two sheets. */
export function spreadScore(
    sheets: readonly SheetLevels[],
    params: readonly IvParam[],
    floor: IvFloor = "min",
): number | null {
    if (sheets.length < 2) return null;
    const sc = sheets.map((s) => sheetScore(s.levels, params, floor));
    return Math.max(...sc) - Math.min(...sc);
}

/** Any examiner rated a flagged parameter at or below the limit. False with no rule. */
export function redFlag(sheets: readonly SheetLevels[], flag: IvFlag | null): boolean {
    if (!flag) return false;
    return sheets.some((s) => flag.keys.some((k) => typeof s.levels[k] === "number" && s.levels[k] <= flag.max));
}

/** The suggested verdict: by the mean, but a red flag stops a Fix Lolos at Ragu-ragu. */
export function suggestVerdict(
    mean: number,
    sheets: readonly SheetLevels[],
    t: Pick<IvTemplate, "cut" | "flag">,
): Suggestion {
    const base = verdictOf(mean, t.cut);
    const flag = redFlag(sheets, t.flag);
    return { verdict: base === "lolos" && flag ? "ragu" : base, flag };
}

export const isLabel = (v: unknown): v is Label => typeof v === "string" && (LABELS as readonly string[]).includes(v);

/** The cleaned Catatan from anything stored or sent. Keys the template does not know are dropped. */
export function checkCatatan(v: unknown, tags: IvTags | null): Catatan {
    if (!isObj(v)) return { ...CATATAN_EMPTY, notes: {} };
    const keep = (raw: unknown, allowed: IvTag[] | undefined): string[] => {
        const ok = new Set((allowed ?? []).map((x) => x.key));
        return Array.isArray(raw)
            ? [...new Set(raw.filter((k): k is string => typeof k === "string" && ok.has(k)))]
            : [];
    };
    const notes: Record<string, string> = {};
    if (isObj(v.notes))
        for (const [k, val] of Object.entries(v.notes)) {
            if (!/^[A-Za-z0-9_-]{1,24}$/.test(k) || typeof val !== "string") continue;
            const t = val.trim().slice(0, NOTE_MAX);
            if (t) notes[k] = t;
        }
    return {
        red: keep(v.red, tags?.red),
        plus: keep(v.plus, tags?.plus),
        label: isLabel(v.label) ? v.label : null,
        notes,
        final: typeof v.final === "string" ? v.final.trim().slice(0, FINAL_MAX) : "",
    };
}

/**
 * The label of a CaAs: the one picked by hand if there is one, else Banyak masalah (enough red notes), Jago
 * (enough plus points and no red note), Perlu perhatian (any red note), or Standar.
 */
export function labelOf(c: Pick<Catatan, "red" | "plus" | "label">, tags: Pick<IvTags, "many" | "jago">): Label {
    if (c.label) return c.label;
    if (c.red.length >= tags.many) return "banyak";
    if (c.red.length === 0 && c.plus.length >= tags.jago) return "jago";
    return c.red.length >= 1 ? "perhatian" : "standar";
}

/** What is still missing before a sheet may be sent: a level and a conclusion per parameter, and the verdict. */
export function sheetMissing(d: SheetDraft, params: readonly IvParam[]): string[] {
    const out: string[] = [];
    for (const p of params) {
        const v = d.levels[p.key];
        if (!(Number.isInteger(v) && v >= p.min && v <= p.max)) out.push(`lv-${p.key}`);
        if (!(d.concl[p.key] ?? "").trim()) out.push(`cl-${p.key}`);
    }
    if (!d.verdict) out.push("verdict");
    return out;
}

/**
 * The examiners whose 1 to 5 levels a read-only view (Penilaian, "Lihat lembar") shows: the viewer's own
 * sheet when it has levels, then every other examiner's. A viewer outside the pair has no sheet of their own,
 * so reading only their own levels shows the whole Kesimpulan step empty although the scores are saved.
 */
export function viewSheets(f: {
    meKode: string;
    mine: { levels: Record<string, number>; sentAt: string | null };
    others: readonly ViewSheet[];
}): ViewSheet[] {
    const own = Object.keys(f.mine.levels).length
        ? [{ kode: f.meKode, levels: f.mine.levels, sentAt: f.mine.sentAt }]
        : [];
    return [...own, ...f.others];
}

/** Parameters with a conclusion and a level from every examiner shown: the Kesimpulan step's progress in a read-only view. */
export function viewDone(
    sheets: readonly ViewSheet[],
    concl: Record<string, string>,
    params: readonly IvParam[],
): number {
    if (!sheets.length) return 0;
    return params.filter((p) => (concl[p.key] ?? "").trim() && sheets.every((x) => x.levels[p.key] != null)).length;
}

/** One CaAs in the list of scores, as the server works it out and the page shows it. */
export interface IvScoreLine {
    id: number;
    nim: string;
    nama: string;
    slotId: number | null;
    sheets: { by: string; score: number; editedAt: string | null; edits: number }[];
    expected: number;
    mean: number | null;
    spread: number | null;
    wide: boolean;
    /** A red flag: Attitude or Komitmen rated low, so a Fix Lolos is held at Ragu-ragu */
    flag: boolean;
    verdict: Verdict | null;
    suggested: Verdict | null;
    /** Catatan Khusus: counts and the label they come to (null with no checklist) */
    red: number;
    plus: number;
    label: Label | null;
    case: { kind: string; status: "susulan" | "gugur" | null } | null;
}
