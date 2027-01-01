/**
 * Press and hold to confirm (2026-10-22, the session's Akhiri): the fill
 * sweeps across while it is held, slow and linear while the person decides,
 * and snaps back fast on release. Holding Space or Enter does the same, so
 * a click or a stray Enter (the dialog's main-button key) never fires it.
 */
import type { ComponentType, CSSProperties } from "react";
import type { IconProps } from "@phosphor-icons/react";
import { pageLang } from "../../lib/app";
import { useHold } from "./useHold";
import "./HoldButton.css";

const TAG: Record<string, string> = { id: "Tahan", en: "Hold" };

export default function HoldButton({
    label,
    onDone,
    ms = 1200,
    tone = "danger",
    disabled = false,
    tint,
    icon: Icon,
    size = "wide",
    title,
}: {
    label: string;
    onDone: () => void;
    ms?: number;
    tone?: "danger" | "primary";
    disabled?: boolean;
    /** The mockup's look (N7.Hold): a tinted outline, an icon, the label and a small "hold" tag. */
    tint?: "danger" | "warn" | "ok";
    icon?: ComponentType<IconProps>;
    /** "compact" sits inline at its own width (a control row); "wide" fills its row. */
    size?: "wide" | "compact";
    /** Why it is disabled, for a tooltip and screen readers (the console's guard in words). */
    title?: string;
}) {
    const { holding, handlers } = useHold(ms, onDone, disabled);

    return (
        <button
            type="button"
            className={tint ? "hold hold--tint" : `btn btn--${tone} hold`}
            data-tint={tint}
            data-size={tint ? size : undefined}
            data-hold={holding ? "yes" : undefined}
            style={{ "--hold-ms": `${ms}ms` } as CSSProperties}
            disabled={disabled}
            // data-tip, not title: the tooltip layer (shell/TipLayer.tsx) moves a title aside the first time it
            // is hovered and never reads it again, so a reason that changed (a job that finished) kept showing.
            // It reads data-tip fresh on every hover.
            data-tip={title}
            aria-label={disabled && title ? `${label}. ${title}` : undefined}
            {...handlers}
        >
            <span className="hold__fill" aria-hidden="true" />
            {tint ? (
                <span className="hold__t">
                    {Icon && <Icon size={18} aria-hidden="true" />}
                    <span className="btn__label">{label}</span>
                    <small>{TAG[pageLang()] ?? TAG.id}</small>
                </span>
            ) : (
                <span className="btn__label">{label}</span>
            )}
        </button>
    );
}
