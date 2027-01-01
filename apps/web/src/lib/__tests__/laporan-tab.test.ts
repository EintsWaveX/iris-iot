import { describe, expect, it } from "vitest";
import { alamatTab, bacaTabLaporan, TAB_LAPORAN } from "../laporan-tab";

describe("the tab in Laporan's address", () => {
    it("reads its own address back", () => {
        for (const t of TAB_LAPORAN) expect(bacaTabLaporan(alamatTab(t), "")).toBe(t);
    });
    it("still opens v1's links", () => {
        expect(bacaTabLaporan("?audit=konsol", "#audit")).toBe("audit");
        expect(
            ["#sesi", "#ringkasan", "#lab", "#beban", "#kejadian", "#bayar"].map((h) => bacaTabLaporan("", h)),
        ).toEqual(["sesi", "ring", "ring", "as", "kej", "bayar"]);
    });
    it("an unknown tab is Sesi, and ?tab= wins over an old hash", () => {
        expect(bacaTabLaporan("?tab=zzz", "#zzz")).toBe("sesi");
        expect(bacaTabLaporan("?tab=kej", "#audit")).toBe("kej");
    });
});
