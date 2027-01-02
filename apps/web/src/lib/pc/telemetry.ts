/**
 * The practicum kits' telemetry in the PC's heartbeat: checked, saved, and pruned.
 */
// ===== Imports =====

import { lt, sql } from "drizzle-orm";
import { getDb } from "../db.js";
import { KELOMPOK_MAKS } from "../schedule/timetable.js";
import { telemetriLog, telemetriTerkini } from "../schema.js";
import { MODUL_TELEMETRI_PC } from "./registry.js";

// ===== Types =====

/**
 * One row of real telemetry the agent observed for a
 * single group in a single module -- Module 2's journalctl parse, Module
 * 3's mosquitto_sub read, or Module 4's own /telemetri.json. `tx`/`rx` are
 * "HH:MM:SS:MS" strings copied verbatim from whatever the source already
 * prints, never computed here.
 */
interface TelemetriMasuk {
    modul: number;
    kelompokNomor: number;
    seq: number;
    tx?: string | null;
    rx?: string | null;
    delayMs?: number | null;
    rssi?: number | null;
    snr?: number | null;
    /** The reading's own values (see telemetriLog.nilai). */
    nilai?: Record<string, unknown> | null;
    // When the reading was collected (ISO), stamped by the agent's kumpulkan_telemetri(). Optional: a missing
    // value just means telemetriLog.diukurPada stays null for that row rather
    // than the whole heartbeat being rejected.
    diukurPada?: string;
}

/** A stored reading, as the Live room reads it (GET /api/session/telemetry) */
interface TelemetriTersimpan {
    id: number;
    modul: number;
    kelompokNomor: number;
    seq: number;
    tx: string | null;
    rx: string | null;
    delayMs: number | null;
    rssi: number | null;
    snr: number | null;
    nilai: Record<string, number> | null;
    diperbaruiPada: Date;
}

// ===== Constants =====

const TELEMETRI_MODUL_VALID = MODUL_TELEMETRI_PC; // never Module 1: its rows come from the group PC

// Five groups at one reading every 2 s make about 40 rows per 15 s beat. The agent sends its queue in slices of
// this size (agent.py TELEMETRI_MAX_PER_DENYUT).
export const TELEMETRI_MAX_PER_DENYUT = 300;

const MAX_GRUP_ID = KELOMPOK_MAKS; // Up to ten groups per session

// ===== Functions =====

// tx/rx are copied verbatim from the source ("HH:MM:SS:MS" in every module
// today); only the length is bounded.
const tsOrNull = (v: unknown) => (typeof v === "string" && v.length <= 24 ? v : null);

const intOrNull = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : null);

const numOrNull = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Up to 8 finite numbers under short known-shape keys; anything else is
 *  dropped (the heartbeat is untrusted input). Null when nothing is left. */
export function nilaiOrNull(v: unknown): Record<string, number> | null {
    if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
    const out: Record<string, number> = {};
    for (const [k, x] of Object.entries(v).slice(0, 8)) {
        if (/^[a-zA-Z]{1,16}$/.test(k) && typeof x === "number" && Number.isFinite(x)) out[k] = x;
    }
    return Object.keys(out).length ? out : null;
}

function telemetriValid(value: unknown): value is TelemetriMasuk {
    if (typeof value !== "object" || value === null) return false;
    const v = value as Record<string, unknown>;
    return (
        typeof v.modul === "number" &&
        TELEMETRI_MODUL_VALID.has(v.modul) &&
        typeof v.kelompokNomor === "number" &&
        Number.isInteger(v.kelompokNomor) &&
        v.kelompokNomor >= 1 &&
        v.kelompokNomor <= MAX_GRUP_ID &&
        typeof v.seq === "number" &&
        Number.isInteger(v.seq) &&
        (v.diukurPada === undefined || (typeof v.diukurPada === "string" && !Number.isNaN(Date.parse(v.diukurPada))))
    );
}

/**
 * Appends every row to telemetriLog (history, and what the live views read)
 * in one insert, and upserts each group's newest row into telemetriTerkini.
 * `masuk` is untrusted heartbeat input -- anything not shaped like
 * TelemetriMasuk, or beyond the first TELEMETRI_MAX_PER_DENYUT entries, is
 * silently dropped rather than rejecting the whole heartbeat over it.
 */
export function telemetriBaris(masuk: unknown) {
    if (!Array.isArray(masuk)) return [];
    return masuk
        .slice(0, TELEMETRI_MAX_PER_DENYUT)
        .filter(telemetriValid)
        .map((item) => ({
            modul: item.modul,
            kelompokNomor: item.kelompokNomor,
            seq: item.seq,
            tx: tsOrNull(item.tx),
            rx: tsOrNull(item.rx),
            delayMs: intOrNull(item.delayMs),
            rssi: intOrNull(item.rssi),
            snr: numOrNull(item.snr),
            nilai: nilaiOrNull(item.nilai),
            diukurPada: item.diukurPada ? new Date(item.diukurPada) : null,
        }));
}

export async function rekamTelemetri(
    serverId: number,
    /** The session of each reading's group: several may run (src/lib/session/parallel.ts). */
    sesiUntuk: (kelompokNomor: number) => number | null,
    masuk: unknown,
): Promise<TelemetriTersimpan[]> {
    const rows = telemetriBaris(masuk);
    if (!rows.length) return [];
    const db = getDb();

    const disimpan = await db
        .insert(telemetriLog)
        .values(rows.map((r) => ({ sesiId: sesiUntuk(r.kelompokNomor), serverId, ...r })))
        .returning({
            id: telemetriLog.id,
            modul: telemetriLog.modul,
            kelompokNomor: telemetriLog.kelompokNomor,
            seq: telemetriLog.seq,
            tx: telemetriLog.tx,
            rx: telemetriLog.rx,
            delayMs: telemetriLog.delayMs,
            rssi: telemetriLog.rssi,
            snr: telemetriLog.snr,
            nilai: telemetriLog.nilai,
            diperbaruiPada: telemetriLog.dicatatPada,
        });

    // The queue arrives oldest first, so the last row per group is its newest.
    // One statement for every group (each conflict target appears once).
    const terbaru = new Map<string, (typeof rows)[number]>();
    for (const r of rows) terbaru.set(`${r.modul}:${r.kelompokNomor}`, r);
    await db
        .insert(telemetriTerkini)
        .values([...terbaru.values()].map(({ diukurPada: _, ...row }) => ({ serverId, ...row })))
        .onConflictDoUpdate({
            target: [telemetriTerkini.serverId, telemetriTerkini.modul, telemetriTerkini.kelompokNomor],
            set: {
                seq: sql`excluded.seq`,
                tx: sql`excluded.tx`,
                rx: sql`excluded.rx`,
                delayMs: sql`excluded.delay_ms`,
                rssi: sql`excluded.rssi`,
                snr: sql`excluded.snr`,
                nilai: sql`excluded.nilai`,
                diperbaruiPada: sql`now()`,
            },
        });
    return disimpan;
}

/** Same probabilistic-prune pattern as pruneOldHeartbeatsOccasionally(). */
export async function pruneOldTelemetryOccasionally(): Promise<void> {
    if (Math.random() >= 0.01) return;
    const db = getDb();
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60_000);
    await db.delete(telemetriLog).where(lt(telemetriLog.dicatatPada, cutoff));
}
