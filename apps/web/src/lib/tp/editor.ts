/**
 * What Kelola TP's question editor does to a module's bank, as plain functions: each takes the draft as it is now and
 * gives the next one, so an image that loads slowly never undoes what was typed meanwhile.
 */
import { BAHASA_TP, KODE_VARIAN, MAKS_VARIAN, type BahasaTp, type SoalTp, type VarianTp } from "./tp";

export interface DrafTp {
    varian: VarianTp[];
    /** Which variant each number of the final set comes from. */
    pilih: number[];
    petunjuk: Record<BahasaTp, string>;
}

/** Whether two drafts say the same. Edits share what they leave alone, so this stays quick with megabytes of images. */
export function sama(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
    const [x, y] = [a, b] as Record<string, unknown>[];
    return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => sama(x[k], y[k]));
}

/** The server takes 4.5 MB in one save (server/app.ts BATAS_BADAN); a little is left for the rest of the request. */
export const BATAS_SIMPAN = 4.4 * 1024 * 1024;

const tanda = (n: number) => `[[gambar ${n}]]`;
const TANDA = /\[\[gambar (\d+)\]\]/g;

/** Adds an image to a question, and places it in this language's key unless that key already places one. */
export function pasangGambar(s: SoalTp, b: BahasaTp, url: string): SoalTp {
    const gambar = [...(s.gambar ?? []), url];
    const { kunci } = s[b];
    const ada = kunci.search(TANDA) >= 0;
    return {
        ...s,
        gambar,
        [b]: { ...s[b], kunci: ada ? kunci : `${kunci.trimEnd()}\n${tanda(gambar.length)}`.trim() },
    };
}

/** Takes image `i` out with its marker in every key, and moves the later markers up with their images. */
export function buangGambar({ gambar = [], ...s }: SoalTp, i: number): SoalTp {
    const sisa = gambar.filter((_, k) => k !== i);
    const out: SoalTp = { ...s, ...(sisa.length ? { gambar: sisa } : {}) };
    for (const b of BAHASA_TP)
        out[b] = {
            ...s[b],
            kunci: s[b].kunci
                .replace(new RegExp(`\\n?\\[\\[gambar ${i + 1}\\]\\]`, "g"), "")
                .replace(TANDA, (x, n: string) => (Number(n) > i + 1 ? tanda(Number(n) - 1) : x)),
        };
    return out;
}

/** A new variant, copied from variant `dari`, without its name; five are the most. */
export function tambahVarian(d: DrafTp, dari: number): DrafTp {
    if (d.varian.length >= MAKS_VARIAN) return d;
    const baru = { ...structuredClone(d.varian[dari]), kode: KODE_VARIAN[d.varian.length], nama: "" };
    return { ...d, varian: [...d.varian, baru] };
}

/** Removes a variant: the later ones move up a letter, and the numbers that used it go to A. */
export function buangVarian(d: DrafTp, i: number): DrafTp {
    return {
        ...d,
        varian: d.varian.filter((_, j) => j !== i).map((v, j) => ({ ...v, kode: KODE_VARIAN[j] })),
        pilih: d.pilih.map((x) => (x === i ? 0 : x > i ? x - 1 : x)),
    };
}

/** The first question without text in Indonesian or English, the two papers that count. */
export function kosongPertama(varian: readonly VarianTp[]): { varian: number; no: number; bahasa: "id" | "en" } | null {
    for (const [i, v] of varian.entries())
        for (const [j, s] of v.soal.entries())
            for (const b of ["id", "en"] as const) if (!s[b].teks.trim()) return { varian: i, no: j + 1, bahasa: b };
    return null;
}
