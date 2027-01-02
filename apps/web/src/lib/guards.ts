/**
 * A plain object (not null, not an array): the first check every validator in
 * `lib/` runs on parsed JSON before it reads a field. One copy here instead of
 * a private one in each file.
 */
export const isObj = (v: unknown): v is Record<string, unknown> =>
    typeof v === "object" && v !== null && !Array.isArray(v);

/** A whole number from lo to hi, or null. */
export const wholeIn = (v: unknown, lo: number, hi: number): number | null =>
    typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null;

/** Trimmed text of 1 to max characters, or null. */
export const textIn = (v: unknown, max: number): string | null =>
    typeof v === "string" && v.trim().length > 0 && v.trim().length <= max ? v.trim() : null;

export const SHA256_RE = /^[0-9a-f]{64}$/;
/** A date as the forms and the API write it: 2026-09-01. */
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** A time of day, 00:00 to 23:59: hours and minutes as groups 1 and 2. */
export const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
/** A half year: 2026-ganjil. */
export const SEMESTER_RE = /^\d{4}-(ganjil|genap)$/;
/** A Praktikan's student number: 10 digits, or 12 in the newer form. */
export const NIM_RE = /^\d{10}(\d{2})?$/;
