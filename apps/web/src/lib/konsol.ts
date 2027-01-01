/**
 * Konsol PC (Phase 9 Stage 9): the rules and the ticket format, shared by
 * the API (Vercel, Node), the relay (Cloudflare Worker) and the tests. Pure
 * and browser safe: the HMAC uses WebCrypto, which all three have.
 *
 * - Who (2026-10-05): every active Asisten may ask, or ask to join an open
 *   console. The Pencipta, the Inti (Admin tier) and DEV open and join
 *   without an approver; the others of them are told and can ask or reject
 *   (reject cuts it off). Anyone else's request is answered by one of them,
 *   never the asker; a join, also by the console's owner. Inside the room
 *   one person controls at a time (the relay, apps/relay).
 * - Time: a request expires after 10 minutes unanswered; an open console
 *   closes after 10 minutes idle and 60 minutes at most.
 * - Tickets: `base64url(payload).base64url(hmac)`, HMAC-SHA256 over the
 *   first part with KONSOL_RELAY_SECRET. 60 seconds for the browser; the
 *   PC's is longer because it rides the next heartbeat. Each carries a
 *   nonce the relay accepts once, the room (kanal), the server, the person
 *   and the hard end of the console.
 */

import { acakId, bacaTanda, tandaiJson } from "./tanda.js";

export { acakId };

export const KONSOL_TARGET = ["terminal", ":0", ":1"] as const;
export type KonsolTarget = (typeof KONSOL_TARGET)[number];
/** What a new console may open: the terminal and the PC's own screen (what
 *  the HDMI shows). ":1" (a virtual desktop) only names older history rows. */
export const KONSOL_BUKA = ["terminal", ":0"] as const;

export const KONSOL_STATUS = ["diminta", "disetujui", "ditolak", "aktif", "selesai", "kedaluwarsa", "diputus"] as const;
export type KonsolStatus = (typeof KONSOL_STATUS)[number];

/** A request nobody answers runs out after this long. */
export const MINTA_MENIT = 10;
/** No input for this long closes the console (after a 60 s warning). */
export const DIAM_MENIT = 10;
/** The longest a console stays open; ask again after. */
export const BATAS_MENIT = 60;
/** The browser's ticket. */
export const TIKET_WEB_DETIK = 60;
/** The PC's ticket: it waits for the agent's next heartbeat (60 s idle). */
export const TIKET_PC_DETIK = 180;
/** Terminal output kept for Audit. */
export const TRANSKRIP_MAKS = 256 * 1024;

function targetValid(v: unknown): v is KonsolTarget {
    return typeof v === "string" && (KONSOL_TARGET as readonly string[]).includes(v);
}

export function targetBuka(v: unknown): v is (typeof KONSOL_BUKA)[number] {
    return typeof v === "string" && (KONSOL_BUKA as readonly string[]).includes(v);
}

/** Opens and joins without an approver, and answers others: the Pencipta,
 *  the Inti (Admin tier) and DEV. */
export function istimewaKonsol(o: { badges: readonly string[]; tier?: string | null }): boolean {
    return o.badges.includes("dev") || o.badges.includes("pencipta") || o.tier === "admin";
}

/** May ask for a console, or to join one: every active Asisten. */
export function bolehKonsol(o: { status?: string | null }): boolean {
    return (o.status ?? "aktif") === "aktif";
}

export function bolehSetujui(
    penyetuju: { nim: string; badges: readonly string[]; tier?: string | null },
    peminta: { nim: string },
): boolean {
    return istimewaKonsol(penyetuju) && penyetuju.nim !== peminta.nim;
}

interface KonsolBaris {
    status: KonsolStatus;
    dimintaPada: Date | string;
    mulai?: Date | string | null;
    disetujuiPada?: Date | string | null;
}

const ms = (d: Date | string) => (typeof d === "string" ? new Date(d) : d).getTime();

/** The status once time is counted: an unanswered request expires, an open
 *  console past its 60 minutes is over. Rows are updated lazily with this. */
export function statusEfektif(r: KonsolBaris, now = Date.now()): KonsolStatus {
    if (r.status === "diminta" && now - ms(r.dimintaPada) > MINTA_MENIT * 60_000) return "kedaluwarsa";
    const awal = r.mulai ?? r.disetujuiPada;
    if ((r.status === "disetujui" || r.status === "aktif") && awal) {
        if (now - ms(awal) > BATAS_MENIT * 60_000) return "selesai";
    }
    // Approved but never opened within the request window runs out too.
    if (r.status === "disetujui" && !r.mulai && r.disetujuiPada) {
        if (now - ms(r.disetujuiPada) > MINTA_MENIT * 60_000) return "kedaluwarsa";
    }
    return r.status;
}

/** Seconds left of an open console (null when it hasn't started). */
export function sisaDetikKonsol(r: KonsolBaris, now = Date.now()): number | null {
    const awal = r.mulai ?? r.disetujuiPada;
    if (!awal) return null;
    return Math.max(0, Math.round((ms(awal) + BATAS_MENIT * 60_000 - now) / 1000));
}

/* ----------------------------------------------------------- tickets */

export interface Tiket {
    v: 1;
    /** Which end: the browser or the PC. */
    p: "web" | "pc";
    /** The relay room. */
    k: string;
    /** server.id */
    s: number;
    /** The person (web) or "" (pc). */
    u: string;
    /** Their name and code, for the others in the room (web). */
    nm?: string;
    /** The person who asked for the console (web): control comes back to
     *  them when the controller leaves. */
    pk?: boolean;
    t: KonsolTarget;
    /** Ticket expiry, unix seconds. */
    exp: number;
    /** The console's hard end, unix seconds. */
    end: number;
    /** Single use. */
    n: string;
}

export async function tandaTiket(t: Tiket, secret: string): Promise<string> {
    return tandaiJson(t, secret);
}

type CekTiket = { ok: true; tiket: Tiket } | { ok: false; kode: "format" | "tanda" | "kedaluwarsa" | "peran" };

/** Checks the signature, the end it is for and the expiry. Single use is
 *  the relay's job (it keeps the nonces it has seen). */
export async function cekTiket(
    token: string,
    secret: string,
    peran: Tiket["p"],
    nowSec = Math.floor(Date.now() / 1000),
): Promise<CekTiket> {
    const baca = await bacaTanda(token, secret);
    if (!baca.ok) return baca;
    const t = baca.isi as Tiket;
    if (
        t?.v !== 1 ||
        typeof t.k !== "string" ||
        !/^[A-Za-z0-9_-]{16,64}$/.test(t.k) ||
        typeof t.n !== "string" ||
        t.n.length < 16 ||
        !targetValid(t.t) ||
        typeof t.exp !== "number" ||
        typeof t.end !== "number"
    )
        return { ok: false, kode: "format" };
    if (t.p !== peran) return { ok: false, kode: "peran" };
    if (nowSec > t.exp || nowSec > t.end) return { ok: false, kode: "kedaluwarsa" };
    return { ok: true, tiket: t };
}
