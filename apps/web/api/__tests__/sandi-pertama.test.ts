/**
 * The first real password is set once: an open session of somebody who already has one must go through change-password,
 * which asks the old password. Through the real dispatcher; the database is a stand-in with one asisten.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";

let hash: string | null = null;
const catatan: string[] = [];
const dialek = new PgDialect();

vi.mock("../../src/lib/db", () => ({
    getDb: () => ({
        update: () => ({
            set: (v: { passwordHash: string }) => ({
                where: (w: never) => {
                    const kena = !(/"password_hash" is null/.test(dialek.sqlToQuery(w).sql) && hash !== null);
                    if (kena) hash = v.passwordHash;
                    return { returning: async () => (kena ? [{ nim: "A1" }] : []) };
                },
            }),
        }),
        insert: () => ({ values: async (v: { aksi: string }) => void catatan.push(v.aksi) }),
    }),
}));
vi.mock("../_lib/shared/broadcast", () => ({ denganSiaran: (_r: string, h: unknown) => h }));
vi.mock("../../src/lib/auth", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    readSessionCookie: () => ({ nim: "A1", role: "asisten", nama: "Asisten" }),
}));

const { default: handler } = await import("../auth/[aksi]");

async function atur(password: string) {
    let body: Record<string, unknown> = {};
    const res = {
        status: () => res,
        json: (b: Record<string, unknown>) => ((body = b), res),
        setHeader() {},
    };
    await (handler as unknown as (q: never, r: never) => Promise<void>)(
        { method: "POST", query: { aksi: "set-password" }, body: { password }, headers: {} } as never,
        res as never,
    );
    return body;
}

beforeEach(() => {
    hash = null;
    catatan.length = 0;
});

describe("POST /api/auth/set-password", () => {
    it("sets the first password and records it", async () => {
        expect(await atur("sandi-baru-1")).toEqual({ ok: true });
        expect(hash).toMatch(/^a2id\$/);
        expect(catatan).toEqual(["sandi_diatur"]);
    });

    it("refuses when a password is already there, and leaves it alone", async () => {
        hash = "a2id$punya-dia";
        expect(await atur("sandi-orang-lain")).toEqual({ ok: false, kode: "sudah_diatur" });
        expect(hash).toBe("a2id$punya-dia");
        expect(catatan).toEqual([]);
    });
});
