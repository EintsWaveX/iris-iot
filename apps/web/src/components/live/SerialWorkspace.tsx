/** The Serial workspace (docs/design/v2/SERIAL.md): one look for every view of serial lines. The Konsol opens it as a sheet over a group's
 *  mirror, the module's Live step has it in the page. It only shows: ports, the mirror and the telemetry belong to whoever opens it. */
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
    CameraIcon,
    ChartBarIcon,
    CodeIcon,
    DownloadSimpleIcon,
    MagnifyingGlassIcon,
    PauseIcon,
    PlayIcon,
    PlugsIcon,
    WaveformIcon,
    XIcon,
} from "@phosphor-icons/react";
import { localeOf, useDetik } from "../../lib/app";
import { hariWib, selisihJam } from "../../lib/jam";
import type { Lang } from "../../lib/kelas";
import { kelompokLabel } from "../../lib/labels";
import type { LiveRecord } from "../../lib/live-records";
import { tampil } from "../../lib/nomor-tampil";
import { angka, diam, gabung, perMenit, sejak, type Baris, type Kunci } from "../../lib/serial-ws";
import { unduhCsv } from "../../lib/csv";
import Tabs from "../v2/Tabs";
import DataModal, { type DataKind } from "./DataModal";
import type { LogLine } from "./useSerialBoard";
import { WS } from "./wsStrings";
import Switch from "../v2/Switch";

export interface Sumber {
    id: "b0" | "b1" | "pc";
    /** What the line's chip and the source button say: "Publisher". */
    label: string;
    lines: LogLine[];
}

const SATUAN: Partial<Record<Kunci, string>> = {
    suhu: " °C",
    lembap: "%",
    posisi: "%",
    rssi: " dBm",
    snr: " dB",
    jarak: " m",
    rtt: " ms",
    oneway: " ms",
    hilang: "%",
};
const jamKe = (ms: number) => new Date(ms).toISOString().slice(11, 19);
const kunciR = (r: LiveRecord) => `${r.run}:${r.seq}`;

function simpan(nama: string, isi: string, type: string) {
    const url = URL.createObjectURL(new Blob([isi], { type }));
    Object.assign(document.createElement("a"), { href: url, download: nama }).click();
    URL.revokeObjectURL(url);
}

/** Numbers are what people look for in a line, so they stand out; one inside a word or a path is part of a name. */
const nilaiTebal = (teks: string) =>
    teks.split(/((?<![\w/.:])[#-]?\d+(?:\.\d+)?(?![\w/:]))/).map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x));

const Log = memo(function Log({ rows, label }: { rows: Baris[]; label: Record<string, string> }) {
    return rows.map((b) => (
        <li key={b.key} data-src={b.src} data-kind={b.galat ? "err" : undefined}>
            <time>{b.jam}</time>
            <span className={`src src--${b.src}`}>{label[b.src]}</span>
            <span className="msg">{nilaiTebal(b.teks)}</span>
        </li>
    ));
});

export default function SerialWorkspace(p: {
    lang: Lang;
    modul: number;
    /** The stored group number; people read tampil(). */
    nomor: number;
    sumber: Sumber[];
    records: LiveRecord[];
    /** Where the lines come from, in one sentence. */
    note: ReactNode;
    kosong: { judul: string; isi: string; bantuan?: string[] };
    /** The boards' card, above Alur Pesan. */
    papan?: ReactNode;
    onTangkap?: () => void;
    /** Beside Tangkap 5 Data: the saved count, Lapisan. */
    tindakan?: ReactNode;
    /** Example rows (practice only): the pill says this instead of "real data". */
    simulasi?: string;
    /** A sheet has a close button. */
    onTutup?: () => void;
    titleId?: string;
}) {
    const { lang, modul, nomor, sumber } = p;
    const t = WS[lang];
    const [src, setSrc] = useState("all");
    const [cari, setCari] = useState("");
    const [galat, setGalat] = useState(false);
    const [beku, setBeku] = useState<{ sumber: Sumber[]; records: LiveRecord[] } | null>(null);
    const [hapus, setHapus] = useState<{ keys: Set<string>; jam: string } | null>(null);
    const [ikut, setIkut] = useState(true);
    const [bagian, setBagian] = useState("log");
    const [grafik, setGrafik] = useState<DataKind | null>(null);
    const kotak = useRef<HTMLOListElement>(null);

    const now = useDetik() + selisihJam();
    const hari = hariWib(now);

    // ---- What arrived: the newest line, and when. What was there already or was fetched afterwards is as old as its own time says.
    const semua = useMemo(() => gabung(sumber), [sumber]);
    const akhir = semua.at(-1);
    const tanda = sumber.map((s) => s.lines.at(-1)?.id ?? "").join("|");
    const [tiba, setTiba] = useState<number | null>(null);
    const segar = Math.max(0, ...sumber.flatMap((s) => s.lines.map((l) => (l.lama ? 0 : (l.n ?? 0)))));
    const segarDulu = useRef(segar);
    useEffect(() => {
        if (!akhir) return;
        const baru = segar > segarDulu.current ? now : now - sejak(akhir.t, hari);
        segarDulu.current = segar;
        setTiba((t) => Math.max(t ?? 0, baru));
    }, [tanda]);
    const lalu = !akhir ? null : tiba !== null ? Math.max(0, now - tiba) : sejak(akhir.t, hari);
    const sepi = lalu !== null && diam(0, lalu);

    // ---- What is shown
    const isi = beku ?? { sumber, records: p.records };
    const label = useMemo(
        () => Object.fromEntries(sumber.map((s) => [s.id, s.label])),
        [sumber.map((s) => s.label).join("|")],
    );
    const rows = useMemo(() => {
        const papan = isi.sumber.filter((s) => s.id !== "pc");
        // The PC's copy repeats what the boards print, so together they show the boards; the PC keeps its own button.
        const pakai =
            src !== "all"
                ? isi.sumber.filter((s) => s.id === src)
                : papan.some((s) => s.lines.length)
                  ? papan
                  : isi.sumber;
        const q = cari.trim().toLowerCase();
        return gabung(pakai).filter(
            (b) => !hapus?.keys.has(b.key) && (!galat || b.galat) && (!q || b.teks.toLowerCase().includes(q)),
        );
    }, [isi.sumber, src, cari, galat, hapus]);
    const saring = !!cari.trim() || galat;

    useLayoutEffect(() => {
        if (ikut && kotak.current) kotak.current.scrollTop = kotak.current.scrollHeight;
    }, [rows, ikut, bagian, sepi]);

    const nama = `kelompok${tampil(nomor)}`;
    const kosong = !semua.length;
    const [tone, status] = beku
        ? ["paused", t.paused]
        : p.simulasi
          ? ["", p.simulasi]
          : kosong
            ? ["", t.none]
            : sepi
              ? ["warn", t.stale]
              : ["ok", t.ok];
    const fmt = (v: number) => new Intl.NumberFormat(localeOf(lang), { maximumFractionDigits: 1 }).format(v);

    const alur = isi.records.slice(-10).reverse();
    const delay = (r: LiveRecord) => r.oneway ?? r.rtt;
    const puncak = Math.max(1, ...alur.map((r) => delay(r) ?? 0)) * 1.25;

    // ---- Bacaan: five on screen, the newest thirty in the copy and the file
    const kolom = angka(modul, [])
        .map((f) => f.k)
        .filter((k) => k !== "rtt" && k !== "oneway" && k !== "hilang" && k !== "jarak");
    const nilai = (r: LiveRecord, k: Kunci) =>
        (k === "rssi" || k === "snr" ? r[k] : k === "led" ? (r.nilai.led ?? r.nilai.tombol) : r.nilai[k]) ?? null;
    const kepala = [
        "#",
        ...kolom.map((k) => `${t.figs[k]}${SATUAN[k] ? ` (${SATUAN[k].trim()})` : ""}`),
        t.sent,
        t.received,
        "Delay (ms)",
    ];
    const baca = isi.records.slice(-30).reverse();
    const tabel = () => [
        kepala,
        ...baca.map((r) => [
            r.seq,
            ...kolom.map((k) => nilai(r, k) ?? ""),
            r.tx ?? "",
            r.lost ? t.lost : (r.rx ?? ""),
            delay(r) ?? "",
        ]),
    ];
    async function salin() {
        try {
            await navigator.clipboard.writeText(
                tabel()
                    .map((r) => r.join("\t"))
                    .join("\n"),
            );
            window.Toast?.show(t.copied(baca.length), "ok");
        } catch {
            window.Toast?.show(t.copyFail, "danger");
        }
    }

    const off = (k: string) => (bagian === k ? "" : " is-off");
    return (
        <div className="ws">
            <header className="ws__head">
                <div className="ws__id">
                    <h2 id={p.titleId}>
                        <span
                            className="grp"
                            style={{ "--g": `var(--group-${((tampil(nomor) - 1) % 10) + 1})` } as CSSProperties}
                        >
                            <i />
                        </span>
                        {t.title(kelompokLabel(nomor, lang))}
                    </h2>
                    <p className="small">
                        <span className="ws__pill" data-tone={tone}>
                            {status}
                        </span>
                        <span>{p.note}</span>
                    </p>
                </div>
                <span className="acts">
                    {p.tindakan}
                    {p.onTangkap && (
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={!p.records.length}
                            onClick={p.onTangkap}
                        >
                            <CameraIcon aria-hidden="true" />
                            {t.capture}
                        </button>
                    )}
                    {p.onTutup && (
                        <button type="button" className="icon-btn" aria-label={t.close} onClick={p.onTutup}>
                            <XIcon aria-hidden="true" />
                        </button>
                    )}
                </span>
            </header>

            {(!kosong || p.simulasi) && (
                <dl className="figs ws__figs" data-n={angka(modul, []).length + 1}>
                    {angka(modul, isi.records).map(({ k, v }) => {
                        const teks = v === null ? t.noValue : k === "led" ? (v ? t.on : t.off) : fmt(v);
                        const badan = (
                            <>
                                {teks}
                                {v !== null && SATUAN[k] && <small>{SATUAN[k]}</small>}
                            </>
                        );
                        return (
                            <div key={k}>
                                <dt>{t.figs[k]}</dt>
                                <dd className={v === null ? "figs__none" : "mono"}>
                                    {v === null || k === "led" || k === "hilang" ? (
                                        badan
                                    ) : (
                                        <button
                                            type="button"
                                            className="ws__fig"
                                            aria-haspopup="dialog"
                                            aria-label={`${t.figs[k]} ${teks}${SATUAN[k] ?? ""}`}
                                            onClick={() => setGrafik(k)}
                                        >
                                            {badan}
                                            <ChartBarIcon aria-hidden="true" />
                                        </button>
                                    )}
                                </dd>
                            </div>
                        );
                    })}
                    <div>
                        <dt>{t.perMinute}</dt>
                        <dd className="mono">
                            {sepi || kosong
                                ? 0
                                : perMenit(semua, tiba !== null && akhir ? akhir.t + (now - tiba) : hari)}
                        </dd>
                    </div>
                </dl>
            )}

            <div className="ws__tabs">
                <Tabs
                    label={t.parts}
                    value={bagian}
                    onChange={setBagian}
                    tabs={[
                        { id: "log", label: t.serial, icon: <CodeIcon aria-hidden="true" /> },
                        { id: "flow", label: t.flow, icon: <WaveformIcon aria-hidden="true" /> },
                        { id: "read", label: t.read, icon: <ChartBarIcon aria-hidden="true" /> },
                    ]}
                />
            </div>

            <div className="ws__body">
                <section
                    className={`ws__pane desktop:grid-rows-[auto_minmax(0,1fr)_auto] desktop:content-stretch${off("log")}`}
                    aria-label={t.serial}
                >
                    <div className="ws__tools">
                        <div className="seg ws__src" role="group" aria-label={t.sources}>
                            {[{ id: "all", label: t.all }, ...sumber].map((s) => (
                                <button
                                    key={s.id}
                                    type="button"
                                    aria-pressed={src === s.id}
                                    disabled={kosong}
                                    onClick={() => setSrc(s.id)}
                                >
                                    {s.label}
                                </button>
                            ))}
                        </div>
                        <label className="field ws__find">
                            <MagnifyingGlassIcon aria-hidden="true" />
                            <span className="sr">{t.find}</span>
                            <input
                                type="search"
                                placeholder={t.find}
                                value={cari}
                                disabled={kosong}
                                onChange={(e) => setCari(e.target.value)}
                            />
                        </label>
                        <Switch checked={galat} disabled={kosong} onChange={setGalat}>
                            {t.errors}
                        </Switch>
                        <span className="ws__btns">
                            <button
                                type="button"
                                className="btn btn--small"
                                aria-pressed={!!beku}
                                disabled={kosong}
                                onClick={() => setBeku(beku ? null : { sumber, records: p.records })}
                            >
                                {beku ? <PlayIcon aria-hidden="true" /> : <PauseIcon aria-hidden="true" />}
                                {beku ? t.resume : t.pause}
                            </button>
                            <button
                                type="button"
                                className="btn btn--small"
                                disabled={kosong}
                                onClick={() => {
                                    setHapus({
                                        keys: new Set(gabung(isi.sumber).map((b) => b.key)),
                                        jam: jamKe(hari),
                                    });
                                    setIkut(true);
                                }}
                            >
                                {t.clear}
                            </button>
                            <button
                                type="button"
                                className="btn btn--small"
                                disabled={!rows.length}
                                onClick={() =>
                                    simpan(
                                        `${nama}-serial.txt`,
                                        rows.map((b) => `${b.jam} ${label[b.src]} ${b.teks}`).join("\n"),
                                        "text/plain",
                                    )
                                }
                            >
                                <DownloadSimpleIcon aria-hidden="true" />
                                {t.log}
                            </button>
                        </span>
                    </div>
                    <div className="relative min-h-0 rounded-ctl border border-hairline-faint bg-page overflow-hidden max-desktop:h-[56dvh]">
                        {kosong ? (
                            <div className="ws__none">
                                <PlugsIcon aria-hidden="true" />
                                <b>{p.kosong.judul}</b>
                                <p className="small">{p.kosong.isi}</p>
                                {p.kosong.bantuan && (
                                    <ul className="small">
                                        {p.kosong.bantuan.map((x) => (
                                            <li key={x}>{x}</li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        ) : (
                            <ol
                                className="slog"
                                ref={kotak}
                                aria-label={t.serial}
                                tabIndex={0}
                                onScroll={(e) => {
                                    const el = e.currentTarget;
                                    setIkut(el.scrollHeight - el.scrollTop - el.clientHeight < 24);
                                }}
                            >
                                {hapus && !saring && <li className="gap">{t.cleared(hapus.jam)}</li>}
                                <Log rows={rows} label={label} />
                                {saring && !rows.length && <li className="gap">{t.noHit}</li>}
                                {sepi && !beku && !saring && !p.simulasi && akhir && (
                                    <li className="gap">{t.gap(akhir.jam, Math.floor(lalu! / 1000))}</li>
                                )}
                            </ol>
                        )}
                        {!ikut && !kosong && (
                            <button
                                type="button"
                                className="btn btn--small btn--primary ws__follow"
                                onClick={() => setIkut(true)}
                            >
                                {t.follow}
                            </button>
                        )}
                    </div>
                    <p className="small m-0">{t.foot}</p>
                </section>

                <div className="ws__side">
                    {p.papan && <div className={bagian === "log" ? "" : "is-off"}>{p.papan}</div>}
                    <section className={`ws__pane${off("flow")}`} aria-label={t.flow}>
                        <h3 className="ws__h">
                            {t.flow}
                            <span className="small">{t.path[modul]}</span>
                        </h3>
                        {alur.length ? (
                            <ol className="ws__flow">
                                {alur.map((r) => (
                                    <li key={kunciR(r)} data-kind={r.lost ? "err" : undefined}>
                                        <span className="mono">{`#${r.seq}`}</span>
                                        <span className="fbar">
                                            {!r.lost && (
                                                <i
                                                    style={
                                                        {
                                                            "--w": `${((delay(r) ?? 0) / puncak) * 100}%`,
                                                        } as CSSProperties
                                                    }
                                                />
                                            )}
                                        </span>
                                        <b className={r.lost ? undefined : "mono"}>
                                            {r.lost ? t.lost : delay(r) === null ? "…" : `${delay(r)} ms`}
                                        </b>
                                    </li>
                                ))}
                            </ol>
                        ) : (
                            <p className="ws__empty">{t.noFlow}</p>
                        )}
                    </section>
                    <section className={`ws__pane${off("read")}`} aria-label={t.read}>
                        <h3 className="ws__h">
                            {t.read}
                            <span className="small">{t.latest}</span>
                        </h3>
                        {baca.length ? (
                            <>
                                <div className="tscroll">
                                    <table className="ttab">
                                        <thead>
                                            <tr>
                                                {kepala.map((h) => (
                                                    <th key={h}>{h}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {baca.slice(0, 5).map((r) => (
                                                <tr key={kunciR(r)}>
                                                    <td className="mono">{r.seq}</td>
                                                    {kolom.map((k) => (
                                                        <td key={k} className="mono">
                                                            {nilai(r, k) ?? "·"}
                                                        </td>
                                                    ))}
                                                    <td className="mono">{r.tx ?? "·"}</td>
                                                    <td className="mono">{r.lost ? t.lost : (r.rx ?? "·")}</td>
                                                    <td className="mono">{delay(r) ?? "·"}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="acts">
                                    <button type="button" className="btn btn--small" onClick={() => void salin()}>
                                        {t.copy}
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn--small"
                                        onClick={() => unduhCsv(`${nama}-bacaan.csv`, kepala, tabel().slice(1))}
                                    >
                                        <DownloadSimpleIcon aria-hidden="true" />
                                        {t.csv}
                                    </button>
                                </div>
                            </>
                        ) : (
                            <p className="ws__empty">{t.noRead}</p>
                        )}
                    </section>
                </div>
            </div>
            {grafik && (
                <DataModal
                    lang={lang}
                    modul={modul}
                    kind={grafik}
                    records={isi.records}
                    sub={t.chartSub(kelompokLabel(nomor, lang))}
                    open
                    onOpenChange={(o) => !o && setGrafik(null)}
                />
            )}
        </div>
    );
}
