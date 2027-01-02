/**
 * The PC's command queue: which commands exist, adding one, handing them to a heartbeat, and dropping the stale ones.
 */
// ===== Imports =====

import { and, eq, gt, isNotNull, lt, sql } from "drizzle-orm";
import { getDb } from "../db.js";
import { perintah, server } from "../schema.js";
import { SIAGA_MENIT } from "./registry.js";
import {
    CATATAN_AGEN_DIAM,
    CATATAN_TIDAK_DIAMBIL,
    LAYANAN_URUT,
    PERINTAH_MENUNGGU_KEDALUWARSA_MENIT,
    PERINTAH_TERKIRIM_KEDALUWARSA_MENIT,
} from "./server-facts.js";

// ===== Types =====

type AksiPerintah = (typeof AKSI_PERINTAH)[number];

type LayananDikenal = (typeof LAYANAN_DIKENAL)[number];

// ===== Constants =====

/**
 * The fixed set of actions an agent will ever run, validated here (before a
 * command is even queued) AND independently by the agent itself before it
 * maps one to an argv list. Neither side trusts the other to have been the
 * only thing enforcing this — see agent/commands.py's mirror of this list.
 */
export const AKSI_PERINTAH = [
    "layanan.mulai",
    "layanan.henti",
    "layanan.mulai_ulang",
    "ap.nyala",
    "ap.mati",
    "jam.selaraskan",
    // The expert diagnostics layer. Read-only on the PC (no service is
    // started/stopped/restarted by any of these), routed through the agent's
    // existing whitelisted-argv command channel rather than a new one, and
    // whitelisted again on the agent side (commands.py/diagnostics.py) --
    // same "neither side trusts the other" rule as every other action here.
    "diag.ringkas",
    "diag.log",
    "diag.jaringan",
    "diag.dmesg",
    // The Ready check (opi_preflight.sh --json behind iris-diag
    // siap). Read-only like the rest; its one argument, `modul`, is checked
    // by modulSiapValid() here and by SIAP_MODUL in commands.py.
    "diag.siap",
    // The Full view (rinci.py on the PC, JSON), the system
    // journal (unit and level from fixed lists, journalArgValid), and a
    // request for a fresh infoSistem on the next beat. All read only.
    "diag.rinci",
    "diag.journal",
    "info.segarkan",
    // Konsol PC. Only ever queued by konsol_tiket after an
    // approval (action.ts refuses it from "kirim"); the agent checks the
    // relay origin and the target against its own fixed config.
    "konsol.buka",
    // The Updates card's buttons. pembaruan.bundel's one argument
    // (the published bundle's sha256) is filled in by the API, never taken
    // from the page; the PC installs only a bundle signed by CI. Both are
    // refused while a session runs.
    "pembaruan.bundel",
    "pembaruan.apt",
    // Agent protocol 5: where IRIS_IOT comes from, a router on
    // the PC's LAN port (kabel) or the PC's own radio (wifi). One argument,
    // `sumber`, from AP_SUMBER; the PC refuses it while the hotspot is on.
    "ap.sumber",
] as const;

/**
 * The systemd unit name `diag.log` reads, e.g. "iris-agent" or
 * "mosquitto" -- deliberately NOT restricted to LAYANAN_DIKENAL's three
 * practicum services, since the whole point of a log viewer in the expert
 * layer is to look at units the ordinary layanan.* controls never touch
 * (hostapd, chronyd, the agent itself). Still bounded: subprocess.run on
 * the agent side runs this as one argv element under shell=False, so there
 * is no shell-injection surface either way, but a short allowlist pattern
 * still keeps the argument to something that could plausibly be a real
 * systemd unit name rather than an arbitrary string landing in a log.
 */
const UNIT_DIAG_RE = /^[A-Za-z0-9@_.-]{1,64}$/;

export const LAYANAN_DIKENAL = LAYANAN_URUT;

// ===== Functions =====

export function aksiValid(value: unknown): value is AksiPerintah {
    return typeof value === "string" && (AKSI_PERINTAH as readonly string[]).includes(value);
}

export function unitDiagValid(value: unknown): value is string {
    return typeof value === "string" && UNIT_DIAG_RE.test(value);
}

/**
 * Auto-queues a whitelisted command for "the" PC, so starting or
 * ending a Module 4 session can turn its hotspot on/off without an
 * assistant ever visiting /servers or touching SSH -- the same delivery path
 * (perintah row, picked up on the agent's next heartbeat) the manual button
 * already uses.
 *
 * Deliberately declines rather than guesses when zero or more than one
 * enrolled server exists: the registry supports several servers, and queuing
 * "turn on the hotspot" at the wrong PC -- or at every PC -- would be worse
 * than not automating it at all. In either case the assistant still has the
 * manual /servers button as a fallback, so returning false here never blocks
 * the session itself from starting or ending.
 */
export async function queueSoloServerCommand(
    aksi: AksiPerintah,
    dimintaOleh: string,
    argumen?: Record<string, string>,
): Promise<boolean> {
    const db = getDb();
    const enrolled = await db.select({ id: server.id }).from(server).where(isNotNull(server.agenKunciHash));

    if (enrolled.length !== 1) return false;

    await db.insert(perintah).values({ serverId: enrolled[0].id, aksi, dimintaOleh, ...(argumen ? { argumen } : {}) });
    return true;
}

export function layananValid(value: unknown): value is LayananDikenal {
    return typeof value === "string" && (LAYANAN_DIKENAL as readonly string[]).includes(value);
}

/**
 * Claims every `menunggu` command queued for this server as `terkirim`, in one statement. A SELECT followed by an
 * UPDATE would lose a command queued between the two: marked as sent, never handed out.
 */
export async function claimPerintahMenunggu(
    serverId: number,
): Promise<Array<{ id: number; aksi: string; argumen: Record<string, string> | null }>> {
    const db = getDb();
    return db
        .update(perintah)
        .set({ status: "terkirim", terkirimPada: sql`now()` })
        .where(and(eq(perintah.serverId, serverId), eq(perintah.status, "menunggu")))
        .returning({ id: perintah.id, aksi: perintah.aksi, argumen: perintah.argumen });
}

/**
 * True when an assistant queued a command for this server within the last
 * SIAGA_MENIT -- the heartbeat then answers at the fast "siaga" pace so a
 * follow-up press is picked up in seconds instead of a full idle interval.
 */
export async function adaPerintahBaru(serverId: number): Promise<boolean> {
    const db = getDb();
    const sejak = new Date(Date.now() - SIAGA_MENIT * 60_000);
    const rows = await db
        .select({ id: perintah.id })
        .from(perintah)
        .where(and(eq(perintah.serverId, serverId), gt(perintah.dimintaPada, sejak)))
        .limit(1);
    return rows.length > 0;
}

/**
 * Expires commands that were claimed but never reported back on
 * (`terkirim` for more than 5 minutes -- an agent that crashed, lost its
 * network, or was killed mid-command) and commands that were never claimed
 * at all (`menunggu` for more than 30 minutes -- queued for a PC that
 * never checked in again). Runs across every server on every heartbeat,
 * not scoped to the one reporting in -- an assistant watching server B's
 * command log should see server A's stuck command expire without needing
 * to wait for server A itself to come back and report on it.
 */
export async function sweepPerintahKedaluwarsa(): Promise<void> {
    const db = getDb();
    const terkirimCutoff = new Date(Date.now() - PERINTAH_TERKIRIM_KEDALUWARSA_MENIT * 60_000);
    const menungguCutoff = new Date(Date.now() - PERINTAH_MENUNGGU_KEDALUWARSA_MENIT * 60_000);

    await db
        .update(perintah)
        .set({ status: "kedaluwarsa", keluaran: CATATAN_AGEN_DIAM })
        .where(
            and(
                eq(perintah.status, "terkirim"),
                isNotNull(perintah.terkirimPada),
                lt(perintah.terkirimPada, terkirimCutoff),
            ),
        );
    await db
        .update(perintah)
        .set({ status: "kedaluwarsa", keluaran: CATATAN_TIDAK_DIAMBIL })
        .where(and(eq(perintah.status, "menunggu"), lt(perintah.dimintaPada, menungguCutoff)));
}
