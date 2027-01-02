/** Nilaiku: one row per attended session, the semester's modules, and only scores that were sent (Kirim Nilai). */
import { useState } from "react";
import { MODUL_NAMA, href } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { modulLabel } from "../../lib/labels";
import { NILAI_KOMPONEN } from "../../lib/scores/components";
import { barisNilai, umpanDi } from "../../lib/session/practicum-history";
import { tanggalPanjang, type TpSaya, useTpSaya } from "../tp/shared";
import Badge from "../ui/Badge";
import { DS } from "./dashStrings";
import { DB } from "./dasborStrings";
import type { Praktikum, Tampilan } from "./jenis";
import { poinNomor } from "../../lib/tp/tp";
import Dialog from "../ui/Dialog";

/** One module's TP, a mark and the grader's note per question. */
function TpNilai({ lang, modul, onClose }: { lang: Lang; modul: number; onClose: () => void }) {
    const v = DB[lang];
    const { data, errors } = useTpSaya(true, modul);
    const m = data?.modul.find((x) => x.modul === modul);
    return (
        <Dialog
            open
            onClose={onClose}
            size="wide"
            title={v.tpJudul(modulLabel(modul, lang))}
            sub={m?.total != null ? v.tpSub(m.total, m.dinilaiOleh) : undefined}
            lang={lang}
            actions={
                <a className="btn" href={href(lang, `/modules/${modul}?step=tp`)}>
                    {v.tpSoal}
                </a>
            }
        >
            {data ? (
                <ol className="das-soal">
                    {data.nomor.map((no) => {
                        const x = m?.skor?.[no];
                        return (
                            <li key={no}>
                                <span className="mono">{no}</span>
                                <span>
                                    {data.soal?.[no - 1]?.teks}
                                    {x?.catatan && <span className="small">{x.catatan}</span>}
                                </span>
                                <b className="mono">
                                    {x?.skor ?? "-"}/{poinNomor(no)}
                                </b>
                            </li>
                        );
                    })}
                </ol>
            ) : (
                <p aria-busy={!errors}>{errors ? DS[lang].gagal : v.memuat}</p>
            )}
        </Dialog>
    );
}

export default function Nilaiku({
    lang,
    list,
    jumlah,
    tp,
    go,
}: {
    lang: Lang;
    list: Praktikum[];
    /** Modules this semester. */ jumlah: number;
    tp: TpSaya | null;
    go: (v: Tampilan) => void;
}) {
    const t = DS[lang];
    const v = DB[lang];
    const [soal, setSoal] = useState<number | null>(null);
    const umpan = umpanDi(list.filter((p) => p.status === "selesai"));
    const rata = list.flatMap((p) => (p.rataRata == null ? [] : [p.rataRata]));
    const isi = (p: Praktikum) => {
        if (!p.skor)
            return (
                <td colSpan={9} className="das-belum">
                    {p.status === "selesai" ? t.menungguNilai : t.berjalan}
                </td>
            );
        return (
            <>
                {NILAI_KOMPONEN.map((k) => {
                    const x = p.skor?.[k];
                    return (
                        <td key={k} data-l={v.komponen[k]} className="mono">
                            {x == null ? (
                                <span className="das-belum">{v.belum}</span>
                            ) : k === "TP" && tp?.modul.some((m) => m.modul === p.modul && m.skor) ? (
                                <button
                                    type="button"
                                    className="das-tpb"
                                    aria-label={v.tpBuka(modulLabel(p.modul, lang), x)}
                                    onClick={() => setSoal(p.modul)}
                                >
                                    {x}
                                </button>
                            ) : (
                                x
                            )}
                        </td>
                    );
                })}
                <td data-l={v.rata} className="mono">
                    <b>{p.rataRata ?? "-"}</b>
                </td>
            </>
        );
    };
    return (
        <div className="grid gap-4">
            <p className="small prsub">{t.nilaikuHint}</p>
            <table className="ntbl">
                <thead>
                    <tr>
                        {[v.modul, ...NILAI_KOMPONEN.map((k) => v.komponen[k]), v.rata, v.umpan].map((h) => (
                            <th key={h} scope="col">
                                {h}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {barisNilai(list, jumlah).map(({ modul, sesi: p }) => (
                        <tr key={p ? `s${p.sesiId}` : `m${modul}`}>
                            <th scope="row">
                                {p ? (
                                    <button
                                        type="button"
                                        className="das-mod"
                                        onClick={() => go({ v: "summary", sesi: p.sesiId })}
                                    >
                                        <b>{modulLabel(modul, lang)}</b>{" "}
                                        <span className="small">{MODUL_NAMA[modul]}</span>{" "}
                                        <span className="small">
                                            {tanggalPanjang(`${p.tanggal}T00:00:00+07:00`, lang)}
                                        </span>
                                    </button>
                                ) : (
                                    <span className="das-mod">
                                        <b>{modulLabel(modul, lang)}</b>{" "}
                                        <span className="small">{MODUL_NAMA[modul]}</span>
                                    </span>
                                )}
                            </th>
                            {p ? (
                                isi(p)
                            ) : (
                                <td colSpan={9} className="das-belum">
                                    {t.belumIkut}
                                </td>
                            )}
                            <td data-l={v.umpan}>
                                {p?.sudahUmpanBalik && <Badge tone="ok">{v.terkirim}</Badge>}
                                {p && p.sesiId === umpan && (
                                    <button
                                        type="button"
                                        className="btn btn--small"
                                        onClick={() => go({ v: "feedback", sesi: p.sesiId })}
                                    >
                                        {t.beriUmpan}
                                    </button>
                                )}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {rata.length > 0 && (
                <p className="das-rata">{v.rataSemua(Math.round(rata.reduce((a, b) => a + b, 0) / rata.length))}</p>
            )}
            {soal !== null && <TpNilai lang={lang} modul={soal} onClose={() => setSoal(null)} />}
        </div>
    );
}
