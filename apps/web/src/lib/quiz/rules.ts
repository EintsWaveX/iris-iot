/**
 * The quiz's rules: every number of the game, editable in Kelola TP › Pengaturan (`pengaturan` row KUNCI_ATURAN_KUIS) by who has the
 * TP right. The first four are only what the lobby starts from; the Asisten holding the quiz picks them per game.
 */
import { MAKS_SOAL } from "./question-bank.js";
import { TIPE_SOAL, type PengaturanKuis } from "./types.js";

export const KUNCI_ATURAN_KUIS = "kuis_aturan";

export interface AturanKuis extends PengaturanKuis {
    /** Seconds of 3, 2, 1. */
    hitung: number;
    /** Points of a right answer at once, and at the last moment. */
    poin: number;
    poinMin: number;
    /** Extra per right answer in a row from the second on, and the most it gets. */
    bonus: number;
    bonusMaks: number;
    /** Of a right answer's 100 TA, how much depends on speed. */
    taCepat: number;
    /** The most players in one room. */
    pemain: number;
}

export const ATURAN_BAWAAN: AturanKuis = {
    sumber: "semua",
    jumlah: 15,
    detik: 20,
    acak: true,
    hitung: 3,
    poin: 1000,
    poinMin: 500,
    bonus: 100,
    bonusMaks: 300,
    taCepat: 20,
    pemain: 120,
};

export type AngkaAturan = Exclude<keyof AturanKuis, "sumber" | "acak">;
export const BATAS_ATURAN: Record<AngkaAturan, { min: number; max: number; step: number }> = {
    jumlah: { min: 1, max: MAKS_SOAL, step: 1 },
    detik: { min: 5, max: 120, step: 5 },
    hitung: { min: 1, max: 10, step: 1 },
    poin: { min: 100, max: 5000, step: 100 },
    poinMin: { min: 0, max: 5000, step: 100 },
    bonus: { min: 0, max: 1000, step: 50 },
    bonusMaks: { min: 0, max: 5000, step: 50 },
    taCepat: { min: 0, max: 100, step: 5 },
    pemain: { min: 10, max: 300, step: 10 },
};

const sah = (k: string, v: unknown): boolean => {
    if (k === "acak") return typeof v === "boolean";
    if (k === "sumber") return v === "semua" || (TIPE_SOAL as readonly unknown[]).includes(v);
    const b = Object.hasOwn(BATAS_ATURAN, k) ? BATAS_ATURAN[k as AngkaAturan] : null;
    return !!b && typeof v === "number" && Number.isInteger(v) && v >= b.min && v <= b.max;
};

/** What is stored, each field falling back by itself. */
export function bacaAturan(x: unknown): AturanKuis {
    const isi = typeof x === "object" && x !== null ? x : {};
    const a = {
        ...ATURAN_BAWAAN,
        ...Object.fromEntries(Object.entries(isi).filter(([k, v]) => sah(k, v))),
    };
    return a.poinMin > a.poin ? { ...a, poin: ATURAN_BAWAAN.poin, poinMin: ATURAN_BAWAAN.poinMin } : a;
}

/** A change to save, or null when anything in it is unknown or out of bounds. */
export function cekAturan(x: unknown): Partial<AturanKuis> | null {
    if (typeof x !== "object" || x === null || !Object.keys(x).length) return null;
    if (!Object.entries(x).every(([k, v]) => sah(k, v))) return null;
    const a = x as Partial<AturanKuis>;
    return a.poin !== undefined && a.poinMin !== undefined && a.poinMin > a.poin ? null : a;
}
