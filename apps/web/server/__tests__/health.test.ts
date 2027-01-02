import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EVERY_MS, POINTS } from "../../src/lib/health";
import { between, healthFile, readHealth, recordHealth, totals } from "../health";
import { TEPI_MS, type Mentah } from "../metrik";

/** One worker that answered `n` requests in the bucket up to `ms`, `galat` of them with an error. */
const worker = (route: string, n: number, ms: number, galat = 0) =>
    ({ rute: [[route, { galat, tepi: TEPI_MS.map((t) => (t === ms ? n : 0)) }]] }) as unknown as Mentah;

let dir: string;
beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "iris-health-"));
    process.env.ZSH_DIR = dir;
});
afterEach(() => {
    vi.useRealTimers();
    rmSync(dir, { recursive: true, force: true });
    delete process.env.ZSH_DIR;
});

it("adds the workers up, without what every page asks all the time", () => {
    const t = totals([worker("GET a", 3, 10, 1), worker("GET a", 2, 200), worker("GET /api/site", 99, 1)]);
    expect([t.errors, t.buckets.reduce((a, b) => a + b)]).toEqual([1, 5]);
});

it("says what happened in between, also after a worker started over", () => {
    const [a, b] = [totals([worker("x", 100, 10, 2)]), totals([worker("x", 100, 10, 5), worker("y", 5, 2000)])];
    expect(between(a, b)).toEqual({ p95: 2000, errors: 3 });
    expect(between(b, a)).toEqual({ p95: null, errors: 0 });
    expect(between(a, totals([worker("x", 100, 10), worker("y", 1, Infinity)])).p95).toBe(5000);
});

it("keeps a day, and goes on after a restart", async () => {
    const now = Date.now();
    const old = Array.from({ length: POINTS }, (_, i) => ({
        t: now - (POINTS - i) * EVERY_MS,
        cpu: 1,
        ram: 1,
        p95: 1,
        errors: 0,
    }));
    writeFileSync(healthFile(), JSON.stringify(old));
    const stop = recordHealth(async () => [worker("x", 1, 10)], 20);
    await vi.waitFor(async () => expect((await readHealth()).at(-1)!.t).toBeGreaterThanOrEqual(now));
    stop();
    const points = await readHealth();
    expect(points.length).toBe(POINTS);
    expect(points.at(-1)).toMatchObject({ p95: null, errors: 0 });
});

it("a file that cannot be read is an empty day", async () => {
    writeFileSync(healthFile(), "{");
    expect(await readHealth()).toEqual([]);
});
