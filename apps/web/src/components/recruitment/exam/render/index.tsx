/**
 * The question as the candidate sees it (mockup r3-soal): the card around a
 * renderer, and the renderer for each format. The bank's preview (09) imports
 * `QuestionCard` and `QuestionBody` from here.
 */
import type { Ref } from "react";
import { FlagIcon } from "@phosphor-icons/react";
import type { Value, View } from "../../../../lib/recruitment/exam-types";
import type { Lang } from "../../../../lib/kelas";
import { Choice, Fix, Fitb, FitbPrompt, Lines, Match, Order } from "./formats";
import { RX } from "./renderStrings";
import { Md } from "./text";

interface BodyProps {
    view: View;
    value: Value;
    onChange: (v: Value) => void;
    disabled?: boolean;
    lang: Lang;
}

/** Only the answer area of a question: no card, no prompt */
export function QuestionBody(p: BodyProps) {
    const v = p.view;
    const a = { value: p.value, onChange: p.onChange, disabled: p.disabled, lang: p.lang };
    switch (v.format) {
        case "single":
        case "multi":
            return <Choice view={v} {...a} />;
        case "lines":
            return <Lines view={v} {...a} />;
        case "fix":
            return <Fix view={v} {...a} />;
        case "order":
            return <Order view={v} {...a} />;
        case "match":
            return <Match view={v} {...a} />;
        case "fitb":
            return <Fitb view={v} {...a} />;
    }
}

interface CardProps extends Omit<BodyProps, "view"> {
    view: View | null;
    ref?: Ref<HTMLElement>;
    /** The question's own language: c or text */
    codeLang: string;
    index: number;
    total: number;
    flagged?: boolean;
    onFlag?: () => void;
    voided?: boolean;
}

export function QuestionCard({
    view,
    codeLang,
    index,
    total,
    value,
    onChange,
    disabled,
    lang,
    flagged,
    onFlag,
    voided,
    ref,
}: CardProps) {
    const t = RX[lang];
    const batal = voided || !view;
    return (
        <article
            ref={ref}
            className="card soal"
            aria-labelledby="soal-h"
            tabIndex={-1}
            data-fmt={view?.format}
            data-tip-own
        >
            <header className="soal__kepala">
                <div>
                    <h2 id="soal-h">{batal ? t.voidTitle : t.format[view.format]}</h2>
                    <p className="small">
                        {t.qOf(index + 1, total)}
                        {!batal && ` · ${t.lang[codeLang] ?? codeLang}`}
                    </p>
                </div>
                {!batal && onFlag && (
                    <button type="button" className="btn soal__tandai" aria-pressed={!!flagged} onClick={onFlag}>
                        <FlagIcon weight={flagged ? "fill" : "regular"} aria-hidden="true" />
                        {flagged ? t.flagged : t.flag}
                    </button>
                )}
            </header>
            {batal ? (
                <p>{t.voidBody}</p>
            ) : (
                <>
                    {view.format === "fitb" ? (
                        <FitbPrompt view={view} value={value} onChange={onChange} disabled={disabled} lang={lang} />
                    ) : (
                        <Md src={view.prompt} images={view.images} />
                    )}
                    <QuestionBody view={view} value={value} onChange={onChange} disabled={disabled} lang={lang} />
                </>
            )}
        </article>
    );
}
