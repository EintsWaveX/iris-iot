/**
 * The written report's blocks: text blocks edit in place; data blocks show the snapshot taken when they were inserted
 * (lib/laporan.ts), so a report reads the same later.
 */
import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type TextareaHTMLAttributes } from "react";
import { ArrowsLeftRightIcon, FileTextIcon, PlusIcon, WarningIcon } from "@phosphor-icons/react";
import { localeOf, tanggalPanjang, titikDua } from "../../lib/app";
import { rupiah } from "../../lib/bayar";
import { hariLabel, kelasLabel, kelompokLabel, modulLabel, slotLabel } from "../../lib/labels";
import type { Blok } from "../../lib/laporan";
import type { Kelas } from "../../lib/kelas";
import { NILAI_KOMPONEN, type NilaiKomponen } from "../../lib/nilai-komponen";
import Badge from "../ui/Badge";
import { jamSlot, jamWib, tanggalWib } from "./data";
import { DS } from "./dokumen/strings";
import { Kode, type Ctx } from "./home/umum";

/* ------------------------------------------------------- snapshot shapes */

export interface VSesi {
    id: number;
    tanggal: string;
    slot: number | null;
    mulai: string;
    modul: number;
    kelas: Kelas;
    status: string;
    asisten: string[];
    hadir: [number, number];
    dinilai: [number, number];
}
/** Group numbers in a snapshot are the ones people saw (from 1), so they are drawn with offset 0. */
export interface VKelompok {
    sesi: string;
    nomor: number;
    nama: string | null;
    pemegang: string | null;
    anggota: string[];
    blank: [number, number];
}
export interface VPraktikan {
    sesi: string;
    nama: string;
    nim: string;
    nomor: number;
    skor: Partial<Record<NilaiKomponen, number>>;
}
export interface VNilai {
    sesi: string;
    nomor: number;
    baris: { nama: string; nim: string; skor: Partial<Record<NilaiKomponen, number>> }[];
    pada: string;
}
export interface VChart {
    server: string;
    ukuran: "cpu" | "suhu" | "mem";
    rentang: string;
    pts: [number, number][];
    pada: string;
}
export interface VKejadian {
    sesi: string;
    jam: string;
    tag: string;
    teks: string;
}
export interface VFoto {
    url: string;
    nama: string;
    tipe: string;
    ukuran: number;
    cap?: string;
}
export interface VSerial {
    sesi: string;
    nomor: number;
    baris: {
        seq: number;
        tx: string | null;
        rx: string | null;
        delayMs: number | null;
        pada: string;
    }[];
}
export interface VSlot {
    hari: number;
    slot: number;
    kelas: Kelas;
    dari: string;
    ke: string;
}
export interface VBayar {
    jenis: "unit" | "kotor" | "balik";
    teks: string;
    jumlah: number;
    lunas: boolean;
}

/** A text area as tall as its text (measured where `field-sizing` isn't supported). */
function Teks(p: TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string }) {
    const ref = useRef<HTMLTextAreaElement>(null);
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el || CSS.supports?.("field-sizing", "content")) return;
        el.style.height = "auto";
        el.style.height = `${el.scrollHeight}px`;
    }, [p.value]);
    return <textarea ref={ref} rows={1} {...p} />;
}

type Tugas = [boolean, string][];

/** Tasks with a tick: Enter adds one under it, Backspace takes an empty one away. */
function Periksa({ v, upd, c }: { v: Tugas; upd(v: Tugas): void; c: Ctx }) {
    const wrap = useRef<HTMLDivElement>(null);
    const fokus = (i: number) =>
        requestAnimationFrame(() => wrap.current?.querySelectorAll<HTMLInputElement>("input:not([type])")[i]?.focus());
    const tambah = (i: number) => {
        upd(v.toSpliced(i, 0, [false, ""]));
        fokus(i);
    };
    const onKey = (e: KeyboardEvent, i: number) => {
        if (e.key === "Enter") {
            e.preventDefault();
            tambah(i + 1);
        } else if (e.key === "Backspace" && !v[i]![1] && v.length > 1) {
            e.preventDefault();
            upd(v.toSpliced(i, 1));
            fokus(Math.max(0, i - 1));
        }
    };
    return (
        <div ref={wrap} className="blk11__cs">
            {v.map(([on, teks], i) => (
                <div key={i} className="blk11__c">
                    <input
                        type="checkbox"
                        className="chk11"
                        checked={on}
                        aria-label={teks || c.t.checkPh}
                        onChange={() => upd(v.with(i, [!on, teks]))}
                    />
                    <input
                        value={teks}
                        placeholder={c.t.checkPh}
                        aria-label={c.t.checkPh}
                        onChange={(e) => upd(v.with(i, [on, e.target.value]))}
                        onKeyDown={(e) => onKey(e, i)}
                    />
                </div>
            ))}
            <button type="button" className="btn btn--small" onClick={() => tambah(v.length)}>
                <PlusIcon aria-hidden="true" />
                {c.t.addCheck}
            </button>
        </div>
    );
}

/** A data block's box: what it is, its figures, and when it was taken. */
function Data({
    judul,
    sub,
    pada,
    c,
    children,
}: {
    judul?: ReactNode;
    sub?: ReactNode;
    pada?: string;
    c: Ctx;
    children?: ReactNode;
}) {
    return (
        <div className="blk11__data">
            {judul && <b>{judul}</b>}
            {sub && <span className="small">{sub}</span>}
            {children}
            {pada && (
                <span className="small">
                    {c.t.frozenAt(`${tanggalPanjang(tanggalWib(pada), c.lang)} ${jamWib(pada)}`)}
                </span>
            )}
        </div>
    );
}

function Grafik({ v, c }: { v: VChart; c: Ctx }) {
    const { t, lang } = c;
    const W = 640;
    const H = 180;
    if (v.pts.length < 2) return <p className="small">{t.noChart}</p>;
    const xs = v.pts.map((p) => p[0]);
    const ys = v.pts.map((p) => p[1]);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(0, ...ys);
    const y1 = Math.max(1, ...ys) * 1.1;
    const px = (x: number) => ((x - x0) / Math.max(1, x1 - x0)) * (W - 50) + 44;
    const py = (y: number) => H - 22 - ((y - y0) / (y1 - y0)) * (H - 34);
    const d = v.pts.map((p, i) => `${i ? "L" : "M"}${px(p[0]).toFixed(1)} ${py(p[1]).toFixed(1)}`).join(" ");
    const unit = v.ukuran === "suhu" ? "°C" : "%";
    const jam = (ms: number) =>
        titikDua(
            new Date(ms).toLocaleString(localeOf(lang), {
                hour: "2-digit",
                minute: "2-digit",
                day: "numeric",
                month: "long",
                timeZone: "Asia/Jakarta",
            }),
        );
    return (
        <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`${v.server} · ${t.metric[v.ukuran]}`}
            className="grafik11"
        >
            {[0, 0.5, 1].map((f) => {
                const y = y0 + (y1 - y0) * f;
                return (
                    <g key={f}>
                        <line x1={44} x2={W - 6} y1={py(y)} y2={py(y)} stroke="var(--hairline)" />
                        <text x={40} y={py(y) + 4} textAnchor="end" fontSize="11" fill="var(--text-faint)">
                            {Math.round(y)}
                            {unit}
                        </text>
                    </g>
                );
            })}
            <path d={d} fill="none" stroke="var(--chart-1, var(--accent))" strokeWidth={2} />
            <text x={44} y={H - 4} fontSize="11" fill="var(--text-faint)">
                {jam(x0)}
            </text>
            <text x={W - 6} y={H - 4} fontSize="11" fill="var(--text-faint)" textAnchor="end">
                {jam(x1)}
            </text>
        </svg>
    );
}

type Skor = Partial<Record<NilaiKomponen, number>>;
const skorTeks = (skor: Skor) =>
    NILAI_KOMPONEN.filter((k) => skor[k] != null)
        .map((k) => `${k} ${skor[k]}`)
        .join(" · ");

/** One block. With `upd` it can be edited; without, it is read. */
export function BlokIsi({ b, upd, onSlash, c }: { b: Blok; upd?(v: unknown): void; onSlash?(): void; c: Ctx }) {
    const { t, lang, dir } = c;
    const s = DS[lang];
    const teks = String(b.v ?? "");
    const ketik = (e: { target: { value: string } }) => upd?.(e.target.value);
    switch (b.k) {
        case "p":
            return upd ? (
                <Teks
                    className="blk11__p"
                    value={teks}
                    placeholder={t.pPh}
                    aria-label={t.blk.p[0]}
                    onChange={ketik}
                    onKeyDown={(e) => {
                        if (e.key !== "/" || teks) return;
                        e.preventDefault();
                        onSlash?.();
                    }}
                />
            ) : (
                <p className="blk11__p">{teks}</p>
            );
        case "h":
            return upd ? (
                <input className="blk11__h" value={teks} placeholder={t.hPh} aria-label={t.blk.h[0]} onChange={ketik} />
            ) : (
                <h2 className="blk11__h">{teks}</h2>
            );
        case "list": {
            const v = (b.v as string[] | undefined) ?? [];
            return upd ? (
                <Teks
                    className="blk11__l"
                    value={v.join("\n")}
                    placeholder={t.listPh}
                    aria-label={t.blk.list[0]}
                    onChange={(e) => upd(e.target.value.split("\n"))}
                />
            ) : (
                <ul className="blk11__l">
                    {v.filter(Boolean).map((x, i) => (
                        <li key={i}>{x}</li>
                    ))}
                </ul>
            );
        }
        case "check": {
            const v = (b.v as Tugas | undefined) ?? [[false, ""]];
            return upd ? (
                <Periksa v={v} upd={upd} c={c} />
            ) : (
                <div className="blk11__cs">
                    {v.map(([on, x], i) => (
                        <label key={i} className="blk11__c">
                            <input type="checkbox" className="chk11" checked={on} disabled />
                            <span>{x}</span>
                        </label>
                    ))}
                </div>
            );
        }
        case "callout":
            return (
                <div className="blk11__call">
                    <WarningIcon aria-hidden="true" />
                    {upd ? (
                        <Teks
                            className="blk11__p"
                            value={teks}
                            placeholder={t.calloutPh}
                            aria-label={t.blk.callout[0]}
                            onChange={ketik}
                        />
                    ) : (
                        <p className="blk11__p">{teks}</p>
                    )}
                </div>
            );
        case "div":
            return <hr className="my-3 border-0 border-t border-hairline-strong" />;
        case "sesi": {
            const v = b.v as VSesi;
            return (
                <Data
                    c={c}
                    judul={`${tanggalPanjang(v.tanggal, lang)} · ${modulLabel(v.modul, lang)} · ${v.slot ? `${slotLabel(v.slot)} · ` : ""}${jamSlot(v.slot, v.mulai)}`}
                    sub={`${v.status === "berjalan" ? t.st.jalan : kelasLabel(v.kelas, lang)} · ${v.hadir[0]}/${v.hadir[1]} ${t.stHadir} · ${v.dinilai[0]}/${v.dinilai[1]} ${t.stNilai}`}
                >
                    <span className="chips11">
                        {v.asisten.map((n) => (
                            <Kode key={n} nim={n} c={c} />
                        ))}
                    </span>
                </Data>
            );
        }
        case "kelompok": {
            const v = b.v as VKelompok;
            return (
                <Data c={c} judul={[kelompokLabel(v.nomor, lang, 0), v.nama].filter(Boolean).join(" · ")} sub={v.sesi}>
                    <span>{v.anggota.join(", ")}</span>
                    <span className="small">
                        {v.pemegang ? dir.nama(v.pemegang) : t.noHolder} · {t.progress} {v.blank[0]}/{v.blank[1]}
                    </span>
                </Data>
            );
        }
        case "praktikan": {
            const v = b.v as VPraktikan;
            const nilai = Object.values(v.skor).filter((x) => x != null);
            return (
                <Data c={c} judul={v.nama} sub={`${v.nim} · ${kelompokLabel(v.nomor, lang, 0)} · ${v.sesi}`}>
                    {nilai.length > 0 && (
                        <span className="mono">
                            {skorTeks(v.skor)} · {t.average}{" "}
                            {Math.round(nilai.reduce((a, x) => a + x, 0) / nilai.length)}
                        </span>
                    )}
                </Data>
            );
        }
        case "nilai": {
            const v = b.v as VNilai;
            return (
                <Data c={c} judul={`${t.sTabs.nilai} ${kelompokLabel(v.nomor, lang, 0)}`} sub={v.sesi} pada={v.pada}>
                    <div className="skor11" tabIndex={0} role="group" aria-label={t.blk.nilai[0]}>
                        <table>
                            <thead>
                                <tr>
                                    <th>{t.nama}</th>
                                    {NILAI_KOMPONEN.map((k) => (
                                        <th key={k}>{k}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {v.baris.map((r) => (
                                    <tr key={r.nim}>
                                        <td>{r.nama}</td>
                                        {NILAI_KOMPONEN.map((k) => (
                                            <td key={k}>{r.skor[k] ?? "–"}</td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Data>
            );
        }
        case "chart": {
            const v = b.v as VChart;
            return (
                <Data c={c} judul={`${v.server} · ${t.metric[v.ukuran]} · ${v.rentang}`} pada={v.pada}>
                    <Grafik v={v} c={c} />
                </Data>
            );
        }
        case "kejadian": {
            const v = b.v as VKejadian;
            return (
                <Data c={c} sub={v.sesi}>
                    <span className="blk11__kej">
                        <span className="mono">{v.jam}</span>
                        <Badge tone="muted">{v.tag}</Badge>
                        <span>{v.teks}</span>
                    </span>
                </Data>
            );
        }
        case "foto": {
            const v = b.v as VFoto;
            return (
                <figure className="blk11__foto">
                    {v.tipe.startsWith("image/") ? (
                        <a href={v.url} target="_blank" rel="noreferrer" title={s.bukaFoto}>
                            <img src={v.url} alt={v.cap || v.nama} loading="lazy" />
                        </a>
                    ) : (
                        <a className="blk11__file" href={v.url} target="_blank" rel="noreferrer">
                            <FileTextIcon aria-hidden="true" />
                            <b>{v.nama}</b>
                            <span className="small">
                                {(v.ukuran / 1024 / 1024).toLocaleString(localeOf(lang), {
                                    maximumFractionDigits: 1,
                                })}{" "}
                                MB · {t.openFile}
                            </span>
                        </a>
                    )}
                    {upd ? (
                        <input
                            value={v.cap ?? ""}
                            placeholder={t.captionPh}
                            aria-label={t.caption}
                            onChange={(e) => upd({ ...v, cap: e.target.value })}
                        />
                    ) : (
                        v.cap && <figcaption className="small">{v.cap}</figcaption>
                    )}
                </figure>
            );
        }
        case "serial": {
            const v = b.v as VSerial;
            return (
                <Data c={c} judul={kelompokLabel(v.nomor, lang, 0)} sub={v.sesi}>
                    <pre
                        className="m-0 max-h-64 overflow-auto font-mono text-[0.85rem] whitespace-pre focus-visible:outline-2 focus-visible:outline-focus"
                        tabIndex={0}
                        aria-label={t.blk.serial[0]}
                    >
                        {v.baris
                            .map((r) =>
                                [
                                    `[${jamWib(r.pada, true)}] #${r.seq}`,
                                    r.tx && `TX ${r.tx}`,
                                    r.rx && `RX ${r.rx}`,
                                    r.delayMs != null && `· ${r.delayMs} ms`,
                                ]
                                    .filter(Boolean)
                                    .join(" "),
                            )
                            .join("\n")}
                    </pre>
                </Data>
            );
        }
        case "slot": {
            const v = b.v as VSlot;
            return (
                <Data
                    c={c}
                    judul={`${hariLabel(v.hari, lang)} · ${slotLabel(v.slot)} · ${jamSlot(v.slot)}`}
                    sub={kelasLabel(v.kelas, lang)}
                >
                    <span className="blk11__kej">
                        {dir.nama(v.dari)}
                        <ArrowsLeftRightIcon aria-hidden="true" />
                        <span className="sr">{t.pickSwap}</span>
                        {dir.nama(v.ke)}
                    </span>
                </Data>
            );
        }
        case "bayar": {
            const v = b.v as VBayar;
            return (
                <Data c={c} judul={v.teks}>
                    <span className="blk11__kej">
                        <span className="mono">{rupiah(v.jumlah)}</span>
                        <Badge tone={v.lunas ? "ok" : "warn"}>{v.lunas ? t.stat.selesai : t.seelabsSt.siap}</Badge>
                    </span>
                </Data>
            );
        }
    }
}
