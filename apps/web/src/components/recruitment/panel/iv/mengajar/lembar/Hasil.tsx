/** The last part of the sheet: the conclusion, whether the CaAs passes, and what the pair must not forget to say. */
import { useEffect, useRef, useState } from "react";
import { CheckCircleIcon, QuestionIcon, WarningIcon, XCircleIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../../lib/language";
import { bi } from "../../ivStrings";
import { LM } from "../../lembarStrings";
import ResetSheet from "../../ResetSheet";
import Kasus from "../../wawancara/lembar/Kasus";
import type { LembarKu } from "../../wawancara/lembar/useLembar";
import Isian from "./isi";
import { LK } from "./lembarKata";

const M = "mengajar";
/** In the order the form names them */
const VONIS = [
    ["lolos", CheckCircleIcon],
    ["ragu", QuestionIcon],
    ["cut", XCircleIcon],
] as const;

export default function Hasil({
    lang,
    s,
    tulis,
    galat,
    kurang,
}: {
    lang: Lang;
    s: LembarKu;
    tulis: boolean;
    /** What keeps the sheet from going */ galat: string | null;
    /** What was not asked, listed once before it goes */ kurang: string[] | null;
}) {
    const t = LK[lang],
        d = s.d!,
        ajar = d.template.ajar!,
        [catat, setCatat] = useState(false),
        pesan = bi(ajar.pesan, lang);
    const daftar = useRef<HTMLDivElement>(null),
        ada = !!kurang;
    // Otherwise the bar with the button just pressed covers it on a low screen.
    useEffect(() => {
        if (ada) daftar.current?.scrollIntoView({ block: "center" });
    }, [ada]);
    return (
        <>
            <section className="card">
                <div className="card__head">
                    <h3>{t.hasil}</h3>
                </div>
                <Isian
                    kunci="other"
                    label={t.kesimpulan}
                    value={s.isi.other}
                    tulis={tulis}
                    ubah={(v) => s.ubah((x) => ({ ...x, other: v }), v)}
                />
                <div className="fld" data-key="verdict">
                    <span>{t.kelolosan}</span>
                    <div className="pan-lwvonis" role="group" aria-label={t.kelolosan}>
                        {VONIS.map(([v, Ikon], i) => (
                            <button
                                key={v}
                                type="button"
                                data-v={v}
                                aria-pressed={s.isi.verdict === v}
                                disabled={!tulis}
                                onClick={() => s.ubah((x) => ({ ...x, verdict: v }))}
                            >
                                <Ikon aria-hidden="true" />
                                {bi(ajar.hasil[i]!, lang)}
                            </button>
                        ))}
                    </div>
                    {galat && (
                        <span className="fld__error" role="alert">
                            {galat}
                        </span>
                    )}
                </div>
                <Isian
                    kunci="ba"
                    label={t.tambahan}
                    value={s.isi.ba}
                    tulis={tulis}
                    ubah={(v) => s.ubah((x) => ({ ...x, ba: v }), v)}
                />
                {pesan && <p className="small">{pesan}</p>}
                {kurang && (
                    <div ref={daftar} className="pan-catat pan-lmkurang" role="status">
                        <WarningIcon aria-hidden="true" />
                        <div>
                            <b>{t.masihKurang}</b>
                            <ul>
                                {kurang.map((x) => (
                                    <li key={x}>{x}</li>
                                ))}
                            </ul>
                        </div>
                    </div>
                )}
            </section>
            {tulis && (
                <div className="acts flex-wrap justify-end pan-lmlain">
                    <button type="button" className="btn" onClick={() => setCatat(true)}>
                        <WarningIcon aria-hidden="true" />
                        {LM[lang].caseBtn}
                    </button>
                    {d.penuh && d.shared?.startedAt && (
                        <ResetSheet lang={lang} stage={M} id={d.candidate.id} scope="start" onDone={s.muat} />
                    )}
                    {d.penuh && <ResetSheet lang={lang} stage={M} id={d.candidate.id} scope="all" onDone={s.muat} />}
                </div>
            )}
            {catat && <Kasus lang={lang} stage={M} d={d} onClose={() => setCatat(false)} selesai={s.muat} />}
        </>
    );
}
