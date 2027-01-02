/** The first part of the sheet: the plan, notes with the time of the clock, a score per row of the form with its explanation. */
import { useState, type FormEvent } from "react";
import { CheckCircleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../../lib/language";
import { SHEET_CONCL_MAX, SHEET_DRAFT_MAX, type IvParam } from "../../../../../../lib/recruitment/interview/interview";
import { catatanAjar } from "../../../../../../lib/recruitment/interview/teaching";
import { bi } from "../../ivStrings";
import type { LembarKu } from "../../wawancara/lembar/useLembar";
import Isian, { jawab } from "./isi";
import { LK } from "./lembarKata";
import { lewatKini, mmss, Rencana } from "./Waktu";

function Baris({ lang, s, p, tulis }: { lang: Lang; s: LembarKu; p: IvParam; tulis: boolean }) {
    const t = LK[lang],
        nama = bi(p.label, lang),
        kunci = `_s:${p.key}`,
        skor = s.isi.answers[kunci],
        ket = s.isi.concl[p.key];
    const [awal] = useState(!!ket);
    return (
        <div className="pan-lmskor" data-key={p.key}>
            <b>{nama}</b>
            <div className="seg" role="group" aria-label={nama}>
                {Array.from({ length: p.max - p.min + 1 }, (_, i) => p.min + i).map((n) => (
                    <button
                        key={n}
                        type="button"
                        title={bi(s.d!.template.levels[n - p.min]!, lang)}
                        aria-pressed={skor === String(n)}
                        disabled={!tulis}
                        onClick={() => jawab(s, kunci, skor === String(n) ? "" : String(n))}
                    >
                        {n}
                    </button>
                ))}
            </div>
            <details className="pan-lipat" open={awal}>
                <summary>
                    <span aria-label={ket ? t.penjelasanAda : undefined}>{t.penjelasan}</span>
                    {ket && <CheckCircleIcon aria-hidden="true" />}
                </summary>
                <textarea
                    aria-label={`${t.penjelasan}, ${nama}`}
                    maxLength={SHEET_CONCL_MAX}
                    value={ket ?? ""}
                    readOnly={!tulis}
                    onChange={(e) => {
                        const v = e.target.value;
                        s.ubah((x) => ({ ...x, concl: { ...x.concl, [p.key]: v } }), v);
                    }}
                />
            </details>
        </div>
    );
}

export default function Ajar({
    lang,
    s,
    tulis,
    draf: baru,
    setDraf: setBaru,
}: {
    lang: Lang;
    s: LembarKu;
    tulis: boolean;
    /** The note still being typed; the sheet keeps it over its parts */ draf: string;
    setDraf(x: string): void;
}) {
    const t = LK[lang],
        tpl = s.d!.template,
        ajar = tpl.ajar!,
        notes = catatanAjar(s.isi.answers),
        kotak = tulis || !!baru.trim();
    const catat = (e: FormEvent) => {
        e.preventDefault();
        if (!baru.trim()) return;
        jawab(
            s,
            `_n:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
            JSON.stringify({ t: mmss(lewatKini(s).lewat), row: "", text: baru.trim() }),
        );
        setBaru("");
    };
    return (
        <>
            {ajar.rencana.length > 0 && <Rencana lang={lang} s={s} rencana={ajar.rencana} />}
            {(kotak || notes.length > 0) && (
                <section className="card">
                    <div className="card__head">
                        <h3>{t.catatan}</h3>
                    </div>
                    {notes.length > 0 && (
                        <ul className="pan-lmnotes">
                            {notes.map((n) => (
                                <li key={n.id}>
                                    <span className="mono">{n.t}</span>
                                    <span>{n.text}</span>
                                    {tulis && (
                                        <button
                                            type="button"
                                            className="icon-btn icon-btn--sm"
                                            aria-label={t.hapusCatatan(n.text)}
                                            onClick={() => jawab(s, n.id, "")}
                                        >
                                            <TrashIcon aria-hidden="true" />
                                        </button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                    {kotak && (
                        <form className="flex gap-3 max-tablet:flex-col pan-lwku pan-lmcatat" onSubmit={catat}>
                            <input
                                value={baru}
                                readOnly={!tulis}
                                maxLength={SHEET_DRAFT_MAX}
                                aria-label={t.catatanBaru}
                                placeholder={t.catatanContoh}
                                onChange={(e) => setBaru(e.target.value)}
                            />
                            {tulis && (
                                <button type="submit" className="btn">
                                    <PlusIcon aria-hidden="true" />
                                    {t.catat}
                                </button>
                            )}
                        </form>
                    )}
                </section>
            )}
            <section className="card">
                <div className="card__head">
                    <h3>{t.nilai}</h3>
                    <span className="small">{t.nilaiSub(tpl.params[0]!.min, tpl.params[0]!.max, ajar.wajibNilai)}</span>
                </div>
                <details className="pan-lipat pan-lmskala">
                    <summary>{t.skala}</summary>
                    <p>
                        {[...tpl.levels]
                            .map((x, i) => `${tpl.params[0]!.min + i}: ${bi(x, lang)}`)
                            .reverse()
                            .join(" · ")}
                    </p>
                    <p className="small">{t.skalaIsi}</p>
                </details>
                {ajar.rubrik.map((g) => (
                    <div key={g.key} className="pan-lmrubrik" role="group" aria-label={bi(g.label, lang)}>
                        <h4>{bi(g.label, lang)}</h4>
                        {tpl.params
                            .filter((p) => p.g === g.key)
                            .map((p) => (
                                <Baris key={p.key} lang={lang} s={s} p={p} tulis={tulis} />
                            ))}
                    </div>
                ))}
                <Isian
                    kunci="_info"
                    label={t.info}
                    hint={t.infoSub}
                    value={s.isi.answers._info}
                    tulis={tulis}
                    contoh={t.infoContoh}
                    ubah={(v) => jawab(s, "_info", v, true)}
                />
            </section>
        </>
    );
}
