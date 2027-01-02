/** The steps of the Techmeet with their hours: a CaAs reads it on the page of Tubes, Panitia beside the topics. */
import type { Lang } from "../../lib/language";
import { tanggalWib } from "../../lib/recruitment/gates";
import { techmeetRundown } from "../../lib/recruitment/tubes/tubes";
import { TUBES } from "./tubes/tubesStrings";

const jam = (d: Date) => tanggalWib(d).jam;

export default function TechmeetRundown({ lang, mulai }: { lang: Lang; mulai: string }) {
    const w = TUBES[lang].run;
    return (
        <ol className="rk-run">
            {techmeetRundown(new Date(mulai)).map((r, i) => (
                <li key={w.steps[i].t}>
                    <span>{`${jam(r.from)}-${jam(r.to)}`}</span>
                    <div>
                        <b>{w.steps[i].t}</b>
                        <span className="small">{w.steps[i].n}</span>
                        <span className="small">{`${w.overtime}: ${jam(r.otFrom)}-${jam(r.otTo)}`}</span>
                    </div>
                </li>
            ))}
        </ol>
    );
}
