import { describe, expect, it } from "vitest";
import { aturBawaan, aturJumlah, drafDari, gabungDraf, kirimanSlot, tingkatSlot, type BarisSlot } from "../slot-draf";
import type { MingguSlot } from "../penugasan-minggu";

const row = (x: Partial<BarisSlot> = {}): BarisSlot => ({
    kelas: "reguler",
    status: "aktif",
    warnaKosong: "merah",
    asisten: ["KAS", "KAR"],
    asistenModul: {},
    pengganti: [{ kode: "BAR", tag: "fit" }],
    jumlahKelompok: 2,
    jendelaMulaiMenit: null,
    pj: "KAS",
    ...x,
});
const kursi = (
    nomor: number,
    tetap: string,
    x: Partial<MingguSlot["kursi"][number]> = {},
): MingguSlot["kursi"][number] => ({
    nomor,
    kode: tetap,
    jenis: "tetap",
    tetap,
    izin: false,
    ...x,
});
const minggu = (x: Partial<MingguSlot> = {}): MingguSlot => ({
    tanggal: "2026-12-07",
    status: "aktif",
    kursi: [kursi(1, "KAS"), kursi(2, "KAR")],
    tugas: [],
    izin: [],
    modul: null,
    ...x,
});
const O = { tingkat: "semua" as const, kini: true, modul: null, bukaModul: false };

describe("drafDari", () => {
    it("reads the semester's pairs and the date's changes", () => {
        const d = drafDari(
            row({ jumlahKelompok: 3, asisten: ["KAS", "KAR", "KAD"] }),
            minggu({
                kursi: [
                    kursi(1, "KAS", { kode: "BAR", izin: true, jenis: "pengganti" }),
                    kursi(2, "KAR", { kode: "CAD", jenis: "sukarela" }),
                    kursi(3, "KAD"),
                ],
            }),
        );
        expect(d).toMatchObject({
            who: ["KAS", "KAR", "KAD"],
            kind: ["izin", "sukarela", "tetap"],
            cover: ["BAR", "CAD", ""],
            mod: [],
            win: null,
            pj: "KAS",
        });
    });
    it("a slot without a row starts as Tidak Ada Praktikum with five empty groups", () =>
        expect(drafDari(undefined, undefined)).toMatchObject({
            status: "kosong",
            n: 5,
            who: ["", "", "", "", ""],
        }));
    it("per module it carries that module's list, or the default one", () => {
        expect(drafDari(row({ asistenModul: { "3": ["KAR", "KAS"] } }), minggu({ modul: 3 })).mod).toEqual([
            "KAR",
            "KAS",
        ]);
        expect(drafDari(row(), minggu({ modul: 2 })).mod).toEqual(["KAS", "KAR"]);
    });
});

describe("a module's list shorter than the slot's groups", () => {
    it("opens without counting as an edit", () => {
        const d = drafDari(
            row({
                jumlahKelompok: 3,
                asisten: ["KAS", "KAR", "KAD"],
                asistenModul: { "3": ["KAR", "KAS"] },
            }),
            minggu({ modul: 3 }),
        );
        expect(d.mod).toEqual(["KAR", "KAS", ""]);
        expect(gabungDraf(d, d, d)).toEqual(d);
    });
});

describe("aturJumlah", () => {
    it("adds empty groups at the end and drops the last ones", () => {
        const d = drafDari(row(), minggu());
        expect(aturJumlah(d, 3)).toMatchObject({
            n: 3,
            who: ["KAS", "KAR", ""],
            kind: ["tetap", "tetap", "tetap"],
            cover: ["", "", ""],
        });
        expect(aturJumlah(d, 1)).toMatchObject({ n: 1, who: ["KAS"] });
    });
});

describe("aturBawaan", () => {
    it("another default asisten takes the group", () =>
        expect(aturBawaan(drafDari(row(), minggu()), 0, "GAC")).toMatchObject({
            who: ["GAC", "KAR"],
            mod: [],
        }));
    it("and the module's seat, when the module had the default there", () => {
        const d = drafDari(row({ asistenModul: { "3": ["KAS", "KAS"] } }), minggu({ modul: 3 }));
        expect(aturBawaan(d, 0, "GAC").mod).toEqual(["GAC", "KAS"]);
        expect(aturBawaan(d, 1, "GAC").mod).toEqual(["KAS", "KAS"]);
    });
});

describe("gabungDraf: someone else saved while I edit", () => {
    const awal = drafDari(row(), minggu());
    it("what I left alone follows the server, what I touched stays mine", () => {
        const baru = drafDari(row({ kelas: "internasional", asisten: ["GAC", "BAR"] }), minggu());
        expect(gabungDraf(awal, { ...awal, win: 20, who: ["KAS", "CAD"] }, baru)).toMatchObject({
            kelas: "internasional",
            win: 20,
            who: ["GAC", "CAD"],
        });
    });
    it("a group's status and its cover move together", () => {
        const baru = drafDari(
            row(),
            minggu({
                kursi: [
                    kursi(1, "KAS", { kode: "CAD", jenis: "sukarela" }),
                    kursi(2, "KAR", { kode: "BAR", jenis: "pengganti" }),
                ],
            }),
        );
        expect(gabungDraf(awal, { ...awal, kind: ["izin", "tetap"] }, baru)).toMatchObject({
            kind: ["izin", "pengganti"],
            cover: ["", "BAR"],
        });
    });
    it("another group count keeps my own lists whole", () => {
        const baru = drafDari(row({ jumlahKelompok: 3, asisten: ["KAS", "KAR", "KAD"] }), minggu());
        expect(gabungDraf(awal, { ...awal, who: ["GAC", "KAR"] }, baru)).toMatchObject({
            n: 3,
            who: ["GAC", "KAR", "KAD"],
        });
        expect(gabungDraf(awal, aturJumlah(awal, 4), baru)).toMatchObject({
            n: 4,
            who: ["KAS", "KAR", "KAD", ""],
        });
    });
});

describe("tingkatSlot", () => {
    const m = minggu({
        tugas: [
            {
                id: 1,
                nim: "1",
                kode: "CAD",
                kelompokNomor: null,
                jenis: "sukarela",
                status: "diterima",
                tag: null,
                dimintaOleh: "x",
                dikonfirmasiOleh: null,
            },
        ],
    });
    it.each([
        [true, "XXX", "semua"],
        [false, "KAS", "pj"],
        [false, "KAR", "jendela"],
        [false, "BAR", "jendela"],
        [false, "CAD", "jendela"],
        [false, "GAC", "baca"],
        [false, "", "baca"],
    ])("jadwal right %s, code %s: %s", (penuh, aku, hasil) => expect(tingkatSlot(penuh, aku, row(), m)).toBe(hasil));
    it("outside this semester only the right and the PJ count: the window can't be saved there", () => {
        expect(tingkatSlot(false, "KAR", row(), undefined)).toBe("baca");
        expect(tingkatSlot(false, "KAS", row(), undefined)).toBe("pj");
    });
});

describe("kirimanSlot sends only what changed", () => {
    const awal = drafDari(row(), minggu());
    it("nothing changed: nothing", () => expect(kirimanSlot(awal, { ...awal }, O)).toBeNull());
    it("the class only", () =>
        expect(kirimanSlot(awal, { ...awal, kelas: "internasional" }, O)).toEqual({
            ubah: { kelas: "internasional" },
        }));
    it("no practicum carries its colour, also when only the colour changed", () => {
        expect(kirimanSlot(awal, { ...awal, status: "kosong" }, O)).toEqual({
            ubah: { status: "kosong", warnaKosong: "merah" },
        });
        const k = drafDari(row({ status: "kosong" }), minggu({ status: "kosong" }));
        expect(kirimanSlot(k, { ...k, warna: "oranye" }, O)).toEqual({
            ubah: { status: "kosong", warnaKosong: "oranye" },
        });
    });
    it("a cover sends the date's seats, whole", () =>
        expect(kirimanSlot(awal, { ...awal, kind: ["izin", "tetap"], cover: ["BAR", ""] }, O)).toEqual({
            ubah: {
                minggu: {
                    kursi: [
                        { nomor: 1, jenis: "izin", kode: "BAR" },
                        { nomor: 2, jenis: "tetap", kode: "" },
                    ],
                },
            },
        }));
    it("new default people send the seats too, and let go of a PJ who left", () =>
        expect(kirimanSlot(awal, { ...awal, who: ["GAC", "KAR"] }, O)).toEqual({
            ubah: {
                asisten: ["GAC", "KAR"],
                pj: null,
                minggu: {
                    kursi: [
                        { nomor: 1, jenis: "tetap", kode: "" },
                        { nomor: 2, jenis: "tetap", kode: "" },
                    ],
                },
            },
        }));
    it("another semester has no date, so no seats", () =>
        expect(kirimanSlot(awal, { ...awal, who: ["GAC", "KAR"], pj: "GAC" }, { ...O, kini: false })).toEqual({
            ubah: { asisten: ["GAC", "KAR"], pj: "GAC" },
        }));
    it("the module's list, without who left the slot, unless it was taught", () => {
        const a = drafDari(row(), minggu({ modul: 3 }));
        const d = { ...a, mod: ["KAR", "ZZZ"] };
        expect(kirimanSlot(a, d, { ...O, modul: 3, bukaModul: true })).toEqual({
            ubah: {
                modulDaftar: { modul: 3, list: ["KAR", ""] },
                minggu: {
                    kursi: [
                        { nomor: 1, jenis: "tetap", kode: "" },
                        { nomor: 2, jenis: "tetap", kode: "" },
                    ],
                },
            },
        });
        expect(kirimanSlot(a, d, { ...O, modul: 3 })).toBeNull();
    });
    it("the slot's own asisten sends the window alone", () =>
        expect(kirimanSlot(awal, { ...awal, win: 20, kelas: "internasional" }, { ...O, tingkat: "jendela" })).toEqual({
            jendela: 20,
        }));
    it("who may only read sends nothing", () =>
        expect(kirimanSlot(awal, { ...awal, win: 20 }, { ...O, tingkat: "baca" })).toBeNull());
});
