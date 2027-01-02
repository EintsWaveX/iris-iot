/**
 * A Live Coding problem as the candidate reads it: the statement with its input, output and samples. The bank's preview
 * draws a problem that is still being written with the same card.
 */
import { useState } from "react";
import { CheckIcon, CopyIcon, SparkleIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../lib/language";
import type { CProblemText, CSample } from "../../../lib/recruitment/livecode/c-problem";
import type { Tier } from "../../../lib/recruitment/exam/types";
import Badge from "../../ui/Badge";
import { Md } from "../exam/render/text";
import { LCC } from "./lccStrings";

const TONE = { easy: "ok", medium: "accent", hard: "danger" } as const;

export const Tingkat = ({ tier, lang }: { tier: Tier; lang: Lang }) => (
    <Badge tone={TONE[tier]}>{LCC[lang].tier[tier]}</Badge>
);

export default function SoalLc({
    lang,
    title,
    tier,
    points,
    tests,
    bonus,
    text,
    samples,
    onSalin,
}: {
    lang: Lang;
    title: string;
    tier: Tier;
    points: number;
    tests: number;
    /** A bonus problem: what it is worth, percent of a normal one */
    bonus?: number;
    text: CProblemText;
    samples: readonly CSample[];
    /** A sample was copied: the room lets the seat paste it */
    onSalin?: (text: string) => void;
}) {
    const t = LCC[lang];
    return (
        <article className="card lck-teks" aria-labelledby="lck-h">
            <header>
                <h2 id="lck-h">{title}</h2>
                <Tingkat tier={tier} lang={lang} />
                <span className="small">
                    {t.points(points)} · {t.testsN(tests)}
                </span>
            </header>
            {bonus !== undefined && (
                <p className="gbanner">
                    <SparkleIcon aria-hidden="true" />
                    <span>{t.bonus.bar(bonus)}</span>
                </p>
            )}
            <Md src={text.statement} />
            <h3>{t.input}</h3>
            <Md src={text.input} />
            <h3>{t.output}</h3>
            <Md src={text.output} />
            <h3>{t.samples}</h3>
            {samples.map((s, i) => (
                <div key={i} className="lck-contoh">
                    <Contoh lang={lang} label={t.sampleIn(i + 1)} text={s.input} onSalin={onSalin} />
                    <Contoh lang={lang} label={t.sampleOut(i + 1)} text={s.output} onSalin={onSalin} />
                </div>
            ))}
        </article>
    );
}

function Contoh({
    lang,
    label,
    text,
    onSalin,
}: {
    lang: Lang;
    label: string;
    text: string;
    onSalin?: (text: string) => void;
}) {
    const t = LCC[lang];
    const [ok, setOk] = useState(false);
    const nama = `${ok ? t.copied : t.copy} ${label}`;
    const salin = async () => {
        try {
            await navigator.clipboard.writeText(text);
        } catch {
            return;
        }
        onSalin?.(text);
        setOk(true);
        setTimeout(() => setOk(false), 1200);
    };
    return (
        <div>
            <p>
                <span className="lbl">{label}</span>
                <button
                    type="button"
                    className="icon-btn icon-btn--sm"
                    aria-label={nama}
                    title={nama}
                    onClick={() => void salin()}
                >
                    {ok ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
                </button>
            </p>
            <pre>{text}</pre>
        </div>
    );
}
