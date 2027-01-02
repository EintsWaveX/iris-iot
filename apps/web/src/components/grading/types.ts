/** Penilaian: the shapes /api/tp answers with. */
import type { GantiKursi } from "../../lib/schedule/week";
import type { KeadaanJendela, StatusTp } from "../../lib/tp/tp";
import type { JendelaInfo } from "../tp/shared";

export interface AnggotaTp {
    nim: string;
    nama: string;
    status: StatusTp;
    total: number | null;
    dinilai: number;
    jumlah: number;
    dikirimPada: string | null;
    telatMenit: number | null;
    perpanjangan?: string | null;
    /** Their own extension's end, used or not. */
    panjangSampai?: string | null;
    terimaTelat: boolean | null;
    berkas: number;
    kirimanId: number | null;
    kecuali?: boolean;
}

export interface KelompokTp {
    nomor: number;
    klp: string | null;
    pemegang: { nim: string; kode: string; nama: string } | null;
    milikku: boolean;
    /** Codes of Asisten whose scores stand here though the seat is another's. */
    nilaiLain?: string[];
    /** The grader covers the seat on the practicum date (null: their own). */
    ganti?: GantiKursi | null;
    anggota: AnggotaTp[];
}

export interface SlotTp {
    hari: number;
    slot: number;
    kelas: string;
    tanggal: string;
    sesiId: number | null;
    kelompok: KelompokTp[];
}

export interface DataKelompok {
    ok: boolean;
    jendela: JendelaInfo | null;
    keadaan: KeadaanJendela | null;
    modul: {
        modul: number;
        jendela: JendelaInfo | null;
        keadaan: KeadaanJendela | null;
        /** null for a module whose window has not opened */
        hitung: DataKelompok["hitung"] | null;
    }[];
    slot: SlotTp[];
    tanpaKelompok: AnggotaTp[];
    hitung: { peserta: number; masuk: number; dinilai: number; perluNilaiku: number };
    /** The question with the lowest share of its points so far; null under five graded files. */
    sulit: { nomor: number; rata: number; maks: number; n: number } | null;
    bolehKelola?: boolean;
    /** When this module's newest reminder went out */
    reminded?: string | null;
    /** Grades groups with no Per Modul seat and Tanpa Kelompok (Admin, Pencipta). */
    bolehTanpaPemegang?: boolean;
}

/** One group opened in the grader, with where it came from. */
export interface GrupDinilai {
    nomor: number | null;
    klp: string | null;
    pemegang: KelompokTp["pemegang"];
    milikku: boolean;
    ganti?: GantiKursi | null;
    anggota: AnggotaTp[];
}

export interface DetailPraktikan {
    ok: boolean;
    nim: string;
    nama: string;
    kelas: "reguler" | "inter";
    nomor: number[];
    keadaan: KeadaanJendela | null;
    kiriman: {
        id: number;
        berkas: { i: number; nama: string; ukuran: number; mime: string }[];
        dikirimPada: string | null;
        telatMenit: number | null;
        /** Their own extension's end, when the file came in on it. */
        perpanjangan: string | null;
        terimaTelat: boolean | null;
        tanda: "kosong" | null;
        /** Handed in through IRIS, or brought over from the LMS. */
        sumber: "lms" | "iris";
    } | null;
    skor: Record<string, { skor: number; catatan: string | null; oleh: string; lain?: string | null }>;
    /** The session TP the SeeLabs read-back copied in, until graded here. */
    tpSeelabs?: number | null;
    /** Their own extension, if any. */
    perpanjang?: { sampai: string; alasan: string | null; oleh: string | null } | null;
    boleh: boolean;
    pemegang: string | null;
    pemegangKode?: string | null;
}

/** One change to a module's TP files (GET /api/tp/jejak), newest first. */
export interface JejakTp {
    id: number;
    nim: string;
    nama: string;
    kursus: string | null;
    jenis: "baru" | "ganti" | "tarik" | "unggah";
    dikirimPada: string | null;
    dicatatPada: string;
}
export interface DataJejak {
    ok: boolean;
    jejak: JejakTp[];
    /** More changes than were asked for exist. */
    batas: boolean;
}

/** Histori Praktikum: one group of a session (GET /api/tp/praktikum). */
export interface GrupSesi {
    nomor: number;
    anggota: number;
    lengkap: number;
    status: "todo" | "ready" | "sent";
    /** The holder's code. */
    pemegang: string;
}
/** Histori Praktikum: one session; with ?lingkup=lab every session of the lab, else only mine with my groups. */
export interface SesiNilai {
    sesiId: number;
    tanggal: string;
    slot: number | null;
    mulai: string;
    modul: number;
    kelas: string;
    jenis: string;
    berjalan: boolean;
    /** I hold a group here. */
    milikku: boolean;
    kelompok: GrupSesi[];
}
