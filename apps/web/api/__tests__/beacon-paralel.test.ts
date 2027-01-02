/**
 * Shared Beacons when the Module 4 session's groups are stored after another session's (review I4): the
 * layout is worked out on the session's own numbers, so groups 6-8 share Beacons exactly as 1-3 would.
 */
import { describe, expect, it, vi } from "vitest";

let running: { id: number; jumlahKelompok: number; kelompokDari: number } | null = null;
vi.mock("../../src/lib/session/sessions", () => ({ sesiModul4: async () => running }));
vi.mock("../../src/lib/hunt/beacon-setting", () => ({
    bacaBeaconHunt: async () => ({ jumlah: 1, pola: "berurutan" }),
}));
vi.mock("../_lib/hunt/hunt", () => ({
    kunciPapanSemua: async () => Object.fromEntries(Array.from({ length: 10 }, (_, i) => [String(i + 1), `k${i + 1}`])),
}));

const { tambahanBeacon } = await import("../_lib/hunt/beacon-extra");
const grups = (h: Awaited<ReturnType<typeof tambahanBeacon>>) => (h.ok ? h.tambahan.map((t) => t.grup) : h.kode);

describe("tambahanBeacon next to another session", () => {
    it("groups 6-8 on one Beacon serve each other, like 1-3 do", async () => {
        running = { id: 1, jumlahKelompok: 3, kelompokDari: 0 };
        const awal = grups(await tambahanBeacon(1));
        running = { id: 2, jumlahKelompok: 3, kelompokDari: 5 };
        const geser = grups(await tambahanBeacon(6));
        expect(Array.isArray(awal) && awal.length).toBeTruthy();
        expect(geser).toEqual((awal as number[]).map((g) => g + 5));
    });
});
