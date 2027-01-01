import { describe, expect, it } from "vitest";
import { kodeKembali, kodeLepas, sudahPergi } from "../kode-asisten";

const o = (nim: string, nama: string, kode: string, status = "aktif") => ({
    nim,
    nama,
    kode,
    status,
});

describe("codes of who left", () => {
    it("only who is inactive or an alumnus has left", () => {
        expect(["aktif", "cuti", "nonaktif", "alumni"].filter(sudahPergi)).toEqual(["nonaktif", "alumni"]);
    });
    it("a code given on keeps its letters and gets the next number", () => {
        expect(kodeLepas("ABC", ["ABC", "ABD-1"])).toBe("ABC-1");
        expect(kodeLepas("ABC", ["ABC", "ABC-1", "ABC-9", "ABC-10"])).toBe("ABC-11");
    });
    it("who comes back keeps a code that still is theirs alone", () => {
        const ayu = o("1", "Ayu Contoh", "AYU", "alumni");
        expect(kodeKembali(ayu, [ayu, o("2", "Bimo Contoh", "BIM")])).toBeNull();
    });
    it("and gets one from the name when it was given on, or somebody here has it", () => {
        const lepas = o("1", "Ayu Contoh", "AYU-1", "alumni"),
            kembar = o("3", "Bimo Contoh", "BIM", "alumni");
        const semua = [lepas, kembar, o("2", "Orang Baru", "AYU"), o("4", "Orang Lain", "BIM")];
        expect(kodeKembali(lepas, semua)).toMatch(/^[A-Z]{3}$/);
        expect(semua.map((x) => x.kode)).not.toContain(kodeKembali(lepas, semua));
        expect(kodeKembali(kembar, semua)).toMatch(/^[A-Z]{3}$/);
    });
});
