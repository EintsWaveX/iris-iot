/** What the list, the editor and the reading view of written reports share. */
import { getJson } from "../../../lib/app";
import { blokAwal, type Blok, type JenisDokumen, type StatusDokumen } from "../../../lib/reports/reports";
import { kirim } from "../data";

export interface Laporan {
    id: number;
    judul: string;
    jenis: JenisDokumen;
    status: StatusDokumen;
    blok: Blok[];
    konteks: { sesiId?: number; sebut?: string[] };
    penulisNim: string;
    balasan: string | null;
    diprosesOleh: string | null;
    diubahPada: string;
    dikirimPada: string | null;
}
export interface Komentar {
    id: number;
    nim: string;
    isi: string;
    pada: string;
}
export const API = "/api/session/dokumen";
export const muatLaporan = (id: number) =>
    getJson<{ ok: boolean; laporan: Laporan; komentar: Komentar[] }>(`${API}?id=${id}`);

export const STAT_TONE: Record<StatusDokumen, "muted" | "warn" | "ok"> = {
    draf: "muted",
    terkirim: "muted",
    diproses: "warn",
    selesai: "ok",
};

export const idBaru = () => `b${Math.random().toString(36).slice(2, 9)}`;

/** Makes a draft and returns its id (the editor opens on it). */
export async function buatDraf(
    jenis: JenisDokumen,
    isi?: { judul?: string; blok?: unknown[]; konteks?: { sesiId?: number; sebut?: string[] } },
): Promise<number | null> {
    const r = await kirim<{ id: number }>(API, {
        aksi: "buat",
        jenis,
        judul: "",
        blok: blokAwal(jenis, idBaru),
        konteks: {},
        ...isi,
    });
    return r.ok ? r.id : null;
}
