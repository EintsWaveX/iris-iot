/**
 * One CaAs's Tes Tulis in full: the total, each part, every question and the Live Coding problems. Panitia only: the CaAs never sees any
 * of it, in any form.
 */
import type { Lang } from "../../../../lib/language";
import type { TesDetail } from "../../../../lib/recruitment/exam/score-api";
import Badge from "../../../ui/Badge";
import { PN } from "../tes/penilaian/penilaianStrings";
import { CW } from "./cutWhyStrings";

const NADA = {
    full: "ok",
    partial: "warn",
    wrong: "danger",
    blank: "muted",
    void: "muted",
} as const;

export default function TesResult({
    lang,
    tes,
    compact = false,
}: {
    lang: Lang;
    tes: TesDetail | null;
    /** Scores and counts without the question lines (the interview's sheet) */ compact?: boolean;
}) {
    const t = CW[lang].tes,
        p = PN[lang];
    if (!tes)
        return (
            <section className="pan-tes">
                <h3>{t.title}</h3>
                <p className="small">{t.none}</p>
            </section>
        );
    const angka = [
        [t.total, tes.total, tes.caps.total],
        [t.written, tes.phase1, tes.caps.written],
        [t.live, tes.live.score, tes.live.cap],
    ] as const;
    const { live } = tes;
    return (
        <section className="pan-tes">
            <h3>
                {t.title} <Badge tone={tes.final ? "ok" : "warn"}>{tes.final ? t.final : t.provisional}</Badge>
            </h3>
            <dl className="figs">
                {angka.map(([nama, n, dari]) => (
                    <div key={nama}>
                        <dt>{nama}</dt>
                        <dd>
                            {n === null ? (
                                "-"
                            ) : (
                                <>
                                    {n} <small>{p.outOf(dari)}</small>
                                </>
                            )}
                        </dd>
                    </div>
                ))}
            </dl>
            {tes.pending.length > 0 && <p className="small">{t.pending}</p>}
            <ul className="pan-baris">
                {tes.parts.map((x) => (
                    <li key={x.part}>
                        <span>
                            <b>{p.part[x.part]}</b>
                            {(compact || x.questions.length > 0) && (
                                <small>{t.counts(x.full, x.partial, x.wrong, x.blank, x.voided)}</small>
                            )}
                            {x.flag && <small>{p.flags[x.flag]}</small>}
                            {x.cut !== undefined && x.was !== undefined && <small>{p.cutOf(x.cut, x.was)}</small>}
                        </span>
                        <span className="num">
                            {x.score} <small>{p.outOf(x.cap)}</small>
                        </span>
                        {!compact && x.questions.length > 0 && (
                            <details className="pan-lipat">
                                <summary>{t.showQ(x.questions.length)}</summary>
                                <ul className="pan-baris">
                                    {x.questions.map((q) => (
                                        <li key={q.q}>
                                            <span>
                                                {q.title || t.noTitle}
                                                <small>
                                                    {[q.format, q.lang.toUpperCase(), q.bonus && t.bonus]
                                                        .filter(Boolean)
                                                        .join(" · ")}
                                                </small>
                                            </span>
                                            <span className="num">
                                                {t.points(q.got, q.max)}{" "}
                                                <Badge tone={NADA[q.state]}>{t.state[q.state]}</Badge>
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </details>
                        )}
                    </li>
                ))}
                <li>
                    <span>
                        <b>{t.live}</b>
                        {live.problems.length === 0 && <small>{t.liveNone}</small>}
                        {live.flag && <small>{p.flags[live.flag]}</small>}
                        {live.cut && <small>{p.cutOf(live.cut.pct, live.cut.was)}</small>}
                    </span>
                    <span className="num">
                        {live.score === null ? (
                            "-"
                        ) : (
                            <>
                                {live.score} <small>{p.outOf(live.cap)}</small>
                            </>
                        )}
                    </span>
                    {live.problems.length > 0 && (
                        <details className="pan-lipat">
                            <summary>{t.showQ(live.problems.length)}</summary>
                            <ul className="pan-baris">
                                {live.problems.map((x) => (
                                    <li key={x.problemId}>
                                        <span>
                                            {x.title || t.noTitle}
                                            <small>
                                                {[
                                                    x.passed !== null && x.total !== null
                                                        ? t.tests(x.passed, x.total)
                                                        : t.noSubmit,
                                                    x.bonus && t.bonus,
                                                    x.fails > 0 && t.fails(x.fails, x.lost),
                                                ]
                                                    .filter(Boolean)
                                                    .join(" · ")}
                                            </small>
                                        </span>
                                        <span className="num">{t.points(x.got, x.points)}</span>
                                    </li>
                                ))}
                            </ul>
                        </details>
                    )}
                </li>
            </ul>
        </section>
    );
}
