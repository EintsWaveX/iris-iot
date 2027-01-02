/** What the pages of Tubes share: sending a change and saying how it went, and WIB hours in a form. */
import { useState } from "react";
import type { Lang } from "../../../../lib/language";
import { isFail, recPost, type RecFail } from "../../../../lib/recruitment/client";
import type { TubesBoard } from "../../../../lib/recruitment/tubes/api";
import { isoWib } from "../../../../lib/tp/tp";
import { bilang, hariSingkat, wib } from "../jadwal/bantu";
import { TB } from "./tubesKata";

export interface HalTubes {
    lang: Lang;
    b: TubesBoard;
    refresh(): void;
    /** Changes what the page shows until the next answer */
    ubah(f: (b: TubesBoard) => TubesBoard): void;
    /** The group or topic whose drawer is open, from the address */
    rinci: string;
    bukaRinci(id: string): void;
}

export const pesanTb = (kode: unknown, lang: Lang) => TB[lang].galat[String(kode)] ?? TB[lang].galat.lain!;
/** The same for a whole answer: a table that is still in use is named. */
const pesanGagal = (r: RecFail, lang: Lang) =>
    r.kode === "meja_terisi" && Array.isArray(r.meja) ? TB[lang].mejaTerisi(r.meja.join(", ")) : pesanTb(r.kode, lang);
/** "Kamis, 17 Des 22:00" */
export const kapan = (iso: string, lang: Lang) => `${hariSingkat(wib(iso).tanggal, lang)} ${wib(iso).jam}`;
export const keIsian = (iso: string) => `${wib(iso).tanggal}T${wib(iso).jam}`;
export const dariIsian = (v: string) =>
    /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) ? isoWib(v.slice(0, 10), v.slice(11)) : null;

export function useKirim(lang: Lang, refresh: () => void) {
    const [sibuk, setSibuk] = useState(false);
    /** Sends one change; the answer is what went wrong, or null. */
    async function kirim(aksi: string, body: unknown = {}): Promise<string | null> {
        setSibuk(true);
        const r = await recPost<{ ok: true }>(aksi, body);
        setSibuk(false);
        refresh();
        return isFail(r) ? pesanGagal(r, lang) : null;
    }
    /** The same from a plain button: a toast says how it went. */
    async function tekan(aksi: string, body?: unknown, ok?: string, undo?: () => void): Promise<boolean> {
        const galat = await kirim(aksi, body);
        if (galat) bilang(galat, "danger");
        else if (ok) bilang(ok, "ok", undo);
        return !galat;
    }
    return { sibuk, kirim, tekan };
}
