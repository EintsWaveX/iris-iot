/**
 * What a CaAs account is checked by: the NIM and the name the Panitia type. The
 * sign-in code has its own file (recruitment/caas-code.ts); the cookie lives in
 * api/_lib/recruitment/accounts.ts.
 */

/** A real student NIM: 10 digits (older batches) or 12. */
const NIM_OPREC_RE = /^(\d{10}|\d{12})$/;
export const NAMA_MAX = 80;

export function cekNimOprec(v: unknown): v is string {
    return typeof v === "string" && NIM_OPREC_RE.test(v);
}

/** Letters of any script, spaces, and the marks names carry ( . ' - ). */
export function cekNama(v: unknown): string | null {
    if (typeof v !== "string") return null;
    const t = v.trim().replace(/\s+/g, " ");
    if (t.length < 3 || t.length > NAMA_MAX) return null;
    return /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u.test(t) ? t : null;
}
