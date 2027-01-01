/** One session's report: the words page 11 adds to `reports/strings.ts`. */
import { dict } from "../../../lib/app";

const id = {
    tabs: {
        kejadian: "Kejadian",
        nilai: "Nilai",
        asisten: "Asisten",
        tulis: "Laporan Tertulis",
        umpan: "Umpan Balik",
    },
    running: "Sesi masih berjalan. Angka di sini ikut berubah sampai sesi diakhiri.",
    export: "Ekspor",
    gone: "Mungkin sudah lewat semester. Buka Daftar Sesi untuk yang masih tersimpan.",
    fig: { hadir: "Hadir", nilai: "Nilai lengkap", blank: "Blank benar", delay: "Rata-rata delay" },
    byGroup: "Per Kelompok",
    delay: "Delay",
    // the shared note
    newer: (who: string, jam: string) =>
        `${who} menyimpan tulisan lain pukul ${jam} saat kamu menulis. Punyamu belum tersimpan.`,
    newerMine: (jam: string) =>
        `Kamu menyimpan tulisan lain pukul ${jam} dari tab atau perangkat lain. Yang di sini belum tersimpan.`,
    theirs: "Yang tersimpan",
    mine: "Tulisanmu di sini",
    both: "Gabungkan Keduanya",
    useMine: "Pakai Punyaku",
    useTheirs: "Pakai yang Tersimpan",
    tertinggal:
        "Tulisanmu di laporan sesi ini belum tersimpan. Buka lagi Laporan Tertulis sesi ini untuk menyimpannya.",
    retry: "Coba Lagi",
};
type Strings = typeof id;

const en: Strings = {
    tabs: {
        kejadian: "Incidents",
        nilai: "Scores",
        asisten: "Assistants",
        tulis: "Written Report",
        umpan: "Feedback",
    },
    running: "This session is still running. The figures here keep changing until it ends.",
    export: "Export",
    gone: "It may be from a past semester. Open the session list for the ones still kept.",
    fig: {
        hadir: "Present",
        nilai: "Scores complete",
        blank: "Blanks correct",
        delay: "Average delay",
    },
    byGroup: "By Group",
    delay: "Delay",
    newer: (who, jam) => `${who} saved a different text at ${jam} while you were writing. Yours is not saved yet.`,
    newerMine: (jam) =>
        `You saved a different text at ${jam} from another tab or device. The one here is not saved yet.`,
    theirs: "The saved text",
    mine: "Your text here",
    both: "Keep Both",
    useMine: "Use Mine",
    useTheirs: "Use the Saved One",
    tertinggal: "Your text in this session's report is not saved yet. Open its Written Report again to save it.",
    retry: "Try Again",
};

export const SS = dict({ id, en });
