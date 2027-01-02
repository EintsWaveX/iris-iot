/** Live Coding as the judge sees it: does it answer, what waits, and what every seat has so far. Nothing is graded by hand. */
import { useState } from "react";
import type { Lang } from "../../../../../lib/language";
import { localeOf } from "../../../../../lib/app";
import { usePoll } from "../../../../../lib/hooks";
import { isFail, recGet, useRecSettings } from "../../../../../lib/recruitment/client";
import type { LccRoom, LccRoomSeat } from "../../../../../lib/recruitment/livecode/api";
import { PENILAIAN_DEFAULT, type PenilaianSetting } from "../../../../../lib/recruitment/exam/marking";
import Pager, { NOUN, usePager } from "../../../../ui/Pager";
import Badge from "../../../../ui/Badge";
import Confirm from "../../../../ui/Confirm";
import LoadView from "../../../../ui/LoadView";
import StateView from "../../../../ui/StateView";
import { TS } from "../tesStrings";
import { kabar, kirim, useSatu } from "./bantu";
import { KO } from "./konsolStrings";

function Soal({ lang, s }: { lang: Lang; s: LccRoomSeat }) {
    const t = KO[lang].judge;
    if (!s.dealt) return <span className="small">{t.tanpaSoal}</span>;
    if (!s.waiting && !s.macet && s.problems.every((p) => p.passed === null))
        return <span className="small">{t.tanpaKirim}</span>;
    return (
        <span className="inline-flex flex-wrap items-center gap-1.5 tabular-nums">
            {s.problems.map((p, i) => {
                const rinci = [`${p.title}: ${p.got} / ${p.points}`, p.lost > 0 && t.potong(p.lost, p.fails)]
                    .filter(Boolean)
                    .join(", ");
                return (
                    <span
                        key={p.problemId}
                        className={`tag${p.passed !== null && p.passed === p.total ? " tag--ok" : ""}`}
                        title={rinci}
                    >
                        {`${i + 1}: ${p.passed === null || p.total === null ? "–" : `${p.passed}/${p.total}`}`}
                        <span className="sr">{rinci}</span>
                    </span>
                );
            })}
            {s.macet > 0 && <Badge tone="danger">{t.hilang(s.macet)}</Badge>}
            {s.waiting > 0 && <Badge tone="warn">{t.menunggu}</Badge>}
        </span>
    );
}

export default function Judge({
    lang,
    id,
    selesai,
}: {
    lang: Lang;
    id: number;
    /** Only then can its waiting jobs be given up on */ selesai: boolean;
}) {
    const t = KO[lang].judge,
        j = TS[lang].judge,
        ang = (n: number) => n.toLocaleString(localeOf(lang), { maximumFractionDigits: 1 });
    const [tanya, setTanya] = useState(false);
    const { sibuk, satu } = useSatu();
    const setelan = useRecSettings();
    const poll = usePoll<LccRoom>(
        async () => {
            const r = await recGet<LccRoom & { ok: true }>("lcc-room", { id: String(id) });
            if (isFail(r)) throw new Error(String(r.status || 408));
            return r;
        },
        60_000,
        true,
        ["recroom", "recjudge"],
        300,
    );
    const d = poll.data;
    const pg = usePager(d?.seats ?? [], { id: "judge", size: 20, reset: [id] });
    if (!d) return <LoadView lang={lang} poll={poll} loading={t.memuat} failed={t.gagal} />;

    const menunggu = d.seats.reduce((n, s) => n + s.waiting, 0),
        bisa = selesai && d.info.canWorkers;
    const tutupMenit =
        (setelan.data?.settings.find((s) => s.key === "penilaian")?.value as PenilaianSetting | undefined)
            ?.judgeTutup ?? PENILAIAN_DEFAULT.judgeTutup;
    const antrean = (aksi: "lcc-flush" | "lcc-rejudge", kata: (n: number) => string) =>
        satu(async () => {
            const r = await kirim<{ ok: true; count: number }>(lang, aksi, { id });
            if (r) kabar(kata(r.count));
            setTanya(false);
            poll.refresh();
        });
    return (
        <div className="pan-judge">
            <section className="card">
                <div className="pan-judge__atas">
                    <Badge tone={d.judgeReady ? "ok" : "warn"}>{d.judgeReady ? t.siap : t.belum}</Badge>
                    <b>{j.antreanIsi(d.queue.waiting, d.queue.running)}</b>
                    <span className="small">
                        {[d.info.host, d.info.avgMs !== null && j.rataIsi(ang(d.info.avgMs / 1000))]
                            .filter(Boolean)
                            .join(" · ")}
                    </span>
                </div>
                {!d.judgeReady && (!selesai || menunggu > 0) && (
                    <div className="gbanner gbanner--warn" role="status">
                        <p>{t.belumIsi}</p>
                    </div>
                )}
                {bisa && menunggu > 0 && (
                    <div className="pan-judge__baris">
                        <p className="small">{t.sendiri(tutupMenit)}</p>
                        <button type="button" className="btn btn--small" onClick={() => setTanya(true)}>
                            {t.tutup}
                        </button>
                    </div>
                )}
                {d.macet > 0 && (
                    <div className="pan-judge__baris">
                        <p>{t.macet(d.macet)}</p>
                        {bisa && (
                            <button
                                type="button"
                                className="btn btn--small"
                                disabled={sibuk}
                                aria-busy={sibuk || undefined}
                                onClick={() => void antrean("lcc-rejudge", t.diulang)}
                            >
                                {t.ulang}
                            </button>
                        )}
                    </div>
                )}
            </section>
            {d.seats.length === 0 ? (
                <StateView kind="empty" title={t.kosong} />
            ) : (
                <div className="tw11">
                    <table className="tbl t11">
                        <thead>
                            <tr>
                                <th>{t.peserta}</th>
                                <th>{t.soal}</th>
                                <th className="num">{t.nilai(ang(d.cap))}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {pg.rows.map((s) => (
                                <tr key={s.seatId}>
                                    <td className="who">
                                        <b>{s.nama}</b>
                                        <span className="small">
                                            {[s.no !== null && t.kursi(s.no), s.draf > 0 && t.draf(s.draf)]
                                                .filter(Boolean)
                                                .join(" · ")}
                                        </span>
                                    </td>
                                    <td className="status">
                                        <Soal lang={lang} s={s} />
                                    </td>
                                    <td className="total num">{ang(s.got)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            <Pager pg={pg} noun={NOUN[lang].peserta} lang={lang} />
            {tanya && (
                <Confirm
                    lang={lang}
                    danger
                    busy={sibuk}
                    title={t.tutupTanya}
                    body={t.tutupIsi(menunggu)}
                    no={TS[lang].batal}
                    yes={t.tutup}
                    onNo={() => setTanya(false)}
                    onYes={() => void antrean("lcc-flush", t.ditutup)}
                />
            )}
        </div>
    );
}
