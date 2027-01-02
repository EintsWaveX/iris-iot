// Who left is refused at sign-in, and that is said only to somebody with the right password.
import { describe, expect, it, vi } from "vitest";

let row: Record<string, unknown>;
vi.stubEnv("IRIS_SANDI_AWAL", "awal");
vi.mock("../db", () => {
    const people = { from: () => people, where: () => people, limit: async () => [row] };
    const attempts = { from: () => ({ where: async () => [{ n: 0, nim: 0 }] }) };
    return {
        getDb: () => ({
            select: (fields?: unknown) => (fields ? attempts : people),
            insert: () => ({ values: async () => {} }),
        }),
    };
});
const { hashPasswordAsync, verifyAsistenLogin } = await import("../auth");

describe("the starting password", () => {
    it("is the NIM and what the server's IRIS_SANDI_AWAL says, until the person sets their own", async () => {
        row = { nim: "1", nama: "A", status: "aktif", passwordHash: null };
        expect(await verifyAsistenLogin("1", "1awal", "ip")).toMatchObject({ ok: true, perluAturSandi: true });
        row = { ...row, passwordHash: await hashPasswordAsync("their own") };
        expect(await verifyAsistenLogin("1", "1awal", "ip")).toEqual({ ok: false, kode: "tidak_cocok" });
    });
});

describe("verifyAsistenLogin and asisten.status", () => {
    it.each(["nonaktif", "alumni"])("tells a person who is %s only after the right password", async (status) => {
        row = { nim: "1", nama: "A", status, passwordHash: await hashPasswordAsync("the right one") };
        expect(await verifyAsistenLogin("1", "another one", "ip")).toEqual({ ok: false, kode: "tidak_cocok" });
        expect(await verifyAsistenLogin("1", "the right one", "ip")).toEqual({ ok: false, kode: status });
    });
    it.each(["aktif", "cuti"])("lets a person in who is %s", async (status) => {
        row = { nim: "1", nama: "A", status, passwordHash: await hashPasswordAsync("the right one") };
        expect(await verifyAsistenLogin("1", "the right one", "ip")).toMatchObject({ ok: true, nim: "1" });
    });
});
