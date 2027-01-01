/**
 * Check-in on /recruitment/test (mockup 13-tes, EXAM-ENGINE 5.5): who you are on the left, the checks
 * on the right. The checks start on their own, so nobody presses Lanjut to learn the server answered.
 * One press asks for full screen, which the browser only allows from a click, and records the three
 * steps (fullscreen, connection, name) the console's seat tile fills its dots from. A failed server
 * check offers Coba Lagi; the judge, a second screen and the browser only warn.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowsOutIcon, CheckIcon, CircleNotchIcon, ClockIcon, WarningIcon, XIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../lib/kelas";
import { selisihJam } from "../../../lib/jam";
import { isFail, recGet } from "../../../lib/recruitment/client";
import type { LiveStatus } from "../../../lib/live-socket";
import type { TestView } from "../../../lib/recruitment/seat-types";
import { tanggalWib } from "../../../lib/recruitment/gates";
import { screenCount } from "../../../lib/recruitment/seat-lockdown";
import { tgl } from "../waktu";
import { Bahasa, Layar } from "./Frame";
import { callHelp, postCheckin, toast } from "./seatApi";
import { TS } from "./testStrings";

/** The lab computers run Chrome; anything else only gets a warning row */
function chromium(): boolean {
    const nav = navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } };
    const brands = nav.userAgentData?.brands?.map((b) => b.brand) ?? [];
    return brands.length
        ? brands.some((b) => /chrom|edge/i.test(b) && !/not/i.test(b))
        : /Chrome\/|Edg\//.test(navigator.userAgent);
}

function roomLine(tv: TestView, lang: Lang): string {
    const i = tv.info;
    if (!i) return "";
    const parts = [i.title];
    if (i.startsAt) {
        const s = new Date(i.startsAt);
        parts.push(tgl(tanggalWib(s).tanggal, lang));
        if (i.endsAt)
            parts.push(`${tanggalWib(s).jam} ${TS[lang].notYet.to} ${tanggalWib(new Date(i.endsAt)).jam} WIB`);
    }
    return parts.join(" · ");
}

const TANDA = {
    ok: CheckIcon,
    warn: WarningIcon,
    bad: XIcon,
    wait: CircleNotchIcon,
    todo: ClockIcon,
};
type St = keyof typeof TANDA;

export default function CheckIn({
    lang,
    onLang,
    tv,
    link,
    enter,
    refresh,
}: {
    lang: Lang;
    onLang: (to: Lang) => void;
    tv: TestView;
    link: LiveStatus;
    enter: () => Promise<boolean>;
    refresh: () => void;
}) {
    const t = TS[lang].check;
    const c = tv.seat?.checkin ?? {};
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState<string | null>(null);
    const [rtt, setRtt] = useState<number | null | false>(null);
    const [liveWait, setLiveWait] = useState(true);
    const [round, setRound] = useState(0);
    const okBrowser = useRef(chromium());
    // A second screen counts as a violation during the test, so say so before it starts. Read in an
    // effect, not in the first render, so the server's page and the browser's agree; a browser that
    // cannot tell (Firefox, Safari) gets no row at all.
    const [screens, setScreens] = useState<"one" | "more" | "unknown">("unknown");
    useEffect(() => {
        const read = () => setScreens(screenCount(window.screen as { isExtended?: boolean }));
        read();
        const id = setInterval(read, 1000);
        return () => clearInterval(id);
    }, []);

    // One round trip to the API (the faster of two); the live link gets a few seconds.
    useEffect(() => {
        let off = false;
        setRtt(null);
        setLiveWait(true);
        (async () => {
            let best = Infinity;
            for (let i = 0; i < 2; i++) {
                const t0 = performance.now();
                const r = await recGet<TestView>("test");
                if (!isFail(r)) best = Math.min(best, Math.round(performance.now() - t0));
            }
            if (!off) setRtt(Number.isFinite(best) ? best : false);
        })();
        const w = setTimeout(() => !off && setLiveWait(false), 6000);
        return () => {
            off = true;
            clearTimeout(w);
        };
    }, [round]);

    const failed = rtt === false;
    const jalan = rtt !== null && !failed;
    // The live channel belongs to a seat, and the seat is made by the first check-in: until then there is
    // nothing to connect, which is not a fault (2026-11-07: it showed "Belum tersambung" as a warning).
    const noSeat = tv.seat === null;
    const liveSt: St = link === "live" ? "ok" : noSeat ? "todo" : liveWait && link !== "mati" ? "wait" : "warn";
    const ready = jalan && liveSt !== "wait";
    const rows: [St, string, string][] = [
        [
            rtt === null ? "wait" : failed ? "bad" : "ok",
            t.server,
            rtt === null ? t.wait : failed ? t.serverDown : t.serverOk(rtt as number),
        ],
        [jalan ? "ok" : "wait", t.clock, jalan ? t.clockOk(Math.round(Math.abs(selisihJam()) / 1000)) : t.waiting],
        [jalan ? (tv.judge ? "ok" : "warn") : "wait", t.judge, jalan ? (tv.judge ? t.judgeOk : t.judgeBad) : t.waiting],
    ];
    if (screens !== "unknown")
        rows.push([screens === "more" ? "warn" : "ok", t.screens, screens === "more" ? t.screensBad : t.screensOk]);
    if (!okBrowser.current) rows.push(["warn", t.browser, t.browserBad]);
    rows.push([
        liveSt,
        t.live,
        { ok: t.liveOk, todo: t.liveLater, wait: t.waiting, warn: t.liveBad, bad: t.liveBad }[liveSt],
    ]);

    // One press: full screen (needs this click), then the three steps the server keeps.
    async function masuk() {
        setBusy(true);
        setErr(null);
        try {
            // The room may have changed under the page (opened, finished): say which, and reload it.
            const gagal = (kode: string) => {
                setErr(TS[lang].reason[kode] ?? t.failed);
                if (kode in TS[lang].reason) refresh();
            };
            // The step the server kept says nothing about this page: a reload left full screen.
            if (!document.fullscreenElement && !(await enter())) return setErr(t.fsFail);
            if (!c.fullscreen) {
                const f = await postCheckin("fullscreen");
                if (!f.ok) return gagal(f.kode);
            }
            if (!c.connection) {
                const r = await postCheckin("connection", {
                    rttMs: typeof rtt === "number" ? rtt : undefined,
                    offsetMs: selisihJam(),
                    chromium: okBrowser.current,
                });
                if (!r.ok) return gagal(r.kode);
            }
            const n = await postCheckin("name");
            if (!n.ok) return gagal(n.kode);
            refresh();
        } finally {
            setBusy(false);
        }
    }
    const panggil = async () => {
        const baru = await callHelp();
        if (baru === null) toast(t.callFail, "warn");
        else toast(baru ? t.called : t.calledBefore);
    };

    return (
        <Layar>
            <Bahasa lang={lang} onLang={onLang} />
            <div className="tes-masuk">
                <div>
                    <h1>{t.title}</h1>
                    <p className="muted">{roomLine(tv, lang)}</p>
                    <dl className="card tes-siapa">
                        <div>
                            <dt>{t.name}</dt>
                            <dd>{tv.me.nama}</dd>
                        </div>
                        <div>
                            <dt>NIM</dt>
                            <dd className="mono">{tv.me.nim}</dd>
                        </div>
                    </dl>
                    <p className="muted">{t.fsNote}</p>
                    {err && (
                        <p className="fld__error" role="alert">
                            {err}
                        </p>
                    )}
                    <div className="acts">
                        {failed ? (
                            <button
                                type="button"
                                className="btn btn--primary btn--lg"
                                onClick={() => setRound((n) => n + 1)}
                            >
                                {t.retry}
                            </button>
                        ) : (
                            <button
                                type="button"
                                className="btn btn--primary btn--lg"
                                disabled={busy || !ready}
                                onClick={() => void masuk()}
                            >
                                <ArrowsOutIcon aria-hidden="true" />
                                {ready ? t.enter : t.checking}
                            </button>
                        )}
                        <button type="button" className="btn btn--ghost" onClick={() => void panggil()}>
                            {t.notMe}
                        </button>
                    </div>
                    <p className="small">
                        {t.help}{" "}
                        <button type="button" className="linkbtn" onClick={() => void panggil()}>
                            {t.callAsisten}
                        </button>
                    </p>
                </div>
                <section className="card" aria-labelledby="tes-cek">
                    <h2 id="tes-cek">{t.checksLabel}</h2>
                    <ul className="tes-cek">
                        {rows.map(([st, title, sub]) => {
                            const Ikon = TANDA[st];
                            return (
                                <li key={title} data-st={st}>
                                    <Ikon aria-hidden="true" />
                                    <span>
                                        <b>{title}</b>
                                        <span className="small">{sub}</span>
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                </section>
            </div>
        </Layar>
    );
}
