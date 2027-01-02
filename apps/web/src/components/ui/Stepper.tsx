import { MinusIcon, PlusIcon } from "@phosphor-icons/react";
import { dict } from "../../lib/app";
import type { Lang } from "../../lib/language";

const T = dict({
    id: { less: "Kurangi", more: "Tambah" },
    en: { less: "Fewer", more: "More" },
});

/** Minus, the number, plus (.stepper). The ends dim their button, which keeps the focus; the number is announced as it changes. */
export default function Stepper(props: {
    value: number;
    min: number;
    max: number;
    unit?: string;
    /** How far one press moves it (default 1). */
    step?: number;
    /** Shows the number another way (a time, say); replaces `unit`. */
    fmt?: (n: number) => string;
    onChange(n: number): void;
    lang?: Lang;
}) {
    const { value, min, max, unit, onChange, step = 1 } = props;
    const t = T[props.lang ?? "id"];
    return (
        <span className="stepper">
            <button
                type="button"
                className="icon-btn icon-btn--sm"
                aria-label={t.less}
                aria-disabled={value <= min || undefined}
                onClick={() => value > min && onChange(value - step)}
            >
                <MinusIcon aria-hidden="true" />
            </button>
            <b aria-live="polite" className={props.fmt ? "mono" : undefined}>
                {props.fmt ? props.fmt(value) : unit ? `${value} ${unit}` : value}
            </b>
            <button
                type="button"
                className="icon-btn icon-btn--sm"
                aria-label={t.more}
                aria-disabled={value >= max || undefined}
                onClick={() => value < max && onChange(value + step)}
            >
                <PlusIcon aria-hidden="true" />
            </button>
        </span>
    );
}
