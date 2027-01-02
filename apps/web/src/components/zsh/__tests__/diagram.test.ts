import { describe, expect, it } from "vitest";
import { sekitar, semua } from "../diagram";
import type { Tabel } from "../PohonTabel";

const t = (nama: string, ...ke: string[]): Tabel => ({
    nama,
    baris: 1,
    hanyaBaca: false,
    kolom: [
        { nama: "id", tipe: "int4", kunci: true, ke: null },
        ...ke.map((k) => ({ nama: `${k}_id`, tipe: "int4", kunci: false, ke: k })),
        { nama: "catatan", tipe: "text", kunci: false, ke: null },
    ],
});
const TABEL = [t("nilai", "sesi", "asisten"), t("sesi", "asisten", "sesi"), t("asisten"), t("hadir", "sesi"), t("log")];
const kotak = (d: ReturnType<typeof semua>, id: string) => d.kotak.find((k) => k.id === id)!;
const tumpang = (d: ReturnType<typeof semua>) =>
    d.kotak.some((a, i) =>
        d.kotak.slice(i + 1).some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h),
    );

describe("one table and what it is tied to", () => {
    const d = sekitar(TABEL, "sesi");
    it("has the tables that point to it on the left, what it points to on the right", () => {
        expect(d.kotak.map((k) => k.nama).sort()).toEqual(["asisten", "hadir", "nilai", "sesi"]);
        expect(kotak(d, "kiri nilai").x).toBeLessThan(kotak(d, "sesi").x);
        expect(kotak(d, "kanan asisten").x).toBeGreaterThan(kotak(d, "sesi").x);
    });
    it("draws one line per link, and none to itself", () => {
        expect(d.garis.map((g) => `${g.dari} > ${g.ke}`).sort()).toEqual([
            "kiri hadir > sesi",
            "kiri nilai > sesi",
            "sesi > kanan asisten",
        ]);
    });
    it("names the key and the links in the box, and counts the rest", () => {
        expect(kotak(d, "sesi").kolom.map((k) => k.nama)).toEqual(["id", "asisten_id", "sesi_id"]);
        expect(kotak(d, "sesi").sisa).toBe(1);
    });
    it("lays no box on another and keeps all within its own size", () => {
        expect(tumpang(d)).toBe(false);
        for (const k of d.kotak) {
            expect(k.x >= 0 && k.y >= 0 && k.x + k.w <= d.w && k.y + k.h <= d.h).toBe(true);
        }
    });
    it("stands a table without links alone", () => {
        expect(sekitar(TABEL, "log").kotak).toHaveLength(1);
        expect(sekitar(TABEL, "tidak_ada").kotak).toHaveLength(0);
    });
});

describe("every table", () => {
    it("has each once, what is pointed to further right, the untied ones below", () => {
        const d = semua(TABEL);
        expect(d.kotak.map((k) => k.nama).sort()).toEqual(["asisten", "hadir", "log", "nilai", "sesi"]);
        expect(kotak(d, "nilai").x).toBeLessThan(kotak(d, "sesi").x);
        expect(kotak(d, "sesi").x).toBeLessThan(kotak(d, "asisten").x);
        expect(kotak(d, "log").y).toBeGreaterThan(Math.max(...["nilai", "sesi", "asisten"].map((n) => kotak(d, n).y)));
        expect(tumpang(d)).toBe(false);
    });
    it("ends also when two tables point to each other", () => {
        const d = semua([t("a", "b"), t("b", "a")]);
        expect(d.kotak).toHaveLength(2);
        expect(tumpang(d)).toBe(false);
    });
});
