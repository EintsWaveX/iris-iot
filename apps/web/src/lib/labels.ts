/**
 * The words for the practicum's units, written out in full in each
 * interface language (no abbreviations such as K1, G1, M3,
 * INTER, Prep or mnt anywhere in the interface). Browser-safe.
 */
import type { Kelas, Lang } from "./language.js";
import { divisiKepala, type HakKey, type Inti, type Kategori, type StatusOrang, type Tier } from "./rights.js";
import { tampil } from "./session/group-number.js";

/** "Modul 2", "Module 2" */
export function modulLabel(n: number, lang: Lang): string {
    return lang === "en" ? `Module ${n}` : `Modul ${n}`;
}

/** One short string in both languages, for a lone label that doesn't
 *  merit its own dict() table. */
export function tri(lang: Lang, id: string, en: string): string {
    return lang === "en" ? en : id;
}

/** The word every empty value shows (ui/Nil.tsx draws it muted). */
export function nil(lang: Lang): string {
    return tri(lang, "Belum ada", "None yet");
}

/** "Slot 2", the same in both languages */
export function slotLabel(n: number): string {
    return `Slot ${n}`;
}

/** "Kelompok 3", "Group 3" */
export function kelompokLabel(n: number, lang: Lang, kelompokDari?: number): string {
    const no = tampil(n, kelompokDari);
    return lang === "en" ? `Group ${no}` : `Kelompok ${no}`;
}

/** A group's SeeLabs KLP, "KLP 6" (null when not matched yet). A value
 *  already written "KLP-07" reads "KLP 07", never "KLP KLP-07". */
export function klpLabel(klp: string | null | undefined): string | null {
    const v = (klp ?? "").trim().replace(/^klp[\s\-_:]*/i, "");
    return v ? `KLP ${v}` : null;
}

/** A group number with its KLP for lists: "1 (KLP 6)", or "1". */
export function nomorKlp(n: number, klp: string | null | undefined): string {
    const l = klpLabel(klp);
    return l ? `${n} (${l})` : String(n);
}

/** "Reguler", "Regular"; "Internasional", "International" */
export function kelasLabel(k: Kelas, lang: Lang): string {
    if (k === "internasional") {
        return lang === "en" ? "International" : "Internasional";
    }
    return lang === "en" ? "Regular" : "Reguler";
}

/** "30 menit", "30 minutes" (one: "1 minute") */
export function menitLabel(n: number, lang: Lang): string {
    if (lang === "en") return n === 1 ? "1 minute" : `${n} minutes`;
    return `${n} menit`;
}

/** "58 detik", "58 seconds" (one: "1 second") */
export function detikLabel(n: number, lang: Lang): string {
    if (lang === "en") return n === 1 ? "1 second" : `${n} seconds`;
    return `${n} detik`;
}

function en(n: number, unit: string): string {
    return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

/** A length of time in words: "2 jam 5 menit", "2 hours 5 minutes".
 *  Days show with hours, hours with minutes, and anything
 *  under an hour in minutes. */
export function durasiLabel(totalMenit: number, lang: Lang): string {
    const m = Math.max(0, Math.round(totalMenit));
    const d = Math.floor(m / 1440);
    const h = Math.floor((m % 1440) / 60);
    const mm = m % 60;
    if (d > 0) {
        if (lang === "en") return h ? `${en(d, "day")} ${en(h, "hour")}` : en(d, "day");
        return h ? `${d} hari ${h} jam` : `${d} hari`;
    }
    if (h > 0) {
        if (lang === "en") return mm ? `${en(h, "hour")} ${en(mm, "minute")}` : en(h, "hour");
        return mm ? `${h} jam ${mm} menit` : `${h} jam`;
    }
    return menitLabel(mm, lang);
}

/** How long ago, the one way IRIS writes history: "00:04:12 lalu",
 *  "2 hari (03:14:07) lalu", and past 30 days "lebih dari 30 hari lalu". */
export function laluLabel(detik: number, lang: Lang): string {
    const s = Math.max(0, Math.floor(detik));
    if (s > 30 * 86400) {
        if (lang === "en") return "more than 30 days ago";
        return "lebih dari 30 hari lalu";
    }
    const d = Math.floor(s / 86400);
    const jms = [Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60]
        .map((n) => String(n).padStart(2, "0"))
        .join(":");
    if (!d) {
        if (lang === "en") return `${jms} ago`;
        return `${jms} lalu`;
    }
    if (lang === "en") return `${en(d, "day")} (${jms}) ago`;
    return `${d} hari (${jms}) lalu`;
}

/** "Senin", "Monday" (1 = Senin ... 6 = Sabtu, 0 = Minggu) */
export function hariLabel(h: number, lang: Lang): string {
    const id = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    const en = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    return (lang === "en" ? en : id)[h] ?? String(h);
}

type Dua = readonly [id: string, en: string];
const pick = (t: Dua, lang: Lang) => (lang === "en" ? t[1] : t[0]);

const TIER: Record<Tier, Dua> = {
    admin: ["Admin", "Admin"],
    pengelola: ["Pengelola", "Manager"],
    asisten: ["Asisten", "Assistant"],
};

/** The tier (role) a position gives: Admin, Pengelola, Asisten. */
export function tierLabel(t: Tier, lang: Lang): string {
    return pick(TIER[t] ?? TIER.asisten, lang);
}

const JABATAN: Record<Inti | "kepala" | "anggota", Dua> = {
    ketua: ["Koordinator Asisten", "Assistant Coordinator"],
    wakil: ["Wakil Koordinator Asisten", "Vice Assistant Coordinator"],
    sekretaris: ["Sekretaris", "Secretary"],
    bendahara: ["Bendahara", "Treasurer"],
    kepala: ["Kepala Divisi", "Division Chief"],
    anggota: ["Anggota Divisi", "Division Member"],
};

/** A head role's name: "Bendahara", "Kepala Divisi ARD". */
export function kategoriLabel(k: Kategori, lang: Lang): string {
    const div = divisiKepala(k);
    if (!div) return pick(JABATAN[k as Inti], lang);
    return `${pick(JABATAN.kepala, lang)} ${div}`;
}

/** A person's position: their head role, or "Anggota Divisi ASO". */
export function jabatanLabel(k: Kategori | null, divisi: string | null, lang: Lang): string {
    if (k) return kategoriLabel(k, lang);
    const base = pick(JABATAN.anggota, lang);
    if (!divisi) return base;
    return `${base} ${divisi}`;
}

const STATUS: Record<StatusOrang, Dua> = {
    aktif: ["Aktif", "Active"],
    cuti: ["Cuti", "On Leave"],
    nonaktif: ["Nonaktif", "Inactive"],
    alumni: ["Alumni", "Alumni"],
};

/** A person's membership status. */
export function statusOrangLabel(s: StatusOrang, lang: Lang): string {
    return pick(STATUS[s] ?? STATUS.aktif, lang);
}

/** A person's position as the Tim data stores it (Indonesian and English). */
export function divisiLabel(d: { id: string; en: string }, lang: Lang): string {
    return d[lang];
}

const HAK_NAMA: Record<HakKey, Dua> = {
    own: ["Slot Sendiri", "Own Slot"],
    pair: ["Pasangan", "Pairing"],
    jadwal: ["Jadwal", "Schedule"],
    server: ["Kendali Server", "Server Control"],
    full: ["Server Lengkap", "Full Server"],
    tim: ["Tim", "Team"],
    kode: ["Kode Jurnal", "Journal Code"],
    tp: ["Kelola TP", "Run TP"],
    hadir: ["Kehadiran", "Attendance"],
    audit: ["Audit", "Audit"],
    profil: ["Profil Lab", "Lab Profile"],
};

/** A right's short name. */
export const hakLabel = (k: HakKey, lang: Lang): string => pick(HAK_NAMA[k], lang);
