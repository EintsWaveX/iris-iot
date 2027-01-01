/** What GET /api/session/schedule returns (Phase 9 Stage 4). */
import type { Kelas } from "../../lib/kelas";
import type { TagPengganti } from "../../lib/jadwal-parser";
import type { MingguSlot } from "../../lib/penugasan-minggu";
import type { StatusOrang } from "../../lib/hak";

export interface JadwalRow {
    id: number;
    semester: string;
    hari: number;
    slot: number;
    kelas: Kelas;
    status: "aktif" | "segera" | "kosong";
    warnaKosong: "oranye" | "merah" | null;
    liburTanggal: string | null;
    asisten: string[];
    /** Per Modul's lists, keyed "1" to "4" (penugasan-modul.ts). */
    asistenModul?: Partial<Record<string, string[]>>;
    pengganti: { kode: string; tag: TagPengganti }[];
    jumlahKelompok: number;
    jendelaMulaiMenit: number | null;
    jendelaDiaturOleh: string | null;
    /** The slot's Person in Charge (one of `asisten`), or none. */
    pj: string | null;
    diubahOleh: string | null;
}

export interface OrangJadwal {
    nim: string;
    kode: string;
    nama: string;
    status: StatusOrang;
}

export interface PengaturanJendela {
    default: number;
    min: number;
    max: number;
}

export interface DataJadwal {
    jadwal: JadwalRow[];
    asisten: OrangJadwal[];
    minggu: Record<string, MingguSlot>;
    jendela: PengaturanJendela;
    /** Per Modul: the semester's switch, each module's practicum week and
     *  the modules each slot (by id) already taught. */
    bergilir?: boolean;
    /** The semester's module count (Per Modul's Jumlah Modul, 4 when unset) */
    jumlahModul?: number;
    modulMinggu?: Record<string, { senin: string; sabtu: string } | null>;
    diajar?: Record<string, number[]>;
    /** Postponed weeks (Mondays): Deteksi Modul Otomatis turned off. */
    tunda?: string[];
    /** Each slot's SeeLabs KLP per group: "hari-slot" -> group -> KLP. */
    klp?: Record<string, Record<string, string>>;
}

export const HARI = [1, 2, 3, 4, 5, 6] as const;
export const SLOTS = [1, 2, 3, 4] as const;
