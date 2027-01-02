/**
 * Parallel sessions (2026-12-15): a session started alongside others appends its groups after theirs and
 * never touches their members; a praktikan of any running session keeps working.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { anggotaDisimpan, rencanaParalel } from "../_lib/session/roster";

describe("rencanaParalel: the roster merge of a parallel start", () => {
    const orang = [
        { nomor: 1, nim: "n1", nama: "A" },
        { nomor: 1, nim: "n2", nama: "B" },
        { nomor: 2, nim: "n3", nama: "C" },
        { nomor: 3, nim: "n9", nama: "past the count" },
    ];
    const p = { dari: 3, lain: [{ dari: 1, sampai: 3 }], lewatiBentrok: false };

    it("stores the groups after the running ones, named from 1", () => {
        const r = rencanaParalel(orang, new Map([[2, { aktif: true, klp: "15" }]]), 2, p, new Map());
        expect(r.grup).toEqual([
            { nomor: 4, nama: "Kelompok 1", aktif: true, klp: null },
            { nomor: 5, nama: "Kelompok 2", aktif: true, klp: "15" },
        ]);
        expect(r.anggota).toEqual([
            { nomor: 4, nim: "n1", nama: "A" },
            { nomor: 4, nim: "n2", nama: "B" },
            { nomor: 5, nim: "n3", nama: "C" },
        ]);
        expect(r.bentrok).toEqual([]);
    });

    it("a NIM already in a running session's group is a clash", () => {
        const r = rencanaParalel(orang, new Map(), 2, p, new Map([["n2", 2]]));
        expect(r.bentrok).toEqual(["n2"]);
    });

    it("the lab clock skips the clashing NIM instead of refusing", () => {
        const r = rencanaParalel(orang, new Map(), 2, { ...p, lewatiBentrok: true }, new Map([["n2", 2]]));
        expect(r.bentrok).toEqual([]);
        expect(r.dilewati).toEqual(["n2"]);
        expect(r.anggota.map((a) => a.nim)).toEqual(["n1", "n3"]);
    });

    it("a NIM left in a group of a session no longer running is no clash", () => {
        const r = rencanaParalel(orang, new Map(), 2, p, new Map([["n2", 7]]));
        expect(r.bentrok).toEqual([]);
        expect(r.anggota.map((a) => a.nim)).toEqual(["n1", "n2", "n3"]);
    });
});

describe("anggotaDisimpan: whose members a parallel start keeps (review C1)", () => {
    const grup = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ id: 100 + n, nomor: n }));
    it("only the running sessions' groups: a reused range of an ended session is cleared", () => {
        expect(anggotaDisimpan(grup, [{ dari: 1, sampai: 5 }])).toEqual([101, 102, 103, 104, 105]);
    });
    it("nothing when no other session runs", () => {
        expect(anggotaDisimpan(grup, [])).toEqual([]);
    });
});

/* ------------------------------------------------- a praktikan of an older running session */

let cookie: Record<string, unknown> | null = null;
let berjalan: { id: number; modul?: number }[] = [];
let milik: { sesiId: number } | null = null;

vi.mock("../../src/lib/session/sessions", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    currentSesi: async () => berjalan[0] ?? null,
    sesiBerjalanSemua: async () => berjalan,
    resolvePraktikan: async () => milik,
}));
vi.mock("../../src/lib/db", () => ({
    getDb: () => {
        const p: Record<string, unknown> = {};
        for (const m of ["select", "from", "where", "limit", "leftJoin", "innerJoin"]) p[m] = () => p;
        p.then = (ok: (v: unknown) => unknown) => ok([{ kelompokId: 3, nomor: 2 }]);
        return p;
    },
}));
vi.mock("../../src/lib/auth", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    readSessionCookie: () => cookie,
}));

const { requireCurrentPraktikanSesi, requirePraktikanBaca } = await import("../_lib/shared/session");

function res() {
    const r = {
        code: 200,
        body: undefined as unknown,
        status(n: number) {
            r.code = n;
            return r;
        },
        json(b: unknown) {
            r.body = b;
            return r;
        },
        setHeader() {},
    };
    return r;
}
const req = {
    method: "GET",
    query: {},
    body: {},
    headers: { cookie: "__Host-iris_session=x" },
} as never;

describe("requireCurrentPraktikanSesi with several sessions running", () => {
    beforeEach(() => {
        cookie = { nim: "n1", role: "praktikan", kelompokId: 3, kelompokNomor: 2, sesiId: 10 };
    });

    it("lets in a praktikan whose session runs but is not the newest", async () => {
        berjalan = [{ id: 11 }, { id: 10 }];
        const r = res();
        expect(await requireCurrentPraktikanSesi(req, r as never)).not.toBeNull();
        expect(r.code).toBe(200);
    });

    it("still asks to sign in again when their session is no longer running", async () => {
        berjalan = [{ id: 11 }];
        const r = res();
        expect(await requireCurrentPraktikanSesi(req, r as never)).toBeNull();
        expect(r.body).toEqual({ ok: false, kode: "sesi_berganti" });
    });
});

describe("requirePraktikanBaca with several sessions running", () => {
    it("asks a praktikan to sign in to their own running module, even when it is not the newest", async () => {
        cookie = { nim: "n1", role: "praktikan", sesiId: null, lihat: true };
        berjalan = [
            { id: 11, modul: 3 },
            { id: 10, modul: 2 },
        ];
        milik = { sesiId: 10 };
        const r = res();
        expect(await requirePraktikanBaca(req, r as never, 2)).toBeNull();
        expect(r.body).toEqual({ ok: false, kode: "sesi_berganti" });
    });

    it("lets them read another module", async () => {
        cookie = { nim: "n1", role: "praktikan", sesiId: null, lihat: true };
        berjalan = [
            { id: 11, modul: 3 },
            { id: 10, modul: 2 },
        ];
        milik = { sesiId: 10 };
        expect(await requirePraktikanBaca(req, res() as never, 1)).not.toBeNull();
    });
});
