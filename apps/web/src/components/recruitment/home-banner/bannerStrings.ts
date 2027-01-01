/** The Home recruitment banner's words (prompt 03), one set of lines per viewer. */
import { dict } from "../../../lib/app";

export const BN = dict({
    id: {
        label: "Open Recruitment Asisten IRIS 2026",
        openNow: "Lagi Dibuka!",
        visitor: {
            title: "Mau jadi Asisten IRIS berikutnya?",
            hint: (a: string, b: string) =>
                `Pendaftaran dibuka ${a} sampai ${b} lewat Google Form tim, untuk Praktikan semester ini.`,
            soon: (a: string) => `Pendaftaran dibuka ${a} lewat Google Form tim, untuk Praktikan semester ini.`,
            stages: "Lihat Tahapan",
            signIn: "Daftar lewat Google Form",
        },
        praktikan: {
            title: "Pendaftaran Asisten sedang dibuka",
            hint: (d: string, jam: string) =>
                `Tutup ${d} pukul ${jam} WIB. Isi Google Form tim, lalu gabung grup LINE CaAs. Panitia membuatkan akun IRIS-mu.`,
            closesIn: "Tutup dalam",
            closesAria: "Pendaftaran tutup dalam",
            stages: "Lihat Tahapan",
            apply: "Daftar lewat Google Form",
        },
        candidate: {
            applied: "Berkasmu sedang diperiksa",
            revision: "Admin meminta perbaikan berkasmu",
            envelopeTitle: "Ada amplop untukmu",
            stage: (s: string) => `Tahapmu sekarang: ${s}`,
            accepted: "Selamat datang di IRIS",
            next: (t: string, when: string) => `Berikutnya: ${t}, ${when}.`,
            nothing: "Belum ada acara berikutnya. Kabarnya muncul di sini.",
            envelope: "Ada amplop tersegel menunggumu",
            open: "Buka Rekrutmen",
            fix: "Perbaiki Berkas",
            stages: "Tahapan",
        },
        cut: {
            title: (s: string) => `Terima kasih sudah ikut sampai ${s}`,
            hint: "Perjalananmu tetap bisa kamu lihat. Pesan ini hilang dari Beranda seminggu setelah pengumuman.",
            journey: "Lihat Perjalananku",
        },
        panitia: {
            title: (seat: string) => (seat ? `Panitia ${seat}` : "Panitia Open Recruitment"),
            today: (names: string) => `Hari ini: ${names}.`,
            none: "Hari ini tidak ada acara rekrutmen.",
            applicants: "pendaftar",
            waiting: "menunggu verifikasi",
            panel: "Buka Panel",
        },
        asisten: {
            title: "Open Recruitment sedang berjalan",
            today: (names: string) => `Hari ini: ${names}.`,
            calendar: "Lihat Kalender",
        },
    },
    en: {
        label: "IRIS Asisten Open Recruitment 2026",
        openNow: "Open Now!",
        visitor: {
            title: "Want to be the next IRIS Asisten?",
            hint: (a: string, b: string) =>
                `Registration runs ${a} to ${b} through the team's Google Form, for this semester's Praktikan.`,
            soon: (a: string) =>
                `Registration opens ${a} through the team's Google Form, for this semester's Praktikan.`,
            stages: "See the Stages",
            signIn: "Apply With the Google Form",
        },
        praktikan: {
            title: "Asisten registration is open",
            hint: (d: string, jam: string) =>
                `Closes ${d} at ${jam} WIB. Fill in the team's Google Form, then join the CaAs LINE group. Panitia create your IRIS account.`,
            closesIn: "Closes in",
            closesAria: "Registration closes in",
            stages: "See the Stages",
            apply: "Apply With the Google Form",
        },
        candidate: {
            applied: "Your documents are being checked",
            revision: "Admin asked for a fix to your documents",
            envelopeTitle: "There is an envelope for you",
            stage: (s: string) => `Your stage now: ${s}`,
            accepted: "Welcome to IRIS",
            next: (t: string, when: string) => `Next: ${t}, ${when}.`,
            nothing: "Nothing is scheduled next yet. The news shows up here.",
            envelope: "A sealed envelope is waiting for you",
            open: "Open Recruitment",
            fix: "Fix My Documents",
            stages: "Stages",
        },
        cut: {
            title: (s: string) => `Thank you for coming as far as ${s}`,
            hint: "You can still look back at your journey. This note leaves Home a week after the announcement.",
            journey: "See My Journey",
        },
        panitia: {
            title: (seat: string) => (seat ? `${seat} Panitia` : "Open Recruitment Panitia"),
            today: (names: string) => `Today: ${names}.`,
            none: "No recruitment events today.",
            applicants: "applicants",
            waiting: "awaiting checks",
            panel: "Open Panel",
        },
        asisten: {
            title: "Open Recruitment is running",
            today: (names: string) => `Today: ${names}.`,
            calendar: "See the Calendar",
        },
    },
});
