/**
 * The Konsol's roster with two sessions running (parallel sessions, 2026-12-15): each session lists only
 * its own groups; a lone session lists every active group, as before.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { anggota, kelompok, rosterSlot, sesiKelompok } from "../../src/lib/schema";

const A = {
    id: 10,
    modul: 2,
    kelompokDari: 0,
    jumlahKelompok: 3,
    tanggal: "2026-12-15",
    mulaiPada: new Date(),
    dibuatPada: new Date(),
};
const B = {
    id: 11,
    modul: 3,
    kelompokDari: 3,
    jumlahKelompok: 2,
    tanggal: "2026-12-15",
    mulaiPada: new Date(),
    dibuatPada: new Date(),
};
let pilihan: typeof A = B;
let berjalan: (typeof A)[] = [B, A];

const GRUP = [1, 2, 3, 4, 5].map((n) => ({ id: n, nomor: n, nama: `Kelompok ${n}`, aktif: true }));

function chain(): unknown {
    let tabel: unknown = null;
    const p: Record<string, unknown> = {};
    for (const m of ["select", "where", "orderBy", "limit", "innerJoin", "leftJoin"]) p[m] = () => p;
    p.from = (t: unknown) => {
        tabel = t;
        return p;
    };
    p.then = (ok: (v: unknown) => unknown) =>
        ok(
            tabel === kelompok
                ? GRUP
                : tabel === anggota
                  ? [
                        ...GRUP.map((g) => ({ kelompokId: g.id, nim: `n${g.nomor}`, nama: "x" })),
                        { kelompokId: 4, nim: "n4b", nama: "y" },
                    ]
                  : tabel === sesiKelompok
                    ? []
                    : tabel === rosterSlot
                      ? [
                            { nim: "n4", klp: "15" },
                            { nim: "n4b", klp: "12" },
                            { nim: "n5", klp: null },
                        ]
                      : [],
        );
    return p;
}

vi.mock("../../src/lib/db", () => ({ getDb: () => ({ select: () => chain() }) }));
vi.mock("../_lib/shared/broadcast", () => ({ denganSiaran: (_r: string, h: unknown) => h }));
vi.mock("../_lib/session/control-rights", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    hakKendaliSesi: async () => "ok",
}));
vi.mock("../../src/lib/session/sessions", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    currentSesi: async () => pilihan,
    sesiBerjalanSemua: async () => berjalan,
}));
vi.mock("../_lib/team/presence", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    tandaiAktif: async () => {},
}));
vi.mock("../../src/lib/auth", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    readSessionCookie: () => ({ nim: "103", role: "asisten" }),
    kodeMasukSesi: () => "1234",
}));

const { default: handler } = await import("../session/[aksi]");

async function panggil(aksi: string) {
    const res = {
        code: 200,
        body: undefined as unknown as Record<string, unknown>,
        status(n: number) {
            res.code = n;
            return res;
        },
        json(b: Record<string, unknown>) {
            res.body = b;
            return res;
        },
        setHeader() {},
    };
    await (handler as unknown as (q: never, r: never) => Promise<void>)(
        { method: "GET", query: { aksi }, body: {}, headers: {} } as never,
        res as never,
    );
    return res.body as Record<string, unknown>;
}
const current = async () => (await panggil("current")) as { roster: { nomor: number }[] };

beforeEach(() => {
    pilihan = B;
    berjalan = [B, A];
});

describe("/api/session/current with parallel sessions", () => {
    it("session B lists only its own groups", async () => {
        expect((await current()).roster.map((g) => g.nomor)).toEqual([4, 5]);
    });
    it("session A lists only its own groups", async () => {
        pilihan = A;
        expect((await current()).roster.map((g) => g.nomor)).toEqual([1, 2, 3]);
    });
    it("a lone session lists every active group, as before", async () => {
        pilihan = A;
        berjalan = [A];
        expect((await current()).roster.map((g) => g.nomor)).toEqual([1, 2, 3, 4, 5]);
    });
});

describe("/api/session/now carries where the session's groups start", () => {
    it("so a page shows its groups from 1", async () => {
        const r = (await panggil("now")) as { sesi: { kelompokDari: number } };
        expect(r.sesi.kelompokDari).toBe(3);
    });
});

describe("each group carries its SeeLabs KLP for the badge", () => {
    it("from its members' own slot rosters, distinct and in order; none known is empty", async () => {
        const r = (await panggil("current")) as { roster: { nomor: number; klp: string[] }[] };
        expect(r.roster.map((g) => [g.nomor, g.klp])).toEqual([
            [4, ["12", "15"]],
            [5, []],
        ]);
    });
});

describe("the Konsol's switcher list", () => {
    it("names every running session, newest first", async () => {
        const r = (await panggil("current")) as { berjalan: { id: number; modul: number }[] };
        expect(r.berjalan.map((s) => [s.id, s.modul])).toEqual([
            [11, 3],
            [10, 2],
        ]);
    });
});
