/**
 * The PC right now: six figures from the newest heartbeat and its `kondisi` block. Processor, memory, temperature, storage
 * and network open their own chart (range, the limit, lowest, highest, average, the latest readings, a CSV); the clock is a
 * plain figure, its distance from the site's.
 */
import { useEffect, useState, type ReactNode } from "react";
import { ChartLineIcon } from "@phosphor-icons/react";
import Dialog from "../ui/Dialog";
import StateView from "../ui/StateView";
import Nil from "../ui/Nil";
import { getJson, localeOf, titikDua } from "../../lib/app";
import { useSegar } from "../../lib/live/broadcast";
import { unduhCsv } from "../../lib/csv";
import { durasiLabel } from "../../lib/labels";
import type { Lang } from "../../lib/language";
import { bacaKondisi, jamServer, type BatasPc } from "../../lib/pc/server-facts";
import ZoomChart, { useZoom } from "./ZoomChart";
import { angka, laju, type Denyut, type Detail, type Riwayat } from "./data";
import { S } from "./strings";

type Metrik = "cpu" | "memori" | "suhu" | "disk" | "jaringan";

const META: Record<Metrik, { unit: string; lo: number; hi: number; c: string }> = {
    cpu: { unit: "%", lo: 0, hi: 100, c: "var(--accent)" },
    memori: { unit: "%", lo: 0, hi: 100, c: "var(--accent)" },
    suhu: { unit: "°C", lo: 30, hi: 90, c: "var(--warn)" },
    disk: { unit: "%", lo: 0, hi: 100, c: "var(--accent)" },
    // The top follows the busiest reading (see `atas` below).
    jaringan: { unit: "KB/s", lo: 0, hi: 64, c: "var(--accent)" },
};

/** One heartbeat's value; the network rate is stored in bytes per second. */
function nilai(d: Denyut, m: Metrik): number | null {
    if (m !== "jaringan") return d[m] ?? null;
    return d.jaringan == null ? null : d.jaringan / 1024;
}

export function Rentang({ lang, value, onChange }: { lang: Lang; value: string; onChange: (r: string) => void }) {
    const t = S[lang];
    return (
        <div className="seg" role="group" aria-label={t.range}>
            {["1h", "24h", "7d"].map((r) => (
                <button key={r} type="button" aria-pressed={value === r} onClick={() => onChange(r)}>
                    {t.ranges[r]}
                </button>
            ))}
        </div>
    );
}

function DataDialog({
    lang,
    id,
    m,
    label,
    nama,
    batas,
    onClose,
}: {
    lang: Lang;
    id: number;
    m: Metrik;
    label: string;
    nama: string;
    batas: BatasPc;
    onClose: () => void;
}) {
    const t = S[lang];
    const [rentang, setRentang] = useState("24h");
    const [h, setH] = useState<Riwayat | null>(null);
    const [galat, setGalat] = useState(false);
    const segar = useSegar(["server"]);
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
    const k = META[m];
    const limit = m in batas ? batas[m as keyof BatasPc] : undefined;
    const seri = (h?.seri ?? []).map((d) => ({
        t: new Date(d.pada).getTime(),
        v: { [m]: nilai(d, m) },
    }));
    const zoom = useZoom(seri.length);
    const vals = seri.map((s) => s.v[m]).filter((v): v is number => v !== null);
    const atas = m === "jaringan" ? Math.max(k.hi, Math.ceil((Math.max(0, ...vals) * 1.2) / 16) * 16) : k.hi;
    const f = (v: number | null | undefined): ReactNode =>
        v == null ? (
            <Nil lang={lang} />
        ) : (
            `${angka(v, lang, m === "suhu" || (m === "jaringan" && v < 10) ? 1 : 0)} ${k.unit}`
        );
    const stats: [string, ReactNode][] = [
        [t.dNow, f(vals.at(-1))],
        [t.dLow, f(vals.length ? Math.min(...vals) : null)],
        [t.dHigh, f(vals.length ? Math.max(...vals) : null)],
        [t.dAvg, f(vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null)],
    ];
    const fmt = (ms: number) =>
        titikDua(
            new Date(ms).toLocaleString(localeOf(lang), {
                timeZone: "Asia/Jakarta",
                weekday: "long",
                hour: "2-digit",
                minute: "2-digit",
            }),
        );

    return (
        <Dialog
            open
            onClose={onClose}
            title={label}
            sub={nama}
            size="sheet"
            lang={lang}
            actions={
                <button
                    type="button"
                    className="btn"
                    disabled={!seri.length}
                    onClick={() => {
                        unduhCsv(
                            `${m}-${nama}-${rentang}.csv`,
                            [t.dWhen, `${label} ${k.unit}`],
                            seri.map((s) => [new Date(s.t).toISOString(), s.v[m] ?? ""]),
                        );
                        window.Toast?.show(t.csvSaved, "ok");
                    }}
                >
                    {t.csv}
                </button>
            }
        >
            <div className="acts">
                <Rentang lang={lang} value={rentang} onChange={setRentang} />
            </div>
            {h === null ? (
                <StateView kind={galat ? "error" : "loading"} title={galat ? t.fail : t.histLoad} />
            ) : (
                <>
                    <dl className="figs figs10s">
                        {stats.map(([l, v]) => (
                            <div key={l}>
                                <dt>{l}</dt>
                                <dd>{v}</dd>
                            </div>
                        ))}
                    </dl>
                    <ZoomChart
                        seri={seri}
                        panels={[
                            {
                                k: m,
                                label,
                                judul: `${t.panel(label, String(k.lo), `${atas} ${k.unit}`)}${limit !== undefined ? ` · ${t.dLimit(`${limit} ${k.unit}`)}` : ""}`,
                                lo: k.lo,
                                hi: atas,
                                c: k.c,
                                unit: k.unit,
                                batas: limit,
                            },
                        ]}
                        zoom={zoom}
                        lang={lang}
                        harian={rentang === "7d"}
                        label={label}
                        empty={t.chartEmpty}
                    />
                    {seri.length > 0 && (
                        <>
                            <p className="small">{zoom.zoomed ? t.zoomed : t.zoomHint}</p>
                            <h3 className="h3">{t.dReadings}</h3>
                            <table className="tab10">
                                <thead>
                                    <tr>
                                        <th>{t.dWhen}</th>
                                        <th>{t.dValue}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {seri
                                        .slice(-6)
                                        .reverse()
                                        .map((s) => (
                                            <tr key={s.t}>
                                                <td>{fmt(s.t)}</td>
                                                <td>{f(s.v[m])}</td>
                                            </tr>
                                        ))}
                                </tbody>
                            </table>
                        </>
                    )}
                </>
            )}
        </Dialog>
    );
}

/** "40 ms", "2,1 s", "3 menit": how far the PC's clock is from the site's. */
export function selisih(ms: number, lang: Lang): string {
    const a = Math.abs(ms);
    if (a < 1000) return `${Math.round(a)} ms`;
    if (a < 120_000) return `${(a / 1000).toLocaleString(localeOf(lang), { maximumFractionDigits: 1 })} s`;
    return durasiLabel(Math.round(a / 60_000), lang);
}

export default function Gauges({ lang, data }: { lang: Lang; data: Detail }) {
    const t = S[lang];
    const [open, setOpen] = useState<Metrik | null>(null);
    const hb = data.denyutTerakhir;
    const k = bacaKondisi(data.server.kondisi);
    const persen = (v: number | null | undefined, unit = "%") => (v == null ? null : `${Math.round(v)} ${unit}`);
    const { batas } = data;
    const sub = (v: number | null | undefined, b: number, unit: string) =>
        v == null ? "" : v >= b ? t.overLimit(`${b} ${unit}`) : t.limitOf(`${b} ${unit}`);
    const net = k?.jaringan;
    const label: Record<Metrik, string> = {
        cpu: t.cpu,
        memori: t.mem,
        suhu: t.temp,
        disk: t.disk,
        jaringan: t.net,
    };
    const angkaPc: { m: Metrik; v: string | null; sub: string; warn?: boolean }[] = [
        {
            m: "cpu",
            v: persen(hb?.cpu),
            sub: sub(hb?.cpu, batas.cpu, "%"),
            warn: (hb?.cpu ?? 0) >= batas.cpu,
        },
        { m: "memori", v: persen(hb?.memori), sub: k?.memori ? t.ofGb(k.memori[1]) : "" },
        {
            m: "suhu",
            v: persen(hb?.suhu, "°C"),
            sub: sub(hb?.suhu, batas.suhu, "°C"),
            warn: (hb?.suhu ?? 0) >= batas.suhu,
        },
        {
            m: "disk",
            v: persen(hb?.disk),
            sub: k?.disk ? t.ofGb(k.disk[1]) : "",
            warn: (hb?.disk ?? 0) >= batas.disk,
        },
        {
            m: "jaringan",
            v: net ? laju(net.masuk + net.keluar, lang) : null,
            sub: net?.antarmuka ?? "",
        },
    ];
    // The site's own measure first: chrony serving its own clock reads 0 ms while it drifts.
    const jam = jamServer(k);
    const longgar = jam.ms === null && hb?.jamSelaras === false;

    return (
        <>
            <ul className="ukur10">
                {angkaPc.map((c) => (
                    <li key={c.m} data-warn={c.warn || undefined}>
                        <button type="button" aria-haspopup="dialog" onClick={() => setOpen(c.m)}>
                            <span className="small">{label[c.m]}</span>
                            <b>{c.v ?? <Nil lang={lang} />}</b>
                            <span className="small">{c.sub}</span>
                            <ChartLineIcon aria-hidden="true" />
                        </button>
                    </li>
                ))}
                <li data-warn={jam.meleset || longgar || undefined}>
                    <span className="small">{t.clock}</span>
                    <b>{jam.ms !== null ? selisih(jam.ms, lang) : hb?.jamSelaras ? "< 1 s" : <Nil lang={lang} />}</b>
                    <span className="small">{longgar ? t.clockLoose : t.clockSub}</span>
                </li>
            </ul>
            {open && (
                <DataDialog
                    lang={lang}
                    id={data.server.id}
                    m={open}
                    label={label[open]}
                    nama={data.server.nama}
                    batas={batas}
                    onClose={() => setOpen(null)}
                />
            )}
        </>
    );
}
