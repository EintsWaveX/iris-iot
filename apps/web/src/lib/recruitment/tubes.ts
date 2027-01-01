/**
 * Tubes (Open Recruitment R5), the rules, pure and browser safe: teams, the
 * lab evening a team picks, the topics, the submission and its deadline.
 * The pages and the API both call these, so a rule lives in one place.
 *
 * Decided with the user, 3 Dec 2026 (replacing the 1 Nov design):
 * - A CaAs works in a team, never alone, and never makes or joins one: Panitia
 *   build the groups (each with its own size) and lock them. Until then a CaAs
 *   waits; after, they see their members.
 * - The topic is never chosen: at the Techmeet a double roulette (the group,
 *   then its topic) is played on the panel and each result shows live in the
 *   members' accounts. Where and when they meet is the calendar's
 *   (Techmeet, Pengerjaan evenings, the one-day Presentasi), edited by Panitia.
 * - The Pengerjaan is the days of its event (5 in 2026). The
 *   submission closes when its last day ends. The Ketua can let a late one
 *   through, with a note.
 * - One topic, one submission, one Presentasi and one score per team; every
 *   member carries the team's score into the Cutting.
 * Everything a number or a name here can be is a default the Akademik edits
 * (`TubesSetting`, the topics, the interview template of stage "tubes").
 */
import { bebas } from "./bebas.js";
import type { Bi } from "./interview.js";
import type { RecEvent } from "./types.js";
import { isObj } from "../guards.js";

/**
 * Whether the Tubes tile on the CaAs page opens: they are at Tubes and the first day of its window came.
 * Free mode (Mode Latihan) drops the date (a practicing CaAs at Tubes has no window to wait for), not the stage.
 */
export const tubesDibuka = (stage: string | undefined, awal: string | null, hariIni: string): boolean =>
    stage === "tubes" && (bebas() || (awal !== null && hariIni >= awal));

/* ------------------------------------------------------------ time */

const WIB = (tanggal: string, jam: string) => new Date(`${tanggal}T${jam}:00+07:00`);

/** The instant an event starts: its first day at its daily window's start, or at the fallback hour. */
export function eventStart(e: Pick<RecEvent, "startsOn" | "dayStart">, fallback = "18:30"): Date {
    return WIB(e.startsOn, e.dayStart ?? fallback);
}

const tubesEvent = (events: readonly RecEvent[], pick: (e: RecEvent) => boolean) =>
    events.find((e) => e.stage === "tubes" && pick(e)) ?? null;

/** The Techmeet: the roulette is played here. */
export const techmeetEvent = (events: readonly RecEvent[]) => tubesEvent(events, (e) => e.kind === "meeting");
/** The Pengerjaan: the days a team works and collects. */
const workEvent = (events: readonly RecEvent[]) => tubesEvent(events, (e) => e.kind === "work");
/** The Presentasi day. */
export const presentasiEvent = (events: readonly RecEvent[]) => tubesEvent(events, (e) => e.kind === "presentation");

/**
 * Whether Panitia locked the groups, the moment each CaAs may see their members. Only Panitia
 * decide it (never the clock). Free mode (Mode Latihan): always, so practice never waits.
 */
export const teamsLocked = (forced: "open" | "closed" | null | undefined): boolean => bebas() || forced === "closed";

/** The submission opens when the first day of the Pengerjaan starts. */
export function submissionOpenAt(events: readonly RecEvent[]): Date | null {
    const w = workEvent(events);
    return w ? WIB(w.startsOn, "00:00") : null;
}

/**
 * The submission closes at the end hour of the Pengerjaan's last day, or when that day ends if the event has no hours
 * (the Presentasi start if the calendar has no Pengerjaan).
 */
export function submissionCloseAt(events: readonly RecEvent[]): Date | null {
    const w = workEvent(events);
    if (w) return w.dayEnd ? WIB(w.endsOn, w.dayEnd) : new Date(WIB(w.endsOn, "00:00").getTime() + 86_400_000);
    const p = presentasiEvent(events);
    return p ? eventStart(p) : null;
}

/**
 * The Techmeet's seven steps as the committee's rundown has them (4 Dec 2026): minutes of the normal run and of the
 * overtime run. Only the lengths live here; the clock follows the calendar's Techmeet start.
 */
const TECHMEET_STEPS = [
    [10, 15],
    [10, 15],
    [40, 45],
    [20, 25],
    [20, 30],
    [80, 80],
    [10, 10],
] as const;

/** Each Techmeet step's start and end, for the normal run and the overtime run, from the Techmeet start. */
export function techmeetRundown(start: Date) {
    let n = start.getTime();
    let o = n;
    return TECHMEET_STEPS.map(([a, b]) => {
        const row = {
            from: new Date(n),
            to: new Date(n + a * 60_000),
            otFrom: new Date(o),
            otTo: new Date(o + b * 60_000),
        };
        n += a * 60_000;
        o += b * 60_000;
        return row;
    });
}

/* ------------------------------------------------------------ settings */

export interface TubesPart {
    key: string;
    label: Bi;
    /** Accepted extensions, lower case with the dot */
    ext: string[];
    mb: number;
    required: boolean;
    /** A link may stand in for the file */
    link: boolean;
}

export interface TubesSetting {
    teamMin: number;
    teamMax: number;
    parts: TubesPart[];
}

/** The most the file store takes for one upload (the relay's limit); a part's limit can only go lower. */
export const TUBES_MAX_MB = 16;

const b = (id: string, en: string): Bi => ({ id, en });

export const TUBES_DEFAULT: TubesSetting = {
    teamMin: 3,
    teamMax: 4,
    parts: [
        {
            key: "code",
            label: b("Kode (zip)", "Code (zip)"),
            ext: [".zip"],
            mb: 15,
            required: true,
            link: false,
        },
        {
            key: "ppt",
            label: b("Presentasi (PPT)", "Slides (PPT)"),
            ext: [".ppt", ".pptx"],
            mb: 15,
            required: true,
            link: false,
        },
        {
            key: "demo",
            label: b("Video demo (link atau mp4)", "Demo video (a link or mp4)"),
            ext: [".mp4"],
            mb: TUBES_MAX_MB,
            required: true,
            link: true,
        },
    ],
};

const int = (v: unknown, lo: number, hi: number): number | null =>
    typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null;
const txt = (v: unknown, max: number): string | null =>
    typeof v === "string" && v.trim().length > 0 && v.trim().length <= max ? v.trim() : null;

/** The cleaned setting, or null when something in it cannot be used. */
export function checkTubes(v: unknown): TubesSetting | null {
    if (!isObj(v)) return null;
    const teamMin = int(v.teamMin, 2, 8);
    const teamMax = int(v.teamMax, 2, 8);
    if (teamMin === null || teamMax === null || teamMin > teamMax) return null;
    if (!Array.isArray(v.parts) || v.parts.length < 1 || v.parts.length > 6) return null;
    const keys = new Set<string>();
    const parts: TubesPart[] = [];
    for (const raw of v.parts) {
        if (!isObj(raw)) return null;
        const key = typeof raw.key === "string" && /^[a-z][a-z0-9_]{1,15}$/.test(raw.key) ? raw.key : null;
        const id = isObj(raw.label) ? txt(raw.label.id, 60) : null;
        const en = isObj(raw.label) ? txt(raw.label.en, 60) : null;
        const mb = int(raw.mb, 1, TUBES_MAX_MB);
        if (!key || keys.has(key) || !id || !en || mb === null) return null;
        keys.add(key);
        if (!Array.isArray(raw.ext) || raw.ext.length < 1 || raw.ext.length > 6) return null;
        const ext = raw.ext.map((e) => String(e).toLowerCase());
        if (ext.some((e) => !/^\.[a-z0-9]{1,6}$/.test(e))) return null;
        parts.push({
            key,
            label: { id, en },
            ext: [...new Set(ext)],
            mb,
            required: raw.required === true,
            link: raw.link === true,
        });
    }
    return { teamMin, teamMax, parts };
}

/* ------------------------------------------------------------ teams */

export type TeamProblem = "kurang" | "lebih" | null;

/** Whether the joined members fit the size Panitia set for this group (or, with none, the Akademik's range). */
export function teamSizeProblem(
    joined: number,
    s: Pick<TubesSetting, "teamMin" | "teamMax">,
    own?: number | null,
): TeamProblem {
    if (bebas()) return null;
    const lo = own ?? s.teamMin;
    const hi = own ?? s.teamMax;
    if (joined < lo) return "kurang";
    if (joined > hi) return "lebih";
    return null;
}

/* ------------------------------------------------------------ the submission */

export type SubmitState = "belum" | "buka" | "tutup" | "izin";

interface Override {
    until: Date | null;
}

/**
 * Whether a team may still send files at `now`. Before the Pengerjaan starts
 * nothing is open; after the close only the Ketua's override (until its own
 * time) lets a team through.
 */
export function submitState(closeAt: Date | null, workStart: Date | null, now: Date, ov: Override | null): SubmitState {
    if (bebas()) return "buka";
    if (workStart && now < workStart) return "belum";
    if (!closeAt || now < closeAt) return "buka";
    if (ov && (!ov.until || now < ov.until)) return "izin";
    return "tutup";
}

export const submitAllowed = (s: SubmitState) => s === "buka" || s === "izin";

type FileProblem = "ekstensi" | "terlalu_besar" | "kosong" | "bagian_salah";

/** A team or file name as one zip path part: the characters a path or a file system dislikes become "_". */
export const zipName = (name: string) => {
    const n = name.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").trim();
    return /^\.*$/.test(n) ? "_" : n;
};

/**
 * Where a file of an unpacked code zip lands in the download: its path made safe (no "..", no empty parts), or null
 * for what is left out (node_modules and .git, which can run to thousands of files).
 */
export function zipPath(nama: string): string | null {
    if (/(^|\/)(node_modules|\.git)\//.test(nama)) return null;
    const p = nama
        .split("/")
        .filter((x) => x && x !== "." && x !== "..")
        .map(zipName)
        .join("/");
    return p || null;
}

/** The quick check of a file for a part: its extension, then its size. */
export function checkFile(part: TubesPart | undefined, name: string, size: number): FileProblem | null {
    if (!part) return "bagian_salah";
    const i = name.lastIndexOf(".");
    const ext = i >= 0 ? name.slice(i).toLowerCase() : "";
    if (!part.ext.includes(ext)) return "ekstensi";
    if (size < 8) return "kosong";
    if (size > part.mb * 1024 * 1024) return "terlalu_besar";
    return null;
}

/** A link for a demo: https only, no spaces, a sensible length. */
export function checkLink(v: unknown): string | null {
    if (typeof v !== "string") return null;
    const t = v.trim();
    if (t.length < 10 || t.length > 300 || /\s/.test(t)) return null;
    try {
        const u = new URL(t);
        return u.protocol === "https:" && u.hostname.includes(".") ? u.toString() : null;
    } catch {
        return null;
    }
}

export type SubmissionStatus = "none" | "partial" | "complete" | "late" | "over";

/** How complete a submission is, against the parts the Akademik marked required. */
export function submissionStatus(
    have: ReadonlySet<string>,
    s: Pick<TubesSetting, "parts">,
    state: SubmitState,
    overridden: boolean,
): SubmissionStatus {
    const req = s.parts.filter((p) => p.required);
    const got = req.filter((p) => have.has(p.key)).length;
    const full = got === req.length;
    if (overridden && state !== "buka") return "over";
    if (full) return "complete";
    if (state === "tutup") return "late";
    return got === 0 ? "none" : "partial";
}

/* ------------------------------------------------------------ the topics */

interface TopicLite {
    id: number;
    cap: number;
}

/**
 * The topic a draw lands on: among the topics that still have room, a random
 * one (`rnd` in [0, 1)); when every topic is full, among all of them, so a
 * draw never stalls. `used` counts the teams already holding each topic.
 */
export function drawTopic(topics: readonly TopicLite[], used: ReadonlyMap<number, number>, rnd: number): number | null {
    if (!topics.length) return null;
    const open = topics.filter((t) => (used.get(t.id) ?? 0) < t.cap);
    const pool = open.length ? open : topics;
    return pool[Math.min(pool.length - 1, Math.floor(rnd * pool.length))].id;
}

/**
 * Splits people over teams of the size the Akademik set: as few teams as the
 * maximum allows, sizes as even as possible, and never smaller than the
 * minimum unless there are too few people for even one team.
 */
export function groupLeftovers<T>(ids: readonly T[], min: number, max: number): T[][] {
    const n = ids.length;
    if (!n) return [];
    let k = Math.max(1, Math.ceil(n / Math.max(1, max)));
    while (k > 1 && Math.floor(n / k) < min) k--;
    const base = Math.floor(n / k);
    const extra = n % k;
    const out: T[][] = [];
    let at = 0;
    for (let i = 0; i < k; i++) {
        const size = base + (i < extra ? 1 : 0);
        out.push(ids.slice(at, at + size));
        at += size;
    }
    return out;
}

/* ------------------------------------------------------------ the Presentasi order */

/**
 * Deals teams over the tables: shuffled by `rnd` (a seeded generator, so a
 * re-deal is a choice), then round robin, so the tables stay level.
 */
export function dealTeams(teamIds: readonly number[], tables: number, rnd: () => number): number[][] {
    const out: number[][] = Array.from({ length: Math.max(1, tables) }, () => []);
    const order = teamIds.slice();
    for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
    }
    order.forEach((t, i) => out[i % out.length].push(t));
    return out;
}
