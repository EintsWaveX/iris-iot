/** Confirming the final list: what is ready, the codes as they will be read, and taking it back while nobody knows yet. */
import { useState } from "react";
import { CheckCircleIcon, WarningIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import { bukaBagian } from "../../../../lib/recruitment/panel-tab";
import type { PnConfirmResponse, PnRow } from "../../../../lib/recruitment/admission/api";
import Badge from "../../../ui/Badge";
import Confirm from "../../../ui/Confirm";
import { diterima, drafKotor, jamWib, periksaKode, susulan, useKirim, type HalPn } from "./bantu";
import { TK } from "./terimaKata";
import { Paged } from "../../../ui/Pager";

/** Codes and names, as the CaAs will read them. */
export function DaftarKode({ lang, rows }: { lang: Lang; rows: PnRow[] }) {
    return (
        <Paged items={rows} id="kode-pasti" size={10} lang={lang}>
            {(hal) => (
                <ul className="pan-pnkode">
                    {hal.map((r) => (
                        <li key={r.id}>
                            <b>{r.code}</b>
                            <span>{r.nama}</span>
                            {r.punya && r.punya.status !== "aktif" && (
                                <Badge tone="accent">{TK[lang].konf.aktifLagi}</Badge>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </Paged>
    );
}

export default function Konfirmasi({ lang, d, boleh, draf, refresh, buka }: HalPn) {
    const t = TK[lang].konf,
        { sibuk, kirim } = useKirim(lang, refresh),
        [tanya, setTanya] = useState<"kunci" | "susulan" | "buka" | null>(null);
    // On a confirmed list only who has an envelope stands on it; who joined since is confirmed on their own.
    const telat = susulan(d),
        masuk = telat.filter((r) => r.decision === "terima");
    const rows = diterima(d).filter((r) => !d.terkunci || r.hasil),
        tidak = d.rows.length - rows.length;
    const salah = [...periksaKode(d, {}).values()].filter((c) => c.problem).length,
        belumSimpan = drafKotor(d, draf).length;
    const lewat = !!d.umum && Date.parse(d.umum) <= Date.parse(d.now);
    const umum = d.latihan ? t.umumLatihan : !d.umum ? t.tanpaUmum : lewat ? t.umumLewat : t.umum(jamWib(d.umum, lang));
    const cek = [
        {
            ok: rows.length > 0,
            teks: rows.length ? t.diterima(rows.length, tidak) : t.nol,
            ke: { nama: TK[lang].tab.tinjau, buka: () => buka("tinjau") },
        },
        {
            ok: !salah && !belumSimpan,
            teks: belumSimpan ? t.kodeDraf(belumSimpan) : salah ? t.kodeSalah(salah) : t.kode,
            ke: { nama: TK[lang].tab.kode, buka: () => buka("kode") },
        },
        {
            ok: !!d.umum || !!d.latihan,
            teks: umum,
            ke: { nama: t.kalender, buka: () => bukaBagian("kalender") },
        },
    ];
    async function jalan(aksi: "kunci" | "susulan" | "buka") {
        if (aksi === "buka") await kirim("pn-undo", { confirm: "penerimaan", hanya: "daftar" }, t.dibuka);
        else
            await kirim<PnConfirmResponse>(
                "pn-confirm",
                {
                    dilihat: Object.fromEntries((aksi === "kunci" ? rows : masuk).map((r) => [r.id, r.code])),
                },
                t.jadi,
            );
        setTanya(null);
    }
    return (
        <>
            {d.terkunci && (
                <div className="gbanner">
                    <CheckCircleIcon aria-hidden="true" />
                    <p>
                        {t.oleh(d.terkunci.by, jamWib(d.terkunci.at, lang))}{" "}
                        <b>{(d.diumumkan ? t.sudahTerbuka : t.terbuka)(jamWib(d.terkunci.revealAt, lang))}</b>
                    </p>
                    {boleh && !d.diumumkan && (
                        <button type="button" className="btn" onClick={() => setTanya("buka")}>
                            {t.buka}
                        </button>
                    )}
                </div>
            )}
            {telat.length > 0 && (
                <div className="gbanner gbanner--warn">
                    <WarningIcon aria-hidden="true" />
                    <p>{t.susulan(telat.map((r) => r.nama))}</p>
                    {boleh && (
                        <button type="button" className="btn" disabled={sibuk} onClick={() => setTanya("susulan")}>
                            {t.aksiSusulan}
                        </button>
                    )}
                </div>
            )}
            <div className="grid gap-5 items-start grid-cols-[minmax(0,1fr)] desktop:grid-cols-[repeat(auto-fit,minmax(28rem,1fr))]">
                {!d.terkunci && (
                    <section className="card" aria-labelledby="pn-siap">
                        <div className="card__head">
                            <h3 id="pn-siap">{t.siap}</h3>
                        </div>
                        <ul className="pan-baris pan-pncek">
                            {cek.map((c, i) => (
                                <li key={i}>
                                    <span>{c.teks}</span>
                                    <Badge tone={c.ok ? "ok" : "warn"}>{c.ok ? t.ok : t.belum}</Badge>
                                    {!c.ok && (
                                        <button type="button" className="btn btn--small" onClick={c.ke.buka}>
                                            {c.ke.nama}
                                        </button>
                                    )}
                                </li>
                            ))}
                        </ul>
                        {boleh ? (
                            <button
                                type="button"
                                className="btn btn--primary"
                                disabled={cek.some((c) => !c.ok) || sibuk}
                                onClick={() => setTanya("kunci")}
                            >
                                {t.aksi}
                            </button>
                        ) : (
                            <p className="small">{t.hanya}</p>
                        )}
                    </section>
                )}
                <section className="card" aria-labelledby="pn-daftar">
                    <div className="card__head">
                        <h3 id="pn-daftar">{t.daftar}</h3>
                        <Badge tone="muted">{rows.length}</Badge>
                    </div>
                    <DaftarKode lang={lang} rows={rows} />
                </section>
            </div>
            {tanya === "kunci" && (
                <Confirm
                    lang={lang}
                    title={t.judul}
                    body={t.isi(rows.length, tidak, umum)}
                    no={TK[lang].batal}
                    yes={t.aksi}
                    busy={sibuk}
                    onNo={() => setTanya(null)}
                    onYes={() => void jalan("kunci")}
                />
            )}
            {tanya === "susulan" && (
                <Confirm
                    lang={lang}
                    title={t.judulSusulan}
                    body={t.isi(
                        masuk.length,
                        telat.length - masuk.length,
                        d.diumumkan ? t.umumLewat : t.umum(jamWib(d.terkunci!.revealAt, lang)),
                    )}
                    no={TK[lang].batal}
                    yes={t.aksiSusulan}
                    busy={sibuk}
                    onNo={() => setTanya(null)}
                    onYes={() => void jalan("susulan")}
                />
            )}
            {tanya === "buka" && (
                <Confirm
                    lang={lang}
                    title={t.bukaJudul}
                    body={t.bukaIsi}
                    no={TK[lang].batal}
                    yes={t.buka}
                    busy={sibuk}
                    onNo={() => setTanya(null)}
                    onYes={() => void jalan("buka")}
                />
            )}
        </>
    );
}
