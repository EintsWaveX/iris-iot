/** Ringkasan: the processor and temperature chart, the services with the quick actions, and what happened on the PC and was asked of it in one list. */
import { useEffect, useState } from "react";
import {
    ArrowClockwiseIcon,
    ClockIcon,
    MagnifyingGlassMinusIcon,
    MagnifyingGlassPlusIcon,
    PlugsIcon,
    WaveformIcon,
} from "@phosphor-icons/react";
import Badge from "../ui/Badge";
import Confirm from "../ui/Confirm";
import StateView from "../ui/StateView";
import Lalu from "../ui/Lalu";
import { getJson, jamMenit, tanggalPanjang } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { bacaKondisi, jamServer, LAYANAN_URUT, type BatasPc } from "../../lib/pc/server-facts";
import { useSegar } from "../../lib/live/broadcast";
import type { Perintah } from "../console/types";
import {
    isOnline,
    kejadianDari,
    kirim,
    sedangBerjalan,
    terakhirDari,
    useDenyutLangsung,
    waktuPendek,
    type Bisa,
    type Detail,
    type Riwayat,
} from "./data";
import { Rentang, selisih } from "./Gauges";
import { CommandsDialog, HistoryDialog, OutputDialog, TombolPerintah } from "./LogDialogs";
import { labelPerintah, StatusBadge } from "./LogDialogs";
import { HotspotSwitch, ServiceList } from "./ops";
import { S } from "./strings";
import ZoomChart, { useZoom } from "./ZoomChart";
import { Paged } from "../ui/Pager";

export interface PanelProps {
    lang: Lang;
    id: number;
    data: Detail;
    refresh: () => void;
    bisa: Bisa;
    siapa: (nim: string | null) => string;
}

function ChartCard({ lang, id, batas }: { lang: Lang; id: number; batas: BatasPc }) {
    const t = S[lang];
    const [rentang, setRentang] = useState("24h");
    const [tabel, setTabel] = useState(false);
    const [h, setH] = useState<Riwayat | null>(null);
    const [galat, setGalat] = useState(false);
    const segar = useSegar(["server"]);
    // Each beat joins the chart as it lands: the last hour slides, a longer (sampled down) range just grows.
    useDenyutLangsung(true, (d) => {
        if (d.serverId !== id) return;
        setH((x) => (x ? { ...x, seri: [...x.seri.slice(rentang === "1h" ? 1 : 0), d.denyut].slice(-600) } : x));
    });
    useEffect(() => setH(null), [id, rentang]);
    useEffect(() => {
        let alive = true;
        setGalat(false);
        getJson<{ ok: boolean } & Riwayat>(`/api/server/${id}?aksi=riwayat&rentang=${rentang}`)
            .then((d) => alive && d.ok && setH(d))
            .catch(() => alive && setGalat(true));
        return () => {
            alive = false;
        };
    }, [id, rentang, segar]);
    const seri = (h?.seri ?? []).map((d) => ({
        t: new Date(d.pada).getTime(),
        v: { cpu: d.cpu ?? null, suhu: d.suhu ?? null },
    }));
    const zoom = useZoom(seri.length);
    const n = (v: number | null, unit: string) => (v === null ? "–" : `${Math.round(v)} ${unit}`);

    return (
        <section className="card" aria-labelledby="ch-h">
            <div className="card__head">
                <h2 id="ch-h">{t.chart}</h2>
                <div className="acts">
                    <Rentang lang={lang} value={rentang} onChange={setRentang} />
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-label={t.zoomIn}
                        title={t.zoomIn}
                        onClick={() => zoom.zoom(0.6)}
                    >
                        <MagnifyingGlassPlusIcon aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-label={t.zoomOut}
                        title={t.zoomOut}
                        disabled={!zoom.zoomed}
                        onClick={() => zoom.zoom(1.6)}
                    >
                        <MagnifyingGlassMinusIcon aria-hidden="true" />
                    </button>
                </div>
            </div>
            {h === null ? (
                <StateView kind={galat ? "error" : "loading"} title={galat ? t.fail : t.histLoad} />
            ) : (
                <>
                    <ZoomChart
                        seri={seri}
                        panels={[
                            {
                                k: "cpu",
                                label: t.cpu,
                                judul: t.panel(t.cpu, "0", "100 %"),
                                lo: 0,
                                hi: 100,
                                c: "var(--accent)",
                                unit: "%",
                                batas: batas.cpu,
                            },
                            {
                                k: "suhu",
                                label: t.temp,
                                judul: t.panel(t.temp, "30", "90 °C"),
                                lo: 30,
                                hi: 90,
                                c: "var(--warn)",
                                unit: "°C",
                                batas: batas.suhu,
                            },
                        ]}
                        zoom={zoom}
                        lang={lang}
                        harian={rentang === "7d"}
                        label={t.chart}
                        empty={t.chartEmpty}
                    />
                    <div className="ch10__foot">
                        <button
                            type="button"
                            className="btn btn--small"
                            aria-expanded={tabel}
                            onClick={() => setTabel(!tabel)}
                        >
                            {tabel ? t.hideTable : t.showTable}
                        </button>
                        {zoom.zoomed ? (
                            <button type="button" className="btn btn--small btn--ghost" onClick={zoom.reset}>
                                {t.zoomReset}
                            </button>
                        ) : (
                            <span className="small">{t.zoomHint}</span>
                        )}
                    </div>
                    {tabel && (
                        <table className="tab10">
                            <thead>
                                <tr>
                                    <th>{t.dWhen}</th>
                                    <th>{t.cpu}</th>
                                    <th>{t.temp}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {seri
                                    .slice(-12)
                                    .reverse()
                                    .map((s) => (
                                        <tr key={s.t}>
                                            <td>{waktuPendek(new Date(s.t).toISOString(), lang)}</td>
                                            <td>{n(s.v.cpu, "%")}</td>
                                            <td>{n(s.v.suhu, "°C")}</td>
                                        </tr>
                                    ))}
                            </tbody>
                        </table>
                    )}
                </>
            )}
        </section>
    );
}

function ServicesCard({ lang, id, data, refresh, bisa }: PanelProps) {
    const t = S[lang];
    const [ask, setAsk] = useState(false);
    const [diag, setDiag] = useState(false);
    const netLast = terakhirDari(data, "diag.jaringan");
    const netRun = sedangBerjalan(data, "diag.jaringan");
    const jamRun = sedangBerjalan(data, "jam.selaraskan");
    const jam = jamServer(bacaKondisi(data.server.kondisi));
    const cekJaringan = () => void kirim(id, "diag.jaringan", {}, lang, false).then(refresh);

    return (
        <section className="card desktop:row-span-2" aria-labelledby="sv-h">
            <h2 id="sv-h" className="m-0 font-display font-bold text-[1.25rem]">
                {t.services}
            </h2>
            <ServiceList
                lang={lang}
                data={data}
                refresh={refresh}
                diam={!isOnline(data.denyutTerakhir, data.batasLuringDetik)}
            />
            <div className="quick10">
                <h3 className="h3">{t.quick}</h3>
                {jam.meleset && <p className="note note--warn">{t.clockApart(selisih(jam.ms ?? 0, lang))}</p>}
                <button
                    type="button"
                    className="btn"
                    disabled={jamRun}
                    aria-busy={jamRun || undefined}
                    onClick={() => void kirim(id, "jam.selaraskan", {}, lang, t.syncSent).then(refresh)}
                >
                    <ClockIcon aria-hidden="true" />
                    {t.sync}
                </button>
                {bisa.server && bisa.full && (
                    <button
                        type="button"
                        className="btn"
                        onClick={() => {
                            setDiag(true);
                            if (!netLast && !netRun) cekJaringan();
                        }}
                    >
                        <WaveformIcon aria-hidden="true" />
                        {t.netDiag}
                    </button>
                )}
                {bisa.server && (
                    <button type="button" className="btn" onClick={() => setAsk(true)}>
                        <ArrowClockwiseIcon aria-hidden="true" />
                        {t.restartAll}
                    </button>
                )}
                <HotspotSwitch lang={lang} data={data} refresh={refresh} />
                {!bisa.server && <p className="small">{t.needServer}</p>}
            </div>
            {ask && (
                <Confirm
                    title={t.restartAllAsk}
                    body={t.restartAllBody}
                    no={t.cancel}
                    yes={t.restart}
                    lang={lang}
                    onNo={() => setAsk(false)}
                    onYes={async () => {
                        setAsk(false);
                        let ok = true;
                        for (const layanan of LAYANAN_URUT)
                            ok = (await kirim(id, "layanan.mulai_ulang", { layanan }, lang, false)) && ok;
                        if (ok) window.Toast?.show(t.restartAllSent, "ok");
                        refresh();
                    }}
                />
            )}
            {diag && (
                <OutputDialog
                    lang={lang}
                    title={t.netDiag}
                    desc={data.server.nama}
                    hasil={netLast}
                    jalan={netRun}
                    run={cekJaringan}
                    file={`jaringan-${data.server.nama}.txt`}
                    onClose={() => setDiag(false)}
                />
            )}
        </section>
    );
}

type Baris = { pada: string } & ({ k: "ev"; teks: string } | { k: "cmd"; p: Perintah });

/** The PC's events and the site's commands in one list, newest first; both full lists one press away. */
function ActivityCard({ lang, id, data, refresh, bisa, siapa }: PanelProps) {
    const t = S[lang];
    const [h, setH] = useState<Riwayat | null>(null);
    const [galat, setGalat] = useState(false);
    const [f, setF] = useState<"all" | "cmd" | "ev">("all");
    const [buka, setBuka] = useState<"hist" | "cmd" | null>(null);
    const segar = useSegar(["server"]);
    useEffect(() => {
        let alive = true;
        getJson<{ ok: boolean } & Riwayat>(`/api/server/${id}?aksi=riwayat&rentang=7d`)
            .then((d) => alive && (d.ok ? setH(d) : setGalat(true)))
            .catch(() => alive && setGalat(true));
        return () => {
            alive = false;
        };
    }, [id, data.server.riwayatSejak, segar]);

    const semua: Baris[] = [
        ...kejadianDari(h, lang).map((e) => ({ k: "ev" as const, pada: e.pada, teks: e.teks })),
        ...data.perintah.map((p) => ({ k: "cmd" as const, pada: p.selesaiPada ?? p.dimintaPada, p })),
    ].sort((a, b) => Date.parse(b.pada) - Date.parse(a.pada));
    const rows = semua.filter((r) => f === "all" || r.k === f);

    return (
        <section className="card ring10__hist" aria-labelledby="hi-h">
            <div className="card__head">
                <h2 id="hi-h">{t.history}</h2>
                <div className="seg" role="group" aria-label={t.history}>
                    {(
                        [
                            ["all", t.fAll],
                            ["cmd", t.fCmd],
                            ["ev", t.fEv],
                        ] as const
                    ).map(([v, l]) => (
                        <button key={v} type="button" aria-pressed={f === v} onClick={() => setF(v)}>
                            {l}
                        </button>
                    ))}
                </div>
            </div>
            {rows.length === 0 ? (
                <p className="note" role="status">
                    {f === "cmd"
                        ? t.noCommands
                        : !h
                          ? galat
                              ? t.fail
                              : t.histLoad
                          : f === "ev"
                            ? t.noHistory
                            : t.actEmpty}
                </p>
            ) : (
                <Paged items={rows} id="server-kejadian" reset={[f]} size={5} lang={lang}>
                    {(hal) => (
                        <ol className="ev10">
                            {hal.map((r, i) => (
                                <li key={r.k === "cmd" ? `c${r.p.id}` : `e${i}`}>
                                    <span className="small">{waktuPendek(r.pada, lang)}</span>
                                    {r.k === "cmd" ? (
                                        <>
                                            <span>
                                                <b>{labelPerintah(t, r.p)}</b>
                                                {r.p.dimintaOleh && (
                                                    <span className="small">{siapa(r.p.dimintaOleh)}</span>
                                                )}
                                            </span>
                                            <StatusBadge t={t} p={r.p} />
                                            <TombolPerintah t={t} p={r.p} bisa={bisa} refresh={refresh} />
                                        </>
                                    ) : (
                                        <>
                                            <span>{r.teks}</span>
                                            <Badge tone="muted">{t.evTag}</Badge>
                                        </>
                                    )}
                                </li>
                            ))}
                        </ol>
                    )}
                </Paged>
            )}
            <div className="acts">
                <button type="button" className="btn btn--small" onClick={() => setBuka("hist")}>
                    {t.fullHistory}
                </button>
                <button type="button" className="btn btn--small" onClick={() => setBuka("cmd")}>
                    {t.allCommands}
                </button>
            </div>
            {buka === "hist" && (
                <HistoryDialog
                    lang={lang}
                    serverId={id}
                    nama={data.server.nama}
                    bisaHapus={bisa.full}
                    onClose={() => setBuka(null)}
                    refresh={() => {
                        refresh();
                        setH((x) => (x ? { ...x, reboot: [], gap: [], timelineLayanan: [] } : x));
                    }}
                />
            )}
            {buka === "cmd" && (
                <CommandsDialog
                    lang={lang}
                    serverId={id}
                    nama={data.server.nama}
                    awal={data.perintah}
                    bisa={bisa}
                    siapa={siapa}
                    onClose={() => setBuka(null)}
                    refresh={refresh}
                />
            )}
        </section>
    );
}

/** A silent PC: when it was last heard, the last figures it sent and what to check, in place of empty figures and an empty chart. */
export function OfflineCard({ lang, data }: { lang: Lang; data: Detail }) {
    const t = S[lang];
    const hb = data.denyutTerakhir;
    const akhir = (
        [
            [t.cpu, hb?.cpu, "%"],
            [t.mem, hb?.memori, "%"],
            [t.temp, hb?.suhu, "°C"],
            [t.disk, hb?.disk, "%"],
        ] as const
    ).filter(([, v]) => v != null);
    return (
        <section className="card off10" aria-labelledby="of-h">
            <PlugsIcon aria-hidden="true" />
            <div>
                <h2 id="of-h">{t.offTitle}</h2>
                <p>
                    {hb ? (
                        <Lalu
                            iso={hb.pada}
                            lang={lang}
                            fmt={(s) => t.offSince(`${tanggalPanjang(hb.pada, lang)} ${jamMenit(hb.pada, lang)}`, s)}
                        />
                    ) : (
                        t.offNever
                    )}
                </p>
                <h3 className="h3">{t.offChecks}</h3>
                <ol>
                    {t.offSteps.map((x) => (
                        <li key={x}>{x}</li>
                    ))}
                </ol>
            </div>
            {akhir.length > 0 && (
                <div>
                    <h3 className="h3">{t.offLast}</h3>
                    <dl className="figs figs10s">
                        {akhir.map(([l, v, u]) => (
                            <div key={l}>
                                <dt>{l}</dt>
                                <dd>
                                    {Math.round(v!)} {u}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </div>
            )}
        </section>
    );
}

export default function Overview(p: PanelProps) {
    const online = isOnline(p.data.denyutTerakhir, p.data.batasLuringDetik);
    return (
        <div className="ring10">
            {online && <ChartCard lang={p.lang} id={p.id} batas={p.data.batas} />}
            {p.data.denyutTerakhir && <ServicesCard {...p} />}
            <ActivityCard {...p} />
        </div>
    );
}
