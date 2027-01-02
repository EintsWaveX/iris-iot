/** What the host shows after a question and at the end: the ranking, the podium, and the scores that go to TA. */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { diPodium } from "../../lib/quiz/engine";
import { bunyi, rayakan } from "./fx";
import type { KuisTeks } from "./kuisStrings";
import { Angka, Avatar, DaftarPapan, Panggung } from "./parts";
import { Paged } from "../ui/Pager";
import { type Props } from "./Host";

/** A slow double click lands on the next screen's button, which stands in the same place: presses this soon after a change are dropped. */
export const JEDA_TEKAN = 500;

/** The places the projector has room for at 1280x720. */
export const BARIS = 8;

export function Papan({ v, t }: Pick<Props, "v" | "t">) {
    const puncak = Math.max(1, ...v.kelompok.map((x) => x.rata));
    const lain = v.papan.length - BARIS;
    return (
        <section className="kz-sc">
            <div className="card">
                <div className="card__head">
                    <h1>{t.papan}</h1>
                    <span className="small">{t.setelah(v.nomor, v.total)}</span>
                </div>
                <DaftarPapan baris={v.papan.slice(0, BARIS)} t={t} />
                {lain > 0 && <p className="small">{t.lainN(lain)}</p>}
            </div>
            {v.kelompok.length > 0 && (
                <div className="card">
                    <div className="card__head">
                        <h2>{t.kelompok}</h2>
                        <span className="small">{t.rata}</span>
                    </div>
                    <ol className="kz-grp">
                        {v.kelompok.slice(0, 10).map((x) => (
                            <li key={x.kelompok}>
                                <span>{t.kelompokN(x.kelompok)}</span>
                                <i
                                    style={{ "--w": `${(x.rata / puncak) * 100}%` } as CSSProperties}
                                    aria-hidden="true"
                                />
                                <b className="mono">
                                    <Angka nilai={x.rata} t={t} />
                                </b>
                            </li>
                        ))}
                    </ol>
                </div>
            )}
        </section>
    );
}

export function Podium({ v, t }: Pick<Props, "v" | "t">) {
    const papan = diPodium(v.papan, v.dinilai);
    useEffect(() => {
        bunyi("juara");
        void rayakan(true);
    }, []);
    return (
        <section className="kz-end" data-sisa={papan.length > 3 || undefined}>
            <h1>{t.juara}</h1>
            <Panggung papan={papan} t={t} />
            {papan.length > 3 && (
                <div className="kz-end__sisa">
                    <DaftarPapan baris={papan.slice(3, BARIS)} t={t} />
                    {papan.length > BARIS && <p className="small">{t.lainN(papan.length - BARIS)}</p>}
                </div>
            )}
        </section>
    );
}

/** Everyone's final TA score, 0 to 100: right answers first, speed a small bonus (lib/quiz/ta-score.ts). */
export function NilaiTA({ v, t, lang }: Pick<Props, "v" | "t" | "lang">) {
    return (
        <section className="kz-ta card">
            <div>
                <h1>{t.taTitle}</h1>
                <p className="small">{v.dinilai ? t.taRumus(v.dinilai, v.taCepat) : t.taKosong}</p>
            </div>
            <Paged items={v.papan} id="kuis-papan" size={20} lang={lang}>
                {(hal) => (
                    <div className="tw11">
                        <table className="tbl t11">
                            <thead>
                                <tr>
                                    <th className="num">#</th>
                                    <th>{t.pemain}</th>
                                    <th className="num">{t.kolomPoin}</th>
                                    <th className="num">{t.kolomBenar}</th>
                                    <th className="num">{t.nilaiTA}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {hal.map((b) => (
                                    <tr key={b.nim}>
                                        <td className="num w-14">{b.peringkat}</td>
                                        <td className="who">
                                            <span className="kz-who">
                                                <Avatar nim={b.nim} nama={b.nama} />
                                                <span>
                                                    <b>{b.nama}</b>
                                                    {b.kelompok !== null && (
                                                        <span className="small">{t.kelompokN(b.kelompok)}</span>
                                                    )}
                                                </span>
                                            </span>
                                        </td>
                                        <td className="num">{b.skor.toLocaleString(t.lokal)}</td>
                                        <td className="num">{t.benarN(b.tepat, v.dinilai)}</td>
                                        <td className="num total">
                                            {b.ikut || !v.dinilai ? (
                                                <b>
                                                    <Angka nilai={b.ta} t={t} durasi={1.1} awal={0} />
                                                </b>
                                            ) : (
                                                <span className="small">{t.tidakIkut}</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Paged>
        </section>
    );
}

// ---------- the bar

/** Ends the game on a second press within 3 seconds. */
export function Akhiri({ t, onYa }: { t: KuisTeks; onYa(): void }) {
    const [siap, setSiap] = useState(false);
    const sejak = useRef(0);
    useEffect(() => {
        if (!siap) return;
        const id = window.setTimeout(() => setSiap(false), 3000);
        return () => window.clearTimeout(id);
    }, [siap]);
    return (
        <button
            type="button"
            className={siap ? "btn btn--danger" : "btn btn--ghost"}
            onClick={(e) => {
                if (!siap) {
                    sejak.current = e.timeStamp;
                    setSiap(true);
                } else if (e.timeStamp - sejak.current > JEDA_TEKAN) onYa();
            }}
        >
            {t.akhiri}
            {siap && "?"}
        </button>
    );
}
