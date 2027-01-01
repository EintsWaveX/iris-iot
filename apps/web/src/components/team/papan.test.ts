import { describe, expect, it } from "vitest";
import type { MingguSlot } from "../../lib/penugasan-minggu";
import type { DataJadwal, JadwalRow } from "../schedule/types";
import {
    dariMinggu,
    gabungPapan,
    geserPapan,
    izinkan,
    jenisLain,
    keluarkan,
    kirimanMinggu,
    mingguModul,
    taruh,
} from "./papan";

const j = {
    id: 1,
    hari: 1,
    slot: 1,
    status: "aktif",
    warnaKosong: null,
    asisten: ["KAS", "KAR", "KAS"],
    jumlahKelompok: 3,
} as unknown as JadwalRow;
const kursi = (nomor: number, tetap: string | null, x: Partial<MingguSlot["kursi"][number]> = {}) => ({
    nomor,
    tetap,
    kode: tetap,
    jenis: "tetap" as const,
    izin: false,
    ...x,
});
const m = (k: MingguSlot["kursi"], tugas: unknown[] = []) =>
    ({ tanggal: "2026-12-07", status: "aktif", kursi: k, tugas, izin: [] }) as unknown as MingguSlot;
const biasa = dariMinggu(j, m([kursi(1, "KAS"), kursi(2, "KAR"), kursi(3, null)]));
const hasil = (x: ReturnType<typeof taruh>) => (typeof x === "string" ? expect.fail(x) : x);

describe("dariMinggu", () => {
    it("keeps each group's seat: excused, covered, empty, and who helps without a group", () => {
        const s = dariMinggu(
            j,
            m(
                [
                    kursi(1, "KAS", { izin: true, kode: "BAR", jenis: "sukarela" }),
                    kursi(2, "KAR", { kode: "KAS", jenis: "pengganti" }),
                    kursi(3, null),
                ],
                [
                    { kode: "was", kelompokNomor: null, jenis: "sukarela", status: "diterima" },
                    { kode: "LAD", kelompokNomor: null, jenis: "sukarela", status: "diminta" },
                    { kode: "BAR", kelompokNomor: 1, jenis: "sukarela", status: "diterima" },
                ],
            ),
        );
        expect(s.kursi).toEqual([
            { tetap: "KAS", izin: true, ganti: { kode: "BAR", jenis: "sukarela" } },
            { tetap: "KAR", izin: false, ganti: { kode: "KAS", jenis: "pengganti" } },
            { tetap: null, izin: false, ganti: null },
        ]);
        expect(s.bantu).toEqual([{ kode: "WAS", jenis: "sukarela" }]);
    });
    it("without a date's seats, the semester's pairs", () =>
        expect(dariMinggu(j, undefined).kursi.map((k) => k.tetap)).toEqual(["KAS", "KAR", "KAS"]));
});

describe("putting someone in", () => {
    it("on a group they cover, one group at a time", () => {
        const a = hasil(taruh(biasa, "BAR", 0));
        expect(a.kursi[0]!.ganti).toEqual({ kode: "BAR", jenis: "pengganti" });
        const b = hasil(taruh(a, "BAR", 2));
        expect(b.kursi.map((k) => k.ganti?.kode ?? null)).toEqual([null, null, "BAR"]);
    });
    it("beside the groups as a helper, once", () => {
        const a = hasil(taruh(biasa, "WAS", null));
        expect(a.bantu).toEqual([{ kode: "WAS", jenis: "pengganti" }]);
        expect(taruh(a, "WAS", null)).toBe("sudah");
        expect(taruh(biasa, "KAS", null)).toBe("sudah");
    });
    it("a regular asisten may cover a second group, and putting them back on their own seat takes the cover off", () => {
        expect(hasil(taruh(biasa, "KAS", 2)).kursi[2]!.ganti?.kode).toBe("KAS");
        expect(hasil(taruh(hasil(taruh(biasa, "BAR", 0)), "KAS", 0)).kursi[0]!.ganti).toBeNull();
        expect(taruh(biasa, "KAS", 0)).toBe("sudah");
    });
    it("not someone who is on leave in that slot", () =>
        expect(taruh(izinkan(biasa, "KAS", true), "KAS", 2)).toBe("izin"));
    it("leave covers all their groups; the kind turns over; out is out", () => {
        const dua = dariMinggu(j, undefined);
        expect(izinkan(dua, "KAS", true).kursi.map((k) => k.izin)).toEqual([true, false, true]);
        const a = hasil(taruh(hasil(taruh(biasa, "BAR", 0)), "WAS", null));
        expect([jenisLain(a, "BAR").kursi[0]!.ganti?.jenis, jenisLain(a, "WAS").bantu[0]!.jenis]).toEqual([
            "sukarela",
            "sukarela",
        ]);
        expect(keluarkan(keluarkan(a, "BAR"), "WAS")).toEqual(biasa);
    });
});

describe("kirimanMinggu", () => {
    it("nothing changed, nothing sent", () => expect(kirimanMinggu(j, biasa, biasa)).toBeNull());
    it("the status alone does not send the seats", () => {
        expect(kirimanMinggu(j, biasa, { ...biasa, status: "libur" })).toEqual({ status: "libur" });
        expect(kirimanMinggu(j, biasa, { ...biasa, status: "kosong" })).toEqual({
            status: "kosong",
            warnaKosong: "oranye",
        });
    });
    it("every seat with its kind, and the helpers as the whole list", () => {
        const s = hasil(taruh(izinkan(hasil(taruh(biasa, "BAR", 0)), "KAS", true), "WAS", null));
        expect(kirimanMinggu(j, biasa, jenisLain(s, "BAR"))).toEqual({
            minggu: {
                kursi: [
                    { nomor: 1, jenis: "izin", kode: "BAR", ganti: "sukarela" },
                    { nomor: 2, jenis: "tetap", kode: "" },
                    { nomor: 3, jenis: "tetap", kode: "" },
                ],
                bantu: [{ kode: "WAS", jenis: "pengganti" }],
            },
        });
        expect(kirimanMinggu(j, biasa, izinkan(biasa, "KAR", true))?.minggu?.kursi[1]).toEqual({
            nomor: 2,
            jenis: "izin",
            kode: "",
        });
    });
});

describe("gabungPapan: a colleague saved while I arrange", () => {
    it("my seat and theirs both stay", () => {
        const baru = izinkan(biasa, "KAR", true);
        const s = gabungPapan(biasa, hasil(taruh(biasa, "BAR", 0)), baru);
        expect([s.kursi[0]!.ganti?.kode, s.kursi[1]!.izin]).toEqual(["BAR", true]);
    });
    it("helpers: mine in, theirs in, the one I took out stays out", () => {
        const awal = hasil(taruh(biasa, "WAS", null));
        const s = gabungPapan(awal, hasil(taruh(keluarkan(awal, "WAS"), "BAR", null)), hasil(taruh(awal, "LAD", null)));
        expect(s.bantu.map((b) => b.kode)).toEqual(["BAR", "LAD"]);
    });
    it("the same person placed twice sits where I put them", () => {
        const s = gabungPapan(biasa, hasil(taruh(biasa, "BAR", 0)), hasil(taruh(biasa, "BAR", 2)));
        expect(s.kursi.map((k) => k.ganti?.kode ?? null)).toEqual(["BAR", null, null]);
        expect(gabungPapan(biasa, hasil(taruh(biasa, "BAR", 0)), hasil(taruh(biasa, "BAR", null))).bantu).toEqual([]);
    });
    it("a leave I marked does not pass to somebody new in the seat", () => {
        const baru = {
            ...biasa,
            kursi: biasa.kursi.map((k, i) => (i === 1 ? { ...k, tetap: "LAD" } : k)),
        };
        expect(gabungPapan(biasa, izinkan(biasa, "KAR", true), baru).kursi[1]).toEqual({
            tetap: "LAD",
            izin: false,
            ganti: null,
        });
    });
});

describe("weeks", () => {
    it("how many weeks past the next meeting; a day already gone is null", () => {
        expect(geserPapan(1, null, "2026-12-01")).toBe(0);
        expect([
            geserPapan(1, "2026-11-30", "2026-12-01"),
            geserPapan(2, "2026-11-30", "2026-12-01"),
            geserPapan(1, "2026-12-07", "2026-12-01"),
            geserPapan(2, "2026-12-14", "2026-12-01"),
        ]).toEqual([null, 0, 0, 2]);
    });
    it("opens the module week that is not over, else the next meetings", () => {
        const d = {
            jumlahModul: 3,
            modulMinggu: {
                1: { senin: "2026-11-02", sabtu: "2026-11-07" },
                2: { senin: "2026-11-30", sabtu: "2026-12-05" },
                3: null,
            },
        } as unknown as DataJadwal;
        expect(mingguModul(d, "2026-12-01")).toEqual({
            modul: [
                { m: 1, w: d.modulMinggu![1] },
                { m: 2, w: d.modulMinggu![2] },
                { m: 3, w: null },
            ],
            awal: "2026-11-30",
        });
        expect(mingguModul(d, "2026-12-06").awal).toBeNull();
    });
});
