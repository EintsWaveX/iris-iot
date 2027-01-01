/**
 * The screens around the questions on /recruitment/test (mockup 13-tes): the room that is not open
 * yet (it keeps the site's menu), the waiting room before and between the parts, and the end. The end
 * lists what was handed in, never a score.
 */
import { useEffect, useState, type ReactNode } from "react";
import {
    ArrowLeftIcon,
    ArrowsInIcon,
    ArrowsOutIcon,
    CheckIcon,
    MinusIcon,
    SealCheckIcon,
    TimerIcon,
} from "@phosphor-icons/react";
import type { PartKey } from "../../../lib/recruitment/exam-types";
import type { Lang } from "../../../lib/kelas";
import type { SeatPhase } from "../../../lib/recruitment/seat-state";
import type { TestView } from "../../../lib/recruitment/seat-types";
import { tanggalWib } from "../../../lib/recruitment/gates";
import RecruitmentHeader from "../../v2/shell/RecruitmentHeader";
import StateView from "../../v2/StateView";
import { href } from "../../../lib/app";
import { tgl } from "../waktu";
import { Bahasa, Layar, nasibBagian } from "./Frame";
import { TS } from "./testStrings";

/** One message in place of the test, with the way back to the recruitment page */
export function Notice({
    lang,
    kind = "error",
    title,
    body,
    action,
}: {
    lang: Lang;
    kind?: "loading" | "error" | "forbidden";
    title: string;
    body?: string;
    action?: ReactNode;
}) {
    return (
        <Layar>
            <StateView
                kind={kind}
                title={title}
                body={body}
                action={
                    kind !== "loading" && (
                        <div className="acts">
                            {action}
                            <a className="btn btn--ghost" href={href(lang, "/recruitment")}>
                                {TS[lang].back}
                            </a>
                        </div>
                    )
                }
            />
        </Layar>
    );
}

/** Not open yet: the site's menu, the evening, and a line that the page opens on its own */
export function NotOpen({ lang, tv }: { lang: Lang; tv: TestView }) {
    const t = TS[lang].notYet;
    const i = tv.info;
    const s = i?.startsAt ? tanggalWib(new Date(i.startsAt)) : null;
    return (
        <>
            <div className="v2">
                <RecruitmentHeader lang={lang} path={typeof location === "undefined" ? "/" : location.pathname} />
            </div>
            <main id="main" className="page-main">
                <div className="v2">
                    <div className="wrap">
                        <section className="card tes-belum">
                            <TimerIcon aria-hidden="true" />
                            <h1>{t.title}</h1>
                            {i && s ? (
                                <dl className="figs">
                                    <div>
                                        <dt>{t.date}</dt>
                                        <dd>{tgl(s.tanggal, lang)}</dd>
                                    </div>
                                    <div>
                                        <dt>{t.time}</dt>
                                        <dd>
                                            {s.jam}
                                            {i.endsAt && ` ${t.to} ${tanggalWib(new Date(i.endsAt)).jam}`} WIB
                                        </dd>
                                    </div>
                                    <div>
                                        <dt>{t.room}</dt>
                                        <dd>{i.title}</dd>
                                    </div>
                                </dl>
                            ) : (
                                <p>{t.noRoom}</p>
                            )}
                            <p className="small">{t.hint}</p>
                            <a className="btn" href={href(lang, "/recruitment")}>
                                {TS[lang].back}
                            </a>
                        </section>
                    </div>
                </div>
            </main>
        </>
    );
}

const ATURAN = [ArrowsOutIcon, CheckIcon, TimerIcon];

/** The last answers that never arrived: said where the seat waits, until the next part. */
function Hilang({ n, lang }: { n: number; lang: Lang }) {
    return n > 0 ? (
        <div className="gbanner gbanner--warn tes-hilang" role="alert">
            <p>{TS[lang].over.upLost(n)}</p>
        </div>
    ) : null;
}

/** Between check-in and the parts, and between two parts */
export function Lobby({
    lang,
    onLang,
    tv,
    phase,
    hilang,
    onLayar,
}: {
    lang: Lang;
    onLang: (to: Lang) => void;
    tv: TestView;
    phase: SeatPhase;
    /** Answers of the last part that never reached the server */
    hilang: number;
    /** Back to full screen; null while the page is in it */
    onLayar: (() => void) | null;
}) {
    const t = TS[lang];
    const l = t.lobby;
    const plan = tv.plan;
    const doneKey: PartKey | null = phase.k === "wait" ? phase.part : null;
    const di = doneKey ? plan.findIndex((p) => p.key === doneKey) : -1;
    const elsewhere = new Set<PartKey>(tv.closedElsewhere);
    // The next part this seat still has to do: the part after the one that ended, skipping those it did in another room.
    const next = plan.slice(di + 1).find((p) => !elsewhere.has(p.key)) ?? null;
    const susulan = elsewhere.size > 0;
    // The last part ended and none is left for this seat: say so, instead of "waiting for the pengawas to start".
    const allDone = doneKey !== null && next === null;
    return (
        <Layar>
            <Bahasa lang={lang} onLang={onLang} />
            <div className="tes-lobi">
                {susulan && <p className="eyebrow">{l.susulan}</p>}
                <h1>{doneKey ? l.done(t.part[doneKey].l) : susulan ? l.susulanTitle : l.checkedIn}</h1>
                <p className="tes-tunggu" role="status">
                    <b>{allDone ? l.allDone : l.waiting}</b>
                    {next && (
                        <span className="small">
                            · {l.next} {t.part[next.key].l}, {t.minutes(next.minutes)}
                        </span>
                    )}
                </p>
                <Hilang n={hilang} lang={lang} />
                {onLayar && !allDone && (
                    <div className="gbanner gbanner--warn" role="status">
                        <p>{l.layar}</p>
                        <button type="button" className="btn btn--primary" onClick={onLayar}>
                            {t.over.coverTitle}
                        </button>
                    </div>
                )}
                {susulan && <p className="muted">{l.susulanBody}</p>}
                <p className="muted">
                    {[tv.me.nama, tv.info?.title].filter(Boolean).join(" · ")}
                    {tv.info?.startsAt && ` · ${tgl(tanggalWib(new Date(tv.info.startsAt)).tanggal, lang)}`}
                </p>
                <section className="card" aria-labelledby="tes-malam">
                    <div className="card__head">
                        <h2 id="tes-malam">{l.tonight}</h2>
                        <span className="small">{l.tonightHint(plan.reduce((a, p) => a + p.minutes, 0))}</span>
                    </div>
                    <ol className="tes-malam">
                        {plan.map((p, i) => {
                            const usai = elsewhere.has(p.key) || i <= di;
                            return (
                                <li key={p.key} data-st={usai ? "selesai" : p.key === next?.key ? "berikut" : "nanti"}>
                                    <b>{t.part[p.key].l}</b>
                                    <span className="small">
                                        {t.minutes(p.minutes)} · {t.questions(p.count ?? 0)}
                                    </span>
                                    {usai && (
                                        <span className="small">{nasibBagian(tv, p.key, lang) ?? t.fin.skipped}</span>
                                    )}
                                </li>
                            );
                        })}
                    </ol>
                    <ul className="tes-aturan">
                        {ATURAN.map((Ikon, i) => (
                            <li key={i}>
                                <Ikon aria-hidden="true" />
                                <span>{l.rule[i]}</span>
                            </li>
                        ))}
                    </ul>
                    {next?.key === "livecode" && <p className="small">{l.lcBoard}</p>}
                </section>
            </div>
        </Layar>
    );
}

export function Finished({ lang, tv, hilang }: { lang: Lang; tv: TestView; hilang: number }) {
    const t = TS[lang];
    const f = t.fin;
    // The test is over: there has to be a way off this screen (2026-11-07, "no back? or close?")
    const [fs, setFs] = useState(false);
    useEffect(() => {
        const on = () => setFs(!!document.fullscreenElement);
        on();
        document.addEventListener("fullscreenchange", on);
        return () => document.removeEventListener("fullscreenchange", on);
    }, []);
    return (
        <Layar>
            <div className="tes-masuk">
                <div>
                    <span className="tes-segel">
                        <SealCheckIcon aria-hidden="true" />
                    </span>
                    <h1>{f.title}</h1>
                    <p>{f.body(tv.me.nama.split(/\s+/)[0] ?? tv.me.nama)}</p>
                    <p className="muted">{f.nextBody}</p>
                    <Hilang n={hilang} lang={lang} />
                    <div className="acts">
                        <a className="btn btn--primary btn--lg" href={href(lang, "/recruitment")}>
                            <ArrowLeftIcon aria-hidden="true" />
                            {f.back}
                        </a>
                        {fs && (
                            <button
                                type="button"
                                className="btn btn--lg"
                                onClick={() => void document.exitFullscreen?.()}
                            >
                                <ArrowsInIcon aria-hidden="true" />
                                {f.exitFs}
                            </button>
                        )}
                    </div>
                </div>
                <section className="card" aria-labelledby="tes-akhir">
                    <h2 id="tes-akhir">{t.lobby.tonight}</h2>
                    <ul className="tes-cek tes-akhir">
                        {tv.plan.map((p) => {
                            const nasib = nasibBagian(tv, p.key, lang);
                            const Ikon = nasib ? CheckIcon : MinusIcon;
                            return (
                                <li key={p.key} data-st={nasib ? "ok" : "todo"}>
                                    <Ikon aria-hidden="true" />
                                    <span>
                                        <b>{t.part[p.key].l}</b>
                                        <span className="small">{nasib ?? f.skipped}</span>
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                </section>
            </div>
        </Layar>
    );
}
