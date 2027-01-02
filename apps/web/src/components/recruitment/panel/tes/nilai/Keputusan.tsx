/** One decision about the scores, with its note: final, forced, reopened, or a question taken out or put back. */
import { useState } from "react";
import type { Lang } from "../../../../../lib/language";
import { isFail, recPost } from "../../../../../lib/recruitment/client";
import type { FinalBlocker } from "../../../../../lib/recruitment/exam/score-api";
import Field from "../../../../ui/Field";
import SetelanDialog from "../../SetelanDialog";
import { PN } from "../penilaian/penilaianStrings";

export interface Putusan {
    judul: string;
    isi: string;
    /** The label of the note, its example, and whether it has to be there */
    catatan: string;
    contoh?: string;
    wajib: boolean;
    tombol: string;
    aksi: "score-finalize" | "score-unfreeze" | "question-void" | "question-unvoid";
    badan: Record<string, unknown>;
    sukses: string;
    /** What it is about, when the title does not say */
    soal?: string;
    /** Goes on although something stops it: the list is shown again */
    paksa?: boolean;
}

export default function Keputusan({
    lang,
    p,
    halang,
    onClose,
    onSaved,
}: {
    lang: Lang;
    p: Putusan;
    halang: FinalBlocker[];
    onClose(): void;
    onSaved(): void;
}) {
    const t = PN[lang];
    const [note, setNote] = useState("");
    async function kirim() {
        const teks = note.trim();
        if (p.wajib && !teks) return t.errors.perlu_catatan;
        const r = await recPost<{ ok: true }>(p.aksi, { ...p.badan, note: teks || undefined });
        if (isFail(r)) {
            // Whatever a colleague did meanwhile is on the page behind; the note stays.
            onSaved();
            const blok = Array.isArray(r.blockers) ? (r.blockers as FinalBlocker[]) : [];
            return blok.length ? t.blockers(blok[0]) : (t.errors[r.kode] ?? t.errors.generic);
        }
        window.Toast?.show(p.sukses, "ok");
        onSaved();
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={p.judul}
            sub={p.isi}
            selalu
            kotor={note.trim() !== ""}
            simpan={p.tombol}
            kirim={kirim}
            onClose={onClose}
        >
            {p.soal && <b>{p.soal}</b>}
            {halang.length > 0 && (
                <ul className="pan-nilai__daftar">
                    {halang.map((b) => (
                        <li key={b.kode}>{t.blockers(b)}</li>
                    ))}
                </ul>
            )}
            <Field label={p.catatan}>
                <textarea
                    rows={3}
                    maxLength={500}
                    placeholder={p.contoh}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                />
            </Field>
        </SetelanDialog>
    );
}
