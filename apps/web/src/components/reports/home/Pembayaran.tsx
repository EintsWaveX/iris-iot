/** Laporan, tab Pembayaran: everyone's own earnings; the Treasurer and the Admins also see the semester's cash fund. */
import { jumlahkan, rupiah, statusBalik } from "../../../lib/team/payments";
import { href } from "../../../lib/app";
import { potonganDari, useBayar, type BayarData } from "../../bayar/data";
import Pendapatan from "../../bayar/Pendapatan";
import Badge from "../../ui/Badge";
import StateView from "../../ui/StateView";
import { ekspor } from "../data";
import { Orang, type Ctx } from "./umum";
import { Paged } from "../../ui/Pager";

const TONE = { lunas: "ok", belum: "warn", tidak_ada: "muted" } as const;

function UangKas({ data, c }: { data: BayarData; c: Ctx }) {
    const { t, l, lang, dir } = c;
    const kata = { lunas: l.paid, belum: l.unpaid, tidak_ada: l.noDue };
    const baris = [...new Set(data.units.map((u) => u.nimPenilai))]
        .map((nim) => {
            const us = data.units.filter((u) => u.nimPenilai === nim);
            const j = jumlahkan(us, potonganDari(data, nim));
            const balik = data.transfer
                .filter((x) => x.nim === nim && x.jenis === "balik")
                .reduce((a, x) => a + x.jumlah, 0);
            // The Treasurer holds the money, so nothing comes back from them: paid.
            const st = nim === data.bendahara ? "lunas" : statusBalik(j.kas, balik);
            return { nim, j, st, persen: [...new Set(us.map((u) => u.kasPersen))] };
        })
        .sort((a, b) => dir.nama(a.nim).localeCompare(dir.nama(b.nim)));
    const total = (k: "kotor" | "kas" | "bersih") => baris.reduce((a, r) => a + r.j[k], 0);
    const masuk = data.transfer.filter((x) => x.jenis === "balik").reduce((a, x) => a + x.jumlah, 0);
    const kepala = [t.asisten, l.gross, l.kas, l.net, l.back];
    const unduh = () =>
        ekspor(
            "xlsx",
            `uang-kas-${data.semester}`,
            l.fund,
            "",
            kepala,
            baris.map((r) => [dir.nama(r.nim), r.j.kotor, r.j.kas, r.j.bersih, kata[r.st]]),
        )
            .then(() => window.Toast?.show(t.exported(baris.length, "XLSX"), "ok"))
            .catch(() => window.Toast?.show(l.failed, "danger"));
    return (
        <section className="card" aria-labelledby="ks11-h">
            <div className="card__head">
                <div>
                    <h2 id="ks11-h">{l.fund}</h2>
                    <p className="small">{l.fundSub(data.kas.persen)}</p>
                </div>
                <div className="acts">
                    <button type="button" className="btn" onClick={() => void unduh()}>
                        {l.exportFund}
                    </button>
                    <a className="btn" href={href(lang, "/team#pembayaran")}>
                        {l.openPay}
                    </a>
                </div>
            </div>
            <dl className="figs figs11s">
                <div>
                    <dt>{l.grossAll}</dt>
                    <dd className="mono">{rupiah(total("kotor"))}</dd>
                </div>
                <div>
                    <dt>{l.kas}</dt>
                    <dd className="mono">{rupiah(total("kas"))}</dd>
                </div>
                <div>
                    <dt>{l.net}</dt>
                    <dd className="mono">{rupiah(total("bersih"))}</dd>
                </div>
            </dl>
            <div className="prog11">
                <span className="small">{l.backIn}</span>
                <span className="mono small">{l.ofSum(rupiah(masuk), rupiah(total("kas")))}</span>
                <i aria-hidden="true">
                    <b style={{ width: `${total("kas") ? Math.min(100, (masuk / total("kas")) * 100) : 0}%` }} />
                </i>
            </div>
            <Paged items={baris} id="laporan-bayar" size={20} lang={lang}>
                {(hal) => (
                    <div className="tw11">
                        <table className="tbl t11">
                            <thead>
                                <tr>
                                    {kepala.map((k) => (
                                        <th key={k}>{k}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {hal.map((r) => (
                                    <tr key={r.nim}>
                                        <td className="who">
                                            <Orang nim={r.nim} c={c} />
                                        </td>
                                        <td className="mono total">{rupiah(r.j.kotor)}</td>
                                        <td className="mono">
                                            {rupiah(r.j.kas)}{" "}
                                            <span className="small muted">{r.persen.join("/")} %</span>
                                        </td>
                                        <td className="mono">{rupiah(r.j.bersih)}</td>
                                        <td className="status">
                                            <Badge tone={TONE[r.st]}>{kata[r.st]}</Badge>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Paged>
        </section>
    );
}

export default function Pembayaran({ c }: { c: Ctx }) {
    const { t, l, lang, dir, me } = c;
    const { data, fail, load } = useBayar();
    if (!data)
        return (
            <StateView
                kind={fail ? "error" : "loading"}
                title={fail ? l.loadFail : l.loading}
                action={
                    fail ? (
                        <button type="button" className="btn" onClick={() => void load()}>
                            {t.retry}
                        </button>
                    ) : undefined
                }
            />
        );
    return (
        <div className={`pay11${data.admin ? "" : " pay11--satu"}`}>
            <Pendapatan data={data} nim={me} judul={t.yourEarn} lang={lang} dir={dir} />
            {data.admin && <UangKas data={data} c={c} />}
        </div>
    );
}
