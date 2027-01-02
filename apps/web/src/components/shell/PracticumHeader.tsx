/**
 * The practicum side's header and what hangs under it: the data logic of the v1 AppNav, kept, in
 * the v2 frame. Links follow the role (navFor); the Asisten's Lab menu carries Server, Laporan, Tim, Modul, Profil Lab and
 * Mode TOT. The account menu holds the Tampilan rows (DisplayRows), Rekrutmen, Lihat sebagai Peran, Tes kecepatan, Akun
 * Saya and Keluar; a visitor gets the Tampilan button and the centred Praktikum way in.
 *
 * Also here, as in v1, because this is the one island on every page: the language default and redirect, the Asisten's
 * presence ping, the Konsol PC request toast, projector mode, and the bars and notices under the header.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { DoorOpenIcon } from "@phosphor-icons/react";
import { getJson, href, meChanged, postJson, useMe, useSessionNow, dict, menitBerjalan, useTick } from "../../lib/app";
import { langForKelas, langOfPath, pathForLang, type Lang } from "../../lib/language";
import { readLangPref, saveLangPref, usePoll } from "../../lib/hooks";
import { keluarProyektor, sebagaiTampil, useProyektor } from "../../lib/session/projector";
import { selesaiLihatPeran } from "../../lib/team/view-as-role";
import { openSignIn } from "../../lib/signin";
import NavClock from "./NavClock";
import SessionMiniBar from "./SessionMiniBar";
import OfflineNotice from "./OfflineNotice";
import SiteNotice from "./SiteNotice";
import IdentityWatch from "./IdentityWatch";
import TotNotice, { useTotAktif } from "./TotNotice";
import LiveNotice, { LiveStatus } from "./LiveNotice";
import LabAlert from "./LabAlert";
import HadirNotice from "./HadirNotice";
import AlertRail from "./AlertRail";
import { LP, LihatPeranBar, LihatPeranDialog } from "./LihatPeran";
import DisplayRows from "./DisplayRows";
import { PortalIn } from "./Portal";
import { HeaderFrame, usePath, type HeaderLink } from "./SiteHeader";
import { barePath, faceOf, isActive, labFor, navFor } from "./nav";
import { SHELL } from "./shellStrings";
import type { SesiNow } from "../../lib/app";
import { durasiSesi } from "../../lib/schedule/timetable";
import { modulLabel } from "../../lib/labels";
import KodeMasuk from "./KodeMasuk";

/**
 * The Asisten's own running-session bar:
 * under the nav on every page except the Console while a session they
 * teach runs (`mengajar` from /api/session/now): the module, the clock
 * strip, and a way back to the session. The nav clock steps aside for it.
 */
const T = dict({
    id: {
        region: "Sesimu berjalan",
        name: "Sesimu Berjalan",
        open: "Buka Sesi",
        left: (m: number) => `sisa ${m} menit`,
    },
    en: {
        region: "Your session is running",
        name: "Your Session Is Running",
        open: "Open Session",
        left: (m: number) => `${m} minutes left`,
    },
});

function AsistenMiniBar({ lang, s }: { lang: Lang; s: SesiNow }) {
    const t = T[lang];
    const tick = useTick(30_000);
    const left = Math.max(0, durasiSesi(s) - menitBerjalan(s.mulaiPada, tick));
    return (
        <div className="minibar" role="region" aria-label={t.region}>
            <div className="wrap minibar__in">
                <b>
                    {modulLabel(s.modul, lang)} · {t.name}
                </b>
                <span>{t.left(left)}</span>
                <span className="minibar__acts">
                    {s.kodeMasuk && <KodeMasuk kode={s.kodeMasuk} lang={lang} />}
                    <a className="btn btn--small" href={href(lang, "/session")}>
                        {t.open}
                    </a>
                </span>
            </div>
        </div>
    );
}

/** ?perf=auto opens the on-device speed test (Base.astro loads scripts/perf-bench only then) */
const speedTest = () => location.assign(`${location.pathname}?perf=auto`);

export default function PracticumHeader({
    lang: built,
    path: firstPath,
    langFromUrl = false,
}: {
    lang: Lang;
    path: string;
    langFromUrl?: boolean;
}) {
    // On the 404 page (one built file for every missing path) the language comes from the address after hydration.
    const [lang, setLang] = useState<Lang>(built);
    useEffect(() => {
        if (!langFromUrl) return;
        const l = langOfPath(location.pathname);
        setLang(l);
        const skip = document.querySelector<HTMLElement>(".skip-link[data-from-url]");
        const text = l !== "id" ? skip?.getAttribute(`data-skip-${l}`) : null;
        if (skip && text) skip.textContent = text;
    }, [langFromUrl]);
    // Older links (?login=1, once the sign-in dialog) go to the /login page.
    useEffect(() => {
        const q = new URLSearchParams(location.search);
        if (q.get("login") !== "1") return;
        q.delete("login");
        const next = q.get("next");
        q.delete("next");
        const rest = q.toString();
        openSignIn(next ?? location.pathname + (rest ? `?${rest}` : ""));
    }, []);
    const t = SHELL[lang];
    const current = barePath(usePath(firstPath));
    const me = useMe();
    const now = useSessionNow(me !== undefined && me !== null);

    // An Asisten's presence (the Team page's online dot) is stamped by this call, every minute while the tab is in view.
    const asisten = me?.role === "asisten";
    const nowRef = useRef(now);
    nowRef.current = now;
    useEffect(() => {
        if (!asisten) return;
        const id = setInterval(() => !document.hidden && nowRef.current.refresh(), 60_000);
        return () => clearInterval(id);
    }, [asisten]);
    // Konsol PC: a dot on Lab and Server while something waits for this Asisten, and a toast when a new one comes in.
    const konsol = usePoll(
        () => getJson<{ ok: boolean; menunggu?: number }>("/api/server/konsol").then((d) => d.menunggu ?? 0),
        60_000,
        asisten,
        ["server"],
    );
    const waiting = konsol.data ?? 0;
    // TP files in my groups waiting to be graded, on Penilaian.
    const tp = usePoll(
        () => getJson<{ ok: boolean; perluNilai?: number }>("/api/tp/hitung").then((d) => d.perluNilai ?? 0),
        300_000,
        asisten,
        ["tp"],
    );
    const before = useRef(0);
    useEffect(() => {
        if (waiting > before.current) window.Toast?.show(t.consoleNew, "warn");
        before.current = waiting;
    }, [waiting, t.consoleNew]);
    const totOn = useTotAktif(asisten);

    // Projector mode: the Asisten is drawn as a Praktikan of the group they hold, so nothing Asisten-only reaches the projector.
    const pro = useProyektor(me);
    const shown = useMemo(() => sebagaiTampil(me, pro), [me, pro]);
    const role = shown?.role ?? "guest";
    const nav: HeaderLink[] = navFor(role, "practicum", lang).map((l) =>
        l.path === "/session" && now.data
            ? { ...l, dot: "ok" }
            : l.path === "/grading" && (tp.data ?? 0) > 0
              ? { ...l, badge: tp.data ?? 0 }
              : l,
    );
    const lab =
        role === "asisten"
            ? [
                  ...labFor(t, lang, shown?.hak?.profil === true).map((r) =>
                      r.href.endsWith("/servers") && waiting > 0 ? { ...r, dot: t.consoleWaiting } : r,
                  ),
                  {
                      href: href(lang, "/tot"),
                      label: t.totRow,
                      desc: totOn ? t.totRowOn : t.totRowOff,
                      on: !!totOn,
                  },
              ]
            : undefined;

    // A ClientRouter navigation in flight (the sign-in hand-off) already targets the right language.
    const leaving = useRef(false);
    useEffect(() => {
        const on = () => (leaving.current = true);
        document.addEventListener("astro:before-preparation", on);
        return () => document.removeEventListener("astro:before-preparation", on);
    }, []);
    // Language default: a personal choice wins; without one, a signed-in person follows the running session's class.
    useEffect(() => {
        if (me === undefined || leaving.current) return;
        const want: Lang | null = readLangPref() ?? (me && now.data ? langForKelas(now.data.kelas) : null);
        if (want && want !== lang)
            location.replace(pathForLang(location.pathname + location.search + location.hash, want));
    }, [me, now.data, lang]);
    const switchLang = (to: Lang) => {
        if (to === lang) return;
        saveLangPref(to);
        location.assign(pathForLang(location.pathname + location.search + location.hash, to));
    };

    // While a session runs, the first Keluar only asks; the second signs out.
    const [sure, setSure] = useState(false);
    async function signOut() {
        selesaiLihatPeran(false);
        try {
            await postJson("/api/auth/logout");
        } finally {
            meChanged();
            location.assign(href(lang, "/"));
        }
    }
    const [lihatPeran, setLihatPeran] = useState(false);

    // The session's clock lives in the bar under the header while the reader's own session runs (the nav clock steps aside).
    const onConsole = isActive("/session", current);
    const asistenBar = role === "asisten" && !!now.data?.mengajar && !onConsole;
    const sessionBar =
        role === "praktikan"
            ? !!now.data
            : role === "asisten"
              ? !!now.data?.mengajar || (onConsole && !!now.data)
              : false;

    const display = (
        <>
            <DisplayRows lang={lang} onLang={switchLang} />
            <button type="button" className="menu__link" onClick={speedTest}>
                {t.speed}
                <span className="block text-muted text-[0.82rem]">{t.speedSub}</span>
            </button>
        </>
    );
    const account = me &&
        !pro && {
            face: faceOf(me),
            label: t.account,
            body: (
                <>
                    <div className="menu__who">
                        <b>{me.role === "asisten" && me.kode ? `${me.nama} (${me.kode})` : me.nama}</b>
                        <span>
                            {me.role === "asisten"
                                ? [t.asisten, me.kodeDivisi && t.division(me.kodeDivisi), me.nim]
                                      .filter(Boolean)
                                      .join(" · ")
                                : [t.praktikan, me.kelompok && t.group(me.kelompok), me.nim]
                                      .filter(Boolean)
                                      .join(" · ")}
                        </span>
                    </div>
                    {display}
                    <a className="menu__link" href={href(lang, "/recruitment")}>
                        {t.toRecruitment}
                        <span className="block text-muted text-[0.82rem]">{t.toRecruitmentSub}</span>
                    </a>
                    {me.role === "asisten" && me.hak?.tim === true && !me.lihatPeran && (
                        <button type="button" className="menu__link" onClick={() => setLihatPeran(true)}>
                            {LP[lang].baris}
                        </button>
                    )}
                    <hr />
                    <a className="menu__link" href={href(lang, "/account")}>
                        {t.myAccount}
                    </a>
                    {sure && <p className="small menu__link">{t.signOutHint}</p>}
                    <button
                        type="button"
                        className="menu__link"
                        data-sure={sure ? "yes" : undefined}
                        data-keep
                        onClick={() => (now.data && !sure ? setSure(true) : void signOut())}
                    >
                        {sure ? t.signOutSure : t.signOut}
                    </button>
                </>
            ),
        };

    return (
        <>
            <HeaderFrame
                lang={lang}
                brandHref={href(lang, "/")}
                current={current}
                nav={nav}
                lab={lab}
                labDot={waiting > 0 ? t.consoleWaiting : undefined}
                center={
                    me === null &&
                    current !== "/login" && (
                        <button type="button" className="btn btn--primary" onClick={() => openSignIn()}>
                            {t.praktikum}
                            <DoorOpenIcon aria-hidden="true" />
                        </button>
                    )
                }
                util={
                    <>
                        {role === "asisten" && totOn && (
                            <a className="tot" href={href(lang, "/tot")} title={t.totOn}>
                                <i />
                                TOT<span>{t.totActive}</span>
                            </a>
                        )}
                        <NavClock lang={lang} inSession={sessionBar}>
                            {!pro && <LiveStatus lang={lang} />}
                        </NavClock>
                        {me && pro && (
                            <button
                                type="button"
                                className="btn btn--small"
                                onClick={() => {
                                    keluarProyektor();
                                    location.assign(href(lang, "/session"));
                                }}
                            >
                                {t.leaveProjector}
                            </button>
                        )}
                    </>
                }
                account={account || undefined}
                display={me === null ? display : undefined}
            />
            {current === "/" && !pro && <PortalIn lang={lang} />}
            {me?.lihatPeran && !pro && <LihatPeranBar lang={lang} me={me} />}
            {role === "praktikan" && (
                <SessionMiniBar lang={lang} now={now} proyektor={!!pro} kelompok={shown?.kelompok ?? null} />
            )}
            {asistenBar && now.data && <AsistenMiniBar lang={lang} s={now.data} />}
            <AlertRail lang={lang}>
                <OfflineNotice lang={lang} />
                <SiteNotice lang={lang} path={current} />
                {me?.role === "asisten" && !pro && <HadirNotice lang={lang} me={me} />}
                {me?.role === "asisten" && !pro && <LabAlert lang={lang} me={me} sesiBerjalan={!!now.data} />}
                {!pro && <LiveNotice lang={lang} />}
                {me?.role === "asisten" && !pro && current !== "/tot" && <TotNotice lang={lang} on={!!totOn} />}
            </AlertRail>
            <IdentityWatch lang={lang} me={me} now={now.data} />
            {me?.hak?.tim === true && <LihatPeranDialog lang={lang} open={lihatPeran} onOpenChange={setLihatPeran} />}
        </>
    );
}
