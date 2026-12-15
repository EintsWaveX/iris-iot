/**
 * The Konsol's roster with two sessions running (parallel sessions, 2026-12-15): each session lists only
 * its own groups; a lone session lists every active group, as before.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { anggota, kelompok, sesiKelompok } from "../../src/lib/schema";

const A = { id: 10, modul: 2, kelompokDari: 0, jumlahKelompok: 3, mulaiPada: new Date(), dibuatPada: new Date() };
const B = { id: 11, modul: 3, kelompokDari: 3, jumlahKelompok: 2, mulaiPada: new Date(), dibuatPada: new Date() };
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
          ? GRUP.map((g) => ({ kelompokId: g.id, nim: `n${g.nomor}`, nama: "x" }))
          : tabel === sesiKelompok
            ? []
            : [],
    );
  return p;
}

vi.mock("../../src/lib/db", () => ({ getDb: () => ({ select: () => chain() }) }));
vi.mock("../_lib/siaran", () => ({ denganSiaran: (_r: string, h: unknown) => h }));
vi.mock("../_lib/phase8", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  hakKendaliSesi: async () => "ok",
}));
vi.mock("../../src/lib/sesi", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  currentSesi: async () => pilihan,
  sesiBerjalanSemua: async () => berjalan,
}));
vi.mock("../../src/lib/auth", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  readSessionCookie: () => ({ nim: "103", role: "asisten" }),
  kodeMasukSesi: () => "1234",
}));

const { default: handler } = await import("../session/[aksi]");

async function current() {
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
    { method: "GET", query: { aksi: "current" }, body: {}, headers: {} } as never,
    res as never,
  );
  return res.body as { roster: { nomor: number }[] };
}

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
