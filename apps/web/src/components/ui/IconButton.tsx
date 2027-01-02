/**
 * A button whose icon says it all (zoom, copy, close); anything else is a .btn with icon and text. Its label is also its tip.
 * Disabled it stays focusable, so the tip still shows.
 */
import type { ComponentType } from "react";
import type { IconProps } from "@phosphor-icons/react";

/** `iconbtn` lets a dark bar (the PDF viewer, Konsol PC) recolour it. The same look for what cannot be this component: a popover's trigger, a download link. */
export const ICON_BUTTON = `iconbtn relative inline-grid flex-none place-items-center size-[38px] p-0 border border-hairline-strong rounded-ctl bg-surface-2 text-text cursor-pointer
    transition duration-150 hover:not-aria-disabled:bg-surface-4 hover:not-aria-disabled:border-muted hover:not-aria-disabled:-translate-y-px
    focus-visible:outline-none focus-visible:shadow-[var(--glow-ring)] aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent-bright
    disabled:opacity-35 disabled:cursor-not-allowed aria-disabled:opacity-35 aria-disabled:cursor-not-allowed`;

export default function IconButton(props: {
    icon: ComponentType<IconProps>;
    label: string;
    onClick(): void;
    pressed?: boolean;
    disabled?: boolean;
}) {
    return (
        <button
            type="button"
            className={ICON_BUTTON}
            aria-label={props.label}
            data-tip={props.label}
            aria-pressed={props.pressed}
            aria-disabled={props.disabled || undefined}
            onClick={() => !props.disabled && props.onClick()}
        >
            <props.icon size={18} aria-hidden="true" />
        </button>
    );
}
