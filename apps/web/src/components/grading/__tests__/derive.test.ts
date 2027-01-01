/**
 * Penilaian v2 (mockup 02): what the module picker and the TP overview say, from the data /api/tp/kelompok answers.
 */
import { describe, expect, it } from "vitest";
import {
    countdown,
    extensionPresets,
    filterHistory,
    historyLate,
    historyTally,
    whoLists,
    filterGroups,
    memberState,
    moduleLine,
    overviewOf,
    sessionTiles,
    statusCounts,
} from "../derive";
import type { GrupSesi, SesiNilai, AnggotaTp, DataKelompok, KelompokTp, SlotTp } from "../types";

type Mod = DataKelompok["modul"][number];
const jendela = {
    buka: "2026-12-02T11:00:00.000Z",
    tutup: "2026-12-05T11:00:00.000Z",
} as Mod["jendela"];
const counts = (peserta: number, masuk: number, dinilai: number, perluNilaiku: number) => ({
    peserta,
    masuk,
    dinilai,
    perluNilaiku,
});

describe("moduleLine", () => {
    it("a closed module with my files waiting asks me, in warn", () => {
        const m: Mod = { modul: 3, jendela, keadaan: "tutup", hitung: counts(120, 111, 64, 6) };
        expect(moduleLine(m, "id")).toEqual({
            state: "Ditutup",
            detail: "6 milikmu belum dinilai",
            tone: "warn",
        });
    });
    it("a closed module graded through is ok", () => {
        const m: Mod = { modul: 1, jendela, keadaan: "tutup", hitung: counts(120, 111, 120, 0) };
        expect(moduleLine(m, "id")).toEqual({ state: "Ditutup", detail: "Semua dinilai", tone: "ok" });
        expect(moduleLine(m, "en").state).toBe("Closed");
    });
    it("a closed module with only others' files waiting counts them, without a tone", () => {
        const m: Mod = { modul: 3, jendela, keadaan: "tutup", hitung: counts(120, 111, 64, 0) };
        expect(moduleLine(m, "id")).toEqual({ state: "Ditutup", detail: "47 belum dinilai", tone: "" });
    });
    it("an open module says when it closes", () => {
        const m: Mod = { modul: 4, jendela, keadaan: "buka", hitung: counts(120, 0, 0, 0) };
        const l = moduleLine(m, "id");
        expect([l.state, l.tone]).toEqual(["Dibuka", ""]);
        expect(l.detail).toMatch(/^Tutup .*5 Des/);
    });
    it("a module with no window says so", () => {
        expect(moduleLine({ modul: 4, jendela: null, keadaan: null, hitung: null }, "id")).toEqual({
            state: "Belum Dijadwalkan",
            detail: "",
            tone: "",
        });
    });
});

describe("overviewOf", () => {
    const base = {
        ok: true,
        jendela,
        modul: [],
        slot: [],
        tanpaKelompok: [],
        sulit: null,
    } as unknown as DataKelompok;
    const people = (n: number, status: string, berkas: number) =>
        Array.from({ length: n }, (_, i) => ({
            nim: `${status}${berkas}${i}`,
            status,
            berkas,
            kecuali: false,
        }));
    const withMembers = (d: object, members: object[]) =>
        ({ ...base, ...d, slot: [{ kelompok: [{ anggota: members }] }] }) as unknown as DataKelompok;

    it("splits the class into graded files, files waiting (mine among them) and no file at all", () => {
        // after the close, the 9 without a file are marked empty (kosong): they are "no file", not "graded"
        const members = [
            ...people(55, "nilai", 1),
            ...people(47, "masuk", 1),
            ...people(9, "kosong", 0),
            ...people(1, "telat", 1),
        ];
        const d = withMembers({ keadaan: "tutup", hitung: counts(112, 103, 64, 6) }, members);
        expect(overviewOf(d)).toEqual({
            kind: "closed",
            dinilai: 55,
            menunggu: 48,
            milikku: 6,
            belum: 9,
            peserta: 112,
        });
    });

    it("leaves excepted Praktikan out, and counts a file marked empty as graded", () => {
        const members = [
            ...people(1, "belum", 0),
            ...people(1, "kosong", 1),
            { nim: "x", status: "masuk", berkas: 1, kecuali: true },
        ];
        const d = withMembers({ keadaan: "buka", hitung: counts(2, 1, 1, 0) }, members);
        expect(overviewOf(d)).toMatchObject({ dinilai: 1, menunggu: 0, belum: 1 });
    });

    it("is done when everyone is graded, open while the window is, soon before it, none without a window", () => {
        expect(overviewOf({ ...base, keadaan: "tutup", hitung: counts(120, 111, 120, 0) } as DataKelompok).kind).toBe(
            "done",
        );
        expect(overviewOf({ ...base, keadaan: "buka", hitung: counts(120, 3, 0, 0) } as DataKelompok).kind).toBe(
            "open",
        );
        expect(overviewOf({ ...base, keadaan: "belum", hitung: counts(120, 0, 0, 0) } as DataKelompok).kind).toBe(
            "soon",
        );
        expect(
            overviewOf({
                ...base,
                jendela: null,
                keadaan: null,
                hitung: counts(0, 0, 0, 0),
            } as DataKelompok).kind,
        ).toBe("none");
    });
});

describe("countdown", () => {
    it("reads days, then hours, minutes and seconds", () => {
        expect(countdown((2 * 86400 + 20 * 3600 + 8 * 60 + 5) * 1000, "id")).toBe("2 hari 20:08:05");
        expect(countdown(65_000, "en")).toBe("00:01:05");
    });
});

// Two Wednesday sessions: my group 2 and LAD's group 1 in slot 1; MAE's group 1 and a free group 6 in slot 2.
const who = (nama: string, nim: string, status: AnggotaTp["status"], berkas: number, kecuali = false) =>
    ({ nama, nim, status, berkas, kecuali, total: status === "nilai" ? 86 : null }) as AnggotaTp;
const grp = (nomor: number, milikku: boolean, kode: string | null, anggota: AnggotaTp[]) =>
    ({
        nomor,
        klp: null,
        milikku,
        pemegang: kode ? { nim: kode, kode, nama: kode } : null,
        anggota,
    }) as KelompokTp;
const evan = who("Evan Contoh", "999100000085", "masuk", 1);
const galih = who("Galih Contoh", "999100000087", "telat", 1);
const hana = who("Hana Contoh", "999100000088", "nilai", 1);
const farah = who("Farah Contoh", "999100000086", "kosong", 0);
const aldi = who("Aldi Contoh", "999100000081", "nilai", 1);
const cahya = who("Cahya Contoh", "999100000083", "panjang", 1);
const umar = who("Umar Uji", "999100000121", "masuk", 1);
const vina = who("Vina Uji", "999100000122", "belum", 0);
const xena = who("Xena Uji", "999100000123", "belum", 0, true);
const g2 = grp(2, true, "RFP", [evan, galih, hana, farah]);
const g1 = grp(1, false, "LAD", [aldi, cahya]);
const g1b = grp(1, false, "MAE", [umar]);
const g6 = grp(6, false, null, [vina, xena]);
const slotA = {
    hari: 3,
    slot: 1,
    kelas: "",
    tanggal: "2026-12-02",
    sesiId: 1,
    kelompok: [g2, g1],
} as SlotTp;
const slotB = {
    hari: 3,
    slot: 2,
    kelas: "",
    tanggal: "2026-12-02",
    sesiId: 2,
    kelompok: [g1b, g6],
} as SlotTp;
const slots = [slotA, slotB];
const f0 = { scope: "mine", q: "", status: "perlu", sesi: null } as const;

describe("memberState", () => {
    it("a file in waits (on time or on an extension), a late one is late, a graded one is done, no file is not in", () => {
        expect([evan, cahya, galih, hana, farah, vina].map(memberState)).toEqual([
            "perlu",
            "perlu",
            "telat",
            "done",
            "belum",
            "belum",
        ]);
    });
});

describe("filterGroups", () => {
    it("by default shows only my groups, and in them only the files waiting for me (late ones too)", () => {
        expect(filterGroups(slots, f0)).toEqual([{ slot: slotA, groups: [{ g: g2, shown: [evan, galih] }] }]);
    });
    it("finds a Praktikan by name or NIM, in everyone's groups", () => {
        const all = { ...f0, scope: "all", status: "all" } as const;
        expect(filterGroups(slots, { ...all, q: "UMAR" })).toEqual([
            { slot: slotB, groups: [{ g: g1b, shown: [umar] }] },
        ]);
        expect(filterGroups(slots, { ...all, q: "0000081" })).toEqual([
            { slot: slotA, groups: [{ g: g1, shown: [aldi] }] },
        ]);
    });
    it("a session tile narrows to that session", () => {
        const r = filterGroups(slots, { ...f0, scope: "all", status: "all", sesi: "3-2" });
        expect(r.map((x) => x.slot)).toEqual([slotB]);
        expect(r[0].groups.map((x) => x.g)).toEqual([g1b, g6]);
    });
    it("nothing found is an empty list", () => {
        expect(filterGroups(slots, { ...f0, scope: "all", status: "all", q: "zzz" })).toEqual([]);
    });
});

describe("statusCounts", () => {
    it("counts each status in scope, ignoring the search", () => {
        expect(statusCounts(slots, { scope: "all", sesi: null })).toEqual({
            all: 9,
            perlu: 4,
            telat: 1,
            done: 2,
            belum: 3,
        });
        expect(statusCounts(slots, { scope: "mine", sesi: null })).toEqual({
            all: 4,
            perlu: 2,
            telat: 1,
            done: 1,
            belum: 1,
        });
        expect(statusCounts(slots, { scope: "all", sesi: "3-2" })).toEqual({
            all: 3,
            perlu: 1,
            telat: 0,
            done: 0,
            belum: 2,
        });
    });
});

describe("sessionTiles", () => {
    it("one tile per session: files in out of its Praktikan, excepted ones left out", () => {
        expect(sessionTiles(slots)).toEqual([
            { key: "3-1", hari: 3, slot: 1, tanggal: "2026-12-02", masuk: 5, total: 6 },
            { key: "3-2", hari: 3, slot: 2, tanggal: "2026-12-02", masuk: 1, total: 2 },
        ]);
    });
});

describe("extensionPresets", () => {
    it("counts tomorrow and the day after in WIB", () => {
        expect(extensionPresets(Date.parse("2026-12-21T00:47:00Z"))).toEqual({
            tomorrowNoon: "2026-12-22T12:00:00+07:00",
            tomorrowEnd: "2026-12-22T23:59:00+07:00",
            dayAfterEnd: "2026-12-23T23:59:00+07:00",
        });
    });
    it("past midnight in WIB, while it is still yesterday in UTC, tomorrow is the next WIB day", () => {
        expect(extensionPresets(Date.parse("2026-12-21T17:30:00Z")).tomorrowNoon).toBe("2026-12-23T12:00:00+07:00");
    });
});

describe("whoLists", () => {
    const ivan = who("Ivan Uji", "999100000124", "belum", 0);
    it("Belum: no file or marked as none, with their session; the excepted are left out of both", () => {
        const w = whoLists({ slot: slots, tanpaKelompok: [ivan] });
        expect(w.belum.map((r) => [r.a.nama, r.hari, r.slot])).toEqual([
            ["Farah Contoh", 3, 1],
            ["Vina Uji", 3, 2],
            ["Ivan Uji", null, null],
        ]);
        expect(w.sudah).toBe(6);
    });
});

describe("historyLate", () => {
    const late = { ...galih, dikirimPada: "2026-12-05T12:12:00.000Z", telatMenit: 72 };
    const row = (nim: string, jenis: string, dikirimPada: string | null) => ({
        nim,
        jenis,
        dikirimPada,
    });
    it("a row is late when it is that Praktikan's current file and that file came in late", () => {
        const by = new Map([[late.nim, late]]);
        expect(historyLate(row(late.nim, "baru", "2026-12-05T12:12:00.000Z"), by)).toBe(72);
        expect(historyLate(row(late.nim, "baru", "2026-12-04T09:00:00.000Z"), by)).toBeNull(); // an earlier file, in time
        expect(historyLate(row(late.nim, "tarik", "2026-12-05T12:12:00.000Z"), by)).toBeNull(); // taking a file back is never late
        expect(historyLate(row(evan.nim, "baru", "2026-12-05T12:12:00.000Z"), by)).toBeNull();
    });
});

describe("Histori Praktikum", () => {
    const g = (
        nomor: number,
        status: GrupSesi["status"],
        pemegang: string,
        anggota = 4,
        lengkap = anggota,
    ): GrupSesi => ({ nomor, anggota, lengkap, status, pemegang });
    const sesi = (sesiId: number, modul: number, milikku: boolean, kelompok: GrupSesi[]) =>
        ({
            sesiId,
            tanggal: "2026-12-02",
            slot: 1,
            mulai: "",
            modul,
            kelas: "reguler",
            jenis: "reguler",
            berjalan: false,
            milikku,
            kelompok,
        }) as SesiNilai;
    const s1 = sesi(1, 3, true, [g(1, "todo", "RFP", 4, 1), g(2, "ready", "RFP")]);
    const s2 = sesi(2, 3, true, [g(2, "sent", "RFP")]);
    const s3 = sesi(3, 2, true, [g(1, "sent", "RFP"), g(2, "sent", "RFP")]);
    const s4 = sesi(4, 3, false, [g(2, "todo", "NAS", 2, 0)]);
    const s5 = sesi(5, 3, false, [g(1, "sent", "CAD"), g(2, "sent", "EAR")]);
    const none = { scope: "mine", who: "", act: false, tally: null } as const;

    it("historyTally counts sessions per module and groups by state, with the empty scores of the ungraded", () => {
        expect(historyTally([s1, s2, s3])).toEqual({
            all: 3,
            perModul: [0, 1, 2, 0],
            groups: 5,
            sent: 3,
            ready: 1,
            todo: 1,
            empty: 3,
        });
    });
    it("Perlu Tindakan keeps only sessions with a group ready or not graded", () => {
        expect(filterHistory([s1, s2, s3], { ...none, act: true }).map((s) => s.sesiId)).toEqual([1]);
    });
    it("a tally tile keeps the sessions with a group in that state; Semua keeps all", () => {
        expect(filterHistory([s1, s2, s3], { ...none, tally: "sent" }).map((s) => s.sesiId)).toEqual([2, 3]);
        expect(filterHistory([s1, s2, s3], { ...none, tally: "all" }).map((s) => s.sesiId)).toEqual([1, 2, 3]);
    });
    it("Semua Sesi Lab with an assistant's code keeps that assistant's sessions; in Sesiku the code is ignored", () => {
        const lab = [s1, s2, s3, s4, s5];
        expect(filterHistory(lab, { ...none, scope: "lab", who: "CAD" }).map((s) => s.sesiId)).toEqual([5]);
        expect(filterHistory(lab, { ...none, scope: "lab", who: "" }).length).toBe(5);
        expect(filterHistory([s1, s2], { ...none, who: "CAD" }).length).toBe(2);
    });
});
