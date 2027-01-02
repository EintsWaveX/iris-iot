/** How many CaAs are still in at each stage; during registration and Berkas also their documents and the sign-ups per day. */
import type { Lang } from "../../../../lib/language";
import { addDays, daysBetween } from "../../../../lib/recruitment/calendar";
import { berkasCounts, funnelOf, perHari } from "../../../../lib/recruitment/funnel";
import type { Where } from "../../../../lib/recruitment/next-step";
import { STAGES, type CandidateRow, type RecEvent } from "../../../../lib/recruitment/types";
import { tgl } from "../../waktu";
import { LK } from "./langkahKata";
import { namaTahap } from "./tahap";

const HARI = 12;

export default function Corong({
    lang,
    rows,
    where,
    events,
    hariIni,
}: {
    lang: Lang;
    rows: readonly CandidateRow[];
    where: Where;
    events: readonly RecEvent[];
    hariIni: string;
}) {
    const t = LK[lang],
        h = berkasCounts(rows),
        kini = where.stage === "daftar" ? -1 : STAGES.indexOf(where.stage);
    const tahap = [
        {
            stage: "daftar" as const,
            st: kini < 0 ? "kini" : "sudah",
            n: h.total,
            dari: h.total,
            out: 0,
        },
        ...funnelOf(rows).map((f, i) => ({
            stage: f.stage,
            st: i < kini || (i === kini && where.phase === "announced") ? "sudah" : i === kini ? "kini" : "nanti",
            n: f.reached - f.out,
            dari: f.reached,
            out: f.out,
        })),
    ];
    const buka =
        where.stage === "daftar" && where.phase === "open"
            ? events
                  .filter((e) => e.gates.includes("daftar"))
                  .map((e) => e.startsOn)
                  .sort()[0]
            : undefined;
    const hari = perHari(rows, hariIni, HARI),
        maks = Math.max(1, ...hari);
    return (
        <section className="card" data-corong="" aria-labelledby="corong-h">
            <h2 id="corong-h">{t.corong}</h2>
            <p className="small">{t.corongIsi}</p>
            <ol className="pan-rgtahap">
                {tahap.map((f) => (
                    <li key={f.stage} data-st={f.st} aria-current={f.st === "kini" ? "step" : undefined}>
                        <b>{f.st === "nanti" ? "-" : f.n}</b>
                        <span>{f.stage === "daftar" ? t.daftar : namaTahap(f.stage, lang)}</span>
                        {f.st !== "nanti" && f.out > 0 && <span className="small">{t.gugur(f.out)}</span>}
                        <i
                            aria-hidden="true"
                            style={{
                                ["--w" as string]: `${f.st === "nanti" ? 0 : Math.round((f.n / Math.max(1, f.dari)) * 100)}%`,
                            }}
                        />
                    </li>
                ))}
            </ol>
            {(where.stage === "daftar" || where.stage === "berkas") && h.total > 0 && (
                <div className="pan-rgberkas">
                    <dl className="figs" data-berkas="">
                        {[
                            [t.verif, h.verified],
                            [t.cek, h.waiting],
                            [t.revisi, h.fix],
                            ...(h.out ? [[t.out, h.out]] : []),
                        ].map(([k, v]) => (
                            <div key={k}>
                                <dt>{k}</dt>
                                <dd>{v}</dd>
                            </div>
                        ))}
                    </dl>
                    {buka && (
                        <div data-perhari="">
                            <h3>{t.perHari}</h3>
                            <p className="small">{t.perHariIsi(h.total, daysBetween(buka, hariIni) + 1)}</p>
                            <ol className="pan-rghari">
                                {hari.map((v, i) => {
                                    const d = t.titik(tgl(addDays(hariIni, i - HARI + 1), lang), v);
                                    return (
                                        <li key={i} data-n={v} title={d}>
                                            <span className="sr">{d}</span>
                                            <i
                                                aria-hidden="true"
                                                style={{ ["--h" as string]: `${(v / maks) * 100}%` }}
                                            />
                                        </li>
                                    );
                                })}
                            </ol>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}
