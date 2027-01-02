/** Pengaturan Jadwal: how early a session may start, the bounds a slot's own asisten stay inside, and when a silent board counts as stopped. */
import { useState } from "react";
import { postJson } from "../../lib/app";
import { useTahanPergi } from "../../lib/unsaved";
import type { Lang } from "../../lib/language";
import { JENDELA_MAX, JENDELA_MIN, SILENCE_MAX } from "../../lib/session/start-rules";
import Dialog from "../ui/Dialog";
import { J, pesanJ } from "./strings";
import type { PengaturanJendela } from "./types";
import BelumDisimpan from "./BelumDisimpan";
import { JS } from "./jadwalStrings";
import NumberRow from "../ui/NumberRow";

export default function Setelan({
    lang,
    jendela,
    onClose,
    onUbah,
}: {
    lang: Lang;
    jendela: PengaturanJendela;
    onClose: () => void;
    onUbah: () => void;
}) {
    const t = J[lang];
    const v = JS[lang].set;
    const [d, setD] = useState(jendela);
    const [busy, setBusy] = useState(false);
    const [tanya, setTanya] = useState(false);
    const kotor = JSON.stringify(d) !== JSON.stringify(jendela);
    useTahanPergi(kotor);
    /** Leaves only when nothing is unsaved; otherwise it asks. */
    const tahan = () => {
        if (kotor) setTanya(true);
        return kotor;
    };
    async function simpan() {
        setBusy(true);
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/penugasan", {
            aksi: "pengaturan",
            ...d,
        }).catch((e: { kode?: string }) => ({ ok: false, kode: e.kode }));
        setBusy(false);
        setTanya(false);
        if (!r.ok) return window.Toast?.show(pesanJ(t, r.kode), "danger");
        window.Toast?.show(t.setSaved, "ok");
        onUbah();
        onClose();
    }
    const baris = [
        ["default", t.setDefault, t.setDefaultHint, d.min, d.max],
        ["min", v.min, v.untuk, JENDELA_MIN, d.default],
        ["max", v.max, v.untuk, d.default, JENDELA_MAX],
    ] as const;
    return (
        <>
            <Dialog
                open
                onClose={onClose}
                tahan={tahan}
                title={t.setTitle}
                lang={lang}
                actions={
                    <>
                        <button type="button" className="btn" onClick={() => tahan() || onClose()}>
                            {t.cancel}
                        </button>
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={busy || !kotor}
                            aria-busy={busy || undefined}
                            onClick={() => void simpan()}
                        >
                            {t.save}
                        </button>
                    </>
                }
            >
                {baris.map(([k, nama, ket, min, max]) => (
                    <NumberRow
                        key={k}
                        lang={lang}
                        name={nama}
                        hint={ket}
                        value={d[k]}
                        min={min}
                        max={max}
                        step={5}
                        fmt={t.minutes}
                        onChange={(n) => setD({ ...d, [k]: n })}
                    />
                ))}
                <p className="small">{t.setHint}</p>
                <NumberRow
                    lang={lang}
                    name={v.silence}
                    hint={v.silenceHint}
                    value={d.silence}
                    min={1}
                    max={SILENCE_MAX}
                    fmt={t.minutes}
                    onChange={(silence) => setD({ ...d, silence })}
                />
            </Dialog>
            {tanya && (
                <BelumDisimpan
                    lang={lang}
                    body={t.unsavedBody(t.setTitle)}
                    busy={busy}
                    onStay={() => setTanya(false)}
                    onDiscard={onClose}
                    onSave={() => void simpan()}
                />
            )}
        </>
    );
}
