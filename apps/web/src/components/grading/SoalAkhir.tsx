/** Kelola TP › Soal Akhir dan PDF: the final set as Praktikan read it, each number's variant (drawn or picked), and the formal papers in three languages. */
import { useEffect, useState } from "react";
import { DownloadSimpleIcon, EyeIcon, ShuffleIcon } from "@phosphor-icons/react";
import type { Lang } from "../../lib/language";
import { BAHASA_TP, isiSoal, KODE_VARIAN, sasaranNomor, soalAkhir, tampilSoal, type BahasaTp } from "../../lib/tp/tp";
import type { DrafTp } from "../../lib/tp/editor";
import { buatPdfTp, namaBerkasTp, unduhPdfTp, type TpPdfIsi } from "../../lib/tp/pdf";
import type { PaketData } from "../tp/shared";
import { TPS } from "../tp/tpStrings";
import PdfViewer from "../ui/PdfViewer";
import Badge from "../ui/Badge";
import Dialog from "../ui/Dialog";

export default function SoalAkhir(p: {
    lang: Lang;
    modul: number;
    draf: DrafTp;
    beda: number[];
    bahasa: BahasaTp;
    data: PaketData;
    kotor: boolean;
    sibuk: boolean;
    onAcak: () => void;
    onPilih: (no: number, i: number) => void;
}) {
    const { lang, draf, beda, sibuk } = p;
    const t = TPS[lang];
    const banyak = draf.varian.length > 1;
    const belum = p.data.paket.bawaan && draf.pilih.every((x) => x === 0);
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 items-start desktop:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <section className="card" aria-labelledby="ktp-sa">
                <div className="card__head">
                    <div>
                        <h2 id="ktp-sa">{t.akhirH}</h2>
                        <p className="small">{!banyak ? t.paketSatu : belum ? t.belumDiacak : t.akhirHint}</p>
                    </div>
                    {banyak && (
                        <button type="button" className="btn" disabled={!beda.length || sibuk} onClick={p.onAcak}>
                            <ShuffleIcon aria-hidden="true" />
                            {t.acakUlang}
                        </button>
                    )}
                </div>
                {banyak && (
                    <p className="mchips">
                        {draf.varian.map((v, i) => (
                            <Badge key={i} tone="muted">
                                {t.varianNama(KODE_VARIAN[i]!, v.nama)} ·{" "}
                                {beda.filter((no) => draf.pilih[no - 1] === i).length}
                            </Badge>
                        ))}
                    </p>
                )}
                <ol className="ktp18__final">
                    {soalAkhir(draf.varian, draf.pilih).map((s, i) => {
                        const q = tampilSoal(s, p.bahasa);
                        return (
                            <li key={i}>
                                <b className="mono">{i + 1}</b>
                                <div>
                                    <p>{q.teks}</p>
                                    {!!q.bagian?.length && (
                                        <ol>
                                            {q.bagian.map((x, j) => (
                                                <li key={j}>{x}</li>
                                            ))}
                                        </ol>
                                    )}
                                    <span className="small">{t.sasaran[sasaranNomor(i + 1)]}</span>
                                </div>
                                {banyak && beda.includes(i + 1) && (
                                    <div className="seg ktp18__pick" role="group" aria-label={t.pilihVarian(i + 1)}>
                                        {draf.varian.map((_, j) => (
                                            <button
                                                key={j}
                                                type="button"
                                                className="mono"
                                                aria-pressed={draf.pilih[i] === j}
                                                disabled={sibuk}
                                                onClick={() => draf.pilih[i] !== j && p.onPilih(i + 1, j)}
                                            >
                                                {KODE_VARIAN[j]}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ol>
            </section>
            <Kertas {...p} />
        </div>
    );
}

function Kertas({
    lang,
    modul,
    draf,
    data,
    kotor,
    bahasa,
}: {
    lang: Lang;
    modul: number;
    draf: DrafTp;
    data: PaketData;
    kotor: boolean;
    bahasa: BahasaTp;
}) {
    const t = TPS[lang];
    const [b, setB] = useState(bahasa);
    const [jalan, setJalan] = useState<"soal" | "kunci" | "lihat" | null>(null);
    const [lihat, setLihat] = useState<{ url: string; data: Uint8Array; nama: string } | null>(null);
    useEffect(() => () => void (lihat && URL.revokeObjectURL(lihat.url)), [lihat]);

    const isi = (kunci: boolean): TpPdfIsi => {
        const akhir = soalAkhir(draf.varian, draf.pilih);
        return {
            modul,
            bahasa: b,
            kelas: b === "en" ? "inter" : b === "id" ? "reguler" : null,
            semester: data.semester,
            jendela: data.jendela,
            petunjuk: draf.petunjuk[b],
            soal: akhir.map((s) => tampilSoal(s, b)),
            ...(kunci ? { kunci: akhir.map((s) => ({ teks: isiSoal(s, b).kunci, gambar: s.gambar })) } : {}),
        };
    };
    async function kerjakan(apa: "soal" | "kunci" | "lihat") {
        setJalan(apa);
        try {
            if (apa === "lihat") {
                const byte = await buatPdfTp(isi(false));
                setLihat({
                    url: URL.createObjectURL(new Blob([byte as Uint8Array<ArrayBuffer>], { type: "application/pdf" })),
                    data: byte,
                    nama: namaBerkasTp(isi(false)),
                });
            } else window.Toast?.show(t.pdfDiunduh(await unduhPdfTp(isi(apa === "kunci"))), "ok");
        } catch {
            window.Toast?.show(t.pdfGagal, "warn");
        }
        setJalan(null);
    }
    const tombol = (apa: "soal" | "kunci" | "lihat", teks: string, Ikon: typeof EyeIcon, kelas = "btn") => (
        <button
            type="button"
            className={kelas}
            disabled={jalan !== null}
            aria-busy={jalan === apa || undefined}
            onClick={() => void kerjakan(apa)}
        >
            <Ikon aria-hidden="true" />
            {jalan === apa ? t.membuatPdf : teks}
        </button>
    );
    return (
        <section className="card" aria-labelledby="ktp-pdf">
            <div className="card__head">
                <h2 id="ktp-pdf">{t.eksporH}</h2>
            </div>
            <div className="seg" role="group" aria-label={t.bahasaPdf}>
                {BAHASA_TP.map((x) => (
                    <button key={x} type="button" aria-pressed={x === b} onClick={() => setB(x)}>
                        {t.bahasaPendek[x]}
                    </button>
                ))}
            </div>
            {kotor && <p className="small">{t.pdfBerubah}</p>}
            <div className="flex flex-wrap items-center gap-2">
                {tombol("soal", t.pdfSoal, DownloadSimpleIcon, "btn btn--primary")}
                {tombol("lihat", t.lihatPdf, EyeIcon)}
            </div>
            <div className="flex flex-wrap items-center gap-2">
                {tombol("kunci", t.pdfKunci, DownloadSimpleIcon)}
                <Badge tone="warn">{t.pdfKunciHint}</Badge>
            </div>
            {lihat && (
                <Dialog
                    open
                    size="sheet"
                    onClose={() => setLihat(null)}
                    title={t.pratinjauH(modul)}
                    sub={lihat.nama}
                    lang={lang}
                >
                    <PdfViewer url={lihat.url} data={lihat.data} name={lihat.nama} lang={lang} shape="page" />
                </Dialog>
            )}
        </section>
    );
}
