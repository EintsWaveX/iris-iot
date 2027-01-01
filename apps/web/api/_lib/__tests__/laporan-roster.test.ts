import { describe, expect, it } from "vitest";
import { akhirSesi, rosterLaporan } from "../laporan-roster.js";

const g = (nomor: number, aktif = true) => ({ id: nomor + 100, nomor, aktif });
const LIVE = [
    { kelompokId: 101, nim: "9", nama: "Kelas Berikutnya" },
    { kelompokId: 102, nim: "8", nama: "Kelas Berikutnya" },
];
const SNAP = [
    { nomor: 1, nim: "1", nama: "Aldi Contoh" },
    { nomor: 2, nim: "2", nama: "Bella Contoh" },
];
const sesi = (over = {}) => ({ status: "selesai", kelompokDari: 0, jumlahKelompok: 5, ...over });
const isi = (x: ReturnType<typeof rosterLaporan>) => [
    x.groups.map((y) => y.nomor),
    x.members.map((m) => [m.kelompokId, m.nim]),
];

describe("rosterLaporan", () => {
    it("takes the live roster while the session runs", () => {
        expect(isi(rosterLaporan([g(1), g(2), g(3, false)], LIVE, SNAP, sesi({ status: "berjalan" })))).toEqual([
            [1, 2],
            [
                [101, "9"],
                [102, "8"],
            ],
        ]);
    });
    it("keeps an ended session's own students when the next class is already in", () => {
        expect(isi(rosterLaporan([g(1), g(2)], LIVE, SNAP, sesi()))).toEqual([
            [1, 2],
            [
                [101, "1"],
                [102, "2"],
            ],
        ]);
    });
    it("keeps the groups of an ended parallel session, which were switched off", () => {
        const snap = [{ nomor: 6, nim: "1", nama: "Aldi Contoh" }];
        expect(
            isi(rosterLaporan([g(1), g(6, false)], LIVE, snap, sesi({ kelompokDari: 5, jumlahKelompok: 3 }))),
        ).toEqual([[6], [[106, "1"]]]);
    });
    it("falls back to the live roster for a session without its own", () => {
        expect(isi(rosterLaporan([g(1), g(2)], LIVE, [], sesi()))).toEqual([
            [1, 2],
            [
                [101, "9"],
                [102, "8"],
            ],
        ]);
    });
    it("leaves out groups of other sessions", () => {
        expect(rosterLaporan([g(1), g(6)], LIVE, [], sesi({ status: "berjalan" })).groups.map((x) => x.nomor)).toEqual([
            1,
        ]);
    });
});

describe("akhirSesi", () => {
    const s = { status: "selesai", durasiDetik: 3000, durasiMenit: 120 };
    const k = (jenis: string, aktorNim = "5") => ({ jenis, aktorNim });
    it("names who pressed Akhiri, the last time it was pressed", () => {
        expect(akhirSesi([k("mulai"), k("akhiri", "4"), k("lanjutkan"), k("akhiri", "5")], s)).toEqual({
            cara: "asisten",
            nim: "5",
        });
    });
    it("says the time ran out when nobody ended it and it ran its full length", () => {
        expect(akhirSesi([k("akhiri", "4"), k("lanjutkan")], { ...s, durasiDetik: 7200 })).toEqual({
            cara: "waktu",
        });
    });
    it("says nothing when another start replaced it, or while it runs", () => {
        expect(akhirSesi([], s)).toBeNull();
        expect(akhirSesi([k("akhiri")], { ...s, status: "berjalan" })).toBeNull();
    });
});
