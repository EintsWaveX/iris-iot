/**
 * A trigger and a floating panel beside it, which flips and shifts to stay on screen:
 *   <Popover trigger={<button>Buka</button>}>...</Popover>
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import * as RadixPopover from "@radix-ui/react-popover";

/** The open dialog (or the full-screen element) that holds the trigger: what is drawn outside it is hidden, or cannot be scrolled. */
export function useDialogHost() {
    const ref = useRef<HTMLSpanElement>(null);
    const [host, setHost] = useState<HTMLElement | undefined>(undefined);
    useLayoutEffect(() => {
        // Full screen first: the slides' PDF viewer inside a dialog shows only itself.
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
    /** The panel is a dialog: it needs a name a screen reader can announce */
    label?: string;
}

export default function Popover({ trigger, children, open, onOpenChange, align = "start", label }: Props) {
    const dialogHost = useDialogHost();
    return (
        <RadixPopover.Root open={open} onOpenChange={onOpenChange}>
            <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
            {dialogHost.marker}
            <RadixPopover.Portal container={dialogHost.host}>
                <RadixPopover.Content
                    className="v2 popover"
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
