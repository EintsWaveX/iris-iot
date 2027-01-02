/** How many examiners a CaAs gets and how many PJ an hour has. */
import { useState } from "react";
import type { Lang } from "../../../../../lib/language";
import { isFail, ubahSetelan } from "../../../../../lib/recruitment/client";
import { IV_DEFAULT } from "../../../../../lib/recruitment/interview/interview";
import type { IvCrewResponse } from "../../../../../lib/recruitment/interview/client";
import { bilang } from "../../jadwal/bantu";
import SetelanDialog from "../../SetelanDialog";
import { WV } from "./wawancaraStrings";
import NumberRow from "../../../../ui/NumberRow";

const KUNCI = ["per", "pjOut", "pjIn"] as const;
type Isi = Record<(typeof KUNCI)[number], number>;
const ambil = (x: Isi): Isi => ({ per: x.per, pjOut: x.pjOut, pjIn: x.pjIn });
const sama = (a: Isi, b: Isi) => KUNCI.every((k) => a[k] === b[k]);

export default function AturanPenguji({
    lang,
    value,
    onClose,
    onSaved,
}: {
    lang: Lang;
    value: IvCrewResponse["template"];
    onClose(): void;
    onSaved(): void;
}) {
    const a = WV[lang].aturan,
        bawaan = ambil(IV_DEFAULT.wawancara);
    const [awal] = useState(() => ambil(value));
    const [isi, setIsi] = useState(awal);
    const baris = (k: keyof Isi, nama: string, bantu: string, min: number, max: number) => (
        <NumberRow
            lang={lang}
            name={nama}
            hint={bantu}
            value={isi[k]}
            min={min}
            max={max}
            onChange={(n) => setIsi((x) => ({ ...x, [k]: n }))}
        />
    );
    async function kirim() {
        const beda = Object.fromEntries(KUNCI.filter((k) => isi[k] !== awal[k]).map((k) => [k, isi[k]]));
        if (isFail(await ubahSetelan("wawancara", (kini) => ({ ...IV_DEFAULT.wawancara, ...kini, ...beda }))))
            return false;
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
            bawaan={sama(isi, bawaan)}
            onBawaan={() => setIsi(bawaan)}
            kirim={kirim}
            onClose={onClose}
        >
            <div className="pan-angka">
                {baris("per", a.per, a.perBantu, 1, 8)}
                {baris("pjOut", a.luar, a.luarBantu, 0, 6)}
                {baris("pjIn", a.dalam, a.dalamBantu, 0, 10)}
            </div>
        </SetelanDialog>
    );
}
