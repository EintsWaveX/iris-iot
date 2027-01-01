/**
 * /grading (Phase 13): Penilaian, reachable any time from the Asisten
 * navbar, only for scores. Tabs: Nilai TP (the groups and the grader),
 * Praktikum (every session's score table this semester) and SeeLabs (Periksa SeeLabs for the full right).
 * The tab is in the hash (#praktikum, #seelabs); ?modul= picks the TP
 * module; the grader is a history entry, so Back returns to the groups.
 * Buat Soal TP and Pengaturan TP moved to Kelola TP (/tp, 2026-10-21), which
 * the header's button opens; their old links (#soal, #pengaturan, #lms) go
 * there.
 */
import { useCallback, useEffect, useState } from "react";
import { ClipboardTextIcon, ClockCounterClockwiseIcon, HardDrivesIcon } from "@phosphor-icons/react";
import Fade from "../ui/Fade";
import ErrorView from "../ui/ErrorView";
import PageHeader from "../v2/PageHeader";
import Tabs from "../v2/Tabs";
import { getJson, href, useMe } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/kelas";
import { TPS } from "../tp/tpStrings";
import TpTab from "./TpTab";
import Grader from "./Grader";
import PraktikumTab from "./PraktikumTab";
import GerbangSeelabs from "../console/seelabs/GerbangSeelabs";
import SumberSeelabs from "../console/seelabs/SumberSeelabs";
import type { DataKelompok, GrupDinilai } from "./types";
import { modulDariUrl, semesterKini } from "./halaman";

type Tab = "tp" | "praktikum" | "seelabs";

function tabDariHash(): Tab {
    const h = typeof location === "undefined" ? "" : location.hash.replace(/^#/, "");
    if (h === "histori") return "praktikum"; // v2's name for it; the v1 #praktikum still works
    return h === "praktikum" || h === "seelabs" ? h : "tp";
}

/** An old link to a tab that moved to Kelola TP: where it lives now. */
function keKelola(lang: Lang): string | null {
    if (typeof location === "undefined") return null;
    const h = location.hash.replace(/^#/, "");
    if (h !== "soal" && h !== "pengaturan" && h !== "lms") return null;
    return href(lang, `/tp${location.search}#${h === "soal" ? "soal" : "pengaturan"}`);
}

export default function GradingPage({ lang }: { lang: Lang }) {
    const t = TPS[lang];
    const me = useMe();
    const asisten = me?.role === "asisten";
    const [tab, setTab0] = useState<Tab>(tabDariHash);
    const [modul, setModul0] = useState<number | null>(modulDariUrl);
    const [grader, setGrader] = useState<{ g: GrupDinilai; i: number } | null>(null);
    const [pindah] = useState(() => keKelola(lang));

    // The tab follows the hash, on load or followed in the page; a moved
    // tab's old link goes on to Kelola TP.
    useEffect(() => {
        if (pindah) location.replace(pindah);
    }, [pindah]);
    useEffect(() => {
        const on = () => {
            const ke = keKelola(lang);
            if (ke) location.replace(ke);
            else setTab0(tabDariHash());
        };
        on();
        window.addEventListener("hashchange", on);
        return () => window.removeEventListener("hashchange", on);
    }, [lang]);
    const setTab = (v: Tab) => {
        setTab0(v);
        history.replaceState(
            history.state,
            "",
            location.pathname + location.search + (v === "tp" ? "" : v === "praktikum" ? "#histori" : `#${v}`),
        );
    };
    const setModul = (m: number) => {
        setModul0(m);
        const u = new URL(location.href);
        u.searchParams.set("modul", String(m));
        history.replaceState(history.state, "", u);
    };

    const poll = usePoll(
        () => getJson<DataKelompok>(`/api/tp/kelompok?modul=${modul ?? 1}`).then((d) => (d.ok ? d : null)),
        120_000,
        asisten && modul !== null && tab === "tp",
        ["tp", "jadwal", "roster"],
        0,
        modul,
    );
    // No module in the address: the open one, else the latest that opened,
    // else Module 1.
    const [pilihAwal, setPilihAwal] = useState(false);
    useEffect(() => {
        if (!asisten || modul !== null || pilihAwal) return;
        setPilihAwal(true);
        void getJson<DataKelompok>("/api/tp/kelompok?modul=1")
            .then((d) => {
                const ms = d.ok ? d.modul : [];
                const buka = ms.find((x) => x.keadaan === "buka");
                const lalu = [...ms].reverse().find((x) => x.keadaan === "tutup");
                setModul0(buka?.modul ?? lalu?.modul ?? 1);
            })
            .catch(() => setModul0(1));
    }, [asisten, modul, pilihAwal]);

    // The grader is a history entry: Back closes it.
    const buka = useCallback((g: GrupDinilai, i: number) => {
        setGrader({ g, i });
        history.pushState({ tpGrader: true }, "", location.href);
        window.scrollTo({ top: 0 });
    }, []);
    useEffect(() => {
        const on = () => setGrader(null);
        window.addEventListener("popstate", on);
        return () => window.removeEventListener("popstate", on);
    }, []);

    if (me === undefined || pindah) return <span className="skeleton" style={{ height: 420 }} />;
    if (!asisten) return <ErrorView code={me ? 403 : 401} lang={lang} role={me?.role ?? null} />;

    const bolehSeelabs = me.hak?.full === true;
    const tabs = [
        {
            id: "tp",
            label: t.tabTp,
            icon: <ClipboardTextIcon aria-hidden="true" />,
            n: poll.data?.hitung.perluNilaiku || undefined,
        },
        {
            id: "praktikum",
            label: t.tabPraktikum,
            icon: <ClockCounterClockwiseIcon aria-hidden="true" />,
        },
        // SeeLabs itself is for everyone; the robot and the comparison under it are for the full right (Phase 14).
        {
            id: "seelabs",
            label: bolehSeelabs ? t.tabSeelabs : "SeeLabs",
            icon: <HardDrivesIcon aria-hidden="true" />,
        },
    ];
    const shown = tab;

    if (grader && modul !== null && poll.data) {
        // The group as it is now (scores and statuses follow the live data).
        const segar =
            poll.data.slot
                .flatMap((s) => s.kelompok)
                .find((g) => g.nomor === grader.g.nomor && g.anggota.some((a) => a.nim === grader.g.anggota[0]?.nim)) ??
            (grader.g.nomor === 0 ? { ...grader.g, anggota: poll.data.tanpaKelompok } : grader.g);
        return (
            <div className="grading">
                <Grader
                    lang={lang}
                    modul={modul}
                    grup={segar}
                    awal={grader.i}
                    onBack={() => history.back()}
                    onChanged={poll.refresh}
                />
            </div>
        );
    }

    return (
        <div className="grading">
            {/* Only what is already v2 sits in .v2: v1 bodies share class names (.stack, .modpick) with v2 rules. */}
            <div className="v2">
                <PageHeader
                    title={t.penilaian}
                    eyebrow={t.semesterLabel(semesterKini())}
                    context={t.lede}
                    action={
                        <a className="btn" href={href(lang, `/tp${modul ? `?modul=${modul}` : ""}`)}>
                            <ClipboardTextIcon aria-hidden="true" />
                            {t.kelolaTp}
                        </a>
                    }
                />
                <div className="gtabs">
                    <Tabs label={t.bagian} tabs={tabs} value={shown} onChange={(v) => setTab(v as Tab)} />
                </div>
            </div>
            <Fade k={shown}>
                {shown === "tp" ? (
                    <TpTab
                        lang={lang}
                        modul={modul ?? 1}
                        setModul={setModul}
                        data={modul === null ? null : poll.data}
                        onOpen={buka}
                        onFlip={poll.refresh}
                    />
                ) : shown === "praktikum" ? (
                    <PraktikumTab lang={lang} />
                ) : (
                    <div className="v2">
                        <div className="gpanel">
                            <GerbangSeelabs lang={lang} />
                            {bolehSeelabs && <SumberSeelabs lang={lang} />}
                        </div>
                    </div>
                )}
            </Fade>
        </div>
    );
}
