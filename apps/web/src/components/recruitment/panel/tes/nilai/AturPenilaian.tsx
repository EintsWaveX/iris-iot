/** The rules of Penilaian: when a question asks for a second look at its key, and how long a silent judge is waited for. */
import { useState } from "react";
import type { Lang } from "../../../../../lib/language";
import { isFail, ubahSetelan } from "../../../../../lib/recruitment/client";
import { PENILAIAN_BATAS, PENILAIAN_DEFAULT, type PenilaianSetting } from "../../../../../lib/recruitment/exam/marking";
import SetelanDialog from "../../SetelanDialog";
import { PN } from "../penilaian/penilaianStrings";
import NumberRow from "../../../../ui/NumberRow";

const KUNCI = Object.keys(PENILAIAN_DEFAULT) as (keyof PenilaianSetting)[];

/** `value` is what was saved when it opened: a colleague's save meanwhile does not move the numbers under the hand. */
export default function AturPenilaian({
    lang,
    value,
    onClose,
    onSaved,
}: {
    lang: Lang;
    value: PenilaianSetting;
    onClose(): void;
    onSaved(): void;
}) {
    const a = PN[lang].aturan;
    const [awal] = useState(value);
    const [isi, setIsi] = useState(awal);
    const beda = KUNCI.filter((k) => isi[k] !== awal[k]);
    const angka = (k: keyof PenilaianSetting, nama: string, fmt: (n: number) => string, step = 1) => {
        const [min, max] = PENILAIAN_BATAS[k];
        return (
            <NumberRow
                lang={lang}
                name={nama}
                value={isi[k]}
                min={min}
                max={max}
                step={step}
                fmt={fmt}
                onChange={(n) => setIsi((x) => ({ ...x, [k]: n }))}
            />
        );
    };
    async function kirim() {
        if (
            isFail(
                await ubahSetelan("penilaian", (kini) => ({
                    ...PENILAIAN_DEFAULT,
                    ...kini,
                    ...Object.fromEntries(beda.map((k) => [k, isi[k]])),
                })),
            )
        )
            return false;
        window.Toast?.show(a.disimpan, "ok");
        onSaved();
        return true;
    }
    return (
        <SetelanDialog
            size="wide"
            lang={lang}
            title={a.judul}
            kotor={beda.length > 0}
            bawaan={KUNCI.every((k) => isi[k] === PENILAIAN_DEFAULT[k])}
            onBawaan={() => setIsi(PENILAIAN_DEFAULT)}
            kirim={kirim}
            onClose={onClose}
        >
            <div className="pan-atur">
                <h3>{a.kunci}</h3>
                <div className="pan-angka">
                    {angka("cekPersen", a.persen, (n) => `${n}%`, 5)}
                    {angka("cekOrang", a.orang, a.orangSatuan)}
                </div>
                <h3>{a.judge}</h3>
                <div className="pan-angka">
                    {angka("judgeDiam", a.diam, a.detik, 30)}
                    {angka("judgeTutup", a.tutup, a.menit, 5)}
                </div>
            </div>
        </SetelanDialog>
    );
}
