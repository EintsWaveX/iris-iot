import { describe, expect, it } from "vitest";
import { PENILAIAN_DEFAULT, belumDikirim, checkPenilaian, patutCek } from "../recruitment/penilaian";
import type { StatRow } from "../recruitment/score-api";

const soal = (x: Partial<StatRow>) => ({ id: 1, voided: false, n: 5, m: 0, pv: 1 / 7, ...x }) as StatRow;

describe("the penilaian setting", () => {
    it("takes the built-in values, and only whole numbers inside the limits", () => {
        expect(checkPenilaian(PENILAIAN_DEFAULT)).toEqual(PENILAIAN_DEFAULT);
        for (const buruk of [
            null,
            [],
            {},
            { ...PENILAIAN_DEFAULT, cekPersen: 4 },
            { ...PENILAIAN_DEFAULT, cekPersen: 51 },
            { ...PENILAIAN_DEFAULT, cekOrang: 2.5 },
            { ...PENILAIAN_DEFAULT, judgeDiam: 59 },
            { ...PENILAIAN_DEFAULT, judgeTutup: "15" },
        ])
            expect(checkPenilaian(buruk)).toBeNull();
        expect(checkPenilaian({ ...PENILAIAN_DEFAULT, lain: 1 })).toEqual(PENILAIAN_DEFAULT);
    });
});

describe("a question worth a look", () => {
    it("needs enough people and few right answers, and is not voided", () => {
        expect(patutCek(soal({}), PENILAIAN_DEFAULT)).toBe(true);
        expect(patutCek(soal({ n: 4 }), PENILAIAN_DEFAULT)).toBe(false);
        // 1 of 5 is 20%, which is not less than 20%; nobody of 5 is under any percent.
        expect(patutCek(soal({ m: 1 }), PENILAIAN_DEFAULT)).toBe(false);
        expect(patutCek(soal({}), { ...PENILAIAN_DEFAULT, cekPersen: 5 })).toBe(true);
        expect(patutCek(soal({ voided: true }), PENILAIAN_DEFAULT)).toBe(false);
        expect(patutCek(soal({ m: 1 }), { ...PENILAIAN_DEFAULT, cekPersen: 30 })).toBe(true);
    });
});

describe("drafts that were never sent", () => {
    const awal = new Map([
        [1, "int main(){}"],
        [2, ""],
    ]);
    it("counts a dealt problem whose code no Submit carries", () => {
        const draf = [
            { problemId: 1, code: "int main(){return 1;}" },
            { problemId: 2, code: "x" },
        ];
        expect(belumDikirim(draf, [], awal)).toHaveLength(2);
        expect(belumDikirim(draf, [{ problemId: 1, code: "int main(){return 1;}" }], awal)).toHaveLength(1);
        // The same code sent for another problem says nothing about this one.
        expect(belumDikirim(draf, [{ problemId: 1, code: "x" }], awal)).toHaveLength(2);
    });
    it("leaves out the starter, an empty box and a problem that was not dealt", () => {
        const draf = [
            { problemId: 1, code: "int main(){}\n" },
            { problemId: 2, code: "  \n" },
            { problemId: 9, code: "x" },
        ];
        expect(belumDikirim(draf, [], awal)).toHaveLength(0);
    });
});
