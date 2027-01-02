/**
 * First-visit coach marks for praktikan:
 * two short bubbles that point at the next step card and the Live card. Seen
 * once per browser (localStorage), skippable, and a step whose target is not
 * on the page is simply left out.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Lang } from "../../lib/language";
import { dict } from "../../lib/app";
import { DS } from "./dashStrings";

const KEY = "iris-coach-v2";

// The next step card and the Live card. Titles
// and text come from the dashboard strings.
const SEL = [".das-next", ".das-live .btn"];
const STEPS = Object.fromEntries(
    (Object.keys(DS) as Lang[]).map((l) => [l, DS[l].tour.map(([title, text], n) => ({ sel: SEL[n], title, text }))]),
) as Record<Lang, { sel: string; title: string; text: string }[]>;

const L = dict({
    id: { next: "Lanjut", done: "Selesai", skip: "Lewati" },
    en: { next: "Next", done: "Done", skip: "Skip" },
});

function seen(): boolean {
    try {
        return localStorage.getItem(KEY) === "1";
    } catch {
        return true;
    }
}

export default function CoachMarks({ lang }: { lang: Lang }) {
    const [i, setI] = useState<number | null>(null);
    const [rect, setRect] = useState<DOMRect | null>(null);
    const action = useRef<HTMLButtonElement>(null);
    const steps = STEPS[lang].filter((s) => typeof document !== "undefined" && document.querySelector(s.sel));

    useEffect(() => {
        if (seen()) return;
        // Give the mini-bar a moment to mount before measuring anything.
        const id = window.setTimeout(() => setI(0), 1200);
        return () => window.clearTimeout(id);
    }, []);

    const step = i !== null ? steps[i] : undefined;

    const measure = useCallback(() => {
        const el = step ? document.querySelector(step.sel) : null;
        setRect(el ? el.getBoundingClientRect() : null);
    }, [step]);

    useLayoutEffect(() => {
        if (!step) return;
        document.querySelector(step.sel)?.scrollIntoView({ block: "nearest" });
        measure();
        window.addEventListener("resize", measure);
        window.addEventListener("scroll", measure, true);
        return () => {
            window.removeEventListener("resize", measure);
            window.removeEventListener("scroll", measure, true);
        };
    }, [step, measure]);

    // Keyboard users land on the bubble's action straight away.
    const shown = rect !== null;
    useEffect(() => {
        if (shown) action.current?.focus({ preventScroll: true });
    }, [i, shown]);

    function end() {
        try {
            localStorage.setItem(KEY, "1");
        } catch {
            /* ignore */
        }
        setI(null);
    }

    if (i === null || !step || !rect) return null;
    const last = i >= steps.length - 1;
    const w = Math.min(360, window.innerWidth - 32);
    const below = rect.bottom + 14 + 150 < window.innerHeight;
    const left = Math.max(16, Math.min(rect.left + rect.width / 2 - w / 2, window.innerWidth - w - 16));
    const arrow = Math.max(18, Math.min(rect.left + rect.width / 2 - left, w - 18));
    const t = L[lang];

    return createPortal(
        <div className="v2">
            <div
                className="coach fixed inset-0 z-200 pointer-events-none"
                role="dialog"
                aria-live="polite"
                aria-label={step.title}
            >
                <span
                    className="fixed top-0 left-0 rounded-ctl border-2 border-accent transition-[transform,width,height] duration-300
                        shadow-[0_0_0_9999px_color-mix(in_srgb,var(--bg)_55%,transparent),0_0_24px_color-mix(in_srgb,var(--accent)_60%,transparent)]"
                    style={{
                        transform: `translate(${rect.left - 6}px, ${rect.top - 6}px)`,
                        width: rect.width + 12,
                        height: rect.height + 12,
                    }}
                />
                <div
                    className="fixed flex flex-col items-start gap-3 p-4 rounded-card border border-hairline-strong bg-elevated shadow-[0_18px_50px_rgb(var(--rgb-0-0-0)/45%)] pointer-events-auto animate-[rise_280ms_var(--ease-out)]"
                    style={{
                        left,
                        width: w,
                        top: below ? rect.bottom + 14 : undefined,
                        bottom: below ? undefined : window.innerHeight - rect.top + 14,
                    }}
                >
                    <i
                        className={`absolute size-3 border-t border-l border-hairline-strong bg-elevated ${below ? "-top-[7px] rotate-45" : "-bottom-[7px] rotate-225"}`}
                        style={{ left: arrow - 6 }}
                    />
                    <span className="badge">
                        {i + 1}/{steps.length}
                    </span>
                    <b className="text-[1.05rem]">{step.title}</b>
                    <p>{step.text}</p>
                    <div className="flex items-center justify-end gap-2 w-full">
                        <span className="flex gap-[5px] mr-auto" aria-hidden="true">
                            {steps.map((_, n) => (
                                <span
                                    key={n}
                                    className={`h-1.5 rounded-pill ${n === i ? "w-4.5 bg-accent" : "w-1.5 bg-surface-3"}`}
                                />
                            ))}
                        </span>
                        {!last && (
                            <button type="button" className="btn btn--ghost" onClick={end}>
                                {t.skip}
                            </button>
                        )}
                        <button
                            type="button"
                            className="btn btn--primary"
                            onClick={() => (last ? end() : setI(i + 1))}
                            ref={action}
                        >
                            {last ? t.done : t.next}
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    );
}
