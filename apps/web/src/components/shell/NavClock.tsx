/**
 * The clock in the navigation (Phase 9): the full date and the time,
 * ticking every second. The Tampilan panel sets when it shows: "auto"
 * hides it while the reader's own session runs (the session bar carries
 * the clock then), "on" always shows it, "off" never does. The date shows
 * from 1440px (styles/v2/shell.css .timer).
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { dict, tanggalPanjang } from "../../lib/app";
import { clockTime, dayKey } from "../../lib/clock-text";
import type { Lang } from "../../lib/kelas";
import { usePrefs } from "../../lib/prefs";
import { jamServer } from "../../lib/jam";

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
