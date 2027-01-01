import { describe, expect, it } from "vitest";
import { batasUsul, cekKode, normKode, ragu, simpanSampai, tutupOtomatis, usulKode } from "../recruitment/penerimaan";
import { SETTINGS } from "../recruitment/settings";

describe("usulKode", () => {
    it("takes the first letters of three words", () => {
        expect(usulKode("Nue Immanuel Tarigan", new Set())).toBe("NIT");
    });

    it("takes the first three letters of a one or two word name", () => {
        expect(usulKode("Sari", new Set())).toBe("SAR");
        expect(usulKode("Sarah", new Set())).toBe("SAR");
        expect(usulKode("Budi Santoso", new Set())).toBe("BUD");
    });

    it("moves on when the code is taken", () => {
        const taken = new Set(["BUD"]);
        const c = usulKode("Budi Santoso", taken);
        expect(c).toMatch(/^[A-Z]{3}$/);
        expect(taken.has(c!)).toBe(false);
        expect(c).toBe("BSA");
    });

    it("drops accents and punctuation", () => {
        expect(usulKode("Éric O'Neil Ramos", new Set())).toBe("EON");
    });

    it("is null when the name has under three letters", () => {
        expect(usulKode("Al", new Set())).toBeNull();
    });

    it("always finds a free code while the name has room", () => {
        const taken = new Set(["ANA", "ABN", "AAN", "NAA"]);
        const c = usulKode("Anna Bana", taken);
        expect(c).not.toBeNull();
        expect(taken.has(c!)).toBe(false);
    });
});

describe("cekKode", () => {
    const taken = new Set(["NAT", "DES"]);

    it("passes three free letters", () => {
        expect(cekKode([{ id: 1, code: "abc" }], taken)).toEqual([{ id: 1, code: "ABC", problem: null }]);
    });

    it("names each problem", () => {
        const r = cekKode(
            [
                { id: 1, code: "" },
                { id: 2, code: "AB1" },
                { id: 3, code: "XYZ" },
                { id: 4, code: "xyz" },
                { id: 5, code: "nat" },
                { id: 6, code: null },
            ],
            taken,
        );
        expect(r.map((x) => x.problem)).toEqual(["kosong", "format", "ganda", "ganda", "dipakai", "kosong"]);
    });

    it("normalises", () => {
        expect(normKode(" abc ")).toBe("ABC");
        expect(normKode(5)).toBe("");
    });
});

describe("closing", () => {
    it("closes N days after the reveal", () => {
        const r = new Date("2027-01-06T05:00:00Z");
        expect(tutupOtomatis(r, 30)?.toISOString()).toBe("2027-02-05T05:00:00.000Z");
        expect(tutupOtomatis(null, 30)).toBeNull();
    });

    it("keeps the data six months after closing", () => {
        expect(simpanSampai(new Date("2027-02-05T05:00:00Z"), 6, "bulan").toISOString()).toBe(
            "2027-08-05T05:00:00.000Z",
        );
    });
    it("or a number of days", () => {
        expect(simpanSampai(new Date("2027-02-05T05:00:00Z"), 45, "hari").toISOString()).toBe(
            "2027-03-22T05:00:00.000Z",
        );
    });
});

describe("batasUsul", () => {
    const buka = new Date("2027-01-06T05:00:00Z");
    it("counts the days from the announcement; no time or no days means no proposals", () => {
        expect(batasUsul(buka, 7)?.toISOString()).toBe("2027-01-13T05:00:00.000Z");
        expect(batasUsul(null, 7)).toBeNull();
        expect(batasUsul(buka, 0)).toBeNull();
    });
});

describe("ragu", () => {
    it("is a Ragu-ragu of the interviewers or of the Mengajar pair", () => {
        expect(ragu({ wawancaraVerdict: "ragu", mengajarVerdict: "lolos" })).toBe(true);
        expect(ragu({ wawancaraVerdict: "lolos", mengajarVerdict: "ragu" })).toBe(true);
        expect(ragu({ wawancaraVerdict: "lolos", mengajarVerdict: null })).toBe(false);
    });
});

describe("the setting", () => {
    const cek = SETTINGS.penerimaan.check;
    const lama = { quota: 24, closeDays: 14, keep: 6, keepUnit: "bulan", autoClose: true };
    it("reads a row saved before proposals and alumni existed with the defaults", () => {
        expect(cek(lama)).toEqual({ ...lama, proposeDays: 7, alumniYear: 4 });
    });
    it("reads a row saved when the period was in months only", () => {
        const { keep, keepUnit, ...v1 } = lama;
        expect(cek({ ...v1, retentionMonths: 9 })).toEqual({
            ...lama,
            keep: 9,
            keepUnit,
            proposeDays: 7,
            alumniYear: 4,
        });
        expect(cek({ ...v1, retentionMonths: 6 })?.keep).toBe(keep);
        expect(cek(v1)).toBeNull();
    });
    it("keeps for 1 to 60 months, or as many days", () => {
        expect(cek({ ...lama, keep: 60 })).not.toBeNull();
        expect(cek({ ...lama, keep: 61 })).toBeNull();
        expect(cek({ ...lama, keep: 0 })).toBeNull();
        expect(cek({ ...lama, keep: 1825, keepUnit: "hari" })?.keepUnit).toBe("hari");
        expect(cek({ ...lama, keep: 1826, keepUnit: "hari" })).toBeNull();
        expect(cek({ ...lama, keepUnit: "minggu" })).toBeNull();
    });
    it("takes 0 to 60 days", () => {
        expect(cek({ ...lama, proposeDays: 0 })?.proposeDays).toBe(0);
        expect(cek({ ...lama, proposeDays: 61 })).toBeNull();
        expect(cek({ ...lama, proposeDays: "7" })).toBeNull();
    });
    it("makes alumni from a year up to the eighth, or of nobody", () => {
        expect(cek({ ...lama, alumniYear: 0 })?.alumniYear).toBe(0);
        expect(cek({ ...lama, alumniYear: 8 })?.alumniYear).toBe(8);
        expect(cek({ ...lama, alumniYear: 9 })).toBeNull();
    });
});
