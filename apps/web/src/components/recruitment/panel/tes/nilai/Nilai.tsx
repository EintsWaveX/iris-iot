/** Penilaian of Tes Tulis: whether the scores are final, what still stops that, and three views (the scores, the questions, how they spread). */
import { useState } from "react";
import { GearIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import { useRecSettings, leaf, recGet } from "../../../../../lib/recruitment/client";
import { PENILAIAN_DEFAULT, type PenilaianSetting } from "../../../../../lib/recruitment/exam/marking";
import { useUrlState } from "../../../../../lib/recruitment/url-state";
import Badge from "../../../../ui/Badge";
import LoadView, { type Waited } from "../../../../ui/LoadView";
import StateView from "../../../../ui/StateView";
import { saat } from "../../../waktu";
import { PN } from "../penilaian/penilaianStrings";
import AturPenilaian from "./AturPenilaian";
import Keputusan, { type Putusan } from "./Keputusan";
import Statistik from "./Statistik";
import TabelNilai from "./TabelNilai";
import type { CSSProperties } from "react";
import { localeOf } from "../../../../../lib/app";
import type { Caps } from "../../../../../lib/recruitment/exam/config";
import type { ScoreRow, ScoresResponse, StatsResponse } from "../../../../../lib/recruitment/exam/score-api";
import { histogram } from "../../../../../lib/recruitment/exam/score-table";
import { tungguJudge } from "./TabelNilai";
import { usePoll } from "../../../../../lib/hooks";

/**
 * The scores on the page (prompt 13): the table and the question statistics
 * through the recruitment API, refetched on the `recscore` siaran topic (a
 * void, a freeze, a decided cut), `recroom` (a room finished), `reclive` (a
 * sheet came in) and `recjudge` (the judge answered), never on a timer of
 * their own. A session that ends leaves what is on the page, and typed in it.
 */
/** Every row of the table, with the freeze it comes from; the room filter is the page's. */
function useScores(enabled: boolean) {
    return usePoll(
        () => leaf(recGet<ScoresResponse>("scores"), true),
        300_000,
        enabled,
        ["recscore", "recroom", "reclive", "recjudge"],
        // During an evening the judge answers all the time.
        3000,
    );
}

/** Per question N, M, p, w and the most picked wrong answer (the bank right). */
function useScoreStats(enabled: boolean) {
    return usePoll(
        () => leaf(recGet<StatsResponse>("score-stats"), true),
        300_000,
        enabled,
        ["recscore", "recroom"],
        500,
    );
}

/** How the scores spread: ten equal ranges for each part and for the total. One series a chart, so one hue; every bar carries its own count. */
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

function Sebaran({ lang, rows, caps }: { lang: Lang; rows: ScoreRow[]; caps: Caps }) {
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

export default function Nilai({ lang }: { lang: Lang }) {
    const t = PN[lang];
    const sc = useScores(true),
        d = sc.data;
    const bank = d?.can.bank === true;
    const st = useScoreStats(bank);
    const setelan = useRecSettings(),
        aturan = setelan.data?.settings.find((s) => s.key === "penilaian");
    const [lihat, setLihat] = useUrlState("lihat", "nilai", ["nilai", "soal", "sebaran"] as const);
    const [putus, setPutus] = useState<Putusan | null>(null);
    const [atur, setAtur] = useState(false);
    const belum = (x: Waited) => <LoadView lang={lang} poll={x} loading={t.memuat} failed={t.gagal} />;
    if (!d) return <div className="v2">{belum(sc)}</div>;

    const beku = d.final,
        nilai = (aturan?.value as PenilaianSetting | undefined) ?? PENILAIAN_DEFAULT;
    const pilihan = bank ? (["nilai", "soal", "sebaran"] as const) : (["nilai", "sebaran"] as const);
    const kini = pilihan.find((x) => x === lihat) ?? "nilai";
    const nama = { nilai: t.tabs.scores, soal: t.tabs.stats, sebaran: t.tabs.spread };
    const segar = () => {
        sc.refresh();
        st.refresh();
    };
    return (
        <div className="v2">
            <div className="pan-nilai">
                <section className="card pan-nilai__kepala">
                    <div className="pan-nilai__atas">
                        <Badge tone={beku ? "ok" : "warn"}>{beku ? t.final : t.provisional}</Badge>
                        <p>
                            {beku
                                ? [t.finalBy(beku.byName ?? beku.by, saat(beku.at, lang)), beku.note]
                                      .filter(Boolean)
                                      .join(". ")
                                : t.lede}
                        </p>
                        <span className="acts">
                            {aturan?.canEdit && (
                                <button
                                    type="button"
                                    className="icon-btn"
                                    aria-label={t.aturan.judul}
                                    title={t.aturan.judul}
                                    onClick={() => setAtur(true)}
                                >
                                    <GearIcon aria-hidden="true" />
                                </button>
                            )}
                            {bank && beku && (
                                <button
                                    type="button"
                                    className="btn"
                                    onClick={() =>
                                        setPutus({
                                            judul: t.unfreezeTitle,
                                            isi: t.unfreezeBody,
                                            catatan: t.unfreezeNote,
                                            tombol: t.unfreezeGo,
                                            wajib: true,
                                            aksi: "score-unfreeze",
                                            badan: { id: beku.id },
                                            sukses: t.opened,
                                        })
                                    }
                                >
                                    {t.unfreeze}
                                </button>
                            )}
                            {bank && !beku && d.blockers.length === 0 && (
                                <button
                                    type="button"
                                    className="btn btn--primary"
                                    onClick={() =>
                                        setPutus({
                                            judul: t.finalizeTitle,
                                            isi: t.finalizeBody,
                                            catatan: t.finalizeNote,
                                            tombol: t.finalizeGo,
                                            wajib: false,
                                            aksi: "score-finalize",
                                            badan: {},
                                            sukses: t.done,
                                        })
                                    }
                                >
                                    {t.finalize}
                                </button>
                            )}
                        </span>
                    </div>
                    {/* Without a single seat the table below says it already, and there is nothing to force. */}
                    {kini === "nilai" && bank && !beku && d.blockers.some((b) => b.kode !== "tanpa_kursi") && (
                        <div className="pan-nilai__halang">
                            <ul>
                                {d.blockers.map((b) => (
                                    <li key={b.kode}>{t.blockers(b)}</li>
                                ))}
                            </ul>
                            <button
                                type="button"
                                className="btn btn--small"
                                onClick={() =>
                                    setPutus({
                                        judul: t.forceTitle,
                                        isi: t.forceBody,
                                        catatan: t.forceNote,
                                        tombol: t.forceGo,
                                        wajib: true,
                                        aksi: "score-finalize",
                                        badan: { force: true },
                                        sukses: t.done,
                                        paksa: true,
                                    })
                                }
                            >
                                {t.force}
                            </button>
                        </div>
                    )}
                </section>
                <div className="seg" data-lihat="" role="group" aria-label={t.tabs.aria}>
                    {pilihan.map((x) => (
                        <button key={x} type="button" aria-pressed={x === kini} onClick={() => setLihat(x)}>
                            {nama[x]}
                        </button>
                    ))}
                </div>
                {d.rows.length === 0 ? (
                    <StateView kind="empty" title={t.empty} />
                ) : kini === "nilai" ? (
                    <TabelNilai
                        lang={lang}
                        rows={d.rows}
                        caps={d.caps}
                        rooms={d.rooms}
                        beku={!!beku}
                        bolehPutus={d.can.board}
                    />
                ) : kini === "sebaran" ? (
                    <Sebaran lang={lang} rows={d.rows} caps={d.caps} />
                ) : st.data ? (
                    <Statistik lang={lang} stats={st.data.stats} beku={!!beku} aturan={nilai} onPutus={setPutus} />
                ) : (
                    belum(st)
                )}
            </div>
            {putus && (
                <Keputusan
                    lang={lang}
                    p={putus}
                    halang={putus.paksa ? d.blockers : []}
                    onClose={() => setPutus(null)}
                    onSaved={segar}
                />
            )}
            {atur && (
                <AturPenilaian lang={lang} value={nilai} onClose={() => setAtur(false)} onSaved={setelan.refresh} />
            )}
        </div>
    );
}
