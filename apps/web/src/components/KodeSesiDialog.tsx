/**
 * The session code, asked in its own dialog once the NIM is in: four boxes, two tries a round. After a round of wrong codes
 * the server locks this NIM for 30 s, then 60, 120...; the dialog counts it down and the server refuses any try before it
 * ends (lib/auth statusKode), so a reload or another tab changes nothing. It never sends by itself: a slip on the fourth
 * digit would cost a try.
 */
import { useEffect, useState } from "react";
import type { Lang } from "../lib/language";
import Dialog from "./ui/Dialog";
import KodeBox from "./ui/KodeBox";

interface KodeSesiT {
    title: string;
    desc: string;
    digit: (i: number) => string;
    submit: string;
    cancel: string;
    checking: string;
    triesLeft: (n: number) => string;
    locked: (detik: string) => string;
    lockedNote: string;
}

interface Props {
    open: boolean;
    onClose: () => void;
    lang: Lang;
    t: KodeSesiT;
    /** Tries left this round and seconds until the lock ends (server's word). */
    sisaPercobaan: number;
    sisaDetik: number;
    /** The last wrong-code message, shown under the boxes. */
    pesan: string | null;
    busy: boolean;
    onSubmit: (kode: string) => void;
}

const jamDetik = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function KodeSesiDialog(p: Props) {
    const [kode, setKode] = useState("");
    const [sisa, setSisa] = useState(p.sisaDetik);

    // The lock counts down here; the server's number restarts it.
    useEffect(() => {
        setSisa(p.sisaDetik);
        if (p.sisaDetik <= 0) return;
        const sampai = Date.now() + p.sisaDetik * 1000;
        const id = window.setInterval(() => {
            const s = Math.max(0, Math.ceil((sampai - Date.now()) / 1000));
            setSisa(s);
            if (s === 0) window.clearInterval(id);
        }, 250);
        return () => window.clearInterval(id);
    }, [p.sisaDetik]);
    const terkunci = sisa > 0;

    // A fresh round (opened, a wrong code, the lock just ended): empty boxes, the first one focused.
    useEffect(() => {
        if (!p.open || terkunci || p.busy) return;
        setKode("");
        const id = window.setTimeout(() => document.getElementById("kode-sesi-0")?.focus(), 30);
        return () => window.clearTimeout(id);
    }, [p.open, terkunci, p.busy, p.pesan]);

    const bisa = /^\d{4}$/.test(kode) && !terkunci && !p.busy;
    const kirim = () => bisa && p.onSubmit(kode);
    return (
        <Dialog
            open={p.open}
            onClose={p.onClose}
            title={p.t.title}
            sub={p.t.desc}
            lang={p.lang}
            actions={
                <>
                    <button type="button" className="btn" onClick={p.onClose}>
                        {p.t.cancel}
                    </button>
                    <button type="button" className="btn btn--primary" onClick={kirim} disabled={!bisa}>
                        {p.busy ? p.t.checking : p.t.submit}
                    </button>
                </>
            }
        >
            <KodeBox
                id="kode-sesi"
                value={kode}
                onChange={setKode}
                onEnter={kirim}
                jenis="angka"
                n={4}
                label={p.t.title}
                tiap={p.t.digit}
                describedBy="kode-sesi-ket"
                invalid={!!p.pesan && !terkunci}
                disabled={terkunci || p.busy}
                autoComplete="one-time-code"
            />
            <p
                id="kode-sesi-ket"
                className={`m-0 text-center ${terkunci || p.pesan ? "fld__error" : "small"}`}
                role={!terkunci && p.pesan ? "alert" : undefined}
            >
                {terkunci
                    ? p.t.locked(jamDetik(sisa))
                    : `${p.pesan ? `${p.pesan} ` : ""}${p.t.triesLeft(p.sisaPercobaan)}`}
            </p>
            {/* Read out once with the whole time: the clock above would speak every second. */}
            <span className="sr-only" role="alert">
                {terkunci && p.t.locked(jamDetik(p.sisaDetik))}
            </span>
            {terkunci && <p className="m-0 text-center small">{p.t.lockedNote}</p>}
        </Dialog>
    );
}
