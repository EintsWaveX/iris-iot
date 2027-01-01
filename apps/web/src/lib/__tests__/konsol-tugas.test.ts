import { describe, expect, it } from "vitest";
import {
    NANTI_MENIT,
    lepas,
    riwayatDari,
    susun,
    tugasDari,
    type RiwayatFacts,
    type Simpan,
    type TugasFacts,
} from "../konsol-tugas";

/** Mockup 04's class at 10:17: I am RFP and hold groups 1 and 2. */
const at = (jam: string) => new Date(`2026-12-02T${jam}+07:00`).toISOString();
const NOW = Date.parse(at("10:17:00"));
type D = TugasFacts["desks"][number];
const m = (nim: string, nama: string, hadir = true) => ({ nim, nama, hadir });
const S4 = (isi: string) => ({ soal: "m3.sub.4", label: "S4", isi });
const desk = (nomor: number, over: Partial<D> = {}): D => ({
    id: nomor + 100,
    nomor,
    mine: false,
    aktif: true,
    owner: "SCO",
    ownerAbsent: false,
    butuhAkun: false,
    members: [m("1", "Aldi Contoh"), m("2", "Bella Contoh")],
    wrong: [],
    ...over,
});
const CALL = "mqtt_subscription_callback()";
const KELAS: D[] = [
    desk(1, {
        mine: true,
        owner: "RFP",
        wrong: [S4(CALL)],
        members: [m("1", "Aldi Contoh"), m("2", "Bella Contoh"), m("3", "Cahya Contoh", false)],
    }),
    desk(2, { mine: true, owner: "RFP", wrong: [S4(CALL)], butuhAkun: true }),
    desk(3),
    desk(4, { members: [m("10", "Joko Contoh"), m("12", "Lina Contoh", false)] }),
    desk(5, { owner: "BCO", ownerAbsent: true }),
];
const facts = (over: Partial<TugasFacts> = {}): TugasFacts => ({
    desks: KELAS,
    tawaran: [{ kode: "DCO", nama: "Dewi Contoh" }],
    meKode: "RFP",
    menit: 47,
    halfIn: true,
    umumkan: true,
    ...over,
});
const only = (d: D, over: Partial<TugasFacts> = {}) => tugasDari(facts({ desks: [d], ...over }), "id");

describe("tugasDari", () => {
    it("says the mockup's five tasks, mine first, each with its reason and its one action", () => {
        const x = tugasDari(facts(), "id");
        expect(x.map((t) => [t.mine, t.warn, t.title, t.why, t.kode])).toEqual([
            [true, true, "Blank S4 salah di Kelompok 1 dan 2", "Yang masuk", CALL],
            [true, false, "Cahya (Kelompok 1) belum masuk", "Sudah 47 menit sejak mulai.", undefined],
            [true, false, "Kelompok 2 butuh akun SeeLabs pinjaman", "Akun RFP sudah dipakai Kelompok 1.", undefined],
            [
                false,
                true,
                "Kelompok 5 belum ada asisten",
                "BCO belum hadir; Dewi Contoh (DCO) menawarkan diri.",
                undefined,
            ],
            [false, false, "Lina (Kelompok 4) belum masuk", "Kelompok 4 dipegang SCO.", undefined],
        ]);
        expect(x.map((t) => t.aksi)).toEqual([
            { k: "umumkan", blank: "S4" },
            { k: "hadir", nim: "3", nama: "Cahya Contoh" },
            { k: "buka", g: 102, part: "nilai" },
            { k: "absensi" },
            { k: "hadir", nim: "12", nama: "Lina Contoh" },
        ]);
    });
    it("calls nobody missing before half the class is in", () => {
        expect(tugasDari(facts({ halfIn: false }), "id").some((t) => t.aksi.k === "hadir")).toBe(false);
    });
    it("makes one task of a group's missing members, which opens its Anggota", () => {
        const [t, ...rest] = only(
            desk(1, {
                mine: true,
                members: [m("1", "Aldi C"), m("3", "Cahya C", false), m("4", "Dewi C", false)],
            }),
        );
        expect([t.title, t.aksi, rest.length]).toEqual([
            "Cahya dan Dewi (Kelompok 1) belum masuk",
            { k: "buka", g: 101, part: "anggota" },
            0,
        ]);
    });
    it("leaves a blank wrong in one group to that group's desk", () => {
        expect(only(desk(1, { wrong: [S4("x")] }))).toEqual([]);
    });
    it("quotes the answer most groups gave", () => {
        const [t] = tugasDari(
            facts({
                desks: [desk(1, { wrong: [S4("a")] }), desk(2, { wrong: [S4("b")] }), desk(3, { wrong: [S4("b")] })],
            }),
            "id",
        );
        expect([t.title, t.kode, t.mine]).toEqual(["Blank S4 salah di Kelompok 1, 2, dan 3", "b", false]);
    });
    it("opens my lowest wrong group when I may not announce", () => {
        const x = tugasDari(
            facts({
                umumkan: false,
                desks: [desk(1, { wrong: [S4("a")] }), desk(2, { mine: true, wrong: [S4("a")] })],
            }),
            "id",
        );
        expect(x[0].aksi).toEqual({ k: "buka", g: 102, part: "blank", soal: "m3.sub.4" });
    });
    it("asks at most three blanks at once, the most widespread first", () => {
        const w = (n: number) => Array.from({ length: n }, (_, i) => ({ soal: `s${i}`, label: `P${i}`, isi: "x" }));
        const x = tugasDari(
            facts({
                desks: [desk(1, { wrong: w(5) }), desk(2, { wrong: w(5) }), desk(3, { wrong: w(5).slice(4) })],
            }),
            "id",
        );
        expect(x.map((t) => (t.aksi.k === "umumkan" ? t.aksi.blank : ""))).toEqual(["P4", "P0", "P1"]);
    });
    it("skips a group that is not in the session, and opens a group nobody holds", () => {
        expect(only(desk(1, { aktif: false, owner: null }))).toEqual([]);
        const [t] = only(desk(3, { owner: null }), { tawaran: [] });
        expect([t.title, t.why, t.aksi]).toEqual([
            "Kelompok 3 belum ada asisten",
            "Belum ada yang memegangnya.",
            { k: "buka", g: 103, part: "blank" },
        ]);
    });
    it("has nothing to say about a group with no students", () => {
        expect(tugasDari(facts({ desks: [desk(1, { owner: null, members: [] })] }), "id")).toEqual([]);
    });
    it("says my account is full when my first group needs one too", () => {
        expect(only(desk(1, { mine: true, owner: "RFP", butuhAkun: true }))[0].why).toBe(
            "Akun RFP sudah dipakai dua sesi hari ini.",
        );
    });
});

describe("susun", () => {
    const list = tugasDari(facts(), "id");
    const kosong: Simpan = { beres: {}, nanti: {} };
    const tick = (t: (typeof list)[number]) => ({ title: t.title, pada: NOW, isi: t.isi });
    const p4 = (...nomor: number[]) =>
        tugasDari(facts({ halfIn: false, desks: nomor.map((n) => desk(n, { wrong: [S4("x")] })) }), "id");
    const buka = (l: typeof list, s: Simpan) => susun(l, s, NOW).buka.map((t) => t.title);

    it("moves what is ticked and what is put off out of the open list", () => {
        const s: Simpan = {
            beres: { [list[0].id]: tick(list[0]) },
            nanti: { [list[1].id]: { sampai: NOW + NANTI_MENIT * 60_000, isi: list[1].isi } },
        };
        const x = susun(list, s, NOW);
        expect([x.buka.length, x.nanti.map((t) => t.id), x.beres.map((t) => t.title)]).toEqual([
            3,
            [list[1].id],
            [list[0].title],
        ]);
        expect(susun(list, s, NOW + NANTI_MENIT * 60_000).buka.map((t) => t.id)).toContain(list[1].id);
    });
    it("opens a ticked task again when another member is missing or another group is stuck", () => {
        const [, cahya] = list;
        const lain = tugasDari(
            facts({
                desks: [
                    {
                        ...KELAS[0],
                        members: [m("1", "Aldi C", false), m("2", "Bella C"), m("3", "Cahya C", false)],
                    },
                ],
            }),
            "id",
        );
        expect(buka(lain, { ...kosong, beres: { [cahya.id]: tick(cahya) } })).toEqual([
            "Aldi dan Cahya (Kelompok 1) belum masuk",
        ]);
        const [dua] = p4(1, 2);
        expect(buka(p4(1, 2, 3), { ...kosong, beres: { [dua.id]: tick(dua) } })).toEqual([
            "Blank S4 salah di Kelompok 1, 2, dan 3",
        ]);
    });
    it("keeps a ticked or put off task away while it only gets smaller", () => {
        const [tiga] = p4(1, 2, 3);
        expect(buka(p4(1, 3), { ...kosong, beres: { [tiga.id]: tick(tiga) } })).toEqual([]);
        expect(buka(p4(1, 3), { ...kosong, nanti: { [tiga.id]: { sampai: NOW + 1, isi: tiga.isi } } })).toEqual([]);
    });
    it("opens a ticked task that had settled and came back", () => {
        const [dua] = p4(1, 2);
        const s: Simpan = { ...kosong, beres: { [dua.id]: tick(dua) } };
        expect(lepas(p4(1, 2), s)).toBe(s);
        const selesai = lepas([], s);
        expect(buka(p4(1, 2), selesai)).toEqual(["Blank S4 salah di Kelompok 1 dan 2"]);
        expect(susun([], selesai, NOW).beres.map((b) => b.title)).toEqual([dua.title]);
        expect(lepas([], selesai)).toBe(selesai);
    });
    it("keeps a ticked task listed after it settled, and drops one that settled by itself", () => {
        const s: Simpan = {
            beres: { [list[0].id]: { title: "a", pada: NOW, isi: [] } },
            nanti: { [list[1].id]: { sampai: NOW + 1, isi: [] } },
        };
        expect(susun([], s, NOW)).toMatchObject({
            buka: [],
            nanti: [],
            beres: [{ id: list[0].id, title: "a", pada: NOW }],
        });
    });
});

describe("riwayatDari", () => {
    type G = RiwayatFacts["groups"][number];
    const sel = (over: object) => ({
        soal: "s4",
        label: "S4",
        benar: false,
        isi: "",
        salah: 0,
        pada: null as string | null,
        ...over,
    });
    const g = (nomor: number, over: Partial<G> = {}): G => ({
        id: nomor + 100,
        nomor,
        total: 2,
        cells: [],
        members: [],
        data: null,
        ...over,
    });
    const f = (groups: G[], over: Partial<RiwayatFacts> = {}): RiwayatFacts => ({
        mulai: at("09:30:00"),
        pengumuman: null,
        groups,
        now: NOW,
        ...over,
    });
    const baris = (x: RiwayatFacts) =>
        riwayatDari(x, "id").map((r) => [r.t.slice(11, 16), r.tag, r.tone, r.g, r.text, r.part]);

    it("tells the class's story, newest first", () => {
        const x = f(
            [
                g(2, {
                    cells: [sel({ salah: 4, isi: CALL, pada: at("10:16:00") })],
                    data: { pertama: at("10:02:00"), terakhir: at("10:09:41") },
                }),
                g(3, {
                    cells: [
                        sel({ soal: "p1", benar: true, pada: at("09:47:00") }),
                        sel({ benar: true, pada: at("10:14:00") }),
                    ],
                    data: { pertama: at("09:58:00"), terakhir: at("10:16:59") },
                }),
                g(5, {
                    members: [
                        { nama: "Mira Contoh", masukPada: null },
                        { nama: "Oki Contoh", masukPada: at("09:44:00") },
                    ],
                }),
            ],
            { pengumuman: { pada: at("10:05:00"), teks: "Topik MQTT memakai nomor kelompok" } },
        );
        expect(baris(x)).toEqual([
            ["03:16", "blank", "warn", 2, "salah 4 kali di S4:", "blank"],
            ["03:14", "selesai", "ok", 3, "2 dari 2 blank benar", "nilai"],
            ["03:09", "data", "warn", 2, "papan berhenti mengirim", "data"],
            ["03:05", "umumkan", "", null, "Topik MQTT memakai nomor kelompok", undefined],
            ["03:02", "data", "", 2, "papan mulai mengirim", "data"],
            ["02:58", "data", "", 3, "papan mengirim data pertama di kelas", "data"],
            ["02:47", "blank", "", 3, "blank benar pertama di kelas", "blank"],
            ["02:44", "masuk", "", 5, "Oki masuk; 1 dari 2 praktikan sudah masuk", "anggota"],
            ["02:30", "sesi", "", null, "Sesi dimulai", undefined],
        ]);
        const [salah] = riwayatDari(x, "id");
        expect([salah.kode, salah.soal]).toEqual([CALL, "s4"]);
    });
    it("leaves out a single wrong try and what has not loaded", () => {
        expect(
            baris(f([g(1, { cells: [sel({ salah: 1, isi: "x", pada: at("10:00:00") })] })], { mulai: null })),
        ).toEqual([]);
    });
});
