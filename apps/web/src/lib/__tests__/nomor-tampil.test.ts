import { afterEach, describe, expect, it } from "vitest";
import { aturKelompokDari, pakuKelompokDari, tampil } from "../nomor-tampil";
import { namaKelompok } from "../kelompok-nama";

afterEach(() => aturKelompokDari(0));

describe("the group number people see", () => {
    it("is the stored number when no parallel session is in view", () => {
        expect(tampil(4)).toBe(4);
    });
    it("restarts from 1 in a session stored after others", () => {
        aturKelompokDari(3);
        expect(tampil(4)).toBe(1);
        expect(tampil(5)).toBe(2);
    });
    it("a page about a past session keeps its own numbers while the running one sets its own", () => {
        pakuKelompokDari(5);
        aturKelompokDari(0);
        expect(tampil(6)).toBe(1);
        pakuKelompokDari(0);
        aturKelompokDari(5);
        expect(tampil(6)).toBe(6);
        pakuKelompokDari(null);
        expect(tampil(6)).toBe(1);
    });
    it("never turns a number at or below the offset into 0 or less", () => {
        aturKelompokDari(3);
        expect(tampil(2)).toBe(2);
    });
    it("the star name follows the shown number, and 'Kelompok 1' is no custom name", () => {
        aturKelompokDari(3);
        expect(namaKelompok(4, "Kelompok 1")).toBe("Vela");
        expect(namaKelompok(4, "Tim Hebat")).toBe("Tim Hebat");
    });
});
