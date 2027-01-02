/**
 * The Module 4 quiz game (games.irisiotlab.com). One island: it checks who is here and whether a Module 4 session is running, opens the
 * socket, and shows the projector's screens or the phone's.
 */
import { useEffect, useState, type ReactNode } from "react";
import {
    ClockIcon,
    ConfettiIcon,
    CornersOutIcon,
    GearSixIcon,
    HandPalmIcon,
    SpeakerHighIcon,
    SpeakerSlashIcon,
    WifiSlashIcon,
    WarningIcon,
    type Icon,
} from "@phosphor-icons/react";
import { useMe, useSessionNow } from "../../lib/app";
import { readLangPref, saveLangPref } from "../../lib/hooks";
import { bahasaKonten, langTag, resolveLang, type Lang } from "../../lib/language";
import { tiketDariAlamat } from "../../lib/quiz/links";
import { setSound, usePrefs } from "../../lib/prefs";
import Menu from "../reports/home/Menu";
import Fade from "../ui/Fade";
import DisplayRows, { LANGS } from "../shell/DisplayRows";
import { bunyi } from "./fx";
import HostLayar from "./Host";
import { K, type KuisTeks } from "./kuisStrings";
import PemainLayar from "./Pemain";
import { useKuis, type StatusSambung } from "./useKuis";

/** The main site, from the games host: games.irisiotlab.com lives under the site it belongs to. */
const situs = (jalan: string) => `${location.protocol}//${location.host.replace(/^games\./, "")}${jalan}`;

function Info({ ikon: Ikon, judul, sub, children }: { ikon: Icon; judul: string; sub?: string; children?: ReactNode }) {
    return (
        <section className="kz-inf">
            <span className="kz-inf__i">
                <Ikon aria-hidden="true" />
            </span>
            <h1>{judul}</h1>
            {sub && <p>{sub}</p>}
            {children}
        </section>
    );
}

function Bar({
    t,
    lang,
    ganti,
    status,
}: {
    t: KuisTeks;
    lang: Lang;
    ganti(l: Lang): void;
    status: StatusSambung | null;
}) {
    const { sound } = usePrefs();
    const [penuh, setPenuh] = useState(false);
    useEffect(() => {
        const f = () => setPenuh(!!document.fullscreenElement);
        document.addEventListener("fullscreenchange", f);
        return () => document.removeEventListener("fullscreenchange", f);
    }, []);
    const Suara = sound ? SpeakerHighIcon : SpeakerSlashIcon;
    return (
        <header className="kz-bar">
            <a className="kz-bar__id" href={situs("/")}>
                <img src="/brand/iris-logo-mark.webp" alt="IRIS Laboratory" width="62" height="28" />
                <span>
                    <b>{t.nama}</b>
                    <span className="small">{t.sub}</span>
                </span>
            </a>
            <div className="flex items-center gap-2 max-tablet:gap-1">
                {status && (
                    <span className="kz-net" role="status" data-off={status !== "terhubung" || undefined}>
                        <i aria-hidden="true" />
                        <span>{status === "terhubung" ? t.tersambung : t.menyambung}</span>
                    </span>
                )}
                <button
                    type="button"
                    className="icon-btn"
                    aria-pressed={sound}
                    aria-label={t.suara}
                    title={t.suara}
                    onClick={() => {
                        setSound(!sound);
                        if (!sound) window.setTimeout(() => bunyi("masuk"), 30);
                    }}
                >
                    <Suara aria-hidden="true" />
                </button>
                <button
                    type="button"
                    className="icon-btn max-tablet:hidden"
                    aria-pressed={penuh}
                    aria-label={t.layarPenuh}
                    title={t.layarPenuh}
                    onClick={() =>
                        void (document.fullscreenElement
                            ? document.exitFullscreen()
                            : document.documentElement.requestFullscreen?.())
                    }
                >
                    <CornersOutIcon aria-hidden="true" />
                </button>
                <Menu
                    label={t.tampilan}
                    align="end"
                    lebar
                    pemicu={
                        <button type="button" className="icon-btn" aria-label={t.tampilan} title={t.tampilan}>
                            <GearSixIcon aria-hidden="true" />
                        </button>
                    }
                >
                    {() => <DisplayRows lang={lang} onLang={ganti} ringkas />}
                </Menu>
                <div className="seg seg--xs" role="group" aria-label={t.bahasa}>
                    {LANGS.map(([l, teks]) => (
                        <button
                            key={l}
                            type="button"
                            aria-pressed={l === lang}
                            lang={undefined}
                            onClick={() => ganti(l)}
                        >
                            {teks}
                        </button>
                    ))}
                </div>
            </div>
        </header>
    );
}

export default function KuisApp() {
    const me = useMe();
    const masuk = me !== undefined && me !== null;
    const sesiPoll = useSessionNow(masuk);
    const sesi = sesiPoll.data;
    const [pref, setPref] = useState<Lang | null>(readLangPref);
    const lang = resolveLang(pref, sesi?.kelas ?? null);
    const t = K[lang];
    useEffect(() => {
        document.documentElement.lang = langTag(lang);
    }, [lang]);

    // Arrived from the main site's "Buka Kuis": trade the ticket in the link for this host's own cookie.
    const [tukar, setTukar] = useState(true);
    useEffect(() => {
        const tiket = tiketDariAlamat(location.hash);
        history.replaceState(null, "", location.pathname + location.search);
        if (!tiket) return setTukar(false);
        void fetch("/api/auth/kuis-masuk", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tiket }),
        })
            .then((r) => (r.ok ? location.reload() : setTukar(false)))
            .catch(() => setTukar(false));
    }, []);

    // Signed out: the site's own sign-in, then back here.
    useEffect(() => {
        if (me === null && !tukar) location.replace("/login?next=%2F");
    }, [me, tukar]);

    const adaSesi = !!sesi && sesi.modul === 4;
    const asisten = me?.role === "asisten";
    const boleh = adaSesi && (asisten || (sesi.milikSaya !== false && !sesi.lihatSaja));
    const kuis = useKuis(masuk && boleh, bahasaKonten(lang));
    const { lihat, aku, status, alasan } = kuis;

    // A pop of sound when a game reaches this screen.
    useEffect(() => {
        if (status === "terhubung") bunyi("masuk");
    }, [status]);

    useEffect(() => {
        if (kuis.galat) window.Toast?.show(t.galat[kuis.galat.kode] ?? t.galat.gagal, "warn");
        // Only a new refusal, not the same one again in another language.
    }, [kuis.galat]);

    const lagi = (
        <button type="button" className="btn" onClick={kuis.sambungUlang}>
            {t.coba}
        </button>
    );
    const masukLagi = (
        <a className="btn btn--primary" href="/login?next=%2F&ulang=1">
            {t.masukBtn}
        </a>
    );
    // Which kind of screen is up: when it changes the old one fades out and the new one in.
    let layar: string;
    let isi: ReactNode;
    if (tukar || me === undefined || (masuk && sesiPoll.updatedAt === null && !sesiPoll.ditolak))
        [layar, isi] = ["muat", <Info ikon={ClockIcon} judul={t.memuat} />];
    else if (me === null)
        [layar, isi] = [
            "masuk",
            <Info ikon={HandPalmIcon} judul={t.masukDulu}>
                {masukLagi}
            </Info>,
        ];
    // Over: the server said so, or the session went away while a game was on this screen.
    else if ((status === "ditutup" && alasan === "sesi-selesai") || (!adaSesi && lihat))
        [layar, isi] = [
            "selesai",
            <Info
                ikon={ConfettiIcon}
                judul={t.selesaiTitle}
                sub={
                    lihat?.peran === "pemain" && lihat.taMasuk !== null
                        ? `${t.makasih} ${lihat.taMasuk ? t.taTersimpan : t.taSudahAda}`
                        : t.makasih
                }
            >
                <a className="btn btn--primary" href={situs(asisten ? "/session" : "/dashboard")}>
                    {asisten ? t.keKonsol : t.keDasbor}
                </a>
            </Info>,
        ];
    else if (!adaSesi) [layar, isi] = ["belum", <Info ikon={ClockIcon} judul={t.belumAdaTitle} sub={t.belumAdaSub} />];
    else if (!boleh)
        [layar, isi] = [
            "bukan",
            <Info
                ikon={WarningIcon}
                judul={sesi.lihatSaja ? t.lihatSajaTitle : t.bukanSesimuTitle}
                sub={sesi.lihatSaja ? t.lihatSajaSub : t.bukanSesimuSub}
            >
                {masukLagi}
            </Info>,
        ];
    else if (status === "ditutup")
        [layar, isi] = [
            "ditutup",
            <Info
                ikon={HandPalmIcon}
                judul={alasan === "dikeluarkan" ? t.dikeluarkanTitle : t.penuhTitle}
                sub={alasan === "dikeluarkan" ? t.dikeluarkanSub : t.penuhSub}
            >
                {lagi}
            </Info>,
        ];
    else if (!lihat || !aku)
        [layar, isi] =
            status === "putus"
                ? [
                      "putus",
                      <Info ikon={WifiSlashIcon} judul={t.putusTitle} sub={t.putusSub}>
                          {lagi}
                      </Info>,
                  ]
                : ["muat", <Info ikon={ClockIcon} judul={t.memuat} />];
    else if (lihat.peran === "host")
        [layar, isi] = ["host", <HostLayar v={lihat} k={kuis} aku={aku} t={t} lang={lang} kodeSesi={sesi.kodeMasuk} />];
    else [layar, isi] = ["pemain", <PemainLayar v={lihat} k={kuis} aku={aku} t={t} />];

    const main = layar === "host" || layar === "pemain";
    return (
        <div className="v2">
            <div className="kz-app" data-layar={layar}>
                <Bar
                    t={t}
                    lang={lang}
                    ganti={(l) => (saveLangPref(l), setPref(l))}
                    status={boleh && status !== "ditutup" ? status : null}
                />
                {main && status !== "terhubung" && (
                    <p className="kz-putus" role="alert">
                        <i aria-hidden="true" />
                        {t.terputus}
                        <button type="button" className="linkbtn" onClick={kuis.sambungSegera}>
                            {t.coba}
                        </button>
                    </p>
                )}
                <Fade k={layar} className="kz-layar">
                    {main ? isi : <main className="kz-main">{isi}</main>}
                </Fade>
            </div>
        </div>
    );
}
