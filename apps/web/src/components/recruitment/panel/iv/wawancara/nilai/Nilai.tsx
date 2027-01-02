/** Every CaAs's interview score: how far the sheets are in, who the examiners disagree on, and one drawer with the rest. */
import { useState } from "react";
import { ArrowDownIcon, ArrowsDownUpIcon, DownloadSimpleIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../../lib/language";
import { useIvNilai, type IvNilaiResponse, type IvNilaiRow } from "../../../../../../lib/recruitment/interview/client";
import { useUrlState, useUrlText } from "../../../../../../lib/recruitment/url-state";
import { unduhXlsx } from "../../../../../../lib/xlsx";
import Pager, { NOUN, usePager } from "../../../../../ui/Pager";
import Badge from "../../../../../ui/Badge";
import LoadView from "../../../../../ui/LoadView";
import StateView from "../../../../../ui/StateView";
import { CK } from "../../catatanStrings";
import { ED, fmtEdit } from "../../editedStrings";
import { IV } from "../../ivStrings";
import { PN } from "../../penilaianStrings";
import { absen, menunggu, satu, Tanda, tempat } from "./bantu";
import { NV } from "./nilaiKata";
import Rinci from "./Rinci";
import type { ResultsProps } from "../../TahapIv";
import type { IvLembarkuRow } from "../../../../../../lib/recruitment/interview/client";

/** An examiner without the Penilaian right: the sheets they sent themselves, and whether the partner has sent too. */
function Lembarku({ lang, rows, buka }: { lang: Lang; rows: IvLembarkuRow[]; buka(id: number): void }) {
    const p = PN[lang],
        m = p.mine,
        pg = usePager(rows, { id: "lembarku", size: 20 });
    if (!rows.length)
        return (
            <div className="pan-kosong">
                <StateView kind="empty" title={m.title} body={m.empty} />
            </div>
        );
    return (
        <>
            <p className="small">{m.body}</p>
            <div className="tw11">
                <table className="tbl t11 pan-tbl">
                    <thead>
                        <tr>
                            <th>{NV[lang].caas}</th>
                            <th className="num">{m.cols.sheet}</th>
                            <th>{m.cols.verdict}</th>
                            <th>{m.cols.partner}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {pg.rows.map((r) => (
                            <tr key={r.id}>
                                <td className="who">
                                    <button type="button" className="row11" onClick={() => buka(r.id)}>
                                        <b>{r.nama}</b>
                                        <span className="small">{tempat(r, lang)}</span>
                                    </button>
                                </td>
                                <td className="total num">
                                    <b>{r.score}</b>
                                </td>
                                <td className="status">
                                    {r.verdict && (
                                        <Badge
                                            tone={({ lolos: "ok", ragu: "warn", cut: "danger" } as const)[r.verdict]}
                                        >
                                            {IV(lang).nilai.verdict[r.verdict]}
                                        </Badge>
                                    )}
                                </td>
                                <td>{r.others.length ? m.sent(r.others.join(", ")) : m.none}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <Pager pg={pg} noun={NOUN[lang].baris} lang={lang} />
        </>
    );
}

const SARING = ["semua", "belum", "selisih", "ragu", "flag", "absen"] as const;
const COCOK: Record<(typeof SARING)[number], (r: IvNilaiRow) => boolean> = {
    semua: () => true,
    belum: menunggu,
    selisih: (r) => r.wide,
    ragu: (r) => r.verdict === "ragu",
    flag: (r) => r.flag,
    absen,
};
type Kolom = "nama" | "jadwal" | "rata" | "selisih" | "tes";
const isi = (r: IvNilaiRow, k: Kolom): string | number =>
    k === "nama"
        ? r.nama.toLowerCase()
        : k === "jadwal"
          ? `${r.startsAt ?? "9"}${r.room}`
          : ((k === "rata" ? r.mean : k === "selisih" ? r.spread : r.total) ?? -1);

export default function Nilai({ lang, rinci, bukaRinci, bukaLembar }: ResultsProps) {
    const t = NV[lang],
        q = useIvNilai("wawancara"),
        d = q.data;
    return (
        <div className="pan-nilai pan-nil">
            {!d ? (
                <div className="pan-kosong">
                    <LoadView lang={lang} poll={q} loading={t.muat} failed={t.gagal} body={t.gagalIsi} />
                </div>
            ) : "mine" in d ? (
                <Lembarku lang={lang} rows={d.rows} buka={(id) => bukaLembar(id, false)} />
            ) : d.rows.length ? (
                <Semua
                    lang={lang}
                    d={d}
                    rinci={rinci}
                    bukaRinci={bukaRinci}
                    bukaLembar={(id) => bukaLembar(id, true)}
                />
            ) : (
                <div className="pan-kosong">
                    <StateView kind="empty" title={t.kosong} body={t.kosongIsi} />
                </div>
            )}
        </div>
    );
}

function Semua({
    lang,
    d,
    rinci,
    bukaRinci,
    bukaLembar,
}: {
    lang: Lang;
    d: IvNilaiResponse;
    rinci: string;
    bukaRinci(id: string): void;
    bukaLembar(id: number): void;
}) {
    const t = NV[lang],
        p = PN[lang],
        k = CK[lang],
        w = IV(lang).nilai;
    const [cari, setCari] = useUrlText("vq"),
        [saring, setSaring] = useUrlState("vf", "semua", SARING);
    const [urut, setUrut] = useState<{ k: Kolom; naik: boolean }>({ k: "rata", naik: false });
    const kata = cari.trim().toLowerCase();
    const list = d.rows
        .filter((r) => COCOK[saring](r) && (!kata || `${r.nama} ${r.nim}`.toLowerCase().includes(kata)))
        .sort((a, b) => {
            const x = isi(a, urut.k),
                y = isi(b, urut.k);
            return (x < y ? -1 : x > y ? 1 : 0) * (urut.naik ? 1 : -1) || a.nama.localeCompare(b.nama);
        });
    const pg = usePager(list, {
        id: "nilai-wawancara",
        size: 20,
        reset: [kata, saring, urut.k, urut.naik],
    });
    const pilih = d.rows.find((r) => String(r.id) === rinci),
        hadir = d.rows.filter((r) => !absen(r));
    /** Equal averages share a place. */
    const ke = (r: IvNilaiRow) => (r.mean === null ? "" : 1 + d.rows.filter((x) => (x.mean ?? -1) > r.mean!).length);
    const kolom: [Kolom | null, string, string?][] = [
        [null, "#", "num"],
        ["nama", t.caas],
        ["jadwal", p.sorts.slot],
        [null, p.cols.sheets],
        ["rata", p.cols.mean, "num"],
        ["selisih", p.cols.gap, "num"],
        [null, p.cols.verdict],
        ["tes", p.cols.tes, "num"],
    ];
    const unduh = () =>
        void unduhXlsx(
            "penilaian-wawancara",
            [
                "#",
                t.caas,
                "NIM",
                p.sorts.slot,
                p.cols.sheets,
                p.cols.mean,
                p.cols.gap,
                p.cols.verdict,
                ED[lang].title,
                ...(d.flag ? [k.flagChip] : []),
                ...(d.tags ? [k.col] : []),
                p.cols.tes,
            ],
            list.map((r) => [
                ke(r),
                r.nama,
                r.nim,
                tempat(r, lang),
                r.sheets.map((x) => `${x.by} ${x.score}`).join(", "),
                r.mean === null ? "" : Math.round(r.mean * 10) / 10,
                r.spread,
                r.case?.status ? w.case[r.case.status] : r.verdict ? w.verdict[r.verdict] : "",
                r.sheets
                    .flatMap((x) => (x.editedAt ? [`${x.by} ${fmtEdit(x.editedAt, lang)} (${x.edits || 1}x)`] : []))
                    .join(", "),
                ...(d.flag ? [r.flag ? k.flagChip : ""] : []),
                ...(d.tags ? [r.label ? k.labels[r.label] : ""] : []),
                r.total,
            ]),
            "Penilaian",
        );
    const angka: [string, string | number][] = [
        [
            t.angka.masuk,
            `${d.rows.reduce((n, r) => n + r.sheets.length, 0)}/${hadir.reduce((n, r) => n + Math.max(r.expected, r.sheets.length), 0)}`,
        ],
        [t.angka.selisih(d.wide), d.rows.filter((r) => r.wide).length],
        [t.angka.tunggu, d.rows.filter(menunggu).length],
        [t.angka.absen, d.rows.length - hadir.length],
    ];
    const lembar = d.penguji.reduce((n, x) => n + x.n, 0),
        semua = lembar ? d.penguji.reduce((n, x) => n + x.avg * x.n, 0) / lembar : 0;
    return (
        <>
            <dl className="figs">
                {angka.map(([a, b]) => (
                    <div key={a}>
                        <dt>{a}</dt>
                        <dd>{b}</dd>
                    </div>
                ))}
            </dl>
            <p className="small">{t.jelas}</p>
            <div className="fbar11">
                <label className="field field--grow">
                    <MagnifyingGlassIcon aria-hidden="true" />
                    <input
                        type="search"
                        placeholder={p.search}
                        aria-label={p.search}
                        value={cari}
                        onChange={(e) => setCari(e.target.value)}
                    />
                </label>
                <div className="seg seg--wrap" role="group" aria-label={p.filterLabel}>
                    {SARING.filter((x) => x !== "flag" || d.flag).map((x) => (
                        <button key={x} type="button" aria-pressed={saring === x} onClick={() => setSaring(x)}>
                            {t.saring[x]}
                        </button>
                    ))}
                </div>
                <button type="button" className="btn" onClick={unduh}>
                    <DownloadSimpleIcon aria-hidden="true" />
                    {t.xlsx}
                </button>
            </div>
            <div className="grid gap-5 items-start min-[106rem]:grid-cols-[minmax(0,1fr)_19rem]">
                <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
                    {!list.length ? (
                        <StateView kind="empty" title={t.takCocok} body={t.takCocokIsi} />
                    ) : (
                        <div className="tw11">
                            <table className="tbl t11 pan-tbl">
                                <thead>
                                    <tr>
                                        {kolom.map(([k, nama, kls]) => {
                                            const on = urut.k === k;
                                            return (
                                                <th
                                                    key={nama}
                                                    className={kls}
                                                    aria-sort={
                                                        on ? (urut.naik ? "ascending" : "descending") : undefined
                                                    }
                                                >
                                                    {k ? (
                                                        <button
                                                            type="button"
                                                            className="sort11"
                                                            data-on={on || undefined}
                                                            data-asc={(on && urut.naik) || undefined}
                                                            title={t.urutkan(nama)}
                                                            onClick={() =>
                                                                setUrut({
                                                                    k,
                                                                    naik: on
                                                                        ? !urut.naik
                                                                        : k === "nama" || k === "jadwal",
                                                                })
                                                            }
                                                        >
                                                            {nama}
                                                            {on ? (
                                                                <ArrowDownIcon aria-hidden="true" />
                                                            ) : (
                                                                <ArrowsDownUpIcon aria-hidden="true" />
                                                            )}
                                                        </button>
                                                    ) : (
                                                        nama
                                                    )}
                                                </th>
                                            );
                                        })}
                                    </tr>
                                </thead>
                                <tbody>
                                    {pg.rows.map((r) => (
                                        <tr key={r.id}>
                                            <td className="num">{ke(r)}</td>
                                            <td className="who">
                                                <button
                                                    type="button"
                                                    className="row11"
                                                    onClick={() => bukaRinci(String(r.id))}
                                                >
                                                    <b>{r.nama}</b>
                                                    <span className="small pan-nil__hp">
                                                        {[
                                                            tempat(r, lang),
                                                            r.wide && r.spread !== null && t.selisih(r.spread),
                                                            menunggu(r) &&
                                                                r.waiting.map((x) => `${x} ${p.notYet}`).join(", "),
                                                        ]
                                                            .filter(Boolean)
                                                            .join(" · ")}
                                                    </span>
                                                </button>
                                            </td>
                                            <td>{tempat(r, lang)}</td>
                                            <td>
                                                <span className="pan-nil__lbr">
                                                    {r.sheets.map((x) => (
                                                        <span key={x.by}>
                                                            <b className="mono">{x.by}</b> {x.score}
                                                        </span>
                                                    ))}
                                                    {menunggu(r) &&
                                                        r.waiting.map((x) => (
                                                            <span key={x} data-tunggu="">
                                                                <b className="mono">{x}</b> {p.notYet}
                                                            </span>
                                                        ))}
                                                </span>
                                            </td>
                                            <td className="total num">
                                                <b>{satu(r.mean, lang)}</b>
                                            </td>
                                            <td className="num">
                                                {r.wide ? <Badge tone="danger">{r.spread}</Badge> : (r.spread ?? "–")}
                                            </td>
                                            <td className="status">
                                                <span className="inline-flex flex-wrap items-center gap-1.5">
                                                    <Tanda lang={lang} r={r} />
                                                </span>
                                            </td>
                                            <td className="num">{r.total ?? "–"}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <Pager pg={pg} noun={NOUN[lang].caas} lang={lang} />
                </div>
                {d.penguji.length > 0 && (
                    <section className="card">
                        <div className="card__head">
                            <h3>{t.per}</h3>
                        </div>
                        <p className="small">{t.perIsi(satu(semua, lang))}</p>
                        <ul className="pan-nilper">
                            {[...d.penguji]
                                .sort((a, b) => b.avg - a.avg)
                                .map((x) => {
                                    const beda = Math.round((x.avg - semua) * 10) / 10;
                                    return (
                                        <li key={x.by}>
                                            <b className="mono">{x.by}</b>
                                            <span className="small">{t.nLembar(x.n)}</span>
                                            <b>{satu(x.avg, lang)}</b>
                                            <span className="small">{`${beda > 0 ? "+" : beda < 0 ? "−" : ""}${satu(Math.abs(beda), lang)}`}</span>
                                        </li>
                                    );
                                })}
                        </ul>
                    </section>
                )}
            </div>
            {pilih && (
                <Rinci
                    key={pilih.id}
                    lang={lang}
                    r={pilih}
                    d={d}
                    tutup={() => bukaRinci("")}
                    bukaLembar={() => bukaLembar(pilih.id)}
                />
            )}
        </>
    );
}
