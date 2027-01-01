/**
 * The module page's TP step (Phase 13), between Ringkasan and the practicum
 * steps, for every signed in Praktikan and Asisten whether or not a session
 * runs: the TP is done the week before.
 *
 * Praktikan: the window with its countdown, the questions they answer by NIM
 * parity (1 and 10 for everyone, 2 to 9 by parity), how to submit, and what
 * IRIS has of their file; once their group's scores are sent, each question's
 * mark. TP is answered by hand on paper (the lab's rule) and sent as one PDF,
 * uploaded here (UnggahTp). The Asisten's side is TpAsisten.tsx.
 */
import { useState, type ReactNode } from "react";
import { DownloadSimpleIcon, FilePdfIcon } from "@phosphor-icons/react";
import PdfViewer from "../ui/PdfViewer";
import Badge from "../v2/Badge";
import Drawer from "../v2/Drawer";
import StateView from "../v2/StateView";
import { useMe } from "../../lib/app";
import type { Lang } from "../../lib/kelas";
import { TP_MENUNGGU, TP_NOMOR, bahasaKelas, paritas, poinNomor, totalTp } from "../../lib/tp";
import { unduhPdfTp } from "../../lib/tp-pdf";
import Jendela from "./Jendela";
import KabarTp from "./KabarTp";
import Soal from "./Soal";
import TpAsisten from "./TpAsisten";
import UnggahTp from "./UnggahTp";
import { STATUS_TONE, ukuran, useTpSaya, waktuPanjang, type TpSaya, type TpSayaModul } from "./shared";
import { TPS } from "./tpStrings";
import { Paged } from "../ui/Pager";

export default function TpStep({ lang, modul }: { lang: Lang; modul: number }) {
    const me = useMe();
    if (me === undefined) return <span className="das-skel block h-96" />;
    if (me?.role === "asisten") return <TpAsisten lang={lang} modul={modul} />;
    if (me?.role === "praktikan") return <TpPraktikan lang={lang} modul={modul} nim={me.nim} />;
    return null;
}

function TpPraktikan({ lang, modul, nim }: { lang: Lang; modul: number; nim: string }) {
    const t = TPS[lang];
    const poll = useTpSaya(true, modul);
    const d = poll.data;
    const [lihat, setLihat] = useState(false);
    if (!d) {
        if (poll.errors < 2) return <span className="das-skel block h-96" />;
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
    }
    const m = d.modul[0];
    const jendela = (
        <Jendela lang={lang} modul={modul} j={m.jendela} k={m.keadaan} kosong={t.heroNoneBodyP}>
            <KabarTp lang={lang} kabar={d.kabar} />
        </Jendela>
    );
    // Phase 21 (f8): the questions and how to submit appear once the window opens.
    if (m.keadaan !== "buka" && m.keadaan !== "tutup") return <div className="mtp">{jendela}</div>;
    const berkas = m.berkas[0];
    return (
        <div className="mtp">
            {jendela}
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(26rem,30rem)] gap-5 items-start max-desktop:grid-cols-[minmax(0,1fr)]">
                <SoalPraktikan lang={lang} modul={modul} nim={nim} d={d} m={m} />
                <div className="mtp__sisi">
                    <Milikku
                        lang={lang}
                        m={m}
                        nomor={d.nomor}
                        riwayat={d.riwayat ?? []}
                        onLihat={() => setLihat(true)}
                    />
                    <Cara lang={lang} modul={modul} m={m} onUnggah={poll.refresh} />
                </div>
            </div>
            {lihat && m.kirimanId !== null && berkas && (
                <Drawer
                    open
                    onClose={() => setLihat(false)}
                    title={t.berkasmu}
                    sub={m.tandaTerima ? `${t.tandaTerima} · ${t.kodeTerima(m.tandaTerima.kode)}` : undefined}
                    lang={lang}
                >
                    <PdfViewer
                        url={`/api/tp/berkas?id=${m.kirimanId}&i=0`}
                        name={berkas.nama}
                        lang={lang}
                        shape="page"
                    />
                </Drawer>
            )}
        </div>
    );
}

/** The questions, read only: TP is answered by hand on paper (the lab's rule), scanned to one PDF and uploaded in IRIS. */
function SoalPraktikan({
    lang,
    modul,
    nim,
    d,
    m,
}: {
    lang: Lang;
    modul: number;
    nim: string;
    d: TpSaya;
    m: TpSayaModul;
}) {
    const t = TPS[lang];
    const { nomor, kelas } = d;
    const soal = d.soal ?? [];
    const [semua, setSemua] = useState(false);
    const [pdfJalan, setPdfJalan] = useState(false);
    const unduh = async () => {
        setPdfJalan(true);
        try {
            const nama = await unduhPdfTp({
                modul,
                bahasa: bahasaKelas(kelas),
                kelas,
                semester: d.semester,
                jendela: m.jendela,
                petunjuk: d.petunjuk?.[bahasaKelas(kelas)] ?? "",
                soal,
            });
            window.Toast?.show(t.pdfDiunduh(nama), "ok");
        } catch {
            window.Toast?.show(t.pdfGagal, "warn");
        }
        setPdfJalan(false);
    };
    return (
        <section className="card mtp-soal">
            <div className="card__head">
                <h2>{t.soalH}</h2>
                <span className="acts">
                    <span className="seg" role="group" aria-label={t.tampilkan}>
                        <button type="button" aria-pressed={!semua} onClick={() => setSemua(false)}>
                            {t.soalKu(nomor.length)}
                        </button>
                        <button type="button" aria-pressed={semua} onClick={() => setSemua(true)}>
                            {t.soalSemua(TP_NOMOR)}
                        </button>
                    </span>
                    <button
                        type="button"
                        className="btn btn--small"
                        disabled={pdfJalan || !soal.length}
                        onClick={() => void unduh()}
                    >
                        <DownloadSimpleIcon aria-hidden="true" />
                        {pdfJalan ? t.membuatPdf : t.unduhSoal}
                    </button>
                </span>
            </div>
            <p className="mtp-nim">{t.catatanNim(nim.slice(-1), paritas(nim) === "genap", nomor.length)}</p>
            <Soal soal={soal} lang={lang} mine={nomor} tampil={semua ? undefined : nomor} />
        </section>
    );
}

function Milikku({
    lang,
    m,
    nomor,
    riwayat,
    onLihat,
}: {
    lang: Lang;
    m: TpSayaModul;
    nomor: number[];
    riwayat: NonNullable<TpSaya["riwayat"]>;
    onLihat: () => void;
}) {
    const t = TPS[lang];
    const st = m.status === "belum" && m.keadaan === "tutup" ? "kosong" : m.status;
    const berkas = m.berkas[0];
    let judul = t.belumH;
    let isi: ReactNode = <p className="small">{t.belumBody}</p>;
    if (st === "nilai" && m.skor) {
        const per = Object.fromEntries(Object.entries(m.skor).map(([k, v]) => [Number(k), v.skor]));
        judul = t.nilaiH;
        isi = (
            <>
                <p className="mtp-total">
                    <b className="mono">{m.total ?? totalTp(per, nomor) ?? 0}</b>{" "}
                    <span className="small">{t.dari100}</span>
                </p>
                <ul className="mtp-skor">
                    {nomor.map((no) => (
                        <li key={no}>
                            <span className="mono">{no}</span>{" "}
                            <span className={m.skor?.[no]?.catatan ? undefined : "small"}>
                                {m.skor?.[no]?.catatan || t.tanpaCatatan}
                            </span>{" "}
                            <b className="mono">
                                {m.skor?.[no]?.skor ?? "-"}/{poinNomor(no)}
                            </b>
                        </li>
                    ))}
                </ul>
                {m.dinilaiOleh && <p className="small mtp-ku__oleh">{t.dinilaiOleh(m.dinilaiOleh)}</p>}
            </>
        );
    } else if (TP_MENUNGGU.includes(st)) {
        judul = st === "telat" ? t.telatH : t.masukH;
        isi = <p className="small">{st === "telat" ? t.telatBody : t.masukBody}</p>;
    } else if (st === "kosong") {
        judul = t.kosongH;
        isi = <p className="small">{t.kosongBody}</p>;
    }
    return (
        <section className="card mtp-ku">
            <div className="card__head">
                <h2>{judul}</h2>
                <Badge tone={STATUS_TONE[st]}>
                    {t.status[st]}
                    {st === "telat" && m.telatMenit ? ` · ${t.telatMenit(m.telatMenit)}` : ""}
                </Badge>
            </div>
            {berkas && (
                <div className="mtp-file">
                    <FilePdfIcon aria-hidden="true" />
                    <span>
                        <b>{berkas.nama}</b>{" "}
                        <span className="small">
                            {[
                                m.tandaTerima?.halaman ? t.jumlahHalaman(m.tandaTerima.halaman) : null,
                                ukuran(berkas.ukuran, lang),
                            ]
                                .filter(Boolean)
                                .join(" · ")}
                        </span>{" "}
                        {m.dikirimPada && (
                            <span className="small">{t.diterimaPada(waktuPanjang(m.dikirimPada, lang))}</span>
                        )}{" "}
                        {m.tandaTerima && <span className="small mono">{t.kodeTerima(m.tandaTerima.kode)}</span>}
                    </span>
                    <button type="button" className="btn btn--small" onClick={onLihat}>
                        {t.lihat}
                    </button>
                </div>
            )}
            {isi}
            {/* Every file they sent, replaced or took back, with when. */}
            {riwayat.length > 0 && (
                <details className="mtp-riw">
                    <summary>{t.riwayatku(riwayat.length)}</summary>
                    <Paged items={riwayat} id="tp-riwayatku" size={5} lang={lang}>
                        {(hal) => (
                            <ol>
                                {hal.map((r) => (
                                    <li key={r.id}>
                                        <b>{t.jejakJenis[r.jenis] ?? r.jenis}</b>{" "}
                                        <span className="small">{waktuPanjang(r.pada, lang)}</span>{" "}
                                        {r.berkas.length > 0 && <span className="small">{r.berkas.join(", ")}</span>}
                                    </li>
                                ))}
                            </ol>
                        )}
                    </Paged>
                </details>
            )}
        </section>
    );
}

function Cara({ lang, modul, m, onUnggah }: { lang: Lang; modul: number; m: TpSayaModul; onUnggah: () => void }) {
    const t = TPS[lang];
    const tutup = !m.bolehUnggah;
    return (
        <section className="card mtp-cara">
            <div className="card__head">
                <h2>{t.caraH}</h2>
            </div>
            <ol>
                <li>{t.cara1}</li>
                <li>
                    {t.cara2}
                    {m.bolehUnggah && m.perpanjangan && (
                        <p className="small">{t.panjangAktif(waktuPanjang(m.perpanjangan, lang))}</p>
                    )}
                    {/* Stays mounted when the window closes, so pages being put together
              or a send under way aren't lost at the deadline (a send started
              before the close still counts for 10 minutes, server side). */}
                    {(m.bolehUnggah || m.keadaan === "tutup") && (
                        <UnggahTp
                            lang={lang}
                            modul={modul}
                            adaBerkas={m.berkas.length > 0}
                            tutup={tutup}
                            onSelesai={onUnggah}
                        />
                    )}
                    {tutup && m.keadaan === "tutup" && (
                        <p className="mtp-tutup" role="status">
                            <b>{t.tutupH}.</b> {t.tutupBody}
                        </p>
                    )}
                </li>
                <li>{t.cara3}</li>
            </ol>
            <p className="small m-0 pt-4 border-t border-hairline-faint">{t.bantuan}</p>
        </section>
    );
}
