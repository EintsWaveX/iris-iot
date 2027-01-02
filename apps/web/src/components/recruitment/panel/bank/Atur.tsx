/**
 * The exam's settings: time and questions, scores, violations, with one save for all three. After the first real Start only the
 * budget and the judges may change, so the rest is text. The form keeps what it was opened with (`dasar`): a colleague's save
 * meanwhile is said, never written over.
 */
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { LockSimpleIcon } from "@phosphor-icons/react";
import { localeOf } from "../../../../lib/app";
import { useTahanPergi } from "../../../../lib/unsaved";
import type { Lang } from "../../../../lib/language";
import type { ExamConfigResponse } from "../../../../lib/recruitment/exam/bank-api";
import { canon } from "../../../../lib/recruitment/exam/bank-rules";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import {
    capsOf,
    dealtCount,
    dealtPoints,
    EXAM_BATAS,
    maxWithBonus,
    validateConfig,
    withTotal,
} from "../../../../lib/recruitment/exam/config";
import {
    PHASE1_PARTS,
    TIERS,
    TOTAL_SCORE,
    type ExamConfig,
    type Phase1Part,
} from "../../../../lib/recruitment/exam/types";
import { useUrlState } from "../../../../lib/recruitment/url-state";
import Stepper from "../../../ui/Stepper";
import { BK } from "../tes/bank/bankStrings";
import { PR } from "../tes/bank/problemStrings";
import AturPelanggaran from "./AturPelanggaran";
import { BW } from "./bankKata";
import Switch from "../../../ui/Switch";
import SaveBar from "../../../ui/SaveBar";

/** A number with its buttons, or once the settings are locked only the number. `nama` is what a screen reader hears. */
export type Angka = (
    nama: string,
    nilai: number,
    batas: readonly [number, number],
    ubah: (n: number) => void,
    x?: { step?: number; fmt?: (n: number) => string; bebas?: boolean },
) => ReactNode;

export default function Atur({ lang, data, segar }: { lang: Lang; data: ExamConfigResponse; segar(): void }) {
    const t = BK[lang],
        a = BW[lang].atur,
        ang = (n: number) => n.toLocaleString(localeOf(lang));
    const [lihat, setLihat] = useUrlState("atur", "waktu", ["waktu", "skor", "langgar"] as const);
    const [dasar, setDasar] = useState(data.config);
    const [c, setC] = useState(data.config);
    const [lama, setLama] = useState(false);
    const [sibuk, setSibuk] = useState(false);
    const kotor = canon(c) !== canon(dasar),
        tersimpan = canon(data.config);
    useTahanPergi(kotor);
    const muat = (x: ExamConfig) => {
        setDasar(x);
        setC(x);
        setLama(false);
    };
    // Runs when the server's numbers change, not when mine do. During my own save they are most likely mine.
    useEffect(() => {
        if (sibuk || tersimpan === canon(dasar)) return;
        if (kotor) setLama(true);
        else muat(data.config);
    }, [tersimpan]);

    const caps = capsOf(c),
        maks = maxWithBonus(c),
        lc = c.livecode,
        dibagi = dealtPoints(c),
        pas = dibagi === caps.livecode,
        langkah = c.total < TOTAL_SCORE ? 5 : 50;
    const salah = validateConfig(c)[0]?.kode;
    const setPart = (p: Phase1Part, x: Partial<ExamConfig["parts"][Phase1Part]>) =>
        setC({ ...c, parts: { ...c.parts, [p]: { ...c.parts[p], ...x } } });
    const setLive = (x: Partial<ExamConfig["livecode"]>) => setC({ ...c, livecode: { ...lc, ...x } });
    /** The other two parts keep their ratio and the last one takes the rest, so the three always make 100. */
    const setJatah = (p: Phase1Part, n: number) => {
        const [x, y] = PHASE1_PARTS.filter((k) => k !== p),
            sisa = 100 - n,
            dua = c.shares[x] + c.shares[y];
        const nx = dua ? Math.round((sisa * c.shares[x]) / dua) : Math.floor(sisa / 2);
        setC({ ...c, shares: { ...c.shares, [p]: n, [x]: nx, [y]: sisa - nx } });
    };

    async function simpan() {
        setSibuk(true);
        const r = await recPost<{ ok: true; config: ExamConfig }>("exam-config-save", {
            config: c,
            dari: dasar,
        });
        setSibuk(false);
        if (isFail(r)) {
            if (r.kode === "versi_lama" || r.kode === "terkunci") segar();
            if (r.kode === "versi_lama") return setLama(true);
            const kode = (r as { errors?: { kode: string }[] }).errors?.[0]?.kode;
            return window.Toast?.show(
                r.kode === "terkunci"
                    ? a.terkunci
                    : kode
                      ? (t.cfgErr[kode] ?? t.cfgErr.other)
                      : (t.err[r.kode] ?? t.err.other),
                "danger",
            );
        }
        // What was typed while it was on its way stays, and is still unsaved.
        setDasar(r.config);
        setLama(false);
        window.Toast?.show(a.disimpan, "ok");
        segar();
    }

    const angka: Angka = (nama, nilai, [min, max], ubah, { step = 1, fmt, bebas } = {}) =>
        data.locked && !bebas ? (
            <b className="mono">{fmt ? fmt(nilai) : ang(nilai)}</b>
        ) : (
            <span role="group" aria-label={nama}>
                <Stepper
                    lang={lang}
                    value={nilai}
                    min={min}
                    max={max}
                    step={step}
                    fmt={fmt}
                    onChange={(n) => ubah(Math.min(max, Math.max(min, n)))}
                />
            </span>
        );
    const baris = (nama: string, isi: ReactNode, kecil?: string) => (
        <div className="ed__row">
            <span>
                <b>{nama}</b>
                {kecil && <span className="small">{kecil}</span>}
            </span>
            {isi}
        </div>
    );
    const persen = (n: number) => `${n}%`;
    const menitKerja = PHASE1_PARTS.reduce((n, p) => n + c.parts[p].minutes, lc.minutes);

    return (
        <div className="pan-setel">
            <div className="pan-setel__atas">
                <div className="seg" data-lihat="" role="group" aria-label={a.aria}>
                    {(["waktu", "skor", "langgar"] as const).map((x) => (
                        <button key={x} type="button" aria-pressed={x === lihat} onClick={() => setLihat(x)}>
                            {a.lihat[x]}
                        </button>
                    ))}
                </div>
                <p className="small">
                    {data.locked && <LockSimpleIcon aria-hidden="true" />}
                    {data.locked ? a.terkunci : a.terbuka}
                </p>
            </div>

            {lihat === "waktu" && (
                <div className="pan-setel__dua">
                    <section className="card">
                        <h3>{a.waktu}</h3>
                        <div className="pan-setel__tbl" role="table" aria-label={a.waktu}>
                            <div role="row">
                                <span role="columnheader">{a.bagian}</span>
                                <span role="columnheader">{a.menit}</span>
                                <span role="columnheader">{a.tampil}</span>
                                <span role="columnheader">{a.target}</span>
                            </div>
                            {PHASE1_PARTS.map((p) => {
                                const x = c.parts[p],
                                    nama = t.parts[p];
                                return (
                                    <div role="row" key={p}>
                                        <b role="rowheader">{nama}</b>
                                        <span role="cell" data-l={a.menit}>
                                            {angka(`${nama}: ${a.menit}`, x.minutes, EXAM_BATAS.menit, (minutes) =>
                                                setPart(p, { minutes }),
                                            )}
                                        </span>
                                        <span role="cell" data-l={a.tampil}>
                                            {angka(
                                                `${nama}: ${a.tampil}`,
                                                x.shown,
                                                [1, Math.min(x.pool, EXAM_BATAS.tampil[1])],
                                                (shown) => setPart(p, { shown }),
                                            )}
                                        </span>
                                        <span role="cell" data-l={a.target}>
                                            {angka(
                                                `${nama}: ${a.target}`,
                                                x.pool,
                                                [x.shown, EXAM_BATAS.pool[1]],
                                                (pool) => setPart(p, { pool }),
                                            )}
                                        </span>
                                    </div>
                                );
                            })}
                            <div role="row">
                                <b role="rowheader">{t.cfgLive}</b>
                                <span role="cell" data-l={a.menit}>
                                    {angka(
                                        `${t.cfgLive}: ${a.menit}`,
                                        lc.minutes,
                                        EXAM_BATAS.menitLive,
                                        (minutes) => setLive({ minutes }),
                                        { step: 5 },
                                    )}
                                </span>
                                <span role="cell" data-l={a.tampil}>
                                    <b className="mono" title={a.dariSkor}>
                                        {dealtCount(c)}
                                    </b>
                                </span>
                                <span role="cell" data-l={a.target}>
                                    {angka(
                                        `${t.cfgLive}: ${a.target}`,
                                        lc.pool,
                                        [Math.max(1, dealtCount(c)), EXAM_BATAS.poolLive[1]],
                                        (pool) => setLive({ pool }),
                                    )}
                                </span>
                            </div>
                            <div role="row">
                                <b role="rowheader">{a.total}</b>
                                <b role="cell" className="mono" data-l={a.menit}>
                                    {t.minutes(menitKerja)}
                                </b>
                                <b role="cell" className="mono" data-l={a.tampil}>
                                    {PHASE1_PARTS.reduce((n, p) => n + c.parts[p].shown, dealtCount(c))}
                                </b>
                                <b role="cell" className="mono" data-l={a.target}>
                                    {PHASE1_PARTS.reduce((n, p) => n + c.parts[p].pool, lc.pool)}
                                </b>
                            </div>
                        </div>
                        <p className="small">{a.dariSkor}</p>
                    </section>
                    <section className="card">
                        <h3>{a.malam}</h3>
                        <div className="pan-angka">
                            {baris(
                                a.anggaran,
                                angka(
                                    a.anggaran,
                                    c.budgetMin,
                                    EXAM_BATAS.budget,
                                    (budgetMin) => setC({ ...c, budgetMin }),
                                    { step: 5, fmt: t.minutes, bebas: true },
                                ),
                                a.anggaranIsi(menitKerja),
                            )}
                            {baris(
                                a.emas,
                                angka(
                                    a.emas,
                                    c.jam.emasDetik,
                                    [Math.max(EXAM_BATAS.emasDetik[0], c.jam.merahDetik + 1), EXAM_BATAS.emasDetik[1]],
                                    (emasDetik) => setC({ ...c, jam: { ...c.jam, emasDetik } }),
                                    { step: 30, fmt: a.sisa },
                                ),
                            )}
                            {baris(
                                a.merah,
                                angka(
                                    a.merah,
                                    c.jam.merahDetik,
                                    [EXAM_BATAS.merahDetik[0], Math.min(EXAM_BATAS.merahDetik[1], c.jam.emasDetik - 1)],
                                    (merahDetik) => setC({ ...c, jam: { ...c.jam, merahDetik } }),
                                    { step: 10, fmt: a.sisa },
                                ),
                            )}
                        </div>
                    </section>
                </div>
            )}

            {lihat === "skor" && (
                <div className="pan-setel__dua">
                    <section className="card">
                        <h3>{a.bagi}</h3>
                        <div className="pan-angka">
                            {baris(
                                a.penuh,
                                angka(a.penuh, c.total, EXAM_BATAS.total, (n) => setC(withTotal(c, n)), {
                                    step: 500,
                                    fmt: ang,
                                }),
                                a.penuhIsi,
                            )}
                        </div>
                        <div className="pan-setel__tbl" role="table" aria-label={a.bagi}>
                            <div role="row">
                                <span role="columnheader">{a.bagian}</span>
                                <span role="columnheader">{a.jatah}</span>
                                <span role="columnheader">{a.dasar}</span>
                                <span role="columnheader">{a.tertinggi}</span>
                            </div>
                            <div role="row">
                                <b role="rowheader">{a.jatahLive}</b>
                                <span role="cell" data-l={a.jatah}>
                                    {angka(
                                        `${a.jatahLive}: ${a.jatah}`,
                                        c.weights.livecode,
                                        [0, 100],
                                        (n) => setC({ ...c, weights: { written: 100 - n, livecode: n } }),
                                        { step: 5, fmt: persen },
                                    )}
                                </span>
                                <b role="cell" className="mono" data-l={a.dasar}>
                                    {ang(caps.livecode)}
                                </b>
                                <b role="cell" className="mono" data-l={a.tertinggi}>
                                    {ang(maks.livecode)}
                                </b>
                            </div>
                            <div role="row">
                                <b role="rowheader">{a.jatahTulis}</b>
                                <b role="cell" className="mono" data-l={a.jatah}>
                                    {persen(c.weights.written)}
                                </b>
                                <b role="cell" className="mono" data-l={a.dasar}>
                                    {ang(caps.written)}
                                </b>
                                <b role="cell" className="mono" data-l={a.tertinggi}>
                                    {ang(PHASE1_PARTS.reduce((n, p) => n + maks.parts[p], 0))}
                                </b>
                            </div>
                            {PHASE1_PARTS.map((p) => (
                                <div role="row" key={p} data-anak="">
                                    <span role="rowheader">{t.parts[p]}</span>
                                    <span role="cell" data-l={a.jatah}>
                                        {angka(
                                            `${t.parts[p]}: ${a.jatah}`,
                                            c.shares[p],
                                            [0, 100],
                                            (n) => setJatah(p, n),
                                            { step: 5, fmt: persen },
                                        )}
                                    </span>
                                    <span role="cell" className="mono" data-l={a.dasar}>
                                        {ang(caps.parts[p])}
                                    </span>
                                    <span role="cell" className="mono" data-l={a.tertinggi}>
                                        {ang(maks.parts[p])}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </section>
                    <section className="card">
                        <h3>{t.cfgLive}</h3>
                        <div className="pan-setel__tbl pan-setel__tbl--tiga" role="table" aria-label={t.cfgLive}>
                            <div role="row">
                                <span role="columnheader">{a.tingkat}</span>
                                <span role="columnheader">{a.perPeserta}</span>
                                <span role="columnheader">{a.poin}</span>
                            </div>
                            {TIERS.map((k) => (
                                <div role="row" key={k}>
                                    <b role="rowheader">{PR[lang].tier[k]}</b>
                                    <span role="cell" data-l={a.perPeserta}>
                                        {angka(
                                            `${PR[lang].tier[k]}: ${a.perPeserta}`,
                                            lc.draw[k],
                                            EXAM_BATAS.draw,
                                            (n) => setLive({ draw: { ...lc.draw, [k]: n } }),
                                        )}
                                    </span>
                                    <span role="cell" data-l={a.poin}>
                                        {angka(
                                            `${PR[lang].tier[k]}: ${a.poin}`,
                                            lc.points[k],
                                            [langkah, c.total],
                                            (n) => setLive({ points: { ...lc.points, [k]: n } }),
                                            { step: langkah },
                                        )}
                                    </span>
                                </div>
                            ))}
                        </div>
                        <p className={pas ? "small" : "m-0 text-warn font-medium"} role="status">
                            {pas ? a.pas(ang(dibagi)) : a.belumPas(ang(dibagi), ang(caps.livecode))}
                        </p>
                    </section>
                    <section className="card">
                        <h3>{a.submit}</h3>
                        <div className="pan-angka">
                            {baris(
                                a.batas,
                                angka(a.batas, lc.runLimit, EXAM_BATAS.runLimit, (runLimit) => setLive({ runLimit }), {
                                    fmt: (n) => (n ? String(n) : t.cfgRunLimitNone),
                                }),
                            )}
                            {baris(
                                a.gratis,
                                angka(a.gratis, lc.penaltyFree, EXAM_BATAS.penaltyFree, (penaltyFree) =>
                                    setLive({ penaltyFree }),
                                ),
                            )}
                            {baris(
                                a.potong,
                                angka(
                                    a.potong,
                                    lc.penaltyStep,
                                    EXAM_BATAS.penaltyStep,
                                    (penaltyStep) =>
                                        setLive({ penaltyStep, penaltyMax: Math.max(lc.penaltyMax, penaltyStep) }),
                                    { fmt: (n) => (n ? persen(n) : t.cfgPenaltyNone) },
                                ),
                            )}
                            {lc.penaltyStep > 0 &&
                                baris(
                                    a.potongMaks,
                                    angka(
                                        a.potongMaks,
                                        lc.penaltyMax,
                                        [lc.penaltyStep, EXAM_BATAS.penaltyMax[1]],
                                        (penaltyMax) => setLive({ penaltyMax }),
                                        { step: 5, fmt: persen },
                                    ),
                                )}
                            <Switch
                                checked={lc.autoSubmit}
                                disabled={data.locked}
                                onChange={(on) => setLive({ autoSubmit: on })}
                            >
                                <span>
                                    {a.otomatis} <small>{a.otomatisIsi}</small>
                                </span>
                            </Switch>
                            {baris(
                                a.judge,
                                angka(a.judge, lc.workers, EXAM_BATAS.workers, (workers) => setLive({ workers }), {
                                    bebas: true,
                                }),
                            )}
                        </div>
                    </section>
                    <section className="card">
                        <h3>{a.bonus}</h3>
                        <p className="small">{a.bonusIsi}</p>
                        <div className="pan-angka">
                            {PHASE1_PARTS.map((p) => (
                                <Fragment key={p}>
                                    {baris(
                                        t.parts[p],
                                        angka(
                                            `${a.bonus}: ${t.parts[p]}`,
                                            c.parts[p].bonusMin,
                                            EXAM_BATAS.bonusMin,
                                            (bonusMin) => setPart(p, { bonusMin }),
                                            { fmt: (n) => (n ? a.bonusSisa(n) : a.bonusMati) },
                                        ),
                                    )}
                                </Fragment>
                            ))}
                            {baris(
                                t.cfgLive,
                                angka(
                                    `${a.bonus}: ${t.cfgLive}`,
                                    lc.bonusMin,
                                    EXAM_BATAS.bonusMinLive,
                                    (bonusMin) => setLive({ bonusMin }),
                                    { fmt: (n) => (n ? a.bonusSisa(n) : a.bonusMati) },
                                ),
                            )}
                            {baris(
                                a.bonusNilai,
                                angka(
                                    a.bonusNilai,
                                    c.bonus.nilaiPersen,
                                    EXAM_BATAS.nilaiPersen,
                                    (nilaiPersen) => setC({ ...c, bonus: { ...c.bonus, nilaiPersen } }),
                                    { step: 5, fmt: a.bonusPersen },
                                ),
                            )}
                            {baris(
                                a.bonusTanya,
                                angka(
                                    a.bonusTanya,
                                    c.bonus.tanya,
                                    EXAM_BATAS.tanya,
                                    (tanya) => setC({ ...c, bonus: { ...c.bonus, tanya } }),
                                    { fmt: a.kali },
                                ),
                            )}
                        </div>
                    </section>
                </div>
            )}

            {lihat === "langgar" && (
                <AturPelanggaran
                    lang={lang}
                    v={c.violations}
                    set={(violations) => setC({ ...c, violations })}
                    kunci={data.locked}
                    angka={angka}
                    baris={baris}
                />
            )}

            {lama ? (
                <div className="savebar">
                    <span role="status">{a.lama}</span>
                    <button type="button" className="btn btn--primary" onClick={() => muat(data.config)}>
                        {a.muat}
                    </button>
                </div>
            ) : (
                kotor && (
                    <SaveBar
                        busy={sibuk}
                        blocked={!!salah}
                        discard={a.batal}
                        onDiscard={() => setC(dasar)}
                        save={a.simpan}
                        onSave={() => void simpan()}
                    >
                        {salah ? (t.cfgErr[salah] ?? t.cfgErr.other) : a.belumSimpan}
                    </SaveBar>
                )
            )}
        </div>
    );
}
