/**
 * Register a server: name it (the name is also its code), then get the one line to paste on the PC once. The line reports
 * every step back (public/pasang-pc.sh, pasang_kabar), so the install, the agent's activation and its first heartbeat show
 * here live and nobody reads the PC's terminal.
 *
 * Closing it never loses anything: the install goes on, and the same dialog opens again from the server's row or its page
 * (with `server`), with the command this tab made still shown while it is valid.
 */
import { useState } from "react";
import { ArrowClockwiseIcon, CopyIcon, TerminalWindowIcon } from "@phosphor-icons/react";
import Dialog from "../ui/Dialog";
import Field from "../ui/Field";
import Lalu from "../ui/Lalu";
import { getJson, postJson } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/language";
import { LANGKAH_PASANG, posisiPasang } from "../../lib/pc/server-facts";
import type { Detail } from "./data";
import { S, pesan } from "./strings";

const KODE_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;
const UMUR_TOKEN_MS = 30 * 60 * 1000;

export interface ServerAda {
    id: number;
    kode: string;
    nama: string;
}

interface Perintah {
    kode: string;
    token: string;
    /** When this tab made it (ms). */
    dibuat: number;
}

function perintahDaftar(kode: string, token: string): string {
    const situs = location.origin;
    return [
        `curl -fsSL ${situs}/pasang-pc.sh | sudo sh -s -- \\`,
        `  --situs ${situs} \\`,
        `  --kode ${kode} --token ${token}`,
    ].join("\n");
}

// The command lives in this tab only while its token can still work, so
// the dialog opened again from Settings shows the same line.
const kunciSimpan = (id: number) => `iris-pasang-${id}`;

function simpanPerintah(id: number, p: Perintah): void {
    try {
        sessionStorage.setItem(kunciSimpan(id), JSON.stringify(p));
    } catch {
        /* private mode: the dialog still works while it stays open */
    }
}

export function bacaPerintah(id: number): Perintah | null {
    try {
        const raw = sessionStorage.getItem(kunciSimpan(id));
        const p = raw ? (JSON.parse(raw) as Perintah) : null;
        if (p && typeof p.token === "string" && Date.now() - p.dibuat < UMUR_TOKEN_MS) return p;
        sessionStorage.removeItem(kunciSimpan(id));
    } catch {
        /* nothing saved */
    }
    return null;
}

export default function Enroll({
    lang,
    onClose,
    onOpen,
    server,
}: {
    lang: Lang;
    onClose: () => void;
    /** Once installed: open the server (from the list). */
    onOpen?: (id: number) => void;
    /** An existing server. */
    server?: ServerAda;
}) {
    const t = S[lang];
    const [nama, setNama] = useState("");
    const [err, setErr] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [ada, setAda] = useState<ServerAda | null>(server ?? null);
    const [cmd, setCmd] = useState<Perintah | null>(() => (server ? bacaPerintah(server.id) : null));

    const poll = usePoll(
        async () => {
            const d = await getJson<{ ok: boolean } & Detail>(`/api/server/${ada?.id}`);
            if (!d.ok) throw new Error("gone");
            return d as Detail;
        },
        60_000,
        !!ada,
        ["server"],
        0,
        ada?.id,
    );
    const d = poll.data;
    const pos = d
        ? posisiPasang(d.pasang, d.server.terdaftarPada ?? null, d.denyutTerakhir?.pada ?? null, cmd?.dibuat ?? null)
        : null;
    const selesai = pos?.langkah === LANGKAH_PASANG;
    // The PC is in the middle of an install with the current token.
    const sedang = !!d?.pasang && !pos?.gagal && !selesai && (pos?.langkah ?? 0) >= 1;

    async function buatPerintah() {
        setErr(null);
        if (!ada && !KODE_RE.test(nama)) return setErr(t.wizNameBad);
        setBusy(true);
        try {
            const r = await postJson<{ ok: boolean; id?: number; kode?: string; token?: string }>(
                ada ? `/api/server/${ada.id}` : "/api/server",
                ada ? {} : { nama, kode: nama },
            );
            if (!r.ok || !r.token) return setErr(pesan(t, r.kode));
            const srv = ada ?? { id: r.id ?? 0, kode: r.kode ?? nama, nama };
            const p = { kode: srv.kode, token: r.token, dibuat: Date.now() };
            simpanPerintah(srv.id, p);
            setAda(srv);
            setCmd(p);
            poll.refresh();
        } catch {
            setErr(t.fail);
        } finally {
            setBusy(false);
        }
    }

    const label = ada?.nama ?? nama;
    const baris = cmd ? perintahDaftar(cmd.kode, cmd.token) : "";
    const tahap = (i: number) => {
        if (!pos) return "tunggu";
        if (pos.lewati && (i === 1 || i === 2)) return "lewat";
        return i < pos.langkah ? "ok" : i > pos.langkah ? "tunggu" : pos.gagal ? "gagal" : "jalan";
    };

    return (
        <Dialog
            open
            onClose={onClose}
            size="wide"
            title={server ? t.wizTitleAgain : t.wizTitle}
            sub={server ? server.nama : t.wizStep(ada ? 2 : 1, t.wizSteps[ada ? 1 : 0])}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onClose}>
                        {ada ? t.wizClose : t.cancel}
                    </button>
                    {!cmd ? (
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={busy || (!ada && !nama)}
                            aria-busy={busy || undefined}
                            onClick={() => void buatPerintah()}
                        >
                            <TerminalWindowIcon aria-hidden="true" />
                            {t.wizMake}
                        </button>
                    ) : (
                        onOpen &&
                        selesai && (
                            <button type="button" className="btn btn--primary" onClick={() => onOpen(ada!.id)}>
                                {t.wizFinish}
                            </button>
                        )
                    )}
                </>
            }
        >
            {!ada ? (
                <Field label={t.wizName} hint={t.wizNameHint} error={err ?? undefined}>
                    <input
                        className="mono"
                        value={nama}
                        autoFocus
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="iris-pc-01"
                        onChange={(e) => setNama(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                        onKeyDown={(e) => e.key === "Enter" && !busy && void buatPerintah()}
                    />
                </Field>
            ) : (
                <>
                    {sedang && <p className="note note--warn">{t.wizBusyWarn}</p>}
                    <p className="note">{cmd ? t.wizCmd : t.wizNeedCmd}</p>
                    {cmd && (
                        <div>
                            <div className="cmd10">
                                <code className="mono">{baris}</code>
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    onClick={() =>
                                        void navigator.clipboard
                                            ?.writeText(baris)
                                            .then(() => window.Toast?.show(t.copied, "ok"))
                                    }
                                >
                                    <CopyIcon aria-hidden="true" />
                                    {t.copy}
                                </button>
                            </div>
                            <p className="small m-0 mt-1 flex flex-wrap items-center justify-between gap-2">
                                <Lalu iso={new Date(cmd.dibuat).toISOString()} lang={lang} fmt={t.wizCmdAge} />
                                <button
                                    type="button"
                                    className="btn btn--small btn--ghost"
                                    disabled={busy}
                                    onClick={() => void buatPerintah()}
                                >
                                    <ArrowClockwiseIcon aria-hidden="true" />
                                    {t.wizRemake}
                                </button>
                            </p>
                        </div>
                    )}
                    {err && (
                        <p className="note note--warn" role="alert">
                            {err}
                        </p>
                    )}
                    {(cmd || d?.pasang) && (
                        <ol className="stage10" aria-live="polite">
                            {t.wizRows.map((row, i) => (
                                <li key={row} data-st={tahap(i)}>
                                    <i aria-hidden="true" />
                                    <span>
                                        <b>{row}</b>
                                        {tahap(i) === "lewat" && <span className="small">{t.wizSkipped}</span>}
                                        {tahap(i) === "jalan" && i === 2 && <span className="small">{t.wizSlow}</span>}
                                    </span>
                                </li>
                            ))}
                        </ol>
                    )}
                    {pos?.gagal ? (
                        <p className="note note--warn" role="alert">
                            <b>{t.wizFailed}</b> <span className="mono">{pos.gagal}</span>
                            <br />
                            {t.wizFailedHint}
                        </p>
                    ) : (
                        cmd && (
                            <p className="small" role="status">
                                {selesai ? (
                                    t.wizOk(label)
                                ) : pos?.langkah === 4 ? (
                                    t.wizWait(label)
                                ) : pos && pos.langkah > 0 && d?.pasang ? (
                                    <Lalu iso={d.pasang.pada} lang={lang} fmt={t.wizLast} />
                                ) : (
                                    t.wizWaitPc
                                )}{" "}
                                {!selesai && t.wizLater}
                            </p>
                        )
                    )}
                </>
            )}
        </Dialog>
    );
}
