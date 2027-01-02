/** A dialog with a form in the panel: it asks before unsaved changes are left, and keeps what was typed when saving fails. */
import { useState, type ReactNode } from "react";
import { useTahanPergi } from "../../../lib/unsaved";
import type { Lang } from "../../../lib/language";
import BelumDisimpan from "../../schedule/BelumDisimpan";
import Dialog from "../../ui/Dialog";
import { bilang } from "./jadwal/bantu";

const T = {
    id: {
        cancel: "Batal",
        save: "Simpan",
        reset: "Kembalikan Bawaan",
        fail: "Belum tersimpan. Coba lagi.",
        unsaved: "Perubahannya belum disimpan.",
    },
    en: {
        cancel: "Cancel",
        save: "Save",
        reset: "Restore the Default",
        fail: "Not saved. Try again.",
        unsaved: "The changes are not saved yet.",
    },
} as const;

/** What `kirim` answers after a change a colleague may have been ahead of. */
export function hasilUbah(r: string, t: { disimpan: string; basi: string }, segar: () => void): boolean | string {
    if (r !== "ok") return r === "basi" && t.basi;
    segar();
    bilang(t.disimpan);
    return true;
}

export default function SetelanDialog(p: {
    lang: Lang;
    title: string;
    sub?: string;
    size?: "wide";
    kotor: boolean;
    /** Something new, or an answer: Save sends it although nothing was changed */
    selalu?: boolean;
    /** Nothing to restore: already the built-in one */
    bawaan?: boolean;
    onBawaan?(): void;
    /** What Save says, when it is not "Simpan" */
    simpan?: string;
    /** true: saved. A text says why not; false is the usual one. */
    kirim(): Promise<boolean | string>;
    onClose(): void;
    children: ReactNode;
}) {
    const t = T[p.lang];
    const [sibuk, setSibuk] = useState(false);
    const [tanya, setTanya] = useState(false);
    const [galat, setGalat] = useState("");
    useTahanPergi(p.kotor);
    async function simpan() {
        if (!p.kotor && !p.selalu) return p.onClose();
        setGalat("");
        setSibuk(true);
        const r = await p.kirim();
        setSibuk(false);
        setTanya(false);
        if (r === true) p.onClose();
        else setGalat(r || t.fail);
    }
    return (
        <>
            <Dialog
                open
                size={p.size}
                title={p.title}
                sub={p.sub}
                lang={p.lang}
                onClose={p.onClose}
                tahan={() => sibuk || (p.kotor && (setTanya(true), true))}
                actions={
                    <>
                        {p.onBawaan && (
                            <button
                                type="button"
                                className="btn dlg__left"
                                disabled={sibuk || p.bawaan}
                                onClick={p.onBawaan}
                            >
                                {t.reset}
                            </button>
                        )}
                        <button
                            type="button"
                            className={`btn${p.onBawaan ? "" : " dlg__left"}`}
                            disabled={sibuk}
                            onClick={() => (p.kotor ? setTanya(true) : p.onClose())}
                        >
                            {t.cancel}
                        </button>
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={sibuk}
                            aria-busy={sibuk || undefined}
                            onClick={() => void simpan()}
                        >
                            {p.simpan ?? t.save}
                        </button>
                    </>
                }
            >
                {p.children}
                {galat && (
                    <p className="fld__error" role="alert">
                        {galat}
                    </p>
                )}
            </Dialog>
            {tanya && (
                <BelumDisimpan
                    lang={p.lang}
                    body={t.unsaved}
                    busy={sibuk}
                    onStay={() => setTanya(false)}
                    onDiscard={p.onClose}
                    onSave={() => void simpan()}
                />
            )}
        </>
    );
}
