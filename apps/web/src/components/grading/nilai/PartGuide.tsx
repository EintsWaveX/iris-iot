import { TINGKAT, adaTingkat } from "../../../lib/scores/rubric";
import type { Lang } from "../../../lib/language";
import { RB } from "../../console/rubrikStrings";
import { SC } from "./scoreStrings";

/** The highest score of each number box. */
export const MAX: Record<string, number> = { TP: 100, TA: 100, L1: 90 };

export const partName = (lang: Lang, part: string) => SC[lang].part[part] ?? RB[lang].nama[part] ?? part;

/** What a score box means: its code and name, then its five levels with the rubric words (a click picks one), or its
 *  range, or where an automatic L1 comes from. The table's card under a cell and the panel's guide show the same. */
export default function PartGuide({
    lang,
    part,
    value,
    auto,
    now,
    hint,
    onPick,
}: {
    lang: Lang;
    part: string;
    value?: number;
    /** An automatic L1: the group's blanks when known, null when not. Undefined: not automatic. */
    auto?: { benar: number; total: number } | null;
    /** Sama rata: what each present member has now. */
    now?: string;
    hint?: string;
    onPick?: (level: number) => void;
}) {
    const t = SC[lang];
    return (
        <>
            <p className="guide__head">
                <abbr className="code">{part}</abbr>
                <span className="name">{partName(lang, part)}</span>
            </p>
            {adaTingkat(part) ? (
                <div className="levels">
                    {TINGKAT.map((n) => (
                        <button
                            key={n}
                            type="button"
                            className="lv"
                            aria-pressed={value === n}
                            // keep focus in the box, so typing and Enter go on from there
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => onPick?.(n)}
                        >
                            <span className="lv__n">{n}</span>
                            <span className="lv__w">{RB[lang].level[part]?.[n]}</span>
                        </button>
                    ))}
                </div>
            ) : (
                <p className="guide__text">
                    {auto !== undefined
                        ? auto
                            ? t.l1Auto(auto.benar, auto.total)
                            : t.l1AutoBare
                        : t.range(MAX[part] ?? 100)}
                </p>
            )}
            {now && <p className="guide__now">{now}</p>}
            {hint && <p className="hint">{hint}</p>}
        </>
    );
}
