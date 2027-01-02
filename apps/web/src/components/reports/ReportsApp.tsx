/**
 * Laporan, one island for /reports and /en/reports, asisten only. The address keeps the view, so Back and links
 * work: the home tabs (?tab=, lib/reports/tabs.ts), one session (?sesi=N), the written reports (?dokumen) and one report (?dok=N).
 */
import { useCallback, useEffect, useState } from "react";
import { href, useMe } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { FILTER_AWAL } from "../../lib/reports/reports";
import { alamatTab, bacaTabLaporan, type TabLaporan } from "../../lib/reports/tabs";
import { useDirektori } from "../../lib/team/people";
import ErrorView from "../ui/ErrorView";
import StateView from "../ui/StateView";
import Builder from "./Builder";
import Docs from "./Docs";
import { buatDraf } from "./dokumen/daftar";
import Home from "./Home";
import SessionPage from "./SessionPage";
import { labelSesi, useRiwayat } from "./data";
import { DS } from "./dokumen/strings";
import { L } from "./home/strings";
import { R } from "./strings";

type Rute = { v: "home"; tab: TabLaporan } | { v: "sesi"; id: number } | { v: "docs" } | { v: "dok"; id: number };

function bacaRute(): Rute {
    const q = new URLSearchParams(location.search);
    const n = (k: string) => {
        const x = Number(q.get(k));
        return Number.isInteger(x) && x > 0 ? x : null;
    };
    if (n("sesi")) return { v: "sesi", id: n("sesi")! };
    if (n("dok")) return { v: "dok", id: n("dok")! };
    if (q.has("dokumen")) return { v: "docs" };
    return { v: "home", tab: bacaTabLaporan(location.search, location.hash) };
}

export default function ReportsApp({ lang }: { lang: Lang }) {
    const t = R[lang];
    const me = useMe();
    const asisten = me?.role === "asisten";
    const dir = useDirektori(asisten);
    // The server render has no address; the view is read once mounted.
    const [rute, setRute] = useState<Rute>({ v: "home", tab: "sesi" });
    const [f, setF] = useState(FILTER_AWAL);
    // Only the home shows practice sessions; a written report is about real ones.
    const riwayat = useRiwayat(asisten, rute.v === "home" && f.tot);

    useEffect(() => {
        const on = () => setRute(bacaRute());
        on();
        window.addEventListener("popstate", on);
        return () => window.removeEventListener("popstate", on);
    }, []);
    const pergi = useCallback(
        (r: Rute) => {
            const base = href(lang, "/reports");
            const url =
                r.v === "sesi"
                    ? `${base}?sesi=${r.id}`
                    : r.v === "dok"
                      ? `${base}?dok=${r.id}`
                      : r.v === "docs"
                        ? `${base}?dokumen`
                        : `${base}${alamatTab(r.tab)}`;
            history.pushState(null, "", url);
            setRute(r);
            window.scrollTo({ top: 0 });
        },
        [lang],
    );

    const t2 = L[lang];
    if (me === undefined)
        return (
            <div className="v2">
                <div className="wrap lap11">
                    <StateView kind="loading" title={t2.loading} />
                </div>
            </div>
        );
    if (!asisten) return <ErrorView code={me ? 403 : 401} lang={lang} role={me?.role ?? null} why={t.forbidden} />;
    const c = { t, l: t2, lang, dir, me: me.nim };
    const admin = me.hak?.tim === true;

    if (rute.v === "sesi")
        return (
            <div className="v2">
                <div className="wrap lap11">
                    <SessionPage
                        key={rute.id}
                        sesiId={rute.id}
                        c={c}
                        onBack={() => pergi({ v: "home", tab: "sesi" })}
                        onBlockReport={async (teks, s) => {
                            const judul = `${labelSesi(s, lang)}`;
                            const id = await buatDraf("sesi", {
                                judul,
                                konteks: { sesiId: s.id },
                                blok: [
                                    { id: "b1", k: "h", v: t.whatHappened },
                                    ...(teks.trim() ? [{ id: "b2", k: "p", v: teks }] : [{ id: "b2", k: "p", v: "" }]),
                                ],
                            });
                            if (!id) return void window.Toast?.show(DS[lang].gagalAksi, "danger");
                            pergi({ v: "dok", id });
                        }}
                    />
                </div>
            </div>
        );
    if (rute.v === "docs" || rute.v === "dok")
        return (
            <div className="v2">
                <div className="wrap lap11">
                    {rute.v === "docs" ? (
                        <Docs
                            c={c}
                            onBack={() => pergi({ v: "home", tab: "sesi" })}
                            onOpen={(id) => pergi({ v: "dok", id })}
                        />
                    ) : (
                        <Builder
                            key={rute.id}
                            id={rute.id}
                            riwayat={riwayat}
                            c={c}
                            admin={admin}
                            onBack={() => pergi({ v: "docs" })}
                            onOpen={(id) => pergi({ v: "dok", id })}
                        />
                    )}
                </div>
            </div>
        );

    return (
        <div className="v2">
            <div className="wrap lap11">
                <Home
                    rows={riwayat.rows}
                    fail={riwayat.fail}
                    onRetry={() => void riwayat.load()}
                    c={c}
                    audit={me.hak?.audit === true}
                    f={f}
                    setF={setF}
                    tab={rute.tab}
                    setTab={(tab) => {
                        history.replaceState(null, "", `${href(lang, "/reports")}${alamatTab(tab)}`);
                        setRute({ v: "home", tab });
                    }}
                    onOpen={(id) => pergi({ v: "sesi", id })}
                    onDocs={() => pergi({ v: "docs" })}
                />
            </div>
        </div>
    );
}
