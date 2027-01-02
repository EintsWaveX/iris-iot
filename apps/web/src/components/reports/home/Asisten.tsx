/** Laporan, tab Asisten: who held how many of the filtered sessions, and the semester's attendance (GET hadirrekap). */
import { useEffect } from "react";
import { getJson } from "../../../lib/app";
import { usePoll } from "../../../lib/hooks";
import { beban, type SesiLaporan } from "../../../lib/reports/reports";
import Badge from "../../ui/Badge";
import StateView from "../../ui/StateView";
import { H } from "../hadirStrings";
import { Orang, type Buat, type Ctx } from "./umum";
import { Paged } from "../../ui/Pager";
import { rupiahSingkat } from "../../../lib/team/teaching-attendance";

interface Hadir {
    nim: string;
    tepat: number;
    telat: number;
    mm: number;
    mangkir: number;
    izin: number;
    /** Only on your own row, unless ADS or Admin. */
    potong?: number;
    lupa: number;
    lupaMenyusul: number;
}

function Kehadiran({ c }: { c: Ctx }) {
    const { l, lang, dir } = c;
    const h = H[lang];
    // A busy session day broadcasts often; the semester's sums only need a refresh now and then.
    const { data, errors, refresh } = usePoll(
        async () => {
            const d = await getJson<{ ok: boolean; orang: Hadir[] }>("/api/session/hadirrekap");
            if (!d.ok) throw new Error("hadirrekap");
            return d.orang;
        },
        300_000,
        true,
        ["hadir", "sesi", "laporan"],
        10_000,
    );
    const baris = [...(data ?? [])].sort((a, b) => dir.nama(a.nim).localeCompare(dir.nama(b.nim)));
    const potong = baris.some((r) => r.potong);
    return (
        <section className="card" aria-labelledby="ka11-h">
            <div className="card__head">
                <div>
                    <h2 id="ka11-h">{h.semTitle}</h2>
                    <p className="small">{l.attSub}</p>
                </div>
            </div>
            {!data ? (
                <StateView
                    kind={errors ? "error" : "loading"}
                    title={errors ? h.loadFail : l.loading}
                    action={
                        errors ? (
                            <button type="button" className="btn" onClick={() => void refresh()}>
                                {c.t.retry}
                            </button>
                        ) : undefined
                    }
                />
            ) : !baris.length ? (
                <p className="muted">{h.semNone}</p>
            ) : (
                <Paged items={baris} id="laporan-beban" size={20} lang={lang}>
                    {(hal) => (
                        <div className="tw11">
                            <table className="tbl t11">
                                <thead>
                                    <tr>
                                        <th>{h.colAsisten}</th>
                                        <th>{h.colOnTime}</th>
                                        <th>{h.colLate}</th>
                                        <th>{h.colMm}</th>
                                        <th>{h.colMangkir}</th>
                                        <th>{h.colExcused}</th>
                                        {potong && <th>{h.colCuts}</th>}
                                        <th>{h.colLupa}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {hal.map((r) => {
                                        // On a phone only the first cell has room: it says what is not zero.
                                        const lain = (
                                            [
                                                [h.colLate, r.telat],
                                                [h.colMm, r.mm],
                                                [h.colMangkir, r.mangkir],
                                                [h.colExcused, r.izin],
                                            ] as const
                                        ).filter(([, n]) => n);
                                        return (
                                            <tr key={r.nim}>
                                                <td className="who">
                                                    <Orang nim={r.nim} c={c} />
                                                    {lain.length > 0 && (
                                                        <span className="small desktop:hidden">
                                                            {lain.map(([k, n]) => `${k} ${n}`).join(" · ")}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="total mono">
                                                    {r.tepat}
                                                    <span className="desktop:hidden"> {h.colOnTime.toLowerCase()}</span>
                                                </td>
                                                {[r.telat, r.mm, r.mangkir, r.izin].map((n, i) => (
                                                    <td key={i} className="mono">
                                                        {n || "-"}
                                                    </td>
                                                ))}
                                                {potong && (
                                                    <td className="mono">{r.potong ? rupiahSingkat(r.potong) : "-"}</td>
                                                )}
                                                <td className="status">
                                                    {r.lupa ? (
                                                        <Badge tone="warn">{h.lupaCount(r.lupa, r.lupaMenyusul)}</Badge>
                                                    ) : (
                                                        <span className="max-tablet:hidden">-</span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Paged>
            )}
        </section>
    );
}

export default function Asisten({
    rows,
    hariIni,
    c,
    buat,
}: {
    rows: SesiLaporan[];
    hariIni: string;
    c: Ctx;
    buat: Buat;
}) {
    const { t, l, dir } = c;
    const list = beban(rows, hariIni);
    const maks = Math.max(1, ...list.map((b) => b.sesi));
    const kepala = [t.wl.asisten, l.week, t.wl.sesi, t.wl.kelompok, t.wl.ganda, t.wl.ganti];
    useEffect(() => {
        buat.current = () => ({
            nama: "beban-asisten",
            judul: l.load,
            kepala,
            baris: list.map((b) => [dir.nama(b.nim), b.minggu, b.sesi, b.kelompok, b.ganda, b.ganti]),
        });
    });
    return (
        <>
            <section className="card" aria-labelledby="bb11-h">
                <div className="card__head">
                    <div>
                        <h2 id="bb11-h">{l.load}</h2>
                        <p className="small">{l.loadSub}</p>
                    </div>
                </div>
                {!list.length ? (
                    <p className="muted">{t.noWorkload}</p>
                ) : (
                    <Paged items={list} id="laporan-kehadiran" size={20} lang={c.lang}>
                        {(hal) => (
                            <div className="tw11">
                                <table className="tbl t11">
                                    <thead>
                                        <tr>
                                            {kepala.map((k, i) => (
                                                <th key={k} title={i === 4 ? t.gandaTip : undefined}>
                                                    {k}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {hal.map((b) => (
                                            <tr key={b.nim}>
                                                <td className="who">
                                                    <Orang nim={b.nim} c={c} />
                                                </td>
                                                <td className="mono">{b.minggu || "-"}</td>
                                                <td className="total">
                                                    <span className="bar11 inline-grid grid-cols-[8rem_minmax(2rem,auto)] max-tablet:grid-cols-[4rem_auto]">
                                                        <i aria-hidden="true">
                                                            <b style={{ width: `${(b.sesi / maks) * 100}%` }} />
                                                        </i>
                                                        <span className="mono">{b.sesi}</span>
                                                    </span>
                                                </td>
                                                <td className="mono">{b.kelompok}</td>
                                                <td className="mono">{b.ganda || "-"}</td>
                                                <td className="mono">{b.ganti || "-"}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Paged>
                )}
            </section>
            <Kehadiran c={c} />
        </>
    );
}
