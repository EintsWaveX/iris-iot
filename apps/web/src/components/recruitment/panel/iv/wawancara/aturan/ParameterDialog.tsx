/** One scoring parameter: its name, what to look at, an example conclusion and its weight. */
import { useState } from "react";
import { TrashIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../../lib/language";
import {
    hapusParameter,
    idBaru,
    type IvParam,
    type IvTemplate,
} from "../../../../../../lib/recruitment/interview/interview";
import Confirm from "../../../../../ui/Confirm";
import Field from "../../../../../ui/Field";
import { bilang } from "../../../jadwal/bantu";
import SetelanDialog from "../../../SetelanDialog";
import { bi } from "../../ivStrings";
import { TP } from "../../templateStrings";
import DwiBahasa from "../DwiBahasa";
import { sama, tahapDari, ubahForm } from "../form";
import { FK } from "../formKata";
import NumberRow from "../../../../../ui/NumberRow";

const KOSONG = { id: "", en: "" };

export default function ParameterDialog({
    lang,
    t: f,
    param,
    segar,
    tutup,
}: {
    lang: Lang;
    t: IvTemplate;
    /** null: a new one */ param: IvParam | null;
    segar(): void;
    tutup(): void;
}) {
    const t = FK[lang],
        a = f.ajar ? { ...t.atur, ...t.baris } : t.atur,
        p = TP[lang],
        ajar = f.ajar;
    const [awal] = useState<IvParam>(
        () =>
            structuredClone(param) ?? {
                key: "",
                label: KOSONG,
                ind: [],
                eg: KOSONG,
                min: f.params[0].min,
                max: f.params[0].max,
                weight: ajar ? 1 : 10,
                ...(ajar && { g: ajar.rubrik[0]?.key }),
            },
    );
    const [isi, setIsi] = useState(awal),
        [tanya, setTanya] = useState(false),
        [sibuk, setSibuk] = useState(false);
    const set = (x: Partial<IvParam>) => setIsi((y) => ({ ...y, ...x }));
    const lain = f.params.filter((x) => x.key !== awal.key),
        porsi = Math.round((100 * isi.weight) / (isi.weight + lain.reduce((n, x) => n + x.weight, 0)));
    const selesai = (r: "ok" | "basi" | "gagal") => {
        if (r === "ok") {
            segar();
            bilang(t.disimpan);
        }
        return r === "ok" || (r === "basi" ? t.basi : false);
    };
    async function kirim() {
        if (!isi.label.id.trim() || !isi.label.en.trim() || isi.ind.some((x) => !x.id.trim() || !x.en.trim()))
            return t.dua;
        if (!isi.eg.id.trim() !== !isi.eg.en.trim()) return a.contohDua;
        const { example: _contoh, ...satu } = { ...isi, eg: isi.eg.id.trim() ? isi.eg : KOSONG };
        void _contoh;
        return selesai(
            await ubahForm(tahapDari(f), (k) => {
                if (!param)
                    return {
                        ...k,
                        params: [
                            ...k.params,
                            {
                                ...satu,
                                key: idBaru(
                                    "p",
                                    k.params.map((x) => x.key),
                                ),
                            },
                        ],
                    };
                return sama(
                    k.params.find((x) => x.key === param.key),
                    awal,
                )
                    ? { ...k, params: k.params.map((x) => (x.key === param.key ? satu : x)) }
                    : null;
            }),
        );
    }
    async function hapus() {
        setSibuk(true);
        const r = selesai(
            await ubahForm(tahapDari(f), (k) =>
                sama(
                    k.params.find((x) => x.key === awal.key),
                    awal,
                )
                    ? hapusParameter(k, awal.key)
                    : null,
            ),
        );
        setSibuk(false);
        if (r === true) return tutup();
        setTanya(false);
        bilang(r || t.gagal, "danger");
    }
    return (
        <>
            <SetelanDialog
                lang={lang}
                title={param ? a.parUbah : a.parBaru}
                sub={a.parSub}
                size="wide"
                kotor={!sama(isi, awal)}
                selalu={!param}
                kirim={kirim}
                onClose={tutup}
            >
                <div className="pan-soaliv">
                    <Field label={p.params.name}>
                        <input
                            maxLength={80}
                            value={isi.label.id}
                            onChange={(e) => set({ label: { ...isi.label, id: e.target.value } })}
                        />
                    </Field>
                    <Field label={t.inggris(p.params.name)}>
                        <input
                            maxLength={80}
                            value={isi.label.en}
                            onChange={(e) => set({ label: { ...isi.label, en: e.target.value } })}
                        />
                    </Field>
                    {ajar ? (
                        <Field label={p.q.group}>
                            <select value={isi.g} onChange={(e) => set({ g: e.target.value })}>
                                {ajar.rubrik.map((x) => (
                                    <option key={x.key} value={x.key}>
                                        {bi(x.label, lang)}
                                    </option>
                                ))}
                            </select>
                        </Field>
                    ) : (
                        <>
                            <NumberRow
                                lang={lang}
                                name={a.bobot}
                                hint={p.wb.weights.share(porsi)}
                                value={isi.weight}
                                min={1}
                                max={100}
                                onChange={(weight) => set({ weight })}
                            />
                            <div className="fld col-span-full">
                                <span>{a.indikator}</span>
                                <DwiBahasa
                                    lang={lang}
                                    nama={a.indikator}
                                    nilai={isi.ind}
                                    ubah={(ind) => set({ ind })}
                                    baru={() => KOSONG}
                                    tambah={a.indTambah}
                                    panjang={120}
                                    maks={12}
                                />
                            </div>
                            <Field label={a.contoh} hint={a.contohIsi}>
                                <textarea
                                    rows={2}
                                    maxLength={240}
                                    value={isi.eg.id}
                                    onChange={(e) => set({ eg: { ...isi.eg, id: e.target.value } })}
                                />
                            </Field>
                            <Field label={t.inggris(a.contoh)}>
                                <textarea
                                    rows={2}
                                    maxLength={240}
                                    value={isi.eg.en}
                                    onChange={(e) => set({ eg: { ...isi.eg, en: e.target.value } })}
                                />
                            </Field>
                        </>
                    )}
                    {param && lain.length > 0 && (
                        <button type="button" className="btn btn--text-danger" onClick={() => setTanya(true)}>
                            <TrashIcon aria-hidden="true" />
                            {a.parHapus}
                        </button>
                    )}
                </div>
            </SetelanDialog>
            {tanya && (
                <Confirm
                    lang={lang}
                    danger
                    busy={sibuk}
                    title={a.parHapusTanya(bi(awal.label, lang))}
                    body={a.parHapusIsi(
                        ajar ? 0 : f.questions.filter((q) => q.p === awal.key).length,
                        bi(lain[0].label, lang),
                    )}
                    no={t.batal}
                    yes={t.hapus}
                    onNo={() => setTanya(false)}
                    onYes={() => void hapus()}
                />
            )}
        </>
    );
}
