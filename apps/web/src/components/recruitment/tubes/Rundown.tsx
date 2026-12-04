/**
 * The Techmeet rundown as a list: each step's clock range and what happens. The CaAs card and the
 * Panitia's Topik section both show it. The clock follows the calendar's Techmeet start; the step
 * lengths are in `techmeetRundown` (src/lib/recruitment/tubes.ts).
 */
import type { Lang } from "../../../lib/kelas";
import { tanggalWib } from "../../../lib/recruitment/gates";
import { techmeetRundown } from "../../../lib/recruitment/tubes";
import { TUBES } from "./tubesStrings";

const jam = (d: Date) => tanggalWib(d).jam;

export default function Rundown({ lang, start }: { lang: Lang; start: string }) {
  const w = TUBES[lang].run;
  return (
    <ol className="tb-run">
      {techmeetRundown(new Date(start)).map((r, i) => (
        <li key={w.steps[i].t}>
          <span className="tb-run__t num">
            {jam(r.from)}-{jam(r.to)}
          </span>
          <span className="stack" style={{ gap: 0, minWidth: 0 }}>
            <b>{w.steps[i].t}</b>
            <span className="hint">{w.steps[i].n}</span>
            <span className="hint num">
              {w.overtime}: {jam(r.otFrom)}-{jam(r.otTo)}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
