import { describe, expect, it } from "vitest";
import { tanggalPanjang } from "../app";

describe("tanggalPanjang", () => {
    it("writes the date out in full in each language", () => {
        expect(tanggalPanjang("2026-10-01", "id")).toBe("Kamis, 1 Oktober 2026");
        expect(tanggalPanjang("2026-10-01", "en")).toContain("1 October 2026");
        expect(tanggalPanjang("2026-10-01", "en")).toContain("Thursday");
    });

    it("accepts a timestamp and leaves a bad value as it is", () => {
        expect(tanggalPanjang("2026-10-03T06:30:00Z", "id")).toBe("Sabtu, 3 Oktober 2026");
        expect(tanggalPanjang("bukan tanggal", "id")).toBe("bukan tanggal");
    });
});

it("a UTC timestamp reads as its day in WIB, a plain date as itself", () => {
    // 03:23 WIB on the 23rd is still the 22nd in UTC.
    expect(tanggalPanjang("2026-12-22T20:23:00.000Z", "id")).toBe("Rabu, 23 Desember 2026");
    expect(tanggalPanjang("2026-12-23T00:00:00+07:00", "id")).toBe("Rabu, 23 Desember 2026");
    expect(tanggalPanjang("2026-12-22", "id")).toBe("Selasa, 22 Desember 2026");
});
