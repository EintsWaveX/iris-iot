/** How the scores spread: ten equal ranges for each part and for the total. One series a chart, so one hue; every bar carries its own count. */
import type { CSSProperties } from "react";
import type { Lang } from "../../../../../lib/kelas";
import { localeOf } from "../../../../../lib/app";
import type { Caps } from "../../../../../lib/recruitment/exam-config";
import type { ScoreRow } from "../../../../../lib/recruitment/score-api";
import { histogram } from "../../../../../lib/recruitment/score-table";
import { PN } from "../penilaian/penilaianStrings";
import { tungguJudge } from "./TabelNilai";

const tengah = (xs: readonly number[]) => {
    const s = [...xs].sort((a, b) => a - b),
        m = s.length >> 1;
    return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

function Grafik({ lang, nama, cap, nilai }: { lang: Lang; nama: string; cap: number; nilai: number[] }) {
    const t = PN[lang],
        ang = (n: number) => n.toLocaleString(localeOf(lang));
    const kotak = histogram(nilai, cap),
        maks = Math.max(1, ...kotak.map((b) => b.n));
    return (
        <section className="card pan-sebar">
            <h4>{nama}</h4>
            {nilai.length === 0 ? (
                <p className="small">{t.spreadNone}</p>
            ) : (
                <>
                    <p className="small">
                        {t.peserta(nilai.length)} · {t.median} {ang(tengah(nilai))} · {t.average}{" "}
                        {ang(Math.round(nilai.reduce((a, b) => a + b, 0) / nilai.length))}
                    </p>
                    <ul>
                        {kotak.map((b, i) => {
                            // Scores are whole numbers and a range stops before the next one; the last holds the full score.
                            const dari = Math.ceil(b.from),
                                sampai = i === kotak.length - 1 ? cap : Math.ceil(b.to) - 1,
                                kata = t.bin(dari, sampai, b.n);
                            return (
                                <li key={b.from} className="pan-sebar__b" title={kata} aria-label={kata}>
                                    <b>{b.n || ""}</b>
                                    <i style={{ "--t": b.n / maks } as CSSProperties} />
                                    <small>{dari}</small>
                                </li>
                            );
                        })}
                    </ul>
                </>
            )}
        </section>
    );
}

export default function Sebaran({ lang, rows, caps }: { lang: Lang; rows: ScoreRow[]; caps: Caps }) {
    const t = PN[lang];
    // Not scored yet or not taken part: left out, never counted as 0.
    const bagian = (k: "logika" | "fitb" | "kodingan") =>
        rows.filter((r) => !r.parts[k].flag).map((r) => r.parts[k].score);
    const grafik: [string, number, number[]][] = [
        [t.col.logika, caps.parts.logika, bagian("logika")],
        [t.col.fitb, caps.parts.fitb, bagian("fitb")],
        [t.col.debugging, caps.parts.kodingan, bagian("kodingan")],
        [t.col.livecode, caps.livecode, rows.flatMap((r) => (r.livecode !== null && !r.liveFlag ? [r.livecode] : []))],
        [t.col.total, caps.total, rows.filter((r) => !tungguJudge(r)).map((r) => r.total)],
    ];
    return (
        <>
            <p className="small">{t.spreadLede}</p>
            <div className="pan-sebars">
                {/* A part that weighs nothing has no range to draw */}
                {grafik
                    .filter(([, cap]) => cap > 0)
                    .map(([nama, cap, nilai]) => (
                        <Grafik key={nama} lang={lang} nama={nama} cap={cap} nilai={nilai} />
                    ))}
            </div>
        </>
    );
}
