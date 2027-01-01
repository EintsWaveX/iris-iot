import { describe, expect, it } from "vitest";
import { journeyFrom } from "../../components/shared/Instruments";

describe("journeyFrom", () => {
    it("a module attended twice shows its newest session, the one a click opens (the list is newest first)", () => {
        const list = [
            { modul: 1, status: "selesai", rataRata: 88 },
            { modul: 1, status: "selesai", rataRata: 40 },
        ];
        expect(journeyFrom(list, null)[0]).toEqual({ m: 1, state: "done", score: 88 });
    });
});
