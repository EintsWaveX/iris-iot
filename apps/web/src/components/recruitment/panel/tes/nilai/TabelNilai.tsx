/** Everybody's scores: sorted by any column, searched, by room, and only those that still need a decision. */
import { useState } from "react";
import { ArrowDownIcon, ArrowsDownUpIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import { localeOf } from "../../../../../lib/app";
import type { Caps } from "../../../../../lib/recruitment/exam/config";
import { bukaBagian } from "../../../../../lib/recruitment/panel-tab";
import type { ScoreRow } from "../../../../../lib/recruitment/exam/score-api";
import { useUrlText } from "../../../../../lib/recruitment/url-state";
import Menu, { Baris } from "../../../../reports/home/Menu";
import Pager, { NOUN, usePager } from "../../../../ui/Pager";
import Badge from "../../../../ui/Badge";
import StateView from "../../../../ui/StateView";
import { PN } from "../penilaian/penilaianStrings";

const BAGIAN = ["logika", "fitb", "kodingan"] as const;
type Kolom = "name" | (typeof BAGIAN)[number] | "livecode" | "phase1" | "total";
const isi = (r: ScoreRow, k: Kolom): number | string =>
    k === "name"
        ? r.nama.toLowerCase()
        : k === "livecode"
          ? (r.livecode ?? -1)
          : k === "phase1" || k === "total"
            ? r[k]
            : r.parts[k].score;
/** The judge still owes a Submit */
export const tungguJudge = (r: ScoreRow) => r.liveFlag === "belum" || r.liveFlag === "rubrik";
const putusan = (r: ScoreRow) => (r.penalty?.pending.length ?? 0) > 0;

export default function TabelNilai({
    lang,
    rows,
    caps,
    rooms,
    beku,
    bolehPutus,
}: {
    lang: Lang;
    rows: ScoreRow[];
    caps: Caps;
    rooms: { id: number; title: string }[];
    beku: boolean;
    /** The board right: decides a cut */ bolehPutus: boolean;
}) {
    const t = PN[lang],
        ang = (n: number) => n.toLocaleString(localeOf(lang));
    const [q, setQ] = useUrlText("nq");
    const [nr, setNr] = useUrlText("nr");
    const [perlu, setPerlu] = useState(false);
    const [urut, setUrut] = useState<{ k: Kolom; naik: boolean }>({ k: "total", naik: false });
    const ruang = rooms.find((x) => String(x.id) === nr),
        cari = q.trim().toLowerCase();
    const milik = rows.filter(
        (r) => (!ruang || r.roomId === ruang.id) && (!cari || `${r.nama} ${r.nim}`.toLowerCase().includes(cari)),
    );
    // In a frozen list nothing can be decided any more.
    const nPerlu = beku ? 0 : milik.filter((r) => tungguJudge(r) || putusan(r)).length,
        saring = perlu && nPerlu > 0;
    const tampil = milik
        .filter((r) => !saring || tungguJudge(r) || putusan(r))
        .sort((a, b) => {
            const x = isi(a, urut.k),
                y = isi(b, urut.k);
            return (x < y ? -1 : x > y ? 1 : a.nim < b.nim ? -1 : 1) * (urut.naik ? 1 : -1);
        });
    const pg = usePager(tampil, {
        id: "nilai",
        size: 20,
        reset: [cari, nr, saring, urut.k, urut.naik],
    });
    const kolom: [Kolom, string, number | null][] = [
        ["name", t.col.name, null],
        ["logika", t.col.logika, caps.parts.logika],
        ["fitb", t.col.fitb, caps.parts.fitb],
        ["kodingan", t.col.debugging, caps.parts.kodingan],
        ["livecode", t.col.livecode, caps.livecode],
        ["phase1", t.col.phase1, caps.written],
        ["total", t.col.total, caps.total],
    ];
    const potong = (pct?: number, was?: number) =>
        pct && was !== undefined ? (
            <small className="ml-1.5 text-warn" title={t.cutOf(pct, was)}>
                <span aria-hidden="true">{`−${pct}%`}</span>
                <span className="sr">{t.cutOf(pct, was)}</span>
            </small>
        ) : null;
    const live = (r: ScoreRow) => (
        <>
            {r.liveFlag === "tanpa" ? (
                <span className="small">{t.singkat.tanpa}</span>
            ) : r.livecode === null ? (
                "–"
            ) : (
                ang(r.livecode)
            )}
            {r.livecode !== null && potong(r.liveCut?.pct, r.liveCut?.was)}
        </>
    );
    const satu = (r: ScoreRow, k: (typeof BAGIAN)[number]) => {
        const p = r.parts[k];
        return p.flag ? (
            <span className="small">{t.singkat[p.flag]}</span>
        ) : (
            <>
                {ang(p.score)}
                {potong(p.cut, p.was)}
            </>
        );
    };
    return (
        <>
            <div className="fbar11">
                <label className="field field--grow">
                    <MagnifyingGlassIcon aria-hidden="true" />
                    <input
                        type="search"
                        placeholder={t.search}
                        aria-label={t.search}
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                    />
                </label>
                {rooms.length > 1 && (
                    <Menu label={t.room} value={ruang?.title ?? t.allRooms} set={!!ruang}>
                        {(tutup) =>
                            [{ id: 0, title: t.allRooms }, ...rooms].map((x) => (
                                <Baris
                                    key={x.id}
                                    on={(ruang?.id ?? 0) === x.id}
                                    onClick={() => {
                                        tutup();
                                        setNr(x.id ? String(x.id) : "");
                                    }}
                                >
                                    {x.title}
                                </Baris>
                            ))
                        }
                    </Menu>
                )}
                {nPerlu > 0 && (
                    <button type="button" className="chipbtn" aria-pressed={perlu} onClick={() => setPerlu(!perlu)}>
                        {t.perluCek} <span className="n">{nPerlu}</span>
                    </button>
                )}
                <span className="small" role="status">
                    {t.shown(tampil.length, rows.length)}
                </span>
            </div>
            {tampil.length === 0 ? (
                <StateView kind="empty" title={t.takCocok} body={t.takCocokIsi} />
            ) : (
                <div className="tw11">
                    <table className="tbl t11">
                        <thead>
                            <tr>
                                {kolom.map(([k, nama, cap]) => {
                                    const on = urut.k === k;
                                    return (
                                        <th
                                            key={k}
                                            className={
                                                cap === null
                                                    ? undefined
                                                    : k === "phase1"
                                                      ? "num max-wide:hidden"
                                                      : "num"
                                            }
                                            aria-sort={on ? (urut.naik ? "ascending" : "descending") : undefined}
                                        >
                                            <button
                                                type="button"
                                                className="sort11"
                                                data-on={on || undefined}
                                                data-asc={(on && urut.naik) || undefined}
                                                title={t.sortBy(nama)}
                                                onClick={() => setUrut({ k, naik: on ? !urut.naik : k === "name" })}
                                            >
                                                {nama}
                                                {on ? (
                                                    <ArrowDownIcon aria-hidden="true" />
                                                ) : (
                                                    <ArrowsDownUpIcon aria-hidden="true" />
                                                )}
                                            </button>
                                            {cap !== null && <small>{t.outOf(ang(cap))}</small>}
                                        </th>
                                    );
                                })}
                                <th>{t.perluCek}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {pg.rows.map((r) => (
                                <tr key={r.seatId}>
                                    <td className="who">
                                        <b>{r.nama || r.nim}</b>
                                        <span className="small mono">{r.nim}</span>
                                        {/* The columns a phone has no room for */}
                                        <ul className="pan-nilai__hp">
                                            {BAGIAN.map((k, i) => (
                                                <li key={k}>
                                                    {kolom[i + 1][1]} {satu(r, k)}
                                                </li>
                                            ))}
                                            <li>
                                                {t.col.livecode} {live(r)}
                                            </li>
                                        </ul>
                                    </td>
                                    {BAGIAN.map((k) => (
                                        <td key={k} className="num">
                                            {satu(r, k)}
                                        </td>
                                    ))}
                                    <td className="num">{live(r)}</td>
                                    <td className="num max-wide:hidden">{ang(r.phase1)}</td>
                                    <td className="total num">
                                        <b>{ang(r.total)}</b>
                                    </td>
                                    <td className="status">
                                        {putusan(r) && (beku || !bolehPutus) && (
                                            <span className="small">{t.cutPending}</span>
                                        )}
                                        {putusan(r) && !beku && bolehPutus && (
                                            <button
                                                type="button"
                                                className="linkbtn"
                                                title={t.cutPending}
                                                onClick={() =>
                                                    bukaBagian("tes", null, { ruang: String(r.roomId), b: "konsol" })
                                                }
                                            >
                                                {t.putuskan}
                                            </button>
                                        )}
                                        {tungguJudge(r) && <Badge tone="warn">{t.singkat[r.liveFlag!]}</Badge>}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            <Pager pg={pg} noun={NOUN[lang].peserta} lang={lang} />
        </>
    );
}
