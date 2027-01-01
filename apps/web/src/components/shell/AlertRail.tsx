/**
 * One rail for every page alert under the nav (offline, lab, live, TOT).
 * The first alert shows in full; the rest wait behind one chip, so two or
 * three notices never push the page below the first screen on a phone
 * (mockup 01-shell .rail; each notice is a v2/shell/RailRow).
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CaretDownIcon } from "@phosphor-icons/react";
import { dict } from "../../lib/app";
import type { Lang } from "../../lib/kelas";

const T = dict({
    id: {
        region: "Peringatan",
        more: (n: number) => `${n} Peringatan Lain`,
        less: "Sembunyikan",
    },
    en: {
        region: "Alerts",
        more: (n: number) => `${n} More Alert${n > 1 ? "s" : ""}`,
        less: "Hide",
    },
});

export default function AlertRail({ lang, children }: { lang: Lang; children: ReactNode }) {
    const t = T[lang];
    const rail = useRef<HTMLDivElement>(null);
    const [count, setCount] = useState(0);
    const [open, setOpen] = useState(false);

    // Each notice decides for itself whether to show, so count what landed
    useEffect(() => {
        const el = rail.current;
        if (!el) return;
        const tally = () => setCount(el.querySelectorAll(":scope > .rail__in:not(.rail__toggle)").length);
        tally();
        const watch = new MutationObserver(tally);
        watch.observe(el, { childList: true });
        return () => watch.disconnect();
    }, []);

    useEffect(() => {
        if (count < 2) setOpen(false);
    }, [count]);

    return (
        <div
            ref={rail}
            className="rail"
            role="region"
            aria-label={t.region}
            data-open={open ? "yes" : "no"}
            hidden={count === 0}
        >
            {children}
            {count > 1 && (
                <div className="wrap rail__in rail__toggle">
                    <button
                        type="button"
                        className="rail__more"
                        aria-expanded={open}
                        onClick={() => setOpen((v) => !v)}
                    >
                        {open ? t.less : t.more(count - 1)}
                        <CaretDownIcon className="caret" aria-hidden="true" />
                    </button>
                </div>
            )}
        </div>
    );
}
