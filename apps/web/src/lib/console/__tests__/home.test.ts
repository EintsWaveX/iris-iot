import { describe, expect, it } from "vitest";
import { cekSiap } from "../../../components/console/home/siap";
import { H } from "../../../components/console/homeStrings";
import {
    bolehMulai,
    bulanSaya,
    hariKonsol,
    lamaMaks,
    mulaiSendiri,
    slotAwal,
    slotBerikut,
    slotKini,
    tunggu,
    type Beranda,
    type SlotHariIni,
} from "../home";
import type { LupaSaya, NilaiSaya } from "../../reports/missing-scores";

const jam = (h: number, m: number) => h * 60 + m;
const slot = (n: number, over: Partial<SlotHariIni> = {}): SlotHariIni => ({
    slot: n,
    kelas: "reguler",
    status: "aktif",
    asisten: n === 2 ? ["NAS", "EAR", "LAD", "GAC", "MAE"] : ["AAA", "BBB"],
    bantu: [],
    ganti: {},
    izin: [],
    pengganti: [],
    jumlahKelompok: 5,
    jendelaMulaiMenit: null,
    jendelaDiaturOleh: null,
    roster: { kelompok: 5, praktikan: 20 },
    otomatis: { menit: [0, 385, 565, 745, 925][n], tolak: null },
    ...over,
});
/** Tuesday 1 December, Module 1's week, as the rig answers for LAD. */
const beranda = (over: Partial<Beranda> = {}): Beranda => ({
    tanggal: "2026-12-01",
    hari: 2,
    jendelaDefault: 15,
    hariIni: [1, 2, 3, 4].map((n) => slot(n)),
    mingguSaya: [
        { hari: 2, slot: 2, kelas: "reguler", kelompok: [3] },
        { hari: 3, slot: 1, kelas: "reguler", kelompok: [1] },
    ],
    terbuka: [1, 2],
    modulKini: 1,
    modulHari: 1,
    modeTot: false,
    presentasiAktif: null,
    skemaAktif: null,
    server: null,
    perluNilai: [],
    jalan: {},
    ...over,
});
const ran = (status: string, kirim = 0) => ({
    sesiId: 19,
    modul: 1,
    status,
    selesaiPada: null,
    kelompok: 5,
    hadir: 18,
    orang: 20,
    kirim,
});
const ubah = (n: number, over: Partial<SlotHariIni>) =>
    beranda({ hariIni: [1, 2, 3, 4].map((s) => slot(s, s === n ? over : {})) });

describe("mulaiSendiri", () => {
    it("gives the time the lab clock starts the slot, a shifted one too", () => {
        expect(mulaiSendiri(beranda(), 2)).toEqual({ jam: "09:25" });
        expect(mulaiSendiri(ubah(3, { otomatis: { menit: 780, tolak: null } }), 3)).toEqual({
            jam: "13:00",
        });
    });
    it("says why it will not", () => {
        expect(mulaiSendiri(beranda({ modulHari: null }), 2)).toEqual({
            alasan: "modul_tidak_diketahui",
        });
        expect(mulaiSendiri(beranda({ terbuka: [2] }), 2)).toEqual({ alasan: "modul_tertutup" });
        expect(mulaiSendiri(beranda({ modeTot: true }), 2)).toEqual({ alasan: "mode_tot" });
        expect(mulaiSendiri(ubah(2, { otomatis: { menit: 565, tolak: "kelompok_penuh" } }), 2)).toEqual({
            alasan: "lain",
        });
    });
    it("a slot nobody holds yet starts by itself too, a cancelled one never again", () => {
        expect(mulaiSendiri(ubah(2, { asisten: ["", ""] }), 2)).toEqual({ jam: "09:25" });
        expect(mulaiSendiri(ubah(2, { otomatis: { menit: 565, tolak: "dibatalkan" } }), 2)).toEqual({
            alasan: "dibatalkan",
        });
    });
    it("stops promising when the lab clock is late", () => {
        expect(mulaiSendiri(beranda(), 2, 568)).toEqual({ jam: "09:25" });
        expect(mulaiSendiri(beranda(), 2, 569)).toEqual({ alasan: "telat" });
    });
    it("forgets a refusal whose cause is gone", () => {
        expect(mulaiSendiri(ubah(2, { otomatis: { menit: 565, tolak: "mode_tot" } }), 2)).toEqual({
            jam: "09:25",
        });
    });
    it("is silent for a slot that ran, a holiday and an empty one", () => {
        expect(mulaiSendiri(beranda({ jalan: { 2: ran("selesai") } }), 2)).toBeNull();
        expect(mulaiSendiri(ubah(2, { status: "libur" }), 2)).toBeNull();
    });
});

describe("cekSiap", () => {
    it("takes today from the server, not from the laptop", () => {
        const server = {
            id: 1,
            nama: "PC",
            denyutPada: null,
            siap: { lulus: true, gagal: 0, waktu: "2026-12-01T01:00:00Z" },
        };
        expect(cekSiap(beranda({ server }), 2, false, H.id, "id").find((c) => c.key === "server")!.ok).toBe(true);
        expect(
            cekSiap(beranda({ server, tanggal: "2026-12-02" }), 2, false, H.id, "id").find((c) => c.key === "server")!
                .ok,
        ).toBe(false);
    });
});

describe("cekSiap, the day's module", () => {
    const akses = (b: Beranda, susulan = false) => cekSiap(b, 2, susulan, H.id, "id").find((c) => c.key === "akses")!;
    it("is not ready while today's module is closed, whatever else is open", () => {
        expect(akses(beranda()).ok).toBe(true);
        expect(akses(beranda({ terbuka: [2] }))).toMatchObject({
            ok: false,
            text: "Akses: Modul 1 masih tertutup",
        });
        expect(akses(beranda({ terbuka: [2] }), true).ok).toBe(true);
        expect(akses(beranda({ modulHari: null })).ok).toBe(true);
    });
});

describe("lamaMaks", () => {
    it("runs until the next slot starts by itself, at most 150 minutes", () => {
        expect(lamaMaks("2026-12-01", 2, jam(9, 25))).toBe(150);
        expect(lamaMaks("2026-12-01", 2, jam(10, 30))).toBe(115);
        expect(lamaMaks("2026-12-01", 4, jam(16, 0))).toBe(150);
        expect(lamaMaks("2026-12-04", 3, jam(13, 0))).toBe(145);
    });
});

describe("hariKonsol", () => {
    const s = (b: Beranda, menit: number, n = 2) => hariKonsol(b, menit, "LAD").find((x) => x.slot === n)!;
    it("gives each slot its state, its window and whose it is", () => {
        expect(hariKonsol(beranda(), jam(9, 20), "LAD").map((x) => x.state)).toEqual(["done", "now", "next", "later"]);
        expect(s(beranda(), jam(9, 20))).toMatchObject({
            mine: true,
            boleh: true,
            kosong: null,
            buka: "09:15",
            tutup: "12:00",
        });
        expect(s(beranda(), jam(9, 20), 3)).toMatchObject({ mine: false, boleh: false });
    });
    it("lets a listed substitute start without calling the slot theirs", () => {
        expect(s(ubah(3, { pengganti: [{ kode: "lad" }] }), jam(9, 20), 3)).toMatchObject({
            mine: false,
            boleh: true,
        });
    });
    it("counts how far the running one is, and never past the end", () => {
        const b = beranda({ jalan: { 2: ran("berjalan") } });
        expect(s(b, jam(10, 45)).maju).toBe(0.5);
        expect(s(b, jam(12, 30)).maju).toBe(1);
    });
    it("names why a slot is empty", () => {
        expect(s(ubah(2, { status: "libur" }), 0).kosong).toBe("libur");
        expect(s(ubah(2, { status: "segera" }), 0).kosong).toBe("segera");
        expect(s(beranda({ hariIni: [] }), 0).kosong).toBe("kosong");
        expect(s(ubah(2, { asisten: ["", ""] }), 0)).toMatchObject({ kosong: null, codes: [] });
    });
});

describe("slotAwal", () => {
    const awal = (b: Beranda, menit: number, kode = "LAD") => slotAwal(hariKonsol(b, menit, kode));
    it("opens on what matters now", () => {
        expect(awal(beranda(), jam(6, 0))).toBe(2); // my next, not the day's next
        expect(awal(beranda(), jam(9, 20))).toBe(2);
        expect(awal(beranda(), jam(6, 0), "ZZZ")).toBe(1);
    });
    it("goes back to my unsent slot when the day is over", () => {
        expect(awal(beranda({ jalan: { 2: ran("selesai", 3), 4: ran("selesai", 0) } }), jam(20, 0))).toBe(2);
        expect(awal(beranda(), jam(20, 0), "ZZZ")).toBe(4);
    });
});

describe("bolehMulai", () => {
    const cek = (b: Beranda, menit: number, n = 2, modul: number | null = 1, penuh = false) =>
        bolehMulai(
            hariKonsol(b, menit, "LAD").find((x) => x.slot === n)!,
            b,
            modul,
            penuh,
        );
    it("answers like the server", () => {
        expect(cek(beranda(), jam(9, 20))).toBe("ya");
        expect(cek(beranda(), jam(9, 0))).toBe("belum");
        expect(cek(beranda(), jam(12, 0))).toBe("lewat");
        expect(cek(beranda(), jam(12, 20), 3)).toBe("bukan");
        expect(cek(beranda(), jam(12, 20), 3, 1, true)).toBe("ya");
        expect(cek(ubah(2, { status: "libur" }), jam(9, 20), 2, 1, true)).toBe("kosong");
        expect(cek(ubah(2, { status: "segera" }), jam(9, 20), 2, 1, true)).toBe("ya");
        expect(cek(ubah(2, { status: "segera" }), jam(9, 20), 2, 1, false)).toBe("kosong");
        expect(cek(beranda({ modeTot: true }), jam(9, 20))).toBe("tot");
        expect(cek(beranda(), jam(9, 20), 2, 4)).toBe("modul");
        expect(cek(beranda(), jam(9, 20), 2, null)).toBe("modul");
    });
});

describe("slotBerikut", () => {
    it("finds my next slot after today, a week on when none is left", () => {
        expect(slotBerikut(beranda())).toEqual({ tanggal: "2026-12-02", slot: 1 });
        expect(slotBerikut(beranda({ tanggal: "2026-12-05", hari: 6 }))).toEqual({
            tanggal: "2026-12-08",
            slot: 2,
        });
        expect(slotBerikut(beranda({ mingguSaya: [] }))).toBeNull();
    });
    it("skips a seat handed over, a holiday, and a cover given only today", () => {
        const m = (hari: number, over: object = {}) => ({
            hari,
            slot: 1,
            kelas: "reguler" as const,
            kelompok: [1],
            ...over,
        });
        const berikut = (...mingguSaya: Beranda["mingguSaya"]) => slotBerikut(beranda({ mingguSaya }))?.tanggal;
        const lepas = { kursi: [{ nomor: 1, ganti: null, lepas: { kode: "XYZ", izin: true } }] };
        expect(berikut(m(3, lepas), m(4))).toBe("2026-12-03");
        expect(berikut(m(3, { status: "libur" }), m(4))).toBe("2026-12-03");
        expect(berikut(m(2, { ganti: true }), m(5))).toBe("2026-12-04");
        expect(berikut(m(2, { ganti: true }))).toBeUndefined();
        expect(berikut(m(2, lepas))).toBe("2026-12-08");
    });
});

describe("slotKini", () => {
    const kini = (b: Beranda, menit: number) => slotKini(b, hariKonsol(b, menit, "LAD"));
    it("is today's slot of mine until it ends, with its class and groups", () => {
        expect(kini(beranda(), jam(8, 0))).toEqual({
            tanggal: "2026-12-01",
            slot: 2,
            lagi: 0,
            kelas: "reguler",
            kelompok: [3],
            kursi: [],
        });
        expect(kini(beranda({ jalan: { "2": ran("selesai") } }), jam(10, 0))).toMatchObject({
            tanggal: "2026-12-02",
            slot: 1,
            lagi: 1,
            kelompok: [1],
        });
        expect(kini(beranda(), jam(20, 0))).toMatchObject({ lagi: 1 });
    });
    it("a week on, only my own seat counts, without this week's covers", () => {
        const kursi = [{ nomor: 3, ganti: null, lepas: null }];
        const b = beranda({
            mingguSaya: [{ hari: 2, slot: 2, kelas: "internasional", kelompok: [3], kursi }],
        });
        expect(kini(b, jam(8, 0))).toMatchObject({ lagi: 0, kursi });
        expect(kini(b, jam(20, 0))).toEqual({
            tanggal: "2026-12-08",
            slot: 2,
            lagi: 7,
            kelas: "internasional",
            kelompok: [3],
            kursi: [],
        });
    });
    it("leaves out a group handed over this week, which is mine again a week on, where this week's cover is not", () => {
        const kursi = [
            { nomor: 3, ganti: null, lepas: null },
            { nomor: 4, ganti: null, lepas: { kode: "XYZ", izin: true } },
            { nomor: 5, ganti: { jenis: "pengganti" as const, untuk: "RFP" }, lepas: null },
        ];
        const b = beranda({
            mingguSaya: [{ hari: 2, slot: 2, kelas: "reguler", kelompok: [3, 4, 5], kursi }],
        });
        expect(kini(b, jam(8, 0))).toMatchObject({ lagi: 0, kelompok: [3, 5] });
        expect(kini(b, jam(20, 0))).toMatchObject({ lagi: 7, kelompok: [3, 4] });
    });
    it("skips a holiday today and is null with nothing ahead", () => {
        const libur = [1, 2, 3, 4].map((s) => slot(s, s === 2 ? { status: "libur" } : {}));
        expect(kini(beranda({ hariIni: libur }), jam(8, 0))).toMatchObject({ lagi: 1 });
        expect(
            kini(
                beranda({
                    mingguSaya: [],
                    hariIni: [1, 2, 3, 4].map((n) => slot(n, { asisten: ["AAA"] })),
                }),
                jam(8, 0),
            ),
        ).toBeNull();
    });
});

describe("tunggu", () => {
    const nilai = (over: Partial<NilaiSaya>): NilaiSaya => ({
        sesiId: 19,
        nomor: 3,
        modul: 1,
        tanggal: "2026-12-01",
        slot: 2,
        pemegang: "1",
        pemegangKode: "LAD",
        lengkap: true,
        terkirim: true,
        tersimpan: false,
        butuhAkun: false,
        robot: null,
        galat: null,
        kurang: ["seelabs"],
        ...over,
    });
    const lupa = (over: Partial<LupaSaya>): LupaSaya => ({
        sesiId: 7,
        nomor: 2,
        modul: 1,
        tanggal: "2026-11-24",
        slot: 1,
        kurang: ["seelabs"],
        dicatatPada: "",
        menyusulPada: null,
        ...over,
    });
    it("has one row per session, today first, and leaves out what is settled or the robot's", () => {
        const t = tunggu(
            beranda({
                belumKirim: [
                    {
                        sesiId: 19,
                        modul: 1,
                        tanggal: "2026-12-01",
                        slot: 2,
                        kelompok: [{ nomor: 3, id: 31 }],
                    },
                ],
                perluNilai: [
                    {
                        sesiId: 8,
                        modul: 1,
                        tanggal: "2026-11-24",
                        slot: 1,
                        mulai: "06:30",
                        kelompok: [
                            { nomor: 1, tanpaNilai: 2 },
                            { nomor: 2, tanpaNilai: 1 },
                        ],
                    },
                ],
                belumSimpan: [nilai({ nomor: 5 }), nilai({ nomor: 3 }), nilai({ sesiId: 20, robot: "gagal" })],
                lupa: [lupa({}), lupa({ sesiId: 6, menyusulPada: "2026-11-25" })],
                pjBelum: [nilai({ sesiId: 21, pemegangKode: "RFP" })],
            }),
        );
        expect(t.hariIni.map((x) => [x.k, x.sesiId, x.nomor])).toEqual([
            ["kirim", 19, [3]],
            ["simpan", 19, [3, 5]],
            ["pj", 21, [3]],
        ]);
        expect(t.lalu.map((x) => [x.k, x.sesiId, x.nomor])).toEqual([
            ["nilai", 8, [1, 2]],
            ["lupa", 7, [2]],
        ]);
        expect(t.lalu[0]).toMatchObject({ kosong: 3 });
    });
});

describe("tunggu, a session whose groups are stored after another's", () => {
    it("names the groups as its own pages do, and keeps the ids", () => {
        const t = tunggu(
            beranda({
                kelompokDari: { 19: 5 },
                belumKirim: [
                    {
                        sesiId: 19,
                        modul: 1,
                        tanggal: "2026-12-01",
                        slot: null,
                        kelompok: [{ nomor: 6, id: 31 }],
                    },
                ],
            }),
        );
        expect(t.hariIni[0]).toMatchObject({ nomor: [1], grup: [{ nomor: 1, id: 31 }] });
    });
});

describe("bulanSaya", () => {
    const unit = (tanggal: string, kelas: "reguler" | "internasional" = "reguler", nim = "1") => ({
        nimPenilai: nim,
        tanggal,
        kelas,
        kotor: 100,
        kas: 10,
        bersih: 90,
        kasPersen: 10,
    });
    const data = (
        units: ReturnType<typeof unit>[],
        potongan: { nim: string; tanggal: string; jumlah: number; nolkan: boolean }[] = [],
    ) => ({ units, potongan, kas: { persenSaya: 12 } });

    it("this month's units by week, mine only, against last month", () => {
        const r = bulanSaya(
            data([
                unit("2026-12-01"),
                unit("2026-12-08", "internasional"),
                unit("2026-12-08"),
                unit("2026-11-30"),
                unit("2026-12-01", "reguler", "2"),
            ]),
            "1",
            "2026-12-15",
        );
        expect(r).toMatchObject({
            bersih: 270,
            reguler: 2,
            internasional: 1,
            kas: 30,
            kasPersen: "10%",
            beda: 180,
            lalu: "2026-11",
        });
        expect(r.minggu).toEqual([
            { n: 1, rp: 90 },
            { n: 2, rp: 180 },
            { n: 0, rp: 0 },
            { n: 0, rp: 0 },
            { n: 0, rp: 0 },
        ]);
    });
    it("a cut comes off the month and off its week; a zeroed session is not cut twice", () => {
        const r = bulanSaya(
            data(
                [unit("2026-12-01"), unit("2026-12-08")],
                [
                    { nim: "1", tanggal: "2026-12-08", jumlah: 20, nolkan: false },
                    { nim: "1", tanggal: "2026-12-08", jumlah: 50, nolkan: true },
                ],
            ),
            "1",
            "2026-12-15",
        );
        expect(r.bersih).toBe(160);
        expect(r.minggu[1]).toEqual({ n: 1, rp: 70 });
    });
    it("nothing yet: my own cash fund rate, January looks back to December", () => {
        expect(bulanSaya(data([]), "1", "2027-01-03")).toMatchObject({
            bersih: 0,
            kasPersen: "12%",
            beda: 0,
            lalu: "2026-12",
        });
    });
});
