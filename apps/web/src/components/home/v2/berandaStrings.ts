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
    semuaAcara: (n: number) => `Lihat semua ${n} acara`,
    acaraKosong: "Belum ada acara. Visitor tidak melihat bagian ini sampai ada satu.",
    acaraLede:
      "Dari workshop terbuka sampai pelatihan Asisten dan rekruitasi tiap tahun. Buka satu untuk melihat semua fotonya.",
    foto: (nama: string) => `Lihat foto ${nama}`,
  },
  en: {
    dasbor: "Go to Dashboard",
    praktikum: "Go to the Practicum",
    jalan: (modul: string, kelompok: string | null) =>
      `${modul} is running${kelompok ? ` for ${kelompok}` : ""}.`,
    asisten: (nama: string, kode: string) => `Assistant: ${nama} (${kode}).`,
    blank: (a: number, b: number) => `${a}/${b} code blanks right.`,
    gagalT: "The Lab's Profile Could Not Load",
    gagalP: "The divisions, photos and events have not arrived. The rest of this page still works.",
    hariGagal: "Your day could not be loaded.",
    ulang: "Try Again",
    semuaAcara: (n: number) => `See all ${n} events`,
    acaraKosong: "No events yet. Visitors do not see this part until there is one.",
    acaraLede:
      "From open workshops to assistant training and each year's recruitment. Open one to see all its photos.",
    foto: (nama: string) => `See the photo of ${nama}`,
  },
  zh: {
    dasbor: "前往仪表盘",
    praktikum: "进入实验课",
    jalan: (modul: string, kelompok: string | null) =>
      `${modul} 正在进行${kelompok ? `，小组：${kelompok}` : ""}。`,
    asisten: (nama: string, kode: string) => `助教：${nama}（${kode}）。`,
    blank: (a: number, b: number) => `代码填空正确 ${a}/${b}。`,
    gagalT: "实验室介绍暂时无法加载",
    gagalP: "部门、照片和活动尚未载入，本页其他部分仍可使用。",
    hariGagal: "今天的安排暂时无法加载。",
    ulang: "重试",
    semuaAcara: (n: number) => `查看全部 ${n} 个活动`,
    acaraKosong: "还没有活动。有内容之前，访客看不到这一部分。",
    acaraLede: "从公开工作坊到助教培训和每年的招募。打开一个即可查看所有照片。",
    foto: (nama: string) => `查看 ${nama} 的照片`,
  },
});
