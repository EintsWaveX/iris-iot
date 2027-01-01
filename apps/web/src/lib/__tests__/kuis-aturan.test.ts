import { describe, expect, it } from "vitest";
import { ATURAN_BAWAAN, bacaAturan, BATAS_ATURAN, cekAturan } from "../kuis/aturan";

describe("the quiz's rules", () => {
    it("falls back field by field", () => {
        expect(bacaAturan(null)).toEqual(ATURAN_BAWAAN);
        expect(bacaAturan({ detik: 30, poin: "x", hitung: 99, sumber: "Z" })).toEqual({
            ...ATURAN_BAWAAN,
            detik: 30,
        });
        // Lowest points above the most points make no sense together: both fall back.
        expect(bacaAturan({ poin: 400, poinMin: 900 })).toEqual(ATURAN_BAWAAN);
    });

    it("refuses numbers outside the bounds, unknown fields and a wrong order", () => {
        expect(cekAturan({ detik: 30, acak: false, sumber: "B" })).toEqual({
            detik: 30,
            acak: false,
            sumber: "B",
        });
        for (const x of [
            {},
            null,
            { detik: 4 },
            { detik: 20.5 },
            { detik: "20" },
            { lain: 1 },
            { acak: 1 },
            { sumber: "F" },
            { poin: 500, poinMin: 600 },
        ])
            expect(cekAturan(x)).toBeNull();
    });

    it("starts from values inside the bounds", () => {
        for (const [k, b] of Object.entries(BATAS_ATURAN)) {
            const v = ATURAN_BAWAAN[k as keyof typeof BATAS_ATURAN];
            expect(v >= b.min && v <= b.max && (v - b.min) % b.step === 0).toBe(true);
        }
    });
});
