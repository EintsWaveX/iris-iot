/** The code editor locks a module while any running session teaches it (review I5), not only the one the
 *  Asisten has open in the Konsol. */
import { describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/session/sessions", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    currentSesi: async () => ({ id: 10, modul: 2 }),
    sesiBerjalanSemua: async () => [
        { id: 11, modul: 3 },
        { id: 10, modul: 2 },
    ],
}));

const { sesiModulBerjalan } = await import("../_lib/module/code-editor");

describe("sesiModulBerjalan with Modul 2 and Modul 3 running", () => {
    it("locks Modul 3 even when the Asisten's Konsol shows Modul 2", async () => {
        expect(await sesiModulBerjalan(3)).toBe(true);
        expect(await sesiModulBerjalan(2)).toBe(true);
        expect(await sesiModulBerjalan(1)).toBe(false);
    });
});
