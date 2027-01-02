/**
 * What the Lembar PDF is given and its own words in both languages. sheet-pdf.ts lays it out.
 */
// ===== Imports =====

import { winAnsi } from "../../pdf";
import type { IvStage, Verdict } from "./interview";

// ===== Types =====

export interface LembarPdfIsi {
    /** The language of the paper. */
    lang: "id" | "en";
    stage: IvStage;
    /** "Wawancara", "Tes Mengajar", "Presentasi Tubes" in the paper's language */
    stageNama: string;
    nama: string;
    nim: string;
    kelas: string | null;
    /** Where and when the CaAs sat (already formatted), or null */
    room: string | null;
    when: string | null;
    booth: number | null;
    /** Examiners and PJ of the booth, by code */
    penguji: string[];
    params: { key: string; label: string; min: number; max: number; weight: number }[];
    /** The name of each level, lowest first */
    levels: string[];
    /** Mean at or above the first is Fix Lolos, at or above the second Ragu-ragu (out of 100) */
    cut: [number, number];
    wideAt: number;
    sheets: {
        by: string;
        score: number;
        levels: Record<string, number>;
        /** Already formatted: "Senin 24 Nov · 09:41" */
        sentAt: string | null;
        /** Already formatted: "Selasa 25 Nov · 10:02 (2x)" */
        edited: string | null;
    }[];
    expected: number;
    mean: number | null;
    spread: number | null;
    wide: boolean;
    flag: boolean;
    verdict: Verdict | null;
    /** The verdict, or the case (Susulan or Gugur), in words */
    verdictText: string | null;
    /** Tes Tulis total and rank (Wawancara context) */
    tes: { total: number; rank: number | null; of: number } | null;
    concl: Record<string, string>;
    ba: string;
    other: string;
    catatan: {
        label: string | null;
        red: string[];
        plus: string[];
        final: string;
        notes: { who: string; text: string }[];
    } | null;
    /** The sheet's cards by group; answered and skipped only */
    groups: {
        label: string;
        items: { no: number; text: string; prio: string | null; answer: string; skipped: boolean }[];
    }[];
    cards: { total: number; answered: number; skipped: number };
    /**
     * Mengajar: what the pair wrote together. With it the paper has no mean, no scale and no table per examiner,
     * because Mengajar is decided on the conclusion.
     */
    ajar?: {
        varian: string | null;
        kesimpulan: string;
        tambahan: string;
        info: string;
        baris: { label: string; skor: string | null; teks: string }[];
        catatan: { t: string; text: string }[];
        kedua: { label: string; tanya: string[]; jawab: string }[];
    };
    /** When the paper is made (ISO) */
    madeAt: string;
}

// ===== Constants =====

export const KATA = {
    id: {
        lab: "LABORATORIUM IRIS",
        rek: "Rekrutmen Asisten",
        judul: (s: string) => `Lembar Penilaian ${s}`,
        cand: "CaAs",
        nim: "NIM",
        kelas: "Kelas",
        slot: "Slot",
        booth: (n: number) => `Meja ${n}`,
        crew: "Penguji",
        verdict: "Keputusan",
        none: "Belum ada keputusan",
        mean: "Rata-rata",
        gap: "Selisih",
        gapWide: "Selisih lebar",
        sheets: "Lembar masuk",
        tes: "Tes Tulis",
        rank: (r: number, o: number) => `peringkat ${r} dari ${o}`,
        strip: "Rata-rata terhadap garis keputusan (skala 0 sampai 100)",
        lines: (a: number, b: number) => `Fix Lolos mulai ${a} · Ragu-ragu mulai ${b} · di bawahnya Fix Cut`,
        meanMark: "rata-rata",
        flag: "Bendera merah: Attitude atau Komitmen rendah, Fix Lolos ditahan di Ragu-ragu.",
        params: "Penilaian per parameter",
        param: "Parameter",
        weightOf: (w: number) => `bobot ${w}`,
        total: "Skor lembar",
        concl: "Kesimpulan bersama",
        levelKey: "Tingkat",
        edited: "Diubah setelah dikirim",
        sentAt: "Dikirim",
        catatan: "Catatan khusus",
        label: "Label",
        red: "Catatan merah",
        plus: "Poin plus",
        finalNote: "Kesimpulan akhir",
        notes: "Catatan penguji dan panitia",
        roles: { pjDalam: "PJ dalam", pjLuar: "PJ luar", lain: "Panitia lain" } as Record<string, string>,
        ba: "Berita Acara",
        other: "Catatan lain",
        answers: "Jawaban wawancara",
        answersMeng: "Isi lembar",
        cardsLine: (a: number, s: number, t: number) =>
            `${a} dari ${t} kartu terisi${s ? `, ${s} dilewati` : ""}. Kartu yang kosong tidak dicetak.`,
        skipped: "Dilewati penguji",
        noAnswer: "-",
        signoff: "Pengesahan penguji",
        signLine: "Tanda tangan",
        dateLine: "Tanggal",
        page: (a: number, b: number) => `Halaman ${a} dari ${b}`,
        internal: "Dokumen internal panitia. Jangan dibagikan ke CaAs.",
        made: (d: string) => `Dibuat dengan IRIS pada ${d}`,
        ajar: {
            varian: "Varian",
            kesimpulan: "Kesimpulan",
            tambahan: "Catatan tambahan",
            info: "Informasi tambahan",
            baris: "Penilaian mengajar",
            catatan: "Catatan saat mengajar",
            kedua: "Tahap Kedua",
        },
        prio: { wajib: "WAJIB", penting: "PENTING", lewat: "BISA DILEWATI" } as Record<string, string>,
    },
    en: {
        lab: "IRIS LABORATORY",
        rek: "Assistant Recruitment",
        judul: (s: string) => `${s} Assessment Sheet`,
        cand: "CaAs",
        nim: "NIM",
        kelas: "Class",
        slot: "Slot",
        booth: (n: number) => `Booth ${n}`,
        crew: "Examiners",
        verdict: "Decision",
        none: "No decision yet",
        mean: "Mean",
        gap: "Gap",
        gapWide: "Wide gap",
        sheets: "Sheets in",
        tes: "Written test",
        rank: (r: number, o: number) => `rank ${r} of ${o}`,
        strip: "Mean against the decision lines (scale 0 to 100)",
        lines: (a: number, b: number) => `Fix Lolos from ${a} · Ragu-ragu from ${b} · below that Fix Cut`,
        meanMark: "mean",
        flag: "Red flag: Attitude or Komitmen rated low, so a Fix Lolos is held at Ragu-ragu.",
        params: "Scores by parameter",
        param: "Parameter",
        weightOf: (w: number) => `weight ${w}`,
        total: "Sheet score",
        concl: "Shared conclusion",
        levelKey: "Levels",
        edited: "Changed after it was sent",
        sentAt: "Sent",
        catatan: "Special notes",
        label: "Label",
        red: "Red notes",
        plus: "Plus points",
        finalNote: "Final conclusion",
        notes: "Notes from examiners and committee",
        roles: { pjDalam: "PJ inside", pjLuar: "PJ outside", lain: "Other committee" } as Record<string, string>,
        ba: "Incident report (Berita Acara)",
        other: "Other notes",
        answers: "Interview answers",
        answersMeng: "Sheet content",
        cardsLine: (a: number, s: number, t: number) =>
            `${a} of ${t} cards filled${s ? `, ${s} skipped` : ""}. Empty cards are not printed.`,
        skipped: "Skipped by the examiners",
        noAnswer: "-",
        signoff: "Examiner sign-off",
        signLine: "Signature",
        dateLine: "Date",
        page: (a: number, b: number) => `Page ${a} of ${b}`,
        internal: "Internal committee document. Do not share with CaAs.",
        made: (d: string) => `Made with IRIS on ${d}`,
        ajar: {
            varian: "Variant",
            kesimpulan: "Conclusion",
            tambahan: "More notes",
            info: "More information",
            baris: "Teaching scores",
            catatan: "Notes while teaching",
            kedua: "Second part",
        },
        prio: { wajib: "MUST ASK", penting: "IMPORTANT", lewat: "SKIPPABLE" } as Record<string, string>,
    },
} as const;

export const STAGE_CODE: Record<IvStage, string> = { wawancara: "WWC", mengajar: "MJR", tubes: "TBS" };

// ===== Functions =====

/** Helvetica's WinAnsi set, near enough: anything else becomes "?". */

/** "Lembar_Wawancara_1301234567_Nama-Belakang.pdf" */
export function namaBerkasLembar(i: Pick<LembarPdfIsi, "stage" | "nim" | "nama">): string {
    const slug = winAnsi(i.nama)
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^A-Za-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    const stage = i.stage === "wawancara" ? "Wawancara" : i.stage === "mengajar" ? "Mengajar" : "Tubes";
    return `Lembar_${stage}_${i.nim}${slug ? `_${slug}` : ""}.pdf`;
}
