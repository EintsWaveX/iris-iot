/** Pasangkan: each left text with its right one, and up to two decoys on the right. */
import { ArrowRightIcon, PlusIcon } from "@phosphor-icons/react";
import { freshId, type Draft } from "../../../../../lib/recruitment/exam/bank-draft";
import type { Item } from "../../../../../lib/recruitment/exam/types";
import { BK } from "../../tes/bank/bankStrings";
import { BW } from "../bankKata";
import { ganti, Hapus, idnya, type Kunci } from "./bagian";

export default function Pasangan({ d, set, lang, tetap, tutup }: Kunci<"match">) {
    const t = BK[lang],
        { left, right } = d.body,
        pairs = d.answer.pairs as Record<string, string>;
    const kecoh = right.filter((r) => !Object.values(pairs).includes(r.id)),
        terpakai = [...idnya(left), ...idnya(right)];
    const jadi = (l: Item[], r: Item[], p = pairs) =>
        set({ ...d, body: { ...d.body, left: l, right: r }, answer: { pairs: p } } as Draft);
    const teks = (nama: string, x: Item | undefined, onTeks: (v: string) => void) => (
        <span className="fld">
            <input
                aria-label={nama}
                value={x?.text ?? ""}
                autoComplete="off"
                onChange={(e) => onTeks(e.target.value)}
            />
        </span>
    );
    return (
        <>
            <p className="small">{t.matchHint}</p>
            <div className="pan-jawab" role="group" aria-label={t.matchKey}>
                {left.map((l, i) => (
                    <div className="pan-jawab__b pan-jawab__b--dua" key={l.id}>
                        {teks(`${t.matchLeft} ${i + 1}`, l, (v) => jadi(ganti(left, l.id, v), right))}
                        <ArrowRightIcon aria-hidden="true" />
                        {teks(
                            `${t.matchRight} ${i + 1}`,
                            right.find((r) => r.id === pairs[l.id]),
                            (v) => jadi(left, ganti(right, pairs[l.id], v)),
                        )}
                        {/* A shown question keeps its texts apart, so its key is mended by pairing anew: the two swap. */}
                        {tetap && !tutup && (
                            <span className="fld">
                                <select
                                    aria-label={`${BW[lang].tulis.pasang} ${i + 1}`}
                                    value={pairs[l.id]}
                                    onChange={(e) => {
                                        const r = e.target.value,
                                            lain = left.find((x) => pairs[x.id] === r);
                                        jadi(left, right, {
                                            ...pairs,
                                            ...(lain ? { [lain.id]: pairs[l.id] } : {}),
                                            [l.id]: r,
                                        });
                                    }}
                                >
                                    {right.map((r) => (
                                        <option key={r.id} value={r.id}>
                                            {r.text}
                                        </option>
                                    ))}
                                </select>
                            </span>
                        )}
                        {!tetap && (
                            <Hapus
                                label={`${t.matchRemove} ${i + 1}`}
                                boleh={left.length > 2}
                                onHapus={() => {
                                    const { [l.id]: r, ...sisa } = pairs;
                                    jadi(
                                        left.filter((x) => x.id !== l.id),
                                        right.filter((x) => x.id !== r),
                                        sisa,
                                    );
                                }}
                            />
                        )}
                    </div>
                ))}
                {kecoh.map((r, i) => (
                    <div className="pan-jawab__b pan-jawab__b--dua" key={r.id}>
                        <span className="small">{t.matchDecoy}</span>
                        <span />
                        {teks(`${t.matchDecoy} ${i + 1}`, r, (v) => jadi(left, ganti(right, r.id, v)))}
                        {!tetap && (
                            <Hapus
                                label={`${t.matchRemove}: ${t.matchDecoy} ${i + 1}`}
                                onHapus={() =>
                                    jadi(
                                        left,
                                        right.filter((x) => x.id !== r.id),
                                    )
                                }
                            />
                        )}
                    </div>
                ))}
            </div>
            {!tetap && (
                <div className="pan-jawab__kaki">
                    <button
                        type="button"
                        className="btn"
                        disabled={left.length >= 8}
                        onClick={() => {
                            const a = freshId(terpakai),
                                b = freshId([...terpakai, a]);
                            jadi([...left, { id: a, text: "" }], [...right, { id: b, text: "" }], {
                                ...pairs,
                                [a]: b,
                            });
                        }}
                    >
                        <PlusIcon aria-hidden="true" />
                        {t.matchAdd}
                    </button>
                    <button
                        type="button"
                        className="btn"
                        disabled={kecoh.length >= 2}
                        onClick={() => jadi(left, [...right, { id: freshId(terpakai), text: "" }])}
                    >
                        <PlusIcon aria-hidden="true" />
                        {t.matchDecoyAdd}
                    </button>
                </div>
            )}
        </>
    );
}
