/** One gap beside the code: its answer, other spellings, number, answer per group, and its texts in one language at a time. */
import { useEffect, useRef, useState } from "react";
import { XIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import {
    BAHASA_KODE,
    kanonikCelah,
    type BahasaKode,
    type Celah,
    type Masalah,
} from "../../../../lib/module/journal-code";
import Field from "../../../ui/Field";
import Stepper from "../../../ui/Stepper";
import { K } from "../kodeStrings";
import Switch from "../../../ui/Switch";

const LABEL = { id: "ID", en: "EN" } as const;
const BANTUAN = [
    ["bantuan1", "bantuan1Hint"],
    ["bantuan", "bantuanHint"],
    ["bantuan3", "bantuan3Hint"],
] as const;

export default function GapForm({
    lang,
    c,
    total,
    baris,
    bahasa,
    masalah,
    onChange,
    onNomor,
    onHapus,
    onKembali,
    tandai,
}: {
    lang: Lang;
    c: Celah;
    total: number;
    baris: Record<BahasaKode, number | null>;
    bahasa: BahasaKode;
    masalah: Masalah[];
    onChange: (x: Partial<Celah>) => void;
    onNomor: (n: number) => void;
    onHapus: () => void;
    onKembali: () => void;
    /** Marks the selected text as this gap in the file on screen, when it has no place there. */ tandai: () => void;
}) {
    const t = K[lang];
    const [ejaan, setEjaan] = useState("");
    const [teks, setTeks] = useState<Lang>(bahasa);
    const [ke, setKe] = useState(0);
    const kepala = useRef<HTMLButtonElement>(null);
    // Opened from the list, whose row is gone now: the focus comes along. From the code it stays in the code.
    useEffect(() => {
        if (document.activeElement === document.body) kepala.current?.focus();
    }, [c.id]);
    const [kunci, petunjuk] = BANTUAN[ke]!;
    const isoTeks = teks;

    function tambahEjaan() {
        const v = ejaan.trim();
        if (v && !c.juga.includes(v) && v !== c.jawaban) onChange({ juga: [...c.juga, v] });
        setEjaan("");
    }
    return (
        <section className="card gapform" aria-labelledby="gap-h">
            <button type="button" className="linkbtn" ref={kepala} onClick={onKembali}>
                {t.daftar}
            </button>
            <div className="card__head">
                <div>
                    <h2 id="gap-h">{t.celahKe(c.nomor)}</h2>
                    <p className="small">
                        {BAHASA_KODE.map((b) => (baris[b] ? t.diBaris(LABEL[b], baris[b]!) : t.belumDi(LABEL[b])))
                            .join(" · ")
                            .replace(/baris (?=\d)/g, "Baris ")}
                    </p>
                </div>
                <button type="button" className="btn btn--small btn--danger" onClick={onHapus}>
                    {t.hapus}
                </button>
            </div>
            {masalah.length > 0 && (
                <div className="gbanner gbanner--warn">
                    <ul>
                        {masalah.map((m, i) => (
                            <li key={i}>
                                {m.bahasa ? `${LABEL[m.bahasa]}: ` : ""}
                                {t.masalah[m.kode]}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {!c.posisi[bahasa] && (
                <button type="button" className="btn" onMouseDown={(e) => e.preventDefault()} onClick={tandai}>
                    {t.tandaiDi(LABEL[bahasa])}
                </button>
            )}
            <Field label={t.jawaban} hint={t.jawabanHint}>
                <input className="mono" readOnly value={c.jawaban} />
            </Field>
            <Field label={t.ejaanLain} hint={t.jugaHint}>
                <input
                    className="mono"
                    maxLength={200}
                    placeholder={t.jugaPh}
                    value={ejaan}
                    onChange={(e) => setEjaan(e.target.value)}
                    onBlur={tambahEjaan}
                    onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        e.preventDefault();
                        tambahEjaan();
                    }}
                />
            </Field>
            {c.juga.length > 0 && (
                <ul className="juga">
                    {c.juga.map((j) => (
                        <li key={j}>
                            <code>{j}</code>
                            <button
                                type="button"
                                className="icon-btn icon-btn--sm"
                                aria-label={t.hapusEjaan(j)}
                                onClick={() => onChange({ juga: c.juga.filter((x) => x !== j) })}
                            >
                                <XIcon aria-hidden="true" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <b>{t.nomor}</b>
                <Stepper value={c.nomor} min={1} max={total} onChange={onNomor} lang={lang} />
            </div>
            <Switch
                checked={c.perKelompok !== null}
                onChange={(on) =>
                    onChange({
                        perKelompok: on ? `${c.jawaban.replace(/\d+$/, "")}{n}` : null,
                    })
                }
            >
                <span>{t.perKelompok}</span>
            </Switch>
            {c.perKelompok !== null && (
                <Field label={t.perKelompok} hint={`${t.perKelompokHint} ${t.contohKelompok(3, kanonikCelah(c, 3))}`}>
                    <input
                        className="mono"
                        maxLength={200}
                        value={c.perKelompok}
                        onChange={(e) => onChange({ perKelompok: e.target.value })}
                    />
                </Field>
            )}

            <div className="seg" role="group" aria-label={t.teksDalam}>
                {(["id", "en"] as const).map((x) => (
                    <button key={x} type="button" aria-pressed={x === teks} onClick={() => setTeks(x)}>
                        {LABEL[x]}
                    </button>
                ))}
            </div>
            {
                <div className="petunjuk">
                    <Field label={t.petunjuk1} hint={t.petunjukHint}>
                        <input
                            maxLength={300}
                            lang={isoTeks}
                            value={c.petunjuk[teks]}
                            onChange={(e) => onChange({ petunjuk: { ...c.petunjuk, [teks]: e.target.value } })}
                        />
                    </Field>
                </div>
            }
            <div className="seg" role="group" aria-label={t.bantuanJudul}>
                {[0, 1, 2].map((i) => (
                    <button key={i} type="button" aria-pressed={i === ke} onClick={() => setKe(i)}>
                        {t.kali(i + 1)}
                    </button>
                ))}
            </div>
            <Field label={t.bantuanJudul} hint={t[petunjuk]}>
                <textarea
                    rows={3}
                    maxLength={400}
                    lang={isoTeks}
                    value={c[kunci]?.[teks] ?? ""}
                    onChange={(e) => onChange({ [kunci]: { id: "", en: "", ...c[kunci], [teks]: e.target.value } })}
                />
            </Field>
            <Field label={t.kenapa1} hint={t.kenapaHint}>
                <textarea
                    rows={3}
                    maxLength={400}
                    lang={isoTeks}
                    value={c.kenapa[teks] ?? ""}
                    onChange={(e) => onChange({ kenapa: { ...c.kenapa, [teks]: e.target.value } })}
                />
            </Field>
        </section>
    );
}
