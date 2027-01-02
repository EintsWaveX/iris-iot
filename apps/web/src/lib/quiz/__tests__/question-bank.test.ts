import { describe, expect, it } from "vitest";
import { SOAL_MODUL4 } from "../../../content/kuis/modul4";
import { BATAS_TEKS, cekBank, isiBank, MAKS_SOAL } from "../question-bank";
import type { SoalKuis } from "../types";

const soal = (x: Partial<SoalKuis> = {}): SoalKuis => ({
    id: "a",
    tipe: "A",
    nomor: 1,
    benar: 1,
    teks: { id: "Soal", en: "Question" },
    pilihan: { id: ["1", "2", "3", "4"], en: ["1", "2", "3", "4"] },
    penjelasan: { id: "Sebab", en: "Because" },
    ...x,
});

describe("the quiz's question bank", () => {
    it("takes the built-in questions as they are, and counts them", () => {
        // To the letter: a save tells what changed by comparing the two.
        expect(JSON.stringify(cekBank(SOAL_MODUL4))).toBe(JSON.stringify(SOAL_MODUL4));
        expect(isiBank(SOAL_MODUL4)).toEqual({ semua: 25, A: 5, B: 5, C: 5, D: 5, E: 5 });
    });

    it("puts the types in order, numbers each from 1, and drops what does not belong", () => {
        const baru = cekBank([
            { ...soal({ id: "b1", tipe: "B", nomor: 9 }), lain: "x" },
            soal({ id: "a1", nomor: 4, teks: { id: "  Satu ", en: "One" } }),
            soal({ id: "a2", nomor: 4 }),
        ]);
        expect(baru?.map((s) => [s.id, s.tipe, s.nomor])).toEqual([
            ["a1", "A", 1],
            ["a2", "A", 2],
            ["b1", "B", 1],
        ]);
        expect(baru?.[0].teks.id).toBe("Satu");
        expect(baru?.[2]).not.toHaveProperty("lain");
    });

    it("refuses a bank a game could not be played with", () => {
        const pilihan = (id: string[], en = id) => ({ pilihan: { id, en } });
        for (const x of [
            null,
            [],
            [soal(), soal()], // one id twice
            [soal({ id: "" })],
            [soal({ tipe: "F" as never })],
            [soal({ benar: 4 })],
            [soal({ benar: 1.5 })],
            [soal({ teks: { id: "Soal", en: " " } })],
            [soal({ penjelasan: { id: "", en: "Because" } })],
            [soal({ teks: { id: "x".repeat(BATAS_TEKS.teks + 1), en: "Question" } })],
            [soal(pilihan(["1", "2", "3"]))],
            [soal(pilihan(["1", "2", "3", "3 "]))],
            [soal(pilihan(["1", "2", "3", ""]))],
            [soal({ benar: 0, ...pilihan(["1", "2"], ["1", "2", "3", "4"]) })],
            Array.from({ length: MAKS_SOAL + 1 }, (_, i) => soal({ id: `s${i}` })),
        ])
            expect(cekBank(x)).toBeNull();
        expect(cekBank([soal({ benar: 1, ...pilihan(["Benar", "Salah"]) })])).toHaveLength(1);
    });
});
