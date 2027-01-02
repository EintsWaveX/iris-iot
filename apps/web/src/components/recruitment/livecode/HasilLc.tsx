/**
 * The newest answer of the judge for one problem: the place in its queue, the samples of a Run Sample, the compiler's
 * words. A Submit only says that it was judged: a candidate never learns how it went (15 Nov 2026).
 */
import { CheckCircleIcon, CircleNotchIcon, UserSquareIcon, XCircleIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../lib/language";
import type { LccSub } from "../../../lib/recruitment/livecode/api";
import { laneOf } from "../../../lib/recruitment/livecode/queue-lane";
import { LCC } from "./lccStrings";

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
