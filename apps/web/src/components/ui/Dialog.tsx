import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { XIcon } from "@phosphor-icons/react";
import { focusBack } from "./focusBack";
import { dict } from "../../lib/app";
import type { Lang } from "../../lib/language";

export const CLOSE = dict({ id: "Tutup", en: "Close" });

/** Opens and closes a native <dialog> with `open`; Esc or a close calls onClose, and focus goes back to the opener. `tahan` true keeps it open. */
export function useModal(
    ref: RefObject<HTMLDialogElement | null>,
    open: boolean,
    onClose: () => void,
    tahan?: () => boolean,
) {
    const opener = useRef<HTMLElement | null>(null);
    const latest = useRef(onClose);
    latest.current = onClose;
    const jaga = useRef(tahan);
    jaga.current = tahan;
    useEffect(() => {
        const d = ref.current;
        if (!d) return;
        if (open && !d.open) {
            opener.current = document.activeElement as HTMLElement | null;
            d.showModal();
        } else if (!open && d.open) d.close();
    }, [open, ref]);
    useEffect(() => {
        const d = ref.current;
        const batal = (e: Event) => e.target === d && jaga.current?.() && e.preventDefault();
        const closed = () => {
            if (jaga.current?.()) return d?.showModal(); // the browser closes on a second Esc whatever the page says
            latest.current();
            focusBack(opener.current);
        };
        d?.addEventListener("cancel", batal);
        d?.addEventListener("close", closed);
        return () => {
            d?.removeEventListener("cancel", batal);
            d?.removeEventListener("close", closed);
            if (d?.open) focusBack(opener.current); // taken off the page while open: no close event comes
        };
    }, [ref]);
}

/** A native dialog: 500 px for a decision, wide 680 px, side a sheet from the right, sheet nearly the whole screen (a table), foto a photo as large as fits. No <form method="dialog">: Enter in a
 *  field would press the first button (the close) and drop what was typed; a page that needs a form brings its own. */
export default function Dialog(props: {
    open: boolean;
    onClose(): void;
    /** Asked before the X or Esc closes it: true keeps it open (unsaved edits; the page asks its question). */
    tahan?(): boolean;
    /** Only its own buttons close it: no X, Esc does nothing. */
    wajib?: boolean;
    title: string;
    size?: "default" | "wide" | "side" | "sheet" | "foto";
    /** A line under the title. */
    sub?: string;
    /** Buttons in the head, before the close button. */
    headActs?: ReactNode;
    children: ReactNode;
    actions?: ReactNode;
    lang?: Lang;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    const tahan = () => (props.wajib && props.open) || !!props.tahan?.();
    useModal(ref, props.open, props.onClose, tahan);
    const size = props.size && props.size !== "default" ? ` dlg--${props.size}` : "";
    return (
        <dialog ref={ref} className={`dlg${size}`} aria-labelledby={titleId}>
            <div className="dlg__in">
                <div className="dlg__head">
                    <div>
                        <h2 id={titleId}>{props.title}</h2>
                        {props.sub && <p className="small">{props.sub}</p>}
                    </div>
                    {props.headActs && <span className="acts">{props.headActs}</span>}
                    {!props.wajib && (
                        <button
                            type="button"
                            className="icon-btn icon-btn--sm"
                            aria-label={CLOSE[props.lang ?? "id"]}
                            onClick={() => tahan() || ref.current?.close()}
                        >
                            <XIcon aria-hidden="true" />
                        </button>
                    )}
                </div>
                {props.children}
                {props.actions && <div className="dlg__acts">{props.actions}</div>}
            </div>
        </dialog>
    );
}

/** The two buttons under a dialog: no on the left, yes under its own verb on the right. */
export function DialogActions(p: {
    no: ReactNode;
    onNo(): void;
    yes: ReactNode;
    onYes(): void;
    /** It is being done: both buttons wait, and yes says so. */
    busy?: boolean;
    /** Nothing to do yet, or not allowed */
    disabled?: boolean;
    danger?: boolean;
}) {
    return (
        <>
            <button type="button" className="btn dlg__left" disabled={p.busy} onClick={p.onNo}>
                {p.no}
            </button>
            <button
                type="button"
                className={p.danger ? "btn btn--danger" : "btn btn--primary"}
                disabled={p.busy || p.disabled}
                aria-busy={p.busy || undefined}
                onClick={p.onYes}
            >
                {p.yes}
            </button>
        </>
    );
}
