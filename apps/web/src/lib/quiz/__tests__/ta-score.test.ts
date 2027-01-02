import { describe, expect, it } from "vitest";
import { nilaiTA, unitTA } from "../ta-score";

/** Summed units of right answers, each given as how fast it was: 1 at once, 0 at the last moment. */
const jumlah = (cepat: number[], porsi = 20) => cepat.reduce((a, c) => a + unitTA(c, porsi), 0);

describe("unitTA", () => {
    it("is 4000 for a right answer at the last moment and 5000 for an instant one", () => {
        expect([0, 1, 0.5].map((c) => unitTA(c, 20))).toEqual([4000, 5000, 4500]);
    });

    it("follows the share that speed has, and holds the bounds", () => {
        expect([0, 1].map((c) => unitTA(c, 0))).toEqual([5000, 5000]);
        expect([0, 1].map((c) => unitTA(c, 50))).toEqual([2500, 5000]);
        expect([-1, 2].map((c) => unitTA(c, 20))).toEqual([4000, 5000]);
    });
});

describe("nilaiTA", () => {
    it("gives a right answer 80 and a fast one up to 20 more, over the questions played", () => {
        expect(nilaiTA(jumlah([0, 0, 0, 0, 0]), 5)).toBe(80);
        expect(nilaiTA(jumlah([1, 1, 1, 1, 1]), 5)).toBe(100);
    });

    it("scores 4 right out of 5 between 64 and 80, however the speed goes", () => {
        expect(nilaiTA(jumlah([0, 0, 0, 0]), 5)).toBe(64);
        expect(nilaiTA(jumlah([1, 1, 1, 1]), 5)).toBe(80);
        // the case that read 61 before: four right answers at ordinary speed
        expect(nilaiTA(jumlah([0.52, 0.52, 0.52, 0.52]), 5)).toBe(73);
    });

    it("counts a wrong or empty answer as 0, so one right out of two is about half", () => {
        expect(nilaiTA(jumlah([0.6]), 2)).toBe(46);
        expect(nilaiTA(jumlah([0]), 2)).toBe(40);
    });

    it("rounds up and holds 0 as the floor and 100 as the ceiling", () => {
        expect(nilaiTA(1, 20)).toBe(1);
        expect(nilaiTA(0, 10)).toBe(0);
        expect(nilaiTA(-50, 10)).toBe(0);
        expect(nilaiTA(60_000, 10)).toBe(100);
    });

    it("is 0 when there are no questions, and never NaN", () => {
        expect(nilaiTA(500, 0)).toBe(0);
        expect(nilaiTA(Number.NaN, 5)).toBe(0);
        expect(nilaiTA(500, Number.NaN)).toBe(0);
    });
});
