/** One tab of the bank: how far it is from its target, then its questions with a search and one filter (the format, or the difficulty of a Live Coding problem). */
import { useMemo, type CSSProperties, type ReactNode } from "react";
import { LockSimpleIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import type { ExamConfigResponse, QuestionSummary } from "../../../../lib/recruitment/exam/bank-api";
import { problemShortfall } from "../../../../lib/recruitment/exam/draw";
import { dealtCount } from "../../../../lib/recruitment/exam/config";
import { FORMATS, TIERS, type Phase1Part, type Tier } from "../../../../lib/recruitment/exam/types";
import type { ProblemSummary } from "../../../../lib/recruitment/livecode/problem-api";
import { useUrlText } from "../../../../lib/recruitment/url-state";
import Menu, { Baris } from "../../../reports/home/Menu";
import Pager, { NOUN, usePager } from "../../../ui/Pager";
import Badge from "../../../ui/Badge";
import StateView from "../../../ui/StateView";
import { BK } from "../tes/bank/bankStrings";
import { PR } from "../tes/bank/problemStrings";
import { BW } from "./bankKata";

/** A question or a problem, as the table shows it. */
interface Baris1 {
    id: number;
    judul: string;
    /** Under the title: the format, the language, the version; or the tests and the key */
    rinci: string;
    /** What the filter goes by */
    jenis: string;
    tier?: Tier;
    bawaan: boolean;
    tampil: string;
    /** A problem that was dealt: what is judged can no longer change */
    kunci: boolean;
    status: ["ok" | "muted" | "warn" | "danger", string];
}
interface Isi {
    siap: number;
    target: number;
    kursi: number;
    draf: number;
    bawaan: number;
    batal: number;
    /** What keeps an evening from starting, or nothing */
    kurang: string | null;
}

const NADA: Record<Tier, "ok" | "warn" | "danger"> = { easy: "ok", medium: "warn", hard: "danger" };

export default function Daftar({
    lang,
    bank,
    rows,
    problems,
    config,
    latihan,
    onBuka,
    kosong,
}: {
    lang: Lang;
    bank: Phase1Part | "livecode";
    rows: QuestionSummary[];
    problems: ProblemSummary[];
    config: ExamConfigResponse;
    latihan: boolean;
    onBuka(id: number): void;
    /** The ways to fill an empty tab */ kosong: ReactNode;
}) {
    const t = BK[lang],
        p = PR[lang],
        w = BW[lang],
        live = bank === "livecode";
    const [q, setQ] = useUrlText("bq");
    const [f, setF] = useUrlText("bf");

    const semua = useMemo<Baris1[]>(
        () =>
            live
                ? problems.map((x) => ({
                      id: x.id,
                      judul: x.title,
                      rinci: `${w.test(x.tests)} · ${x.checkOk ? w.kunci.ok : x.checkOk === false ? w.kunci.gagal : w.kunci.belum}`,
                      jenis: x.tier,
                      tier: x.tier,
                      bawaan: x.sample,
                      tampil: x.shown ? t.shownYes : w.belumTampil,
                      kunci: x.shown,
                      // Ready, but never dealt until its key passed: not a green one.
                      status:
                          x.status === "ready"
                              ? [x.checkOk ? "ok" : "warn", p.status.ready]
                              : ["muted", p.status.draft],
                  }))
                : rows
                      .filter((x) => x.part === bank)
                      .map((x) => ({
                          id: x.id,
                          judul: x.title,
                          rinci: `${t.formats[x.format]} · ${t.langs[x.lang]} · v${x.version}`,
                          jenis: x.format,
                          bawaan: x.sample,
                          tampil: x.shown ? t.shownSeats(x.seats) : w.belumTampil,
                          kunci: false,
                          status: x.voided
                              ? ["danger", t.voided]
                              : x.status === "ready"
                                ? ["ok", t.ready]
                                : ["muted", t.draft],
                      })),
        [rows, problems, bank, lang],
    );
    const isi: Isi = live
        ? isiLive(problems, config, (n, k) => w.kurangTingkat(n, p.tier[k]))
        : isiTulis(config.pools[bank as Phase1Part][0], w.kurang);

    const pilihan = (live ? TIERS : FORMATS)
        .filter((k) => semua.some((x) => x.jenis === k))
        .map((k) => [k, live ? p.tier[k] : t.formats[k as (typeof FORMATS)[number]]] as const);
    const saring = pilihan.find(([k]) => k === f),
        cari = q.trim().toLowerCase();
    const list = semua.filter(
        (x) => (!saring || x.jenis === saring[0]) && (!cari || x.judul.toLowerCase().includes(cari)),
    );
    const pg = usePager(list, { id: `bank-${bank}`, size: 20, reset: [cari, saring?.[0]] });
    if (!semua.length)
        return (
            <StateView
                kind="empty"
                title={live ? w.kosongLive : w.kosongBagian}
                body={w.kosongIsi}
                action={<span className="acts">{kosong}</span>}
            />
        );
    const asal = (x: Baris1) => (x.bawaan ? w.bawaan : w.buatan);
    return (
        <>
            <section className="pan-siapan">
                <p>
                    <b>{t.ofReady(isi.siap, isi.target)}</b>
                    <span className={isi.kurang ? "m-0 text-warn font-medium" : "small"}>{isi.kurang ?? w.cukup}</span>
                </p>
                <span
                    className="pan-siapan__bar"
                    role="img"
                    aria-label={`${t.ofReady(isi.siap, isi.target)}. ${t.needTip(isi.kursi)}`}
                    title={t.needTip(isi.kursi)}
                    style={
                        {
                            "--isi": Math.min(1, isi.siap / Math.max(1, isi.target)),
                            "--butuh": Math.min(1, isi.kursi / Math.max(1, isi.target)),
                        } as CSSProperties
                    }
                >
                    <i />
                </span>
                <p className="small">
                    {w.perKursi(isi.kursi)} · {t.poolCounts(isi.draf, isi.bawaan, isi.batal)}
                </p>
                {!latihan && isi.bawaan > 0 && <p className="small">{w.latihan(isi.bawaan)}</p>}
            </section>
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
                {pilihan.length > 1 && (
                    <Menu label={live ? w.tingkat : t.colFormat} value={saring?.[1] ?? w.semua} set={!!saring}>
                        {(tutup) =>
                            [["", w.semua] as const, ...pilihan].map(([k, nama]) => (
                                <Baris
                                    key={k}
                                    on={(saring?.[0] ?? "") === k}
                                    onClick={() => {
                                        tutup();
                                        setF(k);
                                    }}
                                >
                                    {nama}
                                </Baris>
                            ))
                        }
                    </Menu>
                )}
                <span className="small" role="status">
                    {t.count(list.length)}
                </span>
            </div>
            {!list.length ? (
                <StateView kind="empty" title={w.takCocok} body={w.takCocokIsi} />
            ) : (
                <div className="tw11">
                    <table className="tbl t11 pan-tbl">
                        <thead>
                            <tr>
                                <th>{w.soal}</th>
                                {live && <th>{w.tingkat}</th>}
                                <th>{w.asal}</th>
                                <th>{w.tampil}</th>
                                <th>{w.status}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {pg.rows.map((x) => (
                                <tr key={x.id} data-henti={x.status[0] === "danger" || undefined}>
                                    <td className="who">
                                        <button type="button" className="row11" onClick={() => onBuka(x.id)}>
                                            <b>{x.judul}</b>
                                            <span className="small">{x.rinci}</span>
                                            <span className="small tablet:hidden">
                                                {[x.tier && p.tier[x.tier], asal(x), x.tampil]
                                                    .filter(Boolean)
                                                    .join(" · ")}
                                            </span>
                                        </button>
                                    </td>
                                    {live && <td>{x.tier && <Badge tone={NADA[x.tier]}>{p.tier[x.tier]}</Badge>}</td>}
                                    <td className="small">{asal(x)}</td>
                                    <td className="small">
                                        {x.tampil}
                                        {x.kunci && (
                                            <LockSimpleIcon
                                                className="inline-block size-4 ml-2 align-[-0.2em] fill-current text-muted"
                                                role="img"
                                                aria-label={w.terkunci}
                                            />
                                        )}
                                    </td>
                                    <td className="status">
                                        <Badge tone={x.status[0]}>{x.status[1]}</Badge>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            <Pager pg={pg} noun={NOUN[lang].soal} lang={lang} />
        </>
    );
}

const isiTulis = (c: ExamConfigResponse["pools"][Phase1Part][number], kurang: (n: number) => string): Isi => ({
    siap: c.ready,
    target: c.pool,
    kursi: c.shown,
    draf: c.draft,
    bawaan: c.seed,
    batal: c.voided,
    kurang: c.missing ? kurang(c.missing) : null,
});

/** A problem counts once it is Siap and its key passed; each difficulty needs its own, which is what Mulai asks for. */
function isiLive(
    problems: ProblemSummary[],
    { config }: ExamConfigResponse,
    kurang: (n: number, k: Tier) => string,
): Isi {
    const siap = problems.filter((x) => x.status === "ready" && x.checkOk === true);
    return {
        siap: siap.length,
        target: config.livecode.pool,
        kursi: dealtCount(config),
        draf: problems.length - siap.length,
        bawaan: siap.filter((x) => x.sample).length,
        batal: 0,
        kurang:
            problemShortfall(config.livecode.draw, siap)
                .map((x) => kurang(x.need - x.have, x.tier))
                .join(", ") || null,
    };
}
