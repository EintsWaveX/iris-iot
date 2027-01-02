/** Laporan, tab Sesi: every session the filters let through, sorted, grouped and with the columns the reader keeps. */
import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { ArrowDownIcon, ArrowsDownUpIcon, ColumnsIcon } from "@phosphor-icons/react";
import { href, tanggalPanjang } from "../../../lib/app";
import type { Kelas } from "../../../lib/language";
import { kelasLabel, modulLabel, slotLabel } from "../../../lib/labels";
import {
    kelompokkan,
    KUNCI_URUT,
    statusLaporan,
    urutkan,
    type KolomUrut,
    type SesiLaporan,
} from "../../../lib/reports/reports";
import Badge from "../../ui/Badge";
import Pager, { usePager } from "../../ui/Pager";
import StateView from "../../ui/StateView";
import { jamSlot } from "../data";
import Menu, { Baris } from "./Menu";
import { fmt1, Kode, type Buat, type Ctx } from "./umum";

const KOLOM = ["tanggal", "modul", "kelas", "asisten", "hadir", "nilai", "lab"] as const;
type Kolom = (typeof KOLOM)[number];
const KOLOM_KEY = "iris-rep-kolom";
/** What the phone keeps, and where in the row's two lines. */
const HP: Partial<Record<Kolom, string>> = { tanggal: "who", hadir: "total", nilai: "status" };

function bacaKolom(): Record<Kolom, boolean> {
    const semua = Object.fromEntries(KOLOM.map((k) => [k, true])) as Record<Kolom, boolean>;
    try {
        const raw = JSON.parse(localStorage.getItem(KOLOM_KEY) ?? "{}") as Partial<Record<Kolom, boolean>>;
        for (const k of KOLOM) if (k !== "tanggal" && typeof raw[k] === "boolean") semua[k] = raw[k]!;
    } catch {
        // storage may be blocked; every column shows
    }
    return semua;
}

const TONE = { jalan: "ok", kurang: "warn", lengkap: "ok" } as const;

/** Slot 1, Susulan or TOT, and when it starts. */
const jenisSesi = (s: SesiLaporan, c: Ctx) =>
    s.jenis === "tot" ? c.t.tot : s.jenis === "susulan" ? c.t.susulan : s.slot ? slotLabel(s.slot) : "";

export default function Sesi({
    rows,
    c,
    buat,
    onOpen,
    onClear,
}: {
    rows: SesiLaporan[];
    c: Ctx;
    buat: Buat;
    onOpen(id: number): void;
    /** Takes the filters off; absent when there are none, so nothing to press. */
    onClear?(): void;
}) {
    const { t, l, lang, dir } = c;
    const [urut, setUrut] = useState<{ k: KolomUrut; arah: 1 | -1 }>({ k: "tanggal", arah: -1 });
    const [show, setShow] = useState(bacaKolom);
    const [grup, setGrup] = useState<"" | "modul" | "kelas">("");
    const cols = KOLOM.filter((k) => show[k]);
    const isi = useMemo(() => kelompokkan(urutkan(rows, urut.k, urut.arah), grup), [rows, urut, grup]);
    const semua = isi.flatMap(([, r]) => r);
    const pg = usePager(semua, { id: "laporan-sesi", size: 20, reset: [rows.length, urut, grup] });
    const diHalaman = new Set(pg.rows);
    const kode = (s: SesiLaporan) => [...new Set(s.pasangan.map((p) => p.nim))];
    const setKolom = (k: Kolom) => {
        const next = { ...show, [k]: !show[k] };
        setShow(next);
        try {
            localStorage.setItem(KOLOM_KEY, JSON.stringify(next));
        } catch {
            // the choice lasts for this visit only
        }
    };

    useEffect(() => {
        buat.current = () => {
            const nilai: Record<Kolom, (s: SesiLaporan) => (string | number | null)[]> = {
                tanggal: (s) => [tanggalPanjang(s.tanggal, lang), jenisSesi(s, c), jamSlot(s.slot, s.mulai)],
                modul: (s) => [modulLabel(s.modul, lang)],
                kelas: (s) => [kelasLabel(s.kelas, lang)],
                asisten: (s) => [
                    kode(s)
                        .map((n) => dir.nama(n))
                        .join(", "),
                ],
                hadir: (s) => [t.ofN(s.hadir[0], s.hadir[1])], // "3/5" opens as a date in Excel
                nilai: (s) => [t.st[statusLaporan(s)]],
                lab: (s) => [s.lab.n ? Math.round((s.lab.jumlah / s.lab.n) * 10) / 10 : null],
            };
            return {
                nama: "laporan-sesi",
                judul: t.title,
                kepala: cols.flatMap((k) => (k === "tanggal" ? [t.col.tanggal, t.slot, t.jam] : [t.col[k]])),
                baris: semua.map((s) => cols.flatMap((k) => nilai[k](s))),
            };
        };
    });

    const buka = (e: MouseEvent, id: number) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        e.stopPropagation();
        onOpen(id);
    };
    const sel = (s: SesiLaporan, k: Kolom): ReactNode => {
        switch (k) {
            case "tanggal":
                return (
                    <a href={href(lang, `/reports?sesi=${s.id}`)} className="row11" onClick={(e) => buka(e, s.id)}>
                        <b>{tanggalPanjang(s.tanggal, lang)}</b>
                        <span className="small">
                            <span className="desktop:hidden">
                                {modulLabel(s.modul, lang)}
                                {" · "}
                            </span>
                            {[jenisSesi(s, c), jamSlot(s.slot, s.mulai)].filter(Boolean).join(" · ")}
                            <span className="desktop:hidden">
                                {" · "}
                                {kelasLabel(s.kelas, lang)}
                            </span>
                        </span>
                    </a>
                );
            case "modul":
                return modulLabel(s.modul, lang);
            case "kelas":
                return kelasLabel(s.kelas, lang);
            case "asisten":
                return kode(s).length ? (
                    <span className="chips11">
                        {kode(s).map((n) => (
                            <Kode key={n} nim={n} c={c} />
                        ))}
                    </span>
                ) : (
                    <span className="muted">{l.none}</span>
                );
            case "hadir":
                return `${s.hadir[0]}/${s.hadir[1]}`;
            case "nilai": {
                const st = statusLaporan(s);
                return (
                    <span className="nil11">
                        <Badge tone={TONE[st]}>{t.st[st]}</Badge>
                        {st === "kurang" && s.kosong > 0 && <span className="small">{l.emptyParts(s.kosong)}</span>}
                    </span>
                );
            }
            case "lab":
                return s.lab.n ? fmt1(s.lab.jumlah / s.lab.n, lang) : <span className="muted">{l.none}</span>;
        }
    };

    if (!rows.length)
        return (
            <StateView
                kind="empty"
                title={t.noSessions}
                body={l.noSessionsBody}
                action={
                    onClear && (
                        <button type="button" className="btn" onClick={onClear}>
                            {l.clearAll}
                        </button>
                    )
                }
            />
        );
    return (
        <>
            <div className="tbar11">
                <span className="small" role="status">
                    {t.match(rows.length)}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                    <span className="t-label text-muted max-tablet:sr-only" id="kelompokkan11">
                        {t.groupBy}
                    </span>
                    <div className="seg" role="group" aria-labelledby="kelompokkan11">
                        {(["", "modul", "kelas"] as const).map((g) => (
                            <button key={g} type="button" aria-pressed={grup === g} onClick={() => setGrup(g)}>
                                {t.gb[g || "none"]}
                            </button>
                        ))}
                    </div>
                    <Menu label={t.columns} icon={<ColumnsIcon aria-hidden="true" />} align="end">
                        {() =>
                            KOLOM.filter((k) => k !== "tanggal").map((k) => (
                                <Baris key={k} on={show[k]} onClick={() => setKolom(k)}>
                                    {t.col[k]}
                                </Baris>
                            ))
                        }
                    </Menu>
                </div>
            </div>
            <div className="tw11">
                <table className="tbl t11">
                    <thead>
                        <tr>
                            {cols.map((k) => {
                                if (!(k in KUNCI_URUT)) return <th key={k}>{t.col[k]}</th>;
                                const on = urut.k === k;
                                return (
                                    <th
                                        key={k}
                                        aria-sort={on ? (urut.arah > 0 ? "ascending" : "descending") : undefined}
                                    >
                                        <button
                                            type="button"
                                            className="sort11"
                                            data-on={on || undefined}
                                            data-asc={(on && urut.arah > 0) || undefined}
                                            title={t.sortBy(t.col[k])}
                                            onClick={() =>
                                                setUrut({ k: k as KolomUrut, arah: on ? (-urut.arah as 1 | -1) : -1 })
                                            }
                                        >
                                            {t.col[k]}
                                            {on ? (
                                                <ArrowDownIcon aria-hidden="true" />
                                            ) : (
                                                <ArrowsDownUpIcon aria-hidden="true" />
                                            )}
                                        </button>
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody>
                        {isi.map(([g, list]) => [
                            g !== null && list.some((x) => diHalaman.has(x)) && (
                                <tr key={`g-${g}`} className="grp11h">
                                    <td colSpan={cols.length} className="who">
                                        {grup === "modul" ? modulLabel(Number(g), lang) : kelasLabel(g as Kelas, lang)}{" "}
                                        · {t.nSesi(list.length)}
                                    </td>
                                </tr>
                            ),
                            ...list
                                .filter((x) => diHalaman.has(x))
                                .map((s) => (
                                    <tr key={s.id} className="klik11" onClick={(e) => buka(e, s.id)}>
                                        {cols.map((k) => (
                                            <td key={k} className={HP[k]} data-k={k}>
                                                {sel(s, k)}
                                            </td>
                                        ))}
                                    </tr>
                                )),
                        ])}
                    </tbody>
                </table>
            </div>
            <Pager pg={pg} lang={lang} />
        </>
    );
}
