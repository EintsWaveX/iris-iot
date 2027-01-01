/** Beside the sheet while the CaAs teaches: their code variant, the questions of each module, and the rules. */
import { useState } from "react";
import type { Lang } from "../../../../../../lib/kelas";
import type { IvSheetResponse } from "../../../../../../lib/recruitment/iv-client";
import { bi } from "../../ivStrings";
import { LK } from "./lembarKata";

export default function Acuan({ lang, d }: { lang: Lang; d: IvSheetResponse }) {
    const t = LK[lang],
        { modul, aturan } = d.template.ajar!,
        [pilih, setPilih] = useState(modul[0]?.key),
        kini = modul.find((m) => m.key === pilih) ?? modul[0];
    return (
        <aside className="pan-lmacuan" aria-label={t.bagian.acuan}>
            {d.varian && (
                <section className="card">
                    <div className="card__head">
                        <h3>{`${t.varian} ${d.varian.huruf}`}</h3>
                    </div>
                    <p className={d.varian.isi ? "font-mono text-[0.92rem] whitespace-pre-wrap break-words" : "small"}>
                        {d.varian.isi || t.varianKosong}
                    </p>
                </section>
            )}
            {kini && (
                <section className="card">
                    <div className="card__head">
                        <h3>{t.modul}</h3>
                    </div>
                    <p className="small">{t.modulSub}</p>
                    {modul.length > 1 && (
                        <div className="seg" role="group" aria-label={t.modul}>
                            {modul.map((m, i) => (
                                <button
                                    key={m.key}
                                    type="button"
                                    aria-pressed={m === kini}
                                    onClick={() => setPilih(m.key)}
                                >
                                    {t.modulKe(i + 1)}
                                </button>
                            ))}
                        </div>
                    )}
                    <h4>{bi(kini.judul, lang)}</h4>
                    <ol className="pan-lmtanya">
                        {kini.isi.map((x, i) =>
                            "tanya" in x ? (
                                <li key={i}>{bi(x.tanya, lang)}</li>
                            ) : "kode" in x ? (
                                // Not a question: it takes no number.
                                <div key={i} role="presentation">
                                    <pre>{x.kode}</pre>
                                </div>
                            ) : (
                                <div key={i} role="presentation" className="small">
                                    {bi(x.teks, lang)}
                                </div>
                            ),
                        )}
                    </ol>
                </section>
            )}
            {aturan.length > 0 && (
                <details className="card pan-lipat">
                    <summary>{t.ajaran}</summary>
                    <ul className="m-0 pl-5 list-disc grid gap-2">
                        {aturan.map((x, i) => (
                            <li key={i}>{bi(x, lang)}</li>
                        ))}
                    </ul>
                </details>
            )}
        </aside>
    );
}
