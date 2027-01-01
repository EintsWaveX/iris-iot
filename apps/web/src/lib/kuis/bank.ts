/**
 * The quiz's question bank, edited in Kelola TP › Soal Kuis (`pengaturan` row KUNCI_SOAL_KUIS). Until somebody saves one it is the
 * built-in bank (content/kuis/modul4.ts), which the browser must never import: it holds the right answers.
 */
import { isObj } from "../guards.js";
import { TIPE_SOAL, type PengaturanKuis, type SoalKuis } from "./types.js";

export const KUNCI_SOAL_KUIS = "kuis_soal";
export const MAKS_SOAL = 100;
/** The most characters: with all of them full, a question and its answer still fit a 1280x800 projector without scrolling. */
export const BATAS_TEKS = { teks: 160, pilihan: 120, penjelasan: 320 } as const;

export type IsiBank = Record<PengaturanKuis["sumber"], number>;

/** How many questions each source of a game holds. */
export function isiBank(bank: readonly { tipe: SoalKuis["tipe"] }[]): IsiBank {
    const n: IsiBank = { semua: bank.length, A: 0, B: 0, C: 0, D: 0, E: 0 };
    for (const s of bank) n[s.tipe]++;
    return n;
}

const teks = (v: unknown, maks: number): string | null =>
    typeof v === "string" && v.trim() && v.trim().length <= maks ? v.trim() : null;

/** Both languages: a regular class reads Indonesian, an INT class English. */
function duaBahasa(v: unknown, maks: number): SoalKuis["teks"] | null {
    const id = isObj(v) ? teks(v.id, maks) : null;
    const en = isObj(v) ? teks(v.en, maks) : null;
    return id && en ? { id, en } : null;
}

function pilihanDari(v: unknown): string[] | null {
    if (!Array.isArray(v) || (v.length !== 2 && v.length !== 4)) return null;
    const isi = v.map((x) => teks(x, BATAS_TEKS.pilihan));
    return isi.every((x) => x !== null) && new Set(isi).size === isi.length ? isi : null;
}

/** One question with nothing missing, or null. Its number is given by the bank. */
export function cekSoal(x: unknown): SoalKuis | null {
    if (!isObj(x) || !isObj(x.pilihan)) return null;
    const tipe = TIPE_SOAL.find((t) => t === x.tipe);
    const soal = duaBahasa(x.teks, BATAS_TEKS.teks);
    const penjelasan = duaBahasa(x.penjelasan, BATAS_TEKS.penjelasan);
    const id = pilihanDari(x.pilihan.id);
    const en = pilihanDari(x.pilihan.en);
    if (typeof x.id !== "string" || !/^[a-z0-9-]{1,40}$/.test(x.id)) return null;
    if (!tipe || !soal || !penjelasan || !id || !en || id.length !== en.length) return null;
    if (typeof x.benar !== "number" || !Object.hasOwn(id, x.benar)) return null;
    return { id: x.id, tipe, nomor: 1, benar: x.benar, teks: soal, pilihan: { id, en }, penjelasan };
}

/** A whole bank: the types in order, each numbered from 1. Null when a game could not be played with it. */
export function cekBank(x: unknown): SoalKuis[] | null {
    if (!Array.isArray(x) || !x.length || x.length > MAKS_SOAL) return null;
    const isi = x.map(cekSoal);
    if (!isi.every((s) => s !== null) || new Set(isi.map((s) => s.id)).size !== isi.length) return null;
    return TIPE_SOAL.flatMap((t) => isi.filter((s) => s.tipe === t).map((s, i) => ({ ...s, nomor: i + 1 })));
}
