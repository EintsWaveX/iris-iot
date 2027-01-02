/**
 * Live Coding in C on /recruitment/test. While the room is in the draw the seat sees its
 * hand; once the clock runs it gets the problems, the editor, Run Sample, Submit and the judge's answers. The code is kept on
 * the server as it is typed (AnswerSaver), and only a Submit has it judged. The server keeps the hand, the submissions and the
 * score (EXAM-ENGINE 9).
 */
import {
    ArrowCounterClockwiseIcon,
    CodeIcon,
    PaperPlaneTiltIcon,
    PlugsIcon,
    SparkleIcon,
    WifiSlashIcon,
} from "@phosphor-icons/react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Lang } from "../../../lib/language";
import { usePoll } from "../../../lib/hooks";
import { isFail, recGet, recPost } from "../../../lib/recruitment/client";
import { declinesLeft, type BonusOffer as SeatOffer } from "../../../lib/recruitment/exam/bonus";
import type { LccSelf, LccSendReply, LccSub } from "../../../lib/recruitment/livecode/api";
import { AnswerSaver, type SaveState } from "../../../lib/recruitment/exam/seat-answers";
import type { SeatPhase } from "../../../lib/recruitment/exam/seat-state";
import type { TestView } from "../../../lib/recruitment/exam/seat-types";
import Dialog from "../../ui/Dialog";
import StateView from "../../ui/StateView";
import BonusOffer from "../exam/BonusOffer";
import { readDeclines, writeDeclines } from "../exam/bonusDecline";
import { Kepala, Simpan, Tutup, Waktu } from "../exam/Frame";
import { EdgeGlow } from "../exam/ScreenFx";
import { Notice } from "../exam/Screens";
import { sendDraft, TAB, toast } from "../exam/seatApi";
import { TS } from "../exam/testStrings";
import { useKirimSisa } from "../exam/useKirimSisa";
import { ViolationChip } from "../exam/ViolationWarning";
import HasilLc from "./HasilLc";
import { LCC } from "./lccStrings";
import SoalLc from "./SoalLc";
import UndianLc, { aturan } from "./UndianLc";

const CodeEditor = lazy(() => import("./CodeEditor"));

type Fetched = { lcc: LccSelf } | { err: string };

async function fetchLcc(): Promise<Fetched> {
    const r = await recGet<LccSelf & { ok: true }>("lcc");
    if (!isFail(r)) return { lcc: r };
    if (r.kode === "offline" || r.status >= 500) throw new Error(String(r.status || 408));
    return { err: r.kode };
}

/** Typing pauses longer in code than in an answer */
const JEDA_KODE_MS = 1500;
const busy = (s: LccSub | null) => !!s && (s.status === "antre" || s.status === "diambil");

interface Props {
    lang: Lang;
    tv: TestView;
    phase: SeatPhase;
    /** A cover is up: nothing under it can be typed or pressed */
    tutup: boolean;
    /** The seat's own time just ran out */
    timeUp: boolean;
    /** The Master holds this seat */
    held: boolean;
    /** Counts up when the relay says something changed for this seat */
    signal: number;
    linkDown: boolean;
    /** A sample was copied with its button */
    onSalin: (text: string) => void;
    /** How many problems the server does not have the newest code of */
    onBelum: (n: number) => void;
    /** The seat's own state changed: ask for the room again */
    onRefresh: () => void;
}

export default function LccPage(props: Props) {
    const { lang, tv, phase, signal, tutup, timeUp } = props;
    const t = LCC[lang];
    const poll = usePoll<Fetched>(fetchLcc, 300_000, true, ["recroom"], 300);
    // usePoll hands back a new `refresh` on every render, and this page renders every second for the clock: an effect that
    // depended on it would tear its interval down before it ever fired.
    const refreshRef = useRef(poll.refresh);
    refreshRef.current = poll.refresh;
    const refresh = useCallback(() => refreshRef.current(), []);
    // The live link, a change of the room (a re-roll, a pause) and the end of the draw each ask again.
    const kabar = `${signal}:${tv.room?.seq ?? ""}:${phase.k}`;
    const lalu = useRef(kabar);
    useEffect(() => {
        if (lalu.current === kabar) return;
        lalu.current = kabar;
        refresh();
    }, [kabar, refresh]);

    // One refusal must not take the editor away: the last good answer stays.
    const akhir = useRef<LccSelf | null>(null);
    if (poll.data && "lcc" in poll.data) akhir.current = poll.data.lcc;
    const lcc = akhir.current;
    const err = poll.data && "err" in poll.data ? poll.data.err : null;

    // While anything waits at the judge, ask again every 1.5 s; the live link is only a hint
    const inflight = !!lcc && Object.values(lcc.state).some((s) => busy(s.run) || busy(s.submit));
    useEffect(() => {
        if (!inflight) return;
        const id = setInterval(refresh, 1500);
        return () => clearInterval(id);
    }, [inflight, refresh]);

    if (!lcc) {
        if (err === "soal_kurang" || err === "belum_dibuka")
            return (
                <Notice lang={lang} title={t.title} body={err === "soal_kurang" ? t.poolShort : t.err.belum_dibuka} />
            );
        return poll.errors >= 2 || err ? (
            <Notice
                lang={lang}
                title={t.loadFailTitle}
                body={t.loadFailBody}
                action={
                    <button type="button" className="btn btn--primary" onClick={refresh}>
                        {t.retry}
                    </button>
                }
            />
        ) : (
            <Notice lang={lang} kind="loading" title={t.load} />
        );
    }

    // The hand of the draw has no texts yet: the editor waits for the one with them.
    if ((phase.k === "work" || timeUp) && lcc.fase === "kerja") return <Kerja {...props} lcc={lcc} refresh={refresh} />;
    const penuh = lcc.minutes * 60_000;
    return (
        <Bingkai
            {...props}
            left={penuh}
            total={penuh}
            frozen
            clock={<Waktu left={penuh} jam={tv.jam} frozen label={t.drawNoTime} lang={lang} />}
        >
            <UndianLc lang={lang} lcc={lcc} tutup={tutup} />
        </Bingkai>
    );
}

/** The header and the edge glow around either screen */
function Bingkai({
    lang,
    tv,
    tutup,
    left,
    total,
    frozen,
    clock,
    simpan,
    children,
}: Pick<Props, "lang" | "tv" | "tutup"> & {
    left: number;
    total: number;
    frozen: boolean;
    clock: ReactNode;
    simpan?: ReactNode;
    children: ReactNode;
}) {
    return (
        <div className="v2">
            <EdgeGlow left={left} total={total} frozen={frozen} tint={tv.violation?.level ?? 0} />
            <Kepala lang={lang} plan={tv.plan} part="livecode" clock={clock}>
                {!tutup && <ViolationChip lang={lang} v={tv.violation} />}
                {simpan}
            </Kepala>
            {children}
        </div>
    );
}

function Kerja({
    lang,
    tv,
    phase,
    tutup,
    timeUp,
    held,
    linkDown,
    lcc,
    onSalin,
    onBelum,
    onRefresh,
    refresh,
}: Props & { lcc: LccSelf; refresh: () => void }) {
    const t = LCC[lang];
    const seat = tv.seat!.id;
    const left = phase.k === "work" ? phase.left : 0;
    const paused = phase.k === "work" && phase.paused;
    const blur = tutup || timeUp;
    const [at, setAt] = useState(0);
    const p = lcc.hand[Math.min(at, lcc.hand.length - 1)];
    const [codes, setCodes] = useState<Record<number, string>>(() =>
        Object.fromEntries(Object.entries(lcc.drafts).map(([id, d]) => [id, d.code])),
    );
    const code = codes[p.id] ?? p.starter;
    const [save, setSave] = useState<SaveState>("ok");
    const [belum, setBelum] = useState(0);
    const [sending, setSending] = useState(false);

    const bahasa = useRef(lang);
    bahasa.current = lang;
    const saver = useMemo(() => {
        const kata = (kode: string) => {
            const l = bahasa.current;
            return LCC[l].err[kode] ?? TS[l].reason[kode] ?? LCC[l].err.other;
        };
        const s: AnswerSaver<{ code: string }> = new AnswerSaver<{ code: string }>({
            seat,
            part: "livecode",
            tab: TAB,
            send: sendDraft,
            jedaMs: JEDA_KODE_MS,
            storage: typeof localStorage === "undefined" ? null : localStorage,
            revs: Object.fromEntries(Object.entries(lcc.drafts).map(([id, d]) => [id, d.rev])),
            onState: (st) => {
                setSave(st);
                setBelum(s.sisa);
                onBelum(s.sisa);
            },
            onRefused: (kode) => toast(kata(kode), "warn"),
            onTahan: (kode) => {
                if (kode !== "bagian_ditahan") onRefreshRef.current();
            },
            onBasi: (q, v) => {
                setCodes((c) => ({ ...c, [q]: v.code }));
                toast(kata("basi"), "warn");
            },
        });
        return s;
        // One saver for the seat: a later answer of the server must not start another.
    }, [seat]);
    const onRefreshRef = useRef(onRefresh);
    onRefreshRef.current = onRefresh;
    useKirimSisa(saver, { left, paused, timeUp, held, belum }, (back) =>
        setCodes((c) => ({
            ...c,
            ...Object.fromEntries(Object.entries(back).map(([id, v]) => [id, v.code])),
        })),
    );
    const edit = (id: number, v: string) => {
        setCodes((c) => ({ ...c, [id]: v }));
        saver.set(id, { code: v });
    };
    const ulang = () => {
        const [id, dulu] = [p.id, code];
        edit(id, p.starter);
        window.Toast?.show(t.resetDone, "ok", { undo: () => edit(id, dulu) });
    };

    async function send(kind: "run" | "submit") {
        setSending(true);
        const r = await recPost<LccSendReply & { ok: true }>("lcc-send", {
            problemId: p.id,
            kind,
            code,
        });
        setSending(false);
        if (isFail(r)) return toast(t.err[r.kode] ?? TS[lang].reason[r.kode] ?? t.err.other, "warn");
        if (r.replaced) toast(t.replaced);
        refresh();
    }

    /* ---------------------------------------------------------- Selesai and the bonus round */
    const [fin, setFin] = useState(false);
    const [finBusy, setFinBusy] = useState(false);
    // How many times the seat said No to the offer (kept across a reload): asked as often as the settings say
    const biasa = lcc.hand.filter((h) => !h.bonus);
    const declineId = `lc.${tv.me.nim}.${biasa.map((h) => h.id).join("-")}`;
    const [declines, setDeclines] = useState(() => readDeclines(declineId));
    const sayNo = (n: number) => {
        setDeclines(n);
        writeDeclines(declineId, n);
    };
    const [quote, setQuote] = useState<SeatOffer | null>(null);
    const jumpToBonus = useRef(false);
    const canOffer =
        lcc.bonus.minLeftMs > 0 &&
        !lcc.bonus.taken &&
        lcc.bonus.count > 0 &&
        left >= lcc.bonus.minLeftMs &&
        declinesLeft(declines, lcc.bonus.tanya);

    // The server counts what the seat earned (time left, passed problems, failed Submits) before offering
    useEffect(() => {
        if (!fin) return setQuote(null);
        if (!canOffer || quote) return;
        let dead = false;
        void (async () => {
            const r = await recPost<{ ok: true; quote: SeatOffer }>("lcc-bonus", { dry: true });
            if (dead) return;
            if (!isFail(r)) setQuote(r.quote);
            else sayNo(lcc.bonus.tanya);
        })();
        return () => {
            dead = true;
        };
    }, [fin, canOffer, !!quote]);

    // Right after the bonus round was taken, open its first problem
    useEffect(() => {
        if (!jumpToBonus.current) return;
        const i = lcc.hand.findIndex((h) => h.bonus);
        if (i < 0) return;
        jumpToBonus.current = false;
        setAt(i);
    }, [lcc.hand]);

    async function takeBonus() {
        setFinBusy(true);
        const r = await recPost<{ ok: true }>("lcc-bonus", {});
        setFinBusy(false);
        if (isFail(r)) {
            toast(TS[lang].reason[r.kode] ?? t.bonus.fail, "warn");
            sayNo(lcc.bonus.tanya);
            return;
        }
        jumpToBonus.current = true;
        setFin(false);
        toast(t.bonus.added());
        refresh();
    }

    async function finish() {
        setFinBusy(true);
        await saver.flush();
        const r = await recPost<{ ok: true }>("lcc-done", {});
        setFinBusy(false);
        if (isFail(r)) return toast(t.finishFail, "warn");
        setFin(false);
        onRefresh();
    }

    /* ------------------------------------------------------------------------- the screen */
    const st = lcc.state[p.id];
    // The newer of the two results is the one shown
    const hasil = st?.run && st.submit ? (st.run.at > st.submit.at ? st.run : st.submit) : (st?.run ?? st?.submit);
    const belumSubmit = lcc.hand.flatMap((h, i) => (lcc.state[h.id]?.submit ? [] : [i + 1]));
    const tombol = (bonus: boolean) =>
        lcc.hand.map((h, i) => {
            const s = lcc.state[h.id];
            return !!h.bonus === bonus ? (
                <li key={h.id}>
                    <button
                        type="button"
                        aria-current={h.id === p.id || undefined}
                        data-sent={s?.sent || undefined}
                        onClick={() => setAt(i)}
                    >
                        <span className="lck-no mono">{i + 1}</span>
                        <span>
                            <b>{h.title}</b>
                            <span className="small">
                                {busy(s?.submit ?? null) ? t.waiting : s?.sent ? t.sentOk : t.notSent}
                            </span>
                        </span>
                    </button>
                </li>
            ) : null;
        });
    const denda = aturan(lcc, lang);

    return (
        <Bingkai
            {...{ lang, tv, left }}
            tutup={blur}
            total={lcc.minutes * 60_000}
            frozen={paused || timeUp}
            clock={<Waktu left={left} jam={tv.jam} frozen={paused} lang={lang} />}
            simpan={<Simpan s={save} lang={lang} ok={t.saved} />}
        >
            <main id="main" className="lck lck--kerja" inert={blur}>
                {linkDown && (
                    <p className="gbanner" role="status">
                        <WifiSlashIcon aria-hidden="true" />
                        <span>{TS[lang].run.liveDownBar}</span>
                    </p>
                )}
                {!lcc.judgeReady && (
                    <div className="gbanner gbanner--warn" role="status">
                        <PlugsIcon aria-hidden="true" />
                        <p>
                            <b>{t.judgeOffTitle}</b>. <span>{t.judgeOff}</span>
                        </p>
                    </div>
                )}
                <ol className="lck-soal" aria-label={t.problemList}>
                    {tombol(false)}
                </ol>
                {biasa.length < lcc.hand.length && (
                    <section className="lck-bonus" aria-labelledby="lck-b">
                        <h2 id="lck-b">
                            <SparkleIcon weight="fill" aria-hidden="true" />
                            {t.bonus.tab}
                        </h2>
                        <ol className="lck-soal">{tombol(true)}</ol>
                    </section>
                )}

                <div className="lck-kerja">
                    <div className="lck-kiri">
                        <SoalLc
                            key={p.id}
                            lang={lang}
                            title={p.title}
                            tier={p.tier}
                            points={p.points}
                            tests={p.tests}
                            bonus={p.bonus ? lcc.bonus.nilaiPersen : undefined}
                            text={lang === "en" && p.en ? p.en : p.text}
                            samples={p.samples}
                            onSalin={onSalin}
                        />
                        <p className="small">{t.runHint}</p>
                        {denda && <p className="small">{denda}</p>}
                    </div>
                    <section className="card lck-kode" aria-labelledby="lck-f">
                        <header>
                            <h2 id="lck-f" className="mono">
                                {t.file}
                            </h2>
                            <span className="small">{t.toolchain}</span>
                            <button
                                type="button"
                                className="btn btn--ghost btn--small"
                                disabled={code === p.starter}
                                onClick={ulang}
                            >
                                <ArrowCounterClockwiseIcon aria-hidden="true" />
                                {t.reset}
                            </button>
                        </header>
                        <Suspense fallback={<StateView kind="loading" title={t.load} />}>
                            <CodeEditor
                                key={p.id}
                                value={code}
                                onChange={(v) => edit(p.id, v)}
                                ariaLabel={`${t.file}: ${p.title}. ${t.leave}`}
                            />
                        </Suspense>
                        <div role="status">
                            {hasil && (
                                <HasilLc lang={lang} sub={hasil} position={st.position} queueTotal={lcc.queueTotal} />
                            )}
                        </div>
                        <div className="acts">
                            <button type="button" className="btn" disabled={sending} onClick={() => void send("run")}>
                                <CodeIcon aria-hidden="true" />
                                {t.run}
                            </button>
                            <button
                                type="button"
                                className="btn btn--primary"
                                disabled={sending}
                                onClick={() => void send("submit")}
                            >
                                <PaperPlaneTiltIcon aria-hidden="true" />
                                {t.submit}
                            </button>
                        </div>
                    </section>
                </div>
            </main>
            <div className="tes-bawah" inert={blur}>
                <span className="small">{t.scoreHidden}</span>
                <button type="button" className="btn btn--primary btn--lg" onClick={() => setFin(true)}>
                    {t.finish}
                </button>
            </div>

            {timeUp && !held && (
                <Tutup
                    kind={belum ? "kirim" : "habis"}
                    title={TS[lang].over.upTitle}
                    body={lcc.autoSubmit ? t.upAuto : t.upBody}
                />
            )}
            <BonusOffer
                lang={lang}
                open={fin && canOffer && !blur}
                round={declines >= 1 ? 2 : 1}
                // The second No closes it too, and then the plain question follows
                onClose={() => canOffer && setFin(false)}
                quote={quote}
                busy={finBusy}
                t={t.bonus}
                onYes={() => void takeBonus()}
                onNo={() => sayNo(declines + 1)}
            />
            <Dialog
                open={fin && !canOffer && !blur}
                onClose={() => setFin(false)}
                title={t.finishTitle}
                lang={lang}
                actions={
                    <>
                        <button type="button" className="btn" onClick={() => setFin(false)}>
                            {t.finishKeep}
                        </button>
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={finBusy}
                            onClick={() => void finish()}
                        >
                            {t.finishGo}
                        </button>
                    </>
                }
            >
                <p>{t.finishDesc}</p>
                {belumSubmit.length > 0 && (
                    <p className="gbanner gbanner--warn">
                        <span>{t.finishUnsent(belumSubmit, lcc.autoSubmit)}</span>
                    </p>
                )}
            </Dialog>
        </Bingkai>
    );
}
