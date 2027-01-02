/** Laporan, tab Ringkasan: the filtered sessions as four figures, scores per Modul, and the lab's feedback. */
import { Paged } from "../../ui/Pager";
import { getJson, tanggalPanjang } from "../../../lib/app";
import type { Kelas } from "../../../lib/language";
import { usePoll } from "../../../lib/hooks";
import { kelasLabel, modulLabel } from "../../../lib/labels";
import { ikhtisar, type SesiLaporan } from "../../../lib/reports/reports";
import { LABEL_CHIP, type Ringkasan as Umpan } from "../../../lib/session/feedback";
import StateView from "../../ui/StateView";
import { tanggalWib } from "../data";
import { fmt1, pct, type Ctx } from "./umum";

/** The most sessions the feedback route takes at once (api/_lib/session/assignment.ts). */
const MAKS = 1000;

function Batang({ label, v, b, c }: { label: string; v: number | null; b?: boolean; c: Ctx }) {
    return (
        <span className={`bar11${b ? " bar11--b" : ""}${v === null ? " bar11--none" : ""}`}>
            <span className="small">{label}</span>
            <i aria-hidden="true">{v !== null && <b style={{ width: `${v}%` }} />}</i>
            {v === null ? (
                <span className="small muted">{c.l.none}</span>
            ) : (
                <span className="mono">{fmt1(v, c.lang)}</span>
            )}
        </span>
    );
}

/** Lab or Asisten feedback: how the stars spread, the chips, and the comments. */
export function IsiUmpan({ data, c }: { data: Umpan; c: Ctx }) {
    const { t, lang } = c;
    return (
        <>
            <ul className="dist11">
                {[5, 4, 3, 2, 1].map((k) => (
                    <li key={k}>
                        <span className="mono">{k}</span>
                        <i aria-hidden="true">
                            <b style={{ width: `${(data.sebaran[k - 1]! / data.jumlah) * 100}%` }} />
                        </i>
                        <span className="mono small">{data.sebaran[k - 1]}</span>
                    </li>
                ))}
            </ul>
            {data.chips.length > 0 && (
                <p className="chips11">
                    {data.chips.map((x) => (
                        <span key={x.chip} className="badge badge--muted">
                            {LABEL_CHIP[x.chip]?.[lang] ?? x.chip} · {x.n}
                        </span>
                    ))}
                </p>
            )}
            {data.komentar.length > 0 && (
                <>
                    <h3 className="h3">{t.latest}</h3>
                    <Paged items={data.komentar} id="laporan-komentar" size={3} lang={lang}>
                        {(hal) => (
                            <ul className="cm11">
                                {hal.map((k, i) => (
                                    <li key={`${i}-${k.pada}`}>
                                        <p>{k.teks}</p>
                                        <span className="small">{tanggalPanjang(tanggalWib(k.pada), lang)}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Paged>
                </>
            )}
        </>
    );
}

function UmpanLab({ rows, c }: { rows: SesiLaporan[]; c: Ctx }) {
    const { t, l, lang } = c;
    const ids = rows
        .slice(0, MAKS)
        .map((r) => r.id)
        .join(",");
    const { data, errors, refresh } = usePoll(
        async () => {
            const d = await getJson<{ ok: boolean; ringkasan: Umpan }>(
                `/api/session/feedback?scope=lab&sesiIds=${ids}`,
            );
            if (!d.ok) throw new Error("feedback");
            return d.ringkasan;
        },
        300_000,
        ids !== "",
        ["umpan"],
        5_000,
        ids,
    );
    return (
        <section className="card" aria-labelledby="fb11-h">
            <div className="card__head">
                <div>
                    <h2 id="fb11-h">{t.labTitle}</h2>
                    {data && <p className="small">{t.labOf(data.jumlah)}</p>}
                </div>
                {data && data.rataRata !== null && <b className="big11">{fmt1(data.rataRata, lang)}</b>}
            </div>
            {rows.length > MAKS && <p className="small muted">{l.latestN(MAKS)}</p>}
            {!ids || data?.jumlah === 0 ? (
                <p className="muted">{t.noFeedback}</p>
            ) : !data ? (
                <StateView
                    kind={errors ? "error" : "loading"}
                    title={errors ? l.loadFail : l.loading}
                    action={
                        errors ? (
                            <button type="button" className="btn" onClick={() => void refresh()}>
                                {t.retry}
                            </button>
                        ) : undefined
                    }
                />
            ) : (
                <IsiUmpan data={data} c={c} />
            )}
        </section>
    );
}

export default function Ringkasan({ rows, c }: { rows: SesiLaporan[]; c: Ctx }) {
    const { t, l, lang } = c;
    const o = ikhtisar(rows);
    const figs = [
        [l.fig.hadir, o.hadir === null ? null : pct(o.hadir, lang)],
        [l.fig.skor, o.skorRata === null ? null : fmt1(o.skorRata, lang)],
        [l.fig.blank, o.blank === null ? null : pct(o.blank, lang)],
        [l.fig.lab, o.labRata === null ? null : l.of5(fmt1(o.labRata, lang))],
    ];
    return (
        <>
            <dl className="figs figs11">
                {figs.map(([nama, v]) => (
                    <div key={nama}>
                        <dt>{nama}</dt>
                        {v === null ? <dd className="figs__none">{l.none}</dd> : <dd>{v}</dd>}
                    </div>
                ))}
            </dl>
            <div className="ring11">
                <section className="card" aria-labelledby="pm11-h">
                    <div className="card__head">
                        <div>
                            <h2 id="pm11-h">{t.byModul}</h2>
                            <p className="small">{t.byModulSub}</p>
                        </div>
                        <ul className="legend11" aria-label={l.legend}>
                            {(["reguler", "internasional"] as Kelas[]).map((k) => (
                                <li key={k}>
                                    <i
                                        className={`inline-block size-2.5 rounded-full bg-accent${k === "internasional" ? " bg-muted" : ""}`}
                                    />
                                    {kelasLabel(k, lang)}
                                </li>
                            ))}
                        </ul>
                    </div>
                    <ul className="pm11">
                        {o.perModul.map((m) => (
                            <li key={m.modul}>
                                <span className="badge badge--muted">{modulLabel(m.modul, lang)}</span>
                                <span className="grid gap-1.5">
                                    <Batang label={kelasLabel("reguler", lang)} v={m.reguler} c={c} />
                                    <Batang label={kelasLabel("internasional", lang)} v={m.internasional} b c={c} />
                                </span>
                            </li>
                        ))}
                    </ul>
                </section>
                <UmpanLab rows={rows} c={c} />
            </div>
        </>
    );
}
