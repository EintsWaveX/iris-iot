/** The levels of the scores, or of the Bonus: numbers to change, add and delete; the rubric's texts go along with them. */
import { PlusIcon, TrashIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import { gantiTingkat, TINGKAT_BANYAK, type AturTubes } from "../../../../../lib/recruitment/tubes/scores";
import Field from "../../../../ui/Field";
import { AT } from "./aturKata";
import BagianDialog from "./BagianDialog";

interface Isi {
    /** `dari`: which level of now this is; null for a new one */
    baris: { teks: string; dari: number | null }[];
}
const angka = (teks: string) => (/^\d{1,3}$/.test(teks.trim()) ? Number(teks) : NaN);

export default function Tingkat({
    lang,
    jenis,
    a,
    segar,
    tutup,
}: {
    lang: Lang;
    jenis: "tingkat" | "tingkatBonus";
    a: AturTubes;
    segar(): void;
    tutup(): void;
}) {
    const t = AT[lang],
        [min, maks] = TINGKAT_BANYAK;
    const pasang = (v: AturTubes, { baris }: Isi) =>
        gantiTingkat(
            v,
            jenis,
            baris.map(({ teks, dari }) => {
                const nilai = angka(teks);
                // A new level starts with the texts of the one below it.
                return {
                    nilai,
                    dari:
                        dari ??
                        Math.max(
                            0,
                            v[jenis].findLastIndex((x) => x < nilai),
                        ),
                };
            }),
        );
    const salah = ({ baris }: Isi) => {
        const n = baris.map((x) => angka(x.teks));
        return n.every((x) => x <= 100) && new Set(n).size === n.length ? undefined : t.tingkatSalah;
    };
    return (
        <BagianDialog<"tubesNilai", Isi>
            lang={lang}
            judul={t[jenis]}
            sub={t.tingkatSub}
            kunci="tubesNilai"
            kini={a}
            ambil={(v) => v[jenis]}
            awal={{ baris: a[jenis].map((x, dari) => ({ teks: String(x), dari })) }}
            pasang={pasang}
            salah={salah}
            segar={segar}
            tutup={tutup}
        >
            {({ baris }, ubah) => (
                <>
                    {baris.map((x, i) => (
                        <div key={i} className="pan-tbtingkat" data-tingkat="">
                            <Field label={t.tingkatKe(i + 1)}>
                                <input
                                    inputMode="numeric"
                                    autoComplete="off"
                                    maxLength={3}
                                    value={x.teks}
                                    onChange={(e) => ubah({ baris: baris.with(i, { ...x, teks: e.target.value }) })}
                                />
                            </Field>
                            <button
                                type="button"
                                className="icon-btn"
                                aria-label={t.tingkatHapus(x.teks || String(i + 1))}
                                disabled={baris.length <= min}
                                onClick={() => ubah({ baris: baris.toSpliced(i, 1) })}
                            >
                                <TrashIcon aria-hidden="true" />
                            </button>
                        </div>
                    ))}
                    {baris.length < maks && (
                        <button
                            type="button"
                            className="btn pan-tbplus"
                            onClick={() => ubah({ baris: [...baris, { teks: "", dari: null }] })}
                        >
                            <PlusIcon aria-hidden="true" />
                            {t.tingkatTambah}
                        </button>
                    )}
                </>
            )}
        </BagianDialog>
    );
}
