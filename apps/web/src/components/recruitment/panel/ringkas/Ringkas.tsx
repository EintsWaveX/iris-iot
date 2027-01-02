/**
 * Ringkasan, where the panel opens: the one thing this person does next with its button and the steps after it,
 * what comes next and what happens today, what else waits, and how many CaAs are still in at each stage.
 */
import { useState } from "react";
import { LihatDiabaikan, TombolAbaikan, useAbaikan } from "../../../ui/Abaikan";
import { CaretRightIcon } from "@phosphor-icons/react";
import { jamServer } from "../../../../lib/clock";
import type { Lang } from "../../../../lib/language";
import { useRecCut } from "../../../../lib/recruitment/client";
import { tahapCuttingAktif } from "../../../../lib/recruitment/admission/cutting";
import { berkasCounts } from "../../../../lib/recruitment/funnel";
import { eventStep, nextSteps, roleOf, whereNow, type Fakta, type Step } from "../../../../lib/recruitment/next-step";
import { alamatCutting, bukaBagian, type Alamat, type PanelTab } from "../../../../lib/recruitment/panel-tab";
import type { PnListResponse } from "../../../../lib/recruitment/admission/api";
import { useRecTerima } from "../../../../lib/recruitment/admission/client";
import {
    CUT_STAGES,
    type CandidateRow,
    type CutStage,
    type EditionResponse,
    type RecEvent,
    type SeatRow,
} from "../../../../lib/recruitment/types";
import { REC } from "../../recruitmentStrings";
import { tgl } from "../../waktu";
import Corong from "./Corong";
import { Berikut, HariIni } from "./Hari";
import { LK } from "./langkahKata";
import { namaTahap } from "./tahap";

/** The divisions that need somebody; the Wakil's chair may stay empty. */
const PERLU = ["ketua", "acara", "akademik", "logistik", "admin", "pdd"] as const;

const akhir = (d: PnListResponse | null, tutup: boolean): Fakta["akhir"] =>
    tutup ? "ditutup" : !d?.terkunci ? "belum" : !d.diumumkan ? "dikonfirmasi" : d.tanpaAkun ? "diumumkan" : "selesai";

/** The first answer has come, or will not. */
const datang = (q: { updatedAt: number | null; errors: number }) => q.updatedAt !== null || q.errors > 1;

export default function Ringkas({
    lang,
    events,
    hariIni,
    edisi,
    rows,
    seats,
    tabs,
    tutup,
    siap,
}: {
    lang: Lang;
    events: RecEvent[];
    hariIni: string;
    edisi: EditionResponse;
    /** null for who may not see the CaAs */
    rows: CandidateRow[] | null;
    seats: SeatRow[] | null;
    tabs: readonly PanelTab[];
    /** The edition is closed */
    tutup: boolean;
    /** What the panel itself reads has come */
    siap: boolean;
}) {
    const abai = useAbaikan(lang);
    const [lihat, setLihat] = useState(false);
    const t = LK[lang],
        hak = edisi.rights,
        terkunci = edisi.kunci ?? {};
    const where = whereNow(events, new Date(jamServer())),
        { stage } = where;
    const cutStage = (CUT_STAGES as readonly string[]).includes(stage) ? (stage as CutStage) : null;
    const bacaCut = !!cutStage && hak?.cuttingPropose === true && !terkunci[cutStage];
    const cut = useRecCut(cutStage ?? "berkas", bacaCut);
    const bacaPn = hak?.accept === true && !!terkunci.mengajar;
    const pn = useRecTerima(bacaPn);
    const c = bacaCut ? cut.data : null,
        berkas = rows && berkasCounts(rows);
    const terisi = PERLU.filter((d) => seats?.some((s) => s.division === d)).length;

    const { now: kini, others } = nextSteps(where, roleOf(edisi.seat?.division ?? null, hak?.seatKetua === true), {
        tabs,
        hak: hak ?? null,
        cuttingBuka: !!cutStage && tahapCuttingAktif(events, hariIni).includes(cutStage),
        terkunci: Object.fromEntries(Object.keys(terkunci).map((k) => [k, true])),
        kursiLengkap: terisi === PERLU.length,
        tunggu: berkas?.waiting ?? null,
        revisi: berkas?.fix ?? null,
        belum: c && !c.belumDikirim ? c.tally.belum : null,
        rekap: c && (cutStage === "tubes" || cutStage === "mengajar") ? !c.belumDikirim : null,
        nilaiFinal: c?.scoreFinal ?? null,
        akhir: akhir(pn.data, tutup),
    });
    const muat = !siap || (bacaCut && !datang(cut)) || (bacaPn && !datang(pn));

    const teks = (x: Step) =>
        t.langkah[x.key]({
            t: namaTahap(x.stage, lang),
            n: x.key === "tellFix" ? (berkas?.fix ?? 0) : (berkas?.waiting ?? 0),
        });
    const nama = (a: Alamat) =>
        a.sub === "cutting" ? t.cutting(REC[lang].nav[a.tab]) : REC[lang].nav[a.sub === "nilai" ? "nilai" : a.tab];
    const e = eventStep(kini, events, hariIni);
    const tanggal =
        e &&
        (e.startsOn > hariIni
            ? t.mulai(tgl(e.startsOn, lang))
            : e.endsOn > hariIni
              ? t.sampai(tgl(e.endsOn, lang))
              : t.hariIni);

    /** How far the step is, when that can be counted. */
    const maju: { n: number; dari: number; kata: string } | null = (() => {
        const isi = (k: keyof typeof t.maju, n: number, dari: number) =>
            dari > 0 ? { n, dari, kata: t.maju[k](n, dari) } : null;
        if (kini.key === "seatPanitia") return isi("kursi", terisi, PERLU.length);
        if (kini.key === "watchApplicants" && berkas) return isi("daftar", berkas.total, edisi.target ?? 0);
        if ((kini.key === "checkWaiting" || kini.key === "followReview") && berkas)
            return isi("berkas", berkas.total - berkas.waiting, berkas.total);
        if ((kini.key === "cutPropose" || kini.key === "cutLock") && c)
            return isi("usul", c.tally.total - c.tally.belum, c.tally.total);
        return null;
    })();

    // What the step above already asks for does not stand here a second time.
    const semuaTunggu: (Alamat & { n: number; kata: string })[] = [];
    if (berkas?.waiting && tabs.includes("kandidat") && kini.key !== "checkWaiting" && kini.key !== "followReview")
        semuaTunggu.push({ tab: "kandidat", sub: null, n: berkas.waiting, kata: t.waiting() });
    if (edisi.plotRequests && tabs.includes("plotting"))
        semuaTunggu.push({
            tab: "plotting",
            sub: null,
            n: edisi.plotRequests,
            kata: t.minta(edisi.plotRequests),
        });
    if (c?.tally.belum && !c.belumDikirim && cutStage && kini.key !== "cutPropose")
        semuaTunggu.push({
            ...alamatCutting(cutStage),
            n: c.tally.belum,
            kata: t.belum(c.tally.belum, namaTahap(cutStage, lang)),
        });

    // The number is part of the key: one more that waits brings the line back.
    const kunciTahap = (x: Alamat & { n: number }) => `rekrut:${x.sub ?? x.tab}:${stage}:${x.n}`;
    const diabaikan = semuaTunggu.filter((x) => abai.punya(kunciTahap(x)));
    const buka = lihat && diabaikan.length > 0;
    const tunggu = buka ? diabaikan : semuaTunggu.filter((x) => !abai.punya(kunciTahap(x)));

    return (
        <div className="v2">
            <div className="pan-ringkas">
                <div>
                    <section className="card pan-rgkini" data-kartu="kini" aria-busy={muat || undefined}>
                        {muat ? (
                            <p className="small" role="status">
                                {t.muat}
                            </p>
                        ) : (
                            <>
                                <h2>{teks(kini)}</h2>
                                <p className="small" data-kapan="">
                                    {kini.key === "watchCalendar"
                                        ? t.kosong
                                        : [t.kini, namaTahap(kini.stage, lang), tanggal].filter(Boolean).join(" · ")}
                                </p>
                                {maju && (
                                    <div className="grid gap-2">
                                        <p data-maju="">{maju.kata}</p>
                                        <span
                                            className="progress h-1.5"
                                            role="progressbar"
                                            aria-label={maju.kata}
                                            aria-valuemin={0}
                                            aria-valuemax={maju.dari}
                                            aria-valuenow={Math.min(maju.n, maju.dari)}
                                        >
                                            <i
                                                style={{
                                                    ["--w" as string]: `${Math.min(100, (maju.n / maju.dari) * 100)}%`,
                                                }}
                                            />
                                        </span>
                                    </div>
                                )}
                                {kini.key !== "watchCalendar" && (
                                    <div className="acts">
                                        <button
                                            type="button"
                                            className="btn btn--primary btn--lg"
                                            data-buka=""
                                            onClick={() => bukaBagian(kini.tab, kini.sub)}
                                        >
                                            {t.buka(nama(kini))}
                                        </button>
                                    </div>
                                )}
                                {others.length > 0 && (
                                    <div data-nanti="">
                                        <h3>{t.nanti}</h3>
                                        <ol className="pan-rgbaris">
                                            {others.map((x) => (
                                                <li key={x.key}>
                                                    <button type="button" onClick={() => bukaBagian(x.tab, x.sub)}>
                                                        <span>{teks(x)}</span>
                                                        <CaretRightIcon aria-hidden="true" />
                                                    </button>
                                                </li>
                                            ))}
                                        </ol>
                                    </div>
                                )}
                            </>
                        )}
                    </section>
                    {!muat && abai.siap && semuaTunggu.length > 0 && (
                        <section className="card" data-kartu="tunggu">
                            <h2>{t.tunggu}</h2>
                            <ul className="pan-rgbaris">
                                {tunggu.map((x) => (
                                    <li key={`${x.tab}${x.sub}`} className="pan-rgabai">
                                        <button type="button" onClick={() => bukaBagian(x.tab, x.sub)}>
                                            <b>{x.n}</b>
                                            <span>{x.kata}</span>
                                            <CaretRightIcon aria-hidden="true" />
                                        </button>
                                        <TombolAbaikan abai={abai} kunci={kunciTahap(x)} />
                                    </li>
                                ))}
                            </ul>
                            <LihatDiabaikan abai={abai} n={diabaikan.length} buka={buka} setBuka={setLihat} />
                        </section>
                    )}
                </div>
                <div>
                    <Berikut lang={lang} events={events} terkunci={terkunci} />
                    <HariIni lang={lang} events={events} hariIni={hariIni} absen={hak?.attendance === true} />
                </div>
                {rows && <Corong lang={lang} rows={rows} where={where} events={events} hariIni={hariIni} />}
            </div>
        </div>
    );
}
