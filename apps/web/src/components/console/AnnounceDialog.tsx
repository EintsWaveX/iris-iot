/** Umumkan: one line for every Praktikan in the session, and taking the last one away. */
import { useEffect, useRef, useState } from "react";
import { getJson, jamMenit, postJson } from "../../lib/app";
import type { Lang } from "../../lib/language";
import type { Strings } from "./strings";
import { type SesiRunning } from "./types";
import { useSegar } from "../../lib/live/broadcast";
import { BAND } from "./bandStrings";
import Dialog from "../ui/Dialog";

/** Umumkan: one line to every Praktikan's bell, the last one with its time, and a way to clear it. */
export default function AnnounceDialog({
    t,
    lang,
    sesi,
    open,
    draft,
    onClose,
    onSent,
}: {
    t: Strings;
    lang: Lang;
    sesi: SesiRunning;
    open: boolean;
    draft?: string;
    onClose: () => void;
    onSent: () => void;
}) {
    const b = BAND[lang];
    const [pesan, setPesan] = useState("");
    // The hint last put in the box: untouched, it gives way to the next one; what someone typed stays.
    const usulan = useRef("");
    const [last, setLast] = useState<{ pesan: string; pada: string } | null>(null);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        if (!open) return;
        const lama = usulan.current;
        usulan.current = draft ?? "";
        setPesan((x) => (!x.trim() || x === lama ? (draft ?? "") : x));
    }, [open, draft]);
    // Another Asisten's announcement shows here too.
    const segar = useSegar(["sesi"]);
    useEffect(() => {
        if (!open) return;
        getJson<{
            ok: boolean;
            sesi: { pengumuman: string | null; pengumumanPada: string | null } | null;
        }>("/api/session/now")
            .then((d) => {
                if (!d.ok) return;
                setLast(
                    d.sesi?.pengumuman && d.sesi.pengumumanPada
                        ? { pesan: d.sesi.pengumuman, pada: d.sesi.pengumumanPada }
                        : null,
                );
            })
            .catch(() => {});
    }, [open, sesi.id, segar]);

    async function kirim(text: string) {
        if (busy) return;
        setBusy(true);
        try {
            const r = await postJson<{ ok: boolean }>("/api/session/siarkan", { pesan: text });
            if (!r.ok) throw new Error();
            window.Toast?.show(text ? t.annSent : t.annCleared, "ok");
            setLast(text ? { pesan: text, pada: new Date().toISOString() } : null);
            setPesan("");
            onSent();
            onClose();
        } catch {
            window.Toast?.show(t.fail, "danger");
        } finally {
            setBusy(false);
        }
    }

    return (
        <Dialog
            open={open}
            onClose={onClose}
            title={b.annTitle}
            sub={b.annSub}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn" onClick={onClose}>
                        {b.batal}
                    </button>
                    <button type="submit" form="ann-form" className="btn btn--primary" disabled={busy || !pesan.trim()}>
                        {t.annSend}
                    </button>
                </>
            }
        >
            <form
                id="ann-form"
                className="ann"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (pesan.trim()) void kirim(pesan.trim());
                }}
            >
                <textarea
                    aria-label={b.annIsi}
                    maxLength={200}
                    value={pesan}
                    placeholder={t.annPh}
                    onChange={(e) => setPesan(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && pesan.trim()) {
                            e.preventDefault();
                            void kirim(pesan.trim());
                        }
                    }}
                />
                <p className="ann__foot">
                    <span>{b.annKey}</span>
                    <span className="mono">{t.annCount(pesan.length)}</span>
                </p>
                <p className="m-0 grid gap-1">
                    <span className="lbl">{t.annPreview}</span>
                    <span className="ann__bell">{pesan.trim() || t.annEmpty}</span>
                </p>
            </form>
            {last && (
                <div className="ann__last">
                    <span className="small">{b.annLast(jamMenit(last.pada, lang))}</span>
                    <p>{last.pesan}</p>
                    <button
                        type="button"
                        className="btn btn--small btn--text-danger"
                        disabled={busy}
                        onClick={() => void kirim("")}
                    >
                        {b.annClear}
                    </button>
                </div>
            )}
        </Dialog>
    );
}

/* ----------------------------------------------------------------- access */
