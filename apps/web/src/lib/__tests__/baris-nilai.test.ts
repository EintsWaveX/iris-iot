import { describe, expect, it } from "vitest";
import { barisNilai } from "../session/practicum-history";

const p = (sesiId: number, modul: number, tanggal: string) => ({ sesiId, modul, tanggal });

describe("barisNilai", () => {
    it("lists modules 1 to 4, one row per attended session, oldest first", () => {
        const rows = barisNilai([p(9, 2, "2026-12-01"), p(4, 1, "2026-11-02"), p(7, 2, "2026-11-16")]);
        expect(rows.map((r) => [r.modul, r.sesi?.sesiId ?? null])).toEqual([
            [1, 4],
            [2, 7],
            [2, 9],
            [3, null],
            [4, null],
        ]);
    });
});
