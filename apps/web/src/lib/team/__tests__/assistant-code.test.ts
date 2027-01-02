import { describe, expect, it } from "vitest";
import { CODE_WINDOW_OFF, checkCodeWindow, kodeKembali, kodeLepas, sudahPergi, windowState } from "../assistant-code";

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

describe("when an Asisten may ask for another code", () => {
    const w = { opens: "2027-08-01T01:00:00.000Z", closes: "2027-08-20T16:59:00.000Z", oddOnly: true, toldDays: 30 };
    const at = (iso: string, x = w, beforeOdd = true) => windowState(x, Date.parse(iso), beforeOdd);
    it("between the two times, and not before or after", () => {
        expect(at("2027-07-31T00:00:00Z")).toBe("soon");
        expect(at("2027-08-01T01:00:00Z")).toBe("open");
        expect(at("2027-08-20T16:59:00Z")).toBe("closed");
    });
    it("without an end until somebody closes it, without a start never", () => {
        expect(at("2029-01-01T00:00:00Z", { ...w, closes: null as never })).toBe("open");
        expect(windowState(CODE_WINDOW_OFF, Date.now(), true)).toBe("closed");
    });
    it("only before an odd semester, unless that rule is off", () => {
        expect(at("2027-08-02T00:00:00Z", w, false)).toBe("odd");
        expect(at("2027-07-31T00:00:00Z", w, false)).toBe("odd");
        expect(at("2027-08-02T00:00:00Z", { ...w, oddOnly: false }, false)).toBe("open");
        expect(at("2027-09-02T00:00:00Z", w, false)).toBe("closed");
    });
    it("takes times, or none, in the right order", () => {
        expect(checkCodeWindow(w)).toEqual(w);
        expect(checkCodeWindow(CODE_WINDOW_OFF)).toEqual(CODE_WINDOW_OFF);
        expect(checkCodeWindow({ ...w, closes: w.opens })).toBeNull();
        expect(checkCodeWindow({ ...w, opens: "besok" })).toBeNull();
        expect(checkCodeWindow({ ...w, opens: null })).toBeNull();
        expect(checkCodeWindow({ ...w, oddOnly: "ya" })).toBeNull();
        expect(checkCodeWindow({ ...w, toldDays: 0 })).toBeNull();
        expect(checkCodeWindow({ ...w, toldDays: undefined })).toBeNull();
    });
});
