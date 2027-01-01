/** The Tubes sums, against rows of the committee's workbook "Penilaian Tubes IRIS", and what a sheet and a plotting still owe. */
import { describe, expect, it } from "vitest";
import {
    cekDeskripsi,
    cekTubesNilai,
    gabung,
    gantiTingkat,
    jamGiliran,
    kurangTb,
    masalahPlot,
    satukan,
    sistemIot,
    terap,
    totalAnggota,
    type IsiTb,
} from "../recruitment/tubes-nilai";
import { TUBES_NILAI } from "../recruitment/tubes-bawaan";

const A = TUBES_NILAI;
const g1 = { kreativitas: 90, flowchart: 45, kesesuaian: 80, alat: 80 };
const org = (p: number, k: number, hadir: "hadir" | "izin" | "alpa" = "hadir") => ({ p, k, hadir });
const isi = (x: Partial<IsiTb> = {}): IsiTb => ({
    g: { ...g1 },
    b: 0,
    m: { 1: { p: 65, k: 80 } },
    cek: [],
    tanya: [],
    note: "",
    ...x,
});

describe("the sums of the workbook", () => {
    it("is the mean of the group criteria, then 30 / 30 / 40", () => {
        expect(sistemIot(g1, A)).toBe(73.75);
        expect(totalAnggota(org(65, 80), 73.75, 0, A)).toBe(73);
        expect(totalAnggota(org(90, 80), 73.75, 0, A)).toBe(80.5);
    });
    it("counts Pemahaman as 0 for Izin and Alpa, and keeps Pengerjaan", () => {
        expect(totalAnggota(org(90, 90, "izin"), 78.75, 0, A)).toBe(58.5);
        expect(totalAnggota(org(90, 90, "alpa"), 78.75, 0, A)).toBe(58.5);
    });
    it("adds the Bonus on top and stops at 100", () => {
        expect(totalAnggota(org(90, 90), 78.75, 100, A)).toBe(95.5);
        const berat = { ...A, bobot: { ...A.bobot, b: 20 } };
        expect(totalAnggota(org(90, 90), 90, 100, berat)).toBe(100);
    });
    it("has no Sistem IoT before every criterion has a level", () => {
        expect(sistemIot({ kreativitas: 90 }, A)).toBeNull();
    });
});

describe("two examiners", () => {
    const lain = isi({ g: { ...g1, kreativitas: 65 }, m: { 1: { p: 85, k: 80 } } });
    it("takes the mean per criterion and names a gap above the limit", () => {
        const x = gabung({ NAS: isi(), GAC: lain }, {}, A);
        expect(x.nilai).toMatchObject({ "g:kreativitas": 77.5, "p:1": 75, "k:1": 80, b: 0 });
        expect(x.beda).toEqual([{ key: "g:kreativitas", oleh: { NAS: 90, GAC: 65 } }]);
    });
    it("takes a gap of exactly the limit as none", () => {
        expect(gabung({ NAS: isi(), GAC: isi({ m: { 1: { p: 85, k: 80 } } }) }, {}, A).beda).toEqual([]);
    });
    it("puts an agreed value in place of the mean", () => {
        const x = gabung({ NAS: isi(), GAC: lain }, { "g:kreativitas": 80 }, A);
        expect([x.nilai["g:kreativitas"], x.beda]).toEqual([80, []]);
    });
});

describe("what a sheet still owes", () => {
    const dua = [
        { id: 1, hadir: "hadir" as const },
        { id: 2, hadir: "izin" as const },
    ];
    it("asks no Pemahaman of somebody who was not there", () => {
        expect(kurangTb(isi({ m: { 1: { p: 65, k: 80 }, 2: { k: 45 } } }), dua, A)).toEqual([]);
    });
    it("names each thing that is missing", () => {
        expect(kurangTb({ ...isi(), g: {}, b: null, m: {} }, [...dua, { id: 3, hadir: null }], A)).toEqual([
            "p:1",
            "k:1",
            "k:2",
            "hadir:3",
            "p:3",
            "k:3",
            "g:kreativitas",
            "g:flowchart",
            "g:kesesuaian",
            "g:alat",
            "b",
        ]);
    });
});

describe("the plotting", () => {
    const jam = (h: number, m: number) => new Date(Date.UTC(2026, 11, 18, h - 7, m));
    const t = (a: Date, menit = 20): [Date, Date] => [a, new Date(a.getTime() + menit * 60_000)];
    it("gives the turns one after the other, with the break between them", () => {
        expect(jamGiliran(jam(13, 0), 2, { minutes: 20, jeda: 5 })).toEqual(t(jam(13, 50)));
    });
    it("compares the times as spans, so 13.00 and 13.10 clash and 13.00 and 13.20 do not", () => {
        const grup = (b: Date) => [
            { id: 1, penguji: ["NAS", "GAC"], giliran: t(jam(13, 0)) },
            { id: 2, penguji: ["NAS", "BAR"], giliran: t(b) },
        ];
        expect(masalahPlot(grup(jam(13, 10)), 2)).toEqual([{ jenis: "bentrok", siapa: "NAS", grup: [1, 2] }]);
        expect(masalahPlot(grup(jam(13, 20)), 2)).toEqual([]);
    });
    it("names a group without a table and one with too few examiners, counting a doubled one once", () => {
        expect(masalahPlot([{ id: 4, penguji: ["NAS", "NAS"], giliran: null }], 2)).toEqual([
            { jenis: "tanpaMeja", grup: [4] },
            { jenis: "kurang", grup: [4], n: 1 },
        ]);
    });
});

describe("the rules Akademik may change", () => {
    it("accepts its own default", () => {
        expect(cekTubesNilai(structuredClone(A))).toEqual(A);
    });
    it.each([
        ["weights that are not 100 together", (x: typeof A) => (x.bobot.p = 20)],
        ["levels that do not rise", (x: typeof A) => (x.tingkat[1] = 90)],
        ["a criterion twice", (x: typeof A) => (x.kriteria[1].key = x.kriteria[0].key)],
        ["a rubric with a text missing", (x: typeof A) => x.kriteria[0].ciri.pop()],
        ["no criterion", (x: typeof A) => (x.kriteria = [])],
        ["a stop before the end of the turn", (x: typeof A) => (x.henti = 10)],
        ["a question id twice", (x: typeof A) => (x.bank.b[0].id = x.bank.a[0].id)],
    ])("refuses %s", (_n, ubah) => {
        const x = structuredClone(A);
        ubah(x);
        expect(cekTubesNilai(x)).toBeNull();
    });
});

describe("cekDeskripsi", () => {
    const isi = { deskripsi: " Menyiram. ", usulan: [" Hujan ", ""], request: [], qna: [] };
    it("trims and drops empty lines", () =>
        expect(cekDeskripsi(isi)).toEqual({
            deskripsi: "Menyiram.",
            usulan: ["Hujan"],
            request: [],
            qna: [],
        }));
    it("refuses what is too long, too much or no text", () => {
        expect(cekDeskripsi({ ...isi, deskripsi: "x".repeat(4001) })).toBeNull();
        expect(cekDeskripsi({ ...isi, qna: Array(21).fill("a") })).toBeNull();
        expect(cekDeskripsi({ ...isi, qna: ["x".repeat(401)] })).toBeNull();
        expect(cekDeskripsi({ ...isi, qna: [1] })).toBeNull();
        expect(cekDeskripsi({ deskripsi: "a" })).toBeNull();
    });
});

describe("a change laid over a sheet", () => {
    it("goes key by key, and null or false takes one away", () => {
        const a = isi({ cek: ["x"], tanya: ["a1"] });
        const b = terap(a, {
            g: { alat: null, flowchart: 65 },
            m: { 1: { p: null }, 2: { k: 45 } },
            cek: { x: false, y: true },
            tanya: { a1: true },
            note: "n",
        });
        expect(b.g).toEqual({ kreativitas: 90, flowchart: 65, kesesuaian: 80 });
        expect(b.m).toEqual({ 1: { k: 80 }, 2: { k: 45 } });
        expect([b.b, b.cek, b.tanya, b.note]).toEqual([0, ["y"], ["a1"], "n"]);
        expect(a).toEqual(isi({ cek: ["x"], tanya: ["a1"] }));
        expect(terap(a, { b: null }).b).toBeNull();
    });
    it("two changes made one are the two in turn", () => {
        const a = { g: { alat: 45 }, b: 25, m: { 1: { p: 0 } }, cek: { x: true } };
        const b = {
            g: { alat: null, flowchart: 90 },
            m: { 1: { k: 45 }, 2: { p: 90 } },
            cek: { x: false },
        };
        expect(terap(isi(), satukan(a, b))).toEqual(terap(terap(isi(), a), b));
        expect(satukan(a, {})).toEqual(a);
    });
});

describe("other levels", () => {
    const teks = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, en: `t${i}` }));
    const a = structuredClone(TUBES_NILAI);
    a.tingkat = [0, 50, 100];
    a.rubrik = { pemahaman: teks(3), pengerjaan: teks(3), bonus: teks(2) };
    a.tingkatBonus = [0, 100];
    a.kriteria = [{ key: "x", label: { id: "X", en: "X" }, ciri: teks(3) }];

    it("take their texts along, and a new one starts with those of the one it came from", () => {
        const b = gantiTingkat(a, "tingkat", [
            { nilai: 0, dari: 0 },
            { nilai: 100, dari: 2 },
            { nilai: 80, dari: 2 },
        ]);
        expect(b.tingkat).toEqual([0, 80, 100]);
        for (const x of [b.rubrik.pemahaman, b.rubrik.pengerjaan, b.kriteria[0]!.ciri])
            expect(x.map((y) => y.id)).toEqual(["t0", "t2", "t2"]);
        expect([b.tingkatBonus, b.rubrik.bonus]).toEqual([a.tingkatBonus, a.rubrik.bonus]);
    });
    it("of the Bonus change only the Bonus", () => {
        const b = gantiTingkat(a, "tingkatBonus", [{ nilai: 10, dari: 1 }]);
        expect([b.tingkatBonus, b.rubrik.bonus.map((x) => x.id), b.tingkat]).toEqual([[10], ["t1"], a.tingkat]);
    });
});
