/** One CaAs's score in full: each examiner's level per parameter, the words they share, the recording and the committee's notes. */
import { useState } from "react";
import type { Lang } from "../../../../../../lib/language";
import type { IvNilaiResponse, IvNilaiRow } from "../../../../../../lib/recruitment/interview/client";
import Drawer from "../../../../../ui/Drawer";
import StateView from "../../../../../ui/StateView";
import { hariSingkat, bilang, wib } from "../../../jadwal/bantu";
import AudioEvidence from "../../AudioEvidence";
import CatatanKhusus from "../../CatatanKhusus";
import { ED, fmtEdit } from "../../editedStrings";
import { bi } from "../../ivStrings";
import { unduhLembarPdf } from "../../lembarPdf";
import { LM } from "../../lembarStrings";
import { PN } from "../../penilaianStrings";
import { satu, Tanda, tempat } from "./bantu";
import { NV } from "./nilaiKata";

export default function Rinci({
    lang,
    r,
    d,
    tutup,
    bukaLembar,
}: {
    lang: Lang;
    r: IvNilaiRow;
    d: IvNilaiResponse;
    tutup(): void;
    bukaLembar(): void;
}) {
    const t = NV[lang],
        p = PN[lang],
        [sibuk, setSibuk] = useState(false);
    const params = r.params ?? d.params,
        ada = r.detail.length > 0;
    /** How far apart two levels are; null when somebody has none there. */
    const beda = (key: string) => {
        const lv = r.detail.map((x) => x.levels[key]);
        return lv.length > 1 && lv.every((x) => x != null) ? Math.max(...lv) - Math.min(...lv) : null;
    };
    const jauh = Math.max(0, ...params.map((x) => beda(x.key) ?? 0));
    const pdf = async () => {
        setSibuk(true);
        const ok = await unduhLembarPdf(r, d, "wawancara", lang).catch(() => false);
        setSibuk(false);
        if (!ok) bilang(p.pdfFail, "danger");
    };
    return (
        <Drawer
            open
            onClose={tutup}
            title={r.nama}
            sub={
                <span className="inline-flex flex-wrap items-center gap-1.5">
                    {tempat(r, lang)} <Tanda lang={lang} r={r} />
                </span>
            }
            lang={lang}
            foot={
                <span className="acts">
                    {ada && (
                        <button
                            type="button"
                            className="btn"
                            disabled={sibuk}
                            aria-busy={sibuk || undefined}
                            onClick={() => void pdf()}
                        >
                            {sibuk ? p.pdfBusy : t.pdf}
                        </button>
                    )}
                    <button type="button" className="btn btn--primary" onClick={bukaLembar}>
                        {t.bukaLembar}
                    </button>
                </span>
            }
        >
            <div className="pan-nilrinci">
                {ada ? (
                    <>
                        <section className="card">
                            <div className="card__head">
                                <h3>{t.lembar}</h3>
                                <span>
                                    {p.cols.mean} <b className="num">{satu(r.mean, lang)}</b>
                                </span>
                            </div>
                            <ul className="pan-nillbr">
                                {r.detail.map((x) => (
                                    <li key={x.by}>
                                        <b className="mono">{x.by}</b>{" "}
                                        <b>{r.sheets.find((s) => s.by === x.by)?.score}</b>{" "}
                                        <span className="small">
                                            {[
                                                x.at &&
                                                    t.dikirim(
                                                        `${hariSingkat(wib(x.at).tanggal, lang)}, ${wib(x.at).jam}`,
                                                    ),
                                                x.editedAt && ED[lang].mark(fmtEdit(x.editedAt, lang), x.edits || 1),
                                            ]
                                                .filter(Boolean)
                                                .join(" · ")}
                                        </span>
                                    </li>
                                ))}
                                {r.sheets.length < r.expected &&
                                    r.waiting.map((x) => (
                                        <li key={x}>
                                            <b className="mono">{x}</b> <span className="small">{p.notYet}</span>
                                        </li>
                                    ))}
                            </ul>
                        </section>
                        <section className="card">
                            <div className="card__head">
                                <h3>{p.bd.param}</h3>
                            </div>
                            <ul className="pan-nilpar">
                                {params.map((x) => {
                                    const n = beda(x.key);
                                    return (
                                        <li key={x.key} data-jauh={(jauh > 0 && n === jauh) || undefined}>
                                            <div>
                                                <b>{bi(x.label, lang)}</b>
                                                {r.detail.map((y) => (
                                                    <span key={y.by}>
                                                        <span className="mono">{y.by}</span>{" "}
                                                        <b>{y.levels[x.key] ?? "–"}</b>
                                                    </span>
                                                ))}
                                                {n !== null && <span className="small">{t.selisih(n)}</span>}
                                            </div>
                                            {r.concl[x.key]?.trim() && <p>{r.concl[x.key]}</p>}
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    </>
                ) : (
                    <StateView kind="empty" title={t.belumAda} body={t.belumAdaIsi} />
                )}
                {r.ba.trim() && (
                    <section className="card">
                        <div className="card__head">
                            <h3>{LM[lang].ba}</h3>
                        </div>
                        <p className="whitespace-pre-wrap">{r.ba}</p>
                    </section>
                )}
                <AudioEvidence id={r.id} lang={lang} />
                {d.tags && <CatatanKhusus stage="wawancara" id={r.id} lang={lang} />}
            </div>
        </Drawer>
    );
}
