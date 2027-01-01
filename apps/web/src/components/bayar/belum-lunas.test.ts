import { describe, expect, it } from "vitest";
import { belumLunas, type SisaRow } from "./data";

const r = (periode: string, nim: string, jenis: SisaRow["jenis"] = "balik"): SisaRow => ({
    periode,
    jenis,
    nim,
    jumlah: 13000,
    total: 13000,
});

describe("what an Asisten still owes or waits for from earlier months", () => {
    it("lists only mine, only months before this one, the oldest first", () => {
        const sisa = [r("2026-12", "1"), r("2026-11", "1"), r("2026-10", "1", "kotor"), r("2026-11", "2")];
        expect(belumLunas(sisa, "1", "2026-12").map((x) => [x.periode, x.jenis])).toEqual([
            ["2026-10", "kotor"],
            ["2026-11", "balik"],
        ]);
    });
});
