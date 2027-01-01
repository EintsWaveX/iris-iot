import { tanggalPanjang } from "../../lib/app";
import type { Lang } from "../../lib/kelas";
import { type BayarData, type PotonganRow } from "./data";
import { type BStrings } from "./strings";
import "./bayar.css";

/** One average rate across the units shown, for the labels. */
export function persenDari(us: BayarData["units"], dflt: number): string {
    const s = [...new Set(us.map((u) => u.kasPersen))];
    return s.length === 0 ? `${dflt}%` : s.map((x) => `${x}%`).join(", ");
}

/** A cut's name and its line: a Potongan Telat, or a session whose groups went unpaid. */
export function teksPotongan(t: BStrings, lang: Lang, c: PotonganRow): { judul: string; hint: string } {
    const kapan = tanggalPanjang(c.tanggal, lang);
    const sesi = t.sessionN(c.slot);
    const mm = c.status === "mm";
    if (c.nolkan) return { judul: mm ? t.zeroMm : t.zeroMangkir, hint: t.zeroLine(kapan, sesi, c.unitHilang) };
    return mm
        ? { judul: t.cutMm, hint: t.cutMmLine(kapan, sesi, c.menit) }
        : { judul: t.cutTitle, hint: t.cutLine(kapan, sesi, c.menit) };
}
