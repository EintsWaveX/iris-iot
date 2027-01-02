/** Photos one at a time, large: arrows, keys, a swipe and thumbnails. It may open over another dialog, so it is a native one too. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import type { Lang } from "../../lib/language";
import type { Foto } from "../../lib/team/lab-profile";
import Dialog from "../ui/Dialog";
import { P } from "./profil/profilStrings";

export interface FotoAlbum extends Foto {
    alt: string;
    cap?: ReactNode;
}

export default function Album({
    lang,
    title,
    sub,
    teks,
    pics,
    start = 0,
    onClose,
}: {
    lang: Lang;
    title: string;
    sub?: string;
    teks?: string;
    pics: FotoAlbum[];
    start?: number;
    onClose: () => void;
}) {
    const t = P[lang];
    const [i, setI] = useState(start);
    const strip = useRef<HTMLDivElement>(null);
    const sentuh = useRef(0);
    const banyak = pics.length > 1;
    const kini = Math.min(i, pics.length - 1); // a photo removed by an editor while it is open
    const putar = (d: number) => banyak && setI((kini + d + pics.length) % pics.length);
    const p = pics[kini];

    useEffect(() => {
        strip.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });
        // The photos either side load ahead, so a turn shows no blank.
        if (banyak) for (const d of [1, -1]) new Image().src = pics[(kini + d + pics.length) % pics.length]!.besar;
    }, [kini, banyak]);

    return (
        // The keys work wherever the focus is in the dialog, its close button too.
        <div
            onKeyDown={(e) => {
                if (e.key === "ArrowRight") putar(1);
                if (e.key === "ArrowLeft") putar(-1);
            }}
        >
            <Dialog open onClose={onClose} title={title} sub={sub} size="foto" lang={lang}>
                {teks && <p>{teks}</p>}
                {p && (
                    <figure
                        className="foto9"
                        onTouchStart={(e) => (sentuh.current = e.touches[0]!.clientX)}
                        onTouchEnd={(e) => {
                            const dx = e.changedTouches[0]!.clientX - sentuh.current;
                            if (Math.abs(dx) > 40) putar(dx < 0 ? 1 : -1);
                        }}
                    >
                        <img key={p.besar} src={p.besar} alt={p.alt} decoding="async" />
                        {p.cap && <figcaption>{p.cap}</figcaption>}
                    </figure>
                )}
                {banyak && (
                    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3">
                        <button
                            type="button"
                            className="icon-btn"
                            aria-label={t.fotoSebelumnya}
                            onClick={() => putar(-1)}
                        >
                            <CaretLeftIcon aria-hidden="true" />
                        </button>
                        <div className="foto9__strip" ref={strip}>
                            {pics.map((q, j) => (
                                <button
                                    key={q.kecil + j}
                                    type="button"
                                    aria-label={`${t.foto} ${j + 1}`}
                                    aria-current={j === kini || undefined}
                                    onClick={() => setI(j)}
                                >
                                    <img src={q.kecil} alt="" loading="lazy" decoding="async" />
                                </button>
                            ))}
                        </div>
                        <span className="foto9__n mono" aria-live="polite">
                            {t.halaman(kini + 1, pics.length)}
                        </span>
                        <button
                            type="button"
                            className="icon-btn"
                            aria-label={t.fotoBerikutnya}
                            onClick={() => putar(1)}
                        >
                            <CaretRightIcon aria-hidden="true" />
                        </button>
                    </div>
                )}
            </Dialog>
        </div>
    );
}
