import { describe, expect, it } from "vitest";
import { belumDikirim, langkahSelesai, lanjutSampai, type SelesaiFacts } from "../after-session";
import { aturKelompokDari } from "../../session/group-number";

type G = SelesaiFacts["groups"][number];
const g = (nomor: number, over: Partial<G> = {}): G => ({
    id: nomor + 100,
    nomor,
    milik: "lain",
    terkirim: true,
    seelabs: "terkirim",
    pinjam: null,
    ...over,
});
/** The mockup's class: LAD holds 1 and 2, neither sent, 2 on RFP's account. */
const facts = (over: Partial<SelesaiFacts> = {}): SelesaiFacts => ({
    tot: false,
    hadir: 15,
    absen: ["Cahya", "Lina"],
    belumTercatat: [],
    groups: [
        g(1, { milik: "saya", terkirim: false, seelabs: "siap" }),
        g(2, { milik: "saya", terkirim: false, seelabs: "siap", pinjam: "RFP" }),
        g(3),
    ],
    tanggal: "2026-12-02",
    lewat: false,
    umpan: { masuk: 12, dari: 13 },
    alat: false,
    ...over,
});
const teks = (f: SelesaiFacts) => langkahSelesai(f, "id").map((x) => x.text);
const st = (f: SelesaiFacts) => langkahSelesai(f, "id").map((x) => x.st);
const aksi = (f: SelesaiFacts) => langkahSelesai(f, "id").map((x) => x.aksi);

describe("langkahSelesai", () => {
    it("says the mockup's four steps", () => {
        expect(teks(facts())).toEqual([
            "Semua tercatat: 15 hadir, Cahya dan Lina tidak hadir.",
            "Kelompok 1 dan Kelompok 2 belum dikirim. Batas 23:59.",
            "Akun pinjaman RFP masih di Kelompok 2.",
            "Umpan balik praktikan 12 dari 13.",
        ]);
        expect(st(facts())).toEqual(["done", "now", "", ""]);
        expect(aksi(facts())).toEqual([
            undefined,
            { k: "nilai", g: 101, nomor: 1 },
            { k: "akun", nomor: 2 },
            { k: "lanjut" },
        ]);
    });
    it("leaves out who is absent when everyone came", () => {
        expect(teks(facts({ absen: [] }))[0]).toBe("Semua tercatat: 15 hadir.");
    });
    it("asks about students who are neither in nor marked absent, before the scores", () => {
        const f = facts({ belumTercatat: [{ nama: "Evan", g: 101, nomor: 1, bisa: true }] });
        expect(teks(f)[0]).toBe("15 hadir. Evan belum ditandai Tidak Hadir.");
        expect(st(f)).toEqual(["now", "", "", ""]);
        expect(aksi(f)[0]).toEqual({ k: "nilai", g: 101, nomor: 1 });
        expect(aksi(facts({ belumTercatat: [{ nama: "Evan", g: 103, nomor: 3, bisa: false }] }))[0]).toBeUndefined();
    });
    it("counts the groups once naming them gets long", () => {
        const groups = [1, 2, 3, 4].map((n) => g(n, { terkirim: false, seelabs: "siap" }));
        expect(teks(facts({ groups })).slice(1, 3)).toEqual([
            "4 kelompok belum dikirim. Batas 23:59.",
            "4 kelompok belum tersimpan di SeeLabs.",
        ]);
    });
    it("offers only a group I can score: mine first, then one nobody holds", () => {
        const lain = g(1, { terkirim: false });
        expect(aksi(facts({ groups: [lain] }))[1]).toBeUndefined();
        expect(aksi(facts({ groups: [lain, g(2, { terkirim: false, milik: "kosong" })] }))[1]).toEqual({
            k: "nilai",
            g: 102,
            nomor: 2,
        });
        expect(
            aksi(
                facts({
                    groups: [g(2, { terkirim: false, milik: "kosong" }), g(3, { terkirim: false, milik: "saya" })],
                }),
            )[1],
        ).toEqual({ k: "nilai", g: 103, nomor: 3 });
    });
    it("moves on once every group is sent, and saved", () => {
        const f = facts({ groups: [g(1), g(2)] });
        expect(teks(f).slice(1, 3)).toEqual(["Semua kelompok sudah dikirim.", "Semua tersimpan di SeeLabs."]);
        expect(st(f)).toEqual(["done", "done", "done", "now"]);
        expect(st({ ...f, alat: true })).toEqual(["done", "done", "done", "done"]);
    });
    it("names a group that needs a borrowed account", () => {
        const f = facts({ groups: [g(1), g(2, { milik: "saya", seelabs: "butuh_akun" })] });
        expect(teks(f)[2]).toBe("Kelompok 2 butuh akun SeeLabs pinjaman.");
        expect(aksi(f)[2]).toEqual({ k: "nilai", g: 102, nomor: 2 });
    });
    it("does not offer to return a loan that is used, or another assistant's", () => {
        expect(aksi(facts({ groups: [g(2, { milik: "saya", pinjam: "RFP" })] }))[2]).toBeUndefined();
        expect(aksi(facts({ groups: [g(2, { pinjam: "RFP", seelabs: "siap" })] }))[2]).toBeUndefined();
    });
    it("keeps a loan while the robot is still sending through it", () => {
        const f = facts({ groups: [g(1), g(2, { milik: "saya", pinjam: "RFP", seelabs: "siap" })] });
        expect(aksi(f)[2]).toBeUndefined();
        expect(teks(f)[2]).toBe("Kelompok 2 belum tersimpan di SeeLabs.");
    });
    it("says the limit has passed, with its day", () => {
        expect(teks(facts({ lewat: true }))[1]).toBe(
            "Kelompok 1 dan Kelompok 2 belum dikirim. Batas Rabu, 2 Des 23:59 sudah lewat: tercatat Lupa Input Nilai.",
        );
    });
    it("has no limit and no SeeLabs for a TOT session", () => {
        const f = facts({ tot: true });
        expect(teks(f).slice(1, 3)).toEqual([
            "Kelompok 1 dan Kelompok 2 belum dikirim.",
            "Sesi TOT tidak masuk SeeLabs.",
        ]);
        expect(st(f)).toEqual(["done", "now", "done", ""]);
    });
    it("waits for SeeLabs and feedback without claiming anything", () => {
        const f = facts({ groups: [g(1, { seelabs: null })], umpan: null });
        expect(teks(f).slice(2)).toEqual(["", ""]);
        expect(st(f)).toEqual(["done", "done", "now", ""]);
    });
    it("numbers a parallel session's groups from 1", () => {
        aturKelompokDari(15);
        const t = teks(facts({ groups: [g(16, { terkirim: false })] }))[1];
        aturKelompokDari(0);
        expect(t).toBe("Kelompok 1 belum dikirim. Batas 23:59.");
    });
    it("speaks English too", () => {
        expect(langkahSelesai(facts(), "en")[1].text).toBe("Group 1 and Group 2 not sent yet. Due 23:59.");
    });
});

it("belumDikirim lists the unsent groups", () => {
    expect(belumDikirim(facts())).toEqual([1, 2]);
});

describe("lanjutSampai", () => {
    const mulai = "2026-12-02T09:30:00+07:00";
    const di = (menit: number, durasiMenit = 120) =>
        lanjutSampai({ mulaiPada: mulai, durasiMenit }, Date.parse(mulai) + menit * 60_000);
    it("runs to its own end, or to minute 150 when that has passed", () => {
        expect(di(100)).toEqual({ pada: Date.parse("2026-12-02T11:30:00+07:00"), menit: 120 });
        expect(di(130)).toEqual({ pada: Date.parse("2026-12-02T12:00:00+07:00"), menit: 150 });
    });
    it("cannot from minute 150, or without a start", () => {
        expect(di(150)).toBeNull();
        expect(lanjutSampai({ mulaiPada: null }, 0)).toBeNull();
    });
});
