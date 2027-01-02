import { useEffect, useId, useRef, type ReactNode } from "react";
import { XIcon } from "@phosphor-icons/react";
import { CLOSE, useModal } from "./Dialog";
import type { Lang } from "../../lib/language";

/** A side panel over the page (full screen on the phone), on a native modal dialog: Esc closes it, focus stays inside. */
export default function Drawer(props: {
    open: boolean;
    onClose(): void;
    title: ReactNode;
    /** The line under the title (whose, how many). */
    sub?: ReactNode;
    /** Buttons in the head, before the close button. */
    acts?: ReactNode;
    /** Asked before the X or Esc closes it: true keeps it open (something still has to be saved). */
    tahan?(): boolean;
    /** Tabs across the head's bottom edge (.ptabs). */
    tabs?: ReactNode;
    /** A footer under the scrolling body. */
    foot?: ReactNode;
    children: ReactNode;
    lang?: Lang;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    useModal(ref, props.open, props.onClose, props.tahan);
    // the table row being filled stays marked behind the panel (drawer.css)
    useEffect(() => {
        document.body.classList.toggle("has-drawer", props.open);
        return () => document.body.classList.remove("has-drawer");
    }, [props.open]);
    return (
        <dialog ref={ref} className="drawer" aria-labelledby={titleId}>
            <div className="drawer__head">
                <div className="drawer__who">
                    <h2 id={titleId}>{props.title}</h2>
                    {props.sub && <p>{props.sub}</p>}
                </div>
                <span className="acts">
                    {props.acts}
                    <button
                        type="button"
                        className="icon-btn"
                        aria-label={CLOSE[props.lang ?? "id"]}
                        onClick={() => props.tahan?.() || ref.current?.close()}
                    >
                        <XIcon aria-hidden="true" />
                    </button>
                </span>
                {props.tabs}
            </div>
            <div className="drawer__body">{props.children}</div>
            {props.foot && <div className="drawer__foot">{props.foot}</div>}
        </dialog>
    );
}
