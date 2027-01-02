/**
 * The clock in the navigation: the full date and the time,
 * ticking every second. The Tampilan panel sets when it shows: "auto"
 * hides it while the reader's own session runs (the session bar carries
 * the clock then), "on" always shows it, "off" never does. The date shows
 * from 1440px (styles/v2/shell.css .timer).
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { dict, tanggalPanjang } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { usePrefs } from "../../lib/prefs";
import { jamServer } from "../../lib/clock";

/**
 * The navigation clock's time text without building an Intl formatter.
 *
 * NavClock used `toLocaleTimeString("en-GB", {...})` every second, which constructs a new Intl.DateTimeFormat
 * each time: 1.2 ms on a 6x slower CPU, forever, plus the same again for the date. Hours, minutes and seconds
 * need no locale at all, so they are written by hand. The test holds this equal to the Intl text for every
 * second of a day.
 */

const two = (n: number): string => (n < 10 ? `0${n}` : `${n}`);

/** "21:05:09": local time, 24-hour, two digits each. Same text as the en-GB hour12:false format. */
export function clockTime(d: Date): string {
    return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
}

/** "2026-11-19": the local calendar day, the key the long date is cached under */
export function dayKey(d: Date): string {
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

const T = dict({ id: "Jam sekarang", en: "Current time" });

export default function NavClock({
    lang,
    inSession,
    children,
}: {
    lang: Lang;
    inSession: boolean;
    /** Put first inside the pill (the reconnect mark) */
    children?: ReactNode;
}) {
    const { clock } = usePrefs();
    const shown = clock !== "off" && !(clock === "auto" && inSession);
    const [now, setNow] = useState<Date | null>(null);
    useEffect(() => {
        // Nothing to tick while the clock is hidden (off, or the session bar carries it): no timer, no renders.
        if (!shown) return;
        // The site's time, so a laptop with a wrong clock still shows the lab's.
        const setelJam = () => setNow(new Date(jamServer()));
        setelJam();
        const id = window.setInterval(() => {
            // A hidden tab is not looking; the visibilitychange below catches up the moment it is
            if (!document.hidden) setelJam();
        }, 1000);
        document.addEventListener("visibilitychange", setelJam);
        return () => {
            window.clearInterval(id);
            document.removeEventListener("visibilitychange", setelJam);
        };
    }, [shown]);
    // The long date changes once a day: written once per day (and per language), not once a second
    const day = now ? dayKey(now) : "";
    const date = useMemo(() => (day ? tanggalPanjang(day, lang) : ""), [day, lang]);
    if (!now || !shown) return null;
    // Colons in every language ("02:14:26"), like the session strip.
    return (
        <span className="timer" role="timer" aria-label={`${T[lang]}: ${date}, ${clockTime(now)}`}>
            {children}
            <span className="text-muted font-body max-wide:hidden">{date} · </span>
            {clockTime(now)}
        </span>
    );
}
