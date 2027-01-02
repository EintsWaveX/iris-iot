/** Kelola TP › Pengaturan: the numbers of the Module 4 quiz (lib/quiz/rules.ts). Every Asisten reads them, the TP right changes them. */
import { useState } from "react";
import { ATURAN_BAWAAN, BATAS_ATURAN, type AngkaAturan, type AturanKuis } from "../../lib/quiz/rules";
import type { IsiBank } from "../../lib/quiz/question-bank";
import { TIPE_SOAL } from "../../lib/quiz/types";
import { localeOf, postJson } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { TPS } from "../tp/tpStrings";
import Dialog from "../ui/Dialog";
import Stepper from "../ui/Stepper";
import { PT } from "./pengaturanStrings";
import Switch from "../ui/Switch";

export default function KuisAturan({
    lang,
    kuis,
    isi,
    boleh,
    onDone,
}: {
    lang: Lang;
    kuis: AturanKuis;
    isi: IsiBank;
    boleh: boolean;
    onDone: () => void;
}) {
    const t = PT[lang].kuis;
    const [ubah, setUbah] = useState(false);
    return (
        <section className="card ktp18__kuis" aria-labelledby="ktp-kuis">
            <h2 id="ktp-kuis">{t.judul}</h2>
            <p className="ktp18__big">
                {t.ringkas(kuis.jumlah, kuis.detik, kuis.sumber === "semua" ? t.semua : t.tipe(kuis.sumber), kuis.acak)}
            </p>
            <p className="small">{t.hint}</p>
            {boleh && (
                <button type="button" className="btn" onClick={() => setUbah(true)}>
                    {t.ubah}
                </button>
            )}
            {ubah && <Isi lang={lang} kuis={kuis} isi={isi} onClose={() => setUbah(false)} onDone={onDone} />}
        </section>
    );
}

function Isi({
    lang,
    kuis,
    isi,
    onClose,
    onDone,
}: {
    lang: Lang;
    kuis: AturanKuis;
    isi: IsiBank;
    onClose: () => void;
    onDone: () => void;
}) {
    const t = PT[lang].kuis;
    const u = TPS[lang];
    const [awal] = useState(kuis);
    const [a, setA] = useState(kuis);
    const [sibuk, setSibuk] = useState(false);
    // Only what was changed here, so a colleague's number saved meanwhile stays.
    const beda = Object.fromEntries(Object.entries(a).filter(([k, v]) => awal[k as keyof AturanKuis] !== v));
    const kotor = Object.keys(beda).length > 0;

    async function simpan() {
        setSibuk(true);
        const r = await postJson<{ ok: boolean }>("/api/tp/kuis-aturan", { ubah: beda }).catch(() => ({
            ok: false,
        }));
        setSibuk(false);
        window.Toast?.show(r.ok ? t.disimpan : u.gagal, r.ok ? "ok" : "warn");
        if (!r.ok) return;
        onClose();
        onDone();
    }

    const angka = (k: AngkaAturan, batas: { min?: number; max?: number } = {}) => {
        const b = { ...BATAS_ATURAN[k], ...batas };
        return (
            <div className="ktp18__angka" role="group" aria-label={t.label[k]}>
                <span>
                    <b>{t.label[k]}</b>
                    {t.ket[k] && <span className="small">{t.ket[k]}</span>}
                </span>
                <Stepper
                    value={a[k]}
                    min={b.min}
                    max={b.max}
                    step={b.step}
                    fmt={(n) => t.satuan(k, n.toLocaleString(localeOf(lang)))}
                    onChange={(n) => setA({ ...a, [k]: n })}
                    lang={lang}
                />
            </div>
        );
    };

    return (
        <Dialog
            open
            onClose={onClose}
            size="wide"
            title={t.judul}
            sub={t.dialogSub}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn btn--ghost dlg__left" onClick={() => setA(ATURAN_BAWAAN)}>
                        {t.bawaan}
                    </button>
                    <button type="button" className="btn" onClick={onClose}>
                        {u.batal}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={sibuk || !kotor}
                        aria-busy={sibuk || undefined}
                        onClick={() => void simpan()}
                    >
                        {u.simpan}
                    </button>
                </>
            }
        >
            <div className="ktp18__aturan">
                <h3>{t.awalH}</h3>
                <div className="ktp18__angka">
                    <b>{t.sumber}</b>
                    <div className="seg seg--wrap" role="group" aria-label={t.sumber}>
                        {(["semua", ...TIPE_SOAL] as const).map((s) => (
                            <button
                                key={s}
                                type="button"
                                aria-pressed={a.sumber === s}
                                disabled={!isi[s]}
                                onClick={() => setA({ ...a, sumber: s, jumlah: Math.min(a.jumlah, isi[s]) })}
                            >
                                {s === "semua" ? t.semua : s}
                            </button>
                        ))}
                    </div>
                </div>
                {angka("jumlah", { max: isi[a.sumber] })}
                {angka("detik")}
                <Switch checked={a.acak} onChange={(on) => setA({ ...a, acak: on })}>
                    <span>{t.acak}</span>
                </Switch>
                <h3>{t.poinH}</h3>
                {angka("poin", { min: Math.max(BATAS_ATURAN.poin.min, a.poinMin) })}
                {angka("poinMin", { max: a.poin })}
                {angka("bonus")}
                {angka("bonusMaks")}
                <h3>{t.lainH}</h3>
                {angka("taCepat")}
                {angka("hitung")}
                {angka("pemain")}
            </div>
        </Dialog>
    );
}
