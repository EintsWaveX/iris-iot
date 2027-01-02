/** What the Tim page reads and sends (GET and POST /api/session/tim), and how its people are named. */
import { useMemo } from "react";
import { HttpError, postJson, tanggalPanjang } from "../../lib/app";
import { isKategori, type HakKey, type HakNilai, type Kategori, type StatusOrang, type Tier } from "../../lib/rights";
import { hariIniWib } from "../../lib/schedule/timetable";
import type { Kelas, Lang } from "../../lib/language";
import { kategoriLabel } from "../../lib/labels";
import { namaAsisten } from "../../lib/team/people";
import type { Tx } from "./strings";

export const API = "/api/session/tim";

export interface OrangTim {
    nim: string;
    nama: string;
    kode: string | null;
    divisi: string | null;
    tier: Tier;
    badges: string[];
    status: StatusOrang;
    seelabsAkun: string | null;
    /** Someone else's exceptions: sent to the audit and Tim rights only. */
    hakOverride?: Partial<Record<string, boolean>>;
    terakhirAktif: string | null;
    /** Own password set, and since when: sent to the Tim right only. */
    punyaSandi?: boolean;
    sandiSejak?: string | null;
}

export interface Pemegang {
    kategori: string;
    nim: string;
    mulai: string;
}

export interface Serah {
    id: number;
    kategori: string;
    dariNim: string;
    keNim: string;
    status: string;
    dimintaOleh: string;
    dibuatPada: string;
}

export interface SlotOrang {
    hari: number;
    slot: number;
    kelas: Kelas;
    peran: "tetap" | "pengganti";
}

export interface TimData {
    orang: OrangTim[];
    pemegang: Pemegang[];
    serahTerima: Serah[];
    slotMinggu: Record<string, number>;
    slotDaftar: Record<string, SlotOrang[]>;
    saya: { nim: string; hak: Record<HakKey, HakNilai> } | null;
}

/** A person by NIM: "Full Name (CODE)", or the code alone. */
export function useWho(orang: OrangTim[]) {
    return useMemo(() => {
        const by = new Map(orang.map((o) => [o.nim, o]));
        return {
            by,
            who: (nim: string) => namaAsisten(by.get(nim), nim),
            kode: (nim: string) => by.get(nim)?.kode ?? nim,
        };
    }, [orang]);
}

/** What every part of the page is given. */
export interface Ctx {
    data: TimData;
    t: Tx;
    lang: Lang;
    w: ReturnType<typeof useWho>;
    /** Holds the Tim right: may change people. */
    admin: boolean;
    muat: () => void;
}

/** The head role a person holds now, if any. */
export function kategoriOf(data: TimData, nim: string): Kategori | null {
    const k = data.pemegang.find((h) => h.nim === nim)?.kategori;
    return isKategori(k) ? k : null;
}

export const namaJabatan = (k: unknown, lang: Lang) => (isKategori(k) ? kategoriLabel(k, lang) : String(k ?? ""));

/** A timestamp's day in the lab's timezone, written out. */
export const tglWib = (ts: string, lang: Lang) => tanggalPanjang(hariIniWib(Date.parse(ts)), lang);

/** Runs one Tim action; null on success, or what went wrong in words. */
export async function kirim(body: Record<string, unknown>, t: Tx): Promise<string | null> {
    const r = await postJson<{ ok: boolean; kode?: string }>(API, body).catch((e: unknown) => ({
        ok: false,
        kode: e instanceof HttpError ? (e.kode ?? undefined) : undefined,
    }));
    return r.ok ? null : (t.err[r.kode ?? ""] ?? t.err.gagal!);
}
