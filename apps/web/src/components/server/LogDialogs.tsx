/**
 * The Server page's lists in full: every command (filters, paging, retry or cancel, CSV, clear) and the PC's week (reboots,
 * offline gaps, service changes, CSV, clear). Clearing asks first, on top of the list. Plus OutputDialog: one command's
 * output (a service log, a diagnostic) with fetch-again and download.
 */
import { useEffect, useMemo, useState } from "react";
import { ArrowClockwiseIcon } from "@phosphor-icons/react";
import Badge from "../ui/Badge";
import Confirm from "../ui/Confirm";
import Dialog from "../ui/Dialog";
import StateView from "../ui/StateView";
import Lalu from "../ui/Lalu";
import { getJson, HttpError, localeOf, postJson } from "../../lib/app";
import { unduhCsv } from "../../lib/csv";
import type { Lang } from "../../lib/language";
import { useSegar } from "../../lib/live/broadcast";
import type { Perintah } from "../console/types";
import { AKSI_FULL, catatanBatal } from "../../lib/pc/server-facts";
import { BERJALAN, type Bisa, kejadianDari, waktuPendek, type Riwayat } from "./data";
import { simpanTeks } from "../../lib/save-file";
import { S, pesan, type SStrings } from "./strings";
import Pager, { Paged, useMuatHabis, usePager } from "../ui/Pager";

/** The API records a cancelled command as "gagal" with a note (the status enum has no value for it); it reads as cancelled. */
export function statusTampil(p: Pick<Perintah, "status" | "keluaran">): string {
    return p.status === "gagal" && catatanBatal(p.keluaran) ? "batal" : p.status;
}

export function labelPerintah(t: SStrings, p: Perintah): string {
    const { layanan, modul } = p.argumen ?? {};
    return [t.aksi[p.aksi] ?? p.aksi, layanan && (t.svc[layanan] ?? layanan), modul && t.readyMod(modul)]
        .filter(Boolean)
        .join(" · ");
}

export function StatusBadge({ t, p }: { t: SStrings; p: Perintah }) {
    const st = statusTampil(p);
    return (
        <Badge tone={st === "selesai" ? "ok" : st === "gagal" ? "danger" : BERJALAN(p) ? "warn" : "muted"}>
            {t.status[st] ?? st}
        </Badge>
    );
}

type Filter = "all" | "selesai" | "gagal" | "kedaluwarsa" | "menunggu";

/** Sends a finished command again, or takes back one that still waits. */
async function ulang(t: SStrings, p: Perintah, tipe: "perintah_ulang" | "perintah_batal", refresh: () => void) {
    try {
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/action", { tipe, id: p.id });
        if (!r.ok) window.Toast?.show(pesan(t, r.kode), "danger");
        else if (tipe === "perintah_ulang") window.Toast?.show(t.cmdRetried, "ok");
        refresh();
    } catch (e) {
        window.Toast?.show(e instanceof HttpError && e.kode ? pesan(t, e.kode) : t.fail, "danger");
    }
}

/** Cancel while it waits, retry once it failed: what this person may send again (a console has its own request). */
export function TombolPerintah({ t, p, bisa, refresh }: { t: SStrings; p: Perintah; bisa: Bisa; refresh: () => void }) {
    const [sibuk, setSibuk] = useState(false);
    const batal = p.status === "menunggu";
    if (!bisa.server || (!batal && p.status !== "gagal" && p.status !== "kedaluwarsa")) return null;
    if (!batal && (p.aksi.startsWith("konsol.") || (AKSI_FULL.has(p.aksi) && !bisa.full))) return null;
    return (
        <button
            type="button"
            className="btn btn--small"
            disabled={sibuk}
            onClick={() => {
                setSibuk(true);
                void ulang(t, p, batal ? "perintah_batal" : "perintah_ulang", refresh).then(() => setSibuk(false));
            }}
        >
            {batal ? t.cancelCmd : t.retryCmd}
        </button>
    );
}

/** Clears one of the two lists, after asking; true when it did. */
function Kosongkan({
    lang,
    serverId,
    tipe,
    onDone,
}: {
    lang: Lang;
    serverId: number;
    tipe: "perintah_hapus" | "riwayat_hapus";
    onDone: () => void;
}) {
    const t = S[lang];
    const [ask, setAsk] = useState(false);
    const [busy, setBusy] = useState(false);
    return (
        <>
            <button type="button" className="btn btn--danger dlg__left" onClick={() => setAsk(true)}>
                {t.clearLog}
            </button>
            {ask && (
                <Confirm
                    title={t.clearAsk}
                    body={t.clearBody}
                    no={t.cancel}
                    yes={t.clear}
                    danger
                    busy={busy}
                    lang={lang}
                    onNo={() => setAsk(false)}
                    onYes={async () => {
                        setBusy(true);
                        const r = await postJson<{ ok: boolean; kode?: string }>("/api/action", {
                            tipe,
                            serverId,
                        }).catch(() => ({ ok: false, kode: undefined }));
                        setBusy(false);
                        if (!r.ok) return window.Toast?.show(pesan(t, r.kode), "danger");
                        setAsk(false);
                        window.Toast?.show(t.cleared, "ok");
                        onDone();
                    }}
                />
            )}
        </>
    );
}

function waktu(iso: string, lang: Lang) {
    return new Date(iso).toLocaleString(localeOf(lang), { timeZone: "Asia/Jakarta" });
}

export function CommandsDialog({
    lang,
    serverId,
    nama,
    awal,
    bisa,
    siapa,
    onClose,
    refresh,
}: {
    lang: Lang;
    serverId: number;
    nama: string;
    /** The newest page, from the detail poll. */
    awal: Perintah[];
    bisa: Bisa;
    siapa: (nim: string | null) => string;
    onClose: () => void;
    refresh: () => void;
}) {
    const t = S[lang];
    const [f, setF] = useState<Filter>("all");
    const [older, setOlder] = useState<Perintah[]>([]);
    const [lagi, setLagi] = useState(awal.length >= 20);
    const [kosong, setKosong] = useState(false);

    const rows = useMemo(() => {
        if (kosong) return awal.filter(BERJALAN);
        const seen = new Set(awal.map((p) => p.id));
        return [...awal, ...older.filter((p) => !seen.has(p.id))];
    }, [awal, older, kosong]);
    const shown = rows.filter((p) => {
        if (f === "all") return true;
        if (f === "menunggu") return BERJALAN(p);
        return statusTampil(p) === f;
    });

    async function more() {
        if (!rows.length) return;
        try {
            const sebelum = Math.min(...rows.map((p) => p.id));
            const r = await getJson<{ ok: boolean; perintah: Perintah[]; lagi: boolean }>(
                `/api/server/${serverId}?aksi=perintah&sebelum=${sebelum}`,
            );
            if (r.ok) {
                setOlder((o) => [...o, ...r.perintah]);
                setLagi(r.lagi);
            }
        } catch {
            window.Toast?.show(t.fail, "danger");
        }
    }

    const pg = usePager(shown, { id: "server-log", size: 20, reset: [f] });
    useMuatHabis(pg, lagi && !kosong, () => void more());

    const csv = () => {
        unduhCsv(
            `perintah-${nama}.csv`,
            [t.cCmd, t.cBy, t.cStatus, t.cWhen, "output"],
            shown.map((p) => [
                labelPerintah(t, p),
                siapa(p.dimintaOleh) || "",
                t.status[statusTampil(p)] ?? p.status,
                waktu(p.dimintaPada, lang),
                p.keluaran?.slice(0, 500) ?? "",
            ]),
        );
        window.Toast?.show(t.csvSaved, "ok");
    };

    const filters: [Filter, string][] = [
        ["all", t.fAll],
        ["selesai", t.fDone],
        ["gagal", t.fFail],
        ["kedaluwarsa", t.fExp],
        ["menunggu", t.fWait],
    ];

    return (
        <Dialog
            open
            onClose={onClose}
            title={t.cmdTitle}
            sub={t.cmdDesc(nama)}
            size="sheet"
            lang={lang}
            actions={
                <>
                    {bisa.full && (
                        <Kosongkan
                            lang={lang}
                            serverId={serverId}
                            tipe="perintah_hapus"
                            onDone={() => {
                                setKosong(true);
                                setLagi(false);
                                refresh();
                            }}
                        />
                    )}
                    <button type="button" className="btn" disabled={!shown.length} onClick={csv}>
                        {t.saveCsv}
                    </button>
                </>
            }
        >
            <div className="seg justify-self-start max-w-full overflow-x-auto" role="group" aria-label={t.cStatus}>
                {filters.map(([v, l]) => (
                    <button key={v} type="button" aria-pressed={f === v} onClick={() => setF(v)}>
                        {l}
                    </button>
                ))}
            </div>
            {shown.length === 0 ? (
                <p className="note">{t.logEmpty}</p>
            ) : (
                <>
                    <table className="tab10">
                        <thead>
                            <tr>
                                <th>{t.cWhen}</th>
                                <th>{t.cCmd}</th>
                                <th>{t.cBy}</th>
                                <th>{t.cStatus}</th>
                                {bisa.server && <th aria-label={t.retryCmd} />}
                            </tr>
                        </thead>
                        <tbody>
                            {pg.rows.map((p) => (
                                <tr key={p.id}>
                                    <td className="small">{waktuPendek(p.selesaiPada ?? p.dimintaPada, lang)}</td>
                                    <td>
                                        <b>{labelPerintah(t, p)}</b>
                                        {p.status === "gagal" && p.keluaran && (
                                            <span className="small mono">{p.keluaran.split("\n")[0]}</span>
                                        )}
                                    </td>
                                    <td>{siapa(p.dimintaOleh) || "·"}</td>
                                    <td>
                                        <StatusBadge t={t} p={p} />
                                    </td>
                                    {bisa.server && (
                                        <td>
                                            <TombolPerintah t={t} p={p} bisa={bisa} refresh={refresh} />
                                        </td>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <Pager pg={pg} lagi={lagi && !kosong} lang={lang} />
                </>
            )}
        </Dialog>
    );
}

export function HistoryDialog({
    lang,
    serverId,
    nama,
    bisaHapus,
    onClose,
    refresh,
}: {
    lang: Lang;
    serverId: number;
    nama: string;
    bisaHapus: boolean;
    onClose: () => void;
    refresh: () => void;
}) {
    const t = S[lang];
    const [h, setH] = useState<Riwayat | null>(null);
    const [galat, setGalat] = useState(false);
    const segar = useSegar(["server"]);
    useEffect(() => {
        let alive = true;
        getJson<{ ok: boolean } & Riwayat>(`/api/server/${serverId}?aksi=riwayat&rentang=7d`)
            .then((d) => alive && (d.ok ? setH(d) : setGalat(true)))
            .catch(() => alive && setGalat(true));
        return () => {
            alive = false;
        };
    }, [serverId, segar]);
    const rows = kejadianDari(h, lang);

    return (
        <Dialog
            open
            onClose={onClose}
            title={t.histTitle}
            sub={t.histDesc(nama)}
            size="sheet"
            lang={lang}
            actions={
                <>
                    {bisaHapus && rows.length > 0 && (
                        <Kosongkan
                            lang={lang}
                            serverId={serverId}
                            tipe="riwayat_hapus"
                            onDone={() => {
                                setH((x) => (x ? { ...x, reboot: [], gap: [], timelineLayanan: [] } : x));
                                refresh();
                            }}
                        />
                    )}
                    <button
                        type="button"
                        className="btn"
                        disabled={!rows.length}
                        onClick={() => {
                            unduhCsv(
                                `riwayat-${nama}.csv`,
                                [t.cEvent, t.cWhen],
                                rows.map((r) => [r.teks, waktu(r.pada, lang)]),
                            );
                            window.Toast?.show(t.csvSaved, "ok");
                        }}
                    >
                        {t.saveCsv}
                    </button>
                </>
            }
        >
            {h === null ? (
                <StateView kind={galat ? "error" : "loading"} title={galat ? t.fail : t.histLoad} />
            ) : rows.length === 0 ? (
                <p className="note">{t.logEmpty}</p>
            ) : (
                <Paged items={rows} id="server-perintah" size={20} lang={lang}>
                    {(hal) => (
                        <table className="tab10">
                            <thead>
                                <tr>
                                    <th>{t.cWhen}</th>
                                    <th>{t.cEvent}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {hal.map((r, i) => (
                                    <tr key={i}>
                                        <td className="small">{waktuPendek(r.pada, lang)}</td>
                                        <td>
                                            <Badge tone={r.tone}>{r.teks}</Badge>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </Paged>
            )}
        </Dialog>
    );
}

/** One command's output: a service log, a diagnostic. `run` queues it
 *  again; while one is on its way the button spins. */
export function OutputDialog({
    lang,
    title,
    desc,
    hasil,
    jalan,
    run,
    file,
    onClose,
}: {
    lang: Lang;
    title: string;
    desc: string;
    hasil: Perintah | undefined;
    jalan: boolean;
    run?: () => void;
    file: string;
    onClose: () => void;
}) {
    const t = S[lang];
    const teks = hasil?.keluaran ?? "";
    return (
        <Dialog
            open
            onClose={onClose}
            title={title}
            sub={desc}
            size="wide"
            lang={lang}
            actions={
                <>
                    {run && (
                        <button
                            type="button"
                            className="btn"
                            disabled={jalan}
                            aria-busy={jalan || undefined}
                            onClick={run}
                        >
                            <ArrowClockwiseIcon aria-hidden="true" />
                            {t.refresh}
                        </button>
                    )}
                    <button type="button" className="btn" disabled={!teks} onClick={() => simpanTeks(file, teks)}>
                        {t.downloadLog}
                    </button>
                </>
            }
        >
            <p className="small dlg10__kapan" aria-live="polite">
                {jalan ? (
                    t.logWait
                ) : hasil ? (
                    <Lalu iso={hasil.selesaiPada ?? hasil.dimintaPada} lang={lang} fmt={t.logAt} />
                ) : (
                    t.neverRun
                )}
            </p>
            {teks && (
                <pre className="out10 max-h-[60dvh] mono" tabIndex={0}>
                    {teks}
                </pre>
            )}
        </Dialog>
    );
}
