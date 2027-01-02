/**
 * Who came to one event: the figures, the list, a mark by hand with its reason, and taking one back. A scan is the CaAs's own word, so only a
 * seat that may roll back takes it away, and is asked first. First Meet's part of the panel and the Kehadiran drawer both show this.
 */
import { useState } from "react";
import { DownloadSimpleIcon, MagnifyingGlassIcon, QrCodeIcon } from "@phosphor-icons/react";
import { href } from "../../../lib/app";
import type { Lang } from "../../../lib/language";
import { jamServer } from "../../../lib/clock";
import { bebas } from "../../../lib/recruitment/free-mode";
import { isFail, recPost, useRecAttendance, useRecEdition } from "../../../lib/recruitment/client";
import { eventEnded, tanggalWib } from "../../../lib/recruitment/gates";
import type { AttendanceRow, AttendManualRequest, RecEvent } from "../../../lib/recruitment/types";
import { unduhXlsx } from "../../../lib/xlsx";
import Badge from "../../ui/Badge";
import Confirm from "../../ui/Confirm";
import LoadView from "../../ui/LoadView";
import StateView from "../../ui/StateView";
import { S2 } from "../s2Strings";
import { tgl, useHariIni } from "../waktu";
import { HD } from "./kehadiranStrings";
import { Paged } from "../../ui/Pager";

const SARING = ["belum", "hadir", "semua"] as const;

export default function Kehadiran({
    lang,
    event,
}: {
    lang: Lang;
    event: Pick<RecEvent, "id" | "kind" | "stage" | "startsOn" | "endsOn" | "dayStart" | "dayEnd" | "gates"> & {
        internal?: boolean;
    };
}) {
    const t = S2[lang].attend,
        h = HD[lang];
    const att = useRecAttendance(event.id, true);
    const kendali = useRecEdition(true).data?.rights?.cuttingLock === true;
    const hariIni = useHariIni();
    const nanti = event.startsOn > hariIni && !bebas();
    const lewat = eventEnded(event, new Date(jamServer()));
    const [q, setQ] = useState("");
    const [f, setF] = useState<(typeof SARING)[number]>("belum");
    const [tandai, setTandai] = useState<number | null>(null);
    const [alasan, setAlasan] = useState("");
    const [hapus, setHapus] = useState<AttendanceRow | null>(null);
    const [sibuk, setSibuk] = useState(false);

    if (!att.data) return <LoadView lang={lang} poll={att} loading={h.memuat} failed={h.gagal} body={h.gagalIsi} />;

    const { rows } = att.data,
        hadir = rows.filter((r) => r.present),
        belum = rows.length - hadir.length,
        cari = q.trim().toLowerCase();
    const list = rows
        .filter(
            (r) =>
                (f === "semua" || r.present === (f === "hadir")) &&
                (!cari || `${r.nama} ${r.nim}`.toLowerCase().includes(cari)),
        )
        .sort((a, b) => a.nama.localeCompare(b.nama));
    const jam = !lewat && att.data.opensAt;
    const kapan = (r: AttendanceRow) => (r.at ? tanggalWib(new Date(r.at)).jam : "");
    const via = (r: AttendanceRow) => t.via(r.via ?? "manual", kapan(r), r.by);

    async function kirim(r: AttendanceRow, isi: Partial<AttendManualRequest>, jadi: string) {
        setSibuk(true);
        const x = await recPost<{ ok: true }>("attend-manual", {
            id: r.id,
            event: event.id,
            ...isi,
        } satisfies AttendManualRequest);
        setSibuk(false);
        setHapus(null);
        if (isFail(x)) return void window.Toast?.show(x.kode === "tidak_bisa_batal" ? t.cantUndo : t.fail, "danger");
        window.Toast?.show(jadi, "ok");
        setTandai(null);
        setAlasan("");
        att.refresh();
    }
    const catat = (r: AttendanceRow, reason: string) =>
        void kirim(r, { reason }, t.marked(r.nama.split(" ")[0], reason));
    const batal = (r: AttendanceRow) =>
        void kirim(r, { undo: true, ...(r.via !== "manual" && { force: true }) }, t.undone);

    return (
        <div className="pan-hadir">
            <dl className="figs">
                <div>
                    <dt>{t.here}</dt>
                    <dd>
                        {hadir.length} <small>/{rows.length}</small>
                    </dd>
                </div>
                <div>
                    <dt>{h.lewatQr}</dt>
                    <dd>{hadir.filter((r) => r.via === "qr").length}</dd>
                </div>
                <div>
                    <dt>{h.panitia}</dt>
                    <dd>{hadir.filter((r) => r.via === "manual").length}</dd>
                </div>
            </dl>
            <div className="ed__row">
                <p className="small">
                    {[jam && h.kode(jam), nanti && h.mulai(tgl(event.startsOn, lang))].filter(Boolean).join(" ")}
                </p>
                <span className="acts">
                    <button
                        type="button"
                        className="btn"
                        onClick={() =>
                            void unduhXlsx(
                                `kehadiran-${event.stage ?? event.kind}`,
                                [t.colName, "NIM", t.colStatus, h.alasan],
                                rows.map((r) => [r.nama, r.nim, r.present ? via(r) : t.notYet, r.reason ?? ""]),
                                "Kehadiran",
                            )
                        }
                    >
                        <DownloadSimpleIcon aria-hidden="true" />
                        {t.xlsx}
                    </button>
                    <a className="btn" href={href(lang, "/recruitment/qr")} target="_blank" rel="noopener noreferrer">
                        <QrCodeIcon aria-hidden="true" />
                        {h.tayang}
                    </a>
                </span>
            </div>
            <div className="fbar11">
                <label className="field field--grow">
                    <MagnifyingGlassIcon aria-hidden="true" />
                    <input
                        type="search"
                        placeholder={h.cari}
                        aria-label={t.searchLabel}
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                    />
                </label>
                <div className="seg" role="group" aria-label={t.filter}>
                    {SARING.map((x) => (
                        <button key={x} type="button" aria-pressed={f === x} onClick={() => setF(x)}>
                            {x === "belum" ? t.not(belum) : x === "hadir" ? t.here : t.all}
                        </button>
                    ))}
                </div>
            </div>
            {!list.length ? (
                <StateView
                    kind="empty"
                    title={!rows.length ? t.empty : f === "belum" && !cari ? t.everyone : t.nobody}
                />
            ) : (
                <Paged items={list} id="qr-hadir" size={20} lang={lang}>
                    {(hal) => (
                        <ul className="pan-baris">
                            {hal.map((r) => (
                                <li key={r.id}>
                                    <span>
                                        <b>{r.nama}</b>
                                        <small>{[r.nim, r.reason].filter(Boolean).join(" · ")}</small>
                                    </span>
                                    <span className="acts">
                                        {r.present && <Badge tone={r.via === "qr" ? "ok" : "muted"}>{via(r)}</Badge>}
                                        {r.present && (r.via === "manual" || kendali) && (
                                            <button
                                                type="button"
                                                className="btn btn--small"
                                                disabled={sibuk}
                                                onClick={() => (r.via === "manual" ? batal(r) : setHapus(r))}
                                            >
                                                {t.undo}
                                            </button>
                                        )}
                                        {!r.present && !nanti && (
                                            <button
                                                type="button"
                                                className="btn btn--small"
                                                aria-expanded={tandai === r.id}
                                                onClick={() => {
                                                    setTandai(tandai === r.id ? null : r.id);
                                                    setAlasan("");
                                                }}
                                            >
                                                {tandai === r.id ? t.cancel : t.mark}
                                            </button>
                                        )}
                                    </span>
                                    {tandai === r.id && !r.present && (
                                        <form
                                            className="pan-manual"
                                            aria-label={t.why}
                                            onSubmit={(e) => {
                                                e.preventDefault();
                                                if (alasan.trim()) catat(r, alasan.trim());
                                            }}
                                        >
                                            <span className="small">{t.why}</span>
                                            {t.reasons.map((x) => (
                                                <button
                                                    key={x}
                                                    type="button"
                                                    className="chipbtn"
                                                    disabled={sibuk}
                                                    onClick={() => catat(r, x)}
                                                >
                                                    {x}
                                                </button>
                                            ))}
                                            <label className="field">
                                                <input
                                                    maxLength={60}
                                                    placeholder={h.lain}
                                                    aria-label={h.lain}
                                                    value={alasan}
                                                    onChange={(e) => setAlasan(e.target.value)}
                                                />
                                            </label>
                                            <button
                                                type="submit"
                                                className="btn btn--small"
                                                disabled={sibuk || !alasan.trim()}
                                            >
                                                {h.catat}
                                            </button>
                                        </form>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </Paged>
            )}
            {hapus && (
                <Confirm
                    lang={lang}
                    danger
                    title={h.hapusJudul(hapus.nama)}
                    body={h.hapusIsi}
                    no={t.cancel}
                    yes={h.hapus}
                    busy={sibuk}
                    onNo={() => setHapus(null)}
                    onYes={() => batal(hapus)}
                />
            )}
        </div>
    );
}
