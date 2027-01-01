/**
 * A candidate's answers as the page keeps them (EXAM-ENGINE 5.5, 5.6):
 * what counts as answered, and the saver that sends each change to the API.
 * Each question keeps only its latest value; an answer the server has not
 * taken lives in localStorage and goes out again on return, so a dropped
 * connection or a reload loses nothing. The server alone decides whether a
 * write is still allowed (`answerOpen`). Pure apart from the timers and the
 * storage it is handed.
 */
import type { PartKey, Value } from "./exam-types.js";

/** True when the value holds something the candidate picked or typed */
export function isAnswered(v: unknown): boolean {
    if (v == null || typeof v !== "object") return false;
    const o = v as Record<string, unknown>;
    if ("pick" in o) return typeof o.pick === "string" && o.pick !== "";
    if ("order" in o) return Array.isArray(o.order) && o.order.length > 0;
    if (Array.isArray(o.picks)) return o.picks.length > 0;
    if (o.picks && typeof o.picks === "object")
        return Object.values(o.picks as Record<string, unknown>).some((x) => x != null && x !== "");
    if (o.pairs && typeof o.pairs === "object")
        return Object.values(o.pairs as Record<string, unknown>).some((x) => x != null && x !== "");
    if (o.blanks && typeof o.blanks === "object")
        return Object.values(o.blanks as Record<string, unknown>).some((x) => typeof x === "string" && x.trim() !== "");
    return false;
}

export type SaveState = "ok" | "ing" | "wait" | "closed";

export type SaveResult<V = Value> =
    | { ok: true; rev: number; at: number; warn?: "tab_lain" }
    | { ok: false; offline: true }
    /** Another device left a newer answer: this is it */
    | { ok: false; kode: "basi"; value: V; rev: number }
    | { ok: false; kode: string };

export interface SaverStorage {
    getItem(k: string): string | null;
    setItem(k: string, v: string): void;
    removeItem(k: string): void;
}

export interface SaveBody<V = Value> {
    part: PartKey;
    q: number;
    value: V;
    rev: number;
    tab: string;
}

const DEBOUNCE_MS = 400;
const RETRY_MS = [2000, 5000, 10_000, 15_000];
/** Refusals that mean the part is closed to this seat, not that one answer was bad */
const TIME_REFUSALS: ReadonlySet<string> = new Set([
    "waktu_habis",
    "sudah_kumpul",
    "bagian_ruang_lain",
    "ruang_selesai",
]);

/**
 * Refusals that will be the same however often the answer is sent. After any other one (the seat is
 * held, the sign-in ended, Oprec was hidden) the answer stays here and goes out again.
 */
const FINAL: ReadonlySet<string> = new Set([
    ...TIME_REFUSALS,
    "soal_batal",
    "soal_tak_dikenal",
    "nilai_salah",
    "jawaban_dikunci",
    "data_salah",
    "soal_bukan_milikmu",
    "kode_terlalu_besar",
]);

/** Keeps `V` per question: a written answer, or the code of a Live Coding problem. */
export class AnswerSaver<V = Value> {
    private pending = new Map<number, V>();
    private chain: Promise<void> = Promise.resolve();
    private offline = false;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private retry = 0;
    private dead = false;
    /** A refusal since the last clean send was about time */
    private timeRefused = false;
    private readonly o: {
        seat: number;
        part: PartKey;
        tab: string;
        send: (b: SaveBody<V>) => Promise<SaveResult<V>>;
        storage: SaverStorage | null;
        revs: Record<number, number>;
        onState: (s: SaveState) => void;
        /** How long after the last change it goes out */
        jedaMs?: number;
        onWarn?: (w: "tab_lain") => void;
        /** The answer was dropped for this reason */
        onRefused?: (kode: string) => void;
        /** The answer was not taken now, and stays to be sent again */
        onTahan?: (kode: string) => void;
        /** A newer answer from another device replaced this one */
        onBasi?: (q: number, value: V) => void;
    };

    constructor(o: AnswerSaver<V>["o"]) {
        this.o = o;
    }

    private get key() {
        return `iris-rec-ans:${this.o.seat}:${this.o.part}`;
    }

    /** The revs the waiting answers were typed on, so a page that comes back late is still seen as older */
    private get revKey() {
        return `iris-rec-rev:${this.o.seat}:${this.o.part}`;
    }

    /** How many answers the server does not have yet */
    get sisa() {
        return this.pending.size;
    }

    private persist() {
        try {
            if (!this.pending.size) {
                this.o.storage?.removeItem(this.key);
                this.o.storage?.removeItem(this.revKey);
                return;
            }
            this.o.storage?.setItem(this.key, JSON.stringify(Object.fromEntries(this.pending)));
            this.o.storage?.setItem(
                this.revKey,
                JSON.stringify(Object.fromEntries([...this.pending.keys()].map((q) => [q, this.o.revs[q] ?? 0]))),
            );
        } catch {
            /* storage can be full or blocked: the answer still goes out */
        }
    }

    private plan(ms: number) {
        if (this.dead) return;
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => {
            this.timer = null;
            void this.drain();
        }, ms);
    }

    set(q: number, value: V) {
        this.pending.set(q, value);
        this.persist();
        this.o.onState("ing");
        this.plan(this.o.jedaMs ?? DEBOUNCE_MS);
    }

    /**
     * Answers an old page left in storage go out again. Returns them, so the page can show
     * what it is about to send instead of the older value the server still holds.
     */
    resume(): Record<number, V> {
        const back: Record<number, V> = {};
        try {
            const raw = this.o.storage?.getItem(this.key);
            if (!raw) return back;
            const revs = JSON.parse(this.o.storage?.getItem(this.revKey) ?? "{}") as Record<string, number>;
            for (const [q, v] of Object.entries(JSON.parse(raw) as Record<string, V>))
                if (!this.pending.has(Number(q))) {
                    this.pending.set(Number(q), v);
                    back[Number(q)] = v;
                    if (typeof revs[q] === "number") this.o.revs[Number(q)] = revs[q];
                }
        } catch {
            return back;
        }
        if (this.pending.size) {
            this.o.onState("ing");
            this.plan(DEBOUNCE_MS);
        }
        return back;
    }

    /**
     * Send everything now: for the instant a seat's time ends, and before a
     * hand-in. It waits for the sends already in flight, then sends the newest
     * value of every question still dirty (one changed while its older value
     * was flying included). Resolves true when nothing is left unsent, false
     * when an answer could not go out (offline, or the seat is held), so the
     * page does not hand in past it. An answer refused for good (time is over)
     * is dropped, not left.
     */
    async flush(): Promise<boolean> {
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        for (let round = 0; round < 4; round++) {
            await this.drain();
            if (!this.pending.size) return true;
            if (this.offline) return false;
        }
        return this.pending.size === 0;
    }

    dispose() {
        this.dead = true;
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
    }

    /** Drains run one after another, so a flush always follows the sends already in flight. */
    private drain(): Promise<void> {
        const p = this.chain.then(() => this.drainOnce());
        this.chain = p.catch(() => undefined);
        return p;
    }

    private async drainOnce() {
        // Nothing more to try right now: offline, or a refusal that will pass
        let offline = false;
        let refused = false;
        for (const q of [...this.pending.keys()]) {
            // Read at the moment of sending, so a question changed while an earlier one flew goes out new.
            const value = this.pending.get(q);
            if (value === undefined) continue;
            let r: SaveResult<V>;
            try {
                r = await this.o.send({
                    part: this.o.part,
                    q,
                    value,
                    rev: this.o.revs[q] ?? 0,
                    tab: this.o.tab,
                });
            } catch {
                r = { ok: false, offline: true };
            }
            if (r.ok) {
                this.o.revs[q] = r.rev;
                // A newer value for this question may have come in while this one flew.
                if (this.pending.get(q) === value) this.pending.delete(q);
                if (r.warn) this.o.onWarn?.(r.warn);
            } else if ("offline" in r) offline = true;
            else if ("rev" in r) {
                // Also when a key was pressed meanwhile: that was typed over the older answer, so sending
                // it on the new rev would erase what the other device left.
                this.o.revs[q] = r.rev;
                this.pending.delete(q);
                this.o.onBasi?.(q, r.value);
            } else if (!FINAL.has(r.kode)) {
                offline = true;
                this.o.onTahan?.(r.kode);
            } else {
                this.pending.delete(q);
                refused = true;
                if (TIME_REFUSALS.has(r.kode)) this.timeRefused = true;
                this.o.onRefused?.(r.kode);
            }
        }
        this.persist();
        this.offline = offline;
        if (this.dead) return;
        if (offline) {
            this.o.onState("wait");
            this.plan(RETRY_MS[Math.min(this.retry++, RETRY_MS.length - 1)]);
        } else if (this.pending.size) {
            this.o.onState("ing");
            this.plan(DEBOUNCE_MS);
        } else {
            this.retry = 0;
            // "Closed" says the part's time is over; any other refusal is told through onRefused.
            this.o.onState(refused && this.timeRefused ? "closed" : "ok");
        }
    }
}
