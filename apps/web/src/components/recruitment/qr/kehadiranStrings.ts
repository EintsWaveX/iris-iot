/** Kehadiran's own words, beside the shared ones in s2Strings (attend). */
import { dict } from "../../../lib/app";

export const HD = dict({
    id: {
        lewatQr: "Lewat QR",
        panitia: "Dicatat Panitia",
        kode: (jam: string) =>
            `Kode di layar bisa dipindai mulai ${jam} WIB, atau lebih awal kalau dibuka dari Layar QR.`,
        mulai: (hari: string) => `Kehadiran bisa dicatat mulai ${hari}.`,
        tayang: "Tayangkan Kode",
        cari: "Cari nama atau NIM",
        alasan: "Alasan",
        lain: "Alasan lain",
        catat: "Catat",
        hapus: "Hapus Kehadiran",
        hapusJudul: (n: string) => `Hapus kehadiran ${n}?`,
        hapusIsi: "Dia memindai kodenya sendiri. Setelah dihapus, dia harus memindai lagi atau dicatat Panitia.",
        memuat: "Memuat kehadiran…",
        gagal: "Kehadiran belum bisa dimuat",
        gagalIsi: "Server IRIS tidak menjawab.",
        coba: "Coba Lagi",
        aturan: {
            judul: "Aturan Kehadiran",
            isi: "Berlaku untuk scan QR dan catatan manual di First Meet.",
            buka: "Absensi dibuka sebelum acara selesai",
            menit: (n: number) => `${n} menit`,
            kini: (n: number) => `Absensi dibuka ${n} menit sebelum First Meet selesai.`,
            disimpan: "Aturan kehadiran tersimpan.",
        },
    },
    en: {
        lewatQr: "By QR",
        panitia: "Marked by the committee",
        kode: (jam: string) =>
            `The code on the screen can be scanned from ${jam} WIB, or earlier when it is opened on the QR Screen.`,
        mulai: (hari: string) => `Attendance can be marked from ${hari}.`,
        tayang: "Show the Code",
        cari: "Search by name or NIM",
        alasan: "Reason",
        lain: "Another reason",
        catat: "Mark",
        hapus: "Delete Attendance",
        hapusJudul: (n: string) => `Delete ${n}'s attendance?`,
        hapusIsi:
            "They scanned the code themselves. Once deleted, they have to scan again or be marked by the committee.",
        memuat: "Loading attendance…",
        gagal: "Attendance couldn't be loaded",
        gagalIsi: "The IRIS server is not answering.",
        coba: "Try Again",
        aturan: {
            judul: "Attendance Rules",
            isi: "For the QR scan and marks by hand at First Meet.",
            buka: "Attendance opens before the end",
            menit: (n: number) => `${n} minutes`,
            kini: (n: number) => `Attendance opens ${n} minutes before First Meet ends.`,
            disimpan: "Attendance rules saved.",
        },
    },
});
