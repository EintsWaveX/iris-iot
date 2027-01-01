/**
 * The footer's version line and its "Yang baru" notes (mockup 01-shell, shell.js d-ver): a small dialog of what this
 * version changed, ending with the credits the old footer carried.
 */
import { useState } from "react";
import { dict } from "../../lib/app";
import type { Lang } from "../../lib/kelas";
import { VERSION } from "../../lib/versi";
import Dialog from "../ui/Dialog";

const T = dict({
    id: {
        open: "Yang baru",
        title: `Yang baru di v${VERSION}`,
        notes: [
            "CaAs yang diterima memilih sendiri kode asistennya.",
            "Asisten tahun keempat menjadi alumni saat akun asisten baru dibuat.",
            "Di Tim, nama dan kode bisa diubah, dan orang tanpa riwayat bisa dihapus.",
            "Halaman yang belum bisa kamu buka selalu menyebut sebabnya dan jalan keluarnya.",
            "Latar bergerak kembali, jauh lebih ringan dan tanpa asap. Pilihannya ada di Tampilan.",
            "Semua halaman muat dan rapi di layar kecil, dari ponsel sampai laptop yang pendek.",
            "Membuka daftar pilihan tidak lagi membuat halaman macet di perangkat yang mengurangi gerakan.",
        ],
        credits: "Ikon Phosphor (MIT). Huruf Inter, Plus Jakarta Sans dan JetBrains Mono (SIL Open Font License).",
    },
    en: {
        open: "What's new",
        title: `What's new in v${VERSION}`,
        notes: [
            "Accepted candidates choose their own assistant code.",
            "Fourth-year assistants become alumni when the new assistants' accounts are made.",
            "In Team, names and codes can be changed, and somebody without a past can be deleted.",
            "A page you cannot open yet always says why, and what to do next.",
            "The moving background is back, far lighter and without the smoke. Choose yours in Display.",
            "Every page fits small screens, from phones to low laptops.",
            "Opening a dropdown no longer freezes the page on devices that reduce motion.",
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
