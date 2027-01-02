/**
 * Journal captures.
 *
 * - JTable / DistTable: the paper journal's tables, same headers, units and
 *   footer as the worksheets (module/journal-tables.ts), on a paper-white card.
 * - CaptureDialog: snapshots the last five complete records, copies them as
 *   TSV or CSV, and saves them to the group's journal (jurnal_tangkapan).
 *   Module 4 adds the Near / Middle / Far distance table, marked from the
 *   Hunter's smoothed RSSI.
 * - useTangkapan / CaptureList: the saved captures, read only.
 */
import { useCallback, useEffect, useState } from "react";
import { CameraIcon, CopySimpleIcon, DownloadSimpleIcon } from "@phosphor-icons/react";
import Dialog from "../ui/Dialog";
import Tabs from "../ui/Tabs";
import { getJson, postJson } from "../../lib/app";
import { tampil } from "../../lib/session/group-number";
import { useSiaran } from "../../lib/live/broadcast";
import type { Lang } from "../../lib/language";
import { unduhCsv } from "../../lib/csv";
import type { LiveRecord } from "../../lib/live/records";
import {
    JARAK,
    JURNAL,
    barisJurnal,
    jLang,
    rataJurnal,
    tsvJarak,
    tsvJurnal,
    type JRow,
    type JarakBaris,
} from "../../lib/module/journal-tables";
import { CV } from "./captureStrings";

const jam = (d: Date | string) =>
    new Date(d).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
    });

function JTable({ lang, modul, rows }: { lang: Lang; modul: number; rows: JRow[] }) {
    const def = JURNAL[modul];
    if (!def) return null;
    const j = def[jLang(lang)];
    const avg = rataJurnal(modul, rows);
    return (
        <div className="paper">
            <table className="jtable">
                <thead>
                    <tr>
                        {j.cols.map(([h, u]) => (
                            <th key={h}>
                                <span>{h}</span>
                                {u && <small>{u}</small>}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r, i) => (
                        <tr key={i}>
                            {def.keys.map((k) => (
                                <td key={k} className={k === "tx" || k === "rx" ? "mono" : "num"}>
                                    {k === "trial" ? `${i + 1}.` : (r[k] ?? "")}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
                <tfoot>
                    <tr>
                        <td colSpan={j.span}>{j.foot}</td>
                        {avg.map((x, i) => (
                            <td key={i} className="num">
                                {x ?? ""}
                            </td>
                        ))}
                    </tr>
                </tfoot>
            </table>
        </div>
    );
}

function DistTable({
    lang,
    marks,
    setMarks,
}: {
    lang: Lang;
    marks: JarakBaris[];
    setMarks?: (m: JarakBaris[]) => void;
}) {
    const j = JARAK[jLang(lang)];
    const set = (i: number, p: Partial<JarakBaris>) => setMarks?.(marks.map((x, k) => (k === i ? { ...x, ...p } : x)));
    return (
        <div className="paper">
            <table className="jtable jtable--dist">
                <thead>
                    <tr>
                        {j.cols.map(([h, u]) => (
                            <th key={h}>
                                <span>{h}</span>
                                {u && <small>{u}</small>}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {j.rows.map((pos, i) => {
                        const m = marks[i];
                        return (
                            <tr key={pos}>
                                <td>
                                    <b>{pos}</b>
                                </td>
                                <td>
                                    {setMarks ? (
                                        <input
                                            className="jin num"
                                            inputMode="decimal"
                                            aria-label={`${j.cols[1][0]} ${pos}`}
                                            value={m.real}
                                            maxLength={8}
                                            onChange={(e) => set(i, { real: e.target.value.replace(/[^\d.,]/g, "") })}
                                        />
                                    ) : (
                                        m.real
                                    )}
                                </td>
                                <td className="num">{m.halus ?? ""}</td>
                                <td className="num">{m.est ?? ""}</td>
                                <td>
                                    {setMarks ? (
                                        <span className="jyn" role="group" aria-label={`${j.cols[4][0]} ${pos}`}>
                                            {[true, false].map((v) => (
                                                <button
                                                    key={String(v)}
                                                    type="button"
                                                    aria-pressed={m.obs === v}
                                                    onClick={() => set(i, { obs: m.obs === v ? null : v })}
                                                >
                                                    {v ? j.yes : j.no}
                                                </button>
                                            ))}
                                        </span>
                                    ) : m.obs == null ? (
                                        ""
                                    ) : m.obs ? (
                                        j.yes
                                    ) : (
                                        j.no
                                    )}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

const KOSONG: JarakBaris[] = [0, 1, 2].map(() => ({ real: "", halus: null, est: null, obs: null }));
const terisi = (m: JarakBaris) => m.real !== "" || m.halus !== null || m.obs !== null;

export function CaptureDialog({
    lang,
    modul,
    group,
    records,
    open,
    onOpenChange,
    onSaved,
    kelompok,
}: {
    lang: Lang;
    modul: number;
    group: number;
    records: LiveRecord[];
    open: boolean;
    onOpenChange: (o: boolean) => void;
    onSaved: () => void;
    /** Lihat Sebagai Praktikan: the group an Asisten saves for. */
    kelompok?: number;
}) {
    const t = CV[lang];
    const [snap, setSnap] = useState<{ rows: JRow[]; at: Date }>(() => ({
        rows: [],
        at: new Date(),
    }));
    const [tab, setTab] = useState<"paket" | "jarak">("paket");
    const [marks, setMarks] = useState<JarakBaris[]>(KOSONG);
    const [busy, setBusy] = useState(false);
    /** What is on screen is in the journal */
    const [tersimpan, setTersimpan] = useState(false);
    useEffect(() => setTersimpan(false), [snap, marks]);

    const take = useCallback(() => setSnap({ rows: barisJurnal(modul, records), at: new Date() }), [modul, records]);
    // A fresh snapshot each time the dialog opens; the open table stays still.
    useEffect(() => {
        if (open) take();
    }, [open]);

    const latest = [...records].reverse().find((r) => !r.lost && r.nilai.rssiHalus !== undefined);
    const halus = latest?.nilai.rssiHalus ?? null;
    const est = latest?.nilai.jarak ?? null;
    const posRows = JARAK[jLang(lang)].rows;

    const tsv = () => (tab === "jarak" ? tsvJarak(jLang(lang), marks) : tsvJurnal(modul, jLang(lang), snap.rows));
    async function salin() {
        try {
            await navigator.clipboard.writeText(tsv());
            window.Toast?.show(t.copied, "ok");
        } catch {
            window.Toast?.show(t.copyFail, "danger");
        }
    }

    async function simpan() {
        const jobs: { jenis: "paket" | "jarak"; baris: Record<string, unknown>[] }[] = [];
        if (snap.rows.length) jobs.push({ jenis: "paket", baris: snap.rows });
        if (modul === 4 && marks.some(terisi))
            jobs.push({ jenis: "jarak", baris: marks.map((m, i) => ({ posisi: i + 1, ...m })) });
        setBusy(true);
        try {
            for (const j of jobs) {
                const d = await postJson<{ ok: boolean; kode?: string }>("/api/session/tangkapan", {
                    modul,
                    ...j,
                    ...(kelompok ? { kelompok } : {}),
                });
                if (!d.ok)
                    return void window.Toast?.show(d.kode === "tidak_ada_sesi" ? t.noSession : t.failed, "danger");
            }
            setTersimpan(true);
            onSaved();
        } catch {
            window.Toast?.show(t.failed, "danger");
        } finally {
            setBusy(false);
        }
    }

    const canSave = snap.rows.length > 0 || (modul === 4 && marks.some(terisi));
    return (
        <Dialog
            open={open}
            onClose={() => onOpenChange(false)}
            title={t.title}
            sub={`${t.desc(modul)} ${snap.rows.length ? t.taken(jam(snap.at), snap.rows.length) : t.none}`}
            size="wide"
            lang={lang}
            actions={
                <>
                    <span className="small dlg__left" role="status">
                        {tersimpan ? (kelompok ? t.savedFor : t.saved) : ""}
                    </span>
                    <button type="button" className="btn" onClick={() => onOpenChange(false)}>
                        {t.close}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!canSave || busy || tersimpan}
                        onClick={() => void simpan()}
                    >
                        {busy ? t.saving : t.save}
                    </button>
                </>
            }
        >
            {modul === 4 && (
                <Tabs
                    label={t.title}
                    value={tab}
                    onChange={(v) => setTab(v as typeof tab)}
                    tabs={[
                        { id: "paket", label: t.tabPacket },
                        { id: "jarak", label: t.tabDist },
                    ]}
                />
            )}
            {tab === "jarak" ? (
                <>
                    <DistTable lang={lang} marks={marks} setMarks={setMarks} />
                    <div className="capmark">
                        <p className="small">
                            {t.nowHalus(halus, est)} {t.distHint}
                        </p>
                        <span className="acts">
                            {posRows.map((p, i) => (
                                <button
                                    key={p}
                                    type="button"
                                    className="btn btn--small"
                                    disabled={halus === null}
                                    onClick={() => setMarks(marks.map((x, k) => (k === i ? { ...x, halus, est } : x)))}
                                >
                                    {t.mark(p)}
                                </button>
                            ))}
                        </span>
                    </div>
                </>
            ) : (
                !!snap.rows.length && <JTable lang={lang} modul={modul} rows={snap.rows} />
            )}
            <div className="acts flex flex-wrap justify-start gap-2">
                <button
                    type="button"
                    className="btn btn--small"
                    disabled={tab === "paket" ? !snap.rows.length : !marks.some(terisi)}
                    onClick={() => void salin()}
                >
                    <CopySimpleIcon aria-hidden="true" />
                    {t.copy}
                </button>
                <button
                    type="button"
                    className="btn btn--small"
                    disabled={tab === "paket" ? !snap.rows.length : !marks.some(terisi)}
                    onClick={() => {
                        const [kepala, ...isi] = tsv()
                            .split("\n")
                            .map((l) => l.split("\t"));
                        unduhCsv(
                            `tangkapan-modul${modul}-kelompok${tampil(group)}${tab === "jarak" ? "-jarak" : ""}.csv`,
                            kepala,
                            isi,
                        );
                    }}
                >
                    <DownloadSimpleIcon aria-hidden="true" />
                    {t.csv}
                </button>
                {tab === "paket" && (
                    <button
                        type="button"
                        className="btn btn--small"
                        onClick={() => {
                            take();
                            window.Toast?.show(t.againDone);
                        }}
                    >
                        <CameraIcon aria-hidden="true" />
                        {t.again}
                    </button>
                )}
            </div>
        </Dialog>
    );
}

/* ------------------------------------------------------------ saved */

interface Tangkapan {
    id: number;
    sesiId: number | null;
    kelompokNomor: number;
    modul: number;
    jenis: "paket" | "jarak";
    baris: Record<string, string | number | boolean | null>[];
    nim: string;
    dibuatPada: string;
}

/** A Praktikan's saved captures for one module (their own group), or, for
 *  an Asisten acting for a group (`wakil`), that group's in this session. */
export function useTangkapan(modul: number, enabled: boolean, wakil?: { sesiId: number; nomor: number } | null) {
    const [rows, setRows] = useState<Tangkapan[] | null>(null);
    const [n, setN] = useState(0);
    const url = wakil
        ? `/api/session/tangkapan?sesi=${wakil.sesiId}&kelompok=${wakil.nomor}`
        : `/api/session/tangkapan?modul=${modul}`;
    useEffect(() => {
        if (!enabled) return;
        let alive = true;
        getJson<{ ok: boolean; tangkapan?: Tangkapan[] }>(url)
            .then((d) => {
                if (alive) setRows(d.ok ? (d.tangkapan ?? []) : []);
            })
            .catch(() => alive && setRows([]));
        return () => {
            alive = false;
        };
    }, [url, enabled, n]);
    // A groupmate's capture, or one an Asisten saved for the group.
    useSiaran(["tangkapan"], () => setN((x) => x + 1), enabled);
    return { rows, reload: () => setN((x) => x + 1) };
}

const keJarak = (b: Tangkapan["baris"]): JarakBaris[] =>
    [0, 1, 2].map((i) => {
        const r = b[i] ?? {};
        const num = (v: unknown) => (typeof v === "number" ? v : null);
        return {
            real: typeof r.real === "string" ? r.real : "",
            halus: num(r.halus),
            est: num(r.est),
            obs: typeof r.obs === "boolean" ? r.obs : null,
        };
    });

/** The newest saved packet table (and Module 4's distance table), read only. */
export function CaptureList({ lang, modul, rows }: { lang: Lang; modul: number; rows: Tangkapan[] }) {
    const t = CV[lang];
    const paket = rows.find((r) => r.jenis === "paket");
    const jarak = rows.find((r) => r.jenis === "jarak");
    if (!paket && !jarak) return <p className="m-0 text-muted text-[0.8rem]">{t.listEmpty}</p>;
    return (
        <div className="grid gap-4">
            {paket && (
                <>
                    <span className="text-muted text-[0.8rem]">{t.savedAt(jam(paket.dibuatPada))}</span>
                    <JTable lang={lang} modul={modul} rows={paket.baris as JRow[]} />
                </>
            )}
            {jarak && (
                <>
                    <span className="text-muted text-[0.8rem]">{t.savedAt(jam(jarak.dibuatPada))}</span>
                    <DistTable lang={lang} marks={keJarak(jarak.baris)} />
                </>
            )}
        </div>
    );
}
