/**
 * One Praktikan's own TP extension (2026-10-21: IRIS keeps it now, the LMS did before): their window reopens until the
 * time set here, and they upload from their module page. POST /api/tp/perpanjang. With `semua`, one extension for every
 * Praktikan on a module (the TP right, Admins): POST /api/tp/perpanjang-semua. Mockup 02's dialog: three quick ends,
 * plus any other time.
 */
import { useEffect, useMemo, useState } from "react";
import { postJson } from "../../lib/app";
import { jamServer } from "../../lib/jam";
import type { Lang } from "../../lib/kelas";
import { isianWib, isoWib } from "../../lib/tp";
import Dialog from "../v2/Dialog";
import { TPS } from "../tp/tpStrings";
import { extensionPresets } from "./derive";
import { PEN } from "./penilaianStrings";

type Pick = "tomorrowNoon" | "tomorrowEnd" | "dayAfterEnd" | "other";
/** <input type="datetime-local"> holds a WIB wall time, as v1's date and time fields did. */
const fromLocal = (v: string) => (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) ? isoWib(v.slice(0, 10), v.slice(11)) : null);

export default function PerpanjangDialog({
    open,
    onOpenChange,
    lang,
    modul,
    nim,
    nama,
    ada,
    semua = false,
    onSaved,
}: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
    lang: Lang;
    modul: number;
    nim: string;
    nama: string;
    /** The extension they have now, if any. */
    ada: { sampai: string; alasan: string | null } | null;
    /** One extension for every Praktikan on the module (the TP right, Admins). */
    semua?: boolean;
    onSaved: () => void;
}) {
    const t = TPS[lang];
    const p = PEN[lang];
    const presets = useMemo(() => extensionPresets(jamServer()), [open]);
    const [pick, setPick] = useState<Pick>("tomorrowNoon");
    const [other, setOther] = useState("");
    const [alasan, setAlasan] = useState("");
    const [busy, setBusy] = useState(false);
    const [pilihModul, setPilihModul] = useState(modul);
    useEffect(() => {
        if (!open) return;
        setPick(ada ? "other" : "tomorrowNoon");
        setOther(isianWib(ada?.sampai ?? presets.tomorrowNoon));
        setAlasan(ada?.alasan ?? "");
        setPilihModul(modul);
    }, [open]);
    const until = pick === "other" ? fromLocal(other) : presets[pick];

    const kirim = async (sampai: string | null) => {
        setBusy(true);
        const r = await postJson<{ ok: boolean; kode?: string; jumlah?: number }>(
            semua ? "/api/tp/perpanjang-semua" : "/api/tp/perpanjang",
            semua ? { modul: pilihModul, sampai, alasan } : { modul, nim, sampai, alasan },
        ).catch(() => ({ ok: false, kode: "", jumlah: 0 }));
        setBusy(false);
        if (!r.ok) return window.Toast?.show(r.kode === "sudah_lewat" ? t.sudahLewat : t.gagal, "warn");
        window.Toast?.show(
            semua ? t.semuaDisimpan(r.jumlah ?? 0) : sampai ? t.perpanjangDisimpan : t.perpanjangDihapus,
            "ok",
        );
        onOpenChange(false);
        onSaved();
    };

    const choices: [Pick, string][] = [
        ["tomorrowNoon", p.tomorrowNoon],
        ["tomorrowEnd", p.tomorrowEnd],
        ["dayAfterEnd", p.dayAfterEnd],
        ["other", p.otherTime],
    ];
    return (
        <Dialog
            open={open}
            onClose={() => onOpenChange(false)}
            title={semua ? t.semuaJudul : t.perpanjangJudul(nama)}
            lang={lang}
            actions={
                <>
                    {ada && (
                        <button
                            type="button"
                            className="btn btn--ghost"
                            disabled={busy}
                            onClick={() => void kirim(null)}
                        >
                            {t.hapusPerpanjang}
                        </button>
                    )}
                    <button type="button" className="btn" onClick={() => onOpenChange(false)}>
                        {t.batal}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={busy || !until}
                        onClick={() => until && void kirim(until)}
                    >
                        {t.simpan}
                    </button>
                </>
            }
        >
            <p className="small">{semua ? t.semuaDesc : t.perpanjangDesc}</p>
            {semua && (
                <div className="fld">
                    <span>{t.semuaModul}</span>
                    <div className="seg" role="group" aria-label={t.semuaModul}>
                        {[1, 2, 3, 4].map((m) => (
                            <button
                                key={m}
                                type="button"
                                aria-pressed={pilihModul === m}
                                onClick={() => setPilihModul(m)}
                            >
                                {t.semuaModul} {m}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            <div className="fld">
                <span>{t.sampaiLabel}</span>
                <div className="seg" role="group" aria-label={t.sampaiLabel}>
                    {choices.map(([v, l]) => (
                        <button key={v} type="button" aria-pressed={pick === v} onClick={() => setPick(v)}>
                            {l}
                        </button>
                    ))}
                </div>
            </div>
            {pick === "other" && (
                <label className="fld">
                    <span>{p.when}</span>
                    <input type="datetime-local" value={other} onChange={(e) => setOther(e.target.value)} />
                </label>
            )}
            <label className="fld">
                <span>{t.alasanLabel}</span>
                <textarea rows={2} maxLength={200} value={alasan} onChange={(e) => setAlasan(e.target.value)} />
            </label>
        </Dialog>
    );
}
