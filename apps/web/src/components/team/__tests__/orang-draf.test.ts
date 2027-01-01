import { describe, expect, it } from "vitest";
import { drafOrang, gabungOrang, kirimanOrang, setelHak, type DrafOrang } from "../orang-draf";

const awal: DrafOrang = {
    nama: "Wulan Contoh",
    kode: "WAS",
    jabatan: "anggota",
    divisi: "ASO",
    status: "aktif",
    seelabs: "was",
    hak: { tp: false },
};

describe("one person's unsaved edits", () => {
    it("starts from what is stored", () => {
        expect(
            drafOrang({ nama: "Siti", kode: null, divisi: null, status: "cuti", seelabsAkun: null }, "bendahara"),
        ).toEqual({
            nama: "Siti",
            kode: "",
            jabatan: "bendahara",
            divisi: "",
            status: "cuti",
            seelabs: "",
            hak: {},
        });
    });
    it("takes over a colleague's change and keeps mine, right by right", () => {
        const punyaku = { ...awal, seelabs: "wulan", hak: { tp: false, audit: true } };
        const kini = { ...awal, status: "cuti" as const, hak: { tim: true } };
        expect(gabungOrang(awal, punyaku, kini)).toEqual({
            ...awal,
            status: "cuti",
            seelabs: "wulan",
            hak: { tim: true, audit: true },
        });
    });
    it("sends only what differs, and null for an exception I dropped", () => {
        expect(kirimanOrang(awal, awal)).toEqual({});
        expect(kirimanOrang(awal, { ...awal, seelabs: " wulan ", hak: { audit: true } })).toEqual({
            seelabs: "wulan",
            hak: { tp: null, audit: true },
        });
        expect(kirimanOrang(awal, { ...awal, divisi: "" })).toEqual({ divisi: null });
    });
    it("sends a name without loose spaces, and a new code", () => {
        expect(kirimanOrang(awal, { ...awal, nama: " Wulan  Contoh " })).toEqual({});
        expect(kirimanOrang(awal, { ...awal, nama: "Wulan Baru", kode: "WUL" })).toEqual({
            nama: "Wulan Baru",
            kode: "WUL",
        });
    });
    it("leaves the division to the head role that brings it", () => {
        expect(kirimanOrang(awal, { ...awal, jabatan: "kepala-ARD", divisi: "ADC" })).toEqual({
            jabatan: "kepala-ARD",
        });
    });
    it("a switch back to what the position gives is no exception", () => {
        const wulan = { tier: "asisten" as const, badges: [], divisi: "ASO" };
        expect(setelHak(wulan, { tp: false }, "tp", true)).toEqual({});
        expect(setelHak(wulan, {}, "pair", false)).toEqual({ pair: false });
        expect(setelHak(wulan, { pair: false }, "pair", true)).toEqual({});
        expect(setelHak(wulan, {}, "audit", true)).toEqual({ audit: true });
    });
});
