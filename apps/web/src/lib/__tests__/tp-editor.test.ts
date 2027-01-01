import { describe, expect, it } from "vitest";
import type { SoalTp, VarianTp } from "../tp";
import { sama, buangGambar, buangVarian, kosongPertama, pasangGambar, tambahVarian } from "../tp-editor";

const isi = (teks: string, kunci = "") => ({ teks, kunci });
const soal = (x: Partial<SoalTp> = {}): SoalTp => ({
    id: isi("Soal"),
    en: isi("Question"),
    ...x,
});
const varian = (kode: string, nama = ""): VarianTp => ({
    kode,
    nama,
    soal: Array.from({ length: 10 }, () => soal()),
});
const petunjuk = { id: "", en: "" };

describe("an image in a question's key", () => {
    it("is kept, and placed in the key of the language on screen", () => {
        const s = pasangGambar(soal({ id: isi("Soal", "Jawaban\n") }), "id", "data:1");
        expect(s.gambar).toEqual(["data:1"]);
        expect(s.id.kunci).toBe("Jawaban\n[[gambar 1]]");
        expect(s.en.kunci).toBe("");
    });
    it("is not placed twice when the key already places one", () => {
        const s = pasangGambar(soal({ gambar: ["a"], id: isi("Soal", "[[gambar 1]]") }), "id", "b");
        expect([s.gambar, s.id.kunci]).toEqual([["a", "b"], "[[gambar 1]]"]);
    });
    it("leaves with its marker, and the ones after it move up, in every language", () => {
        const k = "x\n[[gambar 1]]\ny\n[[gambar 2]]\n[[gambar 3]]";
        const s = buangGambar(soal({ gambar: ["a", "b", "c"], id: isi("S", k), en: isi("Q", k) }), 1);
        expect(s.gambar).toEqual(["a", "c"]);
        expect([s.id.kunci, s.en.kunci]).toEqual(Array(2).fill("x\n[[gambar 1]]\ny\n[[gambar 2]]"));
        expect(buangGambar(soal({ gambar: ["a"] }), 0)).not.toHaveProperty("gambar");
    });
});

describe("variants", () => {
    const d = {
        varian: [varian("A", "Satu"), varian("B")],
        pilih: [0, 1, 1, 0, 0, 0, 0, 0, 0, 0],
        petunjuk,
    };
    it("a new one starts as a copy, without the name", () => {
        const x = tambahVarian(d, 0);
        expect(x.varian.map((v) => [v.kode, v.nama])).toEqual([
            ["A", "Satu"],
            ["B", ""],
            ["C", ""],
        ]);
        expect(x.varian[2].soal).toEqual(d.varian[0].soal);
        expect(x.varian[2].soal[0]).not.toBe(d.varian[0].soal[0]);
    });
    it("five are the most", () => {
        let x = d;
        for (let i = 0; i < 9; i++) x = tambahVarian(x, 0);
        expect(x.varian).toHaveLength(5);
    });
    it("removing one renames the rest and moves its numbers to A", () => {
        const x = buangVarian({ ...tambahVarian(d, 1), pilih: [0, 1, 2, 0, 0, 0, 0, 0, 0, 0] }, 1);
        expect(x.varian.map((v) => v.kode)).toEqual(["A", "B"]);
        expect(x.pilih.slice(0, 3)).toEqual([0, 0, 1]);
    });
});

describe("sama", () => {
    it("compares by what is said", () => {
        expect(sama(soal({ gambar: ["a"] }), soal({ gambar: ["a"] }))).toBe(true);
        expect(sama(soal({ gambar: ["a"] }), soal())).toBe(false);
        expect(sama([1, 2], [1, 2, 3])).toBe(false);
        expect(sama({ a: undefined }, {})).toBe(true);
    });
});

describe("the first question without text", () => {
    it("counts Indonesian and English, not Mandarin", () => {
        const v = [varian("A"), varian("B")];
        expect(kosongPertama(v)).toBeNull();
        v[1].soal[3] = soal({ en: isi("  ") });
        expect(kosongPertama(v)).toEqual({ varian: 1, no: 4, bahasa: "en" });
    });
});
