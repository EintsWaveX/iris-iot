import { describe, expect, it } from "vitest";
import { FILTER_AWAL, isiTampilan, kelompokkan, tampilanKini, terapkan, type SesiLaporan } from "../reports/reports";

describe("Laporan's filters", () => {
    it("a preset follows the calendar, so a page left open past midnight shows the new day", () => {
        expect(terapkan(FILTER_AWAL, "2026-12-01")).toMatchObject({
            dari: "2026-08-01",
            sampai: "2026-12-01",
        });
        expect(terapkan(FILTER_AWAL, "2026-12-02").sampai).toBe("2026-12-02");
        expect(terapkan({ ...FILTER_AWAL, preset: "all" }, "2026-12-02")).toMatchObject({
            dari: null,
            sampai: null,
        });
    });
    it("a free range stays, and reads the right way round", () => {
        const f = {
            ...FILTER_AWAL,
            preset: "custom" as const,
            dari: "2026-11-20",
            sampai: "2026-11-02",
        };
        expect(terapkan(f, "2026-12-02")).toMatchObject({ dari: "2026-11-02", sampai: "2026-11-20" });
    });
    it("a saved view replaces the other filters and is the one shown", () => {
        const f = { ...FILTER_AWAL, preset: "30" as const, modul: 2 };
        expect(tampilanKini(f, "me")).toBe("");
        expect(isiTampilan("saya", f, "me")).toMatchObject({
            preset: "30",
            modul: "all",
            asisten: "me",
        });
        for (const v of ["kurang", "intl", "saya"] as const)
            expect(tampilanKini(isiTampilan(v, f, "me"), "me")).toBe(v);
        expect(isiTampilan("intl", f, "me").preset).toBe("sem");
        expect(tampilanKini({ ...isiTampilan("saya", f, "me"), modul: 1 }, "me")).toBe("");
        expect(isiTampilan("", isiTampilan("kurang", f, "me"), "me")).toEqual({
            ...FILTER_AWAL,
            preset: "30",
        });
    });
    it("groups keep the order of the rows inside, and stand in their own order", () => {
        const s = (id: number, modul: number) => ({ id, modul }) as SesiLaporan;
        const g = kelompokkan([s(1, 3), s(2, 1), s(3, 3)], "modul");
        expect(g.map(([k, r]) => [k, r.map((x) => x.id)])).toEqual([
            ["1", [2]],
            ["3", [1, 3]],
        ]);
        expect(kelompokkan([s(1, 3)], "")).toEqual([[null, [s(1, 3)]]]);
    });
});
