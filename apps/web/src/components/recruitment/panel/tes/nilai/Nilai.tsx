/** Penilaian of Tes Tulis: whether the scores are final, what still stops that, and three views (the scores, the questions, how they spread). */
import { useState } from "react";
import { GearIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/kelas";
import { useRecSettings } from "../../../../../lib/recruitment/client";
import { PENILAIAN_DEFAULT, type PenilaianSetting } from "../../../../../lib/recruitment/penilaian";
import { useScores, useScoreStats } from "../../../../../lib/recruitment/score-client";
import { useUrlState } from "../../../../../lib/recruitment/url-state";
import Badge from "../../../../v2/Badge";
import LoadView, { type Waited } from "../../../../v2/LoadView";
import StateView from "../../../../v2/StateView";
import { saat } from "../../../waktu";
import { PN } from "../penilaian/penilaianStrings";
import AturPenilaian from "./AturPenilaian";
import Keputusan, { type Putusan } from "./Keputusan";
import Sebaran from "./Sebaran";
import Statistik from "./Statistik";
import TabelNilai from "./TabelNilai";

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
