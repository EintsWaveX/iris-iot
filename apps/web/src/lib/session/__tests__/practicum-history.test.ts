import { describe, expect, it } from "vitest";
import { barisNilai, kartuModul, umpanDi } from "../practicum-history";

/**
 * Praktikummu rows (Phase 21, f13): one action per row, and Beri Umpan Balik
 * only on the newest practicum, while it still waits for feedback.
 */

const row = (sesiId: number, tanggal: string, status = "selesai", sudahUmpanBalik = false) => ({
    sesiId,
    tanggal,
    status,
    sudahUmpanBalik,
});

describe("umpanDi", () => {
    it("names the newest finished practicum without feedback", () => {
        expect(umpanDi([row(1, "2026-10-04"), row(2, "2026-10-11"), row(3, "2026-10-18")])).toBe(3);
    });

    it("names none when the newest already has feedback", () => {
        expect(umpanDi([row(1, "2026-10-04"), row(2, "2026-10-18", "selesai", true)])).toBeNull();
    });

    it("names none while the newest is still running, even if an older one lacks feedback", () => {
        expect(umpanDi([row(1, "2026-10-11"), row(2, "2026-10-18", "berjalan")])).toBeNull();
    });

    it("names none for an empty list", () => {
        expect(umpanDi([])).toBeNull();
    });

    it("finds the newest in an unsorted list", () => {
        expect(umpanDi([row(5, "2026-10-18"), row(4, "2026-10-04"), row(6, "2026-10-11")])).toBe(5);
    });
});

describe("one card per module of the semester (kartuModul)", () => {
    const p = (sesiId: number, modul: number, tanggal: string, status = "selesai") => ({
        sesiId,
        modul,
        tanggal,
        status,
    });
    it("follows the semester's module count", () => {
        expect(kartuModul([], 3).map((x) => x.modul)).toEqual([1, 2, 3]);
        expect(kartuModul([], 6)).toHaveLength(6);
    });
    it("shows the latest practicum of a module, never a cancelled one", () => {
        const list = [p(1, 1, "2026-10-04"), p(2, 1, "2026-10-11"), p(3, 1, "2026-10-18", "batal")];
        expect(kartuModul(list, 1)[0]!.sesi?.sesiId).toBe(2);
    });
    it("keeps a module they did even when the count was lowered later", () => {
        expect(kartuModul([p(1, 4, "2026-10-04")], 3).map((x) => x.modul)).toEqual([1, 2, 3, 4]);
    });
});

describe("Nilaiku's rows (barisNilai)", () => {
    it("one row per attended session, an empty one for the rest, by the count", () => {
        const rows = barisNilai(
            [
                { modul: 2, tanggal: "2026-10-11" },
                { modul: 2, tanggal: "2026-10-04" },
            ],
            3,
        );
        expect(rows.map((r) => [r.modul, r.sesi?.tanggal ?? null])).toEqual([
            [1, null],
            [2, "2026-10-04"],
            [2, "2026-10-11"],
            [3, null],
        ]);
    });
});
