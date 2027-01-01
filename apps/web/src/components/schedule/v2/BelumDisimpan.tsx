/** Asked before unsaved edits are left: stay, drop them, or save and go on. */
import { useEffect, useRef, useState } from "react";
import type { Lang } from "../../../lib/kelas";
import Dialog from "../../v2/Dialog";
import { J } from "../strings";
import type { Jaga } from "./fokus";

export default function BelumDisimpan({
    body,
    busy,
    onStay,
    onDiscard,
    onSave,
    lang,
}: {
    body: string;
    busy: boolean;
    onStay: () => void;
    onDiscard: () => void;
    onSave: () => void;
    lang: Lang;
}) {
    const t = J[lang];
    return (
        <Dialog
            open
            onClose={onStay}
            title={t.unsavedTitle}
            sub={body}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onStay}>
                        {t.stay}
                    </button>
                    <button type="button" className="btn btn--danger" onClick={onDiscard}>
                        {t.discard}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={busy}
                        aria-busy={busy || undefined}
                        onClick={onSave}
                    >
                        {t.saveAndMove}
                    </button>
                </>
            }
        >
            {null}
        </Dialog>
    );
}

/** For a page with tabs: `pergi` goes there, or asks first when the open tab left unsaved edits in `jaga` (useJaga). */
export function useTanyaPergi(lang: Lang) {
    const jaga = useRef<Jaga | null>(null);
    const [tanya, setTanya] = useState<{ ke: () => void; body: string; busy: boolean } | null>(null);
    const pindah = () => {
        setTanya(null);
        tanya!.ke();
    };
    // A save that was already on its way landed: nothing left to ask.
    useEffect(() => {
        if (tanya && !tanya.busy && !jaga.current) pindah();
    });
    return {
        jaga,
        pergi: (ke: () => void) => (jaga.current ? setTanya({ ke, body: jaga.current.body, busy: false }) : ke()),
        dialog: tanya && (
            <BelumDisimpan
                lang={lang}
                body={tanya.body}
                busy={tanya.busy}
                onStay={() => setTanya(null)}
                onDiscard={() => {
                    jaga.current?.buang?.();
                    pindah();
                }}
                onSave={() => {
                    if (!jaga.current) return pindah();
                    setTanya({ ...tanya, busy: true });
                    void jaga.current.simpan().then((ok) => (ok ? pindah() : setTanya(null)));
                }}
            />
        ),
    };
}
