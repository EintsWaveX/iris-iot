/**
 * Open Recruitment's dates, windows and countdown: the part of shared.tsx
 * with no stylesheet of its own, so the Home banner can use it without
 * pulling in the panel's CSS (recruitment-s2.css). shared.tsx re-exports all
 * of it, so every other caller is unchanged.
 */
import { jamServer } from "../../lib/clock";
import { useTick, tanggalPanjang } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { tanggalWib } from "../../lib/recruitment/gates";
import type { EventLite } from "../../lib/recruitment/types";
import { REC } from "./recruitmentStrings";

/** "Selasa, 27 Oktober 2026" */
export const tgl = (iso: string, lang: Lang) => tanggalPanjang(iso, lang);

/** An instant in full: "Selasa, 27 Oktober 2026, 14:05" */
export function saat(iso: string, lang: Lang): string {
    const w = tanggalWib(new Date(iso));
    return `${tgl(w.tanggal, lang)}, ${w.jam}`;
}

type Waktu = Pick<EventLite, "dayStart" | "dayEnd">;
type Rentang = Pick<EventLite, "startsOn" | "endsOn">;

/** The daily window, or "All day". */
export function jamAcara(e: Waktu, lang: Lang): string {
    const t = REC[lang].time;
    if (!e.dayStart) return t.allDay;
    return e.dayEnd ? t.hours(e.dayStart, e.dayEnd) : t.from(e.dayStart);
}

/** One date, or "from to" in full. */
export function rentangAcara(e: Rentang, lang: Lang): string {
    return e.startsOn === e.endsOn
        ? tgl(e.startsOn, lang)
        : REC[lang].time.range(tgl(e.startsOn, lang), tgl(e.endsOn, lang));
}

/** The date, plus the window when there is one. */
export function kapanAcara(e: Rentang & Waktu, lang: Lang): string {
    return e.dayStart ? `${rentangAcara(e, lang)} · ${jamAcara(e, lang)}` : rentangAcara(e, lang);
}

/** WIB today as "YYYY-MM-DD" by the server's clock, ticking over midnight. */
export function useHariIni(): string {
    useTick(30_000);
    return tanggalWib(new Date(jamServer())).tanggal;
}

/** The instant a WIB date and time is, as ms. */
export const wibMs = (tanggal: string, jam = "00:00") => Date.parse(`${tanggal}T${jam}:00+07:00`);
