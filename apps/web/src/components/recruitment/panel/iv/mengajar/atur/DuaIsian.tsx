/** One text in Indonesian and English, side by side in a `.pan-soaliv`. */
import type { Lang } from "../../../../../../lib/language";
import type { Bi } from "../../../../../../lib/recruitment/interview/interview";
import Field from "../../../../../ui/Field";
import { FK } from "../../wawancara/formKata";

export default function DuaIsian({
    lang,
    label,
    nilai,
    ubah,
    maks,
    baris = 3,
}: {
    lang: Lang;
    label: string;
    nilai: Bi;
    ubah(n: Bi): void;
    maks: number;
    /** 1: a single line */ baris?: number;
}) {
    return (["id", "en"] as const).map((k) => {
        const isi = {
            value: nilai[k],
            maxLength: maks,
            onChange: (e: { target: { value: string } }) => ubah({ ...nilai, [k]: e.target.value }),
        };
        return (
            <Field key={k} label={k === "id" ? label : FK[lang].inggris(label)}>
                {baris === 1 ? <input {...isi} /> : <textarea rows={baris} {...isi} />}
            </Field>
        );
    });
}
