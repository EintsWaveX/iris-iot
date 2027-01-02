/**
 * With two sessions running, the quiz page asks which session runs from the games host, where the Konsol's choice is
 * unknown: it must be told about Module 4's, the one its socket plays (server/kuis-db.ts).
 */
import { describe, expect, it, vi } from "vitest";

const kosong = (): unknown => {
    const p: Record<string, unknown> = {};
    for (const m of ["select", "from", "where", "orderBy", "limit", "leftJoin", "innerJoin"]) p[m] = () => p;
    p.then = (ok: (v: unknown) => unknown) => ok([]);
    return p;
};
vi.mock("../../src/lib/db", () => ({ getDb: () => ({ select: () => kosong() }) }));
vi.mock("../_lib/shared/broadcast", () => ({ denganSiaran: (_r: string, h: unknown) => h }));
vi.mock("../../src/lib/auth", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    readSessionCookie: () => ({ nim: "101022300001", role: "praktikan", sesiId: 8 }),
}));
const sesi = (id: number, modul: number) => ({
    id,
    modul,
    kelas: "reguler",
    tanggal: "2026-12-01",
    slot: 2,
    mulaiPada: new Date("2026-12-01T02:31:00Z"),
});
vi.mock("../../src/lib/session/sessions", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    currentSesi: async () => sesi(9, 1),
    sesiModul4: async () => sesi(8, 4),
}));

const { default: handler } = await import("../session/[aksi]");

async function now(host: string) {
    let body: { sesi?: { id: number; modul: number } } = {};
    const res = {
        status: () => res,
        json: (b: typeof body) => {
            body = b;
            return res;
        },
        setHeader() {},
    };
    await (handler as unknown as (q: never, r: never) => Promise<void>)(
        { method: "GET", query: { aksi: "now" }, body: {}, headers: { host } } as never,
        res as never,
    );
    return body.sesi;
}

describe("/api/session/now with two sessions running", () => {
    it("answers Module 4's on the games host and the chosen one elsewhere", async () => {
        expect(await now("games.irisiotlab.com")).toMatchObject({ id: 8, modul: 4 });
        expect(await now("irisiotlab.com")).toMatchObject({ id: 9, modul: 1 });
    });
});
