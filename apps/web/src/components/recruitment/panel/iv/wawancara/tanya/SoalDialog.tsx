/** One question of the interview, in both languages: what is asked, how long, what it counts for and who gets it. */
import { useState } from "react";
import { TrashIcon } from "@phosphor-icons/react";
import { localeOf } from "../../../../../../lib/app";
import type { Lang } from "../../../../../../lib/language";
import {
    idBaru,
    IV_ONLY,
    IV_PRIOS,
    setReveal,
    sortByGroups,
    type IvOnly,
    type IvPrio,
    type IvQuestion,
    type IvTemplate,
} from "../../../../../../lib/recruitment/interview/interview";
import Field from "../../../../../ui/Field";
import { bilang } from "../../../jadwal/bantu";
import SetelanDialog from "../../../SetelanDialog";
import { bi } from "../../ivStrings";
import { TP } from "../../templateStrings";
import { sama, tahapDari, ubahForm } from "../form";
import { FK } from "../formKata";
import Switch from "../../../../../ui/Switch";
import NumberRow from "../../../../../ui/NumberRow";

export const muncul = (lang: Lang): Record<IvOnly, string> => ({
    fm: TP[lang].q.fm,
    lab: TP[lang].q.lab,
    a24: TP[lang].wb.a24,
    te: TP[lang].wb.te,
});
const KOSONG = { id: "", en: "" };

export default function SoalDialog({
    lang,
    t: f,
    q,
    g,
    segar,
    tutup,
    dihapus,
}: {
    lang: Lang;
    t: IvTemplate;
    /** null: a new one, in group `g` */ q: IvQuestion | null;
    g: string;
    segar(): void;
    tutup(): void;
    dihapus(q: IvQuestion, di: number): void;
}) {
    const t = FK[lang],
        a = t.tanya,
        p = TP[lang].q,
        w = TP[lang].wb,
        ajar = !!f.ajar;
    const [awal] = useState<IvQuestion>(
        () =>
            structuredClone(q) ?? {
                id: "",
                g,
                m: ajar ? 0 : 2,
                p: f.params[0].key,
                t: KOSONG,
                h: null,
                only: null,
            },
    );
    const [isi, setIsi] = useState(awal),
        [sibuk, setSibuk] = useState(false),
        [galat, setGalat] = useState("");
    const set = (x: Partial<IvQuestion>) => setIsi((y) => ({ ...y, ...x }));
    const h = isi.h ?? KOSONG;

    async function kirim() {
        setGalat("");
        if (!isi.t.id.trim() || !isi.t.en.trim()) return t.dua;
        if (!h.id.trim() !== !h.en.trim()) return a.petunjukDua;
        const satu: IvQuestion = { ...isi, h: h.id.trim() ? h : null };
        const r = await ubahForm(tahapDari(f), (k) => {
            if (!k.groups.some((x) => x.key === satu.g) || !k.params.some((x) => x.key === satu.p)) return null;
            if (
                q &&
                !sama(
                    k.questions.find((x) => x.id === q.id),
                    awal,
                )
            )
                return null;
            const id =
                    q?.id ??
                    idBaru(
                        "q",
                        k.questions.map((x) => x.id),
                    ),
                jadi = { ...satu, id };
            // Into another group: at its end. In its own: where it was.
            const n = sortByGroups({
                ...k,
                questions:
                    q && satu.g === awal.g
                        ? k.questions.map((x) => (x.id === id ? jadi : x))
                        : [...k.questions.filter((x) => x.id !== id), jadi],
            });
            return jadi.reveal ? setReveal(n, id, true) : n;
        });
        if (r === "ok") {
            segar();
            bilang(t.disimpan);
        }
        return r === "ok" || (r === "basi" ? t.basi : false);
    }
    async function hapus() {
        setSibuk(true);
        let di = 0;
        const r = await ubahForm(tahapDari(f), (k) => {
            di = k.questions.findIndex((x) => x.id === awal.id);
            return sama(k.questions[di], awal)
                ? { ...k, questions: k.questions.filter((x) => x.id !== awal.id) }
                : null;
        });
        setSibuk(false);
        if (r !== "ok") return setGalat(r === "basi" ? t.basi : t.gagal);
        dihapus(awal, di);
    }

    return (
        <SetelanDialog
            lang={lang}
            title={q ? a.ubah : a.baru}
            sub={ajar ? t.baris.parSub : a.sub}
            size="wide"
            kotor={!sama(isi, awal)}
            selalu={!q}
            kirim={kirim}
            onClose={tutup}
        >
            <div className="pan-soaliv">
                <Field label={p.text}>
                    <textarea
                        rows={3}
                        maxLength={ajar ? 600 : 300}
                        value={isi.t.id}
                        onChange={(e) => set({ t: { ...isi.t, id: e.target.value } })}
                    />
                </Field>
                <Field label={t.inggris(p.text)}>
                    <textarea
                        rows={3}
                        maxLength={ajar ? 600 : 300}
                        value={isi.t.en}
                        onChange={(e) => set({ t: { ...isi.t, en: e.target.value } })}
                    />
                </Field>
                <Field label={a.petunjuk}>
                    <textarea
                        rows={2}
                        maxLength={400}
                        placeholder={p.hintPh}
                        value={h.id}
                        onChange={(e) => set({ h: { ...h, id: e.target.value } })}
                    />
                </Field>
                <Field label={t.inggris(a.petunjuk)}>
                    <textarea
                        rows={2}
                        maxLength={400}
                        placeholder={p.hintPh}
                        value={h.en}
                        onChange={(e) => set({ h: { ...h, en: e.target.value } })}
                    />
                </Field>
                <Field label={p.group}>
                    <select value={isi.g} onChange={(e) => set({ g: e.target.value })}>
                        {f.groups.map((x) => (
                            <option key={x.key} value={x.key}>
                                {bi(x.label, lang)}
                            </option>
                        ))}
                    </select>
                </Field>
                {!ajar && (
                    <Field label={p.param}>
                        <select value={isi.p} onChange={(e) => set({ p: e.target.value })}>
                            {f.params.map((x) => (
                                <option key={x.key} value={x.key}>
                                    {bi(x.label, lang)}
                                </option>
                            ))}
                        </select>
                    </Field>
                )}
                <Field label={w.prio}>
                    <select
                        value={isi.prio ?? ""}
                        onChange={(e) => {
                            const { prio: _lama, ...sisa } = isi;
                            void _lama;
                            setIsi(e.target.value ? { ...sisa, prio: e.target.value as IvPrio } : sisa);
                        }}
                    >
                        <option value="">{w.noPrio}</option>
                        {IV_PRIOS.filter((x) => !ajar || x === "lewat").map((x) => (
                            <option key={x} value={x}>
                                {w.prios[x]}
                            </option>
                        ))}
                    </select>
                </Field>
                <Field label={p.shown}>
                    <select
                        value={isi.only ?? ""}
                        onChange={(e) => set({ only: (e.target.value || null) as IvOnly | null })}
                    >
                        <option value="">{p.all}</option>
                        {IV_ONLY.filter((x) => !ajar || x !== "lab").map((x) => (
                            <option key={x} value={x}>
                                {muncul(lang)[x]}
                            </option>
                        ))}
                    </select>
                </Field>
                {!ajar && (
                    <>
                        <NumberRow
                            lang={lang}
                            name={p.minutes}
                            value={isi.m}
                            min={0}
                            max={60}
                            step={0.5}
                            fmt={(n) => n.toLocaleString(localeOf(lang))}
                            onChange={(m) => set({ m })}
                        />
                        <Switch
                            checked={isi.reveal === true}
                            onChange={(on) => {
                                const { reveal: _lama, ...sisa } = isi;
                                void _lama;
                                setIsi(on ? { ...sisa, reveal: true } : sisa);
                            }}
                        >
                            <span>
                                {a.nilaiTes}
                                <small>{a.nilaiTesIsi}</small>
                            </span>
                        </Switch>
                    </>
                )}
                {q && (
                    <button
                        type="button"
                        className="btn btn--text-danger"
                        disabled={sibuk}
                        aria-busy={sibuk || undefined}
                        onClick={() => void hapus()}
                    >
                        <TrashIcon aria-hidden="true" />
                        {a.hapus}
                    </button>
                )}
            </div>
            {galat && (
                <p className="fld__error" role="alert">
                    {galat}
                </p>
            )}
        </SetelanDialog>
    );
}
