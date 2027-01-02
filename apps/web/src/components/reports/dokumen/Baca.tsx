/** A sent report: its fixed content, the comments under it, and for a request to the Admin its status and reply. */
import { useState } from "react";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { tanggalPanjang } from "../../../lib/app";
import { modulLabel } from "../../../lib/labels";
import { blokValid, KOMENTAR_MAKS, langkahDokumen, type SesiLaporan } from "../../../lib/reports/reports";
import { useTahanPergi } from "../../../lib/unsaved";
import Badge from "../../ui/Badge";
import Field from "../../ui/Field";
import { BlokIsi } from "../blocks";
import { jamWib, kirim, labelSesi, tanggalWib } from "../data";
import { Kode, type Ctx } from "../home/umum";
import { API, STAT_TONE, type Komentar, type Laporan } from "./daftar";
import { unduhLaporan } from "./pdf";
import { DS } from "./strings";
import { Paged } from "../../ui/Pager";

export default function Baca({
    doc,
    komentar,
    rows,
    c,
    admin,
    onMuat,
}: {
    doc: Laporan;
    komentar: Komentar[];
    rows: SesiLaporan[];
    c: Ctx;
    admin: boolean;
    onMuat(): Promise<void>;
}) {
    const { t, lang, dir } = c;
    const s = DS[lang];
    const [tulis, setTulis] = useState("");
    const [balas, setBalas] = useState(doc.balasan ?? "");
    const [busy, setBusy] = useState(false);
    useTahanPergi(!!tulis.trim());
    const kapan = (iso: string) => `${tanggalPanjang(tanggalWib(iso), lang)} ${jamWib(iso)}`;
    const sesi = rows.find((r) => r.id === doc.konteks.sesiId);
    const sebut = doc.konteks.sebut ?? [];
    const langkah = langkahDokumen(doc.jenis).slice(1);
    const kini = langkah.indexOf(doc.status);
    const jalankan = async (body: object) => {
        setBusy(true);
        const r = await kirim(API, { id: doc.id, ...body });
        if (r.ok || r.kode === "sudah_diubah") await onMuat();
        if (!r.ok)
            window.Toast?.show(
                r.kode === "sudah_diubah" ? s.dibalas : s.gagalAksi,
                r.kode === "sudah_diubah" ? "warn" : "danger",
            );
        setBusy(false);
        return r.ok;
    };
    const tandai = async (status: "diproses" | "selesai") => {
        if (await jalankan({ aksi: "status", status, balasan: balas, dasar: doc.diubahPada }))
            window.Toast?.show(status === "selesai" ? t.markedSelesai : t.markedProses, "ok");
    };

    return (
        <div className="ed11">
            <article className="ed11__main card">
                <p className="ed11__ctx small">
                    <Badge tone="muted">{t.types[doc.jenis]}</Badge>
                    {s.dikirim(dir.nama(doc.penulisNim), kapan(doc.dikirimPada ?? doc.diubahPada))}
                </p>
                <h1 className="ed11__h1">{doc.judul || t.untitled}</h1>
                {doc.blok.filter(blokValid).map((b) => (
                    <BlokIsi key={b.id} b={b} c={c} />
                ))}
                {doc.penulisNim === c.me && <p className="small muted">{t.readOnly}</p>}
                <section aria-labelledby="km11-h">
                    <h2 id="km11-h" className="ed11__sub">
                        {t.comments(komentar.length)}
                    </h2>
                    {komentar.length > 0 && (
                        <Paged items={komentar} id="dokumen-komentar" size={5} lang={lang}>
                            {(hal) => (
                                <ul className="cm11">
                                    {hal.map((k) => (
                                        <li key={k.id}>
                                            <p>{k.isi}</p>
                                            <span className="small">
                                                {dir.nama(k.nim)} · {kapan(k.pada)}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Paged>
                    )}
                    <Field label={t.commentPh}>
                        <textarea
                            rows={2}
                            maxLength={KOMENTAR_MAKS}
                            value={tulis}
                            onChange={(e) => setTulis(e.target.value)}
                        />
                    </Field>
                    <button
                        type="button"
                        className="btn"
                        disabled={busy || !tulis.trim()}
                        onClick={() =>
                            void jalankan({ aksi: "komentar", isi: tulis.trim() }).then((ok) => ok && setTulis(""))
                        }
                    >
                        {t.sendComment}
                    </button>
                </section>
            </article>
            <aside className="ed11__side card" aria-label={t.details}>
                <dl className="kv11">
                    <div>
                        <dt>{t.sideStatus}</dt>
                        <dd>
                            {langkah.length > 1 ? (
                                <ol className="langkah11">
                                    {langkah.map((k, i) => (
                                        <li
                                            key={k}
                                            data-st={i < kini ? "lewat" : i === kini ? "kini" : undefined}
                                            aria-current={i === kini ? "step" : undefined}
                                        >
                                            {t.stat[k]}
                                        </li>
                                    ))}
                                </ol>
                            ) : (
                                <Badge tone={STAT_TONE[doc.status]}>{t.stat[doc.status]}</Badge>
                            )}
                        </dd>
                    </div>
                    {doc.balasan && (
                        <div>
                            <dt>{t.reply}</dt>
                            <dd>
                                <p>{doc.balasan}</p>
                                {doc.diprosesOleh && <span className="small muted">{dir.nama(doc.diprosesOleh)}</span>}
                            </dd>
                        </div>
                    )}
                    {sesi && (
                        <div>
                            <dt>{t.ctx}</dt>
                            <dd>
                                <a href={`?sesi=${sesi.id}`}>
                                    {labelSesi(sesi, lang)} · {modulLabel(sesi.modul, lang)}
                                </a>
                            </dd>
                        </div>
                    )}
                    {sebut.length > 0 && (
                        <div>
                            <dt>{t.mention}</dt>
                            <dd className="chips11">
                                {sebut.map((n) => (
                                    <Kode key={n} nim={n} c={c} />
                                ))}
                            </dd>
                        </div>
                    )}
                </dl>
                {admin && doc.jenis === "permintaan" && doc.status !== "selesai" && (
                    <>
                        <Field label={t.replyPh}>
                            <textarea
                                rows={3}
                                maxLength={KOMENTAR_MAKS}
                                value={balas}
                                onChange={(e) => setBalas(e.target.value)}
                            />
                        </Field>
                        <div className="ed11__acts">
                            <button
                                type="button"
                                className="btn btn--primary"
                                disabled={busy}
                                onClick={() => void tandai("selesai")}
                            >
                                {t.markSelesai}
                            </button>
                            {doc.status === "terkirim" && (
                                <button
                                    type="button"
                                    className="btn"
                                    disabled={busy}
                                    onClick={() => void tandai("diproses")}
                                >
                                    {t.markProses}
                                </button>
                            )}
                        </div>
                    </>
                )}
                <div className="ed11__acts">
                    <button type="button" className="btn" onClick={() => void unduhLaporan(doc, komentar, sesi, c)}>
                        <DownloadSimpleIcon aria-hidden="true" />
                        {t.exportPdf}
                    </button>
                </div>
            </aside>
        </div>
    );
}
