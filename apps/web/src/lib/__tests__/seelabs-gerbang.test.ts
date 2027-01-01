import { describe, expect, it } from "vitest";
import { berakhir, BAWAAN_GERBANG, setGerbangSah, uraiSetGerbang } from "../seelabs-gerbang";

const T = Date.parse("2026-12-29T19:00:00+07:00");
const mnt = (n: number) => new Date(T + n * 60_000);
const set = { ...BAWAAN_GERBANG, nyala: true };

describe("the gate's settings", () => {
    it("is off, with 15 minutes, unless somebody says otherwise", () => {
        expect(uraiSetGerbang(null)).toEqual({
            nyala: false,
            diamMenit: 15,
            ingatMenit: 2,
            tutupDetik: 60,
            hilangMenit: 5,
        });
    });
    it("is on only for a real true, and a broken number falls back", () => {
        const s = uraiSetGerbang({ nyala: "ya", diamMenit: "x", tutupDetik: 1e9, hilangMenit: 0 });
        expect(s).toEqual(BAWAAN_GERBANG);
        expect(uraiSetGerbang({ nyala: true, diamMenit: 30 })).toEqual({ ...set, diamMenit: 30 });
    });
    it("accepts only whole numbers in range, and a warning shorter than the wait", () => {
        expect(setGerbangSah(set)).toEqual(set);
        expect(setGerbangSah({ ...set, diamMenit: 4 })).toBeNull();
        expect(setGerbangSah({ ...set, diamMenit: 121 })).toBeNull();
        expect(setGerbangSah({ ...set, diamMenit: 15.5 })).toBeNull();
        expect(setGerbangSah({ ...set, diamMenit: 5, ingatMenit: 5 })).toBeNull();
        expect(setGerbangSah({ ...set, nyala: 1 })).toBeNull();
        expect(setGerbangSah(null)).toBeNull();
    });
});

describe("when a turn ends by itself", () => {
    const T0 = mnt(0);
    it("three hours after it began, however busy: no longer than the sign-in at IRIS it came from", () => {
        expect(berakhir({ mulai: T0, aktif: mnt(179), denyut: mnt(179), tutup: null }, set)).toEqual({
            pada: mnt(180),
            cara: "lama",
        });
    });
    it("after the quiet minutes, counted from the last key or click", () => {
        expect(berakhir({ mulai: T0, aktif: mnt(0), denyut: mnt(14), tutup: null }, set)).toEqual({
            pada: mnt(15),
            cara: "diam",
        });
    });
    it("soon after the tab closed", () => {
        expect(berakhir({ mulai: T0, aktif: mnt(3), denyut: mnt(3), tutup: mnt(4) }, set)).toEqual({
            pada: mnt(5),
            cara: "tutup",
        });
    });
    it("when the browser went silent without saying goodbye", () => {
        expect(berakhir({ mulai: T0, aktif: mnt(3), denyut: mnt(3), tutup: null }, set)).toEqual({
            pada: mnt(8),
            cara: "hilang",
        });
    });
});
