import { describe, it, expect } from "vitest";
import { SLOT_MULAI, hariIniWib, idHuntSusulan } from "../timetable";

// The hunt server holds the same four times; its repository (iris-iot-modul4, tools/uji_web.py) compares the two.
it("the four slots start at the hunt server's times", () =>
    expect([1, 2, 3, 4].map((slot) => SLOT_MULAI[slot])).toEqual(["06:30", "09:30", "12:30", "15:30"]));

describe("hariIniWib()", () => {
    it("returns a YYYY-MM-DD string", () => {
        expect(hariIniWib()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
});

describe("idHuntSusulan", () => {
    it("borrows the nearest free slot id", () => {
        expect(idHuntSusulan("20:54", new Set())).toBe(4);
        expect(idHuntSusulan("08:00", new Set())).toBe(1);
        expect(idHuntSusulan("08:00", new Set([1]))).toBe(2);
        expect(idHuntSusulan("13:00", new Set([3, 4]))).toBe(2);
    });

    it("gives up when every slot is taken", () => {
        expect(idHuntSusulan("13:00", new Set([1, 2, 3, 4]))).toBeNull();
    });
});
