import { describe, expect, it } from "vitest";
import { entryYear, graduates, studyYear } from "../../../../api/_lib/recruitment/admission-data";

describe("the year of entry, digits 6 and 7 of a NIM", () => {
    it.each([
        ["101012300001", 2023],
        ["101012500001", 2025],
        ["1010123", 2023],
        ["10101", null],
        ["10101xx00001", null],
        ["999000000027", null],
        ["", null],
    ])("%s is %s", (nim, year) => expect(entryYear(nim)).toBe(year));
});

describe("studyYear counts from August, by the clock in Bandung", () => {
    it.each([
        ["2027-01-06T05:00:00Z", 4],
        ["2026-08-01T00:00:00Z", 4],
        ["2026-07-31T16:59:00Z", 3],
        ["2026-07-31T17:00:00Z", 4],
        ["2023-09-01T00:00:00Z", 1],
    ])("who came in 2023 is on %s in year %s", (at, year) =>
        expect(studyYear("101012300001", new Date(at))).toBe(year),
    );
    it("knows no year for a NIM without one", () => expect(studyYear("10101", new Date())).toBeNull());
});

describe("graduates", () => {
    const now = new Date("2027-01-06T05:00:00Z");
    const people = [
        { nim: "101012200001", status: "aktif" },
        { nim: "101012300001", status: "aktif" },
        { nim: "101012300002", status: "cuti" },
        { nim: "101012300003", status: "nonaktif" },
        { nim: "101012300004", status: "alumni" },
        { nim: "101012400001", status: "aktif" },
        { nim: "practice-account", status: "aktif" },
    ];
    const nims = (last: number) => graduates(people, now, last).map((p) => p.nim);

    it("are who is still here in their last year or later", () =>
        expect(nims(4)).toEqual(["101012200001", "101012300001", "101012300002"]));
    it("follow the setting", () => expect(nims(5)).toEqual(["101012200001"]));
    it("are nobody when the rule is off", () => expect(nims(0)).toEqual([]));
});
