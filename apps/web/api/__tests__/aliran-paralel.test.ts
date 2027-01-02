/**
 * The projector's live room (review M2): an Asisten showing a group joins that group's session room, not
 * the session their Konsol has open, when several sessions run.
 */
import { describe, expect, it, vi } from "vitest";

process.env.KONSOL_RELAY_SECRET = "x".repeat(40);
process.env.KONSOL_RELAY_URL = "wss://relay.test";

vi.mock("../_lib/shared/session", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    currentSession: () => ({ role: "asisten", nim: "103", nama: "A" }),
}));
vi.mock("../_lib/session/view-as-group", () => ({
    nomorWakil: () => 6,
    wakilKelompok: async () => ({
        role: "asisten",
        nim: "103",
        nama: "A",
        kelompokNomor: 6,
        sesiId: 10,
    }),
}));
vi.mock("../../src/lib/session/sessions", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    currentSesi: async () => ({ id: 11, modul: 3 }),
}));

const { handleAliranGet } = await import("../_lib/pc/streams");

describe("the projector's live room with two sessions running", () => {
    it("is the room of the group's own session", async () => {
        const res = {
            body: undefined as unknown as Record<string, unknown>,
            status() {
                return res;
            },
            json(b: Record<string, unknown>) {
                res.body = b;
                return res;
            },
            setHeader() {},
        };
        await handleAliranGet(
            {
                method: "GET",
                query: { ruang: "sesi", kelompok: "6" },
                body: {},
                headers: { host: "x" },
            } as never,
            res as never,
        );
        expect(res.body.ruang).toBe("sesi-10");
    });
});
