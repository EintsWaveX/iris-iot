/**
 * A module's slides (a PDF, a Canva design, or both, then a switch), shared
 * by the module page's Brief step, the Praktikan's session bar, the
 * Dashboard's session card and the console's session bar. Decks are per
 * module, and a Praktikan only gets the modules they did a
 * practicum of (api/presentasi/[aksi].ts). A module may
 * have a Canva link for the Reguler classes and one for Internasional: the
 * one in the reader's content language comes first.
 */
import { useState, type CSSProperties } from "react";
import Dialog from "../ui/Dialog";
import PdfViewer from "../ui/PdfViewer";
import { dict } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { modulLabel } from "../../lib/labels";
import type { Deck } from "./slidesData";

export { urutDeck, useSlides, type Deck } from "./slidesData";

const T = dict({
    id: {
        sumber: "Sumber presentasi",
        judul: (m: string) => `Presentasi ${m}`,
        polos: "Presentasi",
        canvaId: "Canva Reguler",
        canvaEn: "Canva Internasional",
    },
    en: {
        sumber: "Slides source",
        judul: (m: string) => `${m} slides`,
        polos: "Slides",
        canvaId: "Canva Regular",
        canvaEn: "Canva International",
    },
});

/** The Canva frame: what the screen leaves under the dialog's head, but no taller than a 16:9 slide at the dialog's width */
const SIZE =
    "w-full min-h-[300px] h-[min(calc(100dvh_-_var(--chrome)),calc((min(1560px,100vw_-_32px)_-_48px)_*_0.5625_+_92px))]";

export default function SlidesDialog({
    open,
    onOpenChange,
    list,
    modul,
    lang,
}: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
    list: Deck[];
    /** The deck's module, for the title. */
    modul?: number;
    lang: Lang;
}) {
    const t = T[lang];
    const [idx, setIdx] = useState(0);
    const duaCanva = list.filter((d) => d.jenis === "tautan").length > 1;
    const p = list[Math.min(idx, list.length - 1)] ?? null;
    const judul = modul ? t.judul(modulLabel(modul, lang)) : t.polos;
    return (
        <Dialog open={open && Boolean(p)} onClose={() => onOpenChange(false)} title={judul} size="sheet" lang={lang}>
            <div
                className="flex flex-col gap-3 min-w-0"
                style={{ "--chrome": list.length > 1 ? "236px" : "180px" } as CSSProperties}
            >
                {list.length > 1 && (
                    <div className="seg" role="group" aria-label={t.sumber}>
                        {list.map((d, i) => (
                            <button key={i} type="button" aria-pressed={d === p} onClick={() => setIdx(i)}>
                                {d.jenis !== "tautan"
                                    ? "PDF"
                                    : !duaCanva
                                      ? "Canva"
                                      : d.bahasa === "en"
                                        ? t.canvaEn
                                        : t.canvaId}
                            </button>
                        ))}
                    </div>
                )}
                {p &&
                    (p.jenis === "tautan" ? (
                        <div className={`overflow-hidden rounded-ctl bg-surface-2 ${SIZE}`}>
                            <iframe
                                className="block size-full border-0"
                                src={p.url}
                                title={judul}
                                loading="lazy"
                                allow="fullscreen"
                                allowFullScreen
                            />
                        </div>
                    ) : (
                        <PdfViewer url={p.url} name={p.namaBerkas} title={judul} lang={lang} />
                    ))}
            </div>
        </Dialog>
    );
}
