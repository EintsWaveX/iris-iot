/**
 * One PC Server: its head (how it stands, where it is, who looks after it), its figures, and five tabs. The page asks again
 * every minute, takes each heartbeat as it lands, and hands the same detail to every tab. The open tab lives in the address
 * (lib/pc/server-tab.ts).
 */
import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import Badge from "../ui/Badge";
import LoadView from "../ui/LoadView";
import StateView from "../ui/StateView";
import Tabs from "../ui/Tabs";
import Lalu from "../ui/Lalu";
import { getJson, href, HttpError, localeOf, useTick } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/language";
import { durasiLabel, modulLabel } from "../../lib/labels";
import { useDirektori } from "../../lib/team/people";
import { alamatServer, bacaTab, type TabServer } from "../../lib/pc/server-tab";
import { bacaHasilSiap, barisPembaruan, perintahHabisPada } from "../../lib/pc/server-facts";
import { useBatas } from "../../lib/live/broadcast";
import { isOnline, useDenyutLangsung, type Bisa, type Detail } from "./data";
import Enroll from "./Enroll";
import Gauges from "./Gauges";
import KonsolPc, { KonsolBanner } from "./konsol/KonsolPc";
import { konsolBerakhirPada, type KonsolData } from "./konsol/data";
import Overview, { OfflineCard } from "./Overview";
import Ready from "./Ready";
import Settings from "./Settings";
import { S } from "./strings";
import Updates from "./Updates";

export default function ServerDetail({
    lang,
    id,
    bisa,
    onBack,
    dari,
}: {
    lang: Lang;
    id: number;
    bisa: Bisa;
    onBack: () => void;
    dari: string | null;
}) {
    const t = S[lang];
    const [tab, setTab] = useState<TabServer>(() => bacaTab(location.search, location.hash));
    // The Konsol stays mounted once opened: leaving the tab must not drop a running terminal.
    const [konsolBuka, setKonsolBuka] = useState(tab === "kon");
    const [setup, setSetup] = useState(false);
    const [hilang, setHilang] = useState(false);

    function go(next: TabServer) {
        setTab(next);
        if (next === "kon") setKonsolBuka(true);
        history.replaceState(null, "", alamatServer(id, next, dari));
    }
    useEffect(() => {
        const baca = () => {
            const x = bacaTab(location.search, location.hash);
            setTab(x);
            if (x === "kon") setKonsolBuka(true);
        };
        window.addEventListener("popstate", baca);
        window.addEventListener("hashchange", baca);
        return () => {
            window.removeEventListener("popstate", baca);
            window.removeEventListener("hashchange", baca);
        };
    }, []);

    const poll = usePoll(
        async () => {
            try {
                const d = await getJson<{ ok: boolean } & Detail>(`/api/server/${id}`);
                if (!d.ok) throw new HttpError("404");
                return d as Detail;
            } catch (e) {
                if (e instanceof HttpError && e.message === "404") setHilang(true);
                throw e;
            }
        },
        60_000,
        !hilang,
        ["server"],
        0,
        id,
    );
    const data = poll.data;
    useDenyutLangsung(
        true,
        (d) => {
            if (d.serverId !== id) return;
            poll.ubah((x) => ({
                ...x,
                denyutTerakhir: d.denyut,
                server: d.kondisi ? { ...x.server, kondisi: d.kondisi, kondisiPada: d.kondisiPada ?? null } : x.server,
            }));
        },
        poll.refresh,
    );
    // The next command to run out, and the Konsol request or console to end: each is a moment the page asks again by itself.
    const habis = useMemo(() => {
        const x = (data?.perintah ?? []).map(perintahHabisPada).filter((v): v is number => v !== null);
        return x.length ? Math.min(...x) : null;
    }, [data?.perintah]);
    useBatas(habis, ["server"]);
    useTick(5_000); // Online turns into Offline by the clock, also when no answer comes
    const konsol = usePoll(
        async () => {
            const d = await getJson<KonsolData | { ok: false }>(`/api/server/${id}?aksi=konsol`);
            if (!d.ok) throw new Error("konsol");
            return { d: d as KonsolData, pada: Date.now() };
        },
        60_000,
        !hilang,
        ["server"],
        0,
        id,
    );
    const kd = konsol.data?.d ?? null;
    const dibaca = konsol.data?.pada ?? 0;
    useBatas(konsolBerakhirPada(kd, konsol.data?.pada ?? null), ["server"]);
    const dir = useDirektori();
    const siapa = (n: string | null) => (n ? dir.nama(n) : "");

    const kembali = (
        <a
            className="back10"
            href={href(lang, `/servers${alamatServer(null, "ring", dari)}`)}
            onClick={(e: MouseEvent) => {
                if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                e.preventDefault();
                onBack();
            }}
        >
            <ArrowLeftIcon aria-hidden="true" />
            {t.back}
        </a>
    );
    if (hilang)
        return (
            <>
                {kembali}
                <StateView kind="error" title={t.notFound} body={t.goneBody} />
            </>
        );
    if (!data)
        return (
            <>
                {kembali}
                <LoadView lang={lang} poll={poll} loading={t.loading} failed={t.loadFailPc} body={t.loadFailBody} />
            </>
        );

    const s = data.server;
    const hb = data.denyutTerakhir;
    const st = !s.terdaftar ? "wait" : isOnline(hb, data.batasLuringDetik) ? "on" : "off";
    const fakta: ReactNode[] = [
        s.lokasi,
        s.alamatLan && <span className="mono">{s.alamatLan}</span>,
        st === "on" && !!hb?.uptimeSec && t.upSince(durasiLabel(Math.floor(hb.uptimeSec / 60), lang)),
        hb && <Lalu iso={hb.pada} lang={lang} fmt={t.beat} />,
        data.sesiModul !== null && <b>{t.inUse(modulLabel(data.sesiModul, lang))}</b>,
    ].filter(Boolean);
    const kosong = [!s.lokasi && t.location, !s.penanggungJawab && t.pic].filter((x): x is string => !!x);
    const siap = bacaHasilSiap(data.siapRiwayat[0]?.keluaran);
    const perlu = barisPembaruan(s.infoSistem, s.agenVersi, data.situsIot, data.bundelTerbit).filter(
        (b) => b.status === "perlu",
    ).length;
    const p = { lang, id, data, refresh: poll.refresh, bisa, siapa };
    const panel = (k: TabServer, isi: ReactNode) => (
        <div role="tabpanel" id={`p-${k}`} aria-labelledby={`t-${k}`} hidden={tab !== k} className="panel10">
            {isi}
        </div>
    );

    return (
        <>
            {kembali}
            {poll.errors > 1 && !poll.ditolak && (
                <p className="gbanner gbanner--warn pch10__kabar" role="status">
                    {t.offlineBanner}
                </p>
            )}
            {kd?.aktif && kd.aktif.oleh !== bisa.nim && (
                <KonsolBanner
                    lang={lang}
                    row={kd.aktif}
                    dibaca={dibaca}
                    bisaPutus={bisa.istimewa}
                    refresh={konsol.refresh}
                    onJoin={tab === "kon" ? undefined : () => go("kon")}
                />
            )}
            <header className="pch10">
                <h1>
                    {s.nama}
                    <Badge tone={st === "on" ? "ok" : st === "off" ? "danger" : "muted"}>
                        {st === "on" ? t.online : st === "off" ? t.offline : t.waiting}
                    </Badge>
                </h1>
                <p>
                    {fakta.map((x, i) => (
                        <span key={i}>{x}</span>
                    ))}
                </p>
                {(s.penanggungJawab || s.catatan) && (
                    <p>
                        {s.penanggungJawab && <span>{t.picIs(s.penanggungJawab)}</span>}
                        {s.catatan && <span>{s.catatan}</span>}
                    </p>
                )}
                {bisa.full && kosong.length > 0 && (
                    <p className="pch10__isi">
                        {t.notFilled(new Intl.ListFormat(localeOf(lang), { type: "conjunction" }).format(kosong))}{" "}
                        <button type="button" className="linkbtn" onClick={() => go("atur")}>
                            {t.fill}
                        </button>
                    </p>
                )}
            </header>
            {st === "wait" && bisa.full && (
                <div className="gbanner gbanner--warn pch10__kabar">
                    <span>{t.setupBanner}</span>
                    <button type="button" className="btn btn--small" onClick={() => setSetup(true)}>
                        {t.setupContinue}
                    </button>
                </div>
            )}
            {st === "on" ? <Gauges lang={lang} data={data} /> : <OfflineCard lang={lang} data={data} />}
            <Tabs
                label={t.tabsLabel}
                panels
                value={tab}
                onChange={(k) => go(k as TabServer)}
                tabs={[
                    { id: "ring", label: t.tabs.ring },
                    {
                        id: "siap",
                        label: t.tabs.siap,
                        dot: siap
                            ? {
                                  tone: siap.lulus ? "ok" : "warn",
                                  label: siap.lulus ? t.tabReady : t.tabFix(siap.gagal),
                              }
                            : undefined,
                    },
                    { id: "pemb", label: t.tabs.pemb, n: perlu || undefined, tone: "warn" },
                    { id: "atur", label: t.tabs.atur },
                    {
                        id: "kon",
                        label: t.tabs.kon,
                        dot: kd?.aktif ? { tone: "warn", label: t.tabOpen } : undefined,
                    },
                ]}
            />
            {panel("ring", tab === "ring" && <Overview {...p} />)}
            {panel("siap", tab === "siap" && <Ready {...p} dari={dari} onUpdates={() => go("pemb")} />)}
            {panel("pemb", tab === "pemb" && <Updates {...p} onSetup={() => setSetup(true)} />)}
            {panel("atur", tab === "atur" && <Settings {...p} onDeleted={onBack} />)}
            {panel(
                "kon",
                konsolBuka && !kd && konsol.errors > 0 ? (
                    <StateView
                        kind="error"
                        title={t.loadFailKon}
                        body={t.loadFailBody}
                        action={
                            <button type="button" className="btn" onClick={konsol.refresh}>
                                {t.retry}
                            </button>
                        }
                    />
                ) : (
                    konsolBuka && (
                        <KonsolPc
                            lang={lang}
                            serverId={id}
                            serverNama={s.nama}
                            data={kd}
                            dibaca={dibaca}
                            refresh={konsol.refresh}
                            badges={bisa.badges}
                            admin={bisa.admin}
                            onOverview={() => go("ring")}
                        />
                    )
                ),
            )}
            {setup && (
                <Enroll
                    lang={lang}
                    server={{ id: s.id, kode: s.kode, nama: s.nama }}
                    onClose={() => {
                        setSetup(false);
                        poll.refresh();
                    }}
                />
            )}
        </>
    );
}
