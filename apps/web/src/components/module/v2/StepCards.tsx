/** A module's steps as cards: number, name and how each stands. One Tab stop; the arrows, Home and End move. A closed step stays pressable: the page says why. */
import { useEffect, useRef, type KeyboardEvent } from "react";
import type { StepId } from "../useLangkah";

/** Finished, the one to do, open, closed behind another step, waiting on its own clock. */
export type Keadaan = "ok" | "now" | "open" | "lock" | "wait";

export default function StepCards({
    label,
    steps,
    step,
    nama,
    keadaan,
    kata,
    tutup,
    onGo,
}: {
    label: string;
    steps: StepId[];
    step: StepId;
    nama: Record<StepId, string>;
    keadaan: (s: StepId) => Keadaan;
    kata: (s: StepId) => string | null;
    tutup: (s: StepId) => boolean;
    onGo: (s: StepId) => void;
}) {
    const baris = useRef<HTMLDivElement>(null);
    // On a phone the cards scroll sideways: the open one must not stay out of sight.
    useEffect(() => {
        const el = baris.current,
            kini = el?.querySelector<HTMLElement>('[aria-selected="true"]');
        if (el && kini)
            el.scrollLeft +=
                kini.getBoundingClientRect().left -
                el.getBoundingClientRect().left -
                (el.clientWidth - kini.offsetWidth) / 2;
    }, [step, steps.length]);

    function pindah(e: KeyboardEvent, i: number) {
        const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: steps.length - 1 }[e.key];
        const s = j === undefined ? undefined : steps[(j + steps.length) % steps.length];
        if (!s) return;
        e.preventDefault();
        onGo(s);
        document.getElementById(`step-${s}`)?.focus({ preventScroll: true });
    }

    return (
        <div className="stp" role="tablist" aria-label={label} ref={baris}>
            {steps.map((s, i) => (
                <button
                    key={s}
                    type="button"
                    role="tab"
                    id={`step-${s}`}
                    aria-controls="modsteps-panel"
                    aria-selected={s === step}
                    aria-disabled={tutup(s) || undefined}
                    data-st={keadaan(s)}
                    tabIndex={s === step ? 0 : -1}
                    onClick={() => onGo(s)}
                    onKeyDown={(e) => pindah(e, i)}
                >
                    <span className="stp__n mono" aria-hidden="true">
                        {i + 1}
                    </span>
                    <span className="stp__t">
                        <b>{nama[s]}</b>
                        {kata(s) && <span className="small">{kata(s)}</span>}
                    </span>
                </button>
            ))}
        </div>
    );
}
