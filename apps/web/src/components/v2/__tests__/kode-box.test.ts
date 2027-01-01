import { describe, expect, it } from "vitest";
import { hapusKotak, isiKotak } from "../KodeBox";

describe("isiKotak: typing or pasting into a row of one-character boxes", () => {
    it.each([
        ["one digit moves on", "", 4, 0, "4", "angka", "4", 1],
        ["all four pasted at once", "", 4, 0, "4721", "angka", "4721", 3],
        ["only digits count", "", 4, 0, "47 a2-1", "angka", "4721", 3],
        ["more than fits is cut", "", 4, 2, "4721", "angka", "  47", 3],
        ["letters go upper case", "", 3, 0, "lad", "huruf", "LAD", 2],
        ["a digit is no letter: nothing changes", "LA", 3, 2, "7", "huruf", "LA", 2],
        ["typing over a box", "LAD", 3, 1, "x", "huruf", "LXD", 2],
        ["clearing the middle keeps the last", "LAD", 3, 1, "", "huruf", "L D", 1],
    ] as const)("%s", (_, value, n, i, ketik, jenis, hasil, ke) => {
        expect(isiKotak(value, n, i, ketik, jenis)).toEqual({ value: hasil, ke });
    });
});

it("hapusKotak empties one box and keeps the others in place", () => {
    expect(hapusKotak("LAD", 0)).toBe(" AD");
    expect(hapusKotak("LAD", 2)).toBe("LA");
});

describe("a Kode CaAs: a letter, then digits", () => {
    it.each([
        ["", 0, "e", "E", 1],
        ["", 0, "7", "", 0],
        ["E", 1, "x", "E", 1],
        ["E", 1, "0", "E0", 2],
        ["", 0, "Kode: T-42", "K42", 2],
        ["", 0, "t 42", "T42", 2],
    ] as const)("%j, box %i, %j", (value, i, ketik, hasil, ke) => {
        expect(isiKotak(value, 3, i, ketik, ["huruf", "angka"])).toEqual({ value: hasil, ke });
    });
});
