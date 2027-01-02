/**
 * Plotting (phase 3h): who sits in which room on which evening, for every stage with a Pilih Jadwal in the Kalender. One view per job:
 * the rooms, the board, change requests and Susulan; the examiners of a stage are set in its own schedule. Everything is the server's, live.
 */
import { useState } from "react";
import { SlidersHorizontalIcon, UsersThreeIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import { useRecBoard, useRecSettings } from "../../../../lib/recruitment/client";
import type { MakeupStage } from "../../../../lib/recruitment/interview/makeup";
import { useMakeupList } from "../../../../lib/recruitment/interview/makeup-client";
import { bukaBagian } from "../../../../lib/recruitment/panel-tab";
import { pickEvent } from "../../../../lib/recruitment/slots";
import type { RecEvent } from "../../../../lib/recruitment/types";
import { useUrlState } from "../../../../lib/recruitment/url-state";
import LoadView from "../../../ui/LoadView";
import StateView from "../../../ui/StateView";
import Tabs from "../../../ui/Tabs";
import { S2 } from "../../s2Strings";
import Papan from "./Papan";
import Permintaan from "./Permintaan";
import PlotSettings from "./PlotSettings";
import { PL } from "./plotStrings";
import Ruang from "./Ruang";
import Susulan from "./Susulan";

const TAHAP = ["tes_tulis", "wawancara", "mengajar"] as const;
type Tahap = (typeof TAHAP)[number] & MakeupStage;
const BAGIAN = ["slot", "papan", "minta", "susulan"] as const;

export default function Plotting({ lang, events, hariIni }: { lang: Lang; events: RecEvent[]; hariIni: string }) {
    const t = PL[lang];
    const ada = TAHAP.filter((s) => pickEvent(events, s));
    // The first stage that still has an evening to come, its Susulan included.
    const [awal] = useState<Tahap>(
        () =>
            ada.find((s) =>
                events.some(
                    (e) =>
                        e.stage === s &&
                        ["test", "interview", "teaching", "makeup"].includes(e.kind) &&
                        e.endsOn >= hariIni,
                ),
            ) ??
            ada.at(-1) ??
            "tes_tulis",
    );
    const [pilih, setPilih] = useUrlState<Tahap>("plt", awal, TAHAP);
    const stage = ada.includes(pilih) ? pilih : (ada[0] ?? "tes_tulis");
    const [bagian, setBagian] = useUrlState<(typeof BAGIAN)[number]>("pl", "slot", BAGIAN);
    const [atur, setAtur] = useState(false);
    const papan = useRecBoard(stage, ada.length > 0),
        susulan = useMakeupList(stage, ada.length > 0);
    const d = papan.data;
    const bolehAtur = useRecSettings(ada.length > 0).data?.settings.find((x) => x.key === "plotting")?.canEdit;

    if (!ada.length)
        return (
            <div className="v2">
                <div className="pan-plot pan-kosong">
                    <StateView
                        kind="empty"
                        title={t.tanpaPilih}
                        body={t.tanpaPilihIsi}
                        action={
                            <button type="button" className="btn" onClick={() => bukaBagian("kalender")}>
                                {t.kalender}
                            </button>
                        }
                    />
                </div>
            </div>
        );
    const tunggu = d?.requests.filter((r) => r.status === "open").length,
        urus = susulan.data?.rows.filter((r) => r.state === "tunggu" || r.state === "ya").length;
    const tab = { lang, stage, refresh: papan.refresh };
    return (
        <>
            <div className="v2">
                <div className="pan-plot">
                    <div className="pan-plot__atas">
                        {ada.length > 1 ? (
                            <div className="seg" role="group" aria-label={t.tahap}>
                                {ada.map((s) => (
                                    <button
                                        key={s}
                                        type="button"
                                        aria-pressed={s === stage}
                                        onClick={() => setPilih(s)}
                                    >
                                        {S2[lang].cut.stageName[s]}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <span />
                        )}
                        <span className="acts">
                            {stage !== "tes_tulis" && (
                                <button
                                    type="button"
                                    className="btn"
                                    onClick={() => bukaBagian(stage, null, { iv: "jadwal" })}
                                >
                                    <UsersThreeIcon aria-hidden="true" />
                                    {t.kePenguji[stage]}
                                </button>
                            )}
                            {bolehAtur && (
                                <button type="button" className="btn" disabled={!d} onClick={() => setAtur(true)}>
                                    <SlidersHorizontalIcon aria-hidden="true" />
                                    {t.aturan.title}
                                </button>
                            )}
                        </span>
                    </div>
                    <Tabs
                        label={S2[lang].plot.title}
                        value={bagian}
                        onChange={(k) => setBagian(k as typeof bagian)}
                        tabs={BAGIAN.map((k) => ({
                            id: k,
                            label: t.tab[k],
                            ...(k === "minta" && tunggu && { n: tunggu, tone: "warn" as const }),
                            ...(k === "susulan" && urus && { n: urus, tone: "warn" as const }),
                        }))}
                    />
                    {!d ? (
                        <div className="pan-kosong">
                            <LoadView
                                lang={lang}
                                poll={papan}
                                loading={t.muat}
                                failed={t.gagalMuat}
                                body={t.gagalMuatIsi}
                            />
                        </div>
                    ) : bagian === "slot" ? (
                        <Ruang {...tab} data={d} events={events} hariIni={hariIni} />
                    ) : bagian === "papan" ? (
                        <Papan
                            key={stage}
                            {...tab}
                            data={d}
                            ubah={(f) => papan.ubah((x) => x && f(x))}
                            keRuang={() => setBagian("slot")}
                        />
                    ) : bagian === "minta" ? (
                        <Permintaan {...tab} data={d} />
                    ) : bagian === "susulan" ? (
                        <Susulan lang={lang} stage={stage} list={susulan} />
                    ) : null}
                </div>
                {atur && d && (
                    <PlotSettings lang={lang} value={d.aturan} onClose={() => setAtur(false)} onSaved={papan.refresh} />
                )}
            </div>
        </>
    );
}
