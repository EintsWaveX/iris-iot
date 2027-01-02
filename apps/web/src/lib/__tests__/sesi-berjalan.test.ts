/**
 * The running-session list behind currentSesi() (parallel sessions, 2026-12-15): every session past its
 * length is closed on its own, the rest stay, and a request picks its own session from them.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { anggota, sesi, sesiAsisten, sesiKelompok } from "../schema";

const MENIT = 60_000;
let baris: Record<string, unknown>[] = [];
let asisten: { sesiId: number; nim: string }[] = [];
let anggotaBaris: Record<string, unknown>[] = [];
let overrideBaris: { aktif: boolean }[] = [];
const ditutup: unknown[] = [];

function chain(): unknown {
    let tabel: unknown = null;
    const p: Record<string, unknown> = {};
    for (const m of ["where", "orderBy", "limit", "innerJoin", "leftJoin"]) p[m] = () => p;
    p.from = (t: unknown) => {
        tabel = t;
        return p;
    };
    p.then = (ok: (v: unknown) => unknown) =>
        ok(
            tabel === sesi
                ? baris
                : tabel === sesiAsisten
                  ? asisten
                  : tabel === anggota
                    ? anggotaBaris
                    : tabel === sesiKelompok
                      ? overrideBaris
                      : [],
        );
    return p;
}

vi.mock("../db", () => ({
    getDb: () => ({
        select: () => chain(),
        update: () => ({
            set: (v: unknown) => ({
                where: () => {
                    ditutup.push(v);
                    return Promise.resolve();
                },
            }),
        }),
    }),
}));

const { currentSesi, resolvePraktikan, sesiBerjalanSemua, sesiModul4, sesiUntukNim, sesiUntukNomor } =
    await import("../session/sessions");
const { dalamKonteksSesi } = await import("../session/context");

const row = (id: number, mulaiMenitLalu: number, durasiMenit = 150, kelompokDari = 0, jumlahKelompok = 3) => ({
    id,
    status: "berjalan",
    mulaiPada: new Date(Date.now() - mulaiMenitLalu * MENIT),
    dibuatPada: new Date(Date.now() - mulaiMenitLalu * MENIT),
    durasiMenit,
    kelompokDari,
    jumlahKelompok,
});

beforeEach(() => {
    baris = [];
    asisten = [];
    anggotaBaris = [];
    overrideBaris = [];
    ditutup.length = 0;
});

describe("running sessions", () => {
    it("closes only the session past its length and keeps the other", async () => {
        baris = [row(11, 10), row(10, 200)];
        const semua = await sesiBerjalanSemua();
        expect(semua.map((s) => s.id)).toEqual([11]);
        expect(ditutup.filter((v) => (v as { status?: string }).status === "selesai")).toHaveLength(1);
    });

    it("outside a request the newest is current", async () => {
        baris = [row(11, 10), row(10, 20)];
        expect((await currentSesi())?.id).toBe(11);
    });

    it("inside a request a praktikan gets the session of their cookie", async () => {
        baris = [row(11, 10), row(10, 20)];
        const s = await dalamKonteksSesi(
            { siapa: () => ({ role: "praktikan", nim: "x", sesiId: 10 }), diminta: null },
            () => currentSesi(),
        );
        expect(s?.id).toBe(10);
    });

    it("an Asisten assigned to the older session gets it", async () => {
        baris = [row(11, 10), row(10, 20)];
        asisten = [{ sesiId: 10, nim: "103" }];
        const s = await dalamKonteksSesi({ siapa: () => ({ role: "asisten", nim: "103" }), diminta: null }, () =>
            currentSesi(),
        );
        expect(s?.id).toBe(10);
    });
});

describe("resolvePraktikan with parallel sessions", () => {
    const grup = (nomor: number) => ({
        nim: "n1",
        nama: "A",
        kelompokId: 40 + nomor,
        kelompokNomor: nomor,
        kelompokNama: "Kelompok 1",
        kelompokAktif: true,
    });

    it("lands in the session that holds their group, not the newest", async () => {
        baris = [row(11, 10, 150, 3, 2), row(10, 20, 150, 0, 3)];
        anggotaBaris = [grup(2)];
        expect((await resolvePraktikan("n1"))?.sesiId).toBe(10);
        anggotaBaris = [grup(5)];
        expect((await resolvePraktikan("n1"))?.sesiId).toBe(11);
    });

    it("a group of no running session is not on any roster", async () => {
        baris = [row(11, 10, 150, 3, 2), row(10, 20, 150, 0, 3)];
        anggotaBaris = [grup(7)];
        expect(await resolvePraktikan("n1")).toBeNull();
    });

    it("a lone session keeps today's answer, and its per-session switch-off", async () => {
        baris = [row(10, 20)];
        anggotaBaris = [grup(2)];
        expect((await resolvePraktikan("n1"))?.sesiId).toBe(10);
        overrideBaris = [{ aktif: false }];
        expect(await resolvePraktikan("n1")).toBeNull();
    });
});

describe("sesiUntukNomor: the session that holds a stored group number", () => {
    it("picks by range when several run", async () => {
        baris = [row(11, 10, 150, 3, 2), row(10, 20, 150, 0, 3)];
        expect((await sesiUntukNomor(5))?.id).toBe(11);
        expect((await sesiUntukNomor(2))?.id).toBe(10);
        expect(await sesiUntukNomor(9)).toBeNull();
    });
    it("a lone session answers for any number, as before", async () => {
        baris = [row(10, 20)];
        expect((await sesiUntukNomor(9))?.id).toBe(10);
    });
});

describe("sesiUntukNim: the session whose sign-in code a praktikan must type", () => {
    const grup = (nomor: number) => ({
        nim: "n1",
        nama: "A",
        kelompokId: 40 + nomor,
        kelompokNomor: nomor,
        kelompokNama: "Kelompok 1",
        kelompokAktif: true,
    });
    it("is the session holding their group, not the newest", async () => {
        baris = [row(11, 10, 150, 3, 2), row(10, 20, 150, 0, 3)];
        anggotaBaris = [grup(2)];
        expect((await sesiUntukNim("n1"))?.id).toBe(10);
    });
    it("is the newest for a NIM on no running roster (they are told when theirs opens)", async () => {
        baris = [row(11, 10, 150, 3, 2), row(10, 20, 150, 0, 3)];
        anggotaBaris = [];
        expect((await sesiUntukNim("n1"))?.id).toBe(11);
    });
});

describe("a session ending next to others hands back its groups", () => {
    it("an expired parallel session switches its groups off", async () => {
        baris = [row(11, 10, 150, 3, 2), row(10, 200, 150, 0, 3)];
        await sesiBerjalanSemua();
        expect(ditutup).toContainEqual({ aktif: false });
    });
    it("a lone session ending leaves the roster as it was", async () => {
        baris = [row(10, 200)];
        await sesiBerjalanSemua();
        expect(ditutup).not.toContainEqual({ aktif: false });
    });
});

describe("sesiModul4: the one running Module 4 session", () => {
    it("is found next to sessions of other modules, even when not the newest", async () => {
        baris = [
            { ...row(11, 10, 150, 3, 2), modul: 2 },
            { ...row(10, 20), modul: 4 },
        ];
        expect((await sesiModul4())?.id).toBe(10);
    });
    it("is null when no Module 4 session runs", async () => {
        baris = [{ ...row(11, 10), modul: 2 }];
        expect(await sesiModul4()).toBeNull();
    });
});
