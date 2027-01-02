/**
 * Penilaian v2 (mockup 02): "Soal paling sulit sejauh ini" names the question whose graded answers reach the lowest share of
 * its points, from at least five graded files.
 */
import { describe, expect, it } from "vitest";
import { hardestQuestion } from "../tp/tp";

const file = (nim: string, scores: Record<number, number>) =>
    Object.entries(scores).map(([nomor, skor]) => ({ nim, nomor: Number(nomor), skor }));

describe("hardestQuestion", () => {
    it("waits for five graded files", () => {
        const rows = [1, 2, 3, 4].flatMap((i) => file(`n${i}`, { 1: 10, 4: 2 }));
        expect(hardestQuestion(rows)).toBeNull();
    });

    it("takes the lowest share of the question's points, as the mean on its own scale", () => {
        // No. 1 is worth 10 (mean 6 = 60%), No. 4 is worth 20 (mean 8.1 = 40.5%), No. 6 is worth 20 (mean 15 = 75%)
        const fours = [8, 9, 7, 8.5, 8];
        const rows = fours.flatMap((s, i) => file(`n${i}`, { 1: 6, 4: s, 6: 15 }));
        expect(hardestQuestion(rows)).toEqual({ nomor: 4, rata: 8.1, maks: 20, n: 5 });
    });

    it("gives a tie to the lower number", () => {
        const rows = [1, 2, 3, 4, 5].flatMap((i) => file(`n${i}`, { 4: 10, 5: 10 }));
        expect(hardestQuestion(rows)?.nomor).toBe(4);
    });
});
