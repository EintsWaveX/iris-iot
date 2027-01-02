/** The time a session has left, and the dialog that gives it more or less (Perpanjang). */
import { useEffect, useState, type CSSProperties } from "react";
import { PlusIcon, MinusIcon } from "@phosphor-icons/react";
import { jamMenit, postJson, useTick } from "../../lib/app";
import { durasiSesi, SESI_CAP_MENIT } from "../../lib/schedule/timetable";
import { durasiPalingPendek } from "../../lib/session/start-rules";
import type { Lang } from "../../lib/language";
import type { Strings } from "./strings";
import { type SesiRunning } from "./types";
import { BAND } from "./bandStrings";
import { jamServer, selisihJam } from "../../lib/clock";
import Dialog from "../ui/Dialog";
import { jamSisa, perpanjang, sisaDetik } from "../../lib/console/band";

/** Time left, ticking each second on its own so the rest of the band does not re-render. */
export function SisaWaktu({
    mulaiPada,
    durasi,
    label,
    ends,
}: {
    mulaiPada: string | null;
    durasi: number;
    label: string;
    ends: (jam: string) => string;
}) {
    const now = useTick(1000) + selisihJam(); // the server's clock, as every v1 figure reads it
    const detik = sisaDetik(mulaiPada, durasi, now);
    const end = (mulaiPada ? Date.parse(mulaiPada) : now) + durasi * 60_000;
    return (
        <div className="hero__time">
            <span className="lbl">{label}</span>
            <b className={detik < 600 ? "mono is-low" : "mono"} id="sisa" role="timer">
                {jamSisa(detik)}
            </b>
            <span className="small">{ends(jamMenit(new Date(end)))}</span>
        </div>
    );
}

/* ---------------------------------------------------------------- offline */

/** The time left as text, ticking each second on the server's clock (the mini bar). */
export function SisaJam({ mulaiPada, durasi }: { mulaiPada: string | null; durasi: number }) {
    const now = useTick(1000) + selisihJam();
    return <>{jamSisa(sisaDetik(mulaiPada, durasi, now))}</>;
}

/** Perpanjang: type the length or step by 15, from 15 minutes past now to the 150 cap. */
export function Perpanjang({
    t,
    lang,
    sesi,
    berjalan,
    open,
    onClose,
    onDone,
}: {
    t: Strings;
    lang: Lang;
    sesi: SesiRunning;
    berjalan: number;
    open: boolean;
    onClose: () => void;
    onDone: () => void;
}) {
    const b = BAND[lang];
    const durasi = durasiSesi(sesi);
    const [len, setLen] = useState(durasi);
    const [ketik, setKetik] = useState(String(durasi));
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        if (!open) return;
        setLen(durasi);
        setKetik(String(durasi));
    }, [open]);
    const mulai = sesi.mulaiPada ?? new Date(jamServer()).toISOString();
    const p = perpanjang(len, berjalan, mulai, durasi, lang);
    const min = durasiPalingPendek(berjalan);
    const pasang = (n: number) => (setLen(n), setKetik(String(n)));
    const pct = (m: number) => `${Math.min(100, (m / SESI_CAP_MENIT) * 100)}%`;
    const jam = (m: number) => jamMenit(new Date(Date.parse(mulai) + m * 60_000));
    const cepat: [number, string][] = [
        [durasi, b.extSama],
        [Math.min(durasi + 15, SESI_CAP_MENIT), b.extTambah],
        [SESI_CAP_MENIT, b.extLama],
    ];

    async function save() {
        setBusy(true);
        const r = await postJson<{ ok: boolean; durasiMenit?: number }>("/api/session/durasi", {
            menit: len,
        }).catch(() => ({ ok: false }) as { ok: boolean; durasiMenit?: number });
        setBusy(false);
        if (!r.ok) return window.Toast?.show(t.fail, "danger");
        window.Toast?.show(t.extendDone(r.durasiMenit ?? len), "ok");
        onDone();
    }

    return (
        <Dialog
            open={open}
            onClose={onClose}
            title={b.extTitle}
            sub={b.extSub(berjalan, SESI_CAP_MENIT)}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn" onClick={onClose}>
                        {b.batal}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!p.ok || busy || len === durasi}
                        onClick={() => void save()}
                    >
                        {b.simpan}
                    </button>
                </>
            }
        >
            <div
                className="ext"
                style={
                    {
                        "--done": pct(berjalan),
                        "--plan": pct(durasi),
                        "--len": pct(p.ok ? len : durasi),
                    } as CSSProperties
                }
            >
                <div className="ext__dial">
                    <button
                        type="button"
                        className="icon-btn icon-btn--lg"
                        aria-label={b.extLess}
                        disabled={len - 15 < min}
                        onClick={() => pasang(Math.max(min, len - 15))}
                    >
                        <MinusIcon aria-hidden="true" />
                    </button>
                    <label className="ext__num">
                        <span className="sr">{b.extLen}</span>
                        <input
                            inputMode="numeric"
                            maxLength={3}
                            value={ketik}
                            aria-describedby="len-note"
                            onChange={(e) => {
                                const v = e.target.value.replace(/\D/g, "");
                                setKetik(v);
                                setLen(Number(v) || 0);
                            }}
                        />
                        <span>{b.menit}</span>
                    </label>
                    <button
                        type="button"
                        className="icon-btn icon-btn--lg"
                        aria-label={b.extMore}
                        disabled={len >= SESI_CAP_MENIT}
                        onClick={() => pasang(Math.min(SESI_CAP_MENIT, Math.max(min, len + 15)))}
                    >
                        <PlusIcon aria-hidden="true" />
                    </button>
                </div>
                <div className="flex flex-wrap justify-center gap-2" role="group" aria-label={b.extQuick}>
                    {cepat.map(([n, label]) => (
                        <button
                            key={label}
                            type="button"
                            className="chipbtn"
                            aria-pressed={len === n}
                            disabled={n < min}
                            onClick={() => pasang(n)}
                        >
                            {label}
                        </button>
                    ))}
                </div>
                <div className="relative w-full h-3 mt-2 rounded-pill bg-surface-2 overflow-hidden" aria-hidden="true">
                    <span className="absolute inset-y-0 left-0 w-(--len) bg-accent-soft border-r-2 border-accent transition-[width] duration-300 ease-out motion-reduce:transition-none" />
                    <span className="absolute inset-y-0 left-0 w-(--done) bg-accent" />
                    <i className="absolute inset-y-0 left-(--plan) w-0.5 bg-text/50" />
                </div>
                <div className="ext__scale" aria-hidden="true">
                    <span>{jam(0)}</span>
                    <span>{b.extJadwal(jam(durasi))}</span>
                    <span>{jam(SESI_CAP_MENIT)}</span>
                </div>
                {p.ok ? (
                    <p className="ext__end">
                        {b.extBerakhir} <b className="mono">{p.end}</b>
                        <span className="n" data-tone={len > durasi ? "warn" : undefined}>
                            {p.diff}
                        </span>
                    </p>
                ) : (
                    <p className="cell-note" id="len-note">
                        {p.note}
                    </p>
                )}
            </div>
        </Dialog>
    );
}

/* --------------------------------------------------------------- announce */
