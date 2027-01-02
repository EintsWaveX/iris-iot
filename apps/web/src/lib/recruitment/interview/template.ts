/**
 * A sheet's template: parameters with their 1 to 5 levels, question cards, crew size, the minutes and the case rules. A
 * template saved before a field existed keeps working: every newer field has a default that leaves the old behaviour.
 */
// ===== Imports =====

import { both as b } from "../../language.js";
import { isObj, wholeIn } from "../../guards.js";
import type { Ajar } from "./teaching.js";
import { NO_LISTS, WAW_LISTS } from "./template-defaults.js";

// ===== Types =====

export type IvStage = (typeof IV_STAGES)[number];

/** The stages held as an interview, with a sheet per CaAs */
export type LembarStage = Exclude<IvStage, "tubes">;

export interface Bi {
    id: string;
    en: string;
}

export interface IvParam {
    key: string;
    label: Bi;
    /** What to look at, shown under the parameter */
    ind: Bi[];
    /** An example conclusion, shown as the placeholder */
    eg: Bi;
    min: number;
    max: number;
    weight: number;
    /** A placeholder row the Akademik has not replaced yet */
    example?: boolean;
    /** Mengajar: the rubric group this row stands under (`ajar.rubrik`) */
    g?: string;
}

export interface IvQuestion {
    id: string;
    /** Group key, one of the template's groups */
    g: string;
    /** Planned minutes for this card */
    m: number;
    /** The parameter it feeds */
    p: string;
    /** Wajib: never skip. Penting: ask if you can. Bisa dilewati: cut first when time runs short. */
    prio?: IvPrio;
    t: Bi;
    h: Bi | null;
    /** Only asked when this applies to the CaAs */
    only: IvOnly | null;
    /** The card that shows the real test scores */
    reveal?: boolean;
}

export interface IvGroup {
    key: string;
    label: Bi;
    /** Mengajar: how many of its questions a sheet owes */
    aturan?: IvAturan;
    /** Only for the CaAs this applies to */
    only?: IvOnly;
    /** What the examiner should know, above the questions */
    catatan?: Bi;
    /** What to watch for while they teach */
    amati?: Bi[];
    /** The placeholder of the answer */
    contoh?: Bi;
}

/** At least so many, all of them, or watched for while they teach and then all of them. */
type IvAturan = number | "semua" | "diamati";

export type IvPrio = (typeof IV_PRIOS)[number];

export type IvOnly = (typeof IV_ONLY)[number];

/**
 * How a sheet turns levels into a score out of 100. "min": the lowest level is 0 (level 1 of 5 is 0).
 * "zero": the score is the weighted level over the top level, so level 1 of 5 is 20 (the workbook's formula).
 */
export type IvFloor = "min" | "zero";

/** A red flag: a level at or below `max` on any of `keys`, from any examiner, stops a Fix Lolos at Ragu-ragu. */
export interface IvFlag {
    keys: string[];
    max: number;
}

export interface IvTag {
    key: string;
    label: Bi;
}

/** The Catatan Khusus checklists, and how many red notes or plus points name a label. */
export interface IvTags {
    red: IvTag[];
    plus: IvTag[];
    /** This many red notes or more is Banyak masalah */
    many: number;
    /** This many plus points or more, with no red note, is Jago */
    jago: number;
}

/** "booth": the crew splits into pairs, one pair per CaAs. "panel": the whole crew sits every turn. */
type IvMode = "booth" | "panel";

export interface IvTemplate {
    mode: IvMode;
    params: IvParam[];
    levels: Bi[];
    /** Mean at or above the first is Fix Lolos, at or above the second Ragu-ragu, else Fix Cut (out of 100) */
    cut: [number, number];
    /** Examiners whose levels differ by this many points (out of 100) are flagged */
    wide: number;
    groups: IvGroup[];
    questions: IvQuestion[];
    /** Examiners per CaAs (booth) or per room (panel) */
    per: number;
    /** PJ outside and inside the room, per shift */
    pjOut: number;
    pjIn: number;
    /** Minutes one CaAs sits (interview shift, or one teaching turn) */
    minutes: number;
    /** The hard stop in minutes */
    maxMinutes: number;
    /** Changeover between two turns (panel mode) */
    gap: number;
    /** Grace for a late CaAs, in minutes */
    late: number;
    /** An excuse has to come in this many minutes before the turn */
    excuse: number;
    /** A CaAs offered the Susulan answers by this hour (WIB, 0 to 23), this many days before it */
    makeupDays: number;
    makeupHour: number;
    /** Who sees what */
    hideLevels: boolean;
    /** How a sheet becomes a score; a template saved without it keeps "min" */
    floor: IvFloor;
    /** The red-flag rule, or null for none */
    flag: IvFlag | null;
    /** The Catatan Khusus checklists, or null for none */
    tags: IvTags | null;
    /** What an examiner prepares before the hour, and what the PJ outside and inside the room do */
    siap: Bi[];
    tugasLuar: Bi[];
    tugasDalam: Bi[];
    /** Ready lines for the berita acara */
    baChips: Bi[];
    /** The commitment video is due this many minutes after the hour ends; null: not asked for */
    video: number | null;
    /** Mengajar only: everything its sheet has beyond an interview's */
    ajar?: Ajar;
    /** Which edition of the defaults this template came from; a saved one older than the default gets a banner */
    rev: number;
}

// ===== Constants =====

const IV_STAGES = ["wawancara", "mengajar", "tubes"] as const;

export const IV_PRIOS = ["wajib", "penting", "lewat"] as const;

/**
 * Who a card is for: fm (missed or late to First Meet), lab (applied to another lab), a24 (angkatan 24 taking
 * the IoT course), te (Teknik Elektro taking the IoT practicum).
 */
export const IV_ONLY = ["fm", "lab", "a24", "te"] as const;

/** Scoring parameters of a form; Mengajar starts with eleven rows */
export const PARAMS_MAX = 20;

/** The lists of Wawancara; the other stages have none. */
export const IV_LISTS = ["siap", "tugasLuar", "tugasDalam", "baChips"] as const;

export const LIST_MAX = 20;

const LIST_TEXT_MAX = 160;

/** How many sections (groups) a template may have. */
export const MAX_GROUPS = 16;

// ===== Functions =====

export const isIvStage = (v: unknown): v is IvStage =>
    typeof v === "string" && (IV_STAGES as readonly string[]).includes(v);

export const str = (v: unknown, max: number): string | null =>
    typeof v === "string" && v.trim().length > 0 && v.length <= max ? v.trim() : null;

const num = (v: unknown, lo: number, hi: number): number | null =>
    typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null;

export const bi = (v: unknown, max: number): Bi | null => {
    if (!isObj(v)) return null;
    const id = str(v.id, max);
    const en = str(v.en, max);
    return id && en ? { id, en } : null;
};

/** A list of texts, each in both languages; null when one of them is not. */
export function daftarBi(v: unknown, banyak: number, max: number): Bi[] | null {
    if (!Array.isArray(v) || v.length > banyak) return null;
    const list = v.map((x) => bi(x, max));
    return list.includes(null) ? null : (list as Bi[]);
}

/** A group key from a label: letters and digits only, never one already taken. */
export function groupKey(label: string, taken: readonly string[]): string {
    const base =
        label
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "_")
            .replace(/^_+|_+$/g, "")
            .replace(/^[0-9]+/, "")
            .slice(0, 20) || "bagian";
    let key = base;
    for (let n = 2; taken.includes(key); n++) key = `${base.slice(0, 20)}_${n}`;
    return key;
}

/** The questions put in the order of the groups, each group's cards keeping their own order. */
export function sortByGroups(t: IvTemplate): IvTemplate {
    const at = (k: string) => t.groups.findIndex((g) => g.key === k);
    return {
        ...t,
        questions: t.questions
            .map((q, i) => ({ q, i }))
            .sort((a, b) => at(a.q.g) - at(b.q.g) || a.i - b.i)
            .map((x) => x.q),
    };
}

/** One group moved up (-1) or down (1); its cards move with it. */
export function moveGroup(t: IvTemplate, key: string, dir: -1 | 1): IvTemplate {
    const i = t.groups.findIndex((g) => g.key === key);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= t.groups.length) return t;
    const groups = t.groups.slice();
    [groups[i], groups[j]] = [groups[j], groups[i]];
    return sortByGroups({ ...t, groups });
}

/** A group removed, or null while a card still sits in it. */
export function removeGroup(t: IvTemplate, key: string): IvTemplate | null {
    if (t.questions.some((q) => q.g === key)) return null;
    return { ...t, groups: t.groups.filter((g) => g.key !== key) };
}

/** The card that shows the real test scores gets the flag; no other card keeps it. */
export function setReveal(t: IvTemplate, id: string, on: boolean): IvTemplate {
    return {
        ...t,
        questions: t.questions.map((q) => {
            const { reveal: _drop, ...rest } = q;
            void _drop;
            return on && q.id === id ? { ...rest, reveal: true } : rest;
        }),
    };
}

/** What a group of Mengajar has beyond its name; null when something in it cannot be used. */
function checkGroup(raw: Record<string, unknown>): Omit<IvGroup, "key" | "label"> | null {
    const out: Omit<IvGroup, "key" | "label"> = {};
    if (raw.aturan !== undefined) {
        const n = wholeIn(raw.aturan, 1, 20);
        if (n === null && raw.aturan !== "semua" && raw.aturan !== "diamati") return null;
        out.aturan = n ?? (raw.aturan as "semua" | "diamati");
    }
    if (raw.only !== undefined) {
        if (!(IV_ONLY as readonly unknown[]).includes(raw.only)) return null;
        out.only = raw.only as IvOnly;
    }
    for (const k of ["catatan", "contoh"] as const) {
        if (raw[k] === undefined) continue;
        const x = bi(raw[k], 1000);
        if (!x) return null;
        out[k] = x;
    }
    if (raw.amati !== undefined) {
        const list = daftarBi(raw.amati, LIST_MAX, 400);
        if (!list) return null;
        out.amati = list;
    }
    return out;
}

/** The cleaned template, or null when something in it cannot be used. */
export function checkTemplate(v: unknown): IvTemplate | null {
    if (!isObj(v)) return null;
    const mode = v.mode === "booth" || v.mode === "panel" ? v.mode : null;
    if (!mode) return null;
    if (!Array.isArray(v.params) || v.params.length < 1 || v.params.length > PARAMS_MAX) return null;
    const keys = new Set<string>();
    const params: IvParam[] = [];
    for (const raw of v.params) {
        if (!isObj(raw)) return null;
        const key = typeof raw.key === "string" && /^[a-z][a-z0-9_]{1,23}$/.test(raw.key) ? raw.key : null;
        const label = bi(raw.label, 80);
        // The example is a hint only: it may be left empty.
        const eg = isObj(raw.eg) && raw.eg.id === "" && raw.eg.en === "" ? { id: "", en: "" } : bi(raw.eg, 240);
        const min = wholeIn(raw.min, 0, 9);
        const max = wholeIn(raw.max, 1, 10);
        const weight = num(raw.weight, 0.1, 100);
        if (!key || !label || !eg || min === null || max === null || max <= min || weight === null) return null;
        if (keys.has(key)) return null;
        const g = raw.g === undefined ? undefined : str(raw.g, 24);
        if (g === null) return null;
        keys.add(key);
        const ind: Bi[] = [];
        for (const i of Array.isArray(raw.ind) ? raw.ind : []) {
            const x = bi(i, 120);
            if (!x) return null;
            ind.push(x);
        }
        params.push({
            key,
            label,
            ind,
            eg,
            min,
            max,
            weight,
            ...(raw.example === true ? { example: true } : {}),
            ...(g ? { g } : {}),
        });
    }
    const levels: Bi[] = [];
    for (const raw of Array.isArray(v.levels) ? v.levels : []) {
        const x = bi(raw, 40);
        if (!x) return null;
        levels.push(x);
    }
    const span = Math.max(...params.map((p) => p.max - p.min)) + 1;
    if (levels.length < span) return null;
    const cut = Array.isArray(v.cut) ? [num(v.cut[0], 0, 100), num(v.cut[1], 0, 100)] : [null, null];
    if (cut[0] === null || cut[1] === null || cut[1] > cut[0]) return null;
    const groups: IvGroup[] = [];
    for (const raw of Array.isArray(v.groups) ? v.groups : []) {
        if (!isObj(raw)) return null;
        const key = typeof raw.key === "string" && /^[a-z][a-z0-9_]{0,23}$/.test(raw.key) ? raw.key : null;
        const label = bi(raw.label, 60);
        if (!key || !label || groups.some((x) => x.key === key)) return null;
        const lain = checkGroup(raw);
        if (!lain) return null;
        groups.push({ key, label, ...lain });
    }
    if (groups.length > MAX_GROUPS) return null;
    const questions: IvQuestion[] = [];
    const qids = new Set<string>();
    for (const raw of Array.isArray(v.questions) ? v.questions : []) {
        if (!isObj(raw)) return null;
        const id = typeof raw.id === "string" && /^[a-z0-9_-]{1,24}$/i.test(raw.id) ? raw.id : null;
        const t = bi(raw.t, 600);
        const g = typeof raw.g === "string" && groups.some((x) => x.key === raw.g) ? raw.g : null;
        const m = num(raw.m, 0, 60);
        const p = typeof raw.p === "string" && keys.has(raw.p) ? raw.p : null;
        const h = raw.h === null || raw.h === undefined ? null : bi(raw.h, 400);
        const only = (IV_ONLY as readonly unknown[]).includes(raw.only) ? (raw.only as IvOnly) : null;
        // A saved card from before the priority existed has none; one with a value we do not know is refused.
        const prio =
            raw.prio === undefined || raw.prio === null
                ? undefined
                : (IV_PRIOS as readonly unknown[]).includes(raw.prio)
                  ? (raw.prio as IvPrio)
                  : null;
        if (!id || !t || !g || m === null || !p || prio === null || (raw.h && !h) || qids.has(id)) return null;
        qids.add(id);
        questions.push({
            id,
            g,
            m,
            p,
            ...(prio ? { prio } : {}),
            t,
            h,
            only,
            ...(raw.reveal === true ? { reveal: true } : {}),
        });
    }
    if (questions.length > 120) return null;
    const per = wholeIn(v.per, 1, 8);
    const pjOut = wholeIn(v.pjOut, 0, 6);
    const pjIn = wholeIn(v.pjIn, 0, 10);
    const minutes = wholeIn(v.minutes, 1, 600);
    const maxMinutes = wholeIn(v.maxMinutes, 1, 600);
    const gap = wholeIn(v.gap, 0, 60);
    const late = wholeIn(v.late, 0, 120);
    const excuse = wholeIn(v.excuse, 0, 1440);
    // Saved before the Susulan offer existed: the defaults stand in.
    const makeupDays = v.makeupDays === undefined ? 1 : wholeIn(v.makeupDays, 0, 14);
    const makeupHour = v.makeupHour === undefined ? 12 : wholeIn(v.makeupHour, 0, 23);
    if (
        per === null ||
        pjOut === null ||
        pjIn === null ||
        minutes === null ||
        maxMinutes === null ||
        gap === null ||
        late === null ||
        excuse === null ||
        makeupDays === null ||
        makeupHour === null ||
        maxMinutes < minutes
    )
        return null;
    const wide = num(v.wide, 1, 100);
    if (wide === null) return null;
    // Saved before these existed: the old behaviour stands in (level 1 is 0, no red flag, no checklists).
    const floor = v.floor === undefined ? "min" : v.floor === "min" || v.floor === "zero" ? v.floor : null;
    const flag = checkFlag(v.flag, keys);
    const tags = checkTags(v.tags);
    const rev = v.rev === undefined ? 0 : wholeIn(v.rev, 0, 99);
    if (floor === null || flag === undefined || tags === undefined || rev === null) return null;
    // Saved before the lists could be edited: the ones built in for the stage (only the interview has any).
    const bawaan = mode === "booth" ? WAW_LISTS : NO_LISTS;
    const lists = {} as Pick<IvTemplate, (typeof IV_LISTS)[number]>;
    for (const k of IV_LISTS) {
        const raw = v[k] === undefined ? bawaan[k] : v[k];
        const list = daftarBi(raw, LIST_MAX, LIST_TEXT_MAX);
        if (!list) return null;
        lists[k] = list;
    }
    const video = v.video === undefined ? bawaan.video : v.video === null ? null : wholeIn(v.video, 0, 1440);
    if (video === null && v.video !== null && v.video !== undefined) return null;
    return {
        mode,
        params,
        levels,
        cut: [cut[0], cut[1]],
        wide,
        groups,
        questions,
        per,
        pjOut,
        pjIn,
        minutes,
        maxMinutes,
        gap,
        late,
        excuse,
        makeupDays,
        makeupHour,
        hideLevels: v.hideLevels !== false,
        floor,
        flag,
        tags,
        ...lists,
        video,
        rev,
    };
}

/** Without a parameter: its questions stay and count for the first one left, and the red flag loses it. Null: it is the last. */
export function hapusParameter(t: IvTemplate, key: string): IvTemplate | null {
    const params = t.params.filter((p) => p.key !== key);
    if (!params.length) return null;
    const keys = t.flag?.keys.filter((k) => k !== key) ?? [];
    return {
        ...t,
        params,
        questions: t.questions.map((q) => (q.p === key ? { ...q, p: params[0].key } : q)),
        flag: t.flag && keys.length ? { ...t.flag, keys } : null,
    };
}

/** A key nothing had before, so an old sheet's answer or level never shows under something new. */
export function idBaru(awalan: string, ada: readonly string[]): string {
    for (let n = Date.now(); ; n++) {
        const id = awalan + n.toString(36);
        if (!ada.includes(id)) return id;
    }
}

/** The red-flag rule: null when none, undefined when what was saved cannot be used. */
function checkFlag(v: unknown, keys: ReadonlySet<string>): IvFlag | null | undefined {
    if (v === undefined || v === null) return null;
    if (!isObj(v) || !Array.isArray(v.keys)) return undefined;
    const max = wholeIn(v.max, 0, 9);
    const list = [...new Set(v.keys)];
    if (max === null || !list.length || !list.every((k) => typeof k === "string" && keys.has(k))) return undefined;
    return { keys: list as string[], max };
}

/** The Catatan Khusus checklists: null when none, undefined when what was saved cannot be used. */
function checkTags(v: unknown): IvTags | null | undefined {
    if (v === undefined || v === null) return null;
    if (!isObj(v) || !Array.isArray(v.red) || !Array.isArray(v.plus)) return undefined;
    const many = wholeIn(v.many, 1, 20);
    const jago = wholeIn(v.jago, 1, 20);
    if (many === null || jago === null || v.red.length > 20 || v.plus.length > 20) return undefined;
    const seen = new Set<string>();
    const list = (raw: unknown[]): IvTag[] | null => {
        const out: IvTag[] = [];
        for (const r of raw) {
            if (!isObj(r)) return null;
            const key = typeof r.key === "string" && /^[a-z][a-z0-9_]{0,23}$/.test(r.key) ? r.key : null;
            const label = bi(r.label, 80);
            if (!key || !label || seen.has(key)) return null;
            seen.add(key);
            out.push({ key, label });
        }
        return out;
    };
    const red = list(v.red);
    const plus = list(v.plus);
    return red && plus ? { red, plus, many, jago } : undefined;
}
