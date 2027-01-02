/**
 * One written question: its text and key on the left, what a CaAs gets on the right. Saving never touches what was typed since
 * the press, and a colleague's save is said, not overwritten. A question that was shown keeps its structure; its key opens
 * with Perbaiki Kunci and is saved with a note.
 */
import { useEffect, useRef, useState } from "react";
import { ShuffleIcon, WarningIcon } from "@phosphor-icons/react";
import { localeOf } from "../../../../../lib/app";
import type { Lang } from "../../../../../lib/language";
import type {
    ExamConfigResponse,
    QuestionLogLine,
    QuestionSummary,
    SaveResponse,
} from "../../../../../lib/recruitment/exam/bank-api";
import { useBankQuestion } from "../../../../../lib/recruitment/exam/bank-client";
import {
    blankDraft,
    changeFormat,
    codeLangOf,
    fromFull,
    keySig,
    keySummary,
    previewOf,
    problems,
    savePayload,
    structureChanged,
    syncBlanks,
    type Draft,
} from "../../../../../lib/recruitment/exam/bank-draft";
import { isFail, recPost } from "../../../../../lib/recruitment/client";
import { defaultQuestionPoints } from "../../../../../lib/recruitment/exam/config";
import {
    FORMATS,
    LANGS_OF_PART,
    PHASE1_PARTS,
    type CodeLang,
    type Format,
    type Phase1Part,
    type Value,
} from "../../../../../lib/recruitment/exam/types";
import Confirm from "../../../../ui/Confirm";
import Dialog from "../../../../ui/Dialog";
import Field from "../../../../ui/Field";
import StateView from "../../../../ui/StateView";
import Stepper from "../../../../ui/Stepper";
import { QuestionCard } from "../../../exam/render";
import { saat } from "../../../waktu";
import CodeBox from "../../tes/bank/CodeBox";
import { BK } from "../../tes/bank/bankStrings";
import Keputusan, { type Putusan } from "../../tes/nilai/Keputusan";
import { PN } from "../../tes/penilaian/penilaianStrings";
import { BW } from "../bankKata";
import { Tertutup } from "./bagian";
import Gambar from "./Gambar";
import Isian from "./Isian";
import { useNaskah } from "./naskah";
import { BarisPilihan, BarisSalah } from "./Kode";
import Pasangan from "./Pasangan";
import Pilihan from "./Pilihan";
import { Bilah, Kepala } from "./Rangka";
import Susun from "./Susun";
import { Paged } from "../../../../ui/Pager";

interface Isi {
    prompt: string;
    points?: number;
    code?: { lang: CodeLang; src: string };
    lang?: CodeLang;
}

export default function Editor({
    lang,
    id,
    part,
    config,
    rows,
    onBack,
    onBuka,
    onSaved,
}: {
    lang: Lang;
    id: number | null;
    part: Phase1Part;
    config: ExamConfigResponse;
    /** This part's questions, in list order */ rows: QuestionSummary[];
    onBack(): void;
    onBuka(id: number): void;
    /** After a save: a new question has its id now, and it may have moved to another part */ onSaved(q: {
        id: number;
        part: Phase1Part;
    }): void;
}) {
    const t = BK[lang],
        w = BW[lang],
        u = w.tulis,
        ang = (n: number) => n.toLocaleString(localeOf(lang));
    const q = useBankQuestion(id, id !== null),
        ada = q.data?.question ?? null,
        log = q.data?.log ?? [];
    const [awal] = useState<Draft | null>(() => (id === null ? blankDraft(part, LANGS_OF_PART[part][0]) : null));
    const naskah = useNaskah(awal, ada && { version: ada.version, draft: fromFull(ada) }),
        { asal, d, kotor, lama, versi } = naskah;
    const [sibuk, setSibuk] = useState(false);
    const [kunciBuka, setKunciBuka] = useState(false);
    const [dialog, setDialog] = useState<"kunci" | "hapus" | Putusan | null>(null);
    const [catatan, setCatatan] = useState("");
    const [kursi, setKursi] = useState(112);
    const [jawab, setJawab] = useState<Value>(null);
    /** What each format held before another one was tried, and each blank before it left the text */
    const dulu = useRef<{
        format: Partial<Record<Format, Draft>>;
        celah: Parameters<typeof syncBlanks>[1];
    }>({ format: {}, celah: new Map() });
    const beres = useRef<HTMLDivElement>(null);
    // Another version, loaded or just saved: its key is closed again.
    useEffect(() => setKunciBuka(false), [asal]);

    const kepala = {
        lang,
        id,
        onBack,
        onBuka,
        rows: rows.map((x) => ({
            id: x.id,
            judul: x.title,
            rinci: t.formats[x.format],
            status: x.voided ? ("void" as const) : x.status,
        })),
    };
    const lenyap = id !== null && q.updatedAt !== null && !q.errors && !ada;
    if (!d || !asal || (lenyap && !kotor))
        return (
            <div className="pan-tulis">
                <Kepala {...kepala} />
                {q.updatedAt === null && q.errors < 2 ? (
                    <StateView kind="loading" title={t.loading} />
                ) : (
                    <StateView kind={ada ? "loading" : "error"} title={q.errors ? w.gagal : u.hilang} />
                )}
            </div>
        );

    const tampil = !!ada?.shown,
        batal = !!ada?.voided,
        tetap = tampil,
        tutup = tampil && !kunciBuka;
    const salah = [...new Set(problems(d).map((x) => t.problem(x)))];
    const siapDisentuh = config.running && (asal.status === "ready" || d.status === "ready");
    const halang = siapDisentuh ? u.berjalan : tampil && structureChanged(asal, d) ? t.structureLocked : null;
    const isi = d.body as Isi,
        bawaan = defaultQuestionPoints(config.config)[d.part],
        nilai = isi.points ?? bawaan;
    const bahasaKode: CodeLang = isi.lang ?? isi.code?.lang ?? codeLangOf(d.lang);
    const adaKode = d.format === "lines" || d.format === "fix" || d.format === "fitb";
    const ubah = (f: (x: Draft) => Draft) => naskah.ubah((x) => syncBlanks(f(x), dulu.current.celah));
    const set = (x: Draft) => ubah(() => x);
    const badan = (x: Partial<Isi>) => ubah((y) => ({ ...y, body: { ...y.body, ...x } }) as Draft);
    const pratinjau = previewOf(d, kursi),
        acak =
            "shuffle" in d.body ? !!d.body.shuffle : d.format === "fix" || d.format === "order" || d.format === "match";

    const gantiFormat = (f: Format) => {
        if (f === d.format) return;
        dulu.current.format[d.format] = d;
        const x = dulu.current.format[f];
        set(
            x
                ? ({
                      ...d,
                      format: f,
                      answer: x.answer,
                      body: { ...x.body, prompt: d.body.prompt, images: d.body.images },
                  } as Draft)
                : changeFormat(d, f),
        );
        setJawab(null);
    };

    async function simpan(note?: string) {
        if (!d || sibuk || (halang && !lenyap)) return;
        if (salah.length) {
            beres.current?.scrollIntoView({ block: "center" });
            return beres.current?.focus({ preventScroll: true });
        }
        if (tampil && keySig(d) !== keySig(asal!) && !note) return setDialog("kunci");
        const kirim = d;
        setSibuk(true);
        const r = await recPost<SaveResponse>(
            "question-save",
            savePayload({ ...kirim, id: lenyap ? null : (id ?? kirim.id), version: versi.current }, note),
        );
        setSibuk(false);
        if (isFail(r)) {
            if (r.kode === "tidak_ada") q.refresh();
            if (r.kode === "versi_lama") {
                q.refresh();
                setDialog(null);
                return naskah.tandaiLama();
            }
            return window.Toast?.show(t.err[r.kode] ?? t.err.other, "danger");
        }
        const baru = fromFull(r.question);
        naskah.tersimpan(kirim, { version: baru.version, draft: baru });
        setDialog(null);
        setCatatan("");
        window.Toast?.show(
            baru.part !== part
                ? u.pindah(t.parts[baru.part])
                : r.kind === "same"
                  ? t.savedSame
                  : id === null || lenyap
                    ? t.savedNew
                    : t.saved(baru.version),
            "ok",
        );
        // Somewhere else by now: the answer pulls nobody back.
        if (!naskah.hidup.current) return;
        onSaved({ id: r.question.id, part: baru.part });
        q.refresh();
    }
    async function hapus() {
        const r = await recPost<{ ok: true }>("question-delete", { id });
        if (isFail(r)) return window.Toast?.show(t.err[r.kode] ?? t.err.other, "danger");
        naskah.muat({ version: versi.current, draft: d! });
        window.Toast?.show(t.deleted, "ok");
        onBack();
    }

    const n = PN[lang];
    const kunci = { set, lang, tetap, tutup };
    return (
        <div className="pan-tulis">
            <Kepala {...kepala} status={d.status} onStatus={(status) => ubah((y) => ({ ...y, status }))} />
            {batal && (
                <div className="gbanner gbanner--warn">
                    <WarningIcon aria-hidden="true" />
                    <p>
                        <b>{t.voidedNote}.</b> {ada?.voidNote && t.voidedWhy(ada.voidNote)}
                    </p>
                    <button
                        type="button"
                        className="btn btn--small"
                        onClick={() =>
                            setDialog({
                                judul: n.unvoidTitle,
                                isi: n.unvoidBody,
                                catatan: n.voidNote,
                                tombol: n.unvoid,
                                wajib: true,
                                aksi: "question-unvoid",
                                badan: { id },
                                sukses: n.unvoidDone,
                                soal: ada?.title,
                            })
                        }
                    >
                        {n.unvoid}
                    </button>
                </div>
            )}
            {tampil && !batal && <Tertutup>{u.tampil}</Tertutup>}
            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 items-start wide:grid-cols-2">
                <div className="pan-tulis__isi">
                    <section className="card">
                        <h3>{u.soal}</h3>
                        <Field label={u.judul} hint={u.judulIsi}>
                            <input
                                value={d.title}
                                maxLength={200}
                                autoComplete="off"
                                autoFocus={id === null}
                                onChange={(e) => ubah((x) => ({ ...x, title: e.target.value }))}
                            />
                        </Field>
                        {tetap ? (
                            <p className="small">
                                {t.parts[d.part]} · {t.formats[d.format]} · {t.langs[d.lang]}
                            </p>
                        ) : (
                            <>
                                <div className="grid gap-2" role="group" aria-label={u.bagian}>
                                    <span className="lbl">{u.bagian}</span>
                                    <span className="mchips">
                                        {PHASE1_PARTS.map((x) => (
                                            <button
                                                key={x}
                                                type="button"
                                                className="chipbtn"
                                                aria-pressed={d.part === x}
                                                onClick={() =>
                                                    ubah(
                                                        (y) =>
                                                            ({
                                                                ...y,
                                                                part: x,
                                                                lang: (LANGS_OF_PART[x] as readonly string[]).includes(
                                                                    y.lang,
                                                                )
                                                                    ? y.lang
                                                                    : LANGS_OF_PART[x][0],
                                                            }) as Draft,
                                                    )
                                                }
                                            >
                                                {t.parts[x]}
                                            </button>
                                        ))}
                                    </span>
                                </div>
                                <div className="grid gap-2" role="group" aria-label={t.fieldFormat}>
                                    <span className="lbl">{t.fieldFormat}</span>
                                    <span className="mchips">
                                        {FORMATS.map((x) => (
                                            <button
                                                key={x}
                                                type="button"
                                                className="chipbtn"
                                                aria-pressed={d.format === x}
                                                onClick={() => gantiFormat(x)}
                                            >
                                                {t.formats[x]}
                                            </button>
                                        ))}
                                    </span>
                                    <span className="small">{t.formatHint[d.format]}</span>
                                </div>
                                {LANGS_OF_PART[d.part].length > 1 && (
                                    <div className="grid gap-2" role="group" aria-label={t.fieldLang}>
                                        <span className="lbl">{t.fieldLang}</span>
                                        <span className="mchips">
                                            {LANGS_OF_PART[d.part].map((x) => (
                                                <button
                                                    key={x}
                                                    type="button"
                                                    className="chipbtn"
                                                    aria-pressed={d.lang === x}
                                                    onClick={() => ubah((y) => ({ ...y, lang: x }) as Draft)}
                                                >
                                                    {t.langs[x]}
                                                </button>
                                            ))}
                                        </span>
                                    </div>
                                )}
                            </>
                        )}
                    </section>
                    <section className="card">
                        <h3>{u.isi}</h3>
                        <CodeBox
                            lang="md"
                            ariaLabel={t.fieldPrompt}
                            rows={6}
                            maxRows={20}
                            value={isi.prompt}
                            onChange={(prompt) => badan({ prompt })}
                        />
                        <p className="small">{t.promptHint}</p>
                        {(adaKode || d.format === "order") && (
                            <div className="flex flex-wrap items-center justify-between gap-3 mt-2">
                                <h4>{adaKode ? t.codeLabel : t.codeLang}</h4>
                                <div className="seg" role="group" aria-label={t.codeLang}>
                                    {(["c", "text"] as const).map((x) => (
                                        <button
                                            key={x}
                                            type="button"
                                            aria-pressed={bahasaKode === x}
                                            onClick={() =>
                                                badan(
                                                    adaKode
                                                        ? { code: { lang: x, src: isi.code?.src ?? "" } }
                                                        : { lang: x },
                                                )
                                            }
                                        >
                                            {t.codeLangs[x]}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                        {adaKode && (
                            <CodeBox
                                key={d.format}
                                lang={bahasaKode === "text" ? "text" : "c"}
                                ariaLabel={t.codeLabel}
                                rows={9}
                                maxRows={30}
                                value={isi.code?.src ?? ""}
                                onChange={(src) =>
                                    ubah(
                                        (x) =>
                                            ({ ...x, body: { ...x.body, code: { lang: bahasaKode, src } } }) as Draft,
                                    )
                                }
                            />
                        )}
                        <Gambar d={d} ubah={ubah} lang={lang} />
                    </section>
                    <section className="card">
                        <div className="pan-jawab__kepala">
                            <h3>{u.jawaban}</h3>
                            {tampil && !kunciBuka && (
                                <button type="button" className="btn btn--small" onClick={() => setKunciBuka(true)}>
                                    {t.keyOpen}
                                </button>
                            )}
                        </div>
                        {tutup && <Tertutup>{u.kunciTutup}</Tertutup>}
                        {d.format === "single" || d.format === "multi" ? (
                            <Pilihan d={d} {...kunci} />
                        ) : d.format === "lines" ? (
                            <BarisSalah d={d} {...kunci} />
                        ) : d.format === "fix" ? (
                            <BarisPilihan d={d} {...kunci} />
                        ) : d.format === "order" ? (
                            <Susun d={d} {...kunci} />
                        ) : d.format === "match" ? (
                            <Pasangan d={d} {...kunci} />
                        ) : (
                            <Isian d={d} {...kunci} />
                        )}
                        <div className="pan-angka">
                            <div className="ed__row">
                                <span>
                                    <b>{t.fieldPoints}</b>
                                    <span className="small">{u.nilaiIsi(ang(bawaan))}</span>
                                </span>
                                {tetap ? (
                                    <b className="mono">{ang(nilai)}</b>
                                ) : (
                                    <span className="acts" role="group" aria-label={t.fieldPoints}>
                                        {isi.points !== undefined && (
                                            <button
                                                type="button"
                                                className="btn btn--small"
                                                onClick={() => badan({ points: undefined })}
                                            >
                                                {u.nilaiSama}
                                            </button>
                                        )}
                                        <Stepper
                                            lang={lang}
                                            value={nilai}
                                            min={1}
                                            max={4000}
                                            step={5}
                                            fmt={ang}
                                            onChange={(x) =>
                                                badan({
                                                    points: x === bawaan ? undefined : Math.min(4000, Math.max(1, x)),
                                                })
                                            }
                                        />
                                    </span>
                                )}
                            </div>
                        </div>
                    </section>
                    {id !== null && (
                        <div className="pan-tulis__kaki">
                            {log.length > 0 && <Riwayat lang={lang} log={log} />}
                            {tampil
                                ? !batal && (
                                      <button
                                          type="button"
                                          className="btn btn--text-danger"
                                          onClick={() =>
                                              setDialog({
                                                  judul: t.voidTitle,
                                                  isi: t.voidDesc,
                                                  catatan: n.voidNote,
                                                  contoh: n.voidNotePh,
                                                  tombol: t.voidOpen,
                                                  wajib: true,
                                                  aksi: "question-void",
                                                  badan: { id },
                                                  sukses: t.voidDone,
                                                  soal: ada?.title,
                                              })
                                          }
                                      >
                                          {t.voidOpen}
                                      </button>
                                  )
                                : ada && (
                                      <button
                                          type="button"
                                          className="btn btn--text-danger"
                                          onClick={() => setDialog("hapus")}
                                      >
                                          {t.delete}
                                      </button>
                                  )}
                        </div>
                    )}
                </div>
                <aside
                    className="grid grid-cols-[minmax(0,1fr)] gap-4 wide:sticky wide:top-20 wide:max-h-[calc(100dvh-6rem)] wide:overflow-y-auto"
                    aria-label={u.lihat}
                >
                    <div className="pan-jawab__kepala">
                        <span>
                            <h3>{u.lihat}</h3>
                            {acak && <span className="small">{u.lihatIsi}</span>}
                        </span>
                        {acak && (
                            <button
                                type="button"
                                className="btn btn--small"
                                disabled={!pratinjau}
                                onClick={() => {
                                    setKursi(kursi + 1);
                                    setJawab(null);
                                }}
                            >
                                <ShuffleIcon aria-hidden="true" />
                                {t.shuffleAgain}
                            </button>
                        )}
                    </div>
                    {pratinjau && !salah.length ? (
                        <QuestionCard
                            view={pratinjau}
                            codeLang={bahasaKode}
                            index={0}
                            total={1}
                            value={jawab}
                            onChange={setJawab}
                            lang={lang}
                        />
                    ) : (
                        <div className="card pan-tulis__beres" ref={beres} tabIndex={-1}>
                            <h4>{u.belumBisa}</h4>
                            <ul>
                                {salah.map((x) => (
                                    <li key={x}>{x}</li>
                                ))}
                            </ul>
                        </div>
                    )}
                </aside>
            </div>

            {(kotor || lama) && (
                <Bilah
                    lang={lang}
                    lama={
                        lama
                            ? (log.filter((x) => x.kind !== "void" && x.kind !== "unvoid").at(-1)?.nama ?? u.orangLain)
                            : null
                    }
                    muat={
                        ada && ada.version > versi.current
                            ? () => naskah.muat({ version: ada.version, draft: fromFull(ada) })
                            : null
                    }
                    pesan={lenyap ? u.dihapus : (halang ?? (salah.length ? u.beres(salah.length) : w.atur.belumSimpan))}
                    salah={salah.length}
                    lenyap={lenyap}
                    mati={!!halang && !lenyap}
                    sibuk={sibuk}
                    onSimpan={() => void simpan()}
                />
            )}

            <Dialog
                open={dialog === "kunci"}
                onClose={() => setDialog(null)}
                tahan={() => sibuk}
                title={t.keyTitle}
                sub={t.keyDesc}
                lang={lang}
                actions={
                    <>
                        <button type="button" className="btn" disabled={sibuk} onClick={() => setDialog(null)}>
                            {t.cancel}
                        </button>
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={sibuk || !catatan.trim()}
                            aria-busy={sibuk || undefined}
                            onClick={() => void simpan(catatan)}
                        >
                            {t.keySave}
                        </button>
                    </>
                }
            >
                <dl className="pan-tulis__beda">
                    <dt>{t.keyBefore}</dt>
                    <dd>{keySummary(asal)}</dd>
                    <dt>{t.keyAfter}</dt>
                    <dd>{keySummary(d)}</dd>
                </dl>
                <Field label={t.keyNote}>
                    <textarea
                        rows={3}
                        maxLength={500}
                        placeholder={t.keyNotePh}
                        value={catatan}
                        onChange={(e) => setCatatan(e.target.value)}
                    />
                </Field>
            </Dialog>
            {dialog === "hapus" && (
                <Confirm
                    title={t.deleteTitle}
                    body={u.hapusIsi}
                    no={t.cancel}
                    yes={t.delete}
                    danger
                    onYes={() => void hapus()}
                    onNo={() => setDialog(null)}
                    lang={lang}
                />
            )}
            {dialog && typeof dialog === "object" && (
                <Keputusan lang={lang} p={dialog} halang={[]} onClose={() => setDialog(null)} onSaved={q.refresh} />
            )}
        </div>
    );
}

function Riwayat({ lang, log }: { lang: Lang; log: QuestionLogLine[] }) {
    const t = BK[lang];
    return (
        <details className="pan-lipat">
            <summary>
                {t.history} <span className="n">{log.length}</span>
            </summary>
            <Paged items={log} id="soal-log" size={5} lang={lang}>
                {(hal) => (
                    <ul className="pan-baris">
                        {hal.map((x) => (
                            <li key={x.id}>
                                <span>
                                    <b>{t.historyKind[x.kind] ?? x.kind}</b>
                                    <small>
                                        {x.nama ?? x.who} · {saat(x.at, lang)}
                                        {x.note && ` · ${x.note}`}
                                    </small>
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </Paged>
        </details>
    );
}
