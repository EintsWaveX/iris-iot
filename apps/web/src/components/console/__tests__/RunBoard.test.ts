import { afterEach, describe, expect, it } from "vitest";
import { aturKelompokDari } from "../../../lib/session/group-number";
import { kolomDari, type Matriks } from "../RunBoard";

const file = (slug: string) => ({
    slug,
    path: `${slug}.ino`,
    blank: [1, 2, 3, 4, 5, 6].map((nomor) => ({
        nomor,
        soal: `m1.${slug}.${nomor}`,
        baris: nomor,
        kode: "",
    })),
});
const labels = (...slugs: string[]) =>
    kolomDari({ modul: 1, berkas: slugs.map(file), sel: {} } as Matriks).map((k) => k.label);

describe("the blanks' labels", () => {
    afterEach(() => aturKelompokDari(0));
    it("keep their own numbers in a parallel session, whose groups are stored from 4", () => {
        aturKelompokDari(3);
        expect(labels("ble_central", "ble_peripheral")).toEqual([
            "C1",
            "C2",
            "C3",
            "C4",
            "C5",
            "C6",
            "P1",
            "P2",
            "P3",
            "P4",
            "P5",
            "P6",
        ]);
        expect(labels("ble_central")).toEqual(["1", "2", "3", "4", "5", "6"]);
    });
});
