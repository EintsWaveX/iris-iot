/**
 * The PC's keys and its rhythm: how often the agent reports, and two secrets for two lifetimes.
 *
 * - enrollment token: single-use, 30 minutes. Handed to whoever installs the agent, so it only has to survive one command.
 * - agent key: 32 random bytes, no expiry. What the agent presents on every heartbeat.
 *
 * Both are stored hashed (SHA-256), never in cleartext.
 */
// ===== Imports =====

import { createHash, randomBytes } from "node:crypto";
import { and, eq, lt } from "drizzle-orm";
import { safeEqual } from "../auth.js";
import { getDb } from "../db.js";
import { denyut, server } from "../schema.js";

// ===== Constants =====

const ENROLL_TOKEN_TTL_MIN = 30;

// The server, not the agent, knows whether a practicum session is running
// (a `sesi` row with status "berjalan") -- so the server is what decides the
// pace, rather than the agent guessing from its own local signals. The agent
// only hears about a queued command in a heartbeat reply, so this interval is
// also how long an assistant's button press waits, and the agent sleeps exactly
// what it is told. 5 s while a session runs, a command is queued ("siaga" for
// SIAGA_MENIT, so chained actions answer within seconds), a Tes Tulis room is
// open or its slot's window is on; 10 s the rest of the day and night.
// The database is on this PC and a beat costs a few local queries, so the pace does not
// depend on the hour and a page shows a PC's state within seconds.
export const INTERVAL_AKTIF_SEC = 5;

/** The resting beat: nothing on the lab PC is needed right now, so a page still sees it within seconds. */
export const INTERVAL_IDLE_SEC = 10;

/** Inside a Tes Tulis slot's window: the lab PC stays close, so Cek Judge and the first Submit are quick. */
export const INTERVAL_TES_TULIS_SEC = 5;

/** How long before a Tes Tulis slot starts, and after it ends, its window counts (set-up, Cek Judge, the judge's tail). */
const JENDELA_TES_TULIS_AWAL_MENIT = 30;

const JENDELA_TES_TULIS_AKHIR_MENIT = 30;

/** While a Tes Tulis room is open: a Run or Submit is claimed within seconds, at any hour. */
export const INTERVAL_UJIAN_SEC = 5;

export const INTERVAL_SIAGA_SEC = 5;

export const INTERVAL_TELEMETRI_SEC = 5;

export const MODUL_TELEMETRI_PC: ReadonlySet<number> = new Set([2, 3, 4]);

export const SIAGA_MENIT = 10;

export const TENGGANG_LURING_SEC = 60;

// ===== Functions =====

/**
 * How long a server may stay silent before /servers calls it offline. It
 * has to follow the interval the agent was actually told at its last beat:
 * a flat 60 seconds marked every healthy PC "Luring" for 9 of every 10
 * idle minutes, since outside a session it only reports every 600s. A
 * beat that arrived after the running session started was answered with
 * the fast interval; one in the quiet hours may have had the night one;
 * anything else the idle one.
 */
export function batasLuringDetik(denyutPada: Date | null, sesiMulaiPada: Date | null): number {
    const cepat = denyutPada !== null && sesiMulaiPada !== null && denyutPada >= sesiMulaiPada;
    if (cepat) return INTERVAL_AKTIF_SEC + TENGGANG_LURING_SEC;
    return INTERVAL_IDLE_SEC + TENGGANG_LURING_SEC;
}

/**
 * Is `now` inside a Tes Tulis slot's window (its own start and end, widened by the margins above)?
 * The window follows each slot by itself: nothing is switched on or off by hand.
 */
export function dalamJendelaTesTulis(slots: ReadonlyArray<{ startsAt: Date; endsAt: Date }>, now: number): boolean {
    const awal = JENDELA_TES_TULIS_AWAL_MENIT * 60_000;
    const akhir = JENDELA_TES_TULIS_AKHIR_MENIT * 60_000;
    return slots.some((s) => now >= s.startsAt.getTime() - awal && now <= s.endsAt.getTime() + akhir);
}

export function sha256(value: string): string {
    return createHash("sha256").update(value).digest("hex");
}

/** A short, printable token — typed by hand if the enrollment command's
 *  clipboard doesn't survive an SSH session, so it stays short deliberately. */
export function generateEnrollToken(): string {
    return randomBytes(16).toString("base64url");
}

/** The long-lived agent key. High-entropy random, so hashing with a plain
 *  SHA-256 (rather than a password KDF like scrypt) is correct here, not a
 *  shortcut — there is no low-entropy human input to protect against
 *  brute-forcing offline. */
export function generateAgentKey(): string {
    return randomBytes(32).toString("base64url");
}

export function enrollTokenExpiry(): Date {
    return new Date(Date.now() + ENROLL_TOKEN_TTL_MIN * 60_000);
}

/** Verifies a presented agent key against the stored hash for a server row,
 *  in constant time. Returns the server row if it matches, null otherwise —
 *  never throws, the same contract readSessionCookie() follows. */
export async function verifyAgentKey(
    serverId: number,
    presentedKey: string,
): Promise<typeof server.$inferSelect | null> {
    if (!presentedKey) return null;
    const db = getDb();
    const [row] = await db.select().from(server).where(eq(server.id, serverId)).limit(1);
    if (!row || !row.agenKunciHash) return null;
    return safeEqual(sha256(presentedKey), row.agenKunciHash) ? row : null;
}

/**
 * Consumes an enrollment token atomically: the UPDATE's WHERE clause checks
 * the hash and expiry in the same statement that clears them, so a token
 * cannot be used twice even under a race between two near-simultaneous
 * enrollment attempts — whichever UPDATE's WHERE clause still matches wins,
 * and it wins by clearing the fields the other one needed to match.
 */
export async function consumeEnrollToken(serverId: number, presentedToken: string): Promise<boolean> {
    if (!presentedToken) return false;
    const db = getDb();
    const hash = sha256(presentedToken);

    const [row] = await db.select().from(server).where(eq(server.id, serverId)).limit(1);
    if (!row || !row.daftarTokenHash || !row.daftarTokenExp) return false;
    if (!safeEqual(hash, row.daftarTokenHash)) return false;
    if (row.daftarTokenExp.getTime() < Date.now()) return false;

    const result = await db
        .update(server)
        .set({ daftarTokenHash: null, daftarTokenExp: null, terdaftarPada: new Date() })
        .where(and(eq(server.id, serverId), eq(server.daftarTokenHash, hash)));
    return (result.rowCount ?? 0) > 0;
}

/**
 * Heartbeats accumulate forever unless something prunes them. Rather than a
 * cron job — a second moving part this project has no infrastructure for —
 * this runs probabilistically on write: about one heartbeat in 100 also
 * deletes anything older than 7 days. Losing a heartbeat's-worth of
 * pruning to bad luck is harmless; the next one just deletes a slightly
 * larger backlog.
 */
export async function pruneOldHeartbeatsOccasionally(): Promise<void> {
    if (Math.random() >= 0.01) return;
    const db = getDb();
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60_000);
    await db.delete(denyut).where(lt(denyut.pada, cutoff));
}
