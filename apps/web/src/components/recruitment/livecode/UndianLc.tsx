/**
 * Before the Live Coding clock runs (mockup 13-tes, undian): the seat turns its cards, then reads which problems it has and
 * how they are scored. The hand is the server's; turning the cards only shows it.
 */
import { calmMotion } from "../../../lib/calm-motion";
import { useEffect, useRef, useState } from "react";
import { ArrowLeftIcon, ShuffleIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../lib/kelas";
import type { LccSelf } from "../../../lib/recruitment/lcc-api";
import { LCC } from "./lccStrings";
import { Tingkat } from "./SoalLc";

export default function UndianLc({ lang, lcc, tutup }: { lang: Lang; lcc: LccSelf; tutup: boolean }) {
    const t = LCC[lang];
    const n = lcc.hand.length;
    const key = `iris-lcc-up-${lcc.hand.map((p) => p.id).join("-")}`;
    const [up, setUp] = useState(0);
    const [buka, setBuka] = useState(false);
    const [daftar, setDaftar] = useState(false);
    const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
    // A reload keeps the cards open
    useEffect(() => {
        try {
            if (sessionStorage.getItem(key)) setUp(n);
        } catch {
            /* private window */
        }
        const ts = timers.current;
        return () => ts.forEach(clearTimeout);
    }, [key, n]);
    const semua = up >= n;
    const putar = () => {
        setBuka(true);
        try {
            sessionStorage.setItem(key, "1");
        } catch {
            /* private window */
        }
        lcc.hand.forEach((_, i) =>
            timers.current.push(setTimeout(() => setUp(i + 1), calmMotion() ? 0 : 250 + i * 380)),
        );
    };

    return (
        <main id="main" className="lck lck--undian" inert={tutup}>
            <ol className="lck-langkah">
                {t.drawSteps.map((s, i) => (
                    <li key={s} aria-current={i === Number(daftar) ? "step" : undefined}>
                        <span className="mono">{i + 1}</span>
                        {s}
                    </li>
                ))}
            </ol>
            <h1>{daftar ? t.drawHeadAfter : t.drawHead(n)}</h1>
            <p>{daftar ? t.drawLedeAfter : t.drawLedeNew(n)}</p>
            {daftar ? (
                <>
                    <div className="lck-kerja">
                        <ol className="card lck-daftar">
                            {lcc.hand.map((p, i) => (
                                <li key={p.id}>
                                    <span className="lck-no mono">{i + 1}</span>
                                    <b>{p.title}</b>
                                    <Tingkat tier={p.tier} lang={lang} />
                                    <span className="small">{t.points(p.points)}</span>
                                </li>
                            ))}
                        </ol>
                        <section className="card">
                            <h2>{t.scoreTitle}</h2>
                            <p>{t.scoreBody}</p>
                            <p>{aturan(lcc, lang) ?? t.wrongFree}</p>
                        </section>
                    </div>
                    <div className="acts">
                        <button type="button" className="btn btn--ghost" onClick={() => setDaftar(false)}>
                            <ArrowLeftIcon aria-hidden="true" />
                            {t.drawBack}
                        </button>
                        <p className="tes-tunggu" role="status">
                            {t.drawWaitEditor}
                        </p>
                    </div>
                </>
            ) : (
                <>
                    <ul className="lck-tangan">
                        {lcc.hand.map((p, i) => (
                            <li
                                key={p.id}
                                className="lck-kartu"
                                data-up={i < up || undefined}
                                aria-label={i < up ? undefined : t.drawCardClosed}
                            >
                                <div aria-hidden="true">
                                    <i />
                                </div>
                                <div>
                                    {i < up && (
                                        <>
                                            <span className="lck-no mono">{i + 1}</span>
                                            <b>{p.title}</b>
                                            <Tingkat tier={p.tier} lang={lang} />
                                            <span className="small">
                                                {t.points(p.points)} · {t.testsN(p.tests)}
                                            </span>
                                        </>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                    <div className="acts">
                        <button
                            type="button"
                            className={`btn btn--lg${semua ? "" : " btn--primary"}`}
                            disabled={buka || semua}
                            onClick={putar}
                        >
                            <ShuffleIcon aria-hidden="true" />
                            {semua ? t.drawDone : buka ? t.drawOpening : t.drawGo}
                        </button>
                        <button
                            type="button"
                            className={`btn btn--lg${semua ? " btn--primary" : ""}`}
                            disabled={!semua}
                            onClick={() => setDaftar(true)}
                        >
                            {t.drawSee}
                        </button>
                    </div>
                </>
            )}
        </main>
    );
}

/** What a failed Submit costs, or null when it costs nothing */
export const aturan = ({ penalty: p }: LccSelf, lang: Lang) =>
    p.step > 0 ? LCC[lang].penaltyRule(p.free, p.step, p.max) : null;
