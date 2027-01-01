/**
 * The TP calendar (2026-10-21, the LMS Kalender's, inside IRIS): Jadwal's
 * Kalender for Asisten, the Dasbor's for Praktikan.
 */
const id = {
    judul: "Kalender",
    lede: "Jendela TP dan minggu praktikum tiap modul, dari jadwal IRIS.",
    ledeKu: "Jendela TP, minggu modul, dan hari praktikummu.",
    buka: "Kalender",
    bulanLalu: "Bulan lalu",
    bulanDepan: "Bulan depan",
    bulanIni: "Bulan Ini",
    hariPendek: ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"],
    hariIni: "Hari ini",
    tp: (m: number) => `TP Modul ${m}`,
    modul: (m: number) => `Minggu Modul ${m}`,
    tunda: "Tanpa Praktikum",
    praktikum: (m: number) => `Praktikum Modul ${m}`,
    legend: {
        tp: "Jendela TP",
        modul: "Minggu modul",
        tunda: "Minggu tanpa praktikum",
        praktikum: "Praktikummu",
    },
    diperpanjang: "diperpanjang untukmu",
    libur: "slotmu libur hari itu, tunggu kabar dari Asisten",
    bukaTutup: (a: string, b: string) => `Dibuka ${a}, ditutup ${b}`,
    sampai: (a: string, b: string) => `${a} sampai ${b}`,
    pada: (w: string, j: string) => `${w} · ${j}`,
    berikutnya: "Berikutnya",
    kosong: "Belum ada jendela TP, jadi kalendernya masih kosong.",
    kosongBerikut: "Tidak ada lagi yang dijadwalkan semester ini.",
    hariKosong: "Tidak ada acara.",
    pilihHari: "Pilih tanggal untuk melihat acaranya.",
    gagal: "Kalender belum bisa dimuat.",
    coba: "Coba Lagi",
};

type KalenderT = typeof id;

const en: KalenderT = {
    judul: "Calendar",
    lede: "Each module's TP window and practicum week, from IRIS's schedule.",
    ledeKu: "TP windows, module weeks and your practicum days.",
    buka: "Calendar",
    bulanLalu: "Previous month",
    bulanDepan: "Next month",
    bulanIni: "This Month",
    hariPendek: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    hariIni: "Today",
    tp: (m) => `TP Module ${m}`,
    modul: (m) => `Module ${m} Week`,
    tunda: "No Practicum",
    praktikum: (m) => `Module ${m} Practicum`,
    legend: {
        tp: "TP window",
        modul: "Module week",
        tunda: "Week without practicum",
        praktikum: "Your practicum",
    },
    diperpanjang: "extended for you",
    libur: "your slot is off that day, wait for word from your Asisten",
    bukaTutup: (a, b) => `Opens ${a}, closes ${b}`,
    sampai: (a, b) => `${a} to ${b}`,
    pada: (w, j) => `${w} · ${j}`,
    berikutnya: "Coming Up",
    kosong: "No TP windows yet, so the calendar is still empty.",
    kosongBerikut: "Nothing else is scheduled this semester.",
    hariKosong: "Nothing on this day.",
    pilihHari: "Pick a date to see what's on.",
    gagal: "The calendar couldn't load.",
    coba: "Try Again",
};

export const KAL: Record<"id" | "en", KalenderT> = { id, en };
