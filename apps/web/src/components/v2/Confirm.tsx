import type { Lang } from "../../lib/kelas";
import Dialog from "./Dialog";

/** One question before something that is hard to take back: what happens, no, and yes under its own verb. */
export default function Confirm(props: {
    title: string;
    body: string;
    no: string;
    yes: string;
    danger?: boolean;
    busy?: boolean;
    onYes(): void;
    onNo(): void;
    lang: Lang;
}) {
    const { busy } = props;
    return (
        <Dialog
            open
            onClose={props.onNo}
            title={props.title}
            sub={props.body}
            lang={props.lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={props.onNo}>
                        {props.no}
                    </button>
                    <button
                        type="button"
                        className={`btn ${props.danger ? "btn--danger" : "btn--primary"}`}
                        disabled={busy}
                        aria-busy={busy || undefined}
                        onClick={props.onYes}
                    >
                        {props.yes}
                    </button>
                </>
            }
        >
            {null}
        </Dialog>
    );
}
