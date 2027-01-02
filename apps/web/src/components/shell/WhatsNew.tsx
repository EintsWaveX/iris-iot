/**
 * The footer's version line and its "Yang baru" notes: a small dialog of what this
 * version changed, ending with the credits the old footer carried.
 */
import { useState } from "react";
import { dict } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { VERSION } from "../../lib/versi";
import Dialog from "../ui/Dialog";

const T = dict({
    id: {
        open: "Yang baru",
        title: `Yang baru di v${VERSION}`,
        notes: [
            "Konfeti saat amplop hasil rekrutmen dibuka kini benar-benar tampil.",
            "Di tes rekrutmen, jawaban yang ditolak selalu disertai alasannya dan apa yang bisa dilakukan.",
            "Tambah Praktikan langsung memilih kelompok yang sedang dibuka, dan halaman server bilang kalau PC lab belum menjawab.",
            "Asisten bisa meminta kode baru selama waktunya dibuka, dan panitia lain yang memutuskan, bukan pemintanya sendiri.",
            "Pilihan, kotak centang, tanggal dan jam kini tampil seragam dan lebih mudah ditekan.",
            "Jawaban yang diketik saat internet putus dikirim lagi sendiri begitu tersambung.",
            "Dua orang yang menyimpan di saat yang sama tidak lagi saling menimpa: yang kedua diberi tahu.",
            "Batas peringatan PC lab dan batas papan dianggap berhenti bisa diatur sendiri.",
            "Di ponsel, latar lebih tipis, tombol tutup dialog tetap di sudutnya, dan dialog yang tadinya polos kini rapi.",
        ],
        credits: "Ikon Phosphor (MIT). Huruf Inter, Plus Jakarta Sans dan JetBrains Mono (SIL Open Font License).",
    },
    en: {
        open: "What's new",
        title: `What's new in v${VERSION}`,
        notes: [
            "The confetti when a recruitment envelope opens now really shows.",
            "In the recruitment test, a refused answer always says why and what to do next.",
            "Adding a student starts at the group you have open, and the server page says when the lab PC isn't answering.",
            "Assistants can ask for a new code while the window is open, and someone else on the committee decides, never the one who asks.",
            "Dropdowns, checkboxes, dates and times now look the same everywhere and are easier to press.",
            "An answer typed while the internet was down is sent again by itself once it is back.",
            "Two people who save in the same moment no longer overwrite each other: the second is told.",
            "The lab PC's warning limits, and when a board counts as stopped, can be set by you.",
            "On phones the background is fainter, a dialog's close button keeps its corner, and dialogs that came out plain are styled.",
        ],
        credits: "Phosphor icons (MIT). Inter, Plus Jakarta Sans and JetBrains Mono typefaces (SIL Open Font License).",
    },
});

export default function WhatsNew({ lang }: { lang: Lang }) {
    const t = T[lang];
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" className="ver" onClick={() => setOpen(true)}>
                {`v${VERSION}`}
                <span className="hide-phone"> · {t.open}</span>
            </button>
            <Dialog open={open} onClose={() => setOpen(false)} title={t.title} lang={lang}>
                <ul className="small">
                    {t.notes.map((n) => (
                        <li key={n}>{n}</li>
                    ))}
                </ul>
                <p className="small">{t.credits}</p>
            </Dialog>
        </>
    );
}
