/** Susun Baris: the lines written in their right order, and other orders that are right as well. */
import type { ReactNode } from "react";
import { PlusIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import { freshId, moved, type Draft } from "../../../../../lib/recruitment/exam/bank-draft";
import type { CodeLang, Item } from "../../../../../lib/recruitment/exam/types";
import { HlLine } from "../../../exam/render/text";
import { BK } from "../../tes/bank/bankStrings";
import { ganti, Hapus, idnya, type Kunci } from "./bagian";
import OrderButtons from "../../../../ui/OrderButtons";

function Urut({
    lang,
    urut,
    tutup,
    onUrut,
    isi,
    hapus,
}: {
    lang: Lang;
    urut: string[];
    tutup: boolean;
    onUrut(x: string[]): void;
    isi(id: string, i: number): ReactNode;
    hapus?(id: string, i: number): ReactNode;
}) {
    const t = BK[lang];
    return (
        <ol className="pan-jawab pan-jawab__urut">
            {urut.map((id, i) => (
                <li className="pan-jawab__b" key={id}>
                    <span className="mono">{i + 1}</span>
                    {isi(id, i)}
                    <OrderButtons
                        lang={lang}
                        name={`${t.orderLine} ${i + 1}`}
                        index={i}
                        count={urut.length}
                        disabled={tutup}
                        onMove={(step) => onUrut(moved(urut, i, step))}
                    />
                    {hapus?.(id, i)}
                </li>
            ))}
        </ol>
    );
}

export default function Susun({ d, set, lang, tetap, tutup }: Kunci<"order">) {
    const t = BK[lang],
        { lines, lang: bahasa } = d.body,
        { order, also } = d.answer;
    const teks = (id: string) => lines.find((x) => x.id === id)?.text ?? "";
    const jadi = (l: Item[], o: string[], a: string[][]) =>
        set({ ...d, body: { ...d.body, lines: l }, answer: { order: o, also: a } } as Draft);
    return (
        <>
            <p className="small">{t.orderHint}</p>
            <Urut
                lang={lang}
                urut={order}
                tutup={tutup}
                onUrut={(o) => jadi(lines, o, also)}
                isi={(id, i) => (
                    <span className="fld">
                        <input
                            className="mono"
                            aria-label={t.fixLineN(i + 1)}
                            value={teks(id)}
                            spellCheck={false}
                            autoComplete="off"
                            onChange={(e) => jadi(ganti(lines, id, e.target.value), order, also)}
                        />
                    </span>
                )}
                hapus={
                    tetap
                        ? undefined
                        : (id, i) => (
                              <Hapus
                                  label={`${t.deleteOption} ${i + 1}`}
                                  boleh={order.length > 3}
                                  onHapus={() =>
                                      jadi(
                                          lines.filter((x) => x.id !== id),
                                          order.filter((x) => x !== id),
                                          also.map((a) => a.filter((x) => x !== id)),
                                      )
                                  }
                              />
                          )
                }
            />
            {!tetap && (
                <div className="pan-jawab__kaki">
                    <button
                        type="button"
                        className="btn"
                        disabled={order.length >= 15}
                        onClick={() => {
                            const id = freshId(idnya(lines));
                            jadi(
                                [...lines, { id, text: "" }],
                                [...order, id],
                                also.map((a) => [...a, id]),
                            );
                        }}
                    >
                        <PlusIcon aria-hidden="true" />
                        {t.orderAdd}
                    </button>
                </div>
            )}
            <h4>{t.orderAlso}</h4>
            {also.map((a, k) => (
                <section className="pan-jawab__kotak" key={k} aria-label={t.orderAlsoN2(k + 1)}>
                    <div className="pan-jawab__kepala">
                        <b>{t.orderAlsoN2(k + 1)}</b>
                        <Hapus
                            label={`${t.orderAlsoRemove}: ${k + 1}`}
                            boleh={!tutup}
                            onHapus={() =>
                                jadi(
                                    lines,
                                    order,
                                    also.filter((_, j) => j !== k),
                                )
                            }
                        />
                    </div>
                    <Urut
                        lang={lang}
                        urut={a}
                        tutup={tutup}
                        onUrut={(x) =>
                            jadi(
                                lines,
                                order,
                                also.map((y, j) => (j === k ? x : y)),
                            )
                        }
                        isi={(id) => <HlLine text={teks(id)} lang={bahasa as CodeLang} />}
                    />
                </section>
            ))}
            <div className="pan-jawab__kaki">
                <button
                    type="button"
                    className="btn"
                    disabled={tutup}
                    onClick={() => jadi(lines, order, [...also, [...order]])}
                >
                    <PlusIcon aria-hidden="true" />
                    {t.orderAlsoAdd}
                </button>
            </div>
        </>
    );
}
