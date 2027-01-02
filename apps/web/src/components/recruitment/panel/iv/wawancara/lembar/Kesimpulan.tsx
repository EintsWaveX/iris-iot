/** Step 2 of the sheet: a level of one's own per parameter, and the conclusion the examiners write together. */
import type { Lang } from "../../../../../../lib/language";
import { SHEET_CONCL_MAX, SHEET_TEXT_MAX, viewSheets } from "../../../../../../lib/recruitment/interview/interview";
import Badge from "../../../../../ui/Badge";
import Field from "../../../../../ui/Field";
import { bi } from "../../ivStrings";
import { LM } from "../../lembarStrings";
import { LB } from "./lembarKata";
import type { LembarKu } from "./useLembar";

export default function Kesimpulan({
    lang,
    s,
    tulis,
    menilai,
}: {
    lang: Lang;
    s: LembarKu;
    tulis: boolean;
    /** They have levels of their own here; anybody else reads the examiners' */ menilai: boolean;
}) {
    const L = LM[lang],
        t = LB[lang],
        d = s.d!,
        tpl = d.template;
    const lembar = menilai
        ? []
        : viewSheets({
              meKode: d.pair.find((p) => p.nim === d.me)?.kode ?? "",
              mine: d.mine,
              others: d.others,
          });
    return (
        <>
            {menilai && tpl.hideLevels && d.pair.length > 1 && <p className="small m-0">{t.privat}</p>}
            <div className="pan-lwpar">
                {tpl.params.map((p) => (
                    <section key={p.key} className="card">
                        <div className="card__head">
                            <h3>{bi(p.label, lang)}</h3>
                        </div>
                        {p.ind.length > 0 && <p className="small">{p.ind.map((x) => bi(x, lang)).join(" · ")}</p>}
                        <div
                            className="pan-lwlv"
                            data-key={`lv-${p.key}`}
                            role="group"
                            aria-label={`${bi(p.label, lang)}, ${menilai ? L.myLevel : t.tingkatPenguji}`}
                        >
                            {menilai ? (
                                <div className="seg">
                                    {Array.from({ length: p.max - p.min + 1 }, (_, i) => p.min + i).map((n) => (
                                        <button
                                            key={n}
                                            type="button"
                                            aria-pressed={s.isi.levels[p.key] === n}
                                            disabled={!tulis}
                                            onClick={() =>
                                                s.ubah((x) => ({ ...x, levels: { ...x.levels, [p.key]: n } }))
                                            }
                                        >
                                            <b>{n}</b>
                                            <span>{bi(tpl.levels[n - p.min], lang)}</span>
                                        </button>
                                    ))}
                                </div>
                            ) : lembar.length ? (
                                <ul className="pan-baris">
                                    {lembar.map((x) => (
                                        <li key={x.kode}>
                                            <span>
                                                <b className="mono">{x.kode}</b>{" "}
                                                {x.levels[p.key] == null
                                                    ? L.notYet
                                                    : `${x.levels[p.key]} ${bi(tpl.levels[x.levels[p.key] - p.min], lang)}`}
                                            </span>
                                            {!x.sentAt && <Badge tone="muted">{t.belumKirim}</Badge>}
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="small">{t.belumAdaTingkat}</p>
                            )}
                        </div>
                        <div data-key={`cl-${p.key}`}>
                            <Field label={L.sharedConcl}>
                                <textarea
                                    maxLength={SHEET_CONCL_MAX}
                                    value={s.isi.concl[p.key] ?? ""}
                                    readOnly={!tulis}
                                    placeholder={tulis ? bi(p.eg, lang) : undefined}
                                    onChange={(e) => {
                                        const v = e.target.value;
                                        s.ubah((x) => ({ ...x, concl: { ...x.concl, [p.key]: v } }), v);
                                    }}
                                />
                            </Field>
                        </div>
                    </section>
                ))}
                <section className="card">
                    <div className="card__head">
                        <h3>{L.other}</h3>
                    </div>
                    <textarea
                        aria-label={L.other}
                        maxLength={SHEET_TEXT_MAX}
                        value={s.isi.other}
                        readOnly={!tulis}
                        placeholder={tulis ? L.otherPh : undefined}
                        onChange={(e) => {
                            const v = e.target.value;
                            s.ubah((x) => ({ ...x, other: v }), v);
                        }}
                    />
                </section>
            </div>
        </>
    );
}
