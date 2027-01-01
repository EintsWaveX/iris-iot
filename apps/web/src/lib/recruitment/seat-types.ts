/**
 * What the runner's API hands a candidate (EXAM-ENGINE 10.3, prompt 10):
 * GET test and the answers to the seat's writes. Types only, browser safe.
 * A seat only ever receives its own questions through toView (no key), its
 * own answers, and RoomPublic: no other seat, no Master, no roster.
 */
import type { ClockRules, Lang, PartKey, Phase1Part, Value, View } from "./exam-types.js";
import type { RoomPublic } from "./room-relay.js";
import type { SeatCheckin } from "./room-types.js";

export interface SeatSelf {
    id: number;
    roomId: number;
    rehearsal: boolean;
    checkin: SeatCheckin;
    /** True once all three steps passed */
    checkedIn: boolean;
    /** Parts handed in early, the server time */
    done: Partial<Record<PartKey, number>>;
    /** Extra time in the part running now, ms */
    extraMs: number;
    /** Parts this seat started, with the room each was started in (Susulan) */
    started: Partial<Record<Phase1Part, number>>;
    /** The Master holds this seat (9 Nov 2026): since when, or null. Answers are refused meanwhile. */
    heldAt: number | null;
}

/** The room as a seat may know it: the evening, never the roster or the Panitia */
export interface RoomInfo {
    id: number;
    title: string;
    rehearsal: boolean;
    startsAt: string | null;
    endsAt: string | null;
}

/** Tonight's parts for the lobby bar and the rail */
export interface PlanPart {
    key: PartKey;
    minutes: number;
    /** Questions in the part; for Live Coding, the problems dealt */
    count: number | null;
}

export interface QuestionView {
    q: number;
    lang: Lang;
    /** Voided after the draw: the page says so and the question does not count */
    voided: boolean;
    /** A bonus question (4 Nov 2026): dealt when the seat asked for the bonus round, scored on top of the cap */
    bonus?: boolean;
    view: View | null;
}

/** The bonus round of the part running (4 Nov 2026) */
export interface BonusInfo {
    /** Questions still left to offer; 0 when the pool has nothing else or the round was taken */
    count: number;
    /** The seat already took the round */
    taken: boolean;
    /** The seat asked how many it gets: the dealt questions are locked from then on */
    quoted: boolean;
    /** The seat needs at least this much time left, ms; 0 means the round is off */
    minLeftMs: number;
    /** How often it is offered, and what a bonus question is worth, percent of a normal one */
    tanya: number;
    nilaiPersen: number;
}

export interface PartView {
    key: Phase1Part;
    items: QuestionView[];
    bonus: BonusInfo;
    answers: Record<number, { value: Value; rev: number }>;
}

/** The seat's violations in the part it is working (9 Nov 2026): points, level, and the rule behind them */
export interface SeatViolationView {
    part: PartKey;
    points: number;
    /** 0 none, 1 notice, 2 strong, 3 final */
    level: number;
    /** The score cut these points suggest, percent; staff decide whether it applies */
    cut: number;
    rule: { free: number; step: number; max: number; warnAt: [number, number, number] };
}

/** A warning the seat has not acknowledged yet: its own rising level, or a message from a pengawas */
export interface PendingWarning {
    id: number;
    part: PartKey | null;
    source: "auto" | "staff";
    level: number;
    points: number;
    cut: number;
    text: string;
}

export interface TestView {
    ok: true;
    /** The server clock when this was made */
    now: number;
    me: { nim: string; nama: string };
    room: RoomPublic | null;
    info: RoomInfo | null;
    seat: SeatSelf | null;
    plan: PlanPart[];
    /** When the clock turns gold and red; null before there is a room */
    jam: ClockRules | null;
    /** The part to work, or null in the lobby, before the parts and after them */
    part: PartView | null;
    /** The candidate's own phone hotspot, if typed (the password never comes back) */
    hotspot: { ssid: string } | null;
    /** Parts the seat started in another room: closed here (bagian_ruang_lain) */
    closedElsewhere: Phase1Part[];
    /** The lab PC says it can judge C programs (Live Coding); a check-in row, never a blocker */
    judge: boolean;
    /** Null when no part is running for this seat */
    violation: SeatViolationView | null;
    warnings: PendingWarning[];
}

export interface CheckinBody {
    step: "fullscreen" | "connection" | "name";
    tab: string;
    info?: { rttMs?: number; offsetMs?: number; chromium?: boolean };
}
