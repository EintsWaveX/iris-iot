/** The TP step for an asisten: the window and how far the class is, the questions with their keys, each class, and where the files are. */
import { useMemo, useState } from "react";
import { WarningIcon } from "@phosphor-icons/react";
import StateView from "../ui/StateView";
import { getJson, href } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/language";
import type { BahasaTp, KeadaanJendela, PolaJendela } from "../../lib/tp/tp";
import { unduhPdfTp } from "../../lib/tp/pdf";
import Jendela from "./Jendela";
import JendelaDialog from "./JendelaDialog";
import Soal from "./Soal";
import { kunciDari, soalDari, ukuran, usePaket, waktuPanjang, type JendelaInfo } from "./shared";
import { TPS } from "./tpStrings";
import Switch from "../ui/Switch";

interface ModulTp {
    ok: boolean;
    jendela: JendelaInfo | null;
    keadaan: KeadaanJendela | null;
    pola: PolaJendela;
    masuk: number;
    peserta: number;
    dinilai: number;
    perKursus: { label: string; peserta: number; masuk: number; ada: boolean }[];
    bolehUbah: boolean;
    /** Files in IRIS, the excluded and the Asisten too. */
    iris: { jumlah: number };
    /** Each server PC's copy of the TP files, as its agent last reported. */
    cermin: {
        serverId: number;
        akar: string;
        berkas: number;
        ukuran: number;
        pada: string | null;
        galat: string | null;
        dilihat: string;
    }[];
}

const Bilah = ({ n, dari }: { n: number; dari: number }) => (
    <progress className="mtp-bilah" value={n} max={dari || 1} aria-label={`${n}/${dari}`} />
);

export default function TpAsisten({ lang, modul }: { lang: Lang; modul: number }) {
    const t = TPS[lang];
    const poll = usePoll(
        () =>
            getJson<ModulTp>(`/api/tp/modul?modul=${modul}`).then((d) => (d.ok ? d : Promise.reject(new Error("tp")))),
        120_000,
        true,
        ["tp"],
        0,
        modul,
    );
    const d = poll.data;
    const [ubah, setUbah] = useState(false);
    if (!d && poll.errors < 2) return <span className="das-skel block h-96" />;
    if (!d)
        return (
            <StateView
                kind="error"
                title={t.gagalMuat}
                action={
                    <button type="button" className="btn btn--primary" onClick={poll.refresh}>
                        {t.coba}
                    </button>
                }
            />
        );
    const angka = [
        { l: t.status.masuk, n: d.masuk, dari: d.peserta || d.masuk },
        { l: t.status.nilai, n: d.dinilai, dari: d.masuk },
    ];
    return (
        <div className="mtp">
            <Jendela lang={lang} modul={modul} j={d.jendela} k={d.keadaan} kosong={t.heroNoneBody}>
                <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pt-4 border-t border-hairline-faint">
                    <dl className="mtp-angka">
                        {angka.map((x) => (
                            <div key={x.l}>
                                <dt>{x.l}</dt>{" "}
                                <dd className="mono">
                                    {x.n} <small>/ {x.dari}</small>
                                </dd>
                                <Bilah n={x.n} dari={x.dari} />
                            </div>
                        ))}
                    </dl>
                    <div className="acts">
                        {d.bolehUbah && (
                            <button type="button" className="btn" onClick={() => setUbah(true)}>
                                {d.jendela?.sumber === "iris" ? t.ubahJendela : t.aturJendela}
                            </button>
                        )}
                        <a className="btn btn--primary" href={href(lang, `/grading?modul=${modul}`)}>
                            {t.nilaiTp}
                        </a>
                    </div>
                </div>
            </Jendela>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(26rem,30rem)] gap-5 items-start max-desktop:grid-cols-[minmax(0,1fr)]">
                <SoalAsisten lang={lang} modul={modul} jendela={d.jendela} />
                <div className="mtp__sisi">
                    <section className="card mtp-kelas">
                        <h2>{t.terkumpulPerKelas}</h2>
                        {d.perKursus.length ? (
                            <ul>
                                {d.perKursus.map((k) => (
                                    <li key={k.label}>
                                        <span>{k.label}</span> <Bilah n={k.masuk} dari={k.peserta} />{" "}
                                        <span className="mono small">
                                            {k.ada ? (
                                                `${k.masuk}/${k.peserta}`
                                            ) : (
                                                <WarningIcon aria-label={t.tidakDitemukan} />
                                            )}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="small">{t.belumAdaKelas}</p>
                        )}
                    </section>
                    <section className="card mtp-salin">
                        <h2>{t.salinanH}</h2>
                        <p>
                            {t.diunggahIris} <b className="mono">{d.iris.jumlah}</b>
                        </p>
                        <div>
                            <span className="lbl">{t.serverPc}</span>
                            {d.cermin.length ? (
                                d.cermin.map((c) => (
                                    <p key={c.serverId}>
                                        <b>{t.cerminBerkas(c.berkas, ukuran(c.ukuran, lang))}</b>
                                        <span className="small mono">{c.akar}</span>
                                        {c.pada && (
                                            <span className="small">
                                                {t.cerminTerakhir(waktuPanjang(c.pada, lang))}
                                            </span>
                                        )}
                                        {c.galat && <span className="small text-danger">{t.cerminGalat(c.galat)}</span>}
                                    </p>
                                ))
                            ) : (
                                <p className="small">{t.cerminBelum}</p>
                            )}
                        </div>
                    </section>
                    <a className="card mtp-atur" href={href(lang, "/tp#pengaturan")}>
                        <b>{t.tabPengaturan}</b>
                        <span className="small">{t.pengaturanKartu}</span>
                    </a>
                </div>
            </div>
            {ubah && (
                <JendelaDialog
                    lang={lang}
                    modul={modul}
                    j={d.jendela}
                    pola={d.pola}
                    onClose={() => setUbah(false)}
                    onSaved={poll.refresh}
                />
            )}
        </div>
    );
}

function SoalAsisten({ lang, modul, jendela }: { lang: Lang; modul: number; jendela: JendelaInfo | null }) {
    const t = TPS[lang];
    const pk = usePaket(modul);
    const paket = pk.data?.paket;
    const [bahasa, setBahasa] = useState<BahasaTp>(lang);
    const [kunciOn, setKunciOn] = useState(false);
    const [pdfJalan, setPdfJalan] = useState(false);
    const soal = useMemo(() => (paket ? soalDari(paket, bahasa) : []), [paket, bahasa]);
    const kunci = useMemo(() => (paket ? kunciDari(paket, bahasa) : null), [paket, bahasa]);
    const unduh = async () => {
        if (!paket || !pk.data) return;
        setPdfJalan(true);
        try {
            const nama = await unduhPdfTp({
                modul,
                bahasa,
                kelas: bahasa === "en" ? "inter" : bahasa === "id" ? "reguler" : null,
                semester: pk.data.semester,
                jendela,
                petunjuk: paket.petunjuk[bahasa],
                soal,
            });
            window.Toast?.show(t.pdfDiunduh(nama), "ok");
        } catch {
            window.Toast?.show(t.pdfGagal, "warn");
        }
        setPdfJalan(false);
    };
    const kelas: { v: BahasaTp; l: React.ReactNode }[] = [
        { v: "id", l: t.reguler },
        { v: "en", l: t.internasional },
    ];
    return (
        <section className="card mtp-soal">
            <div className="card__head">
                <h2>{t.soalModulH(modul)}</h2>
                <span className="acts">
                    <button
                        type="button"
                        className="btn btn--small"
                        disabled={pdfJalan || !paket}
                        onClick={() => void unduh()}
                    >
                        {pdfJalan ? t.membuatPdf : t.unduhPdf}
                    </button>
                    <a className="btn btn--small" href={href(lang, `/tp?modul=${modul}#soal`)}>
                        {t.ubahSoal}
                    </a>
                </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <span className="seg" role="group" aria-label={t.kelas}>
                    {kelas.map((x) => (
                        <button key={x.v} type="button" aria-pressed={bahasa === x.v} onClick={() => setBahasa(x.v)}>
                            {x.l}
                        </button>
                    ))}
                </span>
                <Switch checked={kunciOn} onChange={setKunciOn}>
                    <span>{t.tampilkanKunci}</span>
                </Switch>
            </div>
            {kunciOn && (
                <p className="gbanner gbanner--warn" role="status">
                    {t.kunciProyektor}
                </p>
            )}
            {paket && paket.varian.length > 1 && (
                <p className="small">
                    {t.paketDari(paket.varian.map((v) => v.kode).join(", "))}{" "}
                    {paket.varian
                        .map(
                            (v, i) =>
                                `${t.varianNama(v.kode, v.nama)}: ${(pk.data?.beda ?? []).filter((no) => paket.pilih[no - 1] === i).length}`,
                        )
                        .join(" · ")}
                </p>
            )}
            {paket ? (
                <Soal soal={soal} lang={lang} kunci={kunciOn ? kunci : undefined} />
            ) : pk.errors > 1 ? (
                <StateView
                    kind="error"
                    title={t.gagalMuat}
                    action={
                        <button type="button" className="btn" onClick={pk.refresh}>
                            {t.coba}
                        </button>
                    }
                />
            ) : (
                <span className="das-skel block h-96" />
            )}
        </section>
    );
}
