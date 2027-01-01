import { describe, expect, it } from "vitest";
import { rencanaImpor, type BarisLama } from "../jadwal-impor";
import type { SlotJadwal } from "../jadwal-parser";

const lama = (x: Partial<BarisLama> = {}): BarisLama => ({
    id: 1,
    hari: 1,
    slot: 1,
    kelas: "reguler",
    status: "aktif",
    asisten: ["KAS", "KAR"],
    asistenModul: {},
    pengganti: [],
    jumlahKelompok: 5,
    pj: null,
    ...x,
});
const sheet = (x: Partial<SlotJadwal> = {}): SlotJadwal => ({
    hari: 1,
    slot: 1,
    kelas: "reguler",
    status: "aktif",
    asisten: ["KAS", "KAR"],
    pengganti: [],
    ...x,
});

describe("rencanaImpor", () => {
    it("the same sheet twice changes nothing", () => {
        expect(rencanaImpor([lama()], [sheet()])).toEqual({
            ubah: [],
            tambah: [],
            tutup: [],
            pasanganDibuang: 0,
            pjLepas: [],
            lebih: [],
        });
    });
    it("a slot that is in the sheet keeps its row: only what the sheet says is written", () => {
        const r = rencanaImpor(
            [lama({ id: 7, jumlahKelompok: 7, pj: "KAS" })],
            [sheet({ kelas: "internasional", asisten: ["KAS", "NAS"] })],
        );
        expect(r.ubah).toEqual([
            {
                id: 7,
                set: {
                    kelas: "internasional",
                    status: "aktif",
                    asisten: ["KAS", "NAS"],
                    asistenModul: {},
                    pengganti: [],
                    pj: "KAS",
                },
            },
        ]);
        expect(r).toMatchObject({ tambah: [], tutup: [], pjLepas: [] });
    });
    it("a PJ who is not in the slot any more is let go, and named", () => {
        const r = rencanaImpor(
            [lama({ hari: 2, slot: 3, pj: "KAR" })],
            [sheet({ hari: 2, slot: 3, asisten: ["KAS"] })],
        );
        expect(r.ubah[0]!.set.pj).toBeNull();
        expect(r.pjLepas).toEqual(["KAR"]);
    });
    it("a substitute who stays keeps the FIT or Angkatan 24 mark", () => {
        const r = rencanaImpor(
            [
                lama({
                    pengganti: [
                        { kode: "WAS", tag: "fit" },
                        { kode: "BAR", tag: "a24" },
                    ],
                }),
            ],
            [
                sheet({
                    pengganti: [
                        { kode: "BAR", tag: null },
                        { kode: "CAD", tag: null },
                    ],
                }),
            ],
        );
        expect(r.ubah[0]!.set.pengganti).toEqual([
            { kode: "BAR", tag: "a24" },
            { kode: "CAD", tag: null },
        ]);
    });
    it("without a substitute block the substitutes stay, whatever order the database gives their keys in", () => {
        const l = lama({ pengganti: [JSON.parse('{"tag":"fit","kode":"WAS"}')] });
        expect(rencanaImpor([l], [sheet()], false).ubah).toEqual([]);
        expect(rencanaImpor([l], [sheet({ pengganti: [{ kode: "WAS", tag: null }] })]).ubah).toEqual([]);
        expect(rencanaImpor([l], [sheet()]).ubah[0]!.set.pengganti).toEqual([]);
    });
    it("module lists are checked against the slot's own number of groups, not 5", () => {
        const am = { "1": ["KAS", "KAR", "KAS"], "2": ["KAS", "NAS", "KAR"] };
        const r = rencanaImpor(
            [lama({ jumlahKelompok: 3, asisten: ["KAS", "KAR", "NAS"], asistenModul: am })],
            [sheet({ asisten: ["KAS", "KAR"] })],
        );
        expect(r.ubah[0]!.set.asistenModul).toEqual({ "1": ["KAS", "KAR", "KAS"] });
        expect(r.pasanganDibuang).toBe(1);
    });
    it("new slots are added; one that left the sheet has no practicum any more, and keeps its row", () => {
        const r = rencanaImpor([lama(), lama({ id: 2, slot: 2 })], [sheet(), sheet({ hari: 3, slot: 4 })]);
        expect(r.tambah).toEqual([{ ...sheet({ hari: 3, slot: 4 }), jumlahKelompok: 5 }]);
        expect(r.tutup).toEqual([2]);
    });
    it("a slot marked Tidak Ada Praktikum stays when the sheet leaves it empty: its colour does not copy", () => {
        expect(rencanaImpor([lama({ status: "kosong", asisten: [] })], []).tutup).toEqual([]);
    });
    it("a new slot gets a group for every asisten, 5 to 10", () => {
        const n = (k: number) =>
            rencanaImpor([], [sheet({ asisten: Array.from({ length: k }, (_, i) => `K${i}`) })]).tambah[0]!
                .jumlahKelompok;
        expect([n(2), n(7), n(12)]).toEqual([5, 7, 10]);
    });
    it("more asisten than groups is named, in a slot that exists and in a new one past 10", () => {
        const tujuh = ["KAS", "KAR", "KAD", "KAC", "KAE", "NAS", "MAE"];
        expect(rencanaImpor([lama()], [sheet({ asisten: tujuh })]).lebih).toEqual([
            { hari: 1, slot: 1, asisten: 7, kelompok: 5 },
        ]);
        expect(rencanaImpor([lama({ jumlahKelompok: 7 })], [sheet({ asisten: tujuh })]).lebih).toEqual([]);
        expect(rencanaImpor([], [sheet({ asisten: Array(12).fill("KAS") })]).lebih).toEqual([
            { hari: 1, slot: 1, asisten: 12, kelompok: 10 },
        ]);
    });
});
