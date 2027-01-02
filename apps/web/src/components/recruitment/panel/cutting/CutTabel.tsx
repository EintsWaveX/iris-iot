/** Everyone in one stage's Cutting, best first: the score, why somebody sits there, and the three choices. The row opens the CaAs. */
import { Fragment } from "react";
import { localeOf } from "../../../../lib/app";
import type { Lang } from "../../../../lib/language";
import type { Reason, ReasonKey } from "../../../../lib/recruitment/admission/cutting";
import { PROPOSALS, type CutRowView, type CutStage, type Proposal } from "../../../../lib/recruitment/types";
import Badge from "../../../ui/Badge";
import { S2 } from "../../s2Strings";
import { TUBES } from "../../tubes/tubesStrings";
import { CK } from "../iv/catatanStrings";
import { RK } from "../iv/mengajar/rekapKata";
import { NADA_HADIR } from "../tubes/Kehadiran";
import { ML } from "../tubes/malamKata";
import { RT } from "../tubes/rekapKata";
import { CS } from "./cutStrings";
import { CW } from "./cutWhyStrings";

export const angka = (n: number, lang: Lang) => n.toLocaleString(localeOf(lang));
export const NADA_USUL = { lolos: "ok", tahan: "warn", gagal: "danger" } as const;
export const NADA_VONIS = { lolos: "ok", ragu: "warn", cut: "danger" } as const;
const NADA_ALASAN: Partial<Record<ReasonKey, "danger" | "muted" | "accent">> = {
    flag: "danger",
    gugur: "danger",
    nearAbove: "accent",
    nearBelow: "accent",
    revisions: "muted",
    hasNote: "muted",
};
const NADA_KIRIM = {
    complete: "ok",
    late: "danger",
    none: "muted",
    partial: "warn",
    over: "warn",
} as const;
/** More than this many fold into "+n lagi"; the drawer tells them all. */
const TAMPIL = 2;

/** The three choices for one CaAs; pressing the one that stands takes it back. */
export function Pilihan({ lang, r, onUsul }: { lang: Lang; r: CutRowView; onUsul(r: CutRowView, x: Proposal): void }) {
    const t = S2[lang].cut;
    return (
        <div className="seg pan-hasil" role="group" aria-label={t.proposalFor(r.nama)}>
            {(["lolos", "tahan", "gagal"] satisfies (typeof PROPOSALS)[number][]).map((x) => (
                <button key={x} type="button" data-h={x} aria-pressed={r.proposal === x} onClick={() => onUsul(r, x)}>
                    {t.reason[x]}
                </button>
            ))}
        </div>
    );
}

export default function CutTabel(p: {
    lang: Lang;
    stage: CutStage;
    /** One page of the list */
    rows: CutRowView[];
    /** 1-based place on the whole board */
    tempat: ReadonlyMap<number, number>;
    alasan: ReadonlyMap<number, Reason[]>;
    /** The line is drawn above the row at this place of the page; -1 draws none */
    garis: number;
    /** "9 lolos di atas, 3 gagal di bawah" */
    teksGaris: string;
    /** What a verdict is called in this stage */
    vonis(v: "lolos" | "ragu" | "cut"): string;
    /** After the announcement: who opened their envelope */
    amplop: boolean;
    bisa: boolean;
    onBuka(id: number): void;
    onUsul(r: CutRowView, x: Proposal): void;
}) {
    const { lang, stage } = p;
    const c = CS[lang],
        t = S2[lang].cut,
        w = CW[lang];
    const berkas = stage === "berkas",
        ajar = stage === "mengajar",
        tubes = stage === "tubes",
        iv = stage === "wawancara" || ajar;
    /** Mengajar gives no score: what stands there orders those with the same verdict */
    const nilai = (r: CutRowView) => (ajar ? (r.iv?.waw == null ? null : Math.round(r.iv.waw)) : r.total);
    const kolom = 5 + (berkas || iv || tubes ? 1 : 0) + (p.amplop ? 1 : 0);
    return (
        <div className="tw11">
            <table className="tbl t11 pan-tbl pan-tbl--cut">
                <thead>
                    <tr>
                        <th className="num">{t.rank}</th>
                        <th>{t.candidate}</th>
                        {berkas && <th>{c.berkasCol}</th>}
                        <th>{ajar ? RK[lang].cutting.kolom : c.score}</th>
                        {iv && <th>{c.examiners}</th>}
                        {tubes && <th>{RT[lang].hadir}</th>}
                        <th>{t.result}</th>
                        <th>{t.by}</th>
                        {p.amplop && <th>{t.envelope}</th>}
                    </tr>
                </thead>
                <tbody>
                    {p.rows.map((r, i) => {
                        // The examiners' column says these already.
                        const alasan = (p.alasan.get(r.id) ?? []).filter(
                            (x) => !["ragu", "gugur", "susulan"].includes(x.key),
                        );
                        const kasus = r.iv?.case?.status;
                        return (
                            <Fragment key={r.id}>
                                {i === p.garis && (
                                    <tr className="pan-potong">
                                        <td className="who" colSpan={kolom}>
                                            <span>{p.teksGaris}</span>
                                        </td>
                                    </tr>
                                )}
                                <tr>
                                    <td className="num">{p.tempat.get(r.id)}</td>
                                    <td className="who">
                                        <button type="button" className="row11" onClick={() => p.onBuka(r.id)}>
                                            <b>{r.nama}</b>
                                            <span className="small mono">
                                                {[r.kode, r.nim].filter(Boolean).join(" · ")}
                                            </span>
                                        </button>
                                        {r.tubes && (
                                            <span className="small pan-alasan">
                                                {r.tubes.team ?? TUBES[lang].panel.noTeamYet}
                                                {r.tubes.submission && (
                                                    <Badge tone={NADA_KIRIM[r.tubes.submission]}>
                                                        {TUBES[lang].panel.status[r.tubes.submission]}
                                                    </Badge>
                                                )}
                                            </span>
                                        )}
                                        {alasan.length > 0 && (
                                            <span className="pan-alasan">
                                                {alasan.slice(0, TAMPIL).map((x) => (
                                                    <Badge key={x.key} tone={NADA_ALASAN[x.key] ?? "warn"}>
                                                        {w.tag[x.key](x.n)}
                                                    </Badge>
                                                ))}
                                                {alasan.length > TAMPIL && (
                                                    <span className="small">{w.moreTags(alasan.length - TAMPIL)}</span>
                                                )}
                                            </span>
                                        )}
                                        {r.note && <span className="small pan-tbl__note">{r.note}</span>}
                                    </td>
                                    {berkas && (
                                        <td className="status">
                                            <Badge tone={r.berkas?.status === "approved" ? "ok" : "warn"}>
                                                {r.berkas?.status === "approved" ? t.verified : t.notFixed}
                                            </Badge>
                                        </td>
                                    )}
                                    <td className="total">
                                        {berkas ? (
                                            (r.berkas?.score ?? <span className="small">{t.docScoreNone}</span>)
                                        ) : nilai(r) === null ? (
                                            <span className="small">{c.noScore}</span>
                                        ) : (
                                            <span className="mono">{angka(nilai(r)!, lang)}</span>
                                        )}
                                        {stage === "tes_tulis" && r.total !== null && (
                                            <span
                                                className="pan-bagian"
                                                title={r.parts
                                                    .map(
                                                        (x, k) =>
                                                            `${[t.logic, t.blanks, t.debug, t.live][k]} ${x ?? "-"}`,
                                                    )
                                                    .join(" · ")}
                                            >
                                                {r.parts.map((x, k) => (
                                                    <i
                                                        key={k}
                                                        style={{ height: `${Math.max(8, ((x ?? 0) / 1000) * 100)}%` }}
                                                    />
                                                ))}
                                            </span>
                                        )}
                                    </td>
                                    {iv && (
                                        <td className="status">
                                            {kasus ? (
                                                <Badge tone={kasus === "gugur" ? "danger" : "warn"}>
                                                    {w.tag[kasus]()}
                                                </Badge>
                                            ) : r.iv?.verdict ? (
                                                <Badge tone={NADA_VONIS[r.iv.verdict]}>{p.vonis(r.iv.verdict)}</Badge>
                                            ) : null}
                                            {r.iv?.label && r.iv.label !== "standar" && (
                                                <Badge tone={r.iv.label === "jago" ? "ok" : "warn"}>
                                                    {CK[lang].labels[r.iv.label]}
                                                </Badge>
                                            )}
                                            {r.iv && !ajar && (
                                                <span className="small">
                                                    {[
                                                        c.sheets(r.iv.sheets, r.iv.expected),
                                                        r.iv.spread != null && c.spread(r.iv.spread),
                                                    ]
                                                        .filter(Boolean)
                                                        .join(", ")}
                                                </span>
                                            )}
                                        </td>
                                    )}
                                    {tubes && (
                                        <td className="status">
                                            {r.tubes?.hadir ? (
                                                <Badge tone={NADA_HADIR[r.tubes.hadir]}>
                                                    {ML[lang].giliran.hadir[r.tubes.hadir]}
                                                </Badge>
                                            ) : (
                                                <span className="small">{RT[lang].belumHadir}</span>
                                            )}
                                        </td>
                                    )}
                                    <td className="status">
                                        {r.locked || !p.bisa ? (
                                            r.proposal ? (
                                                <Badge tone={NADA_USUL[r.proposal]}>{t.reason[r.proposal]}</Badge>
                                            ) : (
                                                <span className="small">{t.noProposal}</span>
                                            )
                                        ) : (
                                            <Pilihan lang={lang} r={r} onUsul={p.onUsul} />
                                        )}
                                    </td>
                                    <td className="mono">{r.proposal ? r.proposedBy : null}</td>
                                    {p.amplop && (
                                        <td className="small">{r.opened ? t.envOpened("").trim() : t.envNot}</td>
                                    )}
                                </tr>
                            </Fragment>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
