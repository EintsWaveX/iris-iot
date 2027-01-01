/**
 * A Radix-backed popover (P7.1): a trigger plus a floating panel positioned
 * relative to it, auto-flipping to stay on screen. Used for calendar flyouts
 * and available for any future trigger+flyout
 * need (a hint, a small inline menu) without hand-rolling positioning the
 * way Dropdown.tsx's own popover engine had to for its more complex
 * requirements (portal-vs-backdrop-filter, mobile bottom sheet). This is
 * the plain case; Dropdown.tsx stays the answer for anything that also
 * needs to behave like a form control (see the P7.1 notes on Select).
 *
 * Usage:
 *   <Popover trigger={<button>Buka</button>}>
 *     <p>Isi popover</p>
 *   </Popover>
 */
import type { ReactNode, KeyboardEvent } from "react";
import * as RadixPopover from "@radix-ui/react-popover";
import "./Popover.css";
import { useLayoutEffect, useRef, useState } from "react";

/**
 * Enter presses the main button (2026-10-06): in a dialog, drawer or form
 * popover, Enter does what the main footer button does, as on a desktop
 * app. Whatever already uses Enter keeps it: buttons, links, tabs, lists,
 * menus, switches, a textarea (Ctrl+Enter there), and any handler that
 * called preventDefault first (a dropdown picking an option, the clock's
 * drums closing their picker).
 *
 * The main button is the one marked `data-enter`, else the footer's: the
 * first one in a 1-2 footer, else the last one (Cancel comes first). A
 * disabled main button does nothing.
 */
const OWN_ENTER =
    "button, a[href], select, [role=tab], [role=option], [role=listbox], [role=menu], [role=menuitem], [role=combobox], [role=switch], [role=checkbox], [role=radio], [contenteditable=true], input[type=file], input[type=checkbox], input[type=radio]";

function mainButton(root: HTMLElement, footSel: string): HTMLButtonElement | null {
    const marked = root.querySelector<HTMLButtonElement>("button[data-enter]");
    if (marked) return marked;
    const foot = root.querySelector<HTMLElement>(footSel);
    if (!foot) return null;
    const all = [...foot.querySelectorAll<HTMLButtonElement>("button")].filter(
        (b) => !b.closest(".dialog__alt") && b.offsetParent !== null,
    );
    if (!all.length) return null;
    return foot.classList.contains("dialog__actions--12") ? all[0] : all[all.length - 1];
}

function enterPressesMain(e: KeyboardEvent<HTMLElement>, root: HTMLElement | null, footSel: string): void {
    if (e.key !== "Enter" || e.defaultPrevented || e.altKey || e.shiftKey) return;
    if (e.nativeEvent.isComposing || !root) return;
    const target = e.target as HTMLElement;
    if (target.tagName === "TEXTAREA" && !(e.ctrlKey || e.metaKey)) return;
    if (target !== root && target.closest(OWN_ENTER)) return;
    // A layer opened from this one (a popover, a nested dialog) answers first.
    if (!root.contains(target) && target !== root) return;
    const b = mainButton(root, footSel);
    if (!b || b.disabled || b.getAttribute("aria-disabled") === "true") return;
    e.preventDefault();
    // After React has applied what the key did to the field (a typed time
    // commits on Enter), so the button's handler sees the new value.
    setTimeout(() => {
        if (b.isConnected && !b.disabled) b.click();
    }, 0);
}

/**
 * Where a Radix popover should portal (2026-10-05): into the open dialog
 * that holds it, else the body. A modal dialog blocks wheel scrolling on
 * everything outside itself, so a popover list portalled to the body
 * inside a dialog could not be scrolled with the mouse (the time picker in
 * New Susulan). Dropdown.tsx does the same for its own popup.
 *
 * Usage: render `marker` next to the trigger, pass `host` as the Portal's
 * `container`.
 */
function useDialogHost() {
    const ref = useRef<HTMLSpanElement>(null);
    const [host, setHost] = useState<HTMLElement | undefined>(undefined);
    useLayoutEffect(() => {
        // Full screen first: a full-screen element inside a dialog (the slides'
        // PDF viewer) shows only itself, so a menu portalled to the dialog vanishes.
        const fs = document.fullscreenElement as HTMLElement | null;
        const h =
            (fs?.contains(ref.current) ? fs : undefined) ??
            ref.current?.closest<HTMLElement>('dialog, [role="dialog"]') ??
            undefined;
        setHost((prev) => (prev === h ? prev : h));
    });
    return { marker: <span ref={ref} hidden />, host };
}

interface Props {
    trigger: ReactNode;
    children: ReactNode;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    align?: "start" | "center" | "end";
    /** Added to the panel's class (e.g. popover__panel--menu, a short list) */
    className?: string;
    /** The panel is a dialog: it needs a name a screen reader can announce */
    label?: string;
}

export default function Popover({ trigger, children, open, onOpenChange, align = "start", className, label }: Props) {
    const dialogHost = useDialogHost();
    return (
        <RadixPopover.Root open={open} onOpenChange={onOpenChange}>
            <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
            {dialogHost.marker}
            <RadixPopover.Portal container={dialogHost.host}>
                <RadixPopover.Content
                    className={className ? `popover__panel ${className}` : "popover__panel"}
                    // Enter presses the button marked data-enter (a small form's Save).
                    onKeyDown={(e) => enterPressesMain(e, e.currentTarget, "[data-enter-foot]")}
                    aria-label={label}
                    align={align}
                    sideOffset={8}
                    collisionPadding={16}
                >
                    {children}
                </RadixPopover.Content>
            </RadixPopover.Portal>
        </RadixPopover.Root>
    );
}
