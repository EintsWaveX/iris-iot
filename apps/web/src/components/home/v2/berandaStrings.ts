/** Beranda's own words (page 09); the lab's texts stay in profil/profilStrings.ts, the asisten's day in the Konsol's. */
import { dict } from "../../../lib/app";

export const BR = dict({
    id: {
        dasbor: "Ke Dasbor",
        praktikum: "Masuk ke Praktikum",
        jalan: (modul: string, kelompok: string | null) =>
            `${modul} sedang berjalan${kelompok ? ` untuk ${kelompok}` : ""}.`,
        asisten: (nama: string, kode: string) => `Asisten: ${nama} (${kode}).`,
        blank: (a: number, b: number) => `${a}/${b} blank kode benar.`,
        gagalT: "Profil Lab Belum Bisa Dimuat",
        gagalP: "Divisi, foto dan acara lab belum sampai. Bagian lain halaman ini tetap bisa dipakai.",
        hariGagal: "Jadwalmu hari ini belum bisa dimuat.",
        ulang: "Coba Lagi",
        acaraKosong: "Belum ada acara. Visitor tidak melihat bagian ini sampai ada satu.",
        acaraLede:
            "Dari workshop terbuka sampai pelatihan Asisten dan rekruitasi tiap tahun. Buka satu untuk melihat semua fotonya.",
        foto: (nama: string) => `Lihat foto ${nama}`,
    },
    en: {
        dasbor: "Go to Dashboard",
        praktikum: "Go to the Practicum",
        jalan: (modul: string, kelompok: string | null) => `${modul} is running${kelompok ? ` for ${kelompok}` : ""}.`,
        asisten: (nama: string, kode: string) => `Assistant: ${nama} (${kode}).`,
        blank: (a: number, b: number) => `${a}/${b} code blanks right.`,
        gagalT: "The Lab's Profile Could Not Load",
        gagalP: "The divisions, photos and events have not arrived. The rest of this page still works.",
        hariGagal: "Your day could not be loaded.",
        ulang: "Try Again",
        acaraKosong: "No events yet. Visitors do not see this part until there is one.",
        acaraLede:
            "From open workshops to assistant training and each year's recruitment. Open one to see all its photos.",
        foto: (nama: string) => `See the photo of ${nama}`,
    },
});
