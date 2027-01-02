/**
 * Who sits in a turn (examiners and the note taker), and what happens to a candidate who comes late or not at all.
 */
// ===== Imports =====

import type { IvStage, IvTemplate } from "./template.js";

// ===== Types =====

/** The part of the template a sheet is written on. It is kept with the sheet from the start of the interview. */
export type IvForm = Pick<IvTemplate, "params" | "levels" | "groups" | "questions" | "floor" | "flag" | "ajar">;

/** penguji, siaga, pj_luar, pj_dalam, or another job of the Mengajar template by its key */
type SlotRole = string;

export type CaseKind = (typeof CASE_KINDS)[number];

interface CaseInput {
    kind: CaseKind;
    minutes?: number;
    why?: string;
}

interface CaseOutcome {
    /** Susulan: offered the makeup. Gugur: out. null: carry on. */
    status: "susulan" | "gugur" | null;
    /** The interview stops here */
    end: boolean;
    /** A stable code the screens turn into words */
    code:
        | "grace"
        | "late_gugur"
        | "late_susulan"
        | "absen_gugur"
        | "absen_susulan"
        | "sakit"
        | "teknis"
        | "lewat"
        | "nametag"
        | "keluar";
}

// ===== Constants =====

const CASE_KINDS = ["telat", "absen", "sakit", "teknis", "lewat", "nametag", "keluar"] as const;

export const LATE_WHY = ["akademik", "musibah", "lain"] as const;

export const EXCUSE_WHY = ["kuliah", "rohani", "sehat", "malang", "keluarga", "tanpa"] as const;

// ===== Functions =====

/** Who examines one CaAs: their own pair (booth), or everyone of the slot (panel). */
export const crewOf = (
    slot: { penguji: readonly string[] },
    booth: { pair: readonly string[] },
    t: Pick<IvTemplate, "mode">,
): string[] => [...(t.mode === "panel" ? slot.penguji : booth.pair)];

/** Everyone who examines somebody in this slot. In booth mode the slot's own list is who stands by. */
export const examinersOf = (
    slot: { penguji: readonly string[]; booths: readonly { pair: readonly string[] }[] },
    t: Pick<IvTemplate, "mode">,
): string[] => (t.mode === "panel" ? [...slot.penguji] : [...new Set(slot.booths.flatMap((b) => b.pair))]);

export const formDari = (t: IvTemplate): IvForm => ({
    params: t.params,
    levels: t.levels,
    groups: t.groups,
    questions: t.questions,
    floor: t.floor,
    flag: t.flag,
    ...(t.ajar && { ajar: t.ajar }),
});

/** The template for one CaAs: the form they were interviewed on, everything else as it is today. */
export const formOf = (t: IvTemplate, form: IvForm | null | undefined): IvTemplate => (form ? { ...t, ...form } : t);

/**
 * Every role this person has in one slot, the examiner first. One person may examine and also be PJ inside
 * and/or outside the same shift, which is how the crew often works, so a slot can give them several cards.
 */
export function rolesIn(
    s: {
        penguji: readonly string[];
        siaga?: readonly string[];
        pjOut: readonly string[];
        pjIn: readonly string[];
        lain?: Readonly<Record<string, readonly string[]>>;
    },
    nim: string,
): SlotRole[] {
    const out: SlotRole[] = [];
    if (s.penguji.includes(nim)) out.push("penguji");
    if (s.siaga?.includes(nim)) out.push("siaga");
    if (s.pjIn.includes(nim)) out.push("pj_dalam");
    if (s.pjOut.includes(nim)) out.push("pj_luar");
    for (const [key, nims] of Object.entries(s.lain ?? {})) if (nims.includes(nim)) out.push(key);
    return out;
}

/**
 * Does `x` (another slot at an overlapping time) clash with putting `nim` in `role`? Only two examiners'
 * rooms at once clash: an examiner may also be PJ in this room or the next, and a PJ list is one per shift.
 */
export const examinerClash = (role: SlotRole, x: { penguji: readonly string[] }, nim: string): boolean =>
    role === "penguji" && x.penguji.includes(nim);

/** Turns that fit in a window of `window` minutes (panel mode): n turns and n-1 changeovers. */
export const turnsFit = (window: number, t: Pick<IvTemplate, "minutes" | "gap">): number =>
    Math.max(1, Math.floor((window + t.gap) / (t.minutes + t.gap)));

/** The cases each stage offers (the interview form's, and the teaching test's own: a technical problem, time ran out). */
export const caseKindsFor = (stage: IvStage): readonly CaseKind[] =>
    stage === "mengajar"
        ? ["telat", "absen", "sakit", "teknis", "lewat", "nametag"]
        : ["telat", "absen", "sakit", "nametag", "keluar"];

/** The default rules of the interview template; Panitia confirms Gugur before it is final. */
export function caseOutcome(c: CaseInput, t: Pick<IvTemplate, "late" | "ajar">): CaseOutcome {
    if (c.kind === "telat") {
        const min = Math.max(0, Math.floor(c.minutes ?? 0));
        if (min <= t.late) return { status: null, end: false, code: "grace" };
        // Mengajar has no second chance for coming late.
        return c.why === "lain" || t.ajar
            ? { status: "gugur", end: true, code: "late_gugur" }
            : { status: "susulan", end: true, code: "late_susulan" };
    }
    if (c.kind === "absen")
        return c.why === "tanpa"
            ? { status: "gugur", end: true, code: "absen_gugur" }
            : { status: "susulan", end: true, code: "absen_susulan" };
    if (c.kind === "sakit") return { status: "susulan", end: true, code: "sakit" };
    if (c.kind === "teknis") return { status: null, end: false, code: "teknis" };
    if (c.kind === "lewat") return { status: null, end: false, code: "lewat" };
    if (c.kind === "nametag") return { status: null, end: false, code: "nametag" };
    return { status: null, end: false, code: "keluar" };
}
