/** What the views of Penerimaan share: sending one change and saying how it went, and typed codes that are not saved yet. */
import { useState } from "react";
import type { Lang } from "../../../../lib/language";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import { cekKode, normKode, type KodeCek } from "../../../../lib/recruitment/admission/admission";
import type { PnListResponse, PnRow } from "../../../../lib/recruitment/admission/api";
import type { RecRights } from "../../../../lib/recruitment/types";
import { saat } from "../../waktu";
import { bilang } from "../jadwal/bantu";
import { TK } from "./terimaKata";

export type Bagian = "tinjau" | "kode" | "konfirmasi" | "akun" | "tutup";
/** One code being typed; `dari` is what stood there when typing began. */
export type Draf = Record<number, { kode: string; dari: string | null; coba?: string[] }>;

export interface HalPn {
    lang: Lang;
    d: PnListResponse;
    rights: RecRights | null;
    /** May decide, and the edition is open */
    boleh: boolean;
    draf: Draf;
    setDraf(f: (d: Draf) => Draf): void;
    refresh(): void;
    buka(b: Bagian): void;
}

export const jamWib = (iso: string, lang: Lang) => `${saat(iso, lang)} WIB`;
export const pesanPn = (kode: unknown, lang: Lang) => TK[lang].galat[String(kode)] ?? TK[lang].galat.lain!;
export const diterima = (d: PnListResponse) => d.rows.filter((r) => r.decision === "terima");
/** Whether the code still is the committee's to choose: an Asisten who never left keeps theirs. */
export const bisaKode = (r: PnRow) => !r.promotedNim && r.punya?.status !== "aktif";
/** Who joined after the list was confirmed: no envelope yet. */
export const susulan = (d: PnListResponse) => (d.terkunci ? d.rows.filter((r) => !r.hasil) : []);
/** The code the page shows: what is typed, else what stands. */
export const kodeKini = (r: PnRow, draf: Draf) => (bisaKode(r) ? (draf[r.id]?.kode ?? r.code ?? "") : (r.code ?? ""));
/** Codes typed and not saved, of who still is accepted. */
export const drafKotor = (d: PnListResponse, draf: Draf) =>
    diterima(d).filter((r) => bisaKode(r) && draf[r.id] && draf[r.id].kode !== (r.saved ? r.code : null));

/** What is wrong with each code as it is shown now, by CaAs. */
export function periksaKode(d: PnListResponse, draf: Draf): Map<number, KodeCek> {
    const items = diterima(d)
        .filter((r) => !r.promotedNim)
        .map((r) => ({ id: r.id, code: normKode(kodeKini(r, draf)) }));
    return new Map(cekKode(items, new Set(d.taken.flatMap((x) => (x.pergi ? [] : [x.kode])))).map((c) => [c.id, c]));
}

export function useKirim(lang: Lang, refresh: () => void) {
    const [sibuk, setSibuk] = useState(false);
    /** Sends one change; the answer, or null after saying what went wrong. */
    async function kirim<T extends { ok: true } = { ok: true }>(
        aksi: string,
        body: unknown,
        ok?: string,
        undo?: () => void,
    ): Promise<T | null> {
        setSibuk(true);
        const r = await recPost<T>(aksi, body);
        setSibuk(false);
        refresh();
        if (isFail(r)) return (bilang(pesanPn(r.kode, lang), "danger"), null);
        if (ok) bilang(ok, "ok", undo);
        return r;
    }
    return { sibuk, kirim };
}
