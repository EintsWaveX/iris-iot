/**
 * Whose a three-letter code is once somebody left. A code is always one person, since the sign-in, the seats and the pay
 * find people by it. Whoever left may lose theirs to somebody new: they go on as "ABC-1" (api/_lib/team/assistant-code.ts).
 * An Asisten who is here may ask for another one while the window for it is open (api/_lib/recruitment/code-requests.ts).
 */
import { isObj } from "../guards.js";
import { KODE_RE, usulKode } from "../recruitment/admission/admission.js";

interface Orang {
    nim: string;
    nama: string;
    kode: string | null;
    status: string;
}

/** Cuti is still here; Nonaktif and Alumni are not. */
export const sudahPergi = (status: string): boolean => status === "nonaktif" || status === "alumni";

/** What becomes of `kode` for whoever loses it: the next free number behind it. */
export function kodeLepas(kode: string, semua: readonly string[]): string {
    const n = semua.map((k) => (k.startsWith(`${kode}-`) ? Number(k.slice(kode.length + 1)) : 0));
    return `${kode}-${Math.max(0, ...n) + 1}`;
}

/** The code of somebody who comes back, when theirs was given on or somebody else has it; null when they keep it. */
export function kodeKembali(o: Orang, semua: readonly Orang[]): string | null {
    if (KODE_RE.test(o.kode ?? "") && !semua.some((x) => x.nim !== o.nim && x.kode === o.kode)) return null;
    return usulKode(o.nama, new Set(semua.map((x) => x.kode ?? "")));
}

/** When every Asisten may ask for another code. Without `closes` it stays open until somebody closes it. */
export interface CodeWindow {
    opens: string | null;
    closes: string | null;
    /** Only while the practicum that comes next is that of an odd semester */
    oddOnly: boolean;
    /** How many days somebody reads on their account what was decided */
    toldDays: number;
}
export const TOLD_DAYS = { min: 5, max: 365 } as const;
export const CODE_WINDOW_OFF: CodeWindow = { opens: null, closes: null, oddOnly: true, toldDays: 30 };

/** The cleaned window, or null when it is none. */
export function checkCodeWindow(v: unknown): CodeWindow | null {
    if (!isObj(v) || typeof v.oddOnly !== "boolean") return null;
    const toldDays = Number(v.toldDays);
    if (!Number.isInteger(toldDays) || toldDays < TOLD_DAYS.min || toldDays > TOLD_DAYS.max) return null;
    const time = (x: unknown) => (x === null ? null : typeof x === "string" ? Date.parse(x) : NaN);
    const [opens, closes] = [time(v.opens), time(v.closes)];
    if (Number.isNaN(opens) || Number.isNaN(closes)) return null;
    if (closes !== null && (opens === null || closes <= opens)) return null;
    const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());
    return { opens: iso(opens), closes: iso(closes), oddOnly: v.oddOnly, toldDays };
}

/** "odd": the dates are right, but the practicum that comes next is not that of an odd semester. */
export type WindowState = "open" | "soon" | "odd" | "closed";

/** `beforeOdd`: whether the next practicum is one of an odd semester, seen from now or from a later opening. */
export function windowState(w: CodeWindow, now: number, beforeOdd: boolean): WindowState {
    if (!w.opens || (w.closes && now >= Date.parse(w.closes))) return "closed";
    if (w.oddOnly && !beforeOdd) return "odd";
    return now < Date.parse(w.opens) ? "soon" : "open";
}
