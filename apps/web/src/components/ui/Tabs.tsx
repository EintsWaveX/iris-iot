import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";

interface Tab {
    id: string;
    label: string;
    icon?: ReactNode;
    n?: number | string;
    /** What its count says: warn wears amber. */
    tone?: "warn";
    /** How its part stands, as a dot with its name. */
    dot?: { tone: "ok" | "warn" | "bad"; label: string };
}

const STEP: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 };

/** The ARIA tab pattern: one Tab stop, arrows move and select and wrap. `vertical` stands it up (a rail). */
export default function Tabs(props: {
    label: string;
    tabs: Tab[];
    value: string;
    onChange(id: string): void;
    vertical?: boolean;
    /** The tabs show panels on this page: tab ids are `t-<id>`, their panels `p-<id>`. */
    panels?: boolean;
}) {
    const { tabs, value, onChange, vertical } = props;
    const refs = useRef<(HTMLButtonElement | null)[]>([]);
    const dariTombol = useRef(false);

    // On a phone the strip scrolls sideways: the open tab must not stay out of sight, also once a count makes the strip wider.
    const isi = tabs.map((t) => `${t.id}${t.n ?? ""}`).join();
    useEffect(() => {
        const el = refs.current[tabs.findIndex((t) => t.id === value)];
        const strip = el?.parentElement;
        if (el && strip)
            strip.scrollLeft +=
                el.getBoundingClientRect().left -
                strip.getBoundingClientRect().left -
                (strip.clientWidth - el.offsetWidth) / 2;
        // The focus follows the arrow keys once the tab really opened: a page may ask about unsaved edits first.
        if (dariTombol.current) el?.focus({ preventScroll: true });
        dariTombol.current = false;
    }, [value, isi]);

    function move(e: KeyboardEvent, i: number) {
        const along = vertical
            ? e.key === "ArrowDown" || e.key === "ArrowUp"
            : e.key === "ArrowRight" || e.key === "ArrowLeft";
        if (!along) return;
        e.preventDefault();
        const j = (i + STEP[e.key]! + tabs.length) % tabs.length;
        dariTombol.current = true;
        onChange(tabs[j]!.id);
    }

    return (
        <div
            className="tabs"
            role="tablist"
            aria-label={props.label}
            aria-orientation={vertical ? "vertical" : undefined}
        >
            {tabs.map((t, i) => (
                <button
                    key={t.id}
                    ref={(el) => void (refs.current[i] = el)}
                    type="button"
                    id={props.panels ? `t-${t.id}` : undefined}
                    aria-controls={props.panels ? `p-${t.id}` : undefined}
                    role="tab"
                    aria-selected={t.id === value}
                    data-tone={t.tone}
                    tabIndex={t.id === value ? 0 : -1}
                    data-tip={vertical ? (t.id === value ? "" : t.label) : undefined}
                    onClick={() => onChange(t.id)}
                    onKeyDown={(e) => move(e, i)}
                >
                    {t.icon}
                    <span>{t.label}</span>
                    {t.n !== undefined && <span className="n">{t.n}</span>}
                    {t.dot && <i className="tdot" data-tone={t.dot.tone} role="img" aria-label={t.dot.label} />}
                </button>
            ))}
        </div>
    );
}
