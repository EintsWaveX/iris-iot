// An asisten without a real password, or a code nobody has, takes as long to refuse as a wrong real password: the answer's
// speed must not say which accounts still have the starting password.
import { expect, it, vi } from "vitest";

let baris: unknown[] = [];
vi.mock("../db", () => {
    const p: Record<string, unknown> = {};
    for (const m of ["from", "where", "limit", "orderBy", "groupBy"]) p[m] = () => p;
    p.then = (ok: (v: unknown) => unknown) => ok(baris);
    return {
        getDb: () => ({
            select: (k?: unknown) => (k ? { from: () => ({ where: async () => [{ n: 0, nim: 0 }] }) } : p),
            insert: () => ({ values: async () => {} }),
        }),
    };
});
const { verifyAsistenLogin, hashPasswordAsync } = await import("../auth");

const lama = async (f: () => Promise<unknown>) => {
    const t = performance.now();
    await f();
    return performance.now() - t;
};

it("refuses an unknown code and a starting password no faster than half a hash", async () => {
    await hashPasswordAsync("pemanasan");
    const satu = await lama(() => hashPasswordAsync("satu"));
    baris = [];
    expect(
        await lama(async () => expect((await verifyAsistenLogin("X", "salah", "ip")).ok).toBe(false)),
    ).toBeGreaterThan(satu / 2);
    baris = [{ nim: "A1", nama: "A", passwordHash: null }];
    expect(
        await lama(async () => expect((await verifyAsistenLogin("A1", "salah", "ip")).ok).toBe(false)),
    ).toBeGreaterThan(satu / 2);
});
