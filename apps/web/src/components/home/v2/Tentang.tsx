/** The two parts of Beranda that never change: what the lab is, and what its logo means. */
import { useState, type CSSProperties } from "react";
import type { Lang } from "../../../lib/kelas";
import Badge from "../../v2/Badge";
import { BAGIAN_LOGO, P, type BagianLogo } from "../profil/profilStrings";
import Kepala from "./Kepala";

export function Tentang({ lang }: { lang: Lang }) {
    const t = P[lang];
    return (
        <section className="mt-20 tablet:mt-28 about9" aria-labelledby="ber-tentang">
            <div className="about9__t">
                <h2 id="ber-tentang">{t.tentangTitle}</h2>
                <p className="lede9">{t.tentangA}</p>
                <p>{t.tentangB}</p>
                <span className="lbl">{t.bidangLabel}</span>
                <p className="mchips">
                    {t.bidang.map((b) => (
                        <Badge key={b} tone="muted">
                            {b}
                        </Badge>
                    ))}
                </p>
            </div>
            <div className="about9__img">
                <img
                    src="/profil/tentang-jaket.webp"
                    srcSet="/profil/tentang-jaket-640.webp 640w, /profil/tentang-jaket.webp 1036w"
                    sizes="(max-width: 1099px) 55vw, 28vw"
                    alt={t.fotoJaket}
                    width={1036}
                    height={588}
                    loading="lazy"
                    decoding="async"
                />
                <img
                    src="/profil/tentang-papan-640.webp"
                    alt={t.fotoPapan}
                    width={640}
                    height={363}
                    loading="lazy"
                    decoding="async"
                />
            </div>
        </section>
    );
}

/** Where each part's pin sits on the 1200 x 567 logo. */
const PIN: Record<BagianLogo, [string, string]> = {
    awan: ["80%", "28%"],
    wifi: ["65.5%", "31%"],
    warna: ["50%", "50%"],
    huruf: ["30%", "62%"],
};

export function Logo({ lang }: { lang: Lang }) {
    const t = P[lang];
    const [pilih, setPilih] = useState<BagianLogo>("awan");
    return (
        <section className="mt-20 tablet:mt-28" aria-labelledby="ber-logo">
            <Kepala id="ber-logo" title={t.logoTitle} lede={t.logoLede} />
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 desktop:grid-cols-[1.2fr_1fr] items-stretch">
                <figure className="logo9__fig">
                    <span>
                        <img
                            src="/brand/iris-logo-1200.webp"
                            alt={t.logoAlt}
                            width={1200}
                            height={567}
                            loading="lazy"
                            decoding="async"
                        />
                        {BAGIAN_LOGO.map((b, i) => (
                            <i
                                key={b}
                                className="logo9__pin"
                                style={{ "--x": PIN[b][0], "--y": PIN[b][1] } as CSSProperties}
                                data-on={b === pilih || undefined}
                                aria-hidden="true"
                            >
                                {i + 1}
                            </i>
                        ))}
                    </span>
                </figure>
                <ol className="logo9__parts">
                    {BAGIAN_LOGO.map((b, i) => (
                        <li key={b}>
                            <button type="button" aria-pressed={b === pilih} onClick={() => setPilih(b)}>
                                <span className="mono">{`0${i + 1}`}</span>
                                <span>
                                    <b>{t.logoBagian[b].judul}</b>
                                    <span className="small">{t.logoBagian[b].isi}</span>
                                </span>
                            </button>
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}
