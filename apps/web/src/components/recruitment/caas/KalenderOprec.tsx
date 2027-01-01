/** The recruitment calendar a visitor and a CaAs read: one month at a time, as an agenda or as a grid (mockup 13). The server already left out what this viewer may not know. */
import { useMemo, useState } from "react";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { localeOf } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { bulanGrid, geserBulan } from "../../../lib/tp-kalender";
import type { RecEvent } from "../../../lib/recruitment/types";
import { judulAcara, tempatAcara } from "../judul";
import { jamAcara, tgl, useHariIni } from "../waktu";
import { CAAS } from "./caasStrings";

const ACARA: readonly RecEvent["kind"][] = [
    "meeting",
    "test",
    "makeup",
    "interview",
    "work",
    "presentation",
    "teaching",
];

export default function KalenderOprec({ lang, events }: { lang: Lang; events: RecEvent[] }) {
    const t = CAAS[lang].kalender;
    const kini = useHariIni();
    const urut = useMemo(
        () =>
            [...events].sort((a, b) =>
                a.startsOn === b.startsOn ? a.sort - b.sort : a.startsOn < b.startsOn ? -1 : 1,
            ),
        [events],
    );
    const [grid, setGrid] = useState(false);
    const [pilih, setPilih] = useState<string | null>(null);
    // Opens on this month, or where the nearest event is: the next one, else the last.
    const isi = (b: string) => urut.filter((e) => e.startsOn.slice(0, 7) <= b && e.endsOn.slice(0, 7) >= b);
    const dekat = urut.find((e) => e.endsOn >= kini) ?? urut[urut.length - 1];
    const bulan = pilih ?? (isi(kini.slice(0, 7)).length || !dekat ? kini.slice(0, 7) : dekat.startsOn.slice(0, 7));
    const awal = urut.length ? urut[0].startsOn.slice(0, 7) : bulan;
    const akhir = urut.reduce((m, e) => (e.endsOn.slice(0, 7) > m ? e.endsOn.slice(0, 7) : m), bulan);
    const judul = new Date(`${bulan}-01T00:00:00Z`).toLocaleDateString(localeOf(lang), {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
    });
    const g = bulanGrid(bulan);
    const daftar = isi(bulan);
    const rinci = (e: RecEvent) =>
        [
            e.endsOn !== e.startsOn && t.sampai(tgl(e.endsOn, lang)),
            e.dayStart && jamAcara(e, lang),
            tempatAcara(e.place, lang),
            e.internal && t.internal,
        ]
            .filter(Boolean)
            .join(" · ") || jamAcara(e, lang);

    return (
        <section className="card" id="kalender" aria-labelledby="kal-h">
            <div className="card__head">
                <div>
                    <h2 id="kal-h">{t.judul}</h2>
                    <p className="small" aria-live="polite">
                        {judul}
                    </p>
                </div>
                <span className="acts">
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-label={t.sebelum}
                        disabled={bulan <= awal}
                        onClick={() => setPilih(geserBulan(bulan, -1))}
                    >
                        <CaretLeftIcon aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-label={t.sesudah}
                        disabled={bulan >= akhir}
                        onClick={() => setPilih(geserBulan(bulan, 1))}
                    >
                        <CaretRightIcon aria-hidden="true" />
                    </button>
                    <span className="seg" role="group" aria-label={t.tampilan}>
                        <button type="button" aria-pressed={!grid} onClick={() => setGrid(false)}>
                            {t.agenda}
                        </button>
                        <button type="button" aria-pressed={grid} onClick={() => setGrid(true)}>
                            {t.bulan}
                        </button>
                    </span>
                </span>
            </div>
            {grid ? (
                <div className="rk-bulan">
                    {t.hari.map((h) => (
                        <span key={h} className="t-label py-1 text-center text-muted" aria-hidden="true">
                            {h}
                        </span>
                    ))}
                    {Array.from({ length: g.n }, (_, i) => {
                        const d = `${bulan}-${String(i + 1).padStart(2, "0")}`;
                        const ada = daftar.filter((e) => e.startsOn <= d && e.endsOn >= d);
                        return (
                            <span
                                key={d}
                                className="rk-bulan__d"
                                style={i === 0 ? { gridColumnStart: g.lead + 1 } : undefined}
                                data-ada={ada.length ? "" : undefined}
                                aria-current={d === kini ? "date" : undefined}
                            >
                                <b>{i + 1}</b>
                                {ada.map((e) => (
                                    <span key={e.id}>{judulAcara(e, lang)}</span>
                                ))}
                            </span>
                        );
                    })}
                </div>
            ) : daftar.length ? (
                <ol className="rk-agenda">
                    {daftar.map((e) => (
                        <li
                            key={e.id}
                            data-jenis={e.internal ? "internal" : ACARA.includes(e.kind) ? "acara" : "umum"}
                            data-lewat={e.endsOn < kini ? "" : undefined}
                        >
                            <span className="rk-agenda__d">
                                <b>{Number(e.startsOn.slice(8))}</b>
                                <span>{t.hari[(new Date(`${e.startsOn}T00:00:00Z`).getUTCDay() + 6) % 7]}</span>
                            </span>
                            <span>
                                <b>{judulAcara(e, lang)}</b>
                                <span className="small">{rinci(e)}</span>
                            </span>
                        </li>
                    ))}
                </ol>
            ) : (
                <p className="small">{t.kosong}</p>
            )}
        </section>
    );
}
