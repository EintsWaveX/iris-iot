import type { Lang } from "../../lib/language";
import Dialog, { DialogActions } from "./Dialog";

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
                <DialogActions
                    no={props.no}
                    onNo={props.onNo}
                    yes={props.yes}
                    onYes={props.onYes}
                    busy={busy}
                    danger={props.danger}
                />
            }
        >
            {null}
        </Dialog>
    );
}
