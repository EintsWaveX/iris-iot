/** Removing somebody from the Team: first what is kept under them. Anything there, and only alumni is offered. */
import { useEffect, useState } from "react";
import { postJson } from "../../lib/app";
import { sudahPergi } from "../../lib/team/assistant-code";
import Dialog from "../ui/Dialog";
import { API, kirim, type Ctx, type OrangTim } from "./data";

export default function Hapus({
    p,
    c: { t, w, lang, muat },
    onAlumni,
    onGone,
    onClose,
}: {
    p: OrangTim;
    c: Ctx;
    /** Chooses Alumni in the sheet behind this. */ onAlumni: () => void;
    onGone: () => void;
    onClose: () => void;
}) {
    const [kept, setKept] = useState<Record<string, number> | null>(null);
    const [busy, setBusy] = useState(false);
    const who = w.who(p.nim);

    useEffect(() => {
        postJson<{ terkait: Record<string, number> }>(API, { aksi: "hapus", nim: p.nim }).then(
            (r) => setKept(r.terkait),
            () => {
                window.Toast?.show(t.err.gagal, "danger");
                onClose();
            },
        );
        // Asked once, when it opens; the server looks again before it deletes.
    }, []);

    async function remove() {
        setBusy(true);
        const galat = await kirim({ aksi: "hapus", nim: p.nim, yakin: true }, t);
        setBusy(false);
        window.Toast?.show(galat ?? t.removed(who), galat ? "danger" : "ok");
        muat();
        if (!galat) onGone();
    }

    const list = Object.entries(kept ?? {});
    return (
        <Dialog
            open
            onClose={onClose}
            title={list.length ? t.cannotRemove(who) : t.removeTitle(who)}
            sub={!kept ? t.removeCheck : list.length ? t.keptWhy : t.removeBody}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onClose}>
                        {t.cancel}
                    </button>
                    {list.length > 0 && !sudahPergi(p.status) && (
                        <button type="button" className="btn btn--primary" onClick={onAlumni}>
                            {t.makeAlumni}
                        </button>
                    )}
                    {list.length === 0 && (
                        <button
                            type="button"
                            className="btn btn--danger"
                            disabled={busy || !kept}
                            aria-busy={busy || undefined}
                            onClick={() => void remove()}
                        >
                            {t.removeYes}
                        </button>
                    )}
                </>
            }
        >
            {list.length > 0 && (
                <ul className="org-log">
                    {list.map(([kind, n]) => (
                        <li key={kind}>{t.kept[kind]?.(n)}</li>
                    ))}
                </ul>
            )}
        </Dialog>
    );
}
