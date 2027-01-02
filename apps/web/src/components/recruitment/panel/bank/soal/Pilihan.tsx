/** The answers of Pilihan Tunggal and Kotak Centang, with the right one marked. */
import { PlusIcon } from "@phosphor-icons/react";
import { freshId, type Draft } from "../../../../../lib/recruitment/exam/bank-draft";
import type { Item } from "../../../../../lib/recruitment/exam/types";
import { BK } from "../../tes/bank/bankStrings";
import { ganti, idnya, Opsi, type Kunci } from "./bagian";
import Switch from "../../../../ui/Switch";

export default function Pilihan({ d, set, lang, tetap, tutup }: Kunci<"single" | "multi">) {
    const t = BK[lang],
        banyak = d.format === "multi",
        opsi = d.body.options;
    const benar = banyak ? (d.answer.correct as string[]) : [d.answer.correct as string];
    const jadi = (options: Item[], b: string[]) =>
        set({
            ...d,
            body: { ...d.body, options },
            answer: { correct: banyak ? b : (b[0] ?? "") },
        } as Draft);
    return (
        <>
            <div className="pan-jawab" role="group" aria-label={t.options}>
                {opsi.map((o, i) => (
                    <Opsi
                        key={o.id}
                        banyak={banyak}
                        nama="jawaban"
                        benar={benar.includes(o.id)}
                        kunci={[`${t.rightAnswer}: ${t.optionN(i + 1)}`, t.optionN(i + 1)]}
                        teks={o.text}
                        tutup={tutup}
                        onBenar={() =>
                            jadi(
                                opsi,
                                !banyak
                                    ? [o.id]
                                    : benar.includes(o.id)
                                      ? benar.filter((x) => x !== o.id)
                                      : [...benar, o.id],
                            )
                        }
                        onTeks={(v) => jadi(ganti(opsi, o.id, v), benar)}
                        hapus={
                            tetap
                                ? undefined
                                : [
                                      `${t.deleteOption} ${i + 1}`,
                                      opsi.length > 2,
                                      () =>
                                          jadi(
                                              opsi.filter((x) => x.id !== o.id),
                                              benar.filter((x) => x !== o.id),
                                          ),
                                  ]
                        }
                    />
                ))}
            </div>
            {!tetap && (
                <div className="pan-jawab__kaki">
                    <button
                        type="button"
                        className="btn"
                        disabled={opsi.length >= (banyak ? 10 : 8)}
                        onClick={() => jadi([...opsi, { id: freshId(idnya(opsi)), text: "" }], benar)}
                    >
                        <PlusIcon aria-hidden="true" />
                        {t.addOption}
                    </button>
                    <Switch
                        checked={d.body.shuffle}
                        onChange={(on) => set({ ...d, body: { ...d.body, shuffle: on } } as Draft)}
                    >
                        {t.shuffle}
                    </Switch>
                </div>
            )}
        </>
    );
}
