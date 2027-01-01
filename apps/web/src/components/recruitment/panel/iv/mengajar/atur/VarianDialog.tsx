/** What is different in the code of each variant letter: an answer key, kept apart from the form. */
import { useState } from "react";
import type { Lang } from "../../../../../../lib/kelas";
import { isFail, ubahSetelan } from "../../../../../../lib/recruitment/client";
import { VARIAN_MAX, type VarianSetting } from "../../../../../../lib/recruitment/mengajar";
import Field from "../../../../../v2/Field";
import { bilang } from "../../../jadwal/bantu";
import SetelanDialog from "../../../SetelanDialog";
import { FK } from "../../wawancara/formKata";
import { LK } from "../lembar/lembarKata";
import { AK } from "./aturKata";

const BASI = new Error("basi");

export default function VarianDialog({
    lang,
    huruf,
    isi: mula,
    segar,
    tutup,
}: {
    lang: Lang;
    huruf: string;
    isi: VarianSetting["isi"];
    segar(): void;
    tutup(): void;
}) {
    const t = FK[lang],
        a = AK[lang],
        [awal] = useState(mula),
        [isi, setIsi] = useState(mula);
    const beda = [...huruf].filter((h) => (isi[h] ?? "").trim() !== (awal[h] ?? ""));
    async function kirim() {
        try {
            const r = await ubahSetelan("varian", (kini) => {
                const lama = kini?.isi ?? {};
                // Another letter of a colleague stays; the same one is theirs.
                if (beda.some((h) => (lama[h] ?? "") !== (awal[h] ?? ""))) throw BASI;
                return { isi: { ...lama, ...Object.fromEntries(beda.map((h) => [h, isi[h] ?? ""])) } };
            });
            if (isFail(r)) return false;
        } catch (e) {
            if (e === BASI) return t.basi;
            throw e;
        }
        segar();
        bilang(t.disimpan);
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={a.isiVarian}
            sub={a.isiVarianSub}
            size="wide"
            kotor={beda.length > 0}
            kirim={kirim}
            onClose={tutup}
        >
            <div className="pan-soaliv pan-mgkode">
                {[...huruf].map((h) => (
                    <Field key={h} label={`${LK[lang].varian} ${h}`}>
                        <textarea
                            rows={4}
                            maxLength={VARIAN_MAX}
                            spellCheck={false}
                            value={isi[h] ?? ""}
                            onChange={(e) => setIsi({ ...isi, [h]: e.target.value })}
                        />
                    </Field>
                ))}
            </div>
        </SetelanDialog>
    );
}
