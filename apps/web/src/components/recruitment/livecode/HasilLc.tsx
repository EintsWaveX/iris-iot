/**
 * The newest answer of the judge for one problem: the place in its queue, the samples of a Run Sample, the compiler's
 * words. A Submit only says that it was judged: a candidate never learns how it went (15 Nov 2026).
 */
import { CheckCircleIcon, CircleNotchIcon, UserSquareIcon, XCircleIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../lib/language";
import type { LccSub } from "../../../lib/recruitment/livecode/api";
import { LCC } from "./lccStrings";

/**
 * The Live Coding queue as a row of squares (livecode/QueueLane.tsx): one square per job in the judge's
 * queue, the front of the queue on the left, and the seat's own job a marker that slides left as the jobs
 * ahead finish. The row is capped so a long queue stays small; the jobs that do not fit are a count ("+3").
 */
export const LANE_MAX = 7;

interface Lane {
    /** Squares drawn, from 1 up to LANE_MAX */
    slots: number;
    /** The square (1 is the front) the seat's own job is in */
    me: number;
    /** Jobs ahead of the seat that do not fit in the row */
    hidden: number;
}

/**
 * `position` counts from 1 (the job being judged is 1); `total` is every job waiting or being judged,
 * or null when the server did not say. The row never shows fewer jobs than the seat's own place.
 */
export function laneOf(position: number | null, total: number | null, max = LANE_MAX): Lane | null {
    if (position === null || !Number.isInteger(position) || position < 1) return null;
    const all = Math.max(position, total ?? position);
    const slots = Math.min(all, max);
    const me = Math.min(position, slots);
    return { slots, me, hidden: position - me };
}

export default function HasilLc({
    lang,
    sub,
    position,
    queueTotal,
}: {
    lang: Lang;
    sub: LccSub;
    position: number | null;
    /** Every job waiting or being judged, for "number 3 of 7" and the row of squares */
    queueTotal: number;
}) {
    const t = LCC[lang];
    const tunggu = sub.status === "antre" || sub.status === "diambil";
    const gagal = sub.status === "gagal";
    const ce = sub.status === "selesai" && sub.compileLog !== null;
    const submit = sub.kind === "submit";
    const semua = sub.passed !== null && sub.passed === sub.total;
    const nada = tunggu ? "wait" : !gagal && !ce && (submit || semua) ? "ok" : "bad";
    const Ikon = { wait: CircleNotchIcon, ok: CheckCircleIcon, bad: XCircleIcon }[nada];
    const kata =
        sub.status === "antre"
            ? t.queued(position, queueTotal)
            : tunggu
              ? t.judging
              : gagal
                ? t.failedTitle
                : ce
                  ? t.compileError
                  : submit
                    ? t.submitted
                    : semua
                      ? t.allPassed
                      : t.somePassed(sub.passed ?? 0, sub.total ?? 0);
    const lane = sub.status === "antre" ? laneOf(position, queueTotal) : null;
    return (
        <div className="lck-hasil" data-nada={nada}>
            <Ikon weight={tunggu ? "bold" : "fill"} aria-hidden="true" />
            <div>
                <p>
                    <b>{submit ? t.submitResult : t.runResult}</b>
                    <span>{kata}</span>
                </p>
                {lane && (
                    <p className="lck-antre" aria-hidden="true">
                        {lane.hidden > 0 && <span className="small">+{lane.hidden}</span>}
                        {Array.from({ length: lane.slots }, (_, i) => (
                            <UserSquareIcon
                                key={i}
                                weight={i === lane.me - 1 ? "fill" : "regular"}
                                data-aku={i === lane.me - 1 || undefined}
                            />
                        ))}
                    </p>
                )}
                {gagal && <p className="small">{t.failedLede}</p>}
                {ce && (
                    <>
                        <p className="small">{t.compileErrorLede}</p>
                        <pre tabIndex={0}>{sub.compileLog}</pre>
                    </>
                )}
                {sub.verdicts.length > 0 && (
                    <ul>
                        {sub.verdicts.map((v, i) => (
                            <li key={i} className={`badge badge--${v === "ac" ? "ok" : "danger"}`}>
                                {t.sampleN(i + 1, t.verdict[v])}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
