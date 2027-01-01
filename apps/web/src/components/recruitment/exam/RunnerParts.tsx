/**
 * The two pieces beside the question in a written part (mockup 13-tes): the column with the question grid, tonight's
 * parts and Kumpulkan, and the dialog that asks before handing in. Runner.tsx holds the state.
 */
import { CaretDownIcon, FlagIcon, SparkleIcon } from "@phosphor-icons/react";
import type { PartKey, Phase1Part } from "../../../lib/recruitment/exam-types";
import type { Lang } from "../../../lib/kelas";
import type { PlanPart } from "../../../lib/recruitment/seat-types";
import Dialog from "../../ui/Dialog";
import { TS } from "./testStrings";

/** One question of the part, as the grid shows it. */
export interface Nomor {
    q: number;
    terjawab: boolean;
    ditandai: boolean;
    batal: boolean;
    bonus: boolean;
}

export function KolomSoal({
    lang,
    plan,
    part,
    nomor,
    cur,
    onGo,
    onKumpul,
}: {
    lang: Lang;
    plan: PlanPart[];
    part: PartKey;
    nomor: Nomor[];
    cur: number;
    onGo: (i: number) => void;
    onKumpul: () => void;
}) {
    const t = TS[lang];
    const [sudah, belum, tandai, ini, batal] = t.run.legend;
    // A bonus question is scored on top of the part, so it stays out of "answered of N"; a voided one counts for nobody.
    const biasa = nomor.filter((x) => !x.bonus && !x.batal);
    const bonus = nomor.filter((x) => x.bonus && !x.batal);
    const terjawab = (xs: Nomor[]) => xs.filter((x) => x.terjawab).length;
    const di = plan.findIndex((p) => p.key === part);
    return (
        <aside className="card tes-soal" aria-labelledby="tes-soal-h">
            <div className="card__head">
                <h2 id="tes-soal-h">{t.run.questions}</h2>
                <span className="small">{t.run.answeredOf(terjawab(biasa), biasa.length)}</span>
            </div>
            <span className="tes-soal__isi" aria-hidden="true">
                <i style={{ width: `${(100 * terjawab(biasa)) / Math.max(1, biasa.length)}%` }} />
            </span>
            {bonus.length > 0 && <p className="small">{t.bonus.answered(terjawab(bonus), bonus.length)}</p>}
            <div className="tes-nomor" role="group" aria-label={t.run.nav}>
                {nomor.map((x, i) => (
                    <button
                        key={x.q}
                        type="button"
                        className="mono"
                        aria-current={i === cur ? "step" : undefined}
                        aria-label={
                            (x.bonus ? `${t.bonus.cell}. ` : "") +
                            t.run.cellLabel(i + 1, x.batal, x.terjawab, x.ditandai)
                        }
                        data-st={x.batal ? "batal" : x.terjawab ? "terjawab" : undefined}
                        onClick={() => onGo(i)}
                    >
                        {i + 1}
                        {x.ditandai && !x.batal ? (
                            <FlagIcon weight="fill" aria-hidden="true" />
                        ) : (
                            x.bonus && <SparkleIcon weight="fill" aria-hidden="true" />
                        )}
                    </button>
                ))}
            </div>
            <ul className="tes-kunci small">
                <li>
                    <i data-st="terjawab" />
                    {sudah}
                </li>
                <li>
                    <i data-st="kini" />
                    {ini}
                </li>
                <li>
                    <i />
                    {belum}
                </li>
                <li>
                    <FlagIcon weight="fill" aria-hidden="true" />
                    {tandai}
                </li>
                {bonus.length > 0 && (
                    <li>
                        <SparkleIcon weight="fill" aria-hidden="true" />
                        {t.bonus.cell}
                    </li>
                )}
                {nomor.some((x) => x.batal) && (
                    <li>
                        <i data-st="batal" />
                        {batal}
                    </li>
                )}
            </ul>
            <details className="tes-bagian">
                <summary>
                    <b>{t.lobby.tonight}</b>
                    <span className="small">{t.run.partOf(di + 1, plan.length)}</span>
                    <CaretDownIcon weight="bold" aria-hidden="true" />
                </summary>
                <ol>
                    {plan.map((p, i) => (
                        <li key={p.key} aria-current={i === di ? "step" : undefined}>
                            <span>{t.part[p.key].l}</span>
                            <span className="small">
                                {p.minutes} {t.minShort}
                            </span>
                        </li>
                    ))}
                </ol>
            </details>
            <button
                type="button"
                className={terjawab(biasa) === biasa.length ? "btn btn--primary btn--lg" : "btn btn--lg"}
                onClick={onKumpul}
            >
                {t.run.handIn(t.part[part].l)}
            </button>
        </aside>
    );
}

export function KumpulDialog({
    lang,
    part,
    open,
    busy,
    nomor,
    bonusLock,
    onGo,
    onClose,
    onYes,
}: {
    lang: Lang;
    part: Phase1Part;
    open: boolean;
    busy: boolean;
    nomor: Nomor[];
    /** A bonus may be offered next, and the count locks these answers: said before the press */
    bonusLock: boolean;
    onGo: (i: number) => void;
    onClose: () => void;
    onYes: () => void;
}) {
    const t = TS[lang];
    const h = t.handIn;
    const di = (f: (x: Nomor) => boolean) => nomor.flatMap((x, i) => (!x.batal && f(x) ? [i] : []));
    const belum = di((x) => !x.bonus && !x.terjawab);
    const tandai = di((x) => x.ditandai);
    const bonus = di((x) => x.bonus);
    const angka: [string, number][] = [
        [h.answered, di((x) => !x.bonus && x.terjawab).length],
        [h.not, belum.length],
        [h.flagged, tandai.length],
    ];
    if (bonus.length) angka.push([t.bonus.tally, di((x) => x.bonus && x.terjawab).length]);
    const daftar = (judul: string, xs: number[]) =>
        xs.length > 0 && (
            <div className="grid gap-2">
                <p className="small">{judul}</p>
                <div className="mchips">
                    {xs.map((i) => (
                        <button
                            key={i}
                            type="button"
                            className="chipbtn mono"
                            aria-label={t.run.cellLabel(i + 1, false, false, false)}
                            onClick={() => onGo(i)}
                        >
                            {i + 1}
                        </button>
                    ))}
                </div>
            </div>
        );
    return (
        <Dialog
            open={open}
            onClose={onClose}
            title={h.title(t.part[part].l)}
            sub={h.desc}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn" onClick={onClose}>
                        {h.keep}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={busy}
                        aria-busy={busy || undefined}
                        onClick={onYes}
                    >
                        {h.go}
                    </button>
                </>
            }
        >
            <dl className="figs grid-cols-[repeat(auto-fit,minmax(6rem,1fr))]">
                {angka.map(([dt, dd]) => (
                    <div key={dt}>
                        <dt>{dt}</dt>
                        <dd>{dd}</dd>
                    </div>
                ))}
            </dl>
            {daftar(h.unansweredOpen, belum)}
            {daftar(h.flaggedOpen, tandai)}
            {belum.length > 0 && <p className="small">{h.blankNote}</p>}
            {bonusLock && <p className="small">{t.bonus.lockWarn}</p>}
        </Dialog>
    );
}
