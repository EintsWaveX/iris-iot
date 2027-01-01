/** One attended session: scores once they were sent, the figures, its log and what was captured for the journal. */
import { useEffect, useState } from "react";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { getJson, MODUL_NAMA } from "../../../lib/app";
import { usePoll } from "../../../lib/hooks";
import { rataJurnal, type JRow } from "../../../lib/jurnal-tabel";
import type { Lang } from "../../../lib/kelas";
import { modulLabel } from "../../../lib/labels";
import { NILAI_KOMPONEN } from "../../../lib/nilai-komponen";
import { unduhSketsa } from "../../../lib/unduh-sketsa";
import { getAksesState } from "../../../scripts/modul-akses";
import { CaptureList, useTangkapan } from "../../live/Capture";
import { namaGrup } from "../../schedule/v2/Kode";
import { SessionLog, Trace } from "../../shared/Instruments";
import { tanggalPanjang } from "../../tp/shared";
import PageHeader from "../../v2/PageHeader";
import StateView from "../../v2/StateView";
import { DS } from "../dashStrings";
import { DB } from "./dasborStrings";
import { nomorDi, type Hasil, type ModulInfo, type Tampilan } from "./jenis";

/** The journal column each module's trace follows. */
const JEJAK: Record<number, { key: string; min: number; max: number; unit: string }> = {
    1: { key: "oneway", min: 0, max: 100, unit: " ms" },
    2: { key: "temp", min: 20, max: 35, unit: "°C" },
    3: { key: "pos", min: 0, max: 100, unit: "%" },
    4: { key: "rssi", min: -120, max: -50, unit: "" },
};

export default function Ringkasan({
    lang,
    sesi,
    ended,
    modules,
    go,
}: {
    lang: Lang;
    sesi: number;
    ended?: boolean;
    modules: ModulInfo[];
    go: (v: Tampilan) => void;
}) {
    const t = DS[lang];
    const v = DB[lang];
    const {
        data: h,
        errors,
        refresh,
    } = usePoll(
        () => getJson<Hasil>(`/api/session/results?sesiId=${sesi}`),
        60_000,
        true,
        ["sesi", "nilai", "jurnal"],
        0,
        sesi,
    );
    const modul = h?.sesi?.modul ?? 0;
    const cap = useTangkapan(modul, modul > 0);
    // A sketch holds the worked answers: it downloads only while the journal is open to them.
    const [boleh, setBoleh] = useState<boolean | null>(null);
    useEffect(() => {
        if (modul) void getAksesState(true).then((s) => setBoleh(s.jurnal.includes(modul)));
    }, [modul]);

    const kembali = (
        <button type="button" className="btn" onClick={() => go({ v: "home" })}>
            <ArrowLeftIcon aria-hidden="true" />
            {t.kembali}
        </button>
    );
    if (!h)
        return errors ? (
            <StateView
                kind="error"
                title={t.gagal}
                body={t.gagalP}
                action={
                    <div className="acts">
                        {kembali}
                        <button type="button" className="btn btn--primary" onClick={refresh}>
                            {t.coba}
                        </button>
                    </div>
                }
            />
        ) : (
            <div className="das-tunggu" aria-busy="true">
                <span className="sr">{v.memuat}</span>
                <span />
                <span />
                <span />
            </div>
        );
    if (!h.ok || !h.sesi) return <StateView kind="empty" title={t.fbTidakAda} action={kembali} />;

    const info = modules.find((m) => m.modul === modul);
    const rows = (cap.rows ?? []).filter((r) => r.sesiId === sesi);
    const paket = rows.filter((r) => r.jenis === "paket").map((r) => r.baris as JRow[]);
    // The PC's own average when it has one, else the saved journal table's.
    const delay = h.delayRata ?? (paket[0] ? (rataJurnal(modul, paket[0])[0] ?? null) : null);
    const j = JEJAK[modul];
    const deret = j ? paket.flat().flatMap((b) => (Number.isFinite(Number(b[j.key])) ? [Number(b[j.key])] : [])) : [];
    const nomor = nomorDi(h);
    // Captures belong to the journal, which opens again only with the module's history.
    const tertutup = boleh === false && !!h.linimasa?.some((x) => x.jenis === "tangkap" || x.jenis === "jarak");
    const selesai = h.sesi.status === "selesai";
    return (
        <div className="das-sum">
            <PageHeader
                title={`${modulLabel(modul, lang)} · ${MODUL_NAMA[modul]}`}
                eyebrow={[
                    t.sumEyebrow,
                    nomor && namaGrup(nomor, lang),
                    tanggalPanjang(`${h.sesi.tanggal}T00:00:00+07:00`, lang),
                ]
                    .filter(Boolean)
                    .join(" · ")}
                action={
                    <div className="acts">
                        {info && boleh === false && (
                            <span className="small das-nanti-unduh">
                                {modul >= 4 ? t.unduhNantiAkhir : t.unduhNanti(modulLabel(modul + 1, lang))}
                            </span>
                        )}
                        {kembali}
                        {info && boleh && (
                            <button
                                type="button"
                                className="btn"
                                onClick={() =>
                                    void unduhSketsa(info, lang).then(
                                        (n) => n < info.berkas.length && window.Toast?.show(v.unduhGagal, "danger"),
                                    )
                                }
                            >
                                {t.unduhSketsa}
                            </button>
                        )}
                        {selesai && !h.sudahUmpanBalik && (
                            <button
                                type="button"
                                className="btn btn--primary"
                                onClick={() => go({ v: "feedback", sesi })}
                            >
                                {t.beriUmpan}
                            </button>
                        )}
                    </div>
                }
            />
            {ended && (
                <div className="gbanner" role="status">
                    <p>
                        <b>{t.endBanner}</b> <span>{t.endBannerHint}</span>
                    </p>
                </div>
            )}
            <div className="grid gap-5 items-start desktop:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] wide:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
                <div className="das-col">
                    <section className="card">
                        <div className="card__head">
                            <h2>{t.nilaiH}</h2>
                            {h.rataRata != null && (
                                <p className="das-rata10">
                                    <b className="mono">{h.rataRata}</b> <span className="small">{t.rataSingkat}</span>
                                </p>
                            )}
                        </div>
                        {h.rataRata != null ? (
                            <dl className="das-skor">
                                {NILAI_KOMPONEN.map((k) => (
                                    <div key={k}>
                                        <dt>{v.komponen[k]}</dt>
                                        <dd className="mono">{h.skor?.[k] ?? "-"}</dd>
                                    </div>
                                ))}
                            </dl>
                        ) : (
                            <p className="small">{t.nilaiNanti}</p>
                        )}
                    </section>
                    <section className="card das-data">
                        <div className="card__head">
                            <h2>{t.dataH}</h2>
                        </div>
                        {j && deret.length > 1 && (
                            <Trace
                                values={deret}
                                min={j.min}
                                max={j.max}
                                unit={j.unit}
                                color={`--mod-${modul}`}
                                label={t.tangkapanH}
                                h={96}
                            />
                        )}
                        {cap.rows === null ? (
                            <div className="das-skel" aria-busy="true" />
                        ) : tertutup && !rows.length ? (
                            <p>{v.dataNanti}</p>
                        ) : (
                            <CaptureList lang={lang} modul={modul} rows={rows} />
                        )}
                    </section>
                </div>
                <div className="das-col">
                    <section className="card">
                        <div className="card__head">
                            <h2>{t.hasilH}</h2>
                        </div>
                        <dl className="figs das-figs">
                            <div>
                                <dt>{t.blankBenar}</dt>
                                <dd>
                                    {h.blank?.benar ?? 0} <small>/ {h.blank?.total ?? 0}</small>
                                </dd>
                            </div>
                            <div>
                                <dt>{t.tangkapanSimpan}</dt>
                                <dd>{h.tangkapan ?? 0}</dd>
                            </div>
                            <div>
                                <dt>{t.delayRata}</dt>
                                <dd>
                                    {delay == null ? (
                                        "-"
                                    ) : (
                                        <>
                                            {Math.round(delay)} <small>ms</small>
                                        </>
                                    )}
                                </dd>
                            </div>
                        </dl>
                    </section>
                    <section className="card das-log">
                        <div className="card__head">
                            <h2>{t.logIniH}</h2>
                        </div>
                        <SessionLog items={h.linimasa ?? []} lang={lang} max={9} />
                    </section>
                </div>
            </div>
        </div>
    );
}
