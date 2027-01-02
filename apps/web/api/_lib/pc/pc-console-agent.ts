/**
 * The console in the PC's heartbeat: the agent reports `konsol: [{kanal, status, ...}]` from the PC bridge (mulai when the PC
 * joined the relay, selesai with the transcript).
 */
// ===== Imports =====

import { and, eq, inArray } from "drizzle-orm";
import { writeAudit } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { TRANSKRIP_MAKS } from "../../../src/lib/pc/pc-console.js";
import { konsolPc } from "../../../src/lib/schema.js";
import { teks } from "./pc-console-actions.js";
import { TERBUKA } from "./pc-console.js";

// ===== Types =====

interface LaporanKonsol {
    kanal: string;
    status: "mulai" | "selesai";
    bytes?: number;
    transkrip?: string;
    alasan?: string;
}

// ===== Functions =====

function laporanValid(v: unknown): v is LaporanKonsol {
    if (typeof v !== "object" || v === null) return false;
    const o = v as Record<string, unknown>;
    return (
        typeof o.kanal === "string" &&
        /^[A-Za-z0-9_-]{16,64}$/.test(o.kanal) &&
        (o.status === "mulai" || o.status === "selesai")
    );
}

/** The agent's `konsol` field: the bridge joined, or it ended (with the
 *  transcript). Only rows of this server are touched. */
export async function terimaLaporanKonsol(serverId: number, raw: unknown): Promise<void> {
    if (!Array.isArray(raw)) return;
    const db = getDb();
    for (const item of raw.slice(0, 5)) {
        if (!laporanValid(item)) continue;
        const [r] = await db
            .select()
            .from(konsolPc)
            .where(and(eq(konsolPc.kanal, item.kanal), eq(konsolPc.serverId, serverId)))
            .limit(1);
        if (!r) continue;
        if (item.status === "mulai") {
            if (r.status === "disetujui")
                await db
                    .update(konsolPc)
                    .set({ status: "aktif", mulai: r.mulai ?? new Date() })
                    .where(eq(konsolPc.id, r.id));
            continue;
        }
        const transkrip = typeof item.transkrip === "string" ? item.transkrip.slice(-TRANSKRIP_MAKS) : null;
        const bytes = Number.isFinite(item.bytes) ? Math.max(0, Math.round(item.bytes as number)) : null;
        const tetap = r.status === "diputus" || r.status === "ditolak";
        await db
            .update(konsolPc)
            .set({
                ...(tetap
                    ? {}
                    : {
                          status: "selesai" as const,
                          alasanSelesai: r.alasanSelesai ?? teks(item.alasan, 60),
                      }),
                selesai: r.selesai ?? new Date(),
                transkrip,
                transkripBytes: bytes,
            })
            .where(eq(konsolPc.id, r.id));
        await writeAudit(r.nim, "konsol_selesai", {
            id: r.id,
            serverId,
            target: r.target,
            alasan: teks(item.alasan, 60),
            bytes,
            transkrip: transkrip?.slice(-64 * 1024) ?? null,
        });
    }
}

/** A request, an approved or an open console on this PC keeps the agent
 *  on the fast beat: "Open" doesn't wait for the idle minute, and the
 *  bridge's end-of-console report lands within seconds. */
export async function konsolSiaga(serverId: number): Promise<boolean> {
    const rows = await getDb()
        .select({ id: konsolPc.id })
        .from(konsolPc)
        .where(and(eq(konsolPc.serverId, serverId), inArray(konsolPc.status, TERBUKA)))
        .limit(1);
    return rows.length > 0;
}
