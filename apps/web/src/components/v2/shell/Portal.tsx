/**
 * The door between the two sides of the site (DECISIONS 28, mockups 09 and 13): on Beranda, while Oprec is shown, it
 * leads into Rekrutmen; on every recruitment page it leads back to the practicum.
 */
import { lazy, Suspense } from "react";
import { ArrowLeftIcon, MegaphoneIcon } from "@phosphor-icons/react";
import { dict, href } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { useRecBanner } from "../../../lib/recruitment/client";

const T = dict({
    id: {
        inRegion: "Open Recruitment",
        running: "sedang berjalan.",
        enter: "Masuk ke Rekrutmen",
        outRegion: "Sisi Rekrutmen",
        side: "Rekrutmen",
        apart: "· terpisah dari praktikum",
        back: "Kembali ke Praktikum",
    },
    en: {
        inRegion: "Open Recruitment",
        running: "is running.",
        enter: "Go to Recruitment",
        outRegion: "Recruitment side",
        side: "Recruitment",
        apart: "· apart from the practicum",
        back: "Back to the Practicum",
    },
});

// The recruitment texts are long: only Beranda loads them, and only while Oprec is shown.
const BarisKabar = lazy(() => import("../../recruitment/home-banner/BarisKabar"));

function Isi({ lang, title, teks, ke = "/recruitment" }: { lang: Lang; title: string; teks: string; ke?: string }) {
    return (
        <>
            <p>
                <b>{title}</b> {teks}
            </p>
            <a className="btn btn--small" href={href(lang, ke)}>
                {T[lang].enter}
            </a>
        </>
    );
}

/** On every recruitment page: back to the practicum. */
export default function Portal({ lang }: { lang: Lang }) {
    const t = T[lang];
    return (
        <div className="portal portal--out" role="region" aria-label={t.outRegion}>
            <div className="wrap portal__in">
                <MegaphoneIcon aria-hidden="true" />
                <p>
                    <b>{t.side}</b> {t.apart}
                </p>
                <a className="btn btn--small" href={href(lang, "/")}>
                    <ArrowLeftIcon aria-hidden="true" />
                    {t.back}
                </a>
            </div>
        </div>
    );
}

/** Beranda's door in, with the viewer's own news: shown while the recruitment banner has something to show (Sembunyikan Oprec off, an edition on). */
export function PortalIn({ lang }: { lang: Lang }) {
    const { data, refresh } = useRecBanner();
    if (!data || data.kind === "none") return null;
    const t = T[lang];
    return (
        <div className="portal" role="region" aria-label={t.inRegion}>
            <div className="wrap portal__in">
                <MegaphoneIcon aria-hidden="true" />
                <Suspense fallback={<Isi lang={lang} title={data.title} teks={t.running} />}>
                    <BarisKabar lang={lang} banner={data} refresh={refresh}>
                        {(teks, ke) => (
                            <Isi lang={lang} title={data.title} teks={teks ? `· ${teks}` : t.running} ke={ke} />
                        )}
                    </BarisKabar>
                </Suspense>
            </div>
        </div>
    );
}
