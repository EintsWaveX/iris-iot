/** The TP on Hari Ini: a card that leads outside a session, one row during it, and the semester's four windows. */
import { CaretRightIcon } from "@phosphor-icons/react";
import { href } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { modulLabel } from "../../../lib/labels";
import { TP_MENUNGGU } from "../../../lib/tp";
import { Hitung } from "../../tp/Jendela";
import KabarTp from "../../tp/KabarTp";
import { hariJam, judulJendela, STATUS_TONE, waktuPanjang, type TpSaya, type TpSayaModul } from "../../tp/shared";
import { modulKartu } from "../../tp/TpDash";
import { TPS } from "../../tp/tpStrings";
import Badge from "../../v2/Badge";

const statusDari = (m: TpSayaModul) => (m.keadaan === "tutup" && m.status === "belum" ? "kosong" : m.status);

function judul(m: TpSayaModul, lang: Lang): string {
    if (m.keadaan === "buka" && TP_MENUNGGU.includes(m.status))
        return m.status === "telat" ? TPS[lang].telatH : TPS[lang].masukH;
    return judulJendela(m.keadaan, m.jendela, lang);
}

export function TpKartu({ lang, d }: { lang: Lang; d: TpSaya | null }) {
    const t = TPS[lang];
    const m = modulKartu(d);
    if (!m) return null;
    const s = statusDari(m);
    return (
        <section className="card das-tp" aria-labelledby="das-tp-h">
            <div className="card__head">
                <p className="eyebrow">
                    {t.tp} · {modulLabel(m.modul, lang)}
                </p>
                {m.keadaan !== "belum" && <Badge tone={STATUS_TONE[s]}>{t.status[s]}</Badge>}
            </div>
            <h2 id="das-tp-h">{judul(m, lang)}</h2>
            {m.jendela && m.keadaan !== "tutup" && (
                <Hitung
                    lang={lang}
                    ke={m.keadaan === "buka" ? m.jendela.tutup : m.jendela.buka}
                    label={m.keadaan === "buka" ? t.tutupDalam : t.bukaDalam}
                    tutup={m.keadaan === "buka"}
                />
            )}
            {m.berkas.length > 0 && m.dikirimPada && (
                <p className="small das-resi">
                    {t.diterimaPada(waktuPanjang(m.dikirimPada, lang))}
                    {m.tandaTerima && ` · ${t.kodeTerima(m.tandaTerima.kode)}`}
                </p>
            )}
            <KabarTp lang={lang} kabar={d?.kabar} />
            <div className="acts">
                <a className="btn btn--primary btn--lg" href={href(lang, `/modules/${m.modul}?step=tp`)}>
                    {t.bukaTp}
                    <CaretRightIcon weight="bold" aria-hidden="true" />
                </a>
            </div>
        </section>
    );
}

export function TpBaris({ lang, d }: { lang: Lang; d: TpSaya | null }) {
    const t = TPS[lang];
    const m = modulKartu(d);
    if (!d || !m) return null;
    return (
        <section className="card das-tprow" aria-label={t.tp}>
            <div className="endrow">
                <p>
                    <span className="small">
                        {t.tp} · {modulLabel(m.modul, lang)}
                    </span>
                    <b>{judul(m, lang)}</b>
                    {/* A sent TP can still be replaced until then. */}
                    {m.keadaan === "buka" && TP_MENUNGGU.includes(m.status) && (
                        <span className="small">{judulJendela(m.keadaan, m.jendela, lang)}</span>
                    )}
                </p>
                <a className="btn" href={href(lang, `/modules/${m.modul}?step=tp`)}>
                    {t.bukaTp}
                </a>
            </div>
            <details>
                <summary>{t.tpSemester}</summary>
                <DaftarTp lang={lang} d={d} />
            </details>
        </section>
    );
}

export function TpSemester({ lang, d }: { lang: Lang; d: TpSaya | null }) {
    if (!d) return null;
    return (
        <section className="card">
            <div className="card__head">
                <h2>{TPS[lang].tpSemester}</h2>
            </div>
            <DaftarTp lang={lang} d={d} />
        </section>
    );
}

function DaftarTp({ lang, d }: { lang: Lang; d: TpSaya }) {
    const t = TPS[lang];
    return (
        <ul className="das-tpsem">
            {d.modul.map((m) => (
                <li key={m.modul}>
                    <a href={href(lang, `/modules/${m.modul}?step=tp`)}>{modulLabel(m.modul, lang)}</a>{" "}
                    {m.total != null ? (
                        <b className="mono">{m.total}</b>
                    ) : (
                        <span className="small">
                            {!m.keadaan
                                ? t.tanpaJendela
                                : m.keadaan === "belum" && m.jendela
                                  ? hariJam(m.jendela.buka, lang)
                                  : t.status[statusDari(m)]}
                        </span>
                    )}
                </li>
            ))}
        </ul>
    );
}
