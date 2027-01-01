/**
 * The PC right now: six figures from the newest heartbeat and its `kondisi` block. Processor, memory, temperature, storage
 * and network open their own chart (range, the limit, lowest, highest, average, the latest readings, a CSV); the clock is a
 * plain figure, its distance from the site's.
 */
import { useEffect, useState, type ReactNode } from "react";
import { ChartLineIcon } from "@phosphor-icons/react";
import Dialog from "../v2/Dialog";
import StateView from "../v2/StateView";
import Nil from "../ui/Nil";
import { getJson, localeOf, titikDua } from "../../lib/app";
import { useSegar } from "../../lib/siaran";
import { unduhCsv } from "../../lib/csv";
import { durasiLabel } from "../../lib/labels";
import type { Lang } from "../../lib/kelas";
import { bacaKondisi, jamServer } from "../../lib/server-shared";
import ZoomChart, { useZoom } from "./ZoomChart";
import { angka, laju, WARN_CPU, WARN_TEMP, type Denyut, type Detail, type Riwayat } from "./data";
import { S } from "./strings";

type Metrik = "cpu" | "memori" | "suhu" | "disk" | "jaringan";

const META: Record<Metrik, { unit: string; lo: number; hi: number; batas?: number; c: string }> = {
    cpu: { unit: "%", lo: 0, hi: 100, batas: WARN_CPU, c: "var(--accent)" },
    memori: { unit: "%", lo: 0, hi: 100, c: "var(--accent)" },
    suhu: { unit: "°C", lo: 30, hi: 90, batas: WARN_TEMP, c: "var(--warn)" },
    disk: { unit: "%", lo: 0, hi: 100, batas: 90, c: "var(--accent)" },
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
    onClose,
}: {
    lang: Lang;
    id: number;
    m: Metrik;
    label: string;
    nama: string;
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
                                judul: `${t.panel(label, String(k.lo), `${atas} ${k.unit}`)}${k.batas !== undefined ? ` · ${t.dLimit(`${k.batas} ${k.unit}`)}` : ""}`,
                                lo: k.lo,
                                hi: atas,
                                c: k.c,
                                unit: k.unit,
                                batas: k.batas,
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
    const batas = (v: number | null | undefined, b: number, unit: string) =>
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
            sub: batas(hb?.cpu, WARN_CPU, "%"),
            warn: (hb?.cpu ?? 0) >= WARN_CPU,
        },
        { m: "memori", v: persen(hb?.memori), sub: k?.memori ? t.ofGb(k.memori[1]) : "" },
        {
            m: "suhu",
            v: persen(hb?.suhu, "°C"),
            sub: batas(hb?.suhu, WARN_TEMP, "°C"),
            warn: (hb?.suhu ?? 0) >= WARN_TEMP,
        },
        {
            m: "disk",
            v: persen(hb?.disk),
            sub: k?.disk ? t.ofGb(k.disk[1]) : "",
            warn: (hb?.disk ?? 0) >= 90,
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
                    onClose={() => setOpen(null)}
                />
            )}
        </>
    );
}
