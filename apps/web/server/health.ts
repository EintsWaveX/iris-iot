/**
 * The last 24 hours of this server, one point every five minutes: processor, memory, how fast it answers and how many
 * answers failed. The leading worker writes them to one small file in ZSH's folder, so any worker can show them
 * (components/zsh/Kesehatan.tsx) and a restart loses nothing.
 */

// ===== Imports =====
import { readFile, rename, writeFile } from "node:fs/promises";
import { cpus, freemem, loadavg, totalmem } from "node:os";
import { join } from "node:path";
import { EVERY_MS, POINTS, type HealthPoint } from "../src/lib/health.js";
import { persentil, TEPI_MS, type Mentah } from "./metrik.js";

// ===== Types =====
/** Everything answered so far, all workers and routes together. */
interface Totals {
    buckets: number[];
    errors: number;
}

// ===== Constants =====
/** Asked by every open page or by a monitor and always fast: they would hide a slow site. */
const NOT_COUNTED = ["GET /api/site", "GET /api/sehat"];
export const healthFile = () => join(process.env.ZSH_DIR || "/var/lib/iris-web/zsh", "health.json");

// ===== Helpers =====
export function totals(workers: readonly Mentah[]): Totals {
    const sum: Totals = { buckets: TEPI_MS.map(() => 0), errors: 0 };
    for (const [route, e] of workers.flatMap((w) => w.rute)) {
        if (NOT_COUNTED.includes(route)) continue;
        e.tepi.forEach((n, i) => (sum.buckets[i] += n));
        sum.errors += e.galat;
    }
    return sum;
}

/** What happened between two readings. shortcut: a worker that restarted in between takes its first minutes with it. */
export function between(before: Totals, after: Totals): Pick<HealthPoint, "p95" | "errors"> {
    const buckets = after.buckets.map((n, i) => Math.max(0, n - before.buckets[i]));
    const p95 = persentil(buckets, 95);
    return {
        // -1: slower than the last edge, five seconds.
        p95: buckets.some((n) => n > 0) ? (p95 < 0 ? 5000 : p95) : null,
        errors: Math.max(0, after.errors - before.errors),
    };
}

export const readHealth = async (): Promise<HealthPoint[]> => {
    try {
        return JSON.parse(await readFile(healthFile(), "utf8")) as HealthPoint[];
    } catch {
        return [];
    }
};

/** Starts taking points; returns how to stop. Without ZSH's folder nothing is kept. */
export function recordHealth(ask: () => Promise<Mentah[]>, everyMs = EVERY_MS): () => void {
    let before: Totals | null = null;
    const take = async () => {
        const after = totals(await ask());
        if (before) {
            const point: HealthPoint = {
                t: Date.now(),
                cpu: Math.round((loadavg()[1] / cpus().length) * 100),
                ram: Math.round((1 - freemem() / totalmem()) * 100),
                ...between(before, after),
            };
            const file = healthFile();
            const points = [...(await readHealth()), point].filter((p) => p.t > point.t - POINTS * EVERY_MS);
            await writeFile(`${file}.tmp`, JSON.stringify(points.slice(-POINTS)));
            await rename(`${file}.tmp`, file);
        }
        before = after;
    };
    const run = () => void take().catch((e) => console.warn("[health] no point kept:", (e as Error).message));
    run();
    const timer = setInterval(run, everyMs);
    timer.unref();
    return () => clearInterval(timer);
}
