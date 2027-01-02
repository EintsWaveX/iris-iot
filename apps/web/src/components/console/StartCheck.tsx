/**
 * "Lab Belum Siap": what a session start answers when the lab
 * check finds a problem (src/lib/session/start-check.ts). Lists every check, offers
 * the fix it can (start a stopped service, open the Server page), and lets the Asisten start anyway with a
 * reason, the same way Konsol is forced during a session.
 *
 * Used by every start (home/useMulai.tsx). It brings its own .v2.
 */
import { useEffect, useState, type ReactNode } from "react";
import { ArrowClockwiseIcon, CheckCircleIcon, MinusCircleIcon, WarningIcon } from "@phosphor-icons/react";
import Dialog from "../ui/Dialog";
import Field from "../ui/Field";
import { dict, href, postJson } from "../../lib/app";
import { ALASAN_PAKSA_MIN, type CekMulai } from "../../lib/session/start-check";
import type { Lang } from "../../lib/language";

export interface BelumSiap {
    cek: CekMulai[];
    serverId: number | null;
}

const T = dict({
    id: {
        title: "Lab Belum Siap",
        desc: "Ada yang belum beres. Perbaiki dulu, atau mulai tetap dengan alasan.",
        totOk: (tot: boolean) => (tot ? "Mode TOT aktif" : "Mode TOT mati"),
        modulOk: (m: number, tot: boolean) => (tot ? `Modul ${m} dipakai untuk TOT` : `Modul ${m} sudah dibuka`),
        pcOk: "PC Server online",
        pcBad: "PC Server offline",
        pcSkip: "Modul ini tidak butuh PC Server",
        pcLast: (s: string) => `Detak terakhir ${s} lalu.`,
        pcNever: "Belum ada detak dari PC Server.",
        svcOk: (u: string) => `Layanan ${u} berjalan`,
        svcBad: (u: string) => `Layanan ${u} tidak berjalan`,
        svcSkip: (u: string) => `Layanan ${u} belum bisa dicek`,
        svcState: (k: string) => `Laporan terakhir PC Server: ${k}.`,
        start: "Nyalakan",
        server: "Buka Server",
        sent: "Perintah dikirim. PC Server menjalankannya dalam beberapa detik, lalu Cek Lagi.",
        sendFail: "Perintah tidak terkirim.",
        why: "Alasan mulai tetap",
        whyPh: "Misal: PC Server sedang diganti, praktikan pakai hotspot HP",
        whyHint: (n: number) => `Minimal ${n} karakter. Dicatat di log sesi.`,
        force: "Mulai Tetap",
        recheck: "Cek Lagi",
        all: "Semua cek lulus. Mulai sekarang?",
        go: "Mulai",
        min: (n: number) => `${n} menit`,
        sec: (n: number) => `${n} detik`,
        hour: (n: number) => `${n} jam`,
    },
    en: {
        title: "Lab Not Ready",
        desc: "Something isn't ready yet. Fix it first, or start anyway with a reason.",
        totOk: (tot: boolean) => (tot ? "TOT Mode is on" : "TOT Mode is off"),
        modulOk: (m: number, tot: boolean) => (tot ? `Module ${m} used for TOT` : `Module ${m} is open`),
        pcOk: "PC Server online",
        pcBad: "PC Server offline",
        pcSkip: "This module doesn't need the PC Server",
        pcLast: (s: string) => `Last heartbeat ${s} ago.`,
        pcNever: "No heartbeat from the PC Server yet.",
        svcOk: (u: string) => `Service ${u} running`,
        svcBad: (u: string) => `Service ${u} not running`,
        svcSkip: (u: string) => `Service ${u} can't be checked yet`,
        svcState: (k: string) => `The PC Server last reported: ${k}.`,
        start: "Start It",
        server: "Open Server",
        sent: "Command sent. The PC Server runs it within seconds, then Check Again.",
        sendFail: "The command wasn't sent.",
        why: "Reason to start anyway",
        whyPh: "E.g. the PC Server is being swapped, students use a phone hotspot",
        whyHint: (n: number) => `At least ${n} characters. Saved in the session log.`,
        force: "Start Anyway",
        recheck: "Check Again",
        all: "Every check passes. Start now?",
        go: "Start",
        min: (n: number) => (n === 1 ? "1 minute" : `${n} minutes`),
        sec: (n: number) => `${n} seconds`,
        hour: (n: number) => (n === 1 ? "1 hour" : `${n} hours`),
    },
});

type Tx = (typeof T)["id"];

function umur(t: Tx, s: number): string {
    if (s < 90) return t.sec(s);
    if (s < 90 * 60) return t.min(Math.round(s / 60));
    return t.hour(Math.round(s / 3600));
}

interface Baris {
    status: CekMulai["status"];
    judul: string;
    detail?: string;
    aksi?: ReactNode;
}

export default function StartCheck({
    data,
    modul,
    tot,
    lang,
    busy,
    onClose,
    onRecheck,
    onForce,
}: {
    data: BelumSiap | null;
    modul: number;
    tot: boolean;
    lang: Lang;
    busy: boolean;
    onClose: () => void;
    /** Ask the API again (a start without a reason). */
    onRecheck: () => void;
    onForce: (alasan: string) => void;
}) {
    const t = T[lang];
    const [alasan, setAlasan] = useState("");
    const [kirim, setKirim] = useState(false);
    const open = data !== null;
    useEffect(() => {
        if (!open) setAlasan("");
    }, [open]);

    async function nyalakan(layanan: string) {
        if (!data?.serverId) return;
        setKirim(true);
        try {
            const d = await postJson<{ ok: boolean }>("/api/action", {
                tipe: "kirim",
                serverId: data.serverId,
                aksi: "layanan.mulai",
                argumen: { layanan },
            });
            window.Toast?.show(d.ok ? t.sent : t.sendFail, d.ok ? "ok" : "danger");
        } catch {
            window.Toast?.show(t.sendFail, "danger");
        } finally {
            setKirim(false);
        }
    }

    const rows: Baris[] = [];
    for (const c of data?.cek ?? []) {
        if (c.id === "tot") rows.push({ status: c.status, judul: t.totOk(tot) });
        else if (c.id === "modul") rows.push({ status: c.status, judul: t.modulOk(modul, tot) });
        else if (c.id === "pc") {
            if (c.status === "lewat") continue;
            rows.push({
                status: c.status,
                judul: c.status === "ok" ? t.pcOk : t.pcBad,
                detail:
                    c.status === "gagal"
                        ? c.umurDetik == null
                            ? t.pcNever
                            : t.pcLast(umur(t, c.umurDetik))
                        : undefined,
                aksi:
                    c.status === "gagal" ? (
                        <a
                            className="btn btn--small"
                            href={
                                data?.serverId
                                    ? `${href(lang, "/servers")}?id=${data.serverId}&dari=persiapan`
                                    : href(lang, "/servers")
                            }
                        >
                            {t.server}
                        </a>
                    ) : undefined,
            });
        } else if (c.id === "layanan" && c.layanan) {
            const u = c.layanan;
            rows.push({
                status: c.status,
                judul: c.status === "ok" ? t.svcOk(u) : c.status === "gagal" ? t.svcBad(u) : t.svcSkip(u),
                detail: c.status === "gagal" && c.keadaan ? t.svcState(c.keadaan) : undefined,
                aksi:
                    c.status === "gagal" && data?.serverId ? (
                        <button
                            type="button"
                            className="btn btn--small"
                            disabled={kirim}
                            onClick={() => void nyalakan(u)}
                        >
                            {t.start}
                        </button>
                    ) : undefined,
            });
        }
    }
    const adaGagal = rows.some((r) => r.status === "gagal");
    const bolehPaksa = alasan.trim().length >= ALASAN_PAKSA_MIN;

    return (
        <div className="v2">
            <Dialog
                open={open}
                onClose={onClose}
                title={t.title}
                sub={adaGagal ? t.desc : t.all}
                lang={lang}
                actions={
                    <>
                        <button type="button" className="btn" disabled={busy} onClick={onRecheck}>
                            <ArrowClockwiseIcon aria-hidden="true" />
                            {t.recheck}
                        </button>
                        {adaGagal ? (
                            <button
                                type="button"
                                className="btn btn--danger"
                                disabled={busy || !bolehPaksa}
                                onClick={() => onForce(alasan.trim())}
                            >
                                {t.force}
                            </button>
                        ) : (
                            <button type="button" className="btn btn--primary" disabled={busy} onClick={onRecheck}>
                                {t.go}
                            </button>
                        )}
                    </>
                }
            >
                <ul className="kcheck">
                    {rows.map((r) => (
                        <li key={r.judul} data-status={r.status}>
                            {r.status === "ok" ? (
                                <CheckCircleIcon weight="fill" aria-hidden="true" />
                            ) : r.status === "gagal" ? (
                                <WarningIcon weight="fill" aria-hidden="true" />
                            ) : (
                                <MinusCircleIcon aria-hidden="true" />
                            )}
                            <span>
                                <b>{r.judul}</b>
                                {r.detail && <span className="small">{r.detail}</span>}
                            </span>
                            {r.aksi}
                        </li>
                    ))}
                </ul>
                {adaGagal && (
                    <Field label={t.why} hint={t.whyHint(ALASAN_PAKSA_MIN)}>
                        <input
                            value={alasan}
                            placeholder={t.whyPh}
                            maxLength={300}
                            onChange={(e) => setAlasan(e.target.value)}
                        />
                    </Field>
                )}
            </Dialog>
        </div>
    );
}
