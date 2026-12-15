/**
 * The running-session list behind currentSesi() (parallel sessions, 2026-12-15): every session past its
 * length is closed on its own, the rest stay, and a request picks its own session from them.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sesi, sesiAsisten } from "../schema";

const MENIT = 60_000;
let baris: Record<string, unknown>[] = [];
let asisten: { sesiId: number; nim: string }[] = [];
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
    ok(tabel === sesi ? baris : tabel === sesiAsisten ? asisten : []);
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

const { currentSesi, sesiBerjalanSemua } = await import("../sesi");
const { dalamKonteksSesi } = await import("../sesi-konteks");

const row = (id: number, mulaiMenitLalu: number, durasiMenit = 150) => ({
  id,
  status: "berjalan",
  mulaiPada: new Date(Date.now() - mulaiMenitLalu * MENIT),
  dibuatPada: new Date(Date.now() - mulaiMenitLalu * MENIT),
  durasiMenit,
  kelompokDari: 0,
  jumlahKelompok: 3,
});

beforeEach(() => {
  baris = [];
  asisten = [];
  ditutup.length = 0;
});

describe("running sessions", () => {
  it("closes only the session past its length and keeps the other", async () => {
    baris = [row(11, 10), row(10, 200)];
    const semua = await sesiBerjalanSemua();
    expect(semua.map((s) => s.id)).toEqual([11]);
    expect(ditutup).toHaveLength(1);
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
    const s = await dalamKonteksSesi(
      { siapa: () => ({ role: "asisten", nim: "103" }), diminta: null },
      () => currentSesi(),
    );
    expect(s?.id).toBe(10);
  });
});
