/** The keys that point at lines of the code: which line is wrong (Klik Baris), or which text belongs on it (Perbaiki). */
import { PlusIcon } from "@phosphor-icons/react";
import { freshId, type Draft } from "../../../../../lib/recruitment/exam/bank-draft";
import { Tokens, useCodeLines } from "../../../exam/render/text";
import Menu, { Baris as Pilih } from "../../../../reports/home/Menu";
import { BK } from "../../tes/bank/bankStrings";
import { ganti, Hapus, idnya, Opsi, type Kunci } from "./bagian";

export function BarisSalah({ d, set, lang, tutup }: Kunci<"lines">) {
    const t = BK[lang],
        { src, lang: bahasa } = d.body.code,
        baris = useCodeLines(src, bahasa),
        kunci = d.answer.lines;
    if (!src.trim()) return <p className="small">{t.linesNone}</p>;
    return (
        <div className="soal-kode pan-jawab__kode" role="group" aria-label={t.linesKey}>
            {baris.map((x, i) => {
                const n = i + 1,
                    kosong = x.every((k) => !k.text.trim());
                return (
                    <label key={n} className="soal-kode__b">
                        <input
                            type="checkbox"
                            aria-label={t.fixLineN(n)}
                            checked={kunci.includes(n)}
                            disabled={kosong || tutup}
                            onChange={() =>
                                set({
                                    ...d,
                                    answer: {
                                        lines: kunci.includes(n)
                                            ? kunci.filter((k) => k !== n)
                                            : [...kunci, n].sort((a, b) => a - b),
                                    },
                                })
                            }
                        />
                        <span className="ln">{n}</span>
                        <span className="soal-hl">{kosong ? "​" : <Tokens tokens={x} />}</span>
                    </label>
                );
            })}
        </div>
    );
}

type Slot = { line: number; options: { id: string; text: string }[] };

export function BarisPilihan({ d, set, lang, tetap, tutup }: Kunci<"fix">) {
    const t = BK[lang],
        src = d.body.code.src.split("\n"),
        slots: Slot[] = d.body.slots,
        benar = d.answer.picks as Record<number, string>;
    const bebas = src.map((_, i) => i + 1).filter((n) => src[n - 1].trim() && !slots.some((s) => s.line === n));
    const jadi = (s: Slot[], picks: Record<number, string>) =>
        set({ ...d, body: { ...d.body, slots: s }, answer: { picks } } as Draft);
    const satu = (i: number, x: Partial<Slot>, picks = benar) =>
        jadi(
            slots.map((s, k) => (k === i ? { ...s, ...x } : s)),
            picks,
        );
    const semuaId = slots.flatMap((s) => idnya(s.options));
    const tambah = () => {
        const line = bebas[0],
            a = freshId(semuaId),
            b = freshId([...semuaId, a]);
        jadi(
            [
                ...slots,
                {
                    line,
                    options: [
                        { id: a, text: src[line - 1] },
                        { id: b, text: "" },
                    ],
                },
            ],
            { ...benar, [line]: a },
        );
    };
    const pindah = (i: number, line: number) => {
        const { [slots[i].line]: pilih, ...sisa } = benar;
        satu(i, { line }, { ...sisa, [line]: pilih });
    };
    const buang = (i: number) => {
        const { [slots[i].line]: _, ...sisa } = benar;
        jadi(
            slots.filter((_, k) => k !== i),
            sisa,
        );
    };
    if (!src.some((x) => x.trim())) return <p className="small">{t.linesNone}</p>;
    return (
        <>
            <p className="small">{t.fixHint}</p>
            {slots.map((s, i) => (
                <section className="pan-jawab__kotak" key={i} aria-label={t.fixLineN(s.line)}>
                    <div className="pan-jawab__kepala">
                        {tetap ? (
                            <b>{t.fixLineN(s.line)}</b>
                        ) : (
                            <Menu label={t.fixPickLine} value={t.fixLineN(s.line)} set>
                                {(tutupMenu) =>
                                    [s.line, ...bebas]
                                        .sort((a, b) => a - b)
                                        .map((n) => (
                                            <Pilih
                                                key={n}
                                                on={n === s.line}
                                                sub={src[n - 1]?.trim().slice(0, 48)}
                                                onClick={() => {
                                                    tutupMenu();
                                                    if (n !== s.line) pindah(i, n);
                                                }}
                                            >
                                                {t.fixLineN(n)}
                                            </Pilih>
                                        ))
                                }
                            </Menu>
                        )}
                        <code
                            className="flex-1 min-w-0 truncate font-mono text-[0.9rem] text-muted"
                            title={t.fixOriginal}
                        >
                            {src[s.line - 1]?.trim()}
                        </code>
                        {!tetap && <Hapus label={`${t.fixRemoveSlot}: ${s.line}`} onHapus={() => buang(i)} />}
                    </div>
                    <div className="pan-jawab" role="group" aria-label={t.fixRight}>
                        {s.options.map((o, k) => (
                            <Opsi
                                key={o.id}
                                mono
                                nama={`baris-${s.line}`}
                                benar={benar[s.line] === o.id}
                                kunci={[
                                    `${t.fixRight}: ${t.optionN(k + 1)}`,
                                    `${t.fixLineN(s.line)}, ${t.optionN(k + 1)}`,
                                ]}
                                teks={o.text}
                                tutup={tutup}
                                onBenar={() => jadi(slots, { ...benar, [s.line]: o.id })}
                                onTeks={(v) => satu(i, { options: ganti(s.options, o.id, v) })}
                                hapus={
                                    tetap
                                        ? undefined
                                        : [
                                              `${t.deleteOption} ${k + 1}`,
                                              s.options.length > 2,
                                              () => {
                                                  const options = s.options.filter((x) => x.id !== o.id);
                                                  satu(
                                                      i,
                                                      { options },
                                                      benar[s.line] === o.id
                                                          ? { ...benar, [s.line]: options[0].id }
                                                          : benar,
                                                  );
                                              },
                                          ]
                                }
                            />
                        ))}
                    </div>
                    {!tetap && (
                        <button
                            type="button"
                            className="btn btn--small"
                            disabled={s.options.length >= 6}
                            onClick={() => satu(i, { options: [...s.options, { id: freshId(semuaId), text: "" }] })}
                        >
                            <PlusIcon aria-hidden="true" />
                            {t.fixAddOpt}
                        </button>
                    )}
                </section>
            ))}
            {!tetap && (
                <div className="pan-jawab__kaki">
                    <button
                        type="button"
                        className="btn"
                        disabled={slots.length >= 8 || !bebas.length}
                        onClick={tambah}
                    >
                        <PlusIcon aria-hidden="true" />
                        {t.fixAddSlot}
                    </button>
                </div>
            )}
        </>
    );
}
