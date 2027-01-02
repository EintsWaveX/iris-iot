/**
 * What ZSH says about the whole site: maintenance, one announcement, and the parts that are closed. Each is a row of
 * `pengaturan` and starts and ends by the clock, so nothing has to run at that moment and a restart changes nothing.
 * Pure: the guard (server/zsh-jaga.ts) decides with it, the panel and the row under the header read it.
 */

// ===== Imports =====
import type { Lang } from "./language.js";

// ===== Types =====
export interface Maintenance {
    message: string;
    /** Milliseconds; null: at once, and until it is ended by hand. */
    from: number | null;
    until: number | null;
}
export interface Announcement {
    /** When it was written: a reader puts away this one, not the next. */
    id: number;
    /** English may be empty: the Indonesian is shown then. */
    text: { id: string; en: string };
    tone: (typeof TONES)[number];
    audience: (typeof AUDIENCES)[number];
    until: number;
}
export type PartId = keyof typeof PARTS;
/** The closed parts, each with the moment it opens by itself, or null for by hand. */
export type ClosedParts = Partial<Record<PartId, number | null>>;
export interface SiteState {
    maintenance: Maintenance | null;
    announcement: Announcement | null;
    closed: ClosedParts;
}
/** What one page is told (GET /api/site). */
export interface SiteNotice {
    /** The page that asked is closed for this reader now. */
    shut: boolean;
    /** Maintenance that is still to come. */
    planned: { from: number; until: number | null } | null;
    announcement: Pick<Announcement, "id" | "text" | "tone"> | null;
}

// ===== Constants =====
export const SITE_KEYS = { maintenance: "perawatan", announcement: "pengumuman", closed: "bagian_tutup" } as const;
export const TONES = ["info", "warn"] as const;
export const AUDIENCES = ["semua", "asisten", "praktikan"] as const;
/** Its pages (without /en) and the calls only they make; what other pages share stays open. */
export const PARTS = {
    rekrutmen: {
        name: { id: "Rekrutmen", en: "Recruitment" },
        what: "Semua halaman rekrutmen, juga panel panitia dan ruang ujian.",
        paths: /^\/(recruitment|api\/recruitment|ujian)(\/|$)/,
    },
    tp: {
        name: { id: "Pengumpulan TP", en: "TP submission" },
        what: "Halaman TP dan unggahan filenya. Penilaian tetap jalan.",
        paths: /^\/(tp\/?|api\/tp\/(tiket|unggah))$/,
    },
    modul: {
        name: { id: "Modul", en: "Modules" },
        what: "Halaman modul, kode dan jawaban kelompok. Konsol tetap jalan.",
        paths: /^\/(modules(\/.*)?|api\/modul\/(draft|cek|unduh|kode|kunci))$/,
    },
    kuis: {
        name: { id: "Kuis", en: "Quiz" },
        what: "Halaman kuis di games.irisiotlab.com dan ruang mainnya.",
        paths: /^\/kuis(\/|$)/,
    },
    laporan: {
        name: { id: "Laporan", en: "Reports" },
        what: "Riwayat sesi, rekap dan dokumen laporan.",
        paths: /^\/(reports(\/.*)?|api\/session\/(rekap|dokumen|riwayat))$/,
    },
} as const;

// ===== Helpers =====
const time = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const isRunning = (x: { from?: number | null; until: number | null }, now: number): boolean =>
    (x.from ?? 0) <= now && (x.until === null || x.until > now);

/** The stored settings, without what is already over. Anything that is not in the right shape counts as off. */
export function readSiteState(stored: Record<string, unknown>, now: number): SiteState {
    const field = (key: string) => (stored[key] ?? {}) as Record<string, unknown>;
    const [m, a, c] = [field(SITE_KEYS.maintenance), field(SITE_KEYS.announcement), field(SITE_KEYS.closed)];
    const maintenance = { message: String(m.pesan ?? ""), from: time(m.mulai), until: time(m.sampai) };
    const text = (a.isi ?? {}) as Record<string, unknown>;
    const until = time(a.sampai) ?? 0;
    return {
        maintenance: m.nyala === true && (maintenance.until ?? Infinity) > now ? maintenance : null,
        announcement:
            until > now && text.id
                ? {
                      id: time(a.dibuat) ?? 0,
                      text: { id: String(text.id), en: String(text.en ?? "") },
                      tone: TONES.find((x) => x === a.nada) ?? "info",
                      audience: AUDIENCES.find((x) => x === a.untuk) ?? "semua",
                      until,
                  }
                : null,
        closed: Object.fromEntries(
            Object.keys(PARTS).flatMap((id) => {
                const part = c[id] as { sampai?: unknown } | null | undefined;
                return part && (time(part.sampai) ?? Infinity) > now ? [[id, time(part.sampai)]] : [];
            }),
        ),
    };
}

/** Maintenance that is running now, or null. */
export const runningMaintenance = (s: SiteState, now: number): Maintenance | null =>
    s.maintenance && isRunning(s.maintenance, now) ? s.maintenance : null;

/** The closed part this address belongs to, or null. */
export function closedPart(s: SiteState, path: string, now: number): { part: PartId; until: number | null } | null {
    const bare = path.replace(/^\/en(?=\/)/, "");
    const part = (Object.keys(s.closed) as PartId[]).find((id) => PARTS[id].paths.test(bare));
    const until = part ? s.closed[part]! : null;
    return part && isRunning({ until }, now) ? { part, until } : null;
}

/** "14:30 WIB", with the day in front of it when that is not today. */
export function whenWords(ms: number, now: number, lang: Lang): string {
    const say = (at: number, o: Intl.DateTimeFormatOptions) =>
        new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "id-ID", { timeZone: "Asia/Jakarta", ...o }).format(at);
    const day = (at: number) => say(at, { day: "numeric", month: "long" });
    const clock = say(ms, { hour: "2-digit", minute: "2-digit", hour12: false }).replace(".", ":");
    return `${day(ms) === day(now) ? "" : `${day(ms)} `}${clock} WIB`;
}
