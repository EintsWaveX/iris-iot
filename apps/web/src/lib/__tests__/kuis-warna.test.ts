import { describe, expect, it } from "vitest";
import { WARNA_PILIHAN, warnaUntuk } from "../kuis/warna";

describe("quiz answer tiles", () => {
    it("give each tile its own shape and tone", () => {
        expect(new Set(WARNA_PILIHAN.map((w) => w.bentuk)).size).toBe(4);
        expect(new Set(WARNA_PILIHAN.map((w) => w.nada)).size).toBe(4);
    });

    it("uses blue then red for Benar/Salah", () => {
        expect([warnaUntuk(2, 0).nada, warnaUntuk(2, 1).nada]).toEqual(["accent", "danger"]);
        expect(warnaUntuk(4, 2)).toBe(WARNA_PILIHAN[2]);
    });
});
