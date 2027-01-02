/**
 * The recruitment side's header: Beranda and one link more, the Panel for Panitia, Jadwalku for a
 * CaAs, Tahapan for everybody else. A candidate is their CaAs account (the practicum's Praktikan sign-in does not count here), IdentityWatch says so
 * when an Asisten's sign-in ends, and signing out lands on the real Home. None of the practicum's polling runs here.
 */
import { useEffect, useState } from "react";
import { DoorOpenIcon } from "@phosphor-icons/react";
import { href, meChanged, postJson, dict } from "../../lib/app";
import { pathForLang, type Lang } from "../../lib/language";
import { readLangPref, saveLangPref, usePoll } from "../../lib/hooks";
import { useLatihanMode, useRecOrang } from "../../lib/recruitment/practice-client";
import { bukaAkun, recPost, TAB_GANTI, useRecAkun, useRecEdition, isFail, recGet } from "../../lib/recruitment/client";
import NavClock from "./NavClock";
import AlertRail from "./AlertRail";
import OfflineNotice from "./OfflineNotice";
import SiteNotice from "./SiteNotice";
import { LatihanBar, LatihanBaris } from "../recruitment/Latihan";
import IdentityWatch from "./IdentityWatch";
import { REC } from "../recruitment/recruitmentStrings";
import DisplayRows from "./DisplayRows";
import Portal from "./Portal";
import { HeaderFrame, usePath } from "./SiteHeader";
import { barePath, faceOf, navFor } from "./nav";
import { SHELL } from "./shellStrings";
import { useSiaranStatus } from "../../lib/live/broadcast";
import type { LccJudge } from "../../lib/recruitment/livecode/api";

/**
 * The lab PC's connection, in the panel header (5 Nov 2026), the way the practicum nav shows
 * "Langsung": a pulsing dot and one word. Green "Terhubung" while the judge on the lab PC
 * reports, red "Terputus" when it stopped reporting, orange "Menyambung Ulang" while this page
 * cannot tell (its live link or its own check is failing and retrying), so a flaky page never
 * claims the lab PC is down.
 */
const T = dict({
    id: {
        ok: "Terhubung",
        off: "Terputus",
        retry: "Menyambung Ulang",
        pc: "PC Lab",
        tipOk: "PC Lab menjawab dan siap menilai Live Coding.",
        tipOff: "PC Lab tidak menjawab. Kiriman kandidat menunggu di queue sampai PC Lab hidup lagi.",
        tipRetry: "Status PC Lab belum bisa dipastikan. Mencoba menyambung lagi.",
    },
    en: {
        ok: "Connected",
        off: "Disconnected",
        retry: "Reconnecting",
        pc: "Lab PC",
        tipOk: "The lab PC answers and is ready to judge Live Coding.",
        tipOff: "The lab PC does not answer. Candidates' submissions wait in the queue until it is back.",
        tipRetry: "The lab PC's status can't be confirmed right now. Trying to connect again.",
    },
});

function LabPcStatus({ lang }: { lang: Lang }) {
    const t = T[lang];
    const live = useSiaranStatus();
    const poll = usePoll<LccJudge | null>(
        async () => {
            const r = await recGet<LccJudge & { ok: true }>("lcc-judge");
            if (isFail(r)) throw new Error(String(r.status || 408));
            return r;
        },
        60_000,
        true,
        ["recjudge"],
        300,
    );
    const d = poll.data;
    // Nothing to say until the first answer, unless the first tries already failed
    if (!d && poll.errors === 0) return null;
    const tone: "ok" | "off" | "retry" =
        poll.errors > 0 || live === "putus" || !d ? "retry" : d.judgeReady ? "ok" : "off";
    const word = tone === "ok" ? t.ok : tone === "off" ? t.off : t.retry;
    const tip = tone === "ok" ? t.tipOk : tone === "off" ? t.tipOff : t.tipRetry;
    return (
        <span
            className="rec-labpc"
            role="status"
            data-tone={tone}
            title={`${t.pc}: ${tip}`}
            aria-label={`${t.pc}: ${word}`}
        >
            <span className="rec-labpc__dot" aria-hidden="true" />
            <span className="rec-labpc__t">{word}</span>
        </span>
    );
}

const speedTest = () => location.assign(`${location.pathname}?perf=auto`);

export default function RecruitmentHeader({ lang, path: firstPath }: { lang: Lang; path: string }) {
    const t = SHELL[lang];
    const rt = REC[lang].nav;
    const path = barePath(usePath(firstPath));
    // Jadwalku is a tab of the CaAs's page: the address says which tab is open, and the page says when it changes.
    const [jadwal, setJadwal] = useState(false);
    useEffect(() => {
        const baca = () => setJadwal(new URLSearchParams(location.search).get("tab") === "jadwal");
        baca();
        window.addEventListener(TAB_GANTI, baca);
        return () => window.removeEventListener(TAB_GANTI, baca);
    }, [path]);
    const current = jadwal && path === "/recruitment" ? "/recruitment?tab=jadwal" : path;
    const me = useRecOrang();
    const asisten = me?.role === "asisten";
    const akun = useRecAkun(me !== undefined && !asisten);
    const oprec = asisten ? null : (akun.data?.account ?? null);
    const person = asisten ? me : oprec ? { role: "praktikan" as const, nim: oprec.nim, nama: oprec.nama } : null;
    const guest = me !== undefined && !asisten && akun.updatedAt !== null && !oprec;
    // An Asisten acting As CaAs keeps the Mode Latihan entry so they can leave it.
    const latihanCaas = useLatihanMode() === "caas";
    const edition = useRecEdition(me !== undefined);
    const panitia = asisten && edition.data?.viewer === "panitia";

    // The saved language wins, as on every other page.
    useEffect(() => {
        if (me === undefined) return;
        const pref = readLangPref();
        if (pref && pref !== lang)
            location.replace(pathForLang(location.pathname + location.search + location.hash, pref));
    }, [me, lang]);
    const switchLang = (to: Lang) => {
        if (to === lang) return;
        saveLangPref(to);
        location.assign(pathForLang(location.pathname + location.search + location.hash, to));
    };

    async function signOut() {
        try {
            // The oprec account signs out on its own; the practicum sign-in stays as it is.
            if (asisten) await postJson("/api/auth/logout");
            else await recPost("account-signout");
        } finally {
            meChanged();
            location.assign(href(lang, "/"));
        }
    }

    const display = (
        <>
            <DisplayRows lang={lang} onLang={switchLang} />
            <button type="button" className="menu__link" onClick={speedTest}>
                {t.speed}
                <span className="block text-muted text-[0.82rem]">{t.speedSub}</span>
            </button>
        </>
    );

    return (
        <>
            <HeaderFrame
                lang={lang}
                brandHref={href(lang, "/recruitment")}
                current={current}
                nav={navFor(person?.role ?? "guest", "recruitment", lang, panitia)}
                center={
                    guest && (
                        <button type="button" className="btn btn--primary" onClick={() => bukaAkun()}>
                            {rt.signIn}
                            <DoorOpenIcon aria-hidden="true" />
                        </button>
                    )
                }
                util={
                    <>
                        {panitia && <LabPcStatus lang={lang} />}
                        <NavClock lang={lang} inSession={false} />
                    </>
                }
                account={
                    person
                        ? {
                              face: faceOf({ ...person, kode: asisten ? me?.kode : undefined }),
                              label: t.account,
                              body: (
                                  <>
                                      <div className="menu__who">
                                          <b>{person.nama}</b>
                                          <span>
                                              {asisten ? rt.who(person.role) : "CaAs"} · {person.nim}
                                              {oprec?.kode && ` · ${oprec.kode}`}
                                          </span>
                                      </div>
                                      {display}
                                      <a className="menu__link" href={href(lang, "/")}>
                                          {t.toPracticum}
                                          <span className="block text-muted text-[0.82rem]">{t.toPracticumSub}</span>
                                      </a>
                                      {(asisten || latihanCaas) && <LatihanBaris lang={lang} />}
                                      <hr />
                                      {asisten && (
                                          <a className="menu__link" href={href(lang, "/account")}>
                                              {t.myAccount}
                                          </a>
                                      )}
                                      <button type="button" className="menu__link" onClick={() => void signOut()}>
                                          {rt.signOut}
                                      </button>
                                  </>
                              ),
                          }
                        : undefined
                }
                display={person ? undefined : display}
            />
            <Portal lang={lang} />
            <LatihanBar lang={lang} />
            <AlertRail lang={lang}>
                <OfflineNotice lang={lang} />
                <SiteNotice lang={lang} path={path} />
            </AlertRail>
            <IdentityWatch lang={lang} me={asisten ? me : null} now={null} />
        </>
    );
}
