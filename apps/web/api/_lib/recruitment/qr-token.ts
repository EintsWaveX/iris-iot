/**
 * The attendance QR's token. Stateless: an HMAC over the event and the period, keyed by REC_QR_SECRET (or, when that is not
 * set, a key derived from SESSION_SECRET), so a stale token fails on its own.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { CODE_ALPHABET, CODE_LENGTH } from "../../../src/lib/recruitment/qr.js";

function kunci(): Buffer {
    const khusus = process.env.REC_QR_SECRET;
    if (khusus && khusus.length >= 32) return Buffer.from(khusus);
    const sesi = process.env.SESSION_SECRET;
    if (!sesi || sesi.length < 32) throw new Error("REC_QR_SECRET or SESSION_SECRET must be set");
    // The same secret never signs two kinds of thing: this key is derived for the QR alone.
    return createHmac("sha256", sesi).update("rec-qr-v1").digest();
}

const mac = (k: Buffer, label: string, eventId: number, period: number) =>
    createHmac("sha256", k).update(`${label}|${eventId}|${period}`).digest();

/** The signed token the QR carries: event, period and a MAC. */
export function buatToken(eventId: number, period: number, k: Buffer = kunci()): string {
    return `${eventId}.${period}.${mac(k, "qr", eventId, period).subarray(0, 12).toString("base64url")}`;
}

/** The event and period inside a genuine token, or null for anything else. */
export function bacaToken(token: unknown, k: Buffer = kunci()): { eventId: number; period: number } | null {
    if (typeof token !== "string" || token.length > 80) return null;
    const [e, p, m] = token.split(".");
    const eventId = Number(e);
    const period = Number(p);
    if (!Number.isInteger(eventId) || !Number.isInteger(period) || !m) return null;
    const benar = mac(k, "qr", eventId, period).subarray(0, 12).toString("base64url");
    const a = Buffer.from(m);
    const b = Buffer.from(benar);
    return a.length === b.length && timingSafeEqual(a, b) ? { eventId, period } : null;
}

/** The 6 character code for one event and period, for a phone that cannot scan. */
export function kodeKetik(eventId: number, period: number, k: Buffer = kunci()): string {
    const d = mac(k, "code", eventId, period);
    let out = "";
    for (let i = 0; i < CODE_LENGTH; i++) out += CODE_ALPHABET[d[i] % CODE_ALPHABET.length];
    return out;
}

/** What a person typed, tidied: upper case, no spaces or dashes. */
export const rapikanKode = (v: unknown): string => (typeof v === "string" ? v.toUpperCase().replace(/[\s-]/g, "") : "");
