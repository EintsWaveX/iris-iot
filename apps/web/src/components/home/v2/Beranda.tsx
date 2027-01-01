/**
 * Beranda (page 09): the lab for everyone, with the viewer's own top. A guest and a praktikan get the hero, a praktikan
 * with their session under it; an asisten gets their day instead. The lab's own parts follow for all of them.
 */
import { getJson, href, tanggalPanjang, useMe, useSessionNow } from "../../../lib/app";
import { usePoll } from "../../../lib/hooks";
import { hariIniWib } from "../../../lib/jadwal";
import { jamServer } from "../../../lib/jam";
import type { Lang } from "../../../lib/kelas";
import { teksDi, type ProfilData } from "../../../lib/profil";
import { useProyektor, useTampil } from "../../../lib/proyektor";
import { openSignIn } from "../../../lib/signin";
import KartuModul, { type ModulKartu } from "../../module/v2/KartuModul";
import Langit, { type Lab } from "../../module/v2/Langit";
import StateView from "../../v2/StateView";
import { MK } from "../modulStrings";
import { P } from "../profil/profilStrings";
import BandPraktikan from "./BandPraktikan";
import { BR } from "./berandaStrings";
import HariAsisten from "./HariAsisten";
import Kepala from "./Kepala";
import { Bersama, DaftarAcara, Divisi, useProfil } from "./Lab";
import { Logo, Tentang } from "./Tentang";

export default function Beranda({ lang, modules }: { lang: Lang; modules: ModulKartu[] }) {
    const v = BR[lang];
    const asli = useMe();
    // The projector shows the page as its group's praktikan see it.
    const me = useTampil(asli);
    const pro = useProyektor(asli);
    const [data, muatLagi] = useProfil();
    const lab = usePoll(
        () => getJson<{ ok: boolean; sesi: Lab | null; pegang?: number[] }>("/api/session/lab?saya=1"),
        60_000,
        !!me,
        ["sesi", "jadwal", "jawaban"],
        15_000,
    );
    const now = useSessionNow(me?.role === "praktikan");
    // Until it is known who looks, nobody's top is drawn: a praktikan never sees the visitor's first.
    if (me === undefined)
        return (
            <div className="v2">
                <div className="wrap min-h-dvh" aria-busy="true" />
            </div>
        );
    const asisten = me?.role === "asisten";
    const editor = asisten && me.hak?.profil === true ? href(lang, "/lab-profile") : null;
    const pegang = lab.data?.pegang ?? [];
    const bagian = data && { lang, data, editor };
    return (
        <div className="v2">
            <div className="wrap ber9">
                {asisten ? (
                    <HariAsisten
                        lang={lang}
                        me={me}
                        lab={lab.data ? lab.data.sesi : lab.errors ? null : undefined}
                        pegang={pegang}
                    />
                ) : (
                    <>
                        <Hero lang={lang} data={data} masuk={!!me} />
                        {me && <BandPraktikan lang={lang} me={me} pro={pro} />}
                    </>
                )}
                {me && !(lab.errors && !lab.data) && (
                    <div className="ber9__langit">
                        <Langit
                            lang={lang}
                            lab={lab.data?.sesi}
                            milik={asisten ? pegang : me.kelompok && now.data?.milikSaya !== false ? [me.kelompok] : []}
                        />
                    </div>
                )}
                <Tentang lang={lang} />
                <section className="mt-20 tablet:mt-28" aria-labelledby="ber-modul">
                    <Kepala id="ber-modul" title={MK[lang].title} lede={MK[lang].lede} />
                    <ul className="mgrid">
                        {modules.map((m) => (
                            <li key={m.modul}>
                                <KartuModul lang={lang} m={m} tingkat="h3" />
                            </li>
                        ))}
                    </ul>
                </section>
                <Logo lang={lang} />
                {bagian ? (
                    <>
                        <Divisi {...bagian} />
                        <Bersama {...bagian} />
                        <DaftarAcara {...bagian} />
                        <DaftarAcara {...bagian} prestasi />
                    </>
                ) : data === undefined ? (
                    <div
                        className="mt-20 tablet:mt-28 h-[60rem] rounded-card bg-surface-1 motion-safe:animate-pulse"
                        aria-busy="true"
                    />
                ) : (
                    <div className="mt-20 tablet:mt-28">
                        <StateView
                            kind="error"
                            title={v.gagalT}
                            body={v.gagalP}
                            action={
                                <button type="button" className="btn btn--primary" onClick={muatLagi}>
                                    {v.ulang}
                                </button>
                            }
                        />
                    </div>
                )}
                {!asisten && <Penutup lang={lang} data={data} masuk={!!me} />}
            </div>
        </div>
    );
}

/** Where a visitor signs in, or a praktikan goes on. */
function Mulai({ lang, masuk, besar }: { lang: Lang; masuk: boolean; besar?: boolean }) {
    const kelas = `btn btn--primary${besar ? " btn--lg" : ""}`;
    return masuk ? (
        <a className={kelas} href={href(lang, "/dashboard")}>
            {BR[lang].dasbor}
        </a>
    ) : (
        <button type="button" className={kelas} onClick={() => openSignIn()}>
            {P[lang].praktikum}
        </button>
    );
}

function Hero({ lang, data, masuk }: { lang: Lang; data: ProfilData | null | undefined; masuk: boolean }) {
    const t = P[lang];
    const kini = hariIniWib(jamServer());
    // An inactive asisten the profile still shows is not an active one, and an event still to come was not held.
    const asisten = data && [...data.inti, ...data.divisi.flatMap((d) => d.anggota)].filter((o) => !o.nonaktif).length;
    const acara = data && data.acara.filter((a) => a.jenis !== "prestasi" && a.tanggal <= kini).length;
    const angka: [string, number | undefined][] = [
        ...(data === null ? [] : [[t.statAsisten, asisten ?? undefined] as [string, number | undefined]]),
        [t.statDivisi, 6],
        [t.statModul, 4],
        ...(acara ? [[t.statAcara, acara] as [string, number]] : []),
    ];
    return (
        <section className="hero9" aria-labelledby="ber-h">
            <div>
                <h1 id="ber-h">
                    {t.heroTitleA}IRIS{t.heroTitleB}
                </h1>
                <p className="lede9">{t.heroLede}</p>
                <div className="acts">
                    <Mulai lang={lang} masuk={masuk} besar />
                    <a className="btn btn--lg" href={href(lang, "/modules")}>
                        {t.browse}
                    </a>
                </div>
                <dl className="figs mt-10 max-w-[44rem]">
                    {angka.map(([nama, x]) => (
                        <div key={nama}>
                            <dt>{nama}</dt>
                            <dd>{x ?? " "}</dd>
                        </div>
                    ))}
                </dl>
            </div>
            <figure className="hero9__art">
                <img
                    src="/brand/iris-logo-1200.webp"
                    srcSet="/brand/iris-logo-640.webp 640w, /brand/iris-logo-1200.webp 1200w"
                    sizes="(max-width: 1099px) 78vw, 40vw"
                    alt={t.logoAlt}
                    width={1200}
                    height={567}
                    fetchPriority="high"
                />
            </figure>
        </section>
    );
}

/** The two ways in once more, and the next event when one is coming. */
function Penutup({ lang, data, masuk }: { lang: Lang; data: ProfilData | null | undefined; masuk: boolean }) {
    const t = P[lang];
    const kini = hariIniWib(jamServer());
    const nanti = data?.acara
        .filter((a) => a.jenis !== "prestasi" && a.tanggal >= kini)
        .sort((a, b) => a.tanggal.localeCompare(b.tanggal))[0];
    return (
        <section className="card band9 band9--end" aria-labelledby="ber-mulai">
            <div>
                <h2 id="ber-mulai">{t.closeTitle}</h2>
                <p>
                    {nanti ? t.closeNext(teksDi(nanti.judul, lang), tanggalPanjang(nanti.tanggal, lang)) : t.closeLede}
                </p>
            </div>
            <div className="acts">
                <a className="btn" href={href(lang, "/modules")}>
                    {t.browse}
                </a>
                <Mulai lang={lang} masuk={masuk} />
            </div>
        </section>
    );
}
