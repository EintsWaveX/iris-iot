/**
 * Why a Praktikan is signing in while a session runs: to join it, which goes on to the session code (and, for someone else's
 * session, the gate), or only to look around (the next module's Ringkasan, journal history, results), which signs in at once
 * and counts as no attendance. Picking an option acts; there is nothing to confirm.
 */
import type { Lang } from "../lib/language";
import Dialog from "./ui/Dialog";

interface TujuanMasukT {
    title: string;
    desc: string;
    ikut: string;
    ikutD: string;
    lihat: string;
    lihatD: string;
    cancel: string;
}

export default function TujuanMasukDialog(p: {
    open: boolean;
    onClose: () => void;
    lang: Lang;
    t: TujuanMasukT;
    busy: boolean;
    onPilih: (tujuan: "praktikum" | "lihat") => void;
}) {
    return (
        <Dialog
            open={p.open}
            onClose={p.onClose}
            title={p.t.title}
            sub={p.t.desc}
            lang={p.lang}
            actions={
                <button type="button" className="btn" onClick={p.onClose}>
                    {p.t.cancel}
                </button>
            }
        >
            <div className="slotlist">
                {(
                    [
                        ["praktikum", p.t.ikut, p.t.ikutD],
                        ["lihat", p.t.lihat, p.t.lihatD],
                    ] as const
                ).map(([v, judul, isi]) => (
                    <button
                        key={v}
                        type="button"
                        className="slotrow slotrow--2"
                        disabled={p.busy}
                        onClick={() => p.onPilih(v)}
                    >
                        <b>{judul}</b>
                        <span className="small">{isi}</span>
                    </button>
                ))}
            </div>
        </Dialog>
    );
}
