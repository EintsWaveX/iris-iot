/**
 * The PC's hunt list (jadwalModul4Hari) with a Module 4 session running next to another (review I3): only
 * the Module 4 session's own groups, keyed by their stored number, named by their own number from 1.
 */
import { describe, expect, it, vi } from "vitest";
import { kelompok, sesi } from "../schema";

const M = Date.now() - 10 * 60_000;
const modul4 = {
    id: 11,
    slot: 2,
    mulai: "09:30",
    status: "berjalan",
    modul: 4,
    kelompokDari: 5,
    jumlahKelompok: 3,
    mulaiPada: new Date(M),
    dibuatPada: new Date(M),
    durasiMenit: 150,
};
const modul2 = {
    id: 10,
    slot: 1,
    mulai: "06:30",
    status: "berjalan",
    modul: 2,
    kelompokDari: 0,
    jumlahKelompok: 5,
    mulaiPada: new Date(M),
    dibuatPada: new Date(M - 1000),
    durasiMenit: 150,
};
const regu = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
    nomor: n,
    nama: n > 5 ? `Kelompok ${n - 5}` : `Kelompok ${n}`,
    kelompokAktif: true,
    sesiAktif: null,
    nim: `n${n}`,
    anggotaNama: "x",
}));

function chain(): unknown {
    let tabel: unknown = null;
    let urut = false;
    const p: Record<string, unknown> = {};
    for (const m of ["where", "limit", "innerJoin", "leftJoin"]) p[m] = () => p;
    p.orderBy = () => {
        urut = true;
        return p;
    };
    p.from = (t: unknown) => {
        tabel = t;
        return p;
    };
    // The running-sessions read orders by start; the Module 4 slot read does not.
    p.then = (ok: (v: unknown) => unknown) =>
        ok(tabel === sesi ? (urut ? [modul4, modul2] : [modul4]) : tabel === kelompok ? regu : []);
    return p;
}
vi.mock("../db", () => ({ getDb: () => ({ select: () => chain() }) }));

const { jadwalModul4Hari } = await import("../session/sessions");

describe("jadwalModul4Hari next to another session", () => {
    it("lists only the Module 4 session's groups, named from Kelompok 1", async () => {
        const j = await jadwalModul4Hari("2026-12-01");
        const r = j?.sesi[0].regu ?? {};
        expect(Object.keys(r)).toEqual(["6", "7", "8"]);
        expect(r["6"].nama).toBe("Vela");
    });
});
