import type { ReactNode } from "react";

/** Stays at the bottom of the page while something is unsaved: what changed, then discard and save. */
export default function SaveBar(props: {
    /** What is unsaved, or what is wrong with it. */
    children: ReactNode;
    /** Buttons before discard (undo one step). */
    acts?: ReactNode;
    discard: string;
    onDiscard(): void;
    save: string;
    onSave(): void;
    busy?: boolean;
    /** Nothing can be saved yet. */
    blocked?: boolean;
}) {
    return (
        <div className="savebar">
            <span role="status">{props.children}</span>
            <span className="acts">
                {props.acts}
                <button type="button" className="btn" disabled={props.busy} onClick={props.onDiscard}>
                    {props.discard}
                </button>
                <button
                    type="button"
                    className="btn btn--primary"
                    disabled={props.busy || props.blocked}
                    aria-busy={props.busy || undefined}
                    onClick={props.onSave}
                >
                    {props.save}
                </button>
            </span>
        </div>
    );
}
