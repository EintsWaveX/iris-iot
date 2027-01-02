import { ArrowDownIcon, ArrowUpIcon } from "@phosphor-icons/react";
import { dict } from "../../lib/app";
import type { Lang } from "../../lib/language";

const T = dict({
    id: { up: "Naikkan", down: "Turunkan" },
    en: { up: "Move up", down: "Move down" },
});

type Props = {
    lang: Lang;
    /** What is moved, for the screen reader */
    name: string;
    index: number;
    count: number;
    disabled?: boolean;
    onMove(step: -1 | 1): void;
};

/** Moves one line of a list a place up or down. */
export default function OrderButtons({ lang, name, index, count, disabled, onMove }: Props) {
    const t = T[lang];
    const button = (step: -1 | 1, label: string, atEnd: boolean, Icon: typeof ArrowUpIcon) => (
        <button
            type="button"
            className="icon-btn icon-btn--sm"
            aria-label={`${label}: ${name}`}
            disabled={disabled || atEnd}
            onClick={() => onMove(step)}
        >
            <Icon aria-hidden="true" />
        </button>
    );
    return (
        <>
            {button(-1, t.up, index === 0, ArrowUpIcon)}
            {button(1, t.down, index === count - 1, ArrowDownIcon)}
        </>
    );
}
