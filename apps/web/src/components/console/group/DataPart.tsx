/** What a group's board sends: the sentence, the figures that matter, and why it went quiet, from the laptop's own serial. */
import { useEffect, useMemo, useRef, useState } from "react";
import { CameraIcon, ChartBarIcon, CodeIcon, TableIcon } from "@phosphor-icons/react";
import { getJson, jamMenit, localeOf, useDetik } from "../../../lib/app";
import { usePoll } from "../../../lib/hooks";
import { selisihJam } from "../../../lib/clock";
import { berhenti, sebabSerial } from "../../../lib/console/room";
import { LiveRecords, recordStats } from "../../../lib/live/records";
import { CaptureDialog, useTangkapan } from "../../live/Capture";
import DataModal, { type DataKind } from "../../live/DataModal";
import SerialSheet from "../../live/SerialSheet";
import { useTelemetry } from "../../live/useTelemetry";
import { SIDE } from "../sideStrings";
import Bandingkan from "./Bandingkan";
import { Lead, type GroupPageProps } from "./part";

/** The module's own reading: its key in a record, its unit and its chart. */
const NILAI: Record<number, { k: string; unit: string; kind?: DataKind }> = {
    1: { k: "led", unit: "" },
    2: { k: "suhu", unit: " °C", kind: "suhu" },
    3: { k: "posisi", unit: "%", kind: "posisi" },
    4: { k: "jarak", unit: " m", kind: "jarak" },
};

export default function DataPart({ lang, g, groups, sesi, facts, ended, mine }: GroupPageProps & { mine: boolean }) {
    const t = SIDE[lang];
    const modul = sesi.modul;
    // Real rows only: a teaching console never shows simulated numbers.
    // An ended class has its report only: the readings asked for (and kept in this page) by module and group are the running class's.
    const tel = useTelemetry(modul, g.nomor, ended, 2000, null, false, sesi.id);
    const records = useMemo(() => {
        if (ended) return [];
        const s = new LiveRecords(modul);
        for (const r of tel.history) s.pc(r);
        return s.list();
    }, [modul, tel.history, ended]);
    // Rows that arrive while this is open are newer than what the last report says; the first batch is history.
    const [segar, setSegar] = useState<number | null>(null);
    const awal = useRef(true);
    useEffect(() => {
        if (ended || !tel.history.length) return;
        if (!awal.current) setSegar(Date.now());
        awal.current = false;
    }, [tel.history]);

    const now = useDetik() + selisihJam();
    const laporan = facts.data?.terakhir ? Date.parse(facts.data.terakhir) : 0;
    const terakhir = Math.max(laporan, segar ? segar + selisihJam() : 0);
    const ada = terakhir > 0 || records.length > 0;
    const diam = terakhir > 0 && berhenti({ ...facts.data, terakhir: new Date(terakhir).toISOString() }, now);
    const jalan = ada && !diam && !ended;

    const rows = records.slice(-40);
    const s = recordStats(rows);
    const angka = (v: number | null | undefined, unit: string) =>
        v == null
            ? t.noValue
            : { n: new Intl.NumberFormat(localeOf(lang), { maximumFractionDigits: 1 }).format(v), unit };
    const own = NILAI[modul];
    const v = rows.filter((r) => !r.lost).at(-1)?.nilai[own.k];
    const { rows: simpan, reload } = useTangkapan(modul, mine, { sesiId: sesi.id, nomor: g.nomor });
    const figs: [string, ReturnType<typeof angka>][] = [
        ...(ended
            ? []
            : [
                  [
                      t.value[modul],
                      modul === 1
                          ? v == null
                              ? t.noValue
                              : v
                                ? t.on
                                : t.off
                          : angka(typeof v === "number" ? v : null, own.unit),
                  ] as [string, ReturnType<typeof angka>],
              ]),
        [t.delay, angka(s.oneway ?? g.telemetri?.delayRataMs, " ms")],
        [t.lost, angka(rows.length ? s.lost : g.telemetri?.hilangPct, "%")],
        mine
            ? [t.captures, { n: String(simpan?.length ?? 0), unit: "" }]
            : [t.messages, { n: String(g.telemetri?.count ?? 0), unit: "" }],
    ];

    // the cause is extra: without it the general advice still stands. The mirror has no topic: asked again each minute.
    const cermin = usePoll(
        () =>
            getJson<{ ok: boolean; baris?: { t: number; teks: string }[] }>(
                `/api/session/cermin?kelompok=${g.nomor}&sesudah=0`,
            ),
        60_000,
        !jalan && !ended,
        [],
        0,
        g.nomor,
    );
    const sebab = jalan ? null : sebabSerial(cermin.data?.baris ?? []);

    const [buka, setBuka] = useState<"banding" | "tangkap" | "bacaan" | "serial" | null>(null);
    const tutup = (o: boolean) => !o && setBuka(null);
    return (
        <>
            {!facts.data && !ada ? (
                <span className="skeleton" style={{ height: 120 }} aria-busy="true" />
            ) : (
                <Lead tone={jalan ? "ok" : ended ? undefined : "warn"}>
                    {jalan
                        ? terakhir
                            ? t.sending(Math.max(0, Math.round((now - terakhir) / 1000)))
                            : t.sends
                        : ada
                          ? t.stopped(jamMenit(new Date(terakhir)))
                          : t.never}
                </Lead>
            )}
            {ada && (
                <dl className="figs">
                    {figs.map(([k, x]) => (
                        <div key={k}>
                            <dt>{k}</dt>
                            <dd className={typeof x === "string" ? "figs__none" : "mono"}>
                                {typeof x === "string" ? (
                                    x
                                ) : (
                                    <>
                                        {x.n}
                                        <small>{x.unit}</small>
                                    </>
                                )}
                            </dd>
                        </div>
                    ))}
                </dl>
            )}
            {jalan ? (
                <p className="small">{t.real}</p>
            ) : (
                <>
                    {sebab && (
                        <p className="cause">
                            <span className="lbl">{t.causeFrom}</span>
                            <span>
                                <span className="mono">{sebab.jam}</span> <span className="mono">{sebab.teks}</span>
                            </span>
                        </p>
                    )}
                    {!ended && <p className="small">{ada ? t.stoppedWhy : t.neverWhy}</p>}
                </>
            )}
            <div className="acts gacts">
                {mine && !ended && (
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!jalan || !records.length}
                        onClick={() => setBuka("tangkap")}
                    >
                        <CameraIcon aria-hidden="true" />
                        {t.capture}
                    </button>
                )}
                {!ended && (
                    <button type="button" className="btn" aria-haspopup="dialog" onClick={() => setBuka("serial")}>
                        <CodeIcon aria-hidden="true" />
                        {t.serial}
                    </button>
                )}
                <button type="button" className="btn" onClick={() => setBuka("banding")}>
                    <ChartBarIcon aria-hidden="true" />
                    {t.compare}
                </button>
                {own.kind && records.length > 0 && (
                    <button type="button" className="btn" onClick={() => setBuka("bacaan")}>
                        <TableIcon aria-hidden="true" />
                        {t.readings}
                    </button>
                )}
            </div>
            {mine && jalan && !records.length && <p className="small">{t.captureWait}</p>}
            {!mine && facts.owner && <p className="small">{t.look(facts.owner)}</p>}
            {buka === "banding" && (
                <Bandingkan lang={lang} modul={modul} groups={groups} now={now} onClose={() => setBuka(null)} />
            )}
            {buka === "serial" && (
                <SerialSheet
                    lang={lang}
                    modul={modul}
                    sesiId={sesi.id}
                    nomor={g.nomor}
                    mine={mine}
                    tel={tel}
                    onTersimpan={reload}
                    onTutup={() => setBuka(null)}
                />
            )}
            {mine && (
                <CaptureDialog
                    lang={lang}
                    modul={modul}
                    group={g.nomor}
                    records={records}
                    open={buka === "tangkap"}
                    onOpenChange={tutup}
                    onSaved={reload}
                    kelompok={g.nomor}
                />
            )}
            {buka === "bacaan" && own.kind && (
                <DataModal
                    lang={lang}
                    modul={modul}
                    kind={own.kind}
                    records={records}
                    sub={t.value[modul]}
                    open
                    onOpenChange={tutup}
                />
            )}
        </>
    );
}
