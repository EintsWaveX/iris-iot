import { describe, expect, it } from "vitest";
import { GAGAL_SEHARI, KODE_CAAS_DEF, cekKodeCaas, kodeBaru, kunciCaas, rapikanKode } from "../recruitment/kode-caas";

const T0 = Date.parse("2026-11-17T18:00:00+07:00");
const lalu = (...detik: number[]) => detik.map((d) => new Date(T0 - d * 1000));

describe("rapikanKode", () => {
    it("reads a code however it was typed, and nothing else", () => {
        expect(["e07", " T 42 ", "B0815"].map(rapikanKode)).toEqual(["E07", "T42", "B0815"]);
        expect(["E7", "07E", "EE7", "E07a", "E12345", "", null, 7].map(rapikanKode)).toEqual(Array(8).fill(null));
    });
});

describe("kodeBaru", () => {
    it("is the jurusan's letter and two random digits, never one in use", () => {
        expect(kodeBaru(KODE_CAAS_DEF, "te", new Set(), () => 7)).toBe("E07");
        expect(kodeBaru(KODE_CAAS_DEF, "tb", new Set(["B00", "B01"]), () => 0)).toBe("B02");
        const semua = new Set<string>();
        for (let i = 0; i < 100; i++)
            semua.add(kodeBaru(KODE_CAAS_DEF, "tt", semua, (n) => Math.floor(Math.random() * n))!);
        expect(semua.size).toBe(100);
        expect(kodeBaru(KODE_CAAS_DEF, "tt", semua, () => 0)).toBeNull();
        expect(kodeBaru({ ...KODE_CAAS_DEF, digit: 3 }, "tt", semua, () => 42)).toBe("T042");
    });
    it("has no letter for a jurusan that is not in the list", () => {
        expect(kodeBaru(KODE_CAAS_DEF, "xx", new Set(), () => 0)).toBeNull();
        expect(kodeBaru(KODE_CAAS_DEF, undefined, new Set(), () => 0)).toBeNull();
    });
});

describe("cekKodeCaas", () => {
    const jurusan = KODE_CAAS_DEF.jurusan;
    it("cleans what the card sends", () => {
        expect(cekKodeCaas(KODE_CAAS_DEF)).toEqual(KODE_CAAS_DEF);
        expect(
            cekKodeCaas({
                digit: 3,
                jurusan: [{ prodi: "te", huruf: "l", nama: "  Teknik   Elektro ", x: 1 }],
            }),
        ).toEqual({ digit: 3, jurusan: [{ prodi: "te", huruf: "L", nama: "Teknik Elektro" }] });
    });
    it("refuses two jurusan with one letter, an empty list and a digit count nobody can guard", () => {
        expect(cekKodeCaas({ digit: 2, jurusan: [...jurusan, { prodi: "ti", huruf: "E", nama: "TI" }] })).toBeNull();
        expect(cekKodeCaas({ digit: 2, jurusan: [...jurusan, { prodi: "te", huruf: "I", nama: "TI" }] })).toBeNull();
        expect(cekKodeCaas({ digit: 2, jurusan: [] })).toBeNull();
        for (const digit of [1, 5, 2.5, "2"]) expect(cekKodeCaas({ digit, jurusan })).toBeNull();
        expect(cekKodeCaas({ digit: 2, jurusan: [{ prodi: "te", huruf: "É", nama: "x" }] })).toBeNull();
        expect(cekKodeCaas(null)).toBeNull();
    });
});

describe("kunciCaas", () => {
    it("gives two tries, then waits 30 s, doubling up to 30 minutes", () => {
        expect(kunciCaas(lalu(), T0)).toEqual({ sisa: 2, detik: 0 });
        expect(kunciCaas(lalu(5), T0)).toEqual({ sisa: 1, detik: 0 });
        expect(kunciCaas(lalu(5, 9), T0)).toEqual({ sisa: 0, detik: 25 });
        expect(kunciCaas(lalu(31, 40), T0)).toEqual({ sisa: 2, detik: 0 });
        expect(kunciCaas(lalu(0, 40, 80, 90), T0)).toEqual({ sisa: 0, detik: 60 });
        expect(kunciCaas(lalu(...Array(40).fill(0)), T0).detik).toBe(1800);
    });
    it("has a cap a day", () => {
        expect(GAGAL_SEHARI).toBe(10);
    });
});
