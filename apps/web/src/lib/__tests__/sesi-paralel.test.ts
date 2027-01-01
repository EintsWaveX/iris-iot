import { describe, expect, it } from "vitest";
import {
    adaYangBerakhir,
    caraLanjut,
    cukupNomor,
    dalamRentang,
    dalamSaring,
    saringNomor,
    bentrokRentang,
    bolehParalel,
    kelompokDariBaru,
    nomorTampil,
    perluSaring,
    pulihkanRoster,
    pilihUntukNomor,
    pilihSesi,
    rentangKelompok,
    type SesiRingkas,
} from "../sesi-paralel";

const s = (
    id: number,
    jenis: SesiRingkas["jenis"],
    modul: number,
    kelompokDari: number,
    jumlahKelompok: number,
): SesiRingkas => ({ id, jenis, modul, kelompokDari, jumlahKelompok });

describe("parallel session rules", () => {
    it("parallel for reguler and susulan, one Module 4 at most, never with TOT", () => {
        expect(bolehParalel({ jenis: "susulan", modul: 3 }, [s(1, "susulan", 2, 0, 3)])).toBe(true);
        expect(bolehParalel({ jenis: "reguler", modul: 2 }, [s(1, "susulan", 2, 0, 3)])).toBe(true);
        expect(bolehParalel({ jenis: "susulan", modul: 4 }, [s(1, "reguler", 2, 0, 3)])).toBe(true);
        expect(bolehParalel({ jenis: "reguler", modul: 4 }, [s(1, "susulan", 4, 0, 3)])).toBe(false);
        expect(bolehParalel({ jenis: "tot", modul: 2 }, [s(1, "susulan", 2, 0, 3)])).toBe(false);
        expect(bolehParalel({ jenis: "susulan", modul: 2 }, [s(1, "tot", 2, 0, 3)])).toBe(false);
        expect(bolehParalel({ jenis: "susulan", modul: 2 }, [])).toBe(false);
    });

    it("shown number restarts at 1 per session", () => {
        expect(nomorTampil(4, { kelompokDari: 3 })).toBe(1);
        expect(nomorTampil(2, { kelompokDari: 0 })).toBe(2);
    });

    it("offset is the first free gap that fits (review I1)", () => {
        expect(kelompokDariBaru([], 5)).toBe(0);
        expect(kelompokDariBaru([s(1, "susulan", 2, 0, 3), s(2, "susulan", 3, 3, 2)], 2)).toBe(5);
        // Slot 1 (1-5) ended, a susulan holds 6-8: the next slot's 5 groups take 1-5 again.
        expect(kelompokDariBaru([s(2, "susulan", 3, 5, 3)], 5)).toBe(0);
        // A gap too small is skipped.
        expect(kelompokDariBaru([s(1, "reguler", 2, 0, 2), s(2, "susulan", 3, 3, 2)], 2)).toBe(5);
        expect(kelompokDariBaru([s(1, "reguler", 2, 0, 2), s(2, "susulan", 3, 3, 2)], 1)).toBe(2);
    });

    it("range is inclusive", () => {
        expect(rentangKelompok({ kelompokDari: 3, jumlahKelompok: 2 })).toEqual({ dari: 4, sampai: 5 });
    });

    it("a lone session from offset 0 is never filtered", () => {
        expect(perluSaring({ kelompokDari: 0 }, 1)).toBe(false);
        expect(perluSaring({ kelompokDari: 3 }, 1)).toBe(true);
        expect(perluSaring({ kelompokDari: 0 }, 2)).toBe(true);
    });

    it("growing into a neighbour's range is a clash", () => {
        const a = s(1, "susulan", 2, 0, 3);
        const b = s(2, "susulan", 3, 3, 2);
        expect(bentrokRentang(a, 4, [b])).toBe(true);
        expect(bentrokRentang(a, 2, [b])).toBe(false);
        expect(bentrokRentang(b, 3, [a])).toBe(false);
    });
});

describe("pilihSesi: which running session a request means", () => {
    const A = { id: 10 };
    const B = { id: 11 }; // newest first: [B, A]
    const kosong = new Map<number, Set<string>>();

    it("one running: always it, whoever asks", () => {
        expect(pilihSesi([A], { role: "praktikan", nim: "x", sesiId: 99 }, 77, kosong)).toBe(A);
    });
    it("none running: null", () => {
        expect(pilihSesi([], null, null, kosong)).toBeNull();
    });
    it("praktikan cookie wins", () => {
        expect(pilihSesi([B, A], { role: "praktikan", nim: "x", sesiId: 10 }, null, kosong)).toBe(A);
    });
    it("asisten header next, only if running", () => {
        expect(pilihSesi([B, A], { role: "asisten", nim: "a" }, 10, kosong)).toBe(A);
        expect(pilihSesi([B, A], { role: "asisten", nim: "a" }, 99, kosong)).toBe(B);
    });
    it("praktikan cannot pick by header", () => {
        expect(pilihSesi([B, A], { role: "praktikan", nim: "x", sesiId: null }, 10, kosong)).toBe(B);
    });
    it("asisten assignment next", () => {
        const di = new Map([[10, new Set(["a"])]]);
        expect(pilihSesi([B, A], { role: "asisten", nim: "a" }, null, di)).toBe(A);
    });
    it("otherwise newest", () => {
        expect(pilihSesi([B, A], null, null, kosong)).toBe(B);
    });
});

describe("adaYangBerakhir: the lab clock tells pages when a session ended", () => {
    it("one of two parallel sessions ending counts", () => {
        expect(adaYangBerakhir([10, 11], [11])).toBe(true);
    });
    it("a new one starting, or the first minute, does not", () => {
        expect(adaYangBerakhir([10], [10, 11])).toBe(false);
        expect(adaYangBerakhir(undefined, [])).toBe(false);
        expect(adaYangBerakhir([], [])).toBe(false);
    });
});

describe("caraLanjut: reopening an ended session next to running ones", () => {
    it("nothing running: reopen as before", () => {
        expect(caraLanjut(s(10, "susulan", 2, 0, 3), [])).toBe("akhiri");
    });
    it("its range still free: runs alongside", () => {
        expect(caraLanjut(s(10, "susulan", 2, 0, 3), [s(11, "susulan", 3, 3, 2)])).toBe("paralel");
    });
    it("a newer session took its numbers: refused, nobody is ended", () => {
        expect(caraLanjut(s(10, "susulan", 2, 3, 2), [s(12, "reguler", 3, 3, 3)])).toBe("bentrok");
    });
    it("next to a TOT, or as a second Module 4: ends the others, as before", () => {
        expect(caraLanjut(s(10, "susulan", 2, 0, 3), [s(11, "tot", 2, 0, 2)])).toBe("akhiri");
        expect(caraLanjut(s(10, "reguler", 4, 0, 3), [s(11, "susulan", 4, 3, 2)])).toBe("akhiri");
    });
});

describe("saringNomor / dalamRentang: a session's own groups", () => {
    it("a lone session from 0 is not filtered", () => {
        expect(saringNomor({ kelompokDari: 0, jumlahKelompok: 5 }, 1)).toBeNull();
    });
    it("a parallel session keeps to its range", () => {
        expect(saringNomor({ kelompokDari: 3, jumlahKelompok: 2 }, 2)).toEqual({ dari: 4, sampai: 5 });
        expect(saringNomor({ kelompokDari: 0, jumlahKelompok: 3 }, 2)).toEqual({ dari: 1, sampai: 3 });
    });
    it("a group number belongs to the session that holds it", () => {
        const b = { kelompokDari: 3, jumlahKelompok: 2 };
        expect(dalamRentang(5, b)).toBe(true);
        expect(dalamRentang(1, b)).toBe(false);
        expect(dalamRentang(6, b)).toBe(false);
        expect(dalamRentang(5, { kelompokDari: 0, jumlahKelompok: 5 })).toBe(true);
        expect(dalamRentang(6, { kelompokDari: 0, jumlahKelompok: 5 })).toBe(false);
    });
});

describe("dalamSaring: a list filter that may be off", () => {
    it("no filter keeps every group", () => expect(dalamSaring(9, null)).toBe(true));
    it("a filter keeps its range only", () => {
        expect(dalamSaring(4, { dari: 4, sampai: 5 })).toBe(true);
        expect(dalamSaring(3, { dari: 4, sampai: 5 })).toBe(false);
    });
});

describe("pilihUntukNomor: the running session that holds a stored group number", () => {
    const A = { id: 10, kelompokDari: 0, jumlahKelompok: 3 };
    const B = { id: 11, kelompokDari: 3, jumlahKelompok: 2 };
    it("picks by range when several run", () => {
        expect(pilihUntukNomor([B, A], 5)).toBe(B);
        expect(pilihUntukNomor([B, A], 1)).toBe(A);
        expect(pilihUntukNomor([B, A], 9)).toBeNull();
    });
    it("a lone session answers for any number; none running is null", () => {
        expect(pilihUntukNomor([A], 9)).toBe(A);
        expect(pilihUntukNomor([], 1)).toBeNull();
    });
});

describe("cukupNomor: one lab, at most ten groups across every running session", () => {
    const A = { kelompokDari: 0, jumlahKelompok: 6 };
    it("fits up to ten", () => {
        expect(cukupNomor([A], 4, 10)).toBe(true);
    });
    it("refuses past ten", () => {
        expect(cukupNomor([A], 5, 10)).toBe(false);
    });
    it("counts a freed gap as free (review I1)", () => {
        expect(cukupNomor([{ kelompokDari: 5, jumlahKelompok: 3 }], 5, 10)).toBe(true);
    });
});

describe("pulihkanRoster: Lanjutkan brings a session's own groups back (review I2)", () => {
    it("alongside others, or whenever its groups were stored after others", () => {
        expect(pulihkanRoster("paralel", 0)).toBe(true);
        expect(pulihkanRoster("akhiri", 3)).toBe(true);
    });
    it("not for a session from 0 that ends the others, as before", () => {
        expect(pulihkanRoster("akhiri", 0)).toBe(false);
    });
});
