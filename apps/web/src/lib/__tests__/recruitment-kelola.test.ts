/** Kelola (phase 3l): rights that need each other, settings that follow a right, and the registration and attendance settings. */
import { describe, expect, it } from "vitest";
import { absensiBukaJam } from "../recruitment/gates";
import { PENDAFTARAN_DEF, cekPendaftaran, daftarAngkatan } from "../recruitment/registration";
import { HAK_BAWAAN, cekHakConfig, hakRekrutmen, pelakuDari, ubahHak } from "../recruitment/rights";
import { SETTINGS, SETTING_KEYS, bolehUbah, type SettingKey } from "../recruitment/settings";
import type { CommitteeDivision } from "../recruitment/types";
import { cekBiodataFormulir } from "../recruitment/validate";

const BIASA = { tier: "asisten" as const, badges: [] };

describe("ubahHak", () => {
    it("brings what a right needs", () => {
        const c = ubahHak(ubahHak(HAK_BAWAAN, "candidates", "pdd", false), "approve", "pdd", true);
        expect(["approve", "documents", "candidates"].map((k) => c.peran[k as "approve"].includes("pdd"))).toEqual([
            true,
            true,
            true,
        ]);
    });
    it("takes away what cannot work without it", () => {
        const c = ubahHak(HAK_BAWAAN, "candidates", "admin", false);
        expect(["approve", "documents", "candidates"].map((k) => c.peran[k as "approve"].includes("admin"))).toEqual([
            false,
            false,
            false,
        ]);
        expect(ubahHak(HAK_BAWAAN, "cuttingPropose", "ketua", false).peran.cuttingLock).not.toContain("ketua");
        expect(c.peran.approve).toContain("ketua");
    });
    it("leaves the table it was given alone", () => {
        const awal = structuredClone(HAK_BAWAAN);
        ubahHak(HAK_BAWAAN, "bank", "pdd", true);
        expect(HAK_BAWAAN).toEqual(awal);
    });
    it("a saved table is completed the same way, and the default already is", () => {
        const peran = { ...HAK_BAWAAN.peran, approve: ["pdd" as const] };
        expect(cekHakConfig({ semua: false, peran })?.peran.documents).toContain("pdd");
        expect(cekHakConfig(HAK_BAWAAN)).toEqual(HAK_BAWAAN);
    });
});

describe("a setting follows a right", () => {
    /** Who could change each setting before (v1). */
    const DULU: Record<string, CommitteeDivision[]> = {
        docs: ["ketua", "admin"],
        kodeCaas: ["ketua", "admin"],
        pendaftaran: ["ketua", "admin"],
        words: ["ketua", "akademik"],
        cutting: ["ketua", "akademik"],
        wawancara: ["ketua", "akademik"],
        mengajar: ["ketua", "akademik"],
        varian: ["ketua", "akademik"],
        tubes: ["ketua", "akademik"],
        tubesNilai: ["ketua", "akademik"],
        tim: ["ketua", "akademik"],
        penilaian: ["ketua", "akademik"],
        plotting: ["ketua", "akademik", "admin"],
        konsol: ["ketua", "akademik", "admin"],
        penerimaan: ["ketua", "akademik", "admin"],
        qr: ["ketua", "acara", "admin"],
        kehadiran: ["ketua", "acara", "admin"],
        codeWindow: ["ketua", "akademik", "admin"],
    };
    const DIVISI = ["ketua", "wakil", "acara", "akademik", "logistik", "admin", "pdd"] as const;
    it("covers every setting", () => expect(Object.keys(DULU).sort()).toEqual([...SETTING_KEYS].sort()));
    for (const [key, siapa] of Object.entries(DULU))
        it(`${key}: the same seats as before`, () => {
            const boleh = DIVISI.filter((division) =>
                bolehUbah(key as SettingKey, {
                    hak: hakRekrutmen(pelakuDari(BIASA, { division, isKoor: false })),
                }),
            );
            expect(boleh).toEqual(siapa);
        });
    it("moves with the table", () => {
        const c = ubahHak(HAK_BAWAAN, "bank", "pdd", true);
        const hak = hakRekrutmen(pelakuDari(BIASA, { division: "pdd", isKoor: false }), c);
        expect([bolehUbah("words", { hak }), bolehUbah("docs", { hak }), bolehUbah("docs", null)]).toEqual([
            true,
            false,
            false,
        ]);
    });
});

describe("pendaftaran", () => {
    it("takes its own default", () => expect(cekPendaftaran(PENDAFTARAN_DEF)).toEqual(PENDAFTARAN_DEF));
    it("may have no form and no group, and only https links", () => {
        const c = (x: object) => cekPendaftaran({ ...PENDAFTARAN_DEF, ...x });
        expect(c({ formulir: " ", grupLine: "" })).toMatchObject({ formulir: "", grupLine: "" });
        for (const formulir of ["http://forms.gle/x", "javascript:alert(1)", "forms.gle/x", "https://", 5])
            expect(c({ formulir })).toBeNull();
        expect(c({ dari: 2027, sampai: 2026 })).toBeNull();
        expect(c({ target: 0 })).toBeNull();
    });
    it("decides which years a CaAs may come from", () => {
        const isi = {
            angkatan: 2027,
            prodi: "tt",
            kelas: "TT-51-01",
            phone: "081200000000",
            lineId: "x",
            mkIot: true,
        };
        expect(cekBiodataFormulir(isi, ["tt"], daftarAngkatan({ dari: 2024, sampai: 2026 }))).toMatchObject({
            field: "angkatan",
        });
        expect(cekBiodataFormulir(isi, ["tt"], daftarAngkatan({ dari: 2025, sampai: 2027 })).ok).toBe(true);
    });
});

describe("kehadiran", () => {
    it("opens that many minutes before the end", () => {
        expect([30, 45, 90].map((menit) => absensiBukaJam({ dayEnd: "21:00" }, menit))).toEqual([
            "20:30",
            "20:15",
            "19:30",
        ]);
    });
    it("has limits", () => {
        const c = SETTINGS.kehadiran.check;
        expect([c({ menit: 30 }), c({ menit: 4 }), c({ menit: 241 }), c({})]).toEqual([
            { menit: 30 },
            null,
            null,
            null,
        ]);
    });
});
