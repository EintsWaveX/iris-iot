/** Kalender: each module's TP window and practicum week, and the postponed weeks; `pribadi` is a praktikan's own (the server adds their practicum day and extension). A date lists what it holds; two months on a wide screen. */
import { useState } from "react";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { getJson, localeOf, tanggalPanjang } from "../../../lib/app";
import { usePoll } from "../../../lib/hooks";
import type { Lang } from "../../../lib/kelas";
import { acaraPada, bulanGrid, geserBulan, type Acara } from "../../../lib/tp-kalender";
import { KAL } from "../../tp/kalenderStrings";
import { waktuPanjang } from "../../tp/shared";
import StateView from "../../v2/StateView";
import { J } from "../strings";
import { JS } from "./jadwalStrings";
import { hariIni, hariTanggal } from "./tanggal";

export default function Kalender({ lang, pribadi }: { lang: Lang; pribadi?: boolean }) {
    const t = KAL[lang];
    const kini = hariIni();
    const [bulan, setBulan] = useState(kini.slice(0, 7));
    const [pilih, setPilih] = useState(kini);
    const kal = usePoll(
        () =>
            getJson<{ ok: boolean; acara: Acara[] }>("/api/tp/kalender").then((d) =>
                d.ok ? d : Promise.reject(new Error("kalender")),
            ),
        300_000,
        true,
        ["tp", "jadwal"],
    );

    if (!kal.data)
        return kal.errors ? (
            <StateView
                kind="error"
                title={t.gagal}
                action={
                    <button type="button" className="btn btn--primary" onClick={kal.refresh}>
                        {t.coba}
                    </button>
                }
            />
        ) : (
            <div className="h-96 rounded-card bg-surface-1 motion-safe:animate-pulse" aria-busy="true">
                <span className="sr">{JS[lang].loading}</span>
            </div>
        );
    const { acara } = kal.data;
    if (!acara.length) return <StateView kind="empty" title={t.kosong} />;

    const nama = (a: Acara) => (a.jenis === "tunda" ? t.tunda : t[a.jenis](a.modul!));
    const rincian = (a: Acara) => {
        if (a.jenis === "tp")
            return (
                t.bukaTutup(waktuPanjang(a.buka!, lang), waktuPanjang(a.tutup!, lang)) +
                (a.panjang ? ` (${t.diperpanjang})` : "")
            );
        if (a.jenis === "praktikum")
            return (
                (a.jam ? t.pada(tanggalPanjang(a.dari, lang), a.jam) : tanggalPanjang(a.dari, lang)) +
                (a.libur ? ` (${t.libur})` : "")
            );
        return t.sampai(hariTanggal(lang, a.dari), hariTanggal(lang, a.sampai));
    };
    const berikut = acara.filter((a) => a.dari > kini).slice(0, 6);
    const ada = (["modul", "tp", "praktikum", "tunda"] as const).filter((j) => acara.some((a) => a.jenis === j));

    const lembar = (b: string) => {
        const g = bulanGrid(b);
        const judul = new Date(Date.UTC(g.y, g.m - 1, 1)).toLocaleDateString(localeOf(lang), {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
        });
        return (
            <section key={b} className="kbl" aria-label={judul}>
                <h2>{judul}</h2>
                <div className="grid grid-cols-7 gap-1.5">
                    {t.hariPendek.map((h) => (
                        <span key={h} className="t-label text-muted text-center pb-1" aria-hidden="true">
                            {h}
                        </span>
                    ))}
                    {Array.from({ length: g.n }, (_, i) => {
                        const tgl = `${b}-${String(i + 1).padStart(2, "0")}`;
                        const isi = acaraPada(acara, tgl);
                        return (
                            <button
                                key={tgl}
                                type="button"
                                className="kd"
                                style={i === 0 ? { gridColumnStart: g.lead + 1 } : undefined}
                                aria-pressed={pilih === tgl}
                                aria-current={tgl === kini ? "date" : undefined}
                                aria-label={[tanggalPanjang(tgl, lang), ...isi.map(nama)].join(", ")}
                                onClick={() => setPilih(tgl)}
                            >
                                <span>{i + 1}</span>
                                <span className="flex gap-1">
                                    {isi.map((a) => (
                                        <i key={a.kunci} data-ev={a.jenis} />
                                    ))}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </section>
        );
    };

    return (
        <>
            <p className="small prsub">{pribadi ? t.ledeKu : JS[lang].kal}</p>
            <div className="kal">
                <div className="card">
                    <div className="kal__nav">
                        <button
                            type="button"
                            className="icon-btn icon-btn--sm"
                            aria-label={t.bulanLalu}
                            onClick={() => setBulan(geserBulan(bulan, -1))}
                        >
                            <CaretLeftIcon aria-hidden="true" />
                        </button>
                        {bulan !== kini.slice(0, 7) && (
                            <button type="button" className="btn btn--small" onClick={() => setBulan(kini.slice(0, 7))}>
                                {t.bulanIni}
                            </button>
                        )}
                        <button
                            type="button"
                            className="icon-btn icon-btn--sm"
                            aria-label={t.bulanDepan}
                            onClick={() => setBulan(geserBulan(bulan, 1))}
                        >
                            <CaretRightIcon aria-hidden="true" />
                        </button>
                    </div>
                    <div className="kal__dua">
                        {lembar(bulan)}
                        {lembar(geserBulan(bulan, 1))}
                    </div>
                    <p className="kal__leg small">
                        {ada.map((j) => (
                            <span key={j}>
                                <i data-ev={j} />
                                {t.legend[j]}
                            </span>
                        ))}
                    </p>
                </div>
                <aside className="card kal__side">
                    <div aria-live="polite">
                        <span className="lbl">
                            {tanggalPanjang(pilih, lang)}
                            {pilih === kini && ` · ${J[lang].today}`}
                        </span>
                        <ul className="kev">
                            {acaraPada(acara, pilih).map((a) => (
                                <li key={a.kunci}>
                                    <i data-ev={a.jenis} />
                                    <span>
                                        <b>{nama(a)}</b>
                                        <span className="small">{rincian(a)}</span>
                                    </span>
                                </li>
                            ))}
                            {!acaraPada(acara, pilih).length && <li className="small">{t.hariKosong}</li>}
                        </ul>
                    </div>
                    <div>
                        <span className="lbl">{t.berikutnya}</span>
                        {berikut.length ? (
                            <ul className="kev">
                                {berikut.map((a) => (
                                    <li key={a.kunci}>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setBulan(a.dari.slice(0, 7));
                                                setPilih(a.dari);
                                            }}
                                        >
                                            <i data-ev={a.jenis} />
                                            <span>
                                                <b>{nama(a)}</b>
                                                <span className="small">{rincian(a)}</span>
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="small">{t.kosongBerikut}</p>
                        )}
                    </div>
                </aside>
            </div>
        </>
    );
}
