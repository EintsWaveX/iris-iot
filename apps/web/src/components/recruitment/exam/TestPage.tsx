/**
 * /recruitment/test and /en/recruitment/test (prompt 10):
 * the candidate's exam. One component decides what to show from three things
 * it always has: GET test (the room, the seat, the part), the relay room's
 * live state, and the server's clock. Nothing here polls while the live link
 * is up: a Master action arrives as a frame, GET test is asked again only
 * when the part on screen is missing, when the seat's own state changed
 * (seat time, Kumpulkan, a move) or when the link comes back. While the link
 * is down it asks every 5 s.
 *
 * The test has no navbar from the first check-in step; only "not open yet"
 * keeps the recruitment shell. Layers portal into the full screen element
 * (the kit's useFullscreenEl), which is this page's root.
 */
import { GRACE_MS } from "../../../lib/recruitment/exam/room";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pathForLang, type Lang } from "../../../lib/language";
import { saveLangPref, usePoll } from "../../../lib/hooks";
import { href } from "../../../lib/app";
import { signInHref } from "../../../lib/signin";
import ErrorView from "../../ui/ErrorView";
import { tri } from "../../../lib/labels";
import { isFail, recGet } from "../../../lib/recruitment/client";
import type { PesanUjian, RoomPublic } from "../../../lib/recruitment/exam/room-relay";
import {
    CADANGAN_HIDUP_MS,
    CADANGAN_MS,
    useCadanganRuang,
    useJamRuang,
} from "../../../lib/recruitment/exam/room-client";
import { useSeatLive } from "../../../lib/recruitment/exam/seat-client";
import { seatPhase, type SeatPhase } from "../../../lib/recruitment/exam/seat-state";
import type { TestView } from "../../../lib/recruitment/exam/seat-types";
import CheckIn from "./CheckIn";
import { useLockdown } from "./lockdown/useLockdown";
import { Layar, Tutup, Waktu } from "./Frame";
import Runner from "./Runner";
import { Finished, Lobby, NotOpen, Notice } from "./Screens";
import LccPage from "../livecode/LccPage";
import { ackWarning, toast as seatToast } from "./seatApi";
import { ViolationWarning } from "./ViolationWarning";
import { TS } from "./testStrings";
import type { CSSProperties } from "react";
import { laporKlien } from "../../../scripts/lapor-galat";

/**
 * A page-wide click lock that nothing owns any more. A modal dialog (the hand-in
 * confirm, the bonus offer, the violation warning) sets `pointer-events: none` on <body> while it is
 * open and gives it back when it closes. When two of them change in the same moment, or a dialog is
 * moved between the page and the full screen element while open, the give-back can be missed and the
 * whole exam stops taking clicks until a refresh, which also drops full screen and counts as a
 * strike. The exam page looks for that state and clears it.
 *
 * Pure: the caller reads the page and passes what it saw. A lock only counts as orphaned after it
 * was seen on `NEEDED` checks in a row with no modal open, so a dialog that is only part way through
 * opening or closing is never fought.
 */
export const UNSTICK_NEEDED = 2;

interface PageLockSample {
    /** document.body.style.pointerEvents */
    bodyPointerEvents: string;
    /** Modal layers that are open now (a dialog, an alert dialog, a menu, a list box) */
    modalsOpen: number;
}

/** The selector for a modal layer that is open (Radix marks them data-state="open") */
export const OPEN_MODAL_SELECTOR = [
    '[role="dialog"][data-state="open"]',
    '[role="alertdialog"][data-state="open"]',
    '[role="menu"][data-state="open"]',
    '[role="listbox"][data-state="open"]',
].join(",");

/** Whether this one sample looks like a lock nobody owns */
export const looksOrphaned = (s: PageLockSample): boolean => s.bodyPointerEvents === "none" && s.modalsOpen === 0;

/**
 * Folds one sample into the run of samples so far. `streak` is how many orphaned samples came in a
 * row before this one; the answer says whether to clear now and what the streak is next.
 */
export function nextUnstick(streak: number, s: PageLockSample): { clear: boolean; streak: number } {
    if (!looksOrphaned(s)) return { clear: false, streak: 0 };
    const n = streak + 1;
    return n >= UNSTICK_NEEDED ? { clear: true, streak: 0 } : { clear: false, streak: n };
}

/**
 * Watches the exam page for a click lock nobody owns and clears it (10 Nov 2026). See
 * lib/recruitment/unstick.ts for the why and the rule. Checks once a second while mounted; clearing
 * is reported once to the audit log (`galat_klien`) so we learn whether it ever fires.
 */
const CHECK_MS = 1000;

function useUnstick(): void {
    useEffect(() => {
        let streak = 0;
        const id = setInterval(() => {
            const r = nextUnstick(streak, {
                bodyPointerEvents: document.body.style.pointerEvents,
                modalsOpen: document.querySelectorAll(OPEN_MODAL_SELECTOR).length,
            });
            streak = r.streak;
            if (!r.clear) return;
            document.body.style.pointerEvents = "";
            laporKlien("exam: cleared an orphaned body pointer-events lock");
        }, CHECK_MS);
        return () => clearInterval(id);
    }, []);
}

/**
 * A faint mark with the candidate's NIM and first name over the whole exam page (4 Nov 2026).
 * It cannot stop a screenshot or a photo of the screen; it makes one traceable to the seat it came
 * from. It never takes a click (pointer-events none) and stays readable-neutral on the dark and the
 * light theme (mid grey, low opacity).
 *
 * Since 7 Nov 2026 the lines drift along their own slant, one up, the next down, the next up again.
 * Two layers do it, so the cost stays at two nodes and two compositor layers however big the screen
 * is: layer A holds lines 1, 3, 5... and slides up, layer B holds lines 2, 4, 6... (half a row
 * lower, half a tile over) and slides down. Each layer is one background image, a tile that repeats
 * in both directions, so the slide loops without a seam after exactly one tile width. Under reduced
 * motion the lines stand still.
 */
/** One repeat of the text along a line, and the distance between two lines (the CSS reads the same two) */
const TILE_W = 380;
const ROW_H = 120;

const esc = (s: string) =>
    s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" })[c]!);

function Watermark({ text }: { text: string }) {
    // The tile holds one line of text and one empty line, so a layer's own lines sit two rows apart
    // and the other layer's lines fall in between.
    const url = useMemo(() => {
        const svg =
            `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE_W}" height="${ROW_H * 2}">` +
            `<text x="${TILE_W / 2}" y="${ROW_H / 2}" text-anchor="middle" dominant-baseline="middle" ` +
            `font-family="Inter, Arial, sans-serif" font-size="15" font-weight="600" ` +
            `fill="rgb(128,128,128)" fill-opacity="0.2">${esc(text)}</text></svg>`;
        return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
    }, [text]);
    return (
        <div className="v2">
            <div
                className="tes-tanda"
                aria-hidden="true"

                style={{ "--wm-w": `${TILE_W}px`, "--wm-h": `${ROW_H}px` } as CSSProperties}
            >
                <div>
                    <i style={{ backgroundImage: url }} />
                    <i style={{ backgroundImage: url }} />
                </div>
            </div>
        </div>
    );
}

type Fetched = { tv: TestView } | { err: string };

async function fetchTest(): Promise<Fetched> {
    const r = await recGet<TestView>("test");
    if (!isFail(r)) return { tv: r };
    if (r.kode === "offline" || r.status >= 500) throw new Error(String(r.status || 408));
    return { err: r.kode };
}

/** The newer of the two copies of the room (the relay's frame and GET test's) */
const newer = (a: RoomPublic | null, b: RoomPublic | null) =>
    !a ? b : !b ? a : b.seq > a.seq || (b.seq === a.seq && b.now > a.now) ? b : a;

const TIME_UP_MS = 1500;
/** With answers still on the way the card stays for the server's whole grace, and one more second */
const TIME_UP_BELUM_MS = GRACE_MS + 1000;

export default function TestPage({ lang: routeLang }: { lang: Lang }) {
    // The language the page is in. The check-in and the waiting room change it in place (a reload would leave full screen and
    // count as a strike), so the route's language is only where it starts.
    const [lang, setLangState] = useState<Lang>(routeLang);
    const setLang = useCallback(
        (to: Lang) => {
            if (to === lang) return;
            saveLangPref(to);
            setLangState(to);
            try {
                history.replaceState(
                    history.state,
                    "",
                    pathForLang(location.pathname + location.search + location.hash, to),
                );
            } catch {
                /* the address bar is cosmetic */
            }
        },
        [lang],
    );
    useEffect(() => {
        document.documentElement.lang = lang;
        document.title = `${tri(lang, "Tes Tulis dan Koding", "Written and Coding Test")} · IRIS IoT`;
    }, [lang]);
    const t = TS[lang];
    const root = useRef<HTMLDivElement | null>(null);
    const poll = usePoll<Fetched>(fetchTest, 300_000, true, ["recroom"], 400);
    // A one-off refusal (a session glitch) must not unmount the runner and lose its unsent answers:
    // keep the last good page, and show the refusal only when there never was one.
    const lastGood = useRef<Fetched | null>(null);
    if (poll.data && "tv" in poll.data) lastGood.current = poll.data;
    const data =
        poll.data && "err" in poll.data && lastGood.current && poll.data.err !== "belum_masuk_oprec"
            ? lastGood.current
            : poll.data;
    const tv = data && "tv" in data ? data.tv : null;
    const seat = tv?.seat ?? null;
    const refresh = poll.refresh;

    const [twoTabs, setTwoTabs] = useState(false);
    // Live Coding: the relay says a compile finished or the Master changed the seat's boards (bump), and the queue moved (chips)
    const [lcSignal, setLcSignal] = useState(0);
    const live = useSeatLive(
        seat?.id ?? null,
        !!seat,
        (d) => {
            refresh();
            if (d.lc || d.reroll) setLcSignal((n) => n + 1);
        },
        refresh,
        (m: PesanUjian) => {
            // The judge answered (or the queue moved): ask for the seat's results again
            if (m.j === "antrean" || m.j === "judge" || m.j === "kompilasi") setLcSignal((n) => n + 1);
        },
    );
    // Asks again every 5 s while the socket is down and every 10 s while it is up, so a message lost on
    // the way (a hold released, a part resumed) never leaves the seat on a card until a refresh.
    useCadanganRuang(refresh, !!seat, live.status === "live" ? CADANGAN_HIDUP_MS : CADANGAN_MS);
    const now = useJamRuang();
    // A click lock left on <body> by a dialog would make the whole test dead until a refresh
    useUnstick();

    const room = newer(tv?.room ?? null, live.room);
    const phase: SeatPhase = useMemo(
        () =>
            seatPhase(
                room,
                seat ? { id: seat.id, extraMs: seat.extraMs, done: seat.done } : { id: 0, extraMs: 0, done: {} },
                now,
            ),
        [room, seat, now],
    );
    const checkedIn = !!seat?.checkedIn;
    // A part this seat already started in another room (a Susulan seat): it is closed here, so there
    // is nothing to answer, no lockdown and no strikes. The lobby says so.
    const doneElsewhere =
        phase.k === "work" && phase.part !== "livecode" && (tv?.closedElsewhere ?? []).includes(phase.part as never);

    const working = checkedIn && !doneElsewhere && (phase.k === "work" || phase.k === "spin");
    const lock = useLockdown({
        active: working,
        seatId: seat?.id ?? null,
        part: phase.k === "work" ? phase.part : phase.k === "spin" ? "livecode" : null,
        rootRef: root,
        onScreenshot: () => seatToast(TS[lang].over.shot, "warn"),
        // A strike was answered with the seat's points: ask again, the view carries any new warning
        onTally: refresh,
    });
    // A warning stays until the seat says it saw it; the ones acknowledged here are hidden at once
    const [acked, setAcked] = useState<ReadonlySet<number>>(new Set());
    const pendingWarning = (tv?.warnings ?? []).find((w) => !acked.has(w.id)) ?? null;
    const ackWarn = useCallback(
        (id: number) => {
            setAcked((s) => new Set(s).add(id));
            void ackWarning(id).then(refresh);
        },
        [refresh],
    );

    // The part stays on screen under the time-up card even after the API stops handing it out.
    const lastPart = useRef<NonNullable<TestView["part"]> | null>(null);
    if (tv?.part) lastPart.current = tv.part;
    // The seat's own time runs out: the card shows over the blurred test, then the lobby. Decided in
    // the same render the phase changes in, so the lobby never flashes in between.
    const prev = useRef<SeatPhase>(phase);
    const upAt = useRef(0);
    const belum = useRef(0);
    const onBelum = useCallback((n: number) => void (belum.current = n), []);
    if (prev.current.k === "work" && phase.k === "wait" && phase.why === "time" && prev.current.part === phase.part)
        upAt.current = Date.now();
    prev.current = phase;
    const showUp = Date.now() - upAt.current < (belum.current ? TIME_UP_BELUM_MS : TIME_UP_MS);
    // The part leaves the screen with answers still here, after its card or without one (the line was down when it
    // ended): they are lost, and the waiting room says so until the next part.
    const [hilang, setHilang] = useState(0);
    const tampil =
        phase.k === "spin" ? "livecode" : phase.k === "work" || (phase.k === "wait" && showUp) ? phase.part : null;
    const tadi = useRef(tampil);
    useEffect(() => {
        if (tadi.current !== tampil) {
            // Straight into the next part, with no waiting room between: said over it
            if (tampil && belum.current) seatToast(TS[lang].over.upLost(belum.current), "danger");
            setHilang(tampil ? 0 : belum.current);
            belum.current = 0;
        }
        tadi.current = tampil;
    }, [tampil]);

    // A part is running for this seat but its questions are not loaded: ask the API once per part.
    const asked = useRef("");
    const needPart =
        phase.k === "work" && phase.part !== "livecode" && checkedIn && !doneElsewhere && tv?.part?.key !== phase.part;
    useEffect(() => {
        if (!needPart || phase.k !== "work") return;
        const k = `${phase.part}:${room?.seq}`;
        if (asked.current === k) return;
        asked.current = k;
        refresh();
    }, [needPart, phase, room?.seq, refresh]);

    // The other-tab warning clears itself when it stops coming.
    useEffect(() => {
        if (!twoTabs) return;
        const id = setTimeout(() => setTwoTabs(false), 30_000);
        return () => clearTimeout(id);
    }, [twoTabs]);
    const onTwoTabs = useCallback(() => setTwoTabs(true), []);

    // One cover at a time over whatever runs: a hold is the pengawas' word, then full screen, then a pause.
    const jeda = phase.k === "work" && phase.paused;
    // A hold outlasts the part: until the Master lets go, the seat is told so.
    const ditahan = checkedIn && !doneElsewhere && seat?.heldAt != null && ["work", "spin", "wait"].includes(phase.k);
    const tutup = ditahan ? "ditahan" : !working ? null : !lock.fullscreen ? "keluar" : jeda ? "jeda" : null;

    /* ------------------------------------------------------------ which screen */
    let screen: React.ReactNode;
    let shell = false;
    if (!data) {
        screen =
            poll.errors >= 2 ? (
                <Notice
                    lang={lang}
                    title={t.errTitle}
                    body={t.errBody}
                    action={
                        <button type="button" className="btn btn--primary" onClick={refresh}>
                            {t.retry}
                        </button>
                    }
                />
            ) : (
                <Notice lang={lang} kind="loading" title={t.loading} />
            );
    } else if ("err" in data) {
        screen =
            data.err === "belum_masuk_oprec" ? (
                <Layar>
                    <ErrorView
                        code={401}
                        lang={lang}
                        why={t.signedOutBody}
                        actions={
                            <>
                                <a className="btn btn--primary" href={signInHref()}>
                                    {t.signIn}
                                </a>
                                <a className="btn btn--ghost" href={href(lang, "/recruitment")}>
                                    {t.back}
                                </a>
                            </>
                        }
                    />
                </Layar>
            ) : data.err === "bukan_peserta" ? (
                <Notice lang={lang} kind="forbidden" title={t.notCandTitle} body={t.notCandBody} />
            ) : (
                <Notice lang={lang} title={t.errTitle} body={t.errBody} />
            );
    } else if (!tv!.room || phase.k === "none" || phase.k === "setup") {
        shell = true;
        screen = <NotOpen lang={lang} tv={tv!} />;
    } else if (phase.k === "finished") {
        screen = <Finished lang={lang} tv={{ ...tv!, room }} hilang={hilang} />;
    } else if (!checkedIn) {
        screen = (
            <CheckIn lang={lang} onLang={setLang} tv={tv!} link={live.status} enter={lock.enter} refresh={refresh} />
        );
    } else if (
        phase.k === "spin" ||
        ((phase.k === "work" || (phase.k === "wait" && showUp)) && phase.part === "livecode")
    ) {
        screen = (
            <LccPage
                lang={lang}
                tv={{ ...tv!, room }}
                phase={phase}
                tutup={!!tutup}
                timeUp={phase.k === "wait"}
                held={ditahan}
                onBelum={onBelum}
                signal={lcSignal}
                linkDown={live.status !== "live"}
                onSalin={lock.salin}
                onRefresh={refresh}
            />
        );
    } else if (
        !doneElsewhere &&
        (phase.k === "work" || (phase.k === "wait" && showUp)) &&
        (tv!.part ?? (phase.k === "wait" ? lastPart.current : null))?.key === phase.part
    ) {
        const timeUp = phase.k === "wait";
        screen = (
            <Runner
                key={phase.part}
                lang={lang}
                tv={{ ...tv!, room }}
                part={(tv!.part ?? lastPart.current)!}
                left={phase.k === "work" ? phase.left : 0}
                paused={phase.k === "work" && phase.paused}
                timeUp={timeUp}
                tutup={!!tutup}
                held={ditahan}
                onBelum={onBelum}
                twoTabs={twoTabs}
                linkDown={live.status !== "live"}
                reportProgress={live.progress}
                onTwoTabs={onTwoTabs}
                onRefresh={refresh}
            />
        );
    } else if (phase.k === "work" && !doneElsewhere) {
        screen = <Notice lang={lang} kind="loading" title={t.loading} />;
    } else {
        screen = (
            <Lobby
                lang={lang}
                onLang={setLang}
                tv={{ ...tv!, room }}
                phase={phase}
                hilang={hilang}
                onLayar={lock.fullscreen ? null : () => void lock.enter()}
            />
        );
    }

    return (
        <div className="v2">
            <div ref={root} className={shell ? undefined : "tes-ruang"}>
                {screen}
                {tutup === "ditahan" && (
                    <Tutup key="ditahan" kind="ditahan" title={t.viol.held.title} body={t.viol.held.body} />
                )}
                {tutup === "keluar" && (
                    <Tutup
                        key="keluar"
                        kind="keluar"
                        title={t.over.coverTitle}
                        body={jeda ? t.over.coverPaused : t.over.coverBody}
                        note={t.over.coverNote}
                        clock={
                            phase.k === "work" && (
                                <Waktu left={phase.left} jam={tv?.jam ?? null} frozen={phase.paused} lang={lang} />
                            )
                        }
                        action={{ label: t.over.coverTitle, on: () => void lock.enter() }}
                    />
                )}
                {tutup === "jeda" && phase.k === "work" && (
                    <Tutup
                        key="jeda"
                        kind="jeda"
                        title={t.over.pausedTitle}
                        body={t.over.pausedBody}
                        clock={<Waktu left={phase.left} jam={tv?.jam ?? null} frozen lang={lang} />}
                    />
                )}
                <div className="v2">
                    <ViolationWarning
                        lang={lang}
                        warning={working && !tutup ? pendingWarning : null}
                        rule={tv?.violation?.rule}
                        onAck={ackWarn}
                    />
                </div>
                {working && tv?.me && <Watermark text={`${tv.me.nim} · ${tv.me.nama.split(" ")[0]}`} />}
            </div>
        </div>
    );
}
