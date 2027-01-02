/**
 * Words for the attendance reports: the session's Asisten Attendance and Score
 * Input blocks (Laporan), the semester table, and the person's counts in the
 * Tim drawer and Akun. Amounts come in as "Rp8.000" strings.
 */
import { dict } from "../../lib/app";
import type { StatusLive } from "../../lib/team/teaching-attendance";
import { tampil } from "../../lib/session/group-number";

export const H = dict({
    id: {
        // Session page, attendance
        attTitle: "Kehadiran Asisten",
        attStarted: (jam: string) => `Dimulai otomatis oleh IRIS ${jam}`,
        attClockKept: "Jam tidak digeser",
        attClockMoved: (dari: string, ke: string) => `Jam digeser dari ${dari} ke ${ke}`,
        attPj: (kode: string) => `PJ ${kode}`,
        copyText: "Salin Teks Laporan",
        textTitle: "Teks Laporan",
        copied: "Teks laporan disalin.",
        copyFail: "Gagal menyalin. Coba lagi.",
        colAsisten: "Asisten",
        colHere: "Hadir",
        colStatus: "Status",
        colCut: "Potongan",
        colNote: "Catatan",
        notPaid: "Tidak dibayar",
        attNone: "Sesi ini tidak ada catatan kehadiran.",
        tookOver: (nomor: number | null, kode: string, jam: string) =>
            `${nomor === null ? "Kelompoknya" : `Kelompok ${tampil(nomor)}`} diambil alih ${kode} ${jam}.`,
        changedBy: (kode: string, alasan: string) => `PJ ${kode}: ${alasan}`,
        mmCounted: "Dihitung Mangkir.",
        // Session page, score input
        scoreTitle: "Input Nilai",
        scoreHint: "Batas setiap kelompok: hari praktikum 23:59.",
        colGroup: "Kelompok",
        colSent: "Kirim Nilai",
        colSaved: "SeeLabs",
        viaRobot: (jam: string) => `Robot ${jam}`,
        viaHand: (jam: string) => `Tangan ${jam}`,
        saved: (jam: string) => `Tersimpan ${jam}`,
        lewat: (kode: string, alasan: string) => `lewat akun ${kode} (${alasan})`,
        alasanKedua: "kelompok kedua di sesi itu",
        alasanKetiga: (kode: string) => `sesi ketiga ${kode} hari itu`,
        dari: (kode: string) => ` (dari ${kode})`,
        sameDay: "Tepat Hari",
        lateIn: "Diinput Menyusul",
        lateOpen: "Lupa Input Nilai",
        open: "Belum Selesai",
        missing: (kirim: boolean, seelabs: boolean) =>
            kirim && seelabs ? "Kirim Nilai dan SeeLabs belum" : kirim ? "Kirim Nilai belum" : "SeeLabs belum",
        // Semester table
        semTitle: "Kehadiran Asisten Semester Ini",
        semNone: "Belum ada sesi yang dinilai kehadirannya.",
        colOnTime: "Tepat",
        colLate: "Telat",
        colMm: "Mangkir Mengajar",
        colMangkir: "Mangkir",
        colExcused: "Izin",
        colCuts: "Potongan",
        colLupa: "Lupa Input Nilai",
        lupaCount: (n: number, menyusul: number) => (menyusul > 0 ? `${n} (${menyusul} menyusul)` : String(n)),
        // Person counts (Tim drawer and Akun)
        teamTitle: "Kehadiran Mengajar",
        mineTitle: "Kehadiranku",
        mineHint: "Dari sesi yang sudah selesai semester ini.",
        cutsLine: "Potongan semester ini",
        unpaid: (n: number) => `${n} sesi tidak dibayar`,
        noCuts: "Tidak ada potongan",
        listEmpty: "Belum ada sesi telat, Mangkir, Izin atau Lupa Input Nilai di semester ini.",
        loadFail: "Gagal memuat kehadiran.",
        retry: "Coba Lagi",
        evLate: (m: number, rp: string) => `Telat ${m} Menit${rp ? ` · potong ${rp}` : ""}`,
        evMm: (jam: string, hitung: boolean, rp: string) =>
            `Mangkir Mengajar${jam ? `, hadir ${jam}` : ""}${hitung ? " · dihitung Mangkir" : rp ? ` · potong ${rp}` : ""}`,
        evMangkir: "Mangkir · sesi tidak dibayar",
        evIzin: "Izin",
        evNotHere: "Belum hadir",
        evSession: (slot: number | null) => (slot === null ? "Sesi Susulan" : `Sesi ${slot}`),
        evLupa: (nomor: number, kurang: string) => `Kelompok ${tampil(nomor)} · Lupa Input Nilai · ${kurang}`,
        evLupaLate: (nomor: number, kapan: string) =>
            `Kelompok ${tampil(nomor)} · Lupa Input Nilai · Diinput Menyusul ${kapan}`,
        kurangKirim: "Kirim Nilai belum",
        kurangSeelabs: "SeeLabs belum",
        kurangBoth: "Kirim Nilai dan SeeLabs belum",
    },
    en: {
        attTitle: "Assistant Attendance",
        attStarted: (jam: string) => `Started by IRIS at ${jam}`,
        attClockKept: "Clock not moved",
        attClockMoved: (dari: string, ke: string) => `Clock moved from ${dari} to ${ke}`,
        attPj: (kode: string) => `PJ ${kode}`,
        copyText: "Copy the Report Text",
        textTitle: "Report Text",
        copied: "Report text copied.",
        copyFail: "Couldn't copy. Try again.",
        colAsisten: "Assistant",
        colHere: "Here",
        colStatus: "Status",
        colCut: "Cut",
        colNote: "Note",
        notPaid: "Not paid",
        attNone: "This session has no attendance record.",
        tookOver: (nomor: number | null, kode: string, jam: string) =>
            `${kode} took over ${nomor === null ? "the group" : `Group ${tampil(nomor)}`} at ${jam}.`,
        changedBy: (kode: string, alasan: string) => `PJ ${kode}: ${alasan}`,
        mmCounted: "Counted as Mangkir.",
        scoreTitle: "Score Input",
        scoreHint: "Each group's limit: 23:59 on the practicum day.",
        colGroup: "Group",
        colSent: "Kirim Nilai",
        colSaved: "SeeLabs",
        viaRobot: (jam: string) => `Robot ${jam}`,
        viaHand: (jam: string) => `By hand ${jam}`,
        saved: (jam: string) => `Saved ${jam}`,
        lewat: (kode: string, alasan: string) => `through ${kode}'s account (${alasan})`,
        alasanKedua: "a second group in that session",
        alasanKetiga: (kode: string) => `${kode}'s third session that day`,
        dari: (kode: string) => ` (from ${kode})`,
        sameDay: "Same Day",
        lateIn: "Put In Late",
        lateOpen: "Lupa Input Nilai",
        open: "Not Done Yet",
        missing: (kirim: boolean, seelabs: boolean) =>
            kirim && seelabs ? "Kirim Nilai and SeeLabs missing" : kirim ? "Kirim Nilai missing" : "SeeLabs missing",
        semTitle: "Assistant Attendance This Semester",
        semNone: "No session has been judged for attendance yet.",
        colOnTime: "On Time",
        colLate: "Late",
        colMm: "Mangkir Mengajar",
        colMangkir: "Mangkir",
        colExcused: "Excused",
        colCuts: "Cuts",
        colLupa: "Lupa Input Nilai",
        lupaCount: (n: number, menyusul: number) => (menyusul > 0 ? `${n} (${menyusul} put in late)` : String(n)),
        teamTitle: "Teaching Attendance",
        mineTitle: "My Attendance",
        mineHint: "From finished sessions this semester.",
        cutsLine: "Cuts this semester",
        unpaid: (n: number) => `${n} ${n === 1 ? "session" : "sessions"} unpaid`,
        noCuts: "No cuts",
        listEmpty: "No late, Mangkir, excused or Lupa Input Nilai sessions this semester.",
        loadFail: "Couldn't load attendance.",
        retry: "Try Again",
        evLate: (m: number, rp: string) => `${m} Minutes Late${rp ? ` · ${rp} off` : ""}`,
        evMm: (jam: string, hitung: boolean, rp: string) =>
            `Mangkir Mengajar${jam ? `, here ${jam}` : ""}${hitung ? " · counted as Mangkir" : rp ? ` · ${rp} off` : ""}`,
        evMangkir: "Mangkir · session not paid",
        evIzin: "Excused",
        evNotHere: "Not here",
        evSession: (slot: number | null) => (slot === null ? "Make-up Session" : `Session ${slot}`),
        evLupa: (nomor: number, kurang: string) => `Group ${tampil(nomor)} · Lupa Input Nilai · ${kurang}`,
        evLupaLate: (nomor: number, kapan: string) =>
            `Group ${tampil(nomor)} · Lupa Input Nilai · Put In Late ${kapan}`,
        kurangKirim: "Kirim Nilai missing",
        kurangSeelabs: "SeeLabs missing",
        kurangBoth: "Kirim Nilai and SeeLabs missing",
    },
});

/** A status as its badge words, in each language. */
export function labelHadir(lang: "id" | "en", status: StatusLive, menit: number | null): string {
    const m = menit ?? 0;
    switch (status) {
        case "tepat":
            return { id: "Tepat Waktu", en: "On Time" }[lang];
        case "telat":
            return { id: `Telat ${m} Menit`, en: `${m} Minutes Late` }[lang];
        case "mm":
            return "Mangkir Mengajar";
        case "mangkir":
            return "Mangkir";
        case "izin":
            return lang === "en" ? "Excused" : "Izin";
        case "berjalan":
            return {
                id: `Belum Hadir · Telat ${m}`,
                en: `Not Here · ${m} Late`,
            }[lang];
        case "lewat":
            return {
                id: "Belum Hadir · Lewat Batas",
                en: "Not Here · Past the Limit",
            }[lang];
        default:
            return { id: "Belum Hadir", en: "Not Here Yet" }[lang];
    }
}

export const NADA_HADIR = {
    tepat: "ok",
    telat: "warn",
    mm: "danger",
    mangkir: "danger",
    izin: "violet",
    berjalan: "warn",
    lewat: "danger",
    belum: undefined,
    lepas: undefined,
} as const;
