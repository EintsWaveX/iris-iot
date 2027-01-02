/**
 * Penilaian of Tes Tulis: which question deserves a second look at its key, how long a silent judge is waited for, and which code
 * a CaAs wrote and never sent. Pure and browser safe.
 */
import { isObj } from "../../guards.js";
import type { StatRow } from "./score-api.js";

export interface PenilaianSetting {
    /** "Cek Kunci": fewer than this percent got the question right ... */
    cekPersen: number;
    /** ... and at least this many people had it */
    cekOrang: number;
    /** Seconds without a sign of life before the judge counts as gone */
    judgeDiam: number;
    /** Minutes after a room's end before what still waits for the judge is closed */
    judgeTutup: number;
}

export const PENILAIAN_DEFAULT: PenilaianSetting = {
    cekPersen: 20,
    cekOrang: 5,
    judgeDiam: 120,
    judgeTutup: 15,
};
export const PENILAIAN_BATAS: Record<keyof PenilaianSetting, readonly [number, number]> = {
    cekPersen: [5, 50],
    cekOrang: [1, 50],
    judgeDiam: [60, 600],
    judgeTutup: [5, 120],
};

export function checkPenilaian(v: unknown): PenilaianSetting | null {
    if (!isObj(v)) return null;
    const out = { ...PENILAIAN_DEFAULT };
    for (const k of Object.keys(PENILAIAN_BATAS) as (keyof PenilaianSetting)[]) {
        const n = v[k];
        const [min, maks] = PENILAIAN_BATAS[k];
        if (typeof n !== "number" || !Number.isInteger(n) || n < min || n > maks) return null;
        out[k] = n;
    }
    return out;
}

/** Enough people had it and almost none got it right: perhaps the key is wrong. */
export const patutCek = (s: StatRow, a: PenilaianSetting): boolean =>
    !s.voided && s.n >= a.cekOrang && s.m / s.n < a.cekPersen / 100;

interface Kode {
    problemId: number;
    code: string;
}

/** The code of dealt problems that no Submit carries. `awal`: the dealt problems and their starter code. */
export function belumDikirim<K extends Kode>(
    draf: readonly K[],
    kirim: readonly Kode[],
    awal: ReadonlyMap<number, string>,
): K[] {
    return draf.filter(({ problemId, code }) => {
        const isi = code.trim();
        return (
            isi !== "" &&
            awal.has(problemId) &&
            isi !== awal.get(problemId)!.trim() &&
            !kirim.some((k) => k.problemId === problemId && k.code.trim() === isi)
        );
    });
}
