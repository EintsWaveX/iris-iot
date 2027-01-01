/**
 * An Asisten's own earnings, private to them and the Admins: the semester as Kotor, Uang Kas and Bersih, then this month
 * with its two transfers and its attendance cuts.
 */
import { LockSimpleIcon } from "@phosphor-icons/react";
import { jumlahkan, namaPeriode, rupiah } from "../../lib/bayar";
import type { Lang } from "../../lib/kelas";
import type { Direktori } from "../../lib/people";
import Badge from "../ui/Badge";
import { belumLunas, periodeKini, potonganDari, type BayarData } from "./data";
import { B } from "./strings";
import { Paged } from "../ui/Pager";
import { tanggalPanjang } from "../../lib/app";
import type { PotonganRow } from "./data";
import type { BStrings } from "./strings";
import "./bayar.css";

/** One average rate across the units shown, for the labels. */
function persenDari(us: BayarData["units"], dflt: number): string {
    const s = [...new Set(us.map((u) => u.kasPersen))];
    return s.length === 0 ? `${dflt}%` : s.map((x) => `${x}%`).join(", ");
}

/** A cut's name and its line: a Potongan Telat, or a session whose groups went unpaid. */
function teksPotongan(t: BStrings, lang: Lang, c: PotonganRow): { judul: string; hint: string } {
    const kapan = tanggalPanjang(c.tanggal, lang);
    const sesi = t.sessionN(c.slot);
    const mm = c.status === "mm";
    if (c.nolkan) return { judul: mm ? t.zeroMm : t.zeroMangkir, hint: t.zeroLine(kapan, sesi, c.unitHilang) };
    return mm
        ? { judul: t.cutMm, hint: t.cutMmLine(kapan, sesi, c.menit) }
        : { judul: t.cutTitle, hint: t.cutLine(kapan, sesi, c.menit) };
}

export default function Pendapatan({
    data,
    nim,
    judul,
    lang,
    dir,
}: {
    data: BayarData;
    nim: string;
    judul: string;
    lang: Lang;
    dir: Direktori;
}) {
    const t = B[lang];
    const periode = periodeKini();
    const p = namaPeriode(periode, lang);
    const mine = data.units.filter((u) => u.nimPenilai === nim);
    const bulan = mine.filter((u) => u.tanggal.startsWith(periode));
    const potong = potonganDari(data, nim);
    const cuts = data.potongan.filter((c) => c.nim === nim);
    const sem = jumlahkan(mine, potong);
    const bln = jumlahkan(
        bulan,
        potong.filter((c) => c.tanggal.startsWith(periode)),
    );
    const sudah = (jenis: "kotor" | "balik") =>
        data.transfer
            .filter((x) => x.nim === nim && x.periode === periode && x.jenis === jenis)
            .reduce((a, x) => a + x.jumlah, 0);
    const persen = persenDari(bulan.length ? bulan : mine, data.kas.persenSaya);
    const bendahara = nim === data.bendahara;
    const lama = belumLunas(data.sisa, nim, periode);
    const dariBendahara = data.bendahara ? dir.nama(data.bendahara) : "";
    const transfer = bendahara
        ? []
        : ([
              [t.kotorFrom(dariBendahara, p), bln.kotor, sudah("kotor") >= bln.kotor, t.arrived],
              [t.balikTo(persen), bln.kas, sudah("balik") >= bln.kas, t.lunas],
          ] as const);
    return (
        <section className="card" aria-labelledby="me11-h">
            <div className="card__head">
                <h2 id="me11-h">{judul}</h2>
                <span className="badge badge--muted" title={t.privateTip}>
                    <LockSimpleIcon aria-hidden="true" />
                    {t.private}
                </span>
            </div>
            {!mine.length && !cuts.length ? (
                <p className="muted">{t.noEarnings}</p>
            ) : (
                <div className="me11">
                    <div>
                        <dl className="figs figs11m">
                            <div>
                                <dt>
                                    {t.net} · {t.thisSemester}
                                </dt>
                                <dd className="mono">{rupiah(sem.bersih)}</dd>
                            </div>
                            <div>
                                <dt>{t.gross}</dt>
                                <dd className="mono">{rupiah(sem.kotor)}</dd>
                            </div>
                            <div>
                                <dt>{t.kasPct(persenDari(mine, data.kas.persenSaya))}</dt>
                                <dd className="mono">{rupiah(sem.kas)}</dd>
                            </div>
                        </dl>
                        <p className="small muted">
                            {t.unitsRate(
                                sem.reguler,
                                rupiah(data.tarifUnit.reguler),
                                sem.internasional,
                                rupiah(data.tarifUnit.internasional),
                            )}
                        </p>
                    </div>
                    <div>
                        {lama.length > 0 && (
                            <>
                                <h3 className="h3">{t.earlier}</h3>
                                <Paged items={lama} id="pendapatan-lama" size={5} lang={lang}>
                                    {(hal) => (
                                        <ul className="uang11">
                                            {hal.map((x) => {
                                                const b = namaPeriode(x.periode, lang);
                                                return (
                                                    <li key={`${x.periode}-${x.jenis}`}>
                                                        <span>
                                                            {x.jenis === "kotor"
                                                                ? t.kotorFrom(dariBendahara, b)
                                                                : `${t.balikTo(
                                                                      persenDari(
                                                                          mine.filter((u) =>
                                                                              u.tanggal.startsWith(x.periode),
                                                                          ),
                                                                          data.kas.persenSaya,
                                                                      ),
                                                                  )} · ${b}`}
                                                            <span>
                                                                <Badge tone="warn">{t.notYet}</Badge>
                                                            </span>
                                                        </span>
                                                        <b className="mono">{rupiah(x.jumlah)}</b>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </Paged>
                            </>
                        )}
                        <h3 className="h3">
                            {t.thisMonth} · {p}
                        </h3>
                        <ul className="uang11">
                            <li>
                                <span>
                                    {t.net}
                                    <span className="small">{t.unitsLine(bln.reguler, bln.internasional)}</span>
                                </span>
                                <b className="mono">{rupiah(bln.bersih)}</b>
                            </li>
                            {transfer
                                .filter(([, jumlah]) => jumlah > 0)
                                .map(([nama, jumlah, ok, kata]) => (
                                    <li key={nama}>
                                        <span>
                                            {nama}
                                            <span>
                                                <Badge tone={ok ? "ok" : "warn"}>{ok ? kata : t.notYet}</Badge>
                                            </span>
                                        </span>
                                        <b className="mono">{rupiah(jumlah)}</b>
                                    </li>
                                ))}
                            {cuts
                                .filter((c) => c.tanggal.startsWith(periode))
                                .map((c) => {
                                    const x = teksPotongan(t, lang, c);
                                    return (
                                        <li key={c.sesiId}>
                                            <span>
                                                {x.judul}
                                                <span className="small">{x.hint}</span>
                                            </span>
                                            {c.nolkan ? (
                                                c.hilang > 0 && <s className="mono">{rupiah(c.hilang)}</s>
                                            ) : (
                                                <b className="mono uang11__min">− {rupiah(c.jumlah)}</b>
                                            )}
                                        </li>
                                    );
                                })}
                        </ul>
                    </div>
                </div>
            )}
            <p className="small muted">{bendahara ? t.selfHeld : t.accountRule(`${data.kas.persenSaya}%`)}</p>
        </section>
    );
}
