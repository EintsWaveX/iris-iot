import { beforeEach, describe, expect, it, vi } from "vitest";

let row: Record<string, unknown> | undefined;
vi.mock("../../../src/lib/db.js", () => {
    const q = {
        select: () => q,
        from: () => q,
        where: () => q,
        limit: async () => (row ? [row] : []),
    };
    return { getDb: () => q };
});
const { cekHak } = await import("../shared/rights.js");

function fakeRes() {
    const res = { code: 200, body: undefined as unknown };
    return Object.assign(res, {
        status(c: number) {
            res.code = c;
            return res;
        },
        json(b: unknown) {
            res.body = b;
            return res;
        },
    });
}
const asisten = (status: string) => ({
    nim: "1010",
    kode: "TST",
    nama: "Tester",
    tier: "admin",
    divisi: "ASO",
    badges: [],
    hakOverride: {},
    status,
});

describe("cekHak and asisten.status", () => {
    beforeEach(() => (row = undefined));

    it.each(["aktif", "cuti"])("lets a %s Asisten use a right they hold", async (status) => {
        row = asisten(status);
        const res = fakeRes();
        expect(await cekHak(res as never, "1010", "jadwal")).not.toBeNull();
        expect(res.code).toBe(200);
    });

    it.each(["nonaktif", "alumni"])("refuses a %s Asisten whose cookie is still valid", async (status) => {
        row = asisten(status);
        const res = fakeRes();
        expect(await cekHak(res as never, "1010", "jadwal")).toBeNull();
        expect(res.code).toBe(403);
        expect(res.body).toMatchObject({ kode: "tanpa_hak", hak: "jadwal" });
    });

    it("refuses an unknown NIM", async () => {
        const res = fakeRes();
        expect(await cekHak(res as never, "9999", "jadwal")).toBeNull();
        expect(res.code).toBe(403);
    });
});
