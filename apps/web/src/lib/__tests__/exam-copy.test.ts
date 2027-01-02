import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TS } from "../../components/recruitment/exam/testStrings";
import { LCC } from "../../components/recruitment/livecode/lccStrings";

describe("exam wording", () => {
    it("never says how many bonus questions were added (that would show the score)", () => {
        for (const lang of ["id", "en"] as const) {
            expect(TS[lang].bonus.added()).not.toMatch(/\d/);
            expect(LCC[lang].bonus.added()).not.toMatch(/\d/);
        }
    });

    it("has a done line in every language for a seat with no part left", () => {
        for (const lang of ["id", "en"] as const) {
            expect(TS[lang].lobby.allDone.length).toBeGreaterThan(10);
            expect(TS[lang].lobby.allDone).not.toBe(TS[lang].lobby.waiting);
        }
    });

    it("says why an answer or the bonus is refused, never only that it failed", () => {
        const api = readFileSync(new URL("../../../api/_lib/recruitment/seat-answers.ts", import.meta.url), "utf8");
        const codes = new Set([...api.matchAll(/(?:tolakKursi\(res, |kode: )"(\w+)"/g)].map((m) => m[1]));
        // A held part covers the page with a card of its own.
        codes.delete("bagian_ditahan");
        expect(codes.size).toBeGreaterThan(10);
        for (const lang of ["id", "en"] as const)
            expect([...codes].filter((kode) => !TS[lang].reason[kode])).toEqual([]);
    });
});
