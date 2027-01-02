import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
    baca: [] as unknown[][],
    tulis: [] as { jenis: string; nilai: Record<string, unknown> }[],
}));

/** A db whose selects answer from `h.baca` in order and whose writes land in `h.tulis`. */
vi.mock("../../../src/lib/db.js", () => {
    const rantai = (rows: unknown[]) => {
        const p: unknown = new Proxy(() => undefined, {
            get: (_t, k) => (k === "then" ? (f: (v: unknown) => unknown) => f(rows) : () => p),
        });
        return p;
    };
    const catat = (jenis: string) => (nilai: Record<string, unknown>) => {
        h.tulis.push({ jenis, nilai });
        return rantai([{ id: 1, diubahPada: new Date() }]);
    };
    const db = {
        select: () => rantai(h.baca.shift() ?? []),
        update: () => ({ set: catat("ubah") }),
        insert: () => ({ values: catat("tambah") }),
        execute: async () => [],
        transaction: (f: (tx: unknown) => unknown) => f(db),
    };
    return { getDb: () => db };
});
vi.mock("../../../src/lib/auth.js", async (asli) => ({
    ...(await asli<object>()),
    writeAudit: async () => undefined,
}));

import { handleDokumenPost } from "../reports/documents";
import { handleRekapPost } from "../reports/session-recap";

const sesiku = { nim: "2", role: "asisten" } as never;
async function kirim(f: typeof handleRekapPost, body: object) {
    const keluar: Record<string, unknown>[] = [];
    const res = {
        status: () => ({ json: (x: Record<string, unknown>) => keluar.push(x) }),
        setHeader: () => undefined,
    };
    await f({ method: "POST", headers: {}, query: {}, body } as never, res as never, sesiku);
    return keluar[0];
}
beforeEach(() => {
    h.baca = [];
    h.tulis = [];
});

const T1 = "2026-12-23T01:00:00.000Z";
const T2 = "2026-12-23T01:00:05.000Z";
const SESI = [{ id: 7, tanggal: "2026-12-23", modul: 2 }];
const catatan = (pada: string) => [
    {
        id: 1,
        blok: [{ id: "catatan", k: "p", v: "teks KRM" }],
        penulisNim: "1",
        diubahPada: new Date(pada),
    },
];
const catatanTersimpan = () => h.tulis.filter((x) => "blok" in x.nilai);

describe("the session's shared note", () => {
    it("refuses a text written over an older version and hands back the newer one", async () => {
        h.baca = [SESI, catatan(T2)];
        const r = await kirim(handleRekapPost, { sesiId: 7, teks: "teks saya", dasar: T1 });
        expect(r).toEqual({
            ok: false,
            kode: "sudah_diubah",
            catatan: { teks: "teks KRM", oleh: "1", pada: T2 },
        });
        expect(catatanTersimpan()).toEqual([]);
    });
    it("refuses a first text when somebody wrote one meanwhile", async () => {
        h.baca = [SESI, catatan(T1)];
        expect((await kirim(handleRekapPost, { sesiId: 7, teks: "x", dasar: null })).kode).toBe("sudah_diubah");
    });
    it("saves over the version the writer saw", async () => {
        h.baca = [SESI, catatan(T2), [{ id: 1 }]];
        expect((await kirim(handleRekapPost, { sesiId: 7, teks: "baru", dasar: T2 })).ok).toBe(true);
        expect(catatanTersimpan()).toHaveLength(1);
    });
    it("still takes an old open tab, which sends no version", async () => {
        h.baca = [SESI, catatan(T2), [{ id: 1 }]];
        expect((await kirim(handleRekapPost, { sesiId: 7, teks: "baru" })).ok).toBe(true);
    });
});

describe("a draft open in two tabs", () => {
    const draf = [
        {
            id: 5,
            status: "draf",
            penulisNim: "2",
            judul: "Isi baru",
            jenis: "lainnya",
            blok: [],
            konteks: {},
            diubahPada: new Date(T2),
        },
    ];
    const isi = {
        aksi: "simpan",
        id: 5,
        judul: "J",
        jenis: "lainnya",
        konteks: {},
        blok: [{ id: "a", k: "p", v: "x" }],
    };
    it("refuses the tab with the older copy", async () => {
        h.baca = [draf];
        const r = await kirim(handleDokumenPost, { ...isi, dasar: T1 });
        expect([r.ok, r.kode]).toEqual([false, "sudah_diubah"]);
        expect(h.tulis).toEqual([]);
    });
    it("saves the newest copy", async () => {
        h.baca = [draf];
        expect((await kirim(handleDokumenPost, { ...isi, dasar: T2 })).ok).toBe(true);
    });
    it("refuses a photo that is not in our own storage", async () => {
        const foto = (url: string) => ({
            ...isi,
            dasar: T2,
            blok: [{ id: "a", k: "foto", v: { url, nama: "x.png", tipe: "image/png", ukuran: 3 } }],
        });
        h.baca = [draf];
        expect((await kirim(handleDokumenPost, foto("https://contoh.test/x.png"))).kode).toBe("format_salah");
        h.baca = [draf];
        expect((await kirim(handleDokumenPost, foto(`/f/${"a".repeat(22)}/x.png`))).ok).toBe(true);
    });
});
