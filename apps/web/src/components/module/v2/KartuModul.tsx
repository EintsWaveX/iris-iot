/** A module as a card, the whole card its link: the list on /modules and Beranda's four. */
import type { CSSProperties, ReactNode } from "react";
import { href, MODUL_NAMA } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { modulLabel } from "../../../lib/labels";
import { MK } from "../../home/modulStrings";
import { ModConstellation } from "../../shared/Instruments";

/** Built from the module's content by lib/module-cards.ts. */
export interface ModulKartu {
    modul: number;
    judul: string;
    tagline: string;
    fakta: string[];
    berkas: { slug: string; blanks: number }[];
}

export default function KartuModul({
    lang,
    m,
    tingkat: Judul,
    tanda,
    kaki,
}: {
    lang: Lang;
    m: ModulKartu;
    tingkat: "h2" | "h3";
    tanda?: ReactNode;
    kaki?: ReactNode;
}) {
    const t = MK[lang];
    return (
        <article className="card mcard" style={{ "--m": `var(--mod-${m.modul})` } as CSSProperties}>
            <div className="mcard__art" aria-hidden="true">
                <ModConstellation m={m.modul} h={120} lang={lang} />
            </div>
            <div className="flex items-center justify-between gap-2 min-h-7">
                <p className="eyebrow">{modulLabel(m.modul, lang)}</p>
                <span className="acts">{tanda}</span>
            </div>
            <Judul>
                <a href={href(lang, `/modules/${m.modul}`)}>{MODUL_NAMA[m.modul]}</a>
            </Judul>
            <p>{t.tagline?.[m.modul] || m.tagline}</p>
            <p className="small">
                {m.fakta
                    .slice(0, 3)
                    .map((x) => t.fakta?.[x] ?? x)
                    .join(" · ")}
            </p>
            <div className="mcard__f">
                <span className="small">
                    {t.fact(
                        m.berkas.length,
                        m.berkas.reduce((a, b) => a + b.blanks, 0),
                    )}
                </span>
                {kaki}
            </div>
        </article>
    );
}
