/**
 * The drawer's Cutting: why this CaAs sits where they do, what the stage gave them, the way here, and the note that goes with the proposal.
 * Read only but for the note; the proposal itself is at the drawer's foot.
 */
import { useState } from "react";
import { DownloadSimpleIcon, EyeIcon, NoteIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import { isFail, recPost, useRecCutDetail } from "../../../../lib/recruitment/client";
import type { Reason } from "../../../../lib/recruitment/admission/cutting";
import { tanggalWib } from "../../../../lib/recruitment/gates";
import { useIvNilai } from "../../../../lib/recruitment/interview/client";
import type { CutDetailResponse, CutRowView, CutStage, Proposal } from "../../../../lib/recruitment/types";
import Badge from "../../../ui/Badge";
import Field from "../../../ui/Field";
import LoadView from "../../../ui/LoadView";
import { S2 } from "../../s2Strings";
import { saat } from "../../waktu";
import Bentrok from "../caas/Bentrok";
import type { Simpan } from "../caas/useSimpan";
import { CK } from "../iv/catatanStrings";
import IsiLembar from "../iv/mengajar/IsiLembar";
import { RK } from "../iv/mengajar/rekapKata";
import { NADA_HADIR } from "../tubes/Kehadiran";
import { ML } from "../tubes/malamKata";
import { RT } from "../tubes/rekapKata";
import { ED, fmtEdit } from "../iv/editedStrings";
import { unduhLembarPdf } from "../iv/lembarPdf";
import { RB } from "../rollback/rollbackStrings";
import { CS } from "./cutStrings";
import { angka, NADA_USUL, NADA_VONIS } from "./CutTabel";
import { CW } from "./cutWhyStrings";
import TesResult from "./TesResult";
import { Paged } from "../../../ui/Pager";

/** What the Cutting board hands to the drawer about the open CaAs. */
export interface CutLaci {
    stage: CutStage;
    row: CutRowView;
    /** Those the arrows walk, in the board's order; the open one is always among them. */
    list: CutRowView[];
    /** 1-based place on the whole board, and how many are on it */
    rank: number;
    total: number;
    /** Places inside the cut line; null where the stage has none */
    /** How many the line lets through, and whether this one is among them; null where there is no line */
    garis: { lolos: number; dalam: boolean } | null;
    skala: number;
    alasan: readonly Reason[];
    /** What a verdict is called in this stage */
    vonis(v: "lolos" | "ragu" | "cut"): string;
    /** May propose, and this one is not locked */
    bisa: boolean;
    onUsul(r: CutRowView, x: Proposal): void;
    /** May open the recap of Tubes */
    rekapTubes: boolean;
    /** Goes to another stage's part of the panel with this CaAs */
    onTahap(st: Exclude<CutStage, "berkas">): void;
    /** Reads the interview sheet; the drawer makes room for it */
}

const NADA_LABEL = { jago: "ok", perhatian: "warn", banyak: "danger", standar: "muted" } as const;

export default function LaciCutting({
    lang,
    cut,
    usulan,
    rollback,
    onBerkas,
    pergi,
    onUbah,
}: {
    lang: Lang;
    cut: CutLaci;
    usulan: Simpan;
    /** May seal an opened envelope again */
    rollback: boolean;
    /** Opens the drawer's own Berkas; left out for a seat that may not see it */
    onBerkas?(): void;
    /** Leaves the drawer once everything typed is saved */
    pergi(ke: () => void): void;
    onUbah(): void;
}) {
    const w = CW[lang],
        c = CS[lang],
        s2 = S2[lang].cut,
        r = RB[lang],
        { row, stage, rank, garis } = cut;
    const det = useRecCutDetail(stage, row.id);
    const d = det.data;
    const [sibuk, setSibuk] = useState(false);
    // The line already says how near it is, and the note itself stands right below.
    // Of Mengajar the verdict is said in words of its own.
    const ajar = stage === "mengajar",
        rk = RK[lang].cutting;
    const sebab = cut.alasan.filter(
        (x) => !["nearAbove", "nearBelow", "hasNote", ...(ajar ? ["ragu", "gugur"] : [])].includes(x.key),
    );
    const kenapa = [
        garis && w.whyLine(rank, garis.lolos, garis.dalam),
        ajar && (row.iv?.case?.status === "gugur" ? rk.gugur : row.iv?.verdict && rk.vonis(cut.vonis(row.iv.verdict))),
        ajar
            ? row.iv?.waw != null && rk.waw(Math.round(row.iv.waw))
            : stage !== "berkas" &&
              (row.total !== null ? w.whyScore(angka(row.total, lang), angka(cut.skala, lang)) : w.whyNoScore),
        row.tubes?.hadir &&
            row.tubes.hadir !== "hadir" &&
            RT[lang].cutting.absen(ML[lang].giliran.hadir[row.tubes.hadir]),
        ...sebab.map((x) => w.whyText[x.key](x.n)),
        !sebab.length && !ajar && w.whyNone,
    ].filter(Boolean) as string[];

    async function segel() {
        setSibuk(true);
        const x = await recPost<{ ok: true; sealed: number }>("envelope-reset", {
            stage,
            candidateId: row.id,
        });
        setSibuk(false);
        if (isFail(x)) return void window.Toast?.show(r.failed, "danger");
        window.Toast?.show(r.seal.done(x.sealed), "ok");
        onUbah();
    }

    return (
        <div className="pan-lcut">
            <div>
                <section className="card">
                    <h3>{w.why}</h3>
                    <ul className="pan-kenapa">
                        {kenapa.map((x) => (
                            <li key={x}>{x}</li>
                        ))}
                    </ul>
                    {row.proposal === "tahan" && !row.locked && <p className="small">{w.heldNote}</p>}
                    {d?.candidate.panitiaNote && (
                        <p className="pan-catat" data-nada="baru">
                            <NoteIcon aria-hidden="true" />
                            <span>
                                <b>{w.panitiaNote}</b> {d.candidate.panitiaNote}
                            </span>
                        </p>
                    )}
                </section>
                <section className="card">
                    {cut.bisa || usulan.kotor ? (
                        <Field label={w.cutNote} hint={c.noteHint}>
                            <textarea
                                rows={3}
                                maxLength={200}
                                readOnly={!cut.bisa}
                                value={usulan.teks}
                                onChange={(e) => usulan.set(e.target.value)}
                                onBlur={() => void usulan.simpan()}
                            />
                        </Field>
                    ) : (
                        <>
                            <h3>{w.cutNote}</h3>
                            <p className={row.note ? "m-0" : "small"}>{row.note || c.noteNone}</p>
                        </>
                    )}
                    <Bentrok lang={lang} s={usulan} />
                </section>
                {d && <Berkasnya lang={lang} d={d} />}
                {d && (
                    <section className="card">
                        <h3>{w.hadir}</h3>
                        {d.attendance.length === 0 && <p className="small">{w.hadirNone}</p>}
                        <Paged items={d.attendance} id="cut-hadir" size={5} lang={lang}>
                            {(hal) => (
                                <ul className="pan-baris">
                                    {hal.map((a) => (
                                        <li key={`${a.title}-${a.on}`}>
                                            <span>
                                                {a.title}
                                                {(a.at || a.reason) && (
                                                    <small>
                                                        {[
                                                            a.at && (a.via === "manual" ? w.viaManual(a.by) : w.viaQr),
                                                            a.reason,
                                                        ]
                                                            .filter(Boolean)
                                                            .join(" · ")}
                                                    </small>
                                                )}
                                            </span>
                                            <Badge tone={a.at ? "ok" : "danger"}>
                                                {a.at ? w.came(tanggalWib(new Date(a.at)).jam) : w.missed}
                                            </Badge>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Paged>
                    </section>
                )}
            </div>
            <div>
                {!d && (
                    <LoadView lang={lang} poll={det} loading={w.loading} failed={w.loadFail} body={c.loadFailBody} />
                )}
                {d && stage === "tes_tulis" && d.tes !== undefined && (
                    <div className="card">
                        <TesResult lang={lang} tes={d.tes} />
                    </div>
                )}
                {d?.iv?.ajar && <IsiLembar lang={lang} l={d.iv.ajar} />}
                {d?.iv?.tubes && <NilaiTubes lang={lang} iv={d.iv} t={d.iv.tubes} />}
                {d?.iv && stage === "wawancara" && (
                    <section className="card">
                        <Penguji lang={lang} iv={d.iv} />
                        <Lembarnya lang={lang} id={row.id} onTahap={() => pergi(() => cut.onTahap("wawancara"))} />
                    </section>
                )}
                {d && (
                    <section className="card">
                        <h3>{w.trail}</h3>
                        {d.trail.length === 0 && <p className="small">{w.trailNone}</p>}
                        <Paged items={d.trail} id="cut-jejak" size={5} lang={lang}>
                            {(hal) => (
                                <ul className="pan-baris">
                                    {hal.map((x) => {
                                        const st = x.stage,
                                            nama = s2.stageName[st],
                                            buka = st === "berkas" ? onBerkas : () => pergi(() => cut.onTahap(st));
                                        return (
                                            <li key={x.stage}>
                                                <span>
                                                    {buka ? (
                                                        <button
                                                            type="button"
                                                            className="linkbtn"
                                                            aria-label={w.trailOpen(nama)}
                                                            onClick={buka}
                                                        >
                                                            {nama}
                                                        </button>
                                                    ) : (
                                                        nama
                                                    )}
                                                    <small>
                                                        {[
                                                            x.score !== null
                                                                ? w.trailScore(angka(x.score, lang), angka(x.max, lang))
                                                                : st !== "mengajar" && w.trailNoScore,
                                                            x.verdict && w.verdicts[x.verdict],
                                                        ]
                                                            .filter(Boolean)
                                                            .join(" · ")}
                                                    </small>
                                                </span>
                                                {x.proposal ? (
                                                    <Badge tone={NADA_USUL[x.proposal]}>{w.result[x.proposal]}</Badge>
                                                ) : (
                                                    <span className="small">{w.notProposed}</span>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </Paged>
                        {(stage === "mengajar" || (stage === "tubes" && cut.rekapTubes)) && (
                            <button
                                type="button"
                                className="btn btn--small"
                                onClick={() => pergi(() => cut.onTahap(stage))}
                            >
                                {stage === "mengajar" ? RK[lang].bukaLembar : RT[lang].cutting.keRekap}
                            </button>
                        )}
                    </section>
                )}
            </div>
            {d && (
                <details className="pan-lipat">
                    <summary>
                        {w.history} <span className="small">{d.history.length}</span>
                    </summary>
                    {d.history.length === 0 && <p className="small">{w.historyNone}</p>}
                    <Paged items={d.history} id="cut-riwayat" size={5} lang={lang}>
                        {(hal) => (
                            <ul className="pan-baris">
                                {hal.map((h, i) => (
                                    <li key={i}>
                                        <span>
                                            {h.proposal === (d.history[i + 1]?.proposal ?? null)
                                                ? w.noted(h.by)
                                                : h.proposal
                                                  ? w.proposed(h.by, s2.reason[h.proposal])
                                                  : w.cleared(h.by)}
                                            {h.note && <small>{h.note}</small>}
                                        </span>
                                        <span className="small">{saat(h.at, lang)}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Paged>
                </details>
            )}
            {rollback && row.opened && (
                <div className="ed__row">
                    <span className="small">{r.drawerHint}</span>
                    <button type="button" className="btn" disabled={sibuk} onClick={() => void segel()}>
                        {r.candidate.sealButton}
                    </button>
                </div>
            )}
        </div>
    );
}

/** The document check in short; whoever may open the documents has the drawer's Berkas beside this. */
function Berkasnya({ lang, d }: { lang: Lang; d: CutDetailResponse }) {
    const w = CW[lang],
        k = d.candidate;
    const isi: [string, string | number | null][] = [
        [w.status, w.statusName[k.status] ?? k.status],
        [w.score, k.berkasScore],
        [w.ipk, k.ipk?.toFixed(2) ?? null],
        [w.revisions, k.revisions || null],
        [w.reviewNote, k.reviewNote],
    ];
    return (
        <section className="card">
            <h3>{w.berkas}</h3>
            <dl className="pan-dl">
                {isi.map(
                    ([nama, v]) =>
                        v !== null && (
                            <div key={nama}>
                                <dt>{nama}</dt>
                                <dd>{v}</dd>
                            </div>
                        ),
                )}
            </dl>
        </section>
    );
}

/** What a member's total in Tubes is made of, and what each sheet comes to. */
function NilaiTubes({
    lang,
    iv,
    t: x,
}: {
    lang: Lang;
    iv: NonNullable<CutDetailResponse["iv"]>;
    t: NonNullable<NonNullable<CutDetailResponse["iv"]>["tubes"]>;
}) {
    const t = RT[lang],
        figs = [
            [t.pemahaman, x.p],
            [t.pengerjaan, x.k],
            [t.sistem, x.sistem],
            [t.bonus, x.bonus],
        ] as const;
    return (
        <section className="card pan-tbrinci">
            <div className="card__head">
                <h3>{t.cutting.judul}</h3>
                {x.hadir && <Badge tone={NADA_HADIR[x.hadir]}>{ML[lang].giliran.hadir[x.hadir]}</Badge>}
            </div>
            <dl className="figs">
                {figs.map(([nama, n]) => (
                    <div key={nama}>
                        <dt>{nama}</dt>
                        <dd>{n === null ? "-" : angka(n, lang)}</dd>
                    </div>
                ))}
            </dl>
            <h4>{t.cutting.lembar}</h4>
            <ul className="pan-baris">
                {iv.sheets.map((s) => (
                    <li key={s.by}>
                        <span>
                            {s.by}
                            {s.editedAt && (
                                <small>{ED[lang].line(s.by, fmtEdit(s.editedAt, lang), s.edits || 1)}</small>
                            )}
                        </span>
                        <b className="num">{s.score === null ? "-" : angka(s.score, lang)}</b>
                    </li>
                ))}
            </ul>
        </section>
    );
}

/** What the examiners' sheets say together. */
function Penguji({ lang, iv }: { lang: Lang; iv: NonNullable<CutDetailResponse["iv"]> }) {
    const w = CW[lang],
        k = CK[lang],
        l = lang === "id" ? "id" : "en",
        ct = iv.catatan;
    const catatan = (
        ct
            ? [
                  [k.red, ct.red.map((x) => x[l]).join(", ")],
                  [k.plus, ct.plus.map((x) => x[l]).join(", ")],
                  ...ct.notes.map((n) => [k.roles[n.who] ?? n.who, n.text]),
                  [k.final, ct.final],
              ]
            : []
    ).filter(([, isi]) => isi);
    return (
        <>
            <h3>
                {w.iv} <span className="small">{w.ivSheets(iv.sheets.length, iv.expected)}</span>
            </h3>
            <dl className="figs">
                <div>
                    <dt>{w.ivMean}</dt>
                    <dd>{iv.mean === null ? "-" : Math.round(iv.mean)}</dd>
                </div>
                <div>
                    <dt>{w.ivSpread}</dt>
                    <dd>{iv.spread ?? "-"}</dd>
                </div>
                <div>
                    <dt>{w.ivVerdict}</dt>
                    <dd>{iv.verdict ? <Badge tone={NADA_VONIS[iv.verdict]}>{w.verdicts[iv.verdict]}</Badge> : "-"}</dd>
                </div>
                <div>
                    <dt>{w.ivSuggested}</dt>
                    <dd>
                        {iv.suggested ? <Badge tone={NADA_VONIS[iv.suggested]}>{w.verdicts[iv.suggested]}</Badge> : "-"}
                    </dd>
                </div>
            </dl>
            {iv.sheets.map(
                (x) =>
                    x.editedAt && (
                        <p key={x.by} className="small">
                            {ED[lang].line(x.by, fmtEdit(x.editedAt, lang), x.edits || 1)}
                        </p>
                    ),
            )}
            <h4>{w.ivConcl}</h4>
            <ul className="pan-baris">
                {iv.conclusions.map((q) => (
                    <li key={q.label.id}>
                        <span>
                            <b>{q.label[l]}</b>
                            <small>{q.text || w.ivNoConcl}</small>
                        </span>
                    </li>
                ))}
            </ul>
            {ct && (
                <>
                    <h4>
                        {k.title} <Badge tone={NADA_LABEL[ct.label]}>{k.labels[ct.label]}</Badge>{" "}
                        {ct.manual && <span className="small">{k.labelPick}</span>}
                    </h4>
                    {catatan.length ? (
                        <dl className="pan-dl">
                            {catatan.map(([nama, isi]) => (
                                <div key={nama}>
                                    <dt>{nama}</dt>
                                    <dd>{isi}</dd>
                                </div>
                            ))}
                        </dl>
                    ) : (
                        <p className="small">{k.none}</p>
                    )}
                </>
            )}
        </>
    );
}

/** The interview sheet itself: each examiner's levels, the PDF, reading it here, and the way to its own part of the panel. */
function Lembarnya({ lang, id, onTahap }: { lang: Lang; id: number; onTahap(): void }) {
    const w = CW[lang].waw,
        l = lang === "id" ? "id" : "en";
    const { data } = useIvNilai("wawancara");
    const [sibuk, setSibuk] = useState(false);
    if (!data) return null;
    if ("mine" in data) return <p className="small">{w.noRight}</p>;
    const r = data.rows.find((x) => x.id === id);
    if (!r) return <p className="small">{w.notFound}</p>;

    async function unduh() {
        if (!data || "mine" in data || !r) return;
        setSibuk(true);
        const ok = await unduhLembarPdf(r, data, "wawancara", lang).catch(() => false);
        setSibuk(false);
        if (!ok) window.Toast?.show(w.pdfFail, "danger");
    }
    return (
        <>
            {r.detail.length > 0 && (
                <details className="pan-lipat">
                    <summary>{w.detail}</summary>
                    <ul className="pan-baris">
                        {data.params.map((x) => (
                            <li key={x.key}>
                                <span>{x.label[l]}</span>
                                <span className="num">
                                    {r.detail.map((y) => `${y.by} ${y.levels[x.key] ?? "-"}`).join(" · ")}{" "}
                                    <small>/ {x.max}</small>
                                </span>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
            <div className="acts">
                <button
                    type="button"
                    className="btn btn--small"
                    disabled={!r.sheets.length || sibuk}
                    aria-busy={sibuk || undefined}
                    onClick={() => void unduh()}
                >
                    <DownloadSimpleIcon aria-hidden="true" />
                    {sibuk ? w.downloading : w.download}
                </button>
                <button type="button" className="btn btn--small" onClick={onTahap}>
                    <EyeIcon aria-hidden="true" />
                    {w.view}
                </button>
            </div>
            {!r.sheets.length && <p className="small">{w.noSheets}</p>}
        </>
    );
}
