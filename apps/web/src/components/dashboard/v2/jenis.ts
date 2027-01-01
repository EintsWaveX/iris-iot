import type { LogItem } from "../../shared/Instruments";

export interface ModulInfo {
    modul: number;
    judul: string;
    topik: string;
    persiapan: number;
    berkas: { slug: string; blanks: number }[];
}

type Skor = Partial<Record<string, number>>;

/** GET /api/session/results: my group's running or latest session. */
export interface Hasil {
    ok: boolean;
    sesi?: {
        id: number;
        modul: number;
        status: string;
        kelas: string;
        tanggal: string;
        selesaiPada: string | null;
        /** Its groups are stored after this number (parallel sessions). */ kelompokDari?: number;
    };
    asisten?: { kode: string; nama: string } | null;
    pilihanAsisten?: string[];
    pilihanOrang?: { kode: string; nama: string }[];
    sudahUmpanBalik?: boolean;
    kelompok?: { nomor: number; anggota: string[] } | null;
    blank?: { benar: number; total: number };
    tangkapan?: number;
    delayRata?: number | null;
    linimasa?: LogItem[];
    skor?: Skor | null;
    rataRata?: number | null;
    lengkap?: boolean;
}

/** GET /api/session/mine: one attended session. */
export interface Praktikum {
    sesiId: number;
    modul: number;
    tanggal: string;
    slot: number | null;
    status: string;
    sudahUmpanBalik: boolean;
    rataRata: number | null;
    /** Their group's scores were sent (Kirim Nilai); only then `skor`. */
    terkirim?: boolean;
    skor?: Skor | null;
}

/** The group's number in its own session, from 1; `tampil` follows the session running now, which may be another one. */
export const nomorDi = (h: Hasil | null | undefined): number | null =>
    h?.kelompok ? h.kelompok.nomor - (h.sesi?.kelompokDari ?? 0) : null;

export type Tampilan =
    { v: "home" } | { v: "summary"; sesi: number; ended?: boolean } | { v: "feedback"; sesi: number };
