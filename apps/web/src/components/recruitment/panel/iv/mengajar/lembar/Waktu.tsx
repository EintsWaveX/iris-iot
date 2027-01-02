/** The time of one teaching turn. Both examiners' screens read the same start and the same pauses, so they show the same clock. */
import { PauseIcon, PlayIcon } from "@phosphor-icons/react";
import { useTick } from "../../../../../../lib/app";
import { jamServer } from "../../../../../../lib/clock";
import type { Lang } from "../../../../../../lib/language";
import { jamAjar, jedaKe, type Ajar } from "../../../../../../lib/recruitment/interview/teaching";
import { bi } from "../../ivStrings";
import type { LembarKu } from "../../wawancara/lembar/useLembar";
import { jawab } from "./isi";
import { LK } from "./lembarKata";

export const mmss = (ms: number) =>
    [Math.floor(ms / 60_000), Math.floor(ms / 1000) % 60].map((n) => String(n).padStart(2, "0")).join(":");
/** How far the turn is, in milliseconds without the pauses */
export const lewatKini = (s: LembarKu) => jamAjar(s.d!.shared?.startedAt ?? null, s.isi.answers._jeda, jamServer());

export function Jam({ lang, s, tulis }: { lang: Lang; s: LembarKu; tulis: boolean }) {
    useTick(1000);
    const t = LK[lang],
        { minutes } = s.d!.template,
        { lewat, jalan } = lewatKini(s),
        sisa = minutes * 60_000 - lewat;
    return (
        <span className="flex flex-wrap items-center gap-3">
            <span className="pan-lwjam" role="timer" aria-label={t.sisa} data-nada={sisa < 0 ? "danger" : undefined}>
                <b>{sisa >= 0 ? mmss(sisa) : `+${mmss(-sisa)}`}</b>
                <span className="small">{sisa >= 0 ? t.dari(minutes) : t.lewat(minutes)}</span>
            </span>
            {tulis && (
                <button
                    type="button"
                    className="btn"
                    onClick={() => jawab(s, "_jeda", jedaKe(s.isi.answers._jeda, jamServer()))}
                >
                    {jalan ? <PauseIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
                    {jalan ? t.jeda : t.lanjut}
                </button>
            )}
        </span>
    );
}

/** The plan of the turn, with the part that is on now. */
export function Rencana({ lang, s, rencana }: { lang: Lang; s: LembarKu; rencana: Ajar["rencana"] }) {
    useTick(1000);
    return <Bagan lang={lang} rencana={rencana} menit={s.d!.shared?.startedAt ? lewatKini(s).lewat / 60_000 : -1} />;
}

/** The parts of a turn side by side, each as wide as it is long; `menit` says where the turn is, below 0 not begun. */
export function Bagan({ lang, rencana, menit }: { lang: Lang; rencana: Ajar["rencana"]; menit: number }) {
    const t = LK[lang];
    const mulai = rencana.map((_, i) => rencana.slice(0, i).reduce((n, r) => n + r.menit, 0));
    return (
        <ol className="pan-lmrencana" aria-label={t.rencana}>
            {rencana.map((r, i) => (
                <li
                    key={i}
                    style={{ flexGrow: r.menit }}
                    aria-current={
                        menit >= mulai[i]! && (menit < mulai[i]! + r.menit || i === rencana.length - 1)
                            ? "step"
                            : undefined
                    }
                >
                    <b>{bi(r.label, lang)}</b>
                    <span className="small">{t.menit(r.menit)}</span>
                </li>
            ))}
        </ol>
    );
}
