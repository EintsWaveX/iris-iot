/** The evening against its budget: what each part took, what is still planned, now, and the line it should not pass. */
import { useMemo } from "react";
import type { Lang } from "../../../../../lib/kelas";
import type { PartKey } from "../../../../../lib/recruitment/exam-types";
import { budget, roomLeft } from "../../../../../lib/recruitment/room";
import type { ConsoleView } from "../../../../../lib/recruitment/room-api";
import { RG } from "../ruang/ruangStrings";
import { MENIT, pukul } from "./bantu";

export default function Anggaran({ lang, v, now }: { lang: Lang; v: ConsoleView; now: number }) {
    const t = RG[lang],
        { bud } = t.con;
    const b = useMemo(() => budget(v.state, v.config, now), [v.state, v.config, now]);
    const { state: st, config } = v,
        mulai = st.startedAt;
    if (mulai === null || st.stage === "finished") return null;
    const panjang = Math.max(b.budgetMs, b.projectedMs),
        x = (ms: number) => `${(100 * ms) / panjang}%`,
        batas = mulai + b.budgetMs;
    // What the running part has left, then the parts not started, one after another.
    const rencana: { part: PartKey; at: number; d: number }[] = [];
    let at = now;
    for (const part of config.order) {
        const r = st.runs[part];
        const d = r
            ? r.state === "ended"
                ? 0
                : roomLeft(r, now)
            : (part === "livecode" ? config.livecode.minutes : config.parts[part].minutes) * MENIT;
        if (d <= 0) continue;
        rencana.push({ part, at, d });
        at += d;
    }
    // The running part's name stands on the wider of its two halves: what ran, or what is left.
    const awal = b.segments.find((s) => s.end === null),
        belum = !!awal && (rencana[0]?.d ?? 0) > now - awal.start;
    return (
        <div
            className="grid gap-1.5"
            role="img"
            aria-label={`${bud.aria}. ${bud.sum(pukul(mulai), Math.round(b.elapsedMs / MENIT), Math.round(b.plannedLeftMs / MENIT), pukul(mulai + b.projectedMs))}`}
        >
            <div className="pan-angg__jalur">
                {b.segments.map((s) => (
                    <span
                        key={s.part}
                        data-lewat={s.end !== null || undefined}
                        title={t.part[s.part].l}
                        style={{ left: x(s.start - mulai), width: x((s.end ?? now) - s.start) }}
                    >
                        {!(belum && s === awal) && t.part[s.part].s}
                    </span>
                ))}
                {rencana.map((p, i) => (
                    <span
                        key={p.part}
                        data-rencana
                        title={bud.plan(t.part[p.part].l)}
                        style={{ left: x(p.at - mulai), width: x(p.d) }}
                    >
                        {(i > 0 || !awal || belum) && t.part[p.part].s}
                    </span>
                ))}
                <i className="absolute inset-y-0 w-0.5 -ml-px bg-text" style={{ left: x(now - mulai) }} />
                {b.overMs > 0 && (
                    <i
                        className="absolute inset-y-0 w-0.5 -ml-px bg-danger"
                        style={{ left: x(b.budgetMs) }}
                        title={bud.line(pukul(batas))}
                    />
                )}
            </div>
            <div className="flex justify-between font-mono text-[0.78rem] text-muted">
                <span>{pukul(mulai)}</span>
                <span>{pukul(mulai + panjang)}</span>
            </div>
        </div>
    );
}
