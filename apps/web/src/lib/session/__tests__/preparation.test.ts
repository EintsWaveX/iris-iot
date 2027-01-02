import { describe, expect, it } from "vitest";
import { acak, beda, hakRoster, isi, jumlah, masuk, pilihAwal, pindah, taruh, type Grup } from "../preparation";

const orang = (...n: string[]) => n.map((x) => ({ nim: x, nama: `Nama ${x}` }));
const g = (nomor: number, members: string[], x: Partial<Grup> = {}): Grup => ({
    nomor,
    aktif: true,
    klp: null,
    members: orang(...members),
    ...x,
});
const isiGrup = (a: Grup[]) => a.map((x) => x.members.map((m) => m.nim).join(""));
const bebas = (...x: [string, string][]) =>
    x.map(([nim, kelas]) => ({ nim, nama: `Nama ${nim}`, kelas: kelas as "reguler" }));

describe("pindah", () => {
    const dua = [g(1, ["a", "b"]), g(2, ["c", "d"]), g(3, ["e"])];
    it("moves someone to a group with room", () => {
        const r = pindah(dua, "a", 3, 2);
        expect([isiGrup(r.grup), r.tukar]).toEqual([["b", "cd", "ea"], null]);
    });
    it("a full group sends its last one back to where the other came from", () => {
        const r = pindah(dua, "a", 2, 2);
        expect([isiGrup(r.grup), r.tukar?.nim]).toEqual([["bd", "ca", "e"], "d"]);
    });
    it("0 is the list of praktikan, and the same group changes nothing", () => {
        expect(isiGrup(pindah(dua, "c", 0, 2).grup)).toEqual(["ab", "d", "e"]);
        expect(pindah(dua, "c", 2, 2).grup).toBe(dua);
    });
    it("a group that does not run takes nobody", () => {
        const off = [g(1, ["a"]), g(2, [], { aktif: false })];
        expect(pindah(off, "a", 2, 4).grup).toBe(off);
    });
});

describe("taruh", () => {
    const dua = [g(1, ["a", "b"]), g(2, ["c", "d"])];
    const x = orang("a")[0]!;
    it("lands before the row it is dropped on, or at the end", () => {
        expect([isiGrup(taruh(dua, x, 2, "d")), isiGrup(taruh(dua, x, 2))]).toEqual([
            ["b", "cad"],
            ["b", "cda"],
        ]);
        expect(isiGrup(taruh(dua, orang("b")[0]!, 1, "a"))).toEqual(["ba", "cd"]);
    });
    it("dropped on itself or on a group that does not run: nothing", () => {
        expect(taruh(dua, x, 1, "a")).toBe(dua);
        const off = [dua[0]!, g(2, [], { aktif: false })];
        expect(taruh(off, x, 2)).toBe(off);
    });
});

describe("masuk", () => {
    it("takes the first running group with room", () => {
        const r = masuk([g(1, ["a", "b"]), g(2, [], { aktif: false }), g(3, ["c"])], orang("z")[0]!, 2);
        expect([r?.nomor, r && isiGrup(r.grup)]).toEqual([3, ["ab", "", "cz"]]);
    });
    it("is null when every group is full", () => expect(masuk([g(1, ["a", "b"])], orang("z")[0]!, 2)).toBeNull());
});

describe("isi and acak", () => {
    const kosong = [g(1, ["a"]), g(2, [], { aktif: false }), g(3, [])];
    it("fills in order, the slot's own class first and then by name", () => {
        expect(
            isiGrup(isi(kosong, bebas(["z", "internasional"], ["y", "reguler"], ["x", "reguler"]), 2, "reguler")),
        ).toEqual(["ax", "", "yz"]);
    });
    it("deals the rest to whichever group has the fewest, and nobody twice", () => {
        const r = acak(
            kosong,
            bebas(["p", "reguler"], ["q", "reguler"], ["r", "reguler"], ["s", "reguler"]),
            2,
            "reguler",
            () => 0,
        );
        expect(r.map((x) => x.members.length)).toEqual([2, 0, 2]);
        expect(new Set(r.flatMap((x) => x.members.map((m) => m.nim))).size).toBe(4);
    });
    it("leaves a full group alone, also one with more people than seats", () => {
        expect(isiGrup(isi([g(1, ["a", "b", "c"])], bebas(["z", "reguler"]), 2, null))).toEqual(["abc"]);
    });
});

describe("jumlah", () => {
    const lima = [1, 2, 3, 4, 5].map((n) => g(n, [`${n}a`, `${n}b`, `${n}c`, `${n}d`]));
    it("fewer groups send their people back to the list", () => {
        const r = jumlah(lima, 3);
        expect([r.grup.length, r.keluar.map((x) => x.nim)]).toEqual([
            3,
            ["4a", "4b", "4c", "4d", "5a", "5b", "5c", "5d"],
        ]);
    });
    it("more groups start empty and running", () => {
        const r = jumlah(lima, 6);
        expect([r.grup.at(-1), r.keluar]).toEqual([g(6, []), []]);
    });
});

describe("beda", () => {
    const dasar = [g(1, ["a", "b"]), g(2, ["c"])];
    it("counts people who sit somewhere else", () => {
        expect(beda(dasar, dasar)).toBe(0);
        expect(beda(dasar, pindah(dasar, "a", 2, 4).grup)).toBe(1);
        expect(beda(dasar, pindah(dasar, "a", 0, 4).grup)).toBe(1);
    });
    it("a move and its way back is no change", () => {
        expect(beda(dasar, pindah(pindah(dasar, "c", 1, 4).grup, "c", 2, 4).grup)).toBe(0);
    });
    it("another order in the same group counts once, because the order is saved", () => {
        expect(beda(dasar, [g(1, ["b", "a"]), g(2, ["c"])])).toBe(1);
    });
    it("counts a switched group, a KLP and an added group", () => {
        expect(beda(dasar, [g(1, ["a", "b"], { aktif: false }), g(2, ["c"], { klp: "07" }), g(3, [])])).toBe(3);
    });
});

describe("pilihAwal", () => {
    const j = (hari: number, slot: number, asisten: string[]) => ({
        id: hari * 10 + slot,
        hari,
        slot,
        asisten,
        status: "aktif",
    });
    const p = {
        sesi: null,
        jadwal: [j(1, 2, ["LAD"]), j(3, 1, ["GAC"]), j(4, 3, ["LAD"])],
        minggu: {},
        draf: [{ id: 12 }],
        kode: "LAD",
        kini: "3-1",
    };
    it("opens the running slot first", () => expect(pilihAwal({ ...p, sesi: { hari: 3, slot: 1 } })).toBe("3-1"));
    it("a makeup runs: the first draft, or nothing to pick", () => {
        expect(pilihAwal({ ...p, sesi: { hari: 3, slot: null } })).toBe("d12");
        expect(pilihAwal({ ...p, draf: [], sesi: { hari: 3, slot: null } })).toBe("4-3");
    });
    it("my next slot this week, else my first one, else the clock's", () => {
        expect(pilihAwal(p)).toBe("4-3");
        expect(pilihAwal({ ...p, kini: "5-1" })).toBe("1-2");
        expect(pilihAwal({ ...p, kode: "XYZ" })).toBe("3-1");
    });
});

describe("hakRoster", () => {
    const row = { asisten: ["LAD"], pengganti: [{ kode: "mae" }] };
    const h = (hak: object, kode: string, jenis: "slot" | "susulan" = "slot") =>
        hakRoster({ jenis, hak, row, minggu: undefined, kode });
    it("a slot: its people, its substitutes and the Jadwal right", () => {
        expect([h({}, "lad"), h({}, "MAE"), h({ jadwal: true }, "GAC"), h({}, "GAC"), h({}, "")]).toEqual([
            "ok",
            "ok",
            "ok",
            "slot",
            "slot",
        ]);
    });
    it("a makeup draft: the full Pair right only, as the server asks", () => {
        expect([
            h({ pair: true }, "GAC", "susulan"),
            h({ jadwal: true }, "LAD", "susulan"),
            h({ pair: "kelompok" }, "LAD", "susulan"),
        ]).toEqual(["ok", "draf", "draf"]);
    });
});
