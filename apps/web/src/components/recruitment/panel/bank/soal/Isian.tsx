/** FITB: for each blank of the text and the code, the answers that count and how strictly they are read. */
import { useState } from "react";
import { XIcon } from "@phosphor-icons/react";
import type { Draft } from "../../../../../lib/recruitment/exam/bank-draft";
import type { BlankKey } from "../../../../../lib/recruitment/exam/types";
import Menu, { Baris } from "../../../../reports/home/Menu";
import Field from "../../../../ui/Field";
import Stepper from "../../../../ui/Stepper";
import { BK } from "../../tes/bank/bankStrings";
import type { Kunci } from "./bagian";
import Switch from "../../../../ui/Switch";

export default function Isian({ d, set, lang, tutup }: Kunci<"fitb">) {
    const t = BK[lang],
        kunci = d.answer.blanks as Record<number, BlankKey>;
    const putKunci = (n: number, k: BlankKey) => set({ ...d, answer: { blanks: { ...kunci, [n]: k } } } as Draft);
    const putCelah = (n: number, x: { width?: number; hint?: string }) =>
        set({
            ...d,
            body: { ...d.body, blanks: d.body.blanks.map((b) => (b.n === n ? { ...b, ...x } : b)) },
        } as Draft);
    if (!d.body.blanks.length) return <p className="small">{t.fitbNone}</p>;
    return (
        <>
            {d.body.blanks.map((b) => {
                const k = kunci[b.n] ?? { accept: [] };
                return (
                    <section className="pan-jawab__kotak" key={b.n} aria-label={`(${b.n})`}>
                        <div className="pan-jawab__kepala">
                            <b className="mono">({b.n})</b>
                            <span>{t.fitbAccept}</span>
                        </div>
                        <div className="pan-jawab__terima">
                            {k.accept.map((x) => (
                                <span className="tag mono" key={x}>
                                    {x}
                                    {!tutup && (
                                        <button
                                            type="button"
                                            aria-label={`${t.fitbRemove}: ${x}`}
                                            onClick={() =>
                                                putKunci(b.n, { ...k, accept: k.accept.filter((y) => y !== x) })
                                            }
                                        >
                                            <XIcon aria-hidden="true" />
                                        </button>
                                    )}
                                </span>
                            ))}
                            {!tutup && (
                                <Terima
                                    label={`${t.fitbAddAria} (${b.n})`}
                                    contoh={t.fitbAnother}
                                    onTambah={(x) =>
                                        !k.accept.includes(x) && putKunci(b.n, { ...k, accept: [...k.accept, x] })
                                    }
                                />
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                            <Switch
                                checked={(k.case ?? "exact") === "exact"}
                                disabled={tutup}
                                onChange={(on) => putKunci(b.n, { ...k, case: on ? "exact" : "ignore" })}
                            >
                                {t.caseAria}
                            </Switch>
                            {tutup ? (
                                <span className="small">
                                    {t.fitbSpace}: {t.fitbSpaceOpts[k.space ?? "trim"]}
                                </span>
                            ) : (
                                <Menu label={t.fitbSpace} value={t.fitbSpaceOpts[k.space ?? "trim"]} set>
                                    {(tutupMenu) =>
                                        (["exact", "trim", "collapse", "none"] as const).map((x) => (
                                            <Baris
                                                key={x}
                                                on={(k.space ?? "trim") === x}
                                                onClick={() => {
                                                    tutupMenu();
                                                    putKunci(b.n, { ...k, space: x });
                                                }}
                                            >
                                                {t.fitbSpaceOpts[x]}
                                            </Baris>
                                        ))
                                    }
                                </Menu>
                            )}
                            <span role="group" aria-label={`${t.fitbWidthAria} (${b.n})`}>
                                <Stepper
                                    lang={lang}
                                    value={b.width ?? 10}
                                    min={2}
                                    max={40}
                                    fmt={(n) => `${t.fitbWidth} ${n}`}
                                    onChange={(width) => putCelah(b.n, { width })}
                                />
                            </span>
                        </div>
                        <Field label={t.fitbHint}>
                            <input
                                value={b.hint ?? ""}
                                maxLength={120}
                                autoComplete="off"
                                onChange={(e) => putCelah(b.n, { hint: e.target.value || undefined })}
                            />
                        </Field>
                    </section>
                );
            })}
        </>
    );
}

/** Enter adds what was typed, and so does leaving the box: pressing Simpan takes it along. */
function Terima({ label, contoh, onTambah }: { label: string; contoh: string; onTambah(x: string): void }) {
    const [teks, setTeks] = useState("");
    const masuk = () => {
        if (teks.trim()) onTambah(teks);
        setTeks("");
    };
    return (
        <span className="fld">
            <input
                className="mono"
                aria-label={label}
                placeholder={contoh}
                value={teks}
                spellCheck={false}
                autoComplete="off"
                onChange={(e) => setTeks(e.target.value)}
                onBlur={masuk}
                onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    masuk();
                }}
            />
        </span>
    );
}
