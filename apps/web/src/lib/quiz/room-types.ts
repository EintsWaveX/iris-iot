/**
 * What a quiz room holds and what it shows: the players, the host's view, a player's view, and the saved state.
 */
// ===== Imports =====

import type { IsiBank } from "./question-bank.js";
import type { AturanKuis } from "./rules.js";
import type { Fase, PengaturanKuis, SoalKuis, SoalPublik } from "./types.js";

// ===== Types =====

export interface OpsiRuang {
    sesiId: number;
    soal: readonly SoalKuis[];
    now?: () => number;
    /** A random number in [0, 1), for the shuffle. */
    acak?: () => number;
    /** The quiz's rules (Kelola TP); the defaults when left out. */
    aturan?: AturanKuis;
}

export interface Pemain {
    nim: string;
    nama: string;
    kelompok: number | null;
    skor: number;
    streak: number;
    benar: number;
    /** Total answer time of the right answers, to break ties by speed. */
    msBenar: number;
    /** Summed TA units of the right answers (see ta.ts); the TA score is worked out from this. */
    poinTA: number;
    online: boolean;
    /** Was here while a question ran: only they get a TA score. */
    ikut: boolean;
}

export interface JawabanSoal {
    pilih: number;
    ms: number;
    benar: boolean;
    poin: number;
    bonus: number;
}

export type Hasil = { ok: true } | { ok: false; galat: Galat };

export type Galat =
    | "penuh"
    | "bukan-lobi"
    | "tanpa-pemain"
    | "soal-kosong"
    | "fase-salah"
    | "sudah-jawab"
    | "terlambat"
    | "pilihan-salah"
    | "bukan-pemain"
    | "dijeda"
    | "pengaturan-salah"
    | "dikeluarkan";

/** One line of the leaderboard. */
export interface BarisPapan {
    nim: string;
    nama: string;
    kelompok: number | null;
    skor: number;
    peringkat: number;
    /** Places moved up (+) or down (-) during the question just played. */
    naik: number;
    streak: number;
    online: boolean;
    /** Right answers so far. Not called `benar`: a player's view of an open question holds no such word (a test looks for it). */
    tepat: number;
    /** The TA score so far, 0 to 100, over the questions that were closed (see ta-score.ts). */
    ta: number;
    /** Played at least one question; without it `ta` means nothing. */
    ikut: boolean;
}

export interface BarisKelompok {
    kelompok: number;
    rata: number;
    jumlah: number;
}

export interface CatatanTA {
    masuk: number;
    sudah: number;
    /** Whose score went in. */
    nim: string[];
}

/** What every view has. */
export interface DasarLihat {
    fase: Fase;
    /** Names this screen ("soal-6"); the host's presses carry it, so one meant for another screen is dropped. */
    posisi: string;
    /** Questions closed so far: what TA is divided by. */
    dinilai: number;
    /** The server's clock when this view was made, for the client's offset. */
    waktu: number;
    /** When the current timed phase ends (server clock), or null. */
    akhir: number | null;
    dijeda: boolean;
    /** While paused: the time (ms) left on the clock, which stands still. */
    sisa: number | null;
    /** 1-based question number and the size of the deck. */
    nomor: number;
    total: number;
    detik: number;
    jumlahPemain: number;
    jumlahOnline: number;
}

export interface Pembukaan {
    benar: number;
    penjelasan: string;
    /** How many picked each option, and how many did not answer. */
    sebaran: number[];
    kosong: number;
}

export interface LihatHost extends DasarLihat {
    /** TA was put into Nilai: how many cells were filled, and how many were filled already. */
    ta: Omit<CatatanTA, "nim"> | null;
    /** The rules its texts name. */
    maksPemain: number;
    taCepat: number;
    peran: "host";
    /** How many have answered the open question (players do not get this, so a phone is not resent on every answer). */
    terjawab: number;
    pengaturan: PengaturanKuis;
    /** How many questions each source holds. */
    bank: IsiBank;
    soal: SoalPublik | null;
    buka: Pembukaan | null;
    pemain: { nim: string; nama: string; kelompok: number | null; online: boolean }[];
    /** Removed, and out until put back. */
    dikeluarkan: { nim: string; nama: string }[];
    papan: BarisPapan[];
    kelompok: BarisKelompok[];
}

export interface LihatPemain extends DasarLihat {
    /** TA was put into Nilai: this player's went in (true) or their cell was filled already (false). Null: not yet, or they did not play. */
    taMasuk: boolean | null;
    /** The next one: right behind when first (`depan`), otherwise right ahead. Null alone, or before a question closed. */
    selisih: { nama: string; poin: number; depan: boolean } | null;
    peran: "pemain";
    soal: SoalPublik | null;
    /** The option this player picked for the open question, or null. */
    pilih: number | null;
    /** Filled from the reveal on. */
    hasil: {
        benar: boolean;
        pilih: number | null;
        poin: number;
        bonus: number;
        benarIndeks: number;
        penjelasan: string;
    } | null;
    saya: BarisPapan | null;
    papan: BarisPapan[];
    kelompok: BarisKelompok[];
}

export type Lihat = LihatHost | LihatPemain;

export interface Simpanan {
    v: 3;
    sesiId: number;
    fase: Fase;
    pengaturan: PengaturanKuis;
    /** The questions themselves: the bank may change while a game runs. */
    dek: SoalKuis[];
    indeks: number;
    pemain: Pemain[];
    jawaban: Record<string, JawabanSoal>;
    rankAwal: Record<string, number>;
    aturan: AturanKuis;
    dinilai: number;
    dikeluarkan: Pemain[];
    ta: CatatanTA | null;
}
