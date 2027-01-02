/** The rules of Plotting: what a new room starts from, until when a CaAs may ask for another one, and when a Susulan answer is due. */
import { useState } from "react";
import type { Lang } from "../../../../lib/language";
import { isFail, ubahSetelan } from "../../../../lib/recruitment/client";
import { PLOTTING_BATAS, PLOTTING_DEFAULT, type PlottingSetting } from "../../../../lib/recruitment/slots";
import Field from "../../../ui/Field";
import SetelanDialog from "../SetelanDialog";
import { bilang } from "./bantu";
import { PL } from "./plotStrings";
import NumberRow from "../../../ui/NumberRow";
import DateInput from "../../../ui/DateInput";

const sama = (a: PlottingSetting, b: PlottingSetting) =>
    (Object.keys(PLOTTING_DEFAULT) as (keyof PlottingSetting)[]).every((k) => a[k] === b[k]);

/** `value` is what was saved when it opened: a colleague's save meanwhile does not move the numbers under the hand. */
export default function PlotSettings({
    lang,
    value,
    onClose,
    onSaved,
}: {
    lang: Lang;
    value: PlottingSetting;
    onClose(): void;
    onSaved(): void;
}) {
    const t = PL[lang],
        a = t.aturan;
    const [awal] = useState(value);
    const [isi, setIsi] = useState(awal);
    const angka = (key: keyof typeof PLOTTING_BATAS, nama: string, bantu?: string, fmt?: (n: number) => string) => (
        <NumberRow
            lang={lang}
            name={nama}
            hint={bantu}
            value={isi[key]}
            min={PLOTTING_BATAS[key][0]}
            max={PLOTTING_BATAS[key][1]}
            fmt={fmt}
            onChange={(n) => setIsi((x) => ({ ...x, [key]: n }))}
        />
    );
    const jam = (key: "mulai" | "selesai", nama: string) => (
        <Field label={nama}>
            <DateInput type="time" value={isi[key]} onChange={(v) => setIsi((x) => ({ ...x, [key]: v }))} />
        </Field>
    );
    const h = (n: number) => `H-${n}`;
    async function kirim() {
        if (!isi.mulai || isi.selesai <= isi.mulai) return t.ruang.jamSalah;
        // Only what was changed here goes over the newest value.
        const beda = Object.fromEntries(Object.entries(isi).filter(([k, v]) => v !== awal[k as keyof PlottingSetting]));
        if (isFail(await ubahSetelan("plotting", (kini) => ({ ...PLOTTING_DEFAULT, ...kini, ...beda })))) return false;
        bilang(a.saved);
        onSaved();
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={a.title}
            sub={a.sub}
            kotor={!sama(isi, awal)}
            bawaan={sama(isi, PLOTTING_DEFAULT)}
            onBawaan={() => setIsi(PLOTTING_DEFAULT)}
            kirim={kirim}
            onClose={onClose}
        >
            <div className="pan-atur">
                <h3>{a.baru}</h3>
                <div className="grid grid-cols-2 gap-3 items-start">
                    {jam("mulai", t.ruang.mulai)}
                    {jam("selesai", t.ruang.selesai)}
                </div>
                <div className="pan-angka">
                    {angka("kursi", a.kursi)}
                    {angka("kursiSusulan", a.kursiSusulan)}
                </div>
                <h3>{a.pindah}</h3>
                <div className="pan-angka">
                    {angka("ubahHari", a.ubahHari, a.ubahHint, h)}
                    {angka("alasanMin", a.alasan, undefined, (n) => `${n} ${a.karakter}`)}
                </div>
                <h3>{a.jawab}</h3>
                <div className="pan-angka">
                    {angka("susulanHari", a.hari, a.jawabHint, h)}
                    {angka("susulanJam", a.jam, undefined, (n) => `${String(n).padStart(2, "0")}:00`)}
                </div>
            </div>
        </SetelanDialog>
    );
}
