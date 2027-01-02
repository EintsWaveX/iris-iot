/** Each question in numbers, the hardest first: which key deserves a second look, and taking a question out of every score or back in. */
import { useState } from "react";
import type { Lang } from "../../../../../lib/language";
import { localeOf } from "../../../../../lib/app";
import type { Phase1Part } from "../../../../../lib/recruitment/exam/types";
import { patutCek, type PenilaianSetting } from "../../../../../lib/recruitment/exam/marking";
import type { StatRow } from "../../../../../lib/recruitment/exam/score-api";
import Pager, { NOUN, usePager } from "../../../../ui/Pager";
import Badge from "../../../../ui/Badge";
import StateView from "../../../../ui/StateView";
import { BK } from "../bank/bankStrings";
import { PN } from "../penilaian/penilaianStrings";
import type { Putusan } from "./Keputusan";

/** The wrong answer most people gave */
function salah(lang: Lang, s: StatRow): string {
    const t = PN[lang],
        w = s.wrong!;
    if (w.kind === "line") return t.wrongLine(w.id);
    if (w.kind === "blank") return `${t.wrongBlank(w.id)}: ${w.text}`;
    return w.kind === "slot" ? `${t.wrongLine(w.id.split(":")[0])}: ${w.text}` : w.text;
}

export default function Statistik({
    lang,
    stats,
    beku,
    aturan,
    onPutus,
}: {
    lang: Lang;
    stats: StatRow[];
    beku: boolean;
    aturan: PenilaianSetting;
    onPutus(p: Putusan): void;
}) {
    const t = PN[lang],
        dua = (n: number) => n.toLocaleString(localeOf(lang), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const [f, setF] = useState<"semua" | "cek" | Phase1Part>("semua");
    const nCek = stats.filter((s) => patutCek(s, aturan)).length,
        pilih = f === "cek" && !nCek ? "semua" : f;
    const baris = stats
        .filter((s) => pilih === "semua" || (pilih === "cek" ? patutCek(s, aturan) : s.part === pilih))
        .sort((a, b) => a.pv - b.pv || a.id - b.id);
    const pg = usePager(baris, { id: "nilai-soal", size: 20, reset: [pilih] });
    const tanya = (s: StatRow) =>
        onPutus(
            s.voided
                ? {
                      judul: t.unvoidTitle,
                      isi: t.unvoidBody,
                      catatan: t.voidNote,
                      tombol: t.unvoid,
                      wajib: true,
                      aksi: "question-unvoid",
                      badan: { id: s.id },
                      sukses: t.unvoidDone,
                      soal: s.title,
                  }
                : {
                      judul: t.voidTitle,
                      isi: t.voidBody,
                      catatan: t.voidNote,
                      contoh: t.voidNotePh,
                      tombol: t.voidIt,
                      wajib: true,
                      aksi: "question-void",
                      badan: { id: s.id },
                      sukses: t.voidDone,
                      soal: s.title,
                  },
        );
    return (
        <>
            <div className="fbar11" role="group" aria-label={t.scol.q}>
                {(["semua", "logika", "fitb", "kodingan"] as const).map((x) => (
                    <button
                        key={x}
                        type="button"
                        className="chipbtn"
                        aria-pressed={pilih === x}
                        onClick={() => setF(x)}
                    >
                        {x === "semua" ? t.allParts : t.part[x]}
                    </button>
                ))}
                {nCek > 0 && (
                    <button
                        type="button"
                        className="chipbtn"
                        aria-pressed={pilih === "cek"}
                        title={t.checkTip}
                        onClick={() => setF(pilih === "cek" ? "semua" : "cek")}
                    >
                        {t.cekKunci} <span className="n">{nCek}</span>
                    </button>
                )}
            </div>
            {baris.length === 0 ? (
                <StateView kind="empty" title={t.statsEmpty} />
            ) : (
                <div className="tw11">
                    <table className="tbl t11">
                        <thead>
                            <tr>
                                <th>{t.scol.q}</th>
                                <th className="num">{t.scol.n}</th>
                                <th className="num">{t.scol.m}</th>
                                <th className="num">{t.scol.p}</th>
                                <th className="num">{t.scol.w}</th>
                                <th>{t.scol.wrong}</th>
                                <th>{t.scol.act}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {pg.rows.map((s) => (
                                <tr key={s.id}>
                                    <td className="who">
                                        <b>{s.title}</b>
                                        <span className="small">
                                            {t.part[s.part]} · {BK[lang].formats[s.format]} · {BK[lang].langs[s.lang]}
                                        </span>
                                        {/* The columns a phone has no room for */}
                                        <span className="pan-nilai__hp">
                                            {`${t.scol.n} ${s.n} · ${t.scol.m} ${s.m}${s.wrong ? ` · ${t.scol.wrong}: ${salah(lang, s)} (${t.wrongCount(s.wrong.n)})` : ""}`}
                                        </span>
                                    </td>
                                    <td className="num">{s.n}</td>
                                    <td className="num">{s.m}</td>
                                    <td className="total num">{dua(s.pv)}</td>
                                    <td className="num">{dua(s.wv)}</td>
                                    <td className="pan-nilai__salah">
                                        {s.wrong ? (
                                            <>
                                                <span>{salah(lang, s)}</span>
                                                <span className="small">{t.wrongCount(s.wrong.n)}</span>
                                            </>
                                        ) : (
                                            "–"
                                        )}
                                    </td>
                                    <td className="status">
                                        <span className="inline-flex flex-wrap items-center gap-2 max-tablet:justify-end">
                                            {!beku && (
                                                <button
                                                    type="button"
                                                    className="btn btn--small"
                                                    onClick={() => tanya(s)}
                                                >
                                                    {s.voided ? t.unvoid : t.voidIt}
                                                </button>
                                            )}
                                            {s.voided && <Badge tone="danger">{t.voided}</Badge>}
                                            {patutCek(s, aturan) && <Badge tone="warn">{t.check}</Badge>}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            <Pager pg={pg} noun={NOUN[lang].soal} lang={lang} />
            <details className="pan-lipat">
                <summary>{t.baca}</summary>
                <p className="small">{t.statsLede}</p>
            </details>
        </>
    );
}
