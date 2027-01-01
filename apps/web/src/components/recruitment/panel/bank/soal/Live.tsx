/**
 * One Live Coding problem: its text in two languages, its samples and hidden tests, and the key the lab's judge runs against
 * them. Siap needs a key verified for exactly what is stored, so a wrong key never reaches a seat.
 */
import { useEffect, useRef, useState } from "react";
import { CheckCircleIcon, PlusIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { localeOf } from "../../../../../lib/app";
import type { Lang } from "../../../../../lib/kelas";
import type { ExamConfigResponse } from "../../../../../lib/recruitment/bank-api";
import { useProblem } from "../../../../../lib/recruitment/bank-client";
import {
    C_LIMITS,
    DEFAULT_STARTER,
    judgedPart,
    repairHiddenTests,
    validateProblem,
    type CProblemDraft,
    type CProblemText,
    type CSample,
} from "../../../../../lib/recruitment/c-problem";
import { isFail, recPost } from "../../../../../lib/recruitment/client";
import { TIERS } from "../../../../../lib/recruitment/exam-types";
import type {
    ProblemCheck,
    ProblemFull,
    ProblemResponse,
    ProblemSummary,
} from "../../../../../lib/recruitment/problem-api";
import Badge from "../../../../v2/Badge";
import Confirm from "../../../../v2/Confirm";
import Field from "../../../../v2/Field";
import StateView from "../../../../v2/StateView";
import Stepper from "../../../../v2/Stepper";
import Tabs from "../../../../v2/Tabs";
import SoalLc from "../../../livecode/SoalLc";
import CodeBox from "../../tes/bank/CodeBox";
import { BK } from "../../tes/bank/bankStrings";
import { PR } from "../../tes/bank/problemStrings";
import { BW } from "../bankKata";
import { Hapus, Tertutup } from "./bagian";
import { useNaskah } from "./naskah";
import { Bilah, Kepala } from "./Rangka";

type Naskah = CProblemDraft & { status: "draft" | "ready" };
type Tab = "soal" | "tes" | "kunci";
const KOSONG: CProblemText = { statement: "", input: "", output: "" };
const kosong = (): Naskah => ({
    title: "",
    tier: "easy",
    status: "draft",
    body: { ...KOSONG, starter: DEFAULT_STARTER },
    limits: { timeMs: C_LIMITS.timeMs.def, memKb: C_LIMITS.memKb.def },
    samples: [{ input: "", output: "" }],
    tests: Array.from({ length: C_LIMITS.tests.min }, () => ({ input: "", output: "" })),
    reference: "",
});
const dariSoal = (p: ProblemFull) => ({
    version: p.version,
    draft: { ...p.draft, status: p.status },
});
const tabDari = (bidang: string): Tab =>
    /^(samples|tests|limits)/.test(bidang) ? "tes" : bidang === "reference" ? "kunci" : "soal";

export default function Live({
    lang,
    id,
    config,
    rows,
    onBack,
    onBuka,
    onSaved,
}: {
    lang: Lang;
    id: number | null;
    config: ExamConfigResponse;
    /** Every problem, in list order */ rows: ProblemSummary[];
    onBack(): void;
    onBuka(id: number): void;
    /** After a save: a new problem has its id now */ onSaved(id: number): void;
}) {
    const t = PR[lang],
        b = BK[lang],
        w = BW[lang],
        l = w.live,
        ang = (n: number) => n.toLocaleString(localeOf(lang));
    const q = useProblem(id),
        ada = q.data?.problem ?? null;
    // A check of an older content says nothing about this one.
    const cek = q.data?.check?.kode === "soal_berubah" ? null : (q.data?.check ?? null),
        menunggu = cek?.status === "antre" || cek?.status === "diambil";
    // The judge tells nobody when a check ends, so the page asks while it waits.
    useEffect(() => {
        if (!menunggu) return;
        const tanya = setInterval(q.refresh, 2500);
        return () => clearInterval(tanya);
    }, [menunggu]);
    const [awal] = useState(() => (id === null ? kosong() : null));
    const naskah = useNaskah<Naskah>(awal, ada && dariSoal(ada)),
        { asal, d, kotor, lama, versi } = naskah;
    const [tab, setTab] = useState<Tab>("soal");
    const [teks, setTeks] = useState<"id" | "en">("id");
    const [sibuk, setSibuk] = useState(false);
    const [menghapus, setMenghapus] = useState(false);
    const beres = useRef<HTMLDivElement>(null);

    const kepala = {
        lang,
        id,
        onBack,
        onBuka,
        rows: rows.map((x) => ({ id: x.id, judul: x.title, rinci: t.tier[x.tier], status: x.status })),
    };
    const lenyap = id !== null && q.updatedAt !== null && !q.errors && !ada;
    if (!d || !asal || (lenyap && !kotor))
        return (
            <div className="pan-tulis">
                <Kepala {...kepala} />
                {q.updatedAt === null && q.errors < 2 ? (
                    <StateView kind="loading" title={b.loading} />
                ) : (
                    <StateView kind={ada ? "loading" : "error"} title={q.errors ? w.gagal : w.tulis.hilang} />
                )}
            </div>
        );

    // One line per place: that an empty test also equals another empty one helps nobody.
    const tempat = (f: string) => f.replace(/^((samples|tests)\.\d+).*/, "$1"),
        semua = validateProblem(d);
    const salah = semua.filter(
        (x, i) =>
            (/^tes_(sama|kembar)/.test(x.kode)
                ? !semua.some((y) => y.kode === "kosong" && tempat(y.field) === tempat(x.field))
                : true) && semua.findIndex((y) => y.kode === x.kode && tempat(y.field) === tempat(x.field)) === i,
    );
    const kunci = !!ada?.shown,
        berubah = judgedPart(d) !== judgedPart(asal);
    const terverifikasi = ada?.checkOk === true && ada.version === versi.current && !berubah,
        status = d.status === "ready" && terverifikasi ? "ready" : "draft";
    const halang = config.running && asal.status === "ready" ? l.berjalan : null;
    const bawaan = config.config.livecode.points[d.tier],
        nilai = d.body.points ?? bawaan;
    const isi = teks === "en" ? d.body.en : d.body;
    const set = (x: Partial<Naskah>) => naskah.ubah((y) => ({ ...y, ...x }));
    const badan = (x: Partial<CProblemDraft["body"]>) => naskah.ubah((y) => ({ ...y, body: { ...y.body, ...x } }));
    const tulis = (k: keyof CProblemText, v: string) =>
        naskah.ubah((y) => ({
            ...y,
            body: teks === "en" ? { ...y.body, en: { ...(y.body.en ?? KOSONG), [k]: v } } : { ...y.body, [k]: v },
        }));
    const tigaTeks = (x: CProblemText | undefined) => x && [x.statement, x.input, x.output].join("\0");
    const tertinggal =
        !!d.body.en && tigaTeks(d.body) !== tigaTeks(asal.body) && tigaTeks(d.body.en) === tigaTeks(asal.body.en);
    const kembar = !kunci && salah.some((x) => x.kode === "tes_sama_contoh" || x.kode === "tes_kembar");

    const NAMA: Record<string, string> = {
        title: t.fTitle,
        tier: t.fTier,
        "body.statement": t.fStatement,
        "body.input": t.fInput,
        "body.output": t.fOutput,
        "body.starter": t.fStarter,
        "body.points": t.fPoints,
        "body.en": "English",
        "limits.timeMs": t.fTime,
        "limits.memKb": t.fMem,
        samples: t.fSamples,
        tests: t.fTests,
        reference: t.fReference,
    };
    const namaBidang = (f: string) => {
        const m = /^(samples|tests)\.(\d+)/.exec(f);
        return m ? (m[1] === "samples" ? t.sampleN : t.testN)(Number(m[2]) + 1) : (NAMA[f] ?? f);
    };
    const keBidang = (f: string) => {
        setTab(tabDari(f));
        if (tabDari(f) === "soal") setTeks(f === "body.en" ? "en" : "id");
        setTimeout(() => {
            const el = document.querySelector<HTMLElement>(`.pan-tulis [data-bidang="${tempat(f)}"]`);
            el?.scrollIntoView({ block: "center" });
            (el?.matches("input, textarea")
                ? el
                : el?.querySelector<HTMLElement>("input, textarea, [contenteditable=true], button:not(:disabled)")
            )?.focus({ preventScroll: true });
        }, 60);
    };

    /** The id it is stored under, or null when it was not saved. */
    async function simpan(jadi: "draft" | "ready" = status): Promise<number | null> {
        if (!d || sibuk || (halang && !lenyap)) return null;
        if (salah.length) {
            beres.current?.scrollIntoView({ block: "center" });
            beres.current?.focus({ preventScroll: true });
            return null;
        }
        const kirim = d;
        setSibuk(true);
        const r = await recPost<ProblemResponse>("problem-save", {
            id: lenyap ? null : id,
            version: versi.current,
            draft: kirim,
            status: jadi,
        });
        setSibuk(false);
        if (isFail(r)) {
            if (r.kode === "tidak_ada") q.refresh();
            if (r.kode === "versi_lama") {
                q.refresh();
                naskah.tandaiLama();
            } else window.Toast?.show(t.err[r.kode] ?? t.err.other, "danger");
            return null;
        }
        naskah.tersimpan(kirim, dariSoal(r.problem));
        window.Toast?.show(t.saved, "ok");
        // Somewhere else by now: the answer pulls nobody back.
        if (!naskah.hidup.current) return r.problem.id;
        onSaved(r.problem.id);
        q.refresh();
        return r.problem.id;
    }
    async function periksa() {
        const di = kotor || id === null ? await simpan() : id;
        if (di === null) return;
        setSibuk(true);
        const r = await recPost<{ ok: true; check: number }>("problem-check", { id: di });
        setSibuk(false);
        if (isFail(r)) return window.Toast?.show(t.err[r.kode] ?? t.err.other, "danger");
        q.refresh();
    }
    async function hapus() {
        const r = await recPost<{ ok: true }>("problem-delete", { id });
        if (isFail(r)) return window.Toast?.show(t.err[r.kode] ?? t.err.other, "danger");
        naskah.muat({ version: versi.current, draft: d! });
        window.Toast?.show(t.deleted, "ok");
        onBack();
    }

    const pasangan = (k: "samples" | "tests") => (
        <Pasangan
            lang={lang}
            k={k}
            rows={d[k]}
            kunci={kunci}
            onUbah={(f) => naskah.ubah((y) => ({ ...y, [k]: f(y[k]) }))}
        />
    );
    return (
        <div className="pan-tulis">
            <Kepala {...kepala} status={status} onStatus={(x) => set({ status: x })} siap={terverifikasi} />
            {kunci && <Tertutup>{t.lockedBody}</Tertutup>}
            <Tabs
                label={l.tabs}
                tabs={(["soal", "tes", "kunci"] as const).map((x) => ({
                    id: x,
                    label: l.tab[x],
                    n: x === "tes" ? d.tests.length : undefined,
                }))}
                value={tab}
                onChange={(x) => setTab(x as Tab)}
            />
            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 items-start wide:grid-cols-2">
                <div className="pan-tulis__isi">
                    {tab === "soal" && (
                        <>
                            <section className="card">
                                <h3>{w.tulis.soal}</h3>
                                <Field label={t.fTitle}>
                                    <input
                                        data-bidang="title"
                                        value={d.title}
                                        maxLength={C_LIMITS.title}
                                        autoComplete="off"
                                        autoFocus={id === null}
                                        onChange={(e) => set({ title: e.target.value })}
                                    />
                                </Field>
                                <div className="grid gap-2" role="group" aria-label={t.fTier}>
                                    <span className="lbl">{t.fTier}</span>
                                    <span className="mchips">
                                        {TIERS.map((x) => (
                                            <button
                                                key={x}
                                                type="button"
                                                className="chipbtn"
                                                aria-pressed={d.tier === x}
                                                disabled={kunci}
                                                onClick={() => set({ tier: x })}
                                            >
                                                {t.tier[x]}
                                            </button>
                                        ))}
                                    </span>
                                </div>
                                <div className="pan-angka">
                                    <div className="ed__row" data-bidang="body.points">
                                        <span>
                                            <b>{t.fPoints}</b>
                                            <span className="small">{l.nilaiIsi(ang(bawaan))}</span>
                                        </span>
                                        {kunci ? (
                                            <b className="mono">{ang(nilai)}</b>
                                        ) : (
                                            <span className="acts" role="group" aria-label={t.fPoints}>
                                                {d.body.points !== undefined && (
                                                    <button
                                                        type="button"
                                                        className="btn btn--small"
                                                        onClick={() => badan({ points: undefined })}
                                                    >
                                                        {w.tulis.nilaiSama}
                                                    </button>
                                                )}
                                                <Stepper
                                                    lang={lang}
                                                    value={nilai}
                                                    min={50}
                                                    max={4000}
                                                    step={50}
                                                    fmt={ang}
                                                    onChange={(x) =>
                                                        badan({
                                                            points:
                                                                x === bawaan
                                                                    ? undefined
                                                                    : Math.min(4000, Math.max(50, x)),
                                                        })
                                                    }
                                                />
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </section>
                            <section className="card" data-bidang="body.en">
                                <div className="pan-jawab__kepala">
                                    <h3>{w.tulis.isi}</h3>
                                    <div className="seg" role="group" aria-label={l.bahasa}>
                                        {(["id", "en"] as const).map((x) => (
                                            <button
                                                key={x}
                                                type="button"
                                                aria-pressed={teks === x}
                                                onClick={() => setTeks(x)}
                                            >
                                                {x === "id" ? "Indonesia" : "English"}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                {tertinggal && (
                                    <p className="m-0 text-warn font-medium" role="status">
                                        {l.enTertinggal}
                                    </p>
                                )}
                                {isi ? (
                                    (["statement", "input", "output"] as const).map((k) => (
                                        <Field key={`${teks}-${k}`} label={NAMA[`body.${k}`]}>
                                            <textarea
                                                data-bidang={`body.${k}`}
                                                rows={k === "statement" ? 7 : 3}
                                                maxLength={C_LIMITS.text}
                                                value={isi[k]}
                                                onChange={(e) => tulis(k, e.target.value)}
                                            />
                                        </Field>
                                    ))
                                ) : (
                                    <>
                                        <p className="small">{l.enKosong}</p>
                                        <button
                                            type="button"
                                            className="btn btn--small"
                                            onClick={() => badan({ en: KOSONG })}
                                        >
                                            <PlusIcon aria-hidden="true" />
                                            {l.enTulis}
                                        </button>
                                    </>
                                )}
                                {teks === "en" && isi && (
                                    <button
                                        type="button"
                                        className="btn btn--small btn--text-danger"
                                        onClick={() => badan({ en: undefined })}
                                    >
                                        {l.enBuang}
                                    </button>
                                )}
                            </section>
                            <section className="card" data-bidang="body.starter">
                                <h3>{t.fStarter}</h3>
                                <CodeBox
                                    lang="c"
                                    ariaLabel={t.fStarter}
                                    rows={9}
                                    maxRows={24}
                                    value={d.body.starter}
                                    onChange={(starter) => badan({ starter })}
                                />
                            </section>
                        </>
                    )}
                    {tab === "tes" && (
                        <>
                            {pasangan("samples")}
                            {pasangan("tests")}
                            <section className="card">
                                <h3>{t.limitsHead}</h3>
                                <div className="pan-angka">
                                    {(
                                        [
                                            ["timeMs", t.fTime, t.ms, 100],
                                            ["memKb", t.fMem, t.mb, 16_384],
                                        ] as const
                                    ).map(([k, nama, fmt, step]) => (
                                        <div className="ed__row" key={k} data-bidang={`limits.${k}`}>
                                            <b>{nama}</b>
                                            {kunci ? (
                                                <b className="mono">{fmt(d.limits[k])}</b>
                                            ) : (
                                                <span role="group" aria-label={nama}>
                                                    <Stepper
                                                        lang={lang}
                                                        value={d.limits[k]}
                                                        min={C_LIMITS[k].min}
                                                        max={C_LIMITS[k].max}
                                                        step={step}
                                                        fmt={fmt}
                                                        onChange={(x) =>
                                                            set({
                                                                limits: {
                                                                    ...d.limits,
                                                                    [k]: Math.min(
                                                                        C_LIMITS[k].max,
                                                                        Math.max(C_LIMITS[k].min, x),
                                                                    ),
                                                                },
                                                            })
                                                        }
                                                    />
                                                </span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </section>
                        </>
                    )}
                    {tab === "kunci" && (
                        <section className="card" data-bidang="reference">
                            <h3>{t.fReference}</h3>
                            <p className="small">{t.fReferenceHint}</p>
                            <CodeBox
                                lang="c"
                                ariaLabel={t.fReference}
                                rows={14}
                                maxRows={32}
                                readOnly={kunci}
                                value={d.reference}
                                onChange={(reference) => set({ reference })}
                            />
                            <Hasil lang={lang} ok={ada?.checkOk ?? null} berubah={berubah} cek={berubah ? null : cek} />
                            <span className="acts">
                                {!kunci && (
                                    <button
                                        type="button"
                                        className={`btn${terverifikasi ? "" : " btn--primary"}`}
                                        disabled={sibuk || menunggu || !!halang || lama}
                                        aria-busy={sibuk || undefined}
                                        onClick={() => void periksa()}
                                    >
                                        {kotor || id === null ? l.simpanCek : l.cek}
                                    </button>
                                )}
                                {terverifikasi && asal.status !== "ready" && !lama && (
                                    <button
                                        type="button"
                                        className="btn btn--primary"
                                        disabled={sibuk}
                                        onClick={() => void simpan("ready")}
                                    >
                                        {t.saveReady}
                                    </button>
                                )}
                            </span>
                            {!terverifikasi && !kunci && <p className="small">{l.siapNanti}</p>}
                        </section>
                    )}
                    {id !== null && ada && !kunci && (
                        <div className="pan-tulis__kaki">
                            <button
                                type="button"
                                className="btn btn--text-danger"
                                disabled={!!halang}
                                onClick={() => setMenghapus(true)}
                            >
                                {t.delete}
                            </button>
                        </div>
                    )}
                </div>
                <aside
                    className="grid grid-cols-[minmax(0,1fr)] gap-4 wide:sticky wide:top-20 wide:max-h-[calc(100dvh-6rem)] wide:overflow-y-auto"
                    aria-label={w.tulis.lihat}
                >
                    {salah.length > 0 && (
                        <div className="card pan-tulis__beres" ref={beres} tabIndex={-1}>
                            <h4>{l.belumBeres}</h4>
                            <ul>
                                {salah.map((x) => (
                                    <li key={x.field + x.kode}>
                                        <button type="button" className="linkbtn" onClick={() => keBidang(x.field)}>
                                            {namaBidang(x.field)}
                                        </button>
                                        : {t.field[x.kode] ?? x.kode}
                                    </li>
                                ))}
                            </ul>
                            {kembar && (
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    onClick={() => {
                                        const r = repairHiddenTests(d);
                                        set({ tests: r.tests });
                                        window.Toast?.show(t.fixTestsDone(r.dropped), "ok");
                                    }}
                                >
                                    {t.fixTests}
                                </button>
                            )}
                        </div>
                    )}
                    <h3>{w.tulis.lihat}</h3>
                    <SoalLc
                        lang={lang}
                        title={d.title.trim() || "..."}
                        tier={d.tier}
                        points={nilai}
                        tests={d.tests.length}
                        text={isi ?? d.body}
                        samples={d.samples}
                    />
                </aside>
            </div>

            {(kotor || lama) && (
                <Bilah
                    lang={lang}
                    lama={lama ? w.tulis.orangLain : null}
                    muat={ada && ada.version > versi.current ? () => naskah.muat(dariSoal(ada)) : null}
                    pesan={
                        lenyap
                            ? w.tulis.dihapus
                            : (halang ??
                              (salah.length
                                  ? w.tulis.beres(salah.length)
                                  : asal.status === "ready" && berubah
                                    ? l.jadiDraf
                                    : w.atur.belumSimpan))
                    }
                    salah={salah.length}
                    lenyap={lenyap}
                    mati={!!halang && !lenyap}
                    sibuk={sibuk}
                    onSimpan={() => void simpan()}
                />
            )}
            {menghapus && (
                <Confirm
                    title={t.delete}
                    body={t.deleteAsk}
                    no={t.deleteNo}
                    yes={t.deleteYes}
                    danger
                    onYes={() => void hapus()}
                    onNo={() => setMenghapus(false)}
                    lang={lang}
                />
            )}
        </div>
    );
}

/** The samples a CaAs sees, or the hidden tests: input beside output, one block each. */
function Pasangan({
    lang,
    k,
    rows,
    kunci,
    onUbah,
}: {
    lang: Lang;
    k: "samples" | "tests";
    rows: readonly CSample[];
    kunci: boolean;
    onUbah(f: (xs: CSample[]) => CSample[]): void;
}) {
    const t = PR[lang],
        batas = C_LIMITS[k],
        contoh = k === "samples",
        nama = contoh ? t.sampleN : t.testN;
    const [baru, setBaru] = useState(-1);
    return (
        <section className="card" data-bidang={k}>
            <h3>{contoh ? t.fSamples : t.fTests}</h3>
            <p className="small">{contoh ? t.samplesHint : t.testsHint}</p>
            {rows.map((x, i) => (
                <section className="pan-jawab__kotak" key={i} data-bidang={`${k}.${i}`} aria-label={nama(i + 1)}>
                    <div className="pan-jawab__kepala">
                        <b>{nama(i + 1)}</b>
                        {!kunci && (
                            <Hapus
                                label={`${t.remove}: ${nama(i + 1)}`}
                                boleh={rows.length > batas.min}
                                onHapus={() => onUbah((xs) => xs.filter((_, j) => j !== i))}
                            />
                        )}
                    </div>
                    <div className="grid gap-3 tablet:grid-cols-2">
                        {(["input", "output"] as const).map((s) => (
                            <Field key={s} label={s === "input" ? t.inLabel : t.outLabel}>
                                <textarea
                                    className="mono"
                                    rows={Math.min(8, Math.max(2, x[s].split("\n").length))}
                                    maxLength={C_LIMITS.io}
                                    spellCheck={false}
                                    readOnly={kunci}
                                    autoFocus={s === "input" && i === baru}
                                    value={x[s]}
                                    onChange={(e) =>
                                        onUbah((xs) => xs.map((y, j) => (j === i ? { ...y, [s]: e.target.value } : y)))
                                    }
                                />
                            </Field>
                        ))}
                    </div>
                </section>
            ))}
            {!kunci && (
                <button
                    type="button"
                    className="btn"
                    disabled={rows.length >= batas.max}
                    onClick={() => {
                        setBaru(rows.length);
                        onUbah((xs) => [...xs, { input: "", output: "" }]);
                    }}
                >
                    <PlusIcon aria-hidden="true" />
                    {contoh ? t.addSample : t.addTest}
                </button>
            )}
        </section>
    );
}

/** Where the key stands: waiting, broken, or how each hidden test came out. */
function Hasil({
    lang,
    ok,
    berubah,
    cek,
}: {
    lang: Lang;
    ok: boolean | null;
    /** Judged content changed since: the last result says nothing */ berubah: boolean;
    cek: ProblemCheck | null;
}) {
    const t = PR[lang],
        l = BW[lang].live,
        menunggu = cek?.status === "antre" || cek?.status === "diambil";
    const [lama, setLama] = useState(false);
    useEffect(() => {
        setLama(false);
        if (!menunggu) return;
        const id = setTimeout(() => setLama(true), 20_000);
        return () => clearTimeout(id);
    }, [menunggu, cek?.id]);
    if (menunggu)
        return (
            <p className="gbanner" role="status">
                <span>{lama ? l.menungguLama : cek?.status === "diambil" ? t.checking : l.menunggu}</span>
            </p>
        );
    const baik = ok === true && !berubah,
        gagal = ok === false && !berubah,
        Ikon = baik ? CheckCircleIcon : WarningCircleIcon;
    return (
        <div className="pan-tulis__hasil" role="status">
            <p>
                <Badge tone={baik ? "ok" : gagal ? "danger" : "warn"}>
                    <Ikon aria-hidden="true" />
                    {baik ? t.keyOk : gagal ? t.keyBad : t.keyNo}
                </Badge>
                <span className="small">
                    {berubah
                        ? l.kunciBerubah
                        : cek?.status === "gagal"
                          ? t.checkAgent
                          : cek?.compileLog != null
                            ? t.checkCompile
                            : baik
                              ? t.keyOkHint
                              : gagal
                                ? t.keyBadHint
                                : t.keyNoHint}
                </span>
            </p>
            {cek?.compileLog != null && <pre>{cek.compileLog}</pre>}
            {!!cek?.verdicts.length && (
                <ul aria-label={t.checkTests}>
                    {cek.verdicts.map((v, i) => (
                        <li key={i}>
                            <Badge tone={v === "ac" ? "ok" : "danger"}>
                                {i + 1} · {t.verdict[v] ?? v}
                            </Badge>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
