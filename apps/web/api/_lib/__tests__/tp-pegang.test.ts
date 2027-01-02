/**
 * Penilaian v2 (mockup 02): "Pegang Kelompok Ini" seats the presser as a Volunteer on the module's practicum date (owner,
 * 2026-12-21). It is refused for a group not in that session, a group whose TP someone holds, and a person who already
 * covers a group in that session on that date: penugasan_slot keeps one row per person per session date, and the new seat
 * would overwrite that cover. Their own Per Modul seats there do not count: one Asisten often holds several groups.
 */
import { describe, expect, it } from "vitest";
import { pegangTolak, type Kursi } from "../tp/tp";

const kursi = {
    hari: 3,
    slot: 2,
    pemegang: new Map([
        [1, "1301"],
        [6, null],
    ]),
    anggota: new Map([
        [1, [{ nim: "a", nama: "A" }]],
        [6, [{ nim: "b", nama: "B" }]],
    ]),
} as unknown as Kursi;

describe("pegangTolak", () => {
    it("lets a free group be taken", () => {
        expect(pegangTolak(kursi, 6, undefined)).toBeNull();
    });
    it("refuses a group that is not in the session", () => {
        expect(pegangTolak(kursi, 9, undefined)).toBe("tidak_ditemukan");
        expect(pegangTolak(undefined, 6, undefined)).toBe("tidak_ditemukan");
    });
    it("refuses a group someone holds", () => {
        expect(pegangTolak(kursi, 1, undefined)).toBe("sudah_dipegang");
    });
    it("refuses someone who already covers a group in that session on that date", () => {
        expect(pegangTolak(kursi, 6, { jenis: "pengganti", status: "diterima", kelompokNomor: 2 })).toBe(
            "sudah_di_slot",
        );
    });
    it("lets an accepted helper with no group take one (the row only gains the group)", () => {
        expect(pegangTolak(kursi, 6, { jenis: "sukarela", status: "diterima", kelompokNomor: null })).toBeNull();
    });
    it("never overwrites a pending request, an offer waiting for the PJ, a refused row or a regular seat", () => {
        for (const row of [
            { jenis: "pengganti", status: "diminta", kelompokNomor: 3 },
            { jenis: "sukarela", status: "diminta", kelompokNomor: null },
            { jenis: "sukarela", status: "ditolak", kelompokNomor: null },
            { jenis: "tetap", status: "diterima", kelompokNomor: null },
        ] as const)
            expect(pegangTolak(kursi, 6, row)).toBe("sudah_di_slot");
    });
});
