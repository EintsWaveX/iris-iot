/** What a group has to hand in: the parts, their file types and sizes. */
import { useState } from "react";
import { PlusIcon, TrashIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import { isFail, ubahSetelan } from "../../../../lib/recruitment/client";
import {
    TUBES_DEFAULT,
    TUBES_MAX_MB,
    type TubesPart,
    type TubesSetting,
} from "../../../../lib/recruitment/tubes/tubes";
import type { TubesBoard } from "../../../../lib/recruitment/tubes/api";
import Field from "../../../ui/Field";
import { sama } from "../iv/wawancara/form";
import SetelanDialog from "../SetelanDialog";
import { pesanTb } from "./bantu";
import { TB } from "./tubesKata";
import Switch from "../../../ui/Switch";
import NumberRow from "../../../ui/NumberRow";

export const namaBagian = (p: TubesPart, lang: Lang) => p.label[lang === "id" ? "id" : "en"];

const BASI = new Error("basi"),
    MAKS = 6;
type Isian = Omit<TubesPart, "ext"> & { ext: string };
const keIsian = (p: TubesPart): Isian => ({ ...p, ext: p.ext.join(", ") });
/** "pdf, .DOCX" as the file types it means */
const jenis = (x: string) => [
    ...new Set(
        x
            .split(",")
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean)
            .map((e) => (e.startsWith(".") ? e : `.${e}`)),
    ),
];
const jenisSalah = (x: string) => {
    const e = jenis(x);
    return !e.length || e.length > 6 || e.some((y) => !/^\.[a-z0-9]{1,6}$/.test(y));
};
const keBagian = (p: Isian): TubesPart => ({
    ...p,
    label: { id: p.label.id.trim(), en: p.label.en.trim() },
    ext: jenis(p.ext),
});

export default function BagianDialog({
    lang,
    b,
    refresh,
    tutup,
}: {
    lang: Lang;
    b: TubesBoard;
    refresh(): void;
    tutup(): void;
}) {
    const w = TB[lang],
        t = w.isi;
    const [awal] = useState(b.setting.parts),
        [v, setV] = useState(() => awal.map(keIsian)),
        [periksa, setPeriksa] = useState(false);
    const set = (key: string, isi: Partial<Isian>) => setV((x) => x.map((p) => (p.key === key ? { ...p, ...isi } : p)));
    const bagian = v.map(keBagian),
        kirimnya = (key: string) => b.teams.filter((x) => x.files.some((f) => f.part === key)).length;
    function tambah() {
        // The lowest number nobody uses, also not among the parts that groups already sent files for.
        const dipakai = new Set(
            [...awal, ...v].map((p) => p.key).concat(b.teams.flatMap((x) => x.files.map((f) => f.part))),
        );
        let i = 1;
        while (dipakai.has(`bagian${i}`)) i++;
        setV([
            ...v,
            {
                key: `bagian${i}`,
                label: { id: "", en: "" },
                ext: ".pdf",
                mb: 10,
                required: false,
                link: false,
            },
        ]);
    }
    async function simpan() {
        setPeriksa(true);
        if (v.some((p) => !p.label.id.trim() || !p.label.en.trim() || jenisSalah(p.ext))) return t.periksa;
        try {
            const r = await ubahSetelan("tim", (kini) => {
                const s: TubesSetting = { ...TUBES_DEFAULT, ...kini };
                if (!sama(s.parts, awal)) throw BASI;
                return { ...s, parts: bagian };
            });
            refresh();
            return isFail(r) ? pesanTb(r.kode, lang) : true;
        } catch (e) {
            if (e !== BASI) throw e;
            refresh();
            return w.galat.berubah!;
        }
    }
    return (
        <SetelanDialog
            lang={lang}
            title={w.kumpul.atur}
            sub={t.sub(TUBES_MAX_MB)}
            size="wide"
            kotor={!sama(bagian, awal)}
            bawaan={sama(bagian, TUBES_DEFAULT.parts)}
            onBawaan={() => setV(TUBES_DEFAULT.parts.map(keIsian))}
            kirim={simpan}
            onClose={tutup}
        >
            {v.map((p) => {
                const nama =
                        (awal.find((x) => x.key === p.key) && namaBagian(keBagian(p), lang)) || p.label.id || p.key,
                    n = kirimnya(p.key);
                return (
                    <section key={p.key} className="pan-tbbagian" aria-label={nama}>
                        <Field
                            label={t.namaId}
                            error={periksa && !(p.label.id.trim() && p.label.en.trim()) ? t.isiNama : undefined}
                        >
                            <input
                                value={p.label.id}
                                maxLength={60}
                                onChange={(e) => set(p.key, { label: { ...p.label, id: e.target.value } })}
                            />
                        </Field>
                        <Field label={t.namaEn}>
                            <input
                                value={p.label.en}
                                maxLength={60}
                                onChange={(e) => set(p.key, { label: { ...p.label, en: e.target.value } })}
                            />
                        </Field>
                        <Field label={t.jenis} error={periksa && jenisSalah(p.ext) ? t.isiJenis : undefined}>
                            <input value={p.ext} onChange={(e) => set(p.key, { ext: e.target.value })} />
                        </Field>
                        <NumberRow
                            lang={lang}
                            name={t.batas}
                            value={p.mb}
                            min={1}
                            max={TUBES_MAX_MB}
                            unit="MB"
                            onChange={(mb) => set(p.key, { mb })}
                        />
                        <div className="acts">
                            <Switch checked={p.required} onChange={(on) => set(p.key, { required: on })}>
                                {t.wajib}
                            </Switch>
                            <Switch checked={p.link} onChange={(on) => set(p.key, { link: on })}>
                                {t.link}
                            </Switch>
                            {v.length > 1 && (
                                <button
                                    type="button"
                                    className="icon-btn icon-btn--sm"
                                    aria-label={t.hapus(nama)}
                                    title={t.hapus(nama)}
                                    onClick={() => setV(v.filter((x) => x.key !== p.key))}
                                >
                                    <TrashIcon aria-hidden="true" />
                                </button>
                            )}
                        </div>
                        {n > 0 && <p className="small">{t.terkirim(n)}</p>}
                    </section>
                );
            })}
            {v.length < MAKS && (
                <button type="button" className="btn pan-tbplus" onClick={tambah}>
                    <PlusIcon aria-hidden="true" />
                    {t.tambah}
                </button>
            )}
        </SetelanDialog>
    );
}
