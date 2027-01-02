/**
 * Tim, Pembayaran, for the Tim right (Bendahara and Admins): the transfers still to make and the ones done, the uang kas,
 * the rates and cuts, the semester's ledger and the SeeLabs checks. The sums come from lib/team/payments.ts, as on the server.
 */
import { useMemo, useState, type RefObject } from "react";
import { ArrowRightIcon, DownloadSimpleIcon } from "@phosphor-icons/react";
import { tanggalPanjang } from "../../lib/app";
import { jumlahkan, namaPeriode, rupiah, statusBalik } from "../../lib/team/payments";
import { jabatanLabel } from "../../lib/labels";
import { unduhXlsx } from "../../lib/xlsx";
import { semesterSelesai } from "../../lib/retention";
import { tambahHari } from "../../lib/tp/tp";
import { hariIni } from "../schedule/tanggal";
import type { Jaga } from "../schedule/fokus";
import { kategoriOf, type Ctx } from "../team/data";
import Badge from "../ui/Badge";
import Beberapa from "../ui/Beberapa";
import BacaCards from "./BacaCards";
import { kirimBayar, potonganDari, type BayarData, type SisaRow, type TransferRow } from "./data";
import KasCard from "./KasCard";
import { B, pesanB } from "./strings";
import Tarif from "./Tarif";
import { Paged } from "../ui/Pager";

/** One row per Asisten who scored this semester, by name. */
function bukuBesar(data: BayarData, nama: (nim: string) => string) {
    const per = new Map<string, BayarData["units"]>();
    for (const u of data.units) per.set(u.nimPenilai, [...(per.get(u.nimPenilai) ?? []), u]);
    const masukKe = (nim: string, jenis: "kotor" | "balik") =>
        data.transfer.filter((x) => x.nim === nim && x.jenis === jenis).reduce((a, x) => a + x.jumlah, 0);
    return [...per.entries()]
        .map(([nim, us]) => ({
            nim,
            j: jumlahkan(us, potonganDari(data, nim)),
            masuk: masukKe(nim, "kotor"),
            balik: masukKe(nim, "balik"),
            persen: [...new Set(us.map((u) => u.kasPersen))],
        }))
        .sort((a, b) => nama(a.nim).localeCompare(nama(b.nim)));
}

/** The page header's "Unduh XLSX" on this tab. */
export function XlsxButton({ c, data }: { c: Ctx; data: BayarData }) {
    const t = B[c.lang];
    const unduh = () =>
        void unduhXlsx(
            `buku-besar-${data.semester}`,
            [t.cAsisten, t.reguler, t.internasional, t.cKotor, t.cKas, t.cBersih, t.cKotorIn, t.cBalik],
            bukuBesar(data, c.w.who).map((r) => [
                c.w.who(r.nim),
                r.j.reguler,
                r.j.internasional,
                r.j.kotor,
                r.j.kas,
                r.j.bersih,
                r.masuk,
                r.balik,
            ]),
            t.ledger,
        ).then(() => window.Toast?.show(t.xlsxDone, "ok"));
    return (
        <button type="button" className="btn" onClick={unduh}>
            <DownloadSimpleIcon aria-hidden="true" />
            {t.xlsx}
        </button>
    );
}

function Transfer({ c, data, muat }: { c: Ctx; data: BayarData; muat: () => Promise<void> }) {
    const { lang, w } = c;
    const t = B[lang];
    const [sudah, setSudah] = useState(false);
    /** Rows on their way to the server: their button waits, so one press is one transfer. */
    const [kirim, setKirim] = useState<ReadonlySet<string>>(new Set());
    /** The turnover deletes the semester, its unpaid transfers too: said in its last month. */
    const habis = semesterSelesai(data.semester);
    const segera = data.sisa.length > 0 && tambahHari(hariIni(), 31) >= habis;
    const bendahara = data.bendahara ? w.who(data.bendahara) : t.bendahara;

    const dari = (x: { jenis: "kotor" | "balik"; nim: string }) =>
        (x.jenis === "kotor" ? [bendahara, w.who(x.nim)] : [w.who(x.nim), t.kasIris]) as [string, string];
    const siapa = (x: { jenis: "kotor" | "balik"; nim: string }) => dari(x).join(` ${t.to} `);
    async function sekali(kunci: string, body: Record<string, unknown>, ok: (id?: number) => void) {
        setKirim((s) => new Set(s).add(kunci));
        const r = await kirimBayar(body);
        if (r.ok) ok(r.id);
        else window.Toast?.show(pesanB(t, r.kode), "danger");
        await muat();
        setKirim((s) => new Set([...s].filter((x) => x !== kunci)));
    }
    const batal = (id: number) => sekali(`b${id}`, { aksi: "batal", id }, () => window.Toast?.show(t.undone, "ok"));
    const kunciSisa = (s: SisaRow) => `${s.periode}${s.jenis}${s.nim}`;
    const tandai = (s: SisaRow) =>
        sekali(
            kunciSisa(s),
            { aksi: "tandai", periode: s.periode, jenis: s.jenis, nim: s.nim, jumlah: s.jumlah },
            (id) => window.Toast?.show(t.marked, "ok", id ? { undo: () => void batal(id) } : undefined),
        );

    /** Why this sum: groups, cuts, borrowed accounts, what an earlier transfer left. */
    function rincian(s: SisaRow): string {
        const us = data.units.filter((u) => u.nimPenilai === s.nim && u.tanggal.startsWith(s.periode));
        const p = namaPeriode(s.periode, lang);
        const lagi = s.jumlah < s.total && t.sisaDari(rupiah(s.total));
        if (s.jenis === "balik")
            return [t.balikCtx(p, [...new Set(us.map((u) => `${u.kasPersen}%`))].join(", ")), lagi]
                .filter(Boolean)
                .join(" · ");
        const potongan = potonganDari(data, s.nim);
        const j = jumlahkan(us, potongan);
        const dipotong = potongan.filter((x) => x.tanggal.startsWith(s.periode)).reduce((a, x) => a + x.jumlah, 0);
        const pinjam = us.filter((u) => u.nimAkunSeelabs && u.nimAkunSeelabs !== u.nimPenilai).length;
        return [
            t.kotorCtx(p, j.reguler, j.internasional),
            dipotong > 0 && t.cutOff(rupiah(dipotong)),
            pinjam > 0 && t.borrowed(pinjam),
            lagi,
        ]
            .filter(Boolean)
            .join(" · ");
    }
    const baris = (
        x: SisaRow | TransferRow,
        kunci: string,
        id: number | undefined,
        sub: string,
        tombol: React.ReactNode,
    ) => (
        <li key={kunci} data-id={id}>
            <span className="byr-tr__siapa">
                <span>
                    <b>{dari(x)[0]}</b>
                    <ArrowRightIcon aria-hidden="true" />
                    <span className="sr"> {t.to} </span>
                    <b>{dari(x)[1]}</b>
                </span>
                <span className="small">{sub}</span>
            </span>
            <span className="mono font-semibold tabular-nums">{rupiah(x.jumlah)}</span>
            {tombol}
        </li>
    );
    const tunggu = data.sisa.map((s) =>
        baris(
            s,
            kunciSisa(s),
            undefined,
            rincian(s),
            <button
                type="button"
                className="btn btn--small"
                aria-label={t.markOf(siapa(s))}
                disabled={kirim.has(kunciSisa(s))}
                onClick={() => void tandai(s)}
            >
                {t.mark}
            </button>,
        ),
    );
    const beres = data.transfer.map((x) =>
        baris(
            x,
            `t${x.id}`,
            x.id,
            `${namaPeriode(x.periode, lang)} · ${t.paidBy(w.who(x.oleh), tanggalPanjang(x.pada, lang))}`,
            <button
                type="button"
                className="btn btn--small"
                aria-label={t.undoOf(siapa(x))}
                disabled={kirim.has(`b${x.id}`)}
                onClick={() => void batal(x.id)}
            >
                {t.undo}
            </button>,
        ),
    );
    const isi = sudah ? beres : tunggu;

    return (
        <section className="card" aria-labelledby="byr-tr-h">
            <div className="card__head">
                <div>
                    <h2 id="byr-tr-h">Transfer</h2>
                    <p className="small">{t.toPayShort}</p>
                </div>
                <div className="seg byr-pil" role="group" aria-label="Transfer">
                    {([false, true] as const).map((x) => (
                        <button key={String(x)} type="button" aria-pressed={sudah === x} onClick={() => setSudah(x)}>
                            {x ? t.paidList : t.waiting} <span className="n">{(x ? beres : tunggu).length}</span>
                        </button>
                    ))}
                </div>
            </div>
            {segera && <p className="gbanner gbanner--warn">{t.payBefore(tanggalPanjang(habis, lang))}</p>}
            {isi.length ? (
                <Beberapa id="bayar-transfer" key={String(sudah)} className="byr-tr" awal={12} lang={lang}>
                    {isi}
                </Beberapa>
            ) : (
                <p className="small">{sudah ? t.paidNone : t.nothingDue}</p>
            )}
        </section>
    );
}

function Buku({ c, data }: { c: Ctx; data: BayarData }) {
    const { lang, w } = c;
    const t = B[lang];
    const buku = useMemo(() => bukuBesar(data, w.who), [data, w]);
    return (
        <section className="byr-buku" aria-labelledby="byr-bk-h">
            <div className="card__head">
                <h2 id="byr-bk-h">{t.ledger}</h2>
            </div>
            {buku.length === 0 ? (
                <p className="small">{t.ledgerEmpty}</p>
            ) : (
                <Paged items={buku} id="bayar-buku" size={20} lang={lang}>
                    {(hal) => (
                        <div className="tw11">
                            <table className="tbl t11">
                                <thead>
                                    <tr>
                                        <th>{t.cAsisten}</th>
                                        <th>{t.cUnit}</th>
                                        <th>{t.cKotor}</th>
                                        <th>{t.cKas}</th>
                                        <th>{t.cBersih}</th>
                                        <th>{t.cKotorIn}</th>
                                        <th>{t.cBalik}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {hal.map(({ nim, j, masuk, balik, persen }) => {
                                        const s = statusBalik(j.kas, balik);
                                        const terima = j.kotor > 0 && masuk >= j.kotor;
                                        return (
                                            <tr key={nim}>
                                                <td className="who">
                                                    <b>{w.who(nim)}</b>
                                                    <span className="small">
                                                        {jabatanLabel(
                                                            kategoriOf(c.data, nim),
                                                            w.by.get(nim)?.divisi ?? null,
                                                            lang,
                                                        )}
                                                    </span>
                                                </td>
                                                <td className="mono">
                                                    {j.reguler} + {j.internasional}
                                                </td>
                                                <td className="mono">{rupiah(j.kotor)}</td>
                                                <td className="mono">
                                                    {rupiah(j.kas)}
                                                    {persen.length === 1 && persen[0] !== data.kas.persen && (
                                                        <Badge tone="muted">{persen[0]}%</Badge>
                                                    )}
                                                </td>
                                                <td className="mono total">{rupiah(j.bersih)}</td>
                                                {nim === data.bendahara ? (
                                                    <td colSpan={2} className="status">
                                                        <Badge tone="muted">{t.bendahara}</Badge>
                                                    </td>
                                                ) : (
                                                    <>
                                                        <td>
                                                            <Badge tone={terima ? "ok" : "warn"}>
                                                                {terima ? t.arrived : t.notYet}
                                                            </Badge>
                                                        </td>
                                                        <td className="status">
                                                            <Badge
                                                                tone={
                                                                    s === "lunas"
                                                                        ? "ok"
                                                                        : s === "belum"
                                                                          ? "warn"
                                                                          : "muted"
                                                                }
                                                            >
                                                                {s === "lunas"
                                                                    ? t.lunas
                                                                    : s === "belum"
                                                                      ? t.notYet
                                                                      : t.tanpaKas}
                                                            </Badge>
                                                        </td>
                                                    </>
                                                )}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Paged>
            )}
        </section>
    );
}

export default function PayBoard({
    c,
    data,
    jaga,
    muat,
}: {
    c: Ctx;
    data: BayarData;
    jaga: RefObject<Jaga | null>;
    muat: () => Promise<void>;
}) {
    return (
        <div className="byr">
            <div className="byr__atas">
                <Transfer c={c} data={data} muat={muat} />
                <div>
                    <KasCard c={c} data={data} muat={muat} />
                    <Tarif lang={c.lang} data={data} jaga={jaga} muat={muat} />
                </div>
            </div>
            <Buku c={c} data={data} />
            <BacaCards lang={c.lang} data={data} nama={c.w.who} muat={muat} />
        </div>
    );
}
