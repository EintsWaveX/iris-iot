/** The second part of the sheet: the questions by group, what was asked of each, and one answer for the group. */
import type { Lang } from "../../../../../../lib/language";
import type { IvGroup } from "../../../../../../lib/recruitment/interview/interview";
import { berlaku } from "../../../../../../lib/recruitment/interview/teaching";
import Badge from "../../../../../ui/Badge";
import { bi } from "../../ivStrings";
import { LM } from "../../lembarStrings";
import type { LembarKu } from "../../wawancara/lembar/useLembar";
import Isian, { jawab } from "./isi";
import { LK } from "./lembarKata";

function Kelompok({ lang, s, g, tulis }: { lang: Lang; s: LembarKu; g: IvGroup; tulis: boolean }) {
    const t = LK[lang],
        L = LM[lang],
        { cond, template } = s.d!,
        ans = s.isi.answers;
    const soal = template.questions.filter((q) => q.g === g.key && berlaku(q.only, cond)),
        wajib = soal.filter((q) => q.prio !== "lewat").length;
    const perlu = g.aturan === undefined ? 0 : typeof g.aturan === "number" ? Math.min(g.aturan, wajib) : wajib,
        ditanya = soal.filter((q) => ans[`_t:${q.id}`]).length;
    return (
        <section className="card pan-lmgrup" data-key={g.key}>
            <div className="card__head">
                <h3>{bi(g.label, lang)}</h3>
                {perlu > 0 && <Badge tone={ditanya >= perlu ? "ok" : "muted"}>{t.minimal(ditanya, perlu)}</Badge>}
            </div>
            {g.aturan !== undefined && <p>{t.aturan(g.aturan)}</p>}
            {g.only && g.only !== "lab" && (
                <p className="small">
                    {L.shownBecause(L.cond[g.only])} {cond[g.only] === null && L.checkData}
                </p>
            )}
            {g.catatan && <p className="small whitespace-pre-line">{bi(g.catatan, lang)}</p>}
            {g.amati && (
                <>
                    <h4>{t.amati}</h4>
                    <ul className="m-0 pl-5 list-disc grid gap-2">
                        {g.amati.map((x, i) => (
                            <li key={i}>{bi(x, lang)}</li>
                        ))}
                    </ul>
                </>
            )}
            <ol className="pan-lmsoal">
                {soal.map((q) => (
                    <li key={q.id}>
                        <label>
                            <input
                                type="checkbox"
                                checked={!!ans[`_t:${q.id}`]}
                                disabled={!tulis}
                                onChange={(e) => jawab(s, `_t:${q.id}`, e.target.checked ? "1" : "")}
                            />
                            <span>
                                {bi(q.t, lang)}
                                {q.h && <small>{bi(q.h, lang)}</small>}
                                {t.prio[q.prio ?? ""] && <small>{t.prio[q.prio ?? ""]}</small>}
                            </span>
                        </label>
                    </li>
                ))}
            </ol>
            <Isian
                kunci={`_j:${g.key}`}
                label={t.jawaban}
                value={ans[`_j:${g.key}`]}
                tulis={tulis}
                contoh={g.contoh && bi(g.contoh, lang)}
                ubah={(v) => jawab(s, `_j:${g.key}`, v, true)}
            />
        </section>
    );
}

export default function Kedua({ lang, s, tulis }: { lang: Lang; s: LembarKu; tulis: boolean }) {
    const d = s.d!,
        catatan = bi(d.template.ajar!.catatanKedua, lang);
    return (
        <>
            {catatan && <p className="whitespace-pre-line">{catatan}</p>}
            <div className="min-[106rem]:columns-2 gap-5">
                {d.template.groups
                    .filter((g) => berlaku(g.only, d.cond))
                    .map((g) => (
                        <Kelompok key={g.key} lang={lang} s={s} g={g} tulis={tulis} />
                    ))}
            </div>
        </>
    );
}
