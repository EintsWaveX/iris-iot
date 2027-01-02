/**
 * The PC's history for its page: reboots, gaps, availability and the services' timeline.
 */
// ===== Imports =====

import { jamSepi } from "../session/start-rules.js";
import { INTERVAL_IDLE_SEC, TENGGANG_LURING_SEC } from "./registry.js";

// ===== Types =====

type RentangRiwayat = keyof typeof RENTANG_DETIK;

interface RebootEvent {
    pada: string;
}

export interface GapEvent {
    dari: string;
    sampai: string;
    detik: number;
}

export interface LayananTimelineEntry {
    layanan: string;
    status: string;
    dari: string;
    sampai: string;
}

// ===== Constants =====

// Server centre "Ringkasan" history -- downsampling, reboot/gap
// detection and availability, all pure functions over already-fetched rows
// so they are unit-testable without a database (the API route itself only
// wires them to a `denyut` query, see api/server/[id].ts's handleRiwayat).

export const RENTANG_DETIK = { "1h": 3600, "24h": 86400, "7d": 7 * 86400 } as const;

export const RIWAYAT_MAX_POINTS = 300;

/**
 * A gap between two consecutive heartbeats longer than `ambangDetik`. This
 * deliberately uses one fixed threshold for a whole history query rather
 * than batasLuringDetik()'s own per-heartbeat "was a session running"
 * logic (which needs to know each point's *next* heartbeat's own session
 * context to be exact) -- INTERVAL_IDLE_SEC plus its tolerance covers the
 * common case (a PC silent for a full idle-cadence miss really is offline)
 * and errs toward under- rather than over-reporting gaps during a session,
 * where the faster cadence would otherwise flag normal idle-to-idle beats.
 */
export const GAP_AMBANG_DETIK = INTERVAL_IDLE_SEC + TENGGANG_LURING_SEC;

/** Heartbeats stored before this moment came every 10 minutes in the quiet hours, so a longer gap is normal there. */
const MALAM_LAMA_SAMPAI = Date.parse("2026-11-15T06:00:00Z");

const INTERVAL_MALAM_LAMA_SEC = 600;

// ===== Functions =====

export function rentangValid(value: unknown): value is RentangRiwayat {
    return value === "1h" || value === "24h" || value === "7d";
}

/** Evenly-spaced pick, not an average -- a spike in CPU or temperature stays
 *  visible on the chart instead of being smoothed away by a mean over the
 *  bucket, which matters more here than a perfectly uniform sample rate. */
export function downsample<T>(rows: readonly T[], maxPoints: number): T[] {
    if (rows.length <= maxPoints || maxPoints <= 0) return rows.slice();
    const step = rows.length / maxPoints;
    const out: T[] = [];
    for (let i = 0; i < maxPoints; i++) out.push(rows[Math.floor(i * step)]);
    return out;
}

/** A reboot shows up as this heartbeat's uptimeSec being LOWER than the
 *  previous one's -- uptime only ever counts up between two heartbeats of
 *  the same boot. Rows must already be ordered oldest-first. */
export function detectReboots(rows: ReadonlyArray<{ pada: string; uptimeSec: number | null }>): RebootEvent[] {
    const out: RebootEvent[] = [];
    for (let i = 1; i < rows.length; i++) {
        const prev = rows[i - 1].uptimeSec;
        const cur = rows[i].uptimeSec;
        if (prev !== null && cur !== null && cur < prev) out.push({ pada: rows[i].pada });
    }
    return out;
}

/** The threshold for a silence starting at `dari`: history from before the change keeps the night allowance,
 *  so an old night's 10-minute beat is not shown as an outage. */
function ambangSejak(dari: string | Date, ambangDetik: number): number {
    const t = new Date(dari);
    return t.getTime() < MALAM_LAMA_SAMPAI && jamSepi(t)
        ? Math.max(ambangDetik, INTERVAL_MALAM_LAMA_SEC + TENGGANG_LURING_SEC)
        : ambangDetik;
}

/** The gap between two consecutive heartbeats, or null when it is short enough to be normal. */
export function gapAntara(dari: string, sampai: string, ambangDetik: number = GAP_AMBANG_DETIK): GapEvent | null {
    const detik = (new Date(sampai).getTime() - new Date(dari).getTime()) / 1000;
    return detik > ambangSejak(dari, ambangDetik) ? { dari, sampai, detik: Math.round(detik) } : null;
}

export function detectGaps(rows: ReadonlyArray<{ pada: string }>, ambangDetik: number = GAP_AMBANG_DETIK): GapEvent[] {
    const out: GapEvent[] = [];
    for (let i = 1; i < rows.length; i++) {
        const g = gapAntara(rows[i - 1].pada, rows[i].pada, ambangDetik);
        if (g) out.push(g);
    }
    return out;
}

/** Availability % over [rentangMulai, rentangAkhir]: the whole window minus
 *  every gap found within it, minus a leading gap (server registered but
 *  silent since the window started) and a trailing one (silent since the
 *  last heartbeat), rounded to one decimal. An empty row set is 0%, not
 *  100% -- "no data" must never read as "everything was fine". */
export function hitungKetersediaan(
    rows: ReadonlyArray<{ pada: string }>,
    rentangMulai: Date,
    rentangAkhir: Date,
    ambangDetik: number = GAP_AMBANG_DETIK,
): number {
    return ketersediaanDari(
        detectGaps(rows, ambangDetik),
        rows.length ? rows[0].pada : null,
        rows.length ? rows[rows.length - 1].pada : null,
        rentangMulai,
        rentangAkhir,
        ambangDetik,
    );
}

/** The same figure from what a query can hand over without the rows: the gaps already found and the first and
 *  last heartbeat's time (null for both when there was no heartbeat in the window). */
export function ketersediaanDari(
    gaps: ReadonlyArray<GapEvent>,
    pertama: string | null,
    terakhir: string | null,
    rentangMulai: Date,
    rentangAkhir: Date,
    ambangDetik: number = GAP_AMBANG_DETIK,
): number {
    const totalDetik = (rentangAkhir.getTime() - rentangMulai.getTime()) / 1000;
    if (totalDetik <= 0) return 100;
    if (pertama === null || terakhir === null) return 0;

    const gapDetik = gaps.reduce((sum, g) => sum + g.detik, 0);
    const depanDetik = (new Date(pertama).getTime() - rentangMulai.getTime()) / 1000;
    const belakangDetik = (rentangAkhir.getTime() - new Date(terakhir).getTime()) / 1000;
    const tepiHilang =
        (depanDetik > ambangSejak(rentangMulai, ambangDetik) ? depanDetik : 0) +
        (belakangDetik > ambangSejak(terakhir, ambangDetik) ? belakangDetik : 0);

    const tersedia = Math.max(0, totalDetik - gapDetik - tepiHilang);
    return Math.round((tersedia / totalDetik) * 1000) / 10;
}

/** One entry per (service, unbroken run of the same status), built from
 *  each heartbeat's `layanan` snapshot rather than stored separately --
 *  there is no dedicated status-change log, so this reconstructs one from
 *  denyut's own history. */
export function bangunTimelineLayanan(
    rows: ReadonlyArray<{ pada: string; layanan: Record<string, string> | null }>,
): LayananTimelineEntry[] {
    const out: LayananTimelineEntry[] = [];
    const current = new Map<string, { status: string; dari: string }>();

    for (const row of rows) {
        for (const [nama, status] of Object.entries(row.layanan ?? {})) {
            const c = current.get(nama);
            if (!c) {
                current.set(nama, { status, dari: row.pada });
            } else if (c.status !== status) {
                out.push({ layanan: nama, status: c.status, dari: c.dari, sampai: row.pada });
                current.set(nama, { status, dari: row.pada });
            }
        }
    }
    const akhir = rows[rows.length - 1]?.pada;
    if (akhir) {
        for (const [nama, c] of current) {
            out.push({ layanan: nama, status: c.status, dari: c.dari, sampai: akhir });
        }
    }
    return out;
}
