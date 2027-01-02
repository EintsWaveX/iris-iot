/** One answer of the shared sheet: how it is written, and the box it is written in. */
import { SHEET_TEXT_MAX } from "../../../../../../lib/recruitment/interview/interview";
import Field from "../../../../../ui/Field";
import type { LembarKu } from "../../wawancara/lembar/useLembar";

export const jawab = (s: LembarKu, kunci: string, v: string, teks = false) =>
    s.ubah((x) => ({ ...x, answers: { ...x.answers, [kunci]: v } }), teks ? v : undefined);

export default function Isian({
    kunci,
    label,
    hint,
    value,
    tulis,
    contoh,
    max = SHEET_TEXT_MAX,
    ubah,
}: {
    kunci: string;
    label: string;
    hint?: string;
    value: string | undefined;
    tulis: boolean;
    contoh?: string;
    max?: number;
    ubah(v: string): void;
}) {
    return (
        <div className="pan-lmisian" data-key={kunci}>
            <Field label={label} hint={hint}>
                <textarea
                    maxLength={max}
                    value={value ?? ""}
                    readOnly={!tulis}
                    placeholder={tulis ? contoh : undefined}
                    onChange={(e) => ubah(e.target.value)}
                />
            </Field>
        </div>
    );
}
