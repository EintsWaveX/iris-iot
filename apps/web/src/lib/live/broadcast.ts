/**
 * Live updates, the page side: one WebSocket per tab to the relay's
 * /siaran room. The API names what changed after every write (topics, see
 * api/_lib/shared/broadcast.ts); each view subscribes to the topics of the data it
 * shows and fetches again when one arrives. So a change made on one device
 * shows on every other open page within a second, no refresh.
 *
 * Catching up: when the tab comes back into view, the socket reconnects
 * after a drop, the network comes back, or the laptop wakes from sleep,
 * every subscriber refetches once, since messages sent while away are not
 * replayed.
 *
 * Staying honest: a socket can die without closing (Wi-Fi
 * changes, a sleeping laptop, a NAT that forgets it), and the page then
 * shows old data as if it were live. So every ping must be answered within
 * PONG_MS or the socket is dropped and replaced, and while the page has no
 * live socket it refetches everything every FALLBACK_MS and says so
 * (`useSiaranStatus`, shown by shell/LiveNotice).
 */
import { useEffect, useRef, useState } from "react";

import { catatJam, keMs, pada, periksaBatas } from "../clock";
import { HOST_RELAY, isSiteHost } from "../hosts";
import { LiveSocket } from "./socket";
import type { Topik } from "./topics";

export type { Topik };

type Fn = () => void;

const FALLBACK_MS = 15_000;
/** While live, a slow net for a message lost on the way. Every open tab
 *  refetches all its views on it; the socket proves itself with ping and
 *  pong every 20 s, and catches up after any reconnect. */
const SAFETY_MS = 60_000;
/** A gap this long between 5 s ticks means the tab or laptop slept. */
const TIDUR_MS = 20_000;

const subs = new Map<Fn, Set<string>>();
let soket: LiveSocket | null = null;
let terbuka = false;
let cadangan: ReturnType<typeof setInterval> | null = null;
let tertunda = new Set<string>();
let semua = false;
let jeda: ReturnType<typeof setTimeout> | null = null;
/** Closing waits a moment when the last view leaves (a navigation) */
let tutupNanti: ReturnType<typeof setTimeout> | null = null;
const TUTUP_TUNDA_MS = 4000;

/* ------------------------------------------------------------ status */

/** "live": a socket is open and answering. "putus": the page has
 *  subscribers but no live socket (it refetches on a timer meanwhile).
 *  "diam": nothing on this page listens. */
type StatusSiaran = "live" | "putus" | "diam";
const pemantau = new Set<(s: StatusSiaran) => void>();
let status: StatusSiaran = "diam";

function setStatus(s: StatusSiaran) {
    if (s === status) return;
    status = s;
    // A timer refetch backs the socket up: every FALLBACK_MS while there is
    // no live socket, and a slow SAFETY_MS one while there is, in case a
    // message was lost on the way.
    if (cadangan) clearInterval(cadangan);
    cadangan = null;
    if (s !== "diam") {
        cadangan = setInterval(
            () => {
                if (!document.hidden) jadwalkan("semua");
            },
            s === "putus" ? FALLBACK_MS : SAFETY_MS,
        );
    }
    for (const f of pemantau) f(s);
}

function hitungStatus() {
    setStatus(!subs.size ? "diam" : terbuka ? "live" : "putus");
}

/** The relay's live-update address for a page on host `h`. */
export function alamatRelay(h: string): string {
    // The rig runs the relay with `wrangler dev` on :8788.
    if (h === "localhost" || h === "127.0.0.1") return "ws://127.0.0.1:8788/siaran";
    return `wss://${HOST_RELAY}/siaran`;
}

/**
 * Where a page listens: on one of the site's hosts (hosts.ts), the hub inside the server itself (same origin,
 * /siaran), which takes no detour through Cloudflare's Worker; elsewhere, or after the hub failed to
 * connect three times in a row, the Worker relay. A reconnection to the hub says the last message it
 * saw (`sejak`) and which server run that was (`e`), so it is told only what it missed.
 */
export function alamatSiaran(
    h: string,
    protokol: string,
    hostPenuh: string,
    pakaiWorker: boolean,
    sejak: number | null,
    epoch: string | null,
): string {
    if (pakaiWorker || !isSiteHost(h)) return alamatRelay(h);
    const dasar = `${protokol === "https:" ? "wss" : "ws"}://${hostPenuh}/siaran`;
    return sejak !== null && epoch ? `${dasar}?sejak=${sejak}&e=${encodeURIComponent(epoch)}` : dasar;
}

/** The hub's last message number and run id, for the next reconnection. */
let nomorHub: number | null = null;
let epochHub: string | null = null;
/** After three failed tries in a row at the hub: the Worker, for as long as the page lives. */
let pakaiWorker = false;
let menungguSalam: ReturnType<typeof setTimeout> | null = null;

/** Runs the subscribers of what arrived, once each, after a short pause
 *  so a burst of writes (a roster import, a score table) is one refetch. */
function jadwalkan(topik: string[] | "semua") {
    if (topik === "semua") semua = true;
    else topik.forEach((t) => tertunda.add(t));
    if (jeda) return;
    jeda = setTimeout(() => {
        jeda = null;
        const t = tertunda;
        const all = semua;
        tertunda = new Set();
        semua = false;
        for (const [fn, mine] of subs) {
            if (all || [...mine].some((x) => t.has(x))) {
                try {
                    fn();
                } catch {
                    /* one view failing doesn't stop the others */
                }
            }
        }
    }, 300);
}

/** Away for a while: the hub's first frame says what was missed. If it never comes, or on the Worker, fetch all. */
function tersambungLagi() {
    if (pakaiWorker || !isSiteHost(location.hostname)) return jadwalkan("semua");
    if (menungguSalam) clearTimeout(menungguSalam);
    menungguSalam = setTimeout(() => {
        menungguSalam = null;
        jadwalkan("semua");
    }, 3000);
}

function terima(m: { t?: unknown; n?: unknown; e?: unknown; w?: unknown; semua?: unknown }) {
    if (typeof m.n === "number") nomorHub = m.n;
    if (typeof m.e === "string") epochHub = m.e;
    if (m.w === 1) {
        // The hub's greeting: "fetch everything" (a restart, or too long away), what was missed, or nothing.
        if (menungguSalam) clearTimeout(menungguSalam);
        menungguSalam = null;
        if (m.semua === true) jadwalkan("semua");
    }
    if (Array.isArray(m.t)) {
        const ts = m.t.filter((x): x is string => typeof x === "string");
        if (!sudahDigema(ts)) jadwalkan(ts);
    }
}

function sambung() {
    if (soket) return;
    soket = new LiveSocket({
        pingMs: 20_000,
        // 1, 2, 4 ... up to 30 seconds between tries, times 0.5 to 1.5 so that the
        // pages a deploy just closed (1001) do not all come back in the same instant.
        pause: (attempt) => Math.min(30_000, 1000 * 2 ** attempt) * (0.5 + Math.random()),
        address: async (attempt) => {
            pakaiWorker ||= attempt >= 3;
            const { hostname, protocol, host } = location;
            return { url: alamatSiaran(hostname, protocol, host, pakaiWorker, nomorHub, epochHub) };
        },
        onStatus: (s) => {
            terbuka = s === "live";
            hitungStatus();
        },
        onOpen: (again) => again && tersambungLagi(),
        onFrame: (frame) => terima(frame as Parameters<typeof terima>[0]),
    });
    soket.start();
}

function putus() {
    soket?.stop();
    soket = null;
    terbuka = false;
    hitungStatus();
}

/** Catch up now and make sure a live socket exists: reconnect at once if
 *  there is none, and test the one there is. */
function bangun() {
    periksaBatas();
    if (!subs.size) return;
    jadwalkan("semua");
    soket?.wake();
}

/* ------------------------------------------------------------ echo */

/* A write's answer names its topics (`x-siaran`, api/_lib/shared/broadcast.ts), so the
 * tab that made it, and this browser's other tabs, refresh at once without
 * waiting on the relay, and still do when the relay is down.
 * The relay's copy of the same write, arriving a moment later, is then
 * skipped once so the panels don't fetch twice. */
const GEMA_MS = 5000;
const digema = new Map<string, number[]>();

function kunciGema(t: readonly string[]): string {
    return [...new Set(t)].sort().join(",");
}

function catatGema(t: readonly string[]) {
    const k = kunciGema(t);
    digema.set(k, [...(digema.get(k) ?? []), Date.now() + GEMA_MS]);
}

/** True (and forgotten) when this message is the relay's copy of a write
 *  this browser already refreshed for. */
function sudahDigema(t: readonly string[]): boolean {
    const k = kunciGema(t);
    const kini = Date.now();
    const sisa = (digema.get(k) ?? []).filter((x) => x > kini);
    const ada = sisa.length > 0;
    if (ada) sisa.shift();
    if (sisa.length) digema.set(k, sisa);
    else digema.delete(k);
    return ada;
}

function gema(t: string[]) {
    if (!t.length) return;
    catatGema(t);
    jadwalkan(t);
}

if (typeof window !== "undefined" && typeof window.fetch === "function") {
    let kanal: BroadcastChannel | null = null;
    try {
        kanal = new BroadcastChannel("iris-siaran");
        kanal.onmessage = (e) => {
            if (Array.isArray(e.data)) gema(e.data.filter((x): x is string => typeof x === "string"));
        };
    } catch {
        /* no BroadcastChannel: other tabs hear the relay */
    }
    const asli = window.fetch.bind(window);
    window.fetch = async (...args: Parameters<typeof fetch>) => {
        const kirim = Date.now();
        const r = await asli(...args);
        // Every same-site answer tells the server's time (lib/clock.ts).
        if (r.url.startsWith(location.origin)) catatJam(r.headers.get("date"), kirim, Date.now());
        // Closed from ZSH meanwhile (components/shell/SiteNotice.tsx).
        if (r.headers.has("x-iris-tutup")) window.dispatchEvent(new Event("iris-tutup"));
        const h = r.headers.get("x-siaran");
        if (h) {
            const t = h.split(",").filter((x) => /^[a-z]{2,16}$/.test(x));
            gema(t);
            try {
                kanal?.postMessage(t);
            } catch {
                /* closed */
            }
        }
        return r;
    };
}

if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) bangun();
    });
    window.addEventListener("online", bangun);
    // Restored from the back/forward cache: the page is as old as it looks.
    window.addEventListener("pageshow", (e) => {
        if (e.persisted) bangun();
    });
    // A laptop lid closed in a visible tab fires no visibilitychange; a
    // long gap between ticks gives the sleep away.
    let tik = Date.now();
    setInterval(() => {
        const kini = Date.now();
        if (kini - tik > TIDUR_MS && !document.hidden) bangun();
        tik = kini;
    }, 5000);
}

/** Calls `fn` whenever one of `topik` changes anywhere. Returns a stop. */
export function dengar(topik: readonly Topik[], fn: Fn): () => void {
    subs.set(fn, new Set(topik));
    if (tutupNanti) clearTimeout(tutupNanti);
    tutupNanti = null;
    sambung();
    hitungStatus();
    return () => {
        subs.delete(fn);
        if (subs.size || tutupNanti) return;
        // A navigation unmounts every view a moment before the next page
        // mounts its own: the socket waits for them instead of reconnecting.
        tutupNanti = setTimeout(() => {
            tutupNanti = null;
            if (!subs.size) putus();
        }, TUTUP_TUNDA_MS);
    };
}

/** React: refetch on the given topics. `fn` may change every render.
 *  `jarak`: at most one call per this many ms, the last change kept. */
export function useSiaran(topik: readonly Topik[], fn: Fn, enabled = true, jarak = 0): void {
    const ref = useRef(fn);
    ref.current = fn;
    const key = topik.join(",");
    useEffect(() => {
        if (!enabled || !key) return;
        let terakhir = 0;
        let tunda: ReturnType<typeof setTimeout> | null = null;
        const panggil = () => {
            terakhir = Date.now();
            ref.current();
        };
        const lepas = dengar(key.split(",") as Topik[], () => {
            const sisa = terakhir + jarak - Date.now();
            if (sisa <= 0) return panggil();
            if (!tunda)
                tunda = setTimeout(() => {
                    tunda = null;
                    panggil();
                }, sisa);
        });
        return () => {
            lepas();
            if (tunda) clearTimeout(tunda);
        };
    }, [key, enabled, jarak]);
}

/** React: a number that goes up whenever one of `topik` changes. Put it in
 *  a loading effect's dependencies to fetch again on a change. */
export function useSegar(topik: readonly Topik[], enabled = true): number {
    const [n, setN] = useState(0);
    useSiaran(topik, () => setN((x) => x + 1), enabled);
    return n;
}

/* ------------------------------------------------------------ deadlines */

/* What turns over at a known moment rather than on a write (a session's
 * end, a PC's silence limit, a request's expiry) is announced on the page
 * itself at that moment, as if the relay had said it. A second
 * of grace lets the server agree when the views ask again. */
const BATAS_TENGGANG_MS = 1000;

/** Runs the subscribers of `topik` at server time `at`. Returns a cancel. */
function batasPada(at: string | number | Date, topik: readonly Topik[]): () => void {
    const ms = keMs(at);
    if (!Number.isFinite(ms) || !topik.length) return () => {};
    return pada(ms + BATAS_TENGGANG_MS, () => jadwalkan([...topik]));
}

/** React: refetch the views of `topik` when server time reaches `at`. */
export function useBatas(at: string | number | Date | null | undefined, topik: readonly Topik[]): void {
    const ms = keMs(at);
    const key = topik.join(",");
    useEffect(() => {
        if (!Number.isFinite(ms) || !key) return;
        return batasPada(ms, key.split(",") as Topik[]);
    }, [ms, key]);
}

/** React: whether this page's live updates are working right now. */
export function useSiaranStatus(): StatusSiaran {
    // "diam" on the first render, as on the server; the effect brings the
    // real status (a page hydrating after the socket opened would otherwise
    // not match the server's HTML).
    const [s, setS] = useState<StatusSiaran>("diam");
    useEffect(() => {
        setS(status);
        pemantau.add(setS);
        return () => {
            pemantau.delete(setS);
        };
    }, []);
    return s;
}

/** Fetch everything this page shows again, now (the indicator's button). */
export function segarkanSemua(): void {
    bangun();
}
