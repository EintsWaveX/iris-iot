/**
 * What every screen of the test shares (mockup 13-tes): the header with the part and its clock, the
 * cover that stops the page under it, tonight's parts, and the language where nothing runs.
 */
import { useEffect, useId, useRef, type ReactNode } from "react";
import {
    ArrowsClockwiseIcon,
    ArrowsOutIcon,
    CheckCircleIcon,
    CheckIcon,
    HandPalmIcon,
    PauseIcon,
    UploadSimpleIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import type { ClockRules, PartKey } from "../../../lib/recruitment/exam-types";
import type { Lang } from "../../../lib/kelas";
import { hms, tone } from "../../../lib/recruitment/seat-state";
import type { SaveState } from "../../../lib/recruitment/seat-answers";
import type { TestView } from "../../../lib/recruitment/seat-types";
import { tanggalWib } from "../../../lib/recruitment/gates";
import { focusBack } from "../../ui/focusBack";
import { LANGS } from "../../v2/shell/DisplayRows";
import { TS } from "./testStrings";

const jamWib = (ms: number) => tanggalWib(new Date(ms)).jam;

/** One screen of the test without its header: the v2 sheet around it, its content in the middle. */
export function Layar({ children }: { children: ReactNode }) {
    return (
        <div className="v2">
            <main id="main" className="tes">
                {children}
            </main>
        </div>
    );
}

/** The language changes in place: a reload would leave full screen. Only on screens where no part runs. */
export function Bahasa({ lang, onLang }: { lang: Lang; onLang: (to: Lang) => void }) {
    return (
        <span className="seg tes-bahasa" role="group" aria-label={TS[lang].language}>
            {LANGS.map(([v, l]) => (
                <button key={v} type="button" aria-pressed={v === lang} onClick={() => onLang(v)}>
                    {l}
                </button>
            ))}
        </span>
    );
}

/** The part's clock: gold, then red near the end, still while paused */
export function Waktu({
    left,
    frozen,
    label,
    jam,
    lang,
}: {
    left: number;
    /** When it turns gold and red (exam settings) */
    jam: ClockRules | null;
    frozen?: boolean;
    /** Instead of "time left", for a clock that has not started */
    label?: string;
    lang: Lang;
}) {
    const t = TS[lang].run;
    return (
        <span className="tes-waktu" role="timer" data-tone={frozen || !jam ? undefined : tone(left, jam)}>
            <span className="small">{label ?? (frozen ? t.paused : t.timeLeft)}</span>
            <b className="mono">{hms(left)}</b>
        </span>
    );
}

/** Whether the server has everything; only what goes wrong is read out. */
export function Simpan({ s, lang, ok }: { s: SaveState; lang: Lang; ok?: string }) {
    const t = TS[lang].run;
    const salah = s === "wait" || s === "closed";
    const Ikon = { ok: CheckIcon, ing: ArrowsClockwiseIcon, wait: WarningIcon, closed: WarningIcon }[s];
    return (
        <span className="tes-simpan small" data-s={s} aria-live={salah ? "polite" : "off"}>
            <Ikon aria-hidden="true" />
            {{ ok: ok ?? t.saved, ing: t.saving, wait: t.unsent, closed: t.closed }[s]}
        </span>
    );
}

export function Kepala({
    lang,
    plan,
    part,
    clock,
    children,
}: {
    lang: Lang;
    plan: TestView["plan"];
    part: PartKey;
    clock: ReactNode;
    /** The right side: the save state */
    children?: ReactNode;
}) {
    const t = TS[lang];
    const i = plan.findIndex((p) => p.key === part);
    return (
        <header className="tes-kepala">
            <div className="tes-kepala__id">
                <img src="/brand/iris-logo-mark.png" alt="IRIS" width="62" height="28" />
                <span>
                    <b>{t.part[part].l}</b>
                    <span className="small">{t.run.partOf(i + 1, plan.length)}</span>
                </span>
            </div>
            {clock}
            <div className="tes-kepala__simpan">{children}</div>
            <div className="tes-jalur" aria-hidden="true">
                {plan.map((p, k) => (
                    <i key={p.key} data-st={k < i ? "selesai" : k === i ? "kini" : undefined} />
                ))}
            </div>
        </header>
    );
}

const IKON = {
    keluar: ArrowsOutIcon,
    jeda: PauseIcon,
    ditahan: HandPalmIcon,
    kirim: UploadSimpleIcon,
    habis: CheckCircleIcon,
};

/** Over the test: it takes the keyboard while it is up and gives it back to the field it came from. The page under it must be `inert`. */
export function Tutup({
    kind,
    title,
    body,
    note,
    clock,
    action,
}: {
    kind: keyof typeof IKON;
    title: string;
    body: string;
    note?: string;
    clock?: ReactNode;
    action?: { label: string; on: () => void };
}) {
    const ref = useRef<HTMLDivElement>(null);
    const id = useId();
    useEffect(() => {
        const dari = document.activeElement as HTMLElement | null;
        (ref.current?.querySelector("button") ?? ref.current)?.focus();
        return () => focusBack(dari);
    }, []);
    const Ikon = IKON[kind];
    return (
        <div className="v2">
            <div
                ref={ref}
                className="tes-tutup"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby={id}
                aria-describedby={`${id}b`}
                tabIndex={-1}
                data-kind={kind}
            >
                <div className="card">
                    <Ikon aria-hidden="true" />
                    <h2 id={id}>{title}</h2>
                    <p id={`${id}b`}>{body}</p>
                    {clock}
                    {action && (
                        <button type="button" className="btn btn--primary btn--lg" onClick={action.on}>
                            {action.label}
                        </button>
                    )}
                    {note && <p className="small">{note}</p>}
                </div>
            </div>
        </div>
    );
}

/** What became of a part for this seat: when it ended and how, or null when it never ran. */
export function nasibBagian(tv: TestView, k: PartKey, lang: Lang): string | null {
    const f = TS[lang].fin;
    const { seat, room } = tv;
    const at = seat?.done[k];
    if (at != null) return f.handed(jamWib(at));
    if (k !== "livecode" && tv.closedElsewhere.includes(k)) return TS[lang].lobby.doneElsewhere;
    const r = room?.runs[k];
    if (k === "livecode" ? !r : seat?.started[k] === undefined) return null;
    return r?.endedAt != null ? f.timeUp(jamWib(r.endedAt)) : f.saved;
}
