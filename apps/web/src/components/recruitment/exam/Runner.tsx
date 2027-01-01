/**
 * One written part, as the candidate works it (mockup 13-tes, EXAM-ENGINE 3, 5.2, 5.5, 5.6): the header with the clock, the
 * grid beside the question, one question at a time, Kumpulkan with what is left. Answers go to the API on every change
 * through the AnswerSaver, which keeps what the server has not taken in localStorage. Time is the server's: the caller
 * hands in `left`, counted from jamServer(), and this file arms one timer for the seat's own end so the last autosave
 * leaves at that instant.
 */
import { calmMotion } from "../../../lib/calm-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    CheckIcon,
    LockSimpleIcon,
    SparkleIcon,
    WarningIcon,
    WifiSlashIcon,
} from "@phosphor-icons/react";
import type { PartKey, Phase1Part, Value } from "../../../lib/recruitment/exam-types";
import type { Lang } from "../../../lib/kelas";
import { AnswerSaver, isAnswered, type SaveState } from "../../../lib/recruitment/seat-answers";
import type { PartView, TestView } from "../../../lib/recruitment/seat-types";
import { declinesLeft, type BonusOffer as SeatOffer } from "../../../lib/recruitment/bonus";
import StateView from "../../v2/StateView";
import { QuestionCard } from "./render";
import { Kepala, Simpan, Tutup, Waktu } from "./Frame";
import { KolomSoal, KumpulDialog, type Nomor } from "./RunnerParts";
import { EdgeGlow } from "./ScreenFx";
import BonusOffer from "./BonusOffer";
import { ViolationChip } from "./ViolationWarning";
import { readDeclines, writeDeclines } from "./bonusDecline";
import { TAB, askBonus, sendAnswer, submitPart, toast } from "./seatApi";
import { useKirimSisa } from "./useKirimSisa";
import { TS } from "./testStrings";

const flagKey = (seat: number, part: string) => `iris-rec-flag:${seat}:${part}`;

function loadFlags(seat: number, part: string): Set<number> {
    try {
        const raw = localStorage.getItem(flagKey(seat, part));
        return new Set(raw ? (JSON.parse(raw) as number[]) : []);
    } catch {
        return new Set();
    }
}

export default function Runner({
    lang,
    tv,
    part,
    left,
    paused,
    timeUp,
    tutup,
    held,
    twoTabs,
    linkDown,
    reportProgress,
    onBelum,
    onTwoTabs,
    onRefresh,
}: {
    lang: Lang;
    tv: TestView;
    part: PartView;
    left: number;
    paused: boolean;
    /** The seat's own time just ran out: the card shows over the blurred test */
    timeUp: boolean;
    /** A cover is up (held, out of full screen, paused): nothing under it can be answered */
    tutup: boolean;
    /** The Master holds this seat: what was typed goes out when it is let go */
    held: boolean;
    twoTabs: boolean;
    linkDown: boolean;
    reportProgress: (p: { part: PartKey; answered: number; total: number }) => void;
    /** How many answers the server does not have yet */
    onBelum: (n: number) => void;
    onTwoTabs: () => void;
    onRefresh: () => void;
}) {
    const t = TS[lang];
    const seat = tv.seat!;
    const key: Phase1Part = part.key;
    const items = part.items;
    const [cur, setCur] = useState(0);
    const [vals, setVals] = useState<Record<number, Value>>(() => {
        const v: Record<number, Value> = {};
        for (const [q, a] of Object.entries(part.answers)) v[Number(q)] = a.value;
        return v;
    });
    const [flags, setFlags] = useState(() => loadFlags(seat.id, key));
    const [save, setSave] = useState<SaveState>("ok");
    const [belum, setBelum] = useState(0);
    const [ask, setAsk] = useState(false);
    const [busy, setBusy] = useState(false);
    // The bonus round: offered once at hand-in, when enough time is left (4 Nov 2026)
    // How many times the seat said No to it (kept across a reload): asked as often as the settings say
    const { tanya } = part.bonus;
    const declineId = `${seat.id}.${key}`;
    const [declines, setDeclines] = useState(() => readDeclines(declineId));
    const declined = !declinesLeft(declines, tanya);
    const [quote, setQuote] = useState<SeatOffer | null>(null);
    const jumpToBonus = useRef(false);
    const card = useRef<HTMLElement | null>(null);

    // One saver for this part of this seat; revs start from what the server holds.
    const saver = useMemo(() => {
        const revs: Record<number, number> = {};
        for (const [q, a] of Object.entries(part.answers)) revs[Number(q)] = a.rev;
        const s: AnswerSaver = new AnswerSaver({
            seat: seat.id,
            part: key,
            tab: TAB,
            send: sendAnswer,
            storage: typeof localStorage === "undefined" ? null : localStorage,
            revs,
            onState: (st) => {
                setSave(st);
                setBelum(s.sisa);
                onBelum(s.sisa);
            },
            onWarn: onTwoTabs,
            // A refused answer is not saved: say why instead of leaving the screen disagreeing with the server.
            onRefused: (kode) => {
                if (kode === "offline") return;
                toast(TS[lang].reason[kode] ?? TS[lang].handIn.fail, "warn");
            },
            // Kept and sent again. The held card says so itself; anything else (the sign-in ended) the page must ask about.
            onTahan: (kode) => {
                if (kode !== "bagian_ditahan") onRefresh();
            },
            onBasi: (q, value) => {
                setVals((v) => ({ ...v, [q]: value }));
                toast(TS[lang].reason.basi, "warn");
            },
        });
        return s;
        // The saver belongs to the part; a refetch of the same part keeps it.
    }, [seat.id, key]);
    useKirimSisa(saver, { left, paused, timeUp, held, belum }, (back) => setVals((v) => ({ ...v, ...back })));

    // Bonus questions are scored on top of the cap, so they stay out of "answered of N"; a voided one counts for nobody.
    const biasa = items.filter((i) => !i.bonus && !i.voided);
    const counted = biasa.length;
    const answered = biasa.filter((i) => isAnswered(vals[i.q])).length;

    useEffect(() => {
        reportProgress({ part: key, answered, total: counted });
    }, [answered, counted, key, reportProgress]);

    // Right after the bonus round was taken, open the first bonus question
    useEffect(() => {
        if (!jumpToBonus.current) return;
        const i = items.findIndex((x) => x.bonus);
        if (i < 0) return;
        jumpToBonus.current = false;
        setCur(i);
    }, [items]);

    const setV = useCallback(
        (q: number, v: Value) => {
            setVals((o) => ({ ...o, [q]: v }));
            saver.set(q, v);
        },
        [saver],
    );
    const flip = (q: number) =>
        setFlags((f) => {
            const n = new Set(f);
            if (n.has(q)) n.delete(q);
            else n.add(q);
            try {
                localStorage.setItem(flagKey(seat.id, key), JSON.stringify([...n]));
            } catch {
                /* a flag is a convenience */
            }
            return n;
        });

    const go = (i: number) => {
        if (i >= 0 && i < items.length) setCur(i);
    };
    // Another question: the page back at its top and the keyboard in it, so Tab goes to its answers.
    const dulu = useRef(cur);
    useEffect(() => {
        if (dulu.current === cur || !card.current) return;
        const dari = cur > dulu.current ? 10 : -10;
        dulu.current = cur;
        card.current.focus({ preventScroll: true });
        card.current.closest("main")?.scrollIntoView({ block: "start", behavior: "instant" });
        if (!calmMotion())
            card.current.animate(
                [
                    { opacity: 0, transform: `translateX(${dari}px)` },
                    { opacity: 1, transform: "none" },
                ],
                { duration: 180, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
            );
    }, [cur]);

    async function handIn() {
        setBusy(true);
        // Every dirty answer must be on the server first, the newest value of each.
        if (!(await saver.flush())) {
            setBusy(false);
            toast(t.handIn.unsent, "warn");
            return false;
        }
        const r = await submitPart(key);
        setBusy(false);
        if (!r.ok) {
            toast(t.reason[r.kode ?? ""] ?? t.handIn.fail, "warn");
            return false;
        }
        toast(t.handIn.done(t.part[key].l));
        setAsk(false);
        onRefresh();
        return true;
    }

    const it = items[cur];
    const blur = tutup || timeUp;
    const bi = part.bonus;
    // The offer: when the part has bonus on, the seat is sure about handing in (it pressed Kumpulkan in
    // the confirm) and enough time is left, the server counts what it earned. That count is final and
    // locks the dealt answers, so the numbers cannot be probed by changing an answer and asking again.
    const canOffer =
        !!bi && bi.minLeftMs > 0 && !bi.taken && bi.count > 0 && (left >= bi.minLeftMs || bi.quoted) && !declined;
    const locked = !!bi && (bi.quoted || bi.taken);
    const [offer, setOffer] = useState(false);
    const reopened = useRef(false);

    /** Kumpulkan pressed in the confirm: offer the bonus when there is one, else hand in */
    async function goHandIn() {
        if (!canOffer) return void handIn();
        setBusy(true);
        // The last answers go first: the count reads what the seat has really answered, and then locks it.
        // One that has not arrived would be refused for good, so no count before all of them are there.
        if (!(await saver.flush())) {
            setBusy(false);
            toast(t.handIn.unsent, "warn");
            return;
        }
        const r = await askBonus(key, true);
        setBusy(false);
        if (r.ok && r.quote) {
            setQuote(r.quote);
            setAsk(false);
            setOffer(true);
            onRefresh();
            return;
        }
        // A dropped connection or a server error is not "no bonus": handing in now would lose the
        // offer without a word. Stay on the confirm so the seat can press Kumpulkan again.
        if (!r.ok && (r.kode === "offline" || (r.status ?? 0) >= 500)) {
            toast(t.handIn.fail, "warn");
            return;
        }
        void handIn();
    }

    // The page was reloaded after the count was made but before the seat chose: put the offer back
    useEffect(() => {
        if (reopened.current || !bi?.quoted || bi.taken || bi.count < 1 || timeUp || declined) return;
        reopened.current = true;
        void (async () => {
            const r = await askBonus(key, true);
            if (r.ok && r.quote) {
                setQuote(r.quote);
                setOffer(true);
            }
        })();
    }, [bi?.quoted, bi?.taken, bi?.count, key, timeUp, declined]);

    /** A No: the first asks once more, the second ends the offer and shows the plain hand-in confirm */
    function saySkip(n: number) {
        setDeclines(n);
        writeDeclines(declineId, n);
        if (declinesLeft(n, tanya)) return;
        setOffer(false);
        setAsk(true);
    }

    async function takeBonus() {
        setBusy(true);
        // The last answers go first, so the new questions never race an unsent one
        if (!(await saver.flush())) {
            setBusy(false);
            toast(t.handIn.unsent, "warn");
            return;
        }
        const r = await askBonus(key);
        setBusy(false);
        if (!r.ok) {
            toast(r.kode === "bonus_telat" ? t.bonus.late : t.bonus.fail, "warn");
            saySkip(tanya);
            return;
        }
        jumpToBonus.current = true;
        setOffer(false);
        setAsk(false);
        toast(t.bonus.added());
        onRefresh();
    }
    const nomor: Nomor[] = items.map((x) => ({
        q: x.q,
        terjawab: !x.voided && isAnswered(vals[x.q]),
        ditandai: flags.has(x.q),
        batal: x.voided,
        bonus: !!x.bonus,
    }));

    return (
        <div className="v2">
            <EdgeGlow
                left={left}
                // The part's planned length (a +time can make `left` longer: the glow reads full then)
                total={(tv.plan.find((p) => p.key === key)?.minutes ?? 0) * 60_000}
                frozen={paused || timeUp}
                tint={tv.violation?.level ?? 0}
            />
            <Kepala
                lang={lang}
                plan={tv.plan}
                part={key}
                clock={<Waktu left={left} jam={tv.jam} frozen={paused} lang={lang} />}
            >
                {!blur && <ViolationChip lang={lang} v={tv.violation} />}
                <Simpan s={save} lang={lang} />
            </Kepala>
            <main id="main" className="tes-kerja" inert={blur}>
                {it ? (
                    <>
                        <KolomSoal
                            lang={lang}
                            plan={tv.plan}
                            part={key}
                            nomor={nomor}
                            cur={cur}
                            onGo={go}
                            onKumpul={() => setAsk(true)}
                        />
                        <div className="tes-kerja__soal">
                            {linkDown && (
                                <p className="gbanner" role="status">
                                    <WifiSlashIcon aria-hidden="true" />
                                    <span>{t.run.liveDownBar}</span>
                                </p>
                            )}
                            {twoTabs && (
                                <div className="gbanner gbanner--warn" role="alert">
                                    <WarningIcon aria-hidden="true" />
                                    <p>
                                        <b>{t.over.twoTabs}</b>. <span>{t.over.twoTabsBody}</span>
                                    </p>
                                </div>
                            )}
                            {locked && !it.bonus && (
                                <p className="gbanner">
                                    <LockSimpleIcon aria-hidden="true" />
                                    <span>{t.bonus.locked}</span>
                                </p>
                            )}
                            {it.bonus && (
                                <p className="gbanner">
                                    <SparkleIcon aria-hidden="true" />
                                    <span>{t.bonus.bar(part.bonus.nilaiPersen)}</span>
                                </p>
                            )}
                            <QuestionCard
                                key={it.q}
                                ref={card}
                                view={it.view}
                                codeLang={it.lang}
                                index={cur}
                                total={items.length}
                                value={vals[it.q] ?? null}
                                onChange={(v) => setV(it.q, v)}
                                lang={lang}
                                flagged={flags.has(it.q)}
                                onFlag={() => flip(it.q)}
                                voided={it.voided}
                                disabled={blur || (locked && !it.bonus)}
                            />
                        </div>
                    </>
                ) : (
                    <StateView kind="empty" title={t.run.noQuestions} />
                )}
            </main>
            {it && (
                <nav className="tes-bawah" aria-label={t.run.moveNav} inert={blur}>
                    <button
                        type="button"
                        className="btn btn--ghost btn--lg"
                        disabled={cur === 0}
                        onClick={() => go(cur - 1)}
                    >
                        <ArrowLeftIcon aria-hidden="true" />
                        {t.run.prev}
                    </button>
                    <span className="mono" aria-hidden="true">
                        {cur + 1} / {items.length}
                    </span>
                    {cur < items.length - 1 ? (
                        <button type="button" className="btn btn--primary btn--lg" onClick={() => go(cur + 1)}>
                            {t.run.nextQ}
                            <ArrowRightIcon aria-hidden="true" />
                        </button>
                    ) : (
                        <button type="button" className="btn btn--primary btn--lg" onClick={() => setAsk(true)}>
                            {t.run.review}
                            <CheckIcon weight="bold" aria-hidden="true" />
                        </button>
                    )}
                </nav>
            )}

            {timeUp && !held && (
                <Tutup
                    kind={belum ? "kirim" : "habis"}
                    title={t.over.upTitle}
                    body={belum ? t.over.upWait(belum) : t.over.upBody}
                />
            )}

            <BonusOffer
                lang={lang}
                open={offer && !blur && !declined}
                round={declines >= 1 ? 2 : 1}
                quote={quote}
                busy={busy}
                t={t.bonus}
                onYes={() => void takeBonus()}
                onNo={() => saySkip(declines + 1)}
            />
            <KumpulDialog
                lang={lang}
                part={key}
                open={ask && !blur}
                busy={busy}
                nomor={nomor}
                bonusLock={canOffer}
                onGo={(i) => {
                    setAsk(false);
                    go(i);
                }}
                onClose={() => setAsk(false)}
                onYes={() => void goHandIn()}
            />
        </div>
    );
}
