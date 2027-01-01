import { describe, expect, it } from "vitest";
import { bacaJalur, samarkan, samarkanAlamat } from "../rekam";
import { nilaiSel, sqlMenulis, susunUbahan, type Kolom } from "../tabel";
import { dariPg, lama, pesanZsh, ukuran } from "../zsh";

const kol = (nama: string, x: Partial<Kolom> = {}): Kolom => ({
    nama,
    tipe: "text",
    wajib: true,
    bawaan: null,
    kunci: false,
    ...x,
});
const KOLOM = [kol("nim", { kunci: true }), kol("nama"), kol("catatan", { wajib: false })];
const BARIS = [
    { nim: "1", nama: "Ani", catatan: null },
    { nim: "2", nama: "Budi", catatan: "lama" },
];
const sunting = (x: [number, { isi: Record<string, string>; hapus?: boolean }][]) =>
    susunUbahan("asisten", KOLOM, BARIS, new Map(x), []);

describe("the grid's edits", () => {
    it("sends only the changed columns, with what the page showed", () =>
        expect(sunting([[0, { isi: { nama: "Ana", catatan: "" } }]])).toEqual([
            {
                jenis: "ubah",
                tabel: "asisten",
                kunci: { nim: "1" },
                lama: { nama: "Ani" },
                baru: { nama: "Ana" },
            },
        ]));
    it("sees no change in a cell put back", () => expect(sunting([[1, { isi: { nama: "Budi" } }]])).toEqual([]));
    it("clears a cell to NULL where the column allows it, to empty text where not", () => {
        expect(sunting([[1, { isi: { catatan: "" } }]])[0]!.baru).toEqual({ catatan: null });
        expect(nilaiSel(KOLOM[1]!, "")).toBe("");
    });
    it("deletes the row as it was shown, whatever was typed in it", () =>
        expect(sunting([[1, { isi: { nama: "x" }, hapus: true }]])).toEqual([
            { jenis: "hapus", tabel: "asisten", kunci: { nim: "2" }, lama: BARIS[1], baru: {} },
        ]));
    it("leaves the empty columns of a new row to their defaults", () =>
        expect(susunUbahan("t", KOLOM, BARIS, new Map(), [{ nim: "3", nama: "", catatan: "" }])).toEqual([
            { jenis: "tambah", tabel: "t", kunci: {}, lama: {}, baru: { nim: "3" } },
        ]));
});

describe("which way a statement goes", () => {
    it.each([
        "update a set b = 1",
        " DELETE from a",
        "-- x\ninsert into a values (1)",
        "/* y */ merge into a using b on true when matched then delete",
        "with x as (delete from a returning *) select * from x",
    ])("reviewed: %s", (q) => expect(sqlMenulis(q)).toBe(true));
    it.each(["select 1", "with x as (select 1) select * from x", "-- update a\nselect 'delete from a'", "table a", ""])(
        "read: %s",
        (q) => expect(sqlMenulis(q)).toBe(false),
    );
});

describe("what Inspeksi keeps", () => {
    it("masks keys, passwords and codes", () => {
        const t = samarkan(
            '{"nim":"1","password":"rahasia","kodeSesi": "ABC1","token":"a\\"b","n":[{"kunci":123}],"nama":"Ani"}',
        );
        expect(t).not.toMatch(/rahasia|ABC1|a\\"b|123/);
        expect(t).toContain('"nama":"Ani"');
        expect(samarkanAlamat("/api/x?hari=2&token=abc&kode=12")).toBe("/api/x?hari=2&token=••••&kode=••••");
    });
    it("reads a value by its path and runs nothing", () => {
        const akar = { document: { title: "IRIS", f: () => 1 }, a: [{ b: 2 }] };
        expect([
            bacaJalur("document.title", akar),
            bacaJalur("a[0].b", akar),
            bacaJalur("document.f", akar),
            bacaJalur("x.y.z", akar),
        ]).toEqual(["IRIS", "2", "(fungsi)", "undefined"]);
        for (const j of ["alert(1)", "a=1", "a[b]", "`${1}`", ""]) expect(() => bacaJalur(j, akar)).toThrow();
    });
});

describe("words", () => {
    it("says a time, a size, a length and a refusal", () => {
        expect(dariPg("2026-12-29 03:04:05.678901+00").toISOString()).toBe("2026-12-29T03:04:05.678Z");
        expect([ukuran(0), ukuran(1536), ukuran(222_298_112)]).toEqual(["0 B", "1,5 KB", "212 MB"]);
        expect([lama(90), lama(7300), lama(1_036_800)]).toEqual(["1 menit", "2 jam", "12 hari"]);
        expect(pesanZsh({ kode: "basis", pesan: "permission denied" })).toBe("permission denied");
        expect(pesanZsh({ kode: "aneh" })).toContain("aneh");
    });
});
