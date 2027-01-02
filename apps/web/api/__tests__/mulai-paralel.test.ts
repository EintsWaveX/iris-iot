/**
 * mulaiSesi's choice (parallel sessions, 2026-12-15): next to running reguler/susulan sessions a new one
 * runs alongside, its groups after theirs; a TOT or a second Module 4 ends them all, as before.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Baris = {
    id: number;
    jenis: string;
    modul: number;
    kelompokDari: number;
    jumlahKelompok: number;
};
let berjalan: Baris[] = [];
let diakhiri = 0;
let disimpan: Record<string, unknown> | null = null;
let paralelDiminta: unknown = undefined;
let hasilSalin: unknown = { disalin: 0, dilewati: [] };
const kejadian: [number, string, unknown][] = [];

vi.mock("../_lib/session/roster", () => ({
    salinRosterKeSesi: async (_tx: unknown, _id: number, _s: unknown, _j: number, p: unknown) => {
        paralelDiminta = p;
        return hasilSalin;
    },
}));
vi.mock("../_lib/session/start-check", () => ({ cekSiapMulai: async () => ({ cek: [], serverId: null }) }));
vi.mock("../_lib/session/assignment", () => ({
    siapkanSesiDariJadwal: async () => ({ kelas: "reguler", ditugaskan: 0 }),
}));
vi.mock("../_lib/session/incident-log", () => ({
    catatKejadian: async (id: number, j: string, d: unknown) => {
        kejadian.push([id, j, d]);
    },
}));
vi.mock("../_lib/tp/tp", () => ({ isiTpSesi: async () => {} }));
vi.mock("../_lib/hunt/hunt-switch", () => ({ tutupPerburuan: async () => {} }));
vi.mock("../_lib/schedule/week", () => ({ muatMinggu: async () => new Map(), jadwalUntuk: async () => null }));
vi.mock("../_lib/team/teaching-attendance", () => ({
    kunciSlot: () => "k",
    kunciSusulan: () => "k",
    muatKonteks: async () => null,
    pastikanBaris: async () => {},
    tanggalWib: () => "2026-12-15",
}));
vi.mock("../../src/lib/session/tot-setting", () => ({
    bacaModeTot: async () => ({ atur: { divisi: ["a", "b"] } }),
}));
vi.mock("../../src/lib/auth", () => ({ writeAudit: async () => {} }));
vi.mock("../../src/lib/session/sessions", () => ({ sesiBerjalanSemua: async () => berjalan }));

const { mulaiSesi } = await import("../_lib/session/start");

function rantai(hasil: () => unknown) {
    const p: Record<string, unknown> = {};
    for (const m of ["from", "where", "limit", "set", "values"]) p[m] = () => p;
    p.returning = () => Promise.resolve(hasil());
    p.then = (ok: (v: unknown) => unknown) => ok(hasil());
    return p;
}

const urutanTx: string[] = [];
const tx = {
    execute: async () => {
        urutanTx.push("kunci");
    },
    select: () => {
        urutanTx.push("baca");
        return rantai(() => berjalan);
    },
    update: () => {
        const p = rantai(() => {
            diakhiri += berjalan.length;
            return berjalan.map((b) => ({ id: b.id, modul: b.modul }));
        });
        return p;
    },
    insert: () => {
        const p: Record<string, unknown> = {};
        p.values = (v: Record<string, unknown>) => {
            disimpan = v;
            return p;
        };
        p.returning = () => Promise.resolve([{ id: 99, jenis: "susulan", ...disimpan }]);
        return p;
    },
};
/** What the reads before the transaction answer, in order. */
const dibaca: unknown[][] = [];
const db = {
    transaction: (fn: (t: unknown) => unknown) => fn(tx),
    select: () => rantai(() => dibaca.shift() ?? []),
} as never;

const masukan = (jenis: "reguler" | "susulan" | "tot", modul: number) => ({
    jenis,
    tanggal: "2026-12-15",
    mulai: "09:30",
    modul,
    slot: null,
    draftId: null,
    kelasDiminta: null,
    durasiMenit: 120,
    jumlahKelompok: 2,
    butuhAp: modul === 4,
    paksa: "",
});

beforeEach(() => {
    diakhiri = 0;
    disimpan = null;
    paralelDiminta = undefined;
    hasilSalin = { disalin: 0, dilewati: [] };
    kejadian.length = 0;
    urutanTx.length = 0;
    dibaca.length = 0;
    berjalan = [{ id: 10, jenis: "susulan", modul: 2, kelompokDari: 0, jumlahKelompok: 3 }];
});

describe("mulaiSesi next to a running session", () => {
    it("a susulan of another module runs alongside, its groups after the running ones", async () => {
        const r = await mulaiSesi(db, masukan("susulan", 3), "103");
        expect(r.ok).toBe(true);
        expect(diakhiri).toBe(0);
        expect(disimpan?.kelompokDari).toBe(3);
        expect(paralelDiminta).toEqual({
            dari: 3,
            lain: [{ dari: 1, sampai: 3 }],
            lewatiBentrok: false,
        });
    });

    it("a TOT is refused, nobody is ended", async () => {
        const r = await mulaiSesi(db, masukan("tot", 2), "103");
        expect(r).toEqual({ ok: false, kode: "sesi_berjalan" });
        expect(diakhiri).toBe(0);
    });

    it("a second Module 4 ends every running session", async () => {
        berjalan = [{ id: 10, jenis: "reguler", modul: 4, kelompokDari: 0, jumlahKelompok: 3 }];
        const r = await mulaiSesi(db, masukan("susulan", 4), "103");
        expect(r.ok).toBe(true);
        expect(diakhiri).toBe(1);
        expect(disimpan?.kelompokDari).toBe(0);
        expect(paralelDiminta).toBeNull();
    });

    it("a NIM already in a running session refuses the start", async () => {
        hasilSalin = { bentrok: ["n2"] };
        const r = await mulaiSesi(db, masukan("susulan", 3), "103");
        expect(r).toEqual({ ok: false, kode: "nim_bentrok", extra: { nim: ["n2"] } });
    });

    it("the lab clock skips the NIM and notes it on the new session", async () => {
        hasilSalin = { disalin: 1, dilewati: ["n2"] };
        const r = await mulaiSesi(db, { ...masukan("susulan", 3), otomatis: true }, "otomatis");
        expect(r.ok).toBe(true);
        expect((paralelDiminta as { lewatiBentrok: boolean }).lewatiBentrok).toBe(true);
        expect(kejadian).toContainEqual([99, "nim_bentrok", { nim: ["n2"] }]);
    });
});

describe("one lab holds ten groups", () => {
    it("a parallel start that would pass ten groups is refused, nobody is ended", async () => {
        berjalan = [{ id: 10, jenis: "susulan", modul: 2, kelompokDari: 0, jumlahKelompok: 9 }];
        const r = await mulaiSesi(db, masukan("susulan", 3), "103");
        expect(r).toEqual({ ok: false, kode: "kelompok_penuh", extra: { sisa: 1 } });
        expect(diakhiri).toBe(0);
    });
});

describe("two starts at the same moment (review M3)", () => {
    it("take the start lock before reading what runs", async () => {
        await mulaiSesi(db, masukan("susulan", 3), "103");
        expect(urutanTx.slice(0, 2)).toEqual(["kunci", "baca"]);
    });
});

describe("a freed range is used again (review I1)", () => {
    it("the next session takes the gap an ended one left", async () => {
        berjalan = [{ id: 12, jenis: "susulan", modul: 2, kelompokDari: 5, jumlahKelompok: 3 }];
        const r = await mulaiSesi(db, { ...masukan("susulan", 3), jumlahKelompok: 5 }, "103");
        expect(r.ok).toBe(true);
        expect(disimpan?.kelompokDari).toBe(0);
    });
});

describe("a makeup draft", () => {
    const draf = { id: 7, jenis: "susulan", status: "terjadwal" };

    it("is refused while its roster is empty, by hand or by the lab clock", async () => {
        for (const otomatis of [false, true]) {
            dibaca.push([draf], []);
            const r = await mulaiSesi(db, { ...masukan("susulan", 3), draftId: 7, otomatis }, "103");
            expect(r).toEqual({ ok: false, kode: "roster_kosong" });
        }
        expect(disimpan).toBeNull();
        expect(diakhiri).toBe(0);
    });
});
