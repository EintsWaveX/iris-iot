import { describe, expect, it } from "vitest";
import {
    bacaPerburuanSesi,
    keadaanPerburuan,
    perburuanBerjalan,
    hotspotKelompok,
    penghargaanKelompok,
    saringHotspot,
    saringPerburuan,
    tautanPerburuan,
    wifiIrisIot,
    wifiQr,
} from "../perburuan";

const contoh = {
    versi: 1,
    jam: "13:52:04:120",
    sesi: 2,
    mulai: true,
    selesai: false,
    berjalan: 120,
    grup: [
        {
            grup: 1,
            status: "berburu",
            heat: "hangat",
            rank: 2,
            durasi: null,
            klaim_ke: 0,
            anggota: [
                { nim: "1302010", peran: "pemandu", hadir: true },
                { nim: "1302011", peran: null, hadir: false },
                { nim: "", peran: "pemandu", hadir: true },
            ],
        },
        { grup: 2, status: "menang", heat: "membara", rank: 1, durasi: 640, klaim_ke: 1, anggota: [] },
        { grup: 99, status: "x", anggota: [] },
    ],
    penghargaan: {
        podium: [{ grup: 2, posisi: 1, durasi: 640 }],
        tautan_tercepat: { grup: 1, nilai: 38, satuan: "ms" },
        tautan_terandal: null,
    },
    peristiwa: [
        { kind: "zona", grup: 1, at: "13:58:12:004", t: 366, heat: "hangat" },
        { kind: "rahasia", grup: 1, at: "13:58:13:004", t: 367 },
        { kind: "ditemukan", grup: 2, at: "14:02:51:000", t: 640, durasi: 640, dari: "Raka" },
    ],
};

describe("saringPerburuan, key rounds", () => {
    it("reads the key round, when it was turned and which groups use an old key", () => {
        const r = saringPerburuan({
            ...contoh,
            kunci_epoch: 2,
            kunci_diputar: 1_763_100_000.4,
            kunci_salah: [3, 99, "x", 3],
        })!;
        expect(r.kunciEpoch).toBe(2);
        expect(r.kunciDiputar).toBe(1_763_100_000);
        expect(r.kunciSalah).toEqual([3, 3]);
    });

    it("defaults to round 0 for a PC that does not report rounds yet", () => {
        const r = saringPerburuan(contoh)!;
        expect(r.kunciEpoch).toBe(0);
        expect(r.kunciDiputar).toBeNull();
        expect(r.kunciSalah).toEqual([]);
    });

    it("reads its own stored copy back", () => {
        const first = saringPerburuan({ ...contoh, kunci_epoch: 1, kunci_diputar: 1_763_000_000 })!;
        const again = saringPerburuan(first)!;
        expect(again.kunciEpoch).toBe(1);
        expect(again.kunciDiputar).toBe(1_763_000_000);
    });
});

describe("saringPerburuan", () => {
    it("keeps the known shape and drops the rest", () => {
        const r = saringPerburuan(contoh)!;
        expect(r.sesi).toBe(2);
        expect(r.grup.map((g) => g.grup)).toEqual([1, 2]);
        expect(r.grup[0].anggota).toEqual([
            { nim: "1302010", peran: "pemandu", hadir: true },
            { nim: "1302011", peran: null, hadir: false },
        ]);
        expect(r.grup[1].klaimKe).toBe(1);
        expect(r.peristiwa.map((e) => e.kind)).toEqual(["zona", "ditemukan"]);
        expect(r.peristiwa[1]).not.toHaveProperty("dari");
    });

    it("reads its own stored copy back the same", () => {
        const r = saringPerburuan(contoh)!;
        expect(saringPerburuan(JSON.parse(JSON.stringify(r)))).toEqual(r);
    });

    it("rejects an unknown version or a missing group list", () => {
        expect(saringPerburuan({ ...contoh, versi: 2 })).toBeNull();
        expect(saringPerburuan({ versi: 1 })).toBeNull();
        expect(saringPerburuan("x")).toBeNull();
    });
});

describe("keadaanPerburuan", () => {
    const r = saringPerburuan(contoh)!;
    const jalan = { mulai: "2026-10-08T13:00:00Z", selesai: null, oleh: "1101200009" };
    it("follows the round once the Asisten started the hunt", () => {
        expect(keadaanPerburuan(null, 1, jalan)).toBe("tunggu");
        expect(keadaanPerburuan({ ...r, sesi: null }, 1, jalan)).toBe("tunggu");
        expect(keadaanPerburuan({ ...r, mulai: false }, 1, jalan)).toBe("buka");
        expect(keadaanPerburuan(r, 1, jalan)).toBe("main");
        expect(keadaanPerburuan(r, 2, jalan)).toBe("selesai");
        expect(keadaanPerburuan({ ...r, selesai: true }, 1, jalan)).toBe("selesai");
    });

    it("stays locked until Mulai Perburuan, whatever the PC reports", () => {
        expect(keadaanPerburuan(r, 1)).toBe("belum");
        expect(keadaanPerburuan(r, 1, null)).toBe("belum");
        expect(keadaanPerburuan(r, 1, { mulai: null, selesai: null, oleh: null })).toBe("belum");
    });

    it("is over after Selesai Perburuan, the result still readable", () => {
        expect(keadaanPerburuan(r, 1, { ...jalan, selesai: "2026-10-08T14:00:00Z" })).toBe("selesai");
    });
});

describe("bacaPerburuanSesi and perburuanBerjalan", () => {
    it("reads the record and tells a running hunt apart", () => {
        const p = bacaPerburuanSesi({ mulai: "2026-10-08T13:00:00Z", selesai: null, oleh: "x" });
        expect(p).toEqual({ mulai: "2026-10-08T13:00:00Z", selesai: null, oleh: "x" });
        expect(perburuanBerjalan(p)).toBe(true);
        expect(perburuanBerjalan({ ...p!, selesai: "2026-10-08T14:00:00Z" })).toBe(false);
        expect(perburuanBerjalan(null)).toBe(false);
        expect(bacaPerburuanSesi(null)).toBeNull();
        expect(bacaPerburuanSesi({ mulai: 5 })).toEqual({ mulai: null, selesai: null, oleh: null });
    });
});

describe("penghargaanKelompok", () => {
    const r = saringPerburuan(contoh)!;
    it("picks one group's awards", () => {
        expect(penghargaanKelompok(r.penghargaan, 2)).toEqual([{ kunci: "podium", posisi: 1 }]);
        expect(penghargaanKelompok(r.penghargaan, 1)).toEqual([{ kunci: "tautan_tercepat", nilai: 38, satuan: "ms" }]);
        expect(penghargaanKelompok(null, 1)).toEqual([]);
    });
});

describe("hotspot", () => {
    it("keeps only a named network", () => {
        expect(saringHotspot({ ssid: "LAB-AP", sandi: "contoh" })).toEqual({
            ssid: "LAB-AP",
            sandi: "contoh",
        });
        expect(saringHotspot({ ssid: "" })).toBeNull();
        expect(saringHotspot({ ssid: "LAB" })).toEqual({ ssid: "LAB", sandi: null });
    });

    it("names each group's own phone hotspot", () => {
        expect(hotspotKelompok(3).ssid).toBe("IRIS-G3");
        expect(hotspotKelompok(1).ssid).not.toBe(hotspotKelompok(2).ssid);
        expect(hotspotKelompok(1).sandi.length).toBeGreaterThanOrEqual(8);
    });
});

describe("scoreboard link and join code", () => {
    it("puts the code in the fragment, which a browser never sends", () => {
        expect(tautanPerburuan("K7QX4M")).toBe("https://hunt.irisiotlab.com/#k=K7QX4M");
        expect(tautanPerburuan(null)).toBe("https://hunt.irisiotlab.com/");
        expect(tautanPerburuan("K7QX4M")).not.toContain("?");
    });

    it("points at the PC's own address on the IRIS_IOT network, over plain http", () => {
        expect(tautanPerburuan("K7QX4M", "iris_iot")).toBe("http://192.168.4.1:8080/#k=K7QX4M");
        expect(tautanPerburuan(null, "iris_iot")).toBe("http://192.168.4.1:8080/");
        expect(tautanPerburuan("K7QX4M", "internet")).toBe(tautanPerburuan("K7QX4M"));
    });

    it("makes a WIFI: QR text that escapes what the format reserves", () => {
        expect(wifiQr("IRIS_IOT", "13015954")).toBe("WIFI:S:IRIS_IOT;T:WPA;P:13015954;;");
        expect(wifiQr("a;b", "p:w")).toBe("WIFI:S:a\\;b;T:WPA;P:p\\:w;;");
        expect(wifiQr("open", null)).toBe("WIFI:S:open;T:nopass;;");
    });

    it("shows the Wi-Fi the PC reported, or the standard one with the shared password", () => {
        expect(wifiIrisIot({ ssid: "LabNet", sandi: "abcd1234" })).toMatchObject({
            ssid: "LabNet",
            sandi: "abcd1234",
        });
        const baku = wifiIrisIot(null);
        expect(baku.ssid).toBe("IRIS_IOT");
        expect(baku.sandi).toBe(hotspotKelompok(1).sandi);
        expect(baku.qr).toContain("S:IRIS_IOT;");
        // an agent that reported the name but not the password
        expect(wifiIrisIot({ ssid: "IRIS_IOT", sandi: null }).sandi).toBe(hotspotKelompok(1).sandi);
    });

    it("keeps only a well-formed code from the PC's summary", () => {
        expect(saringPerburuan({ ...contoh, kode: "K7QX4M" })?.kode).toBe("K7QX4M");
        expect(saringPerburuan({ ...contoh, kode: "k7 qx" })?.kode).toBeNull();
        expect(saringPerburuan({ ...contoh, kode: 12345 })?.kode).toBeNull();
        expect(saringPerburuan(contoh)?.kode).toBeNull();
    });

    it("keeps only a well-formed Asisten token", () => {
        expect(saringPerburuan({ ...contoh, token: "QXA3W7" })?.token).toBe("QXA3W7");
        expect(saringPerburuan({ ...contoh, token: "qxa3w7" })?.token).toBeNull();
        expect(saringPerburuan({ ...contoh, token: "AB" })?.token).toBeNull();
        expect(saringPerburuan({ ...contoh, token: 123456 })?.token).toBeNull();
        expect(saringPerburuan(contoh)?.token).toBeNull();
    });

    it("keeps only well-formed per-group board keys", () => {
        const kunci = saringPerburuan({
            ...contoh,
            kunci: { "1": "MPLLTH9L", "2": "short", "3": "lowercase", x: "ABCDEFGH", "4": 12345678 },
        })?.kunci;
        expect(kunci).toEqual({ "1": "MPLLTH9L" });
        expect(saringPerburuan(contoh)?.kunci).toEqual({});
        expect(saringPerburuan({ ...contoh, kunci: "MPLLTH9L" })?.kunci).toEqual({});
    });
});
