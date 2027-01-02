/** One module's TP window: when it opens and closes, in WIB. POST /api/tp/jendela; removing it goes back to the semester's pattern. */
import { useState } from "react";
import { postJson } from "../../lib/app";
import { hariIniWib } from "../../lib/schedule/timetable";
import type { Lang } from "../../lib/language";
import { isianWib, jendelaBerikut, type PolaJendela } from "../../lib/tp/tp";
import Dialog from "../ui/Dialog";
import type { JendelaInfo } from "./shared";
import { TPS } from "./tpStrings";
import DateInput from "../ui/DateInput";

/** <input type="datetime-local"> holds a WIB wall time. */
const bagian = (v: string) => ({ tanggal: v.slice(0, 10), jam: v.slice(11, 16) });

export default function JendelaDialog({
    lang,
    modul,
    j,
    pola,
    onClose,
    onSaved,
}: {
    lang: Lang;
    modul: number;
    j: JendelaInfo | null;
    pola: PolaJendela;
    onClose: () => void;
    onSaved: () => void;
}) {
    const t = TPS[lang];
    const [awal] = useState(() => j ?? jendelaBerikut(pola, hariIniWib()));
    const [buka, setBuka] = useState(() => isianWib(awal.buka));
    const [tutup, setTutup] = useState(() => isianWib(awal.tutup));
    const [busy, setBusy] = useState(false);
    const kirim = async (body: Record<string, unknown>) => {
        setBusy(true);
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/tp/jendela", {
            modul,
            ...body,
        }).catch(() => ({ ok: false, kode: "" }));
        setBusy(false);
        if (!r.ok) return window.Toast?.show(r.kode === "format_salah" ? t.jendelaSalah : t.gagal, "warn");
        window.Toast?.show(t.jendelaDisimpan, "ok");
        onClose();
        onSaved();
    };
    return (
        <Dialog
            open
            onClose={onClose}
            title={t.jendelaJudul(modul)}
            sub={t.jendelaDesc}
            lang={lang}
            actions={
                <>
                    {j?.sumber === "iris" && (
                        <button
                            type="button"
                            className="btn dlg__left"
                            disabled={busy}
                            onClick={() => void kirim({ hapus: true })}
                        >
                            {t.hapusJendela}
                        </button>
                    )}
                    <button type="button" className="btn" onClick={onClose}>
                        {t.batal}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={busy || !buka || !tutup}
                        aria-busy={busy || undefined}
                        onClick={() => void kirim({ buka: bagian(buka), tutup: bagian(tutup) })}
                    >
                        {t.simpan}
                    </button>
                </>
            }
        >
            <label className="fld">
                <span>{t.dibuka}</span>
                <DateInput type="datetime-local" value={buka} onChange={setBuka} />
            </label>
            <label className="fld">
                <span>{t.ditutup}</span>
                <DateInput type="datetime-local" value={tutup} onChange={setTutup} />
            </label>
            <p className="small">{t.jendelaHint}</p>
        </Dialog>
    );
}
