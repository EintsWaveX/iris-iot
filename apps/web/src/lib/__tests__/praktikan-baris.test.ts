import { describe, expect, it } from "vitest";
import { bacaSheet, bacaTempel, cekBaris, salahNim } from "../praktikan-baris";

describe("bacaTempel", () => {
    it("reads tab, comma and semicolon rows, skips blank ones", () => {
        expect(
            bacaTempel("999000000001\tAda Satu\tInternasional\n\n9990000002, Dua Koma\n9990000003;Tiga;Reguler"),
        ).toEqual([
            { i: 1, nim: "999000000001", nama: "Ada Satu", kelas: "internasional" },
            { i: 2, nim: "9990000002", nama: "Dua Koma", kelas: "reguler" },
            { i: 3, nim: "9990000003", nama: "Tiga", kelas: "reguler" },
        ]);
    });
});

describe("bacaSheet", () => {
    it("finds the header, takes numbers as NIM, and the sheet's name as the class", () => {
        const data = [
            ["Daftar"],
            ["No", "NIM", "Nama Mahasiswa"],
            [1, 9990000001, " Ada  Satu "],
            [null, null, null],
            [2, "9990 000002", "Dua"],
        ];
        expect(bacaSheet("Kelas Inter", data)).toEqual([
            { sheet: "Kelas Inter", i: 3, nim: "9990000001", nama: "Ada Satu", kelas: "internasional" },
            { sheet: "Kelas Inter", i: 5, nim: "9990000002", nama: "Dua", kelas: "internasional" },
        ]);
    });
    it("a class column wins over the sheet's name", () => {
        expect(
            bacaSheet("Inter", [
                ["nim", "name", "class"],
                ["9990000001", "A", "Regular"],
                ["9990000002", "B", ""],
            ])!.map((r) => r.kelas),
        ).toEqual(["reguler", "internasional"]);
    });
    it("no NIM and name columns: null", () => expect(bacaSheet("x", [["a", "b"]])).toBeNull());
});

describe("cekBaris", () => {
    it("says why a row is left out", () => {
        const r = (nim: string, nama = "Nama") => ({ i: 1, nim, nama, kelas: "reguler" as const });
        const rows = [r("123"), r("9990000001"), r("9990000002", " "), r("9990000003"), r("9990000003")];
        expect(cekBaris(rows, new Set(["9990000001"])).map((x) => x.err)).toEqual([
            "errNim",
            "errTaken",
            "errName",
            null,
            "errDup",
        ]);
    });
});

describe("salahNim", () => {
    it("empty is not wrong yet; digits, length and a known NIM are", () => {
        expect(
            ["", "12a", "123", "9990000001", "999000000009"].map((n) => salahNim(n, new Set(["9990000001"]))),
        ).toEqual([null, "nimErrDigits", "nimErrLen", "nimErrTaken", null]);
    });
});
