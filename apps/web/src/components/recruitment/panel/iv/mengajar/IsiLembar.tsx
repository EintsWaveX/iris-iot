/** What a sent sheet of Mengajar says, the same in the recap and in the Cutting: the conclusion, the notes, and the rows with their scores. */
import type { Lang } from "../../../../../lib/language";
import type { RingkasAjar } from "../../../../../lib/recruitment/interview/teaching";
import { bi } from "../ivStrings";
import { RK } from "./rekapKata";

export default function IsiLembar({ lang, l }: { lang: Lang; l: RingkasAjar }) {
    const t = RK[lang];
    return (
        <>
            <section className="card">
                <h3>{t.kesimpulan}</h3>
                <p className={l.kesimpulan ? "m-0" : "small"}>{l.kesimpulan || t.kosongTeks}</p>
                {(["tambahan", "info"] as const).map(
                    (k) =>
                        l[k] && (
                            <div key={k}>
                                <h4>{t[k]}</h4>
                                <p className="m-0">{l[k]}</p>
                            </div>
                        ),
                )}
            </section>
            {l.catatan.length > 0 && (
                <section className="card">
                    <h3>{t.catatan}</h3>
                    <ul className="pan-lmnotes">
                        {l.catatan.map((x) => (
                            <li key={x.id}>
                                <span className="mono">{x.t}</span>
                                <span>{x.text}</span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            <section className="card">
                <h3>{t.penilaian}</h3>
                <ul className="pan-mgbaris">
                    {l.baris.map((x) => (
                        <li key={x.label.id}>
                            <span>
                                {bi(x.label, lang)}
                                {x.teks && <small>{x.teks}</small>}
                            </span>
                            <b>{x.skor ?? "–"}</b>
                        </li>
                    ))}
                </ul>
            </section>
        </>
    );
}
