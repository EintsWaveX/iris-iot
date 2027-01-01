/**
 * Whose a three-letter code is once somebody left. A code is always one person, since the sign-in, the seats and the pay
 * find people by it. Whoever left may lose theirs to somebody new: they go on as "ABC-1" (api/_lib/kode-asisten.ts).
 */
import { KODE_RE, usulKode } from "./recruitment/penerimaan.js";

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
