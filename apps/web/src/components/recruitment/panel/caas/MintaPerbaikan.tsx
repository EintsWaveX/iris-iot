/** What the CaAs has to fix, in a note they read on their page. */
import { useState } from "react";
import type { Lang } from "../../../../lib/kelas";
import Dialog from "../../../ui/Dialog";
import Field from "../../../ui/Field";
import { LACI } from "./laciStrings";

export default function MintaPerbaikan({
    lang,
    nama,
    berkas,
    teks,
    onTeks,
    sibuk,
    onClose,
    onKirim,
}: {
    lang: Lang;
    nama: string;
    /** The files marked Perbaiki */ berkas: string[];
    /** Kept by the drawer: closing to look at a file again loses nothing */ teks: string;
    onTeks(v: string): void;
    sibuk: boolean;
    onClose(): void;
    onKirim(note: string): void;
}) {
    const t = LACI[lang].minta;
    const [kosong, setKosong] = useState(false);
    return (
        <Dialog
            open
            onClose={onClose}
            tahan={() => sibuk}
            title={t.judul}
            sub={t.isi(nama)}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" disabled={sibuk} onClick={onClose}>
                        {LACI[lang].batal}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={sibuk}
                        aria-busy={sibuk || undefined}
                        onClick={() => (teks.trim() ? onKirim(teks.trim()) : setKosong(true))}
                    >
                        {t.kirim}
                    </button>
                </>
            }
        >
            <p className="small">{berkas.length ? t.ditandai(berkas.join(", ")) : t.semua}</p>
            <div className="flex flex-wrap gap-2">
                {t.cepat.map((x) => (
                    <button
                        key={x}
                        type="button"
                        className="btn btn--small"
                        aria-pressed={teks === x}
                        onClick={() => onTeks(x)}
                    >
                        {x}
                    </button>
                ))}
            </div>
            <Field label={t.catatan} error={kosong && !teks.trim() ? t.wajib : undefined}>
                <textarea rows={4} maxLength={500} value={teks} onChange={(e) => onTeks(e.target.value)} />
            </Field>
        </Dialog>
    );
}
