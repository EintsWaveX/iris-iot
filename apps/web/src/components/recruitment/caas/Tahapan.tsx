/** The eight stages as a calm list, done to next (mockup 13), each with the date that matters; a date the server holds back reads "belum diumumkan". */
import { CheckIcon, StarIcon, XIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../lib/kelas";
import { bisaGeser } from "../../../lib/recruitment/calendar";
import { tahapan } from "../../../lib/recruitment/sekarang";
import type { CandidateSelf, RecEvent } from "../../../lib/recruitment/types";
import { REC } from "../recruitmentStrings";
import { kapanAcara, tgl } from "../waktu";
import { CAAS } from "./caasStrings";

export default function Tahapan({
    lang,
    events,
    cand,
}: {
    lang: Lang;
    events: RecEvent[];
    cand: CandidateSelf | null;
}) {
    const t = CAAS[lang].tahapan;
    const akhir =
        cand &&
        (cand.status === "accepted"
            ? "selesai"
            : cand.status === "out" || cand.status === "withdrawn"
              ? "berhenti"
              : undefined);
    return (
        <section className="card" id="tahapan" aria-labelledby="th-h">
            <div className="card__head">
                <h2 id="th-h">{t.judul}</h2>
                <span className="small">{cand ? t.ringkas : t.tamu}</span>
            </div>
            <ol className="rk-tahap">
                {tahapan(events, cand?.stage ?? null, akhir || undefined).map((x, i) => {
                    const a = x.acara;
                    const kapan = a
                        ? (x.hasil ? t.hasil(tgl(a.startsOn, lang)) : kapanAcara(a, lang)) +
                          (bisaGeser(x.key) ? ` · ${t.geser}` : "")
                        : t.belum;
                    const berhenti = cand?.status === "withdrawn" ? t.mundur : t.berhenti;
                    return (
                        <li key={x.key} data-st={x.keadaan} aria-current={x.keadaan === "kini" ? "step" : undefined}>
                            <span className="rk-tahap__m" aria-hidden="true">
                                {x.keadaan === "lewat" ? (
                                    <CheckIcon />
                                ) : x.keadaan === "kini" ? (
                                    <StarIcon />
                                ) : x.keadaan === "berhenti" ? (
                                    <XIcon />
                                ) : (
                                    i + 1
                                )}
                            </span>
                            <span>
                                <b>
                                    {REC[lang].stage[x.key]}
                                    {x.keadaan === "lewat" && <span className="sr">, {t.lewat}</span>}
                                </b>
                                <span className="small">
                                    {x.keadaan === "berhenti"
                                        ? berhenti
                                        : x.keadaan === "kini"
                                          ? a
                                              ? `${t.kini} · ${kapan}`
                                              : t.kini
                                          : kapan}
                                </span>
                            </span>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
}
