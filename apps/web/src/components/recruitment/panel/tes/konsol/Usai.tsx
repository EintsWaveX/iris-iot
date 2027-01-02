/** The evening is over: how many came, what each part took, and on to the scores. */
import type { Lang } from "../../../../../lib/language";
import { sisaKumpul } from "../../../../../lib/recruitment/exam/console";
import { clock } from "../../../../../lib/recruitment/exam/room";
import type { ConsoleView, RoomLogLine } from "../../../../../lib/recruitment/exam/room-api";
import { RG } from "../ruang/ruangStrings";
import { MENIT, pukul } from "./bantu";
import { KO } from "./konsolStrings";

export default function Usai({
    lang,
    v,
    log,
    now,
    onNilai,
}: {
    lang: Lang;
    v: ConsoleView;
    log: RoomLogLine[];
    now: number;
    onNilai?(): void;
}) {
    const d = RG[lang].con.done,
        t = KO[lang].usai,
        st = v.state;
    const ikut = v.seats.filter((s) => s.checkedIn),
        bagian = v.config.order.filter((p) => st.runs[p]);
    // What a seat still had when it handed in the last part; one that worked to the end had nothing left.
    const akhir = bagian.at(-1);
    const sisa =
        ikut.reduce(
            (n, s) => n + (akhir && s.done[akhir] ? sisaKumpul(st.runs[akhir]!, s.seatId!, s.done[akhir], log) : 0),
            0,
        ) / (ikut.length || 1);
    const angka: [string, string | number][] = [
        [t.hadir, ikut.length],
        [t.absen, v.seats.length - ikut.length],
        [t.kejadian, v.seats.reduce((n, s) => n + s.count, 0)],
        [t.sisa, t.menit(Math.round(sisa / MENIT))],
    ];
    return (
        <section className="card pan-usai" aria-label={t.judul}>
            <div className="card__head">
                <div>
                    <h4>{t.judul}</h4>
                    <p className="small">{(v.room.rehearsal ? d.hintPractice : d.hint)(pukul(st.finishedAt ?? now))}</p>
                </div>
                {onNilai && !v.room.rehearsal && (
                    <button type="button" className="btn btn--primary" onClick={onNilai}>
                        {d.grade}
                    </button>
                )}
            </div>
            <dl className="figs">
                {angka.map(([nama, n]) => (
                    <div key={nama}>
                        <dt>{nama}</dt>
                        <dd>{n}</dd>
                    </div>
                ))}
            </dl>
            {bagian.length > 0 && (
                <div className="tw11">
                    <table className="tbl t11">
                        <thead>
                            <tr>
                                <th>{d.part}</th>
                                <th>{d.ran}</th>
                                <th className="num">{d.minutes}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {bagian.map((p) => {
                                const r = st.runs[p]!,
                                    selesai = r.endedAt ?? now;
                                return (
                                    <tr key={p}>
                                        <td className="who">{RG[lang].part[p].l}</td>
                                        <td className="status">
                                            {pukul(r.startedAt)} {d.until} {pukul(selesai)}
                                        </td>
                                        <td className="total num">{Math.round(clock(r, selesai) / MENIT)}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}
