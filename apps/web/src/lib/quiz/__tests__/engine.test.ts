import { describe, expect, it } from "vitest";
import { SOAL_MODUL4 } from "../../../content/kuis/modul4";
import { ATURAN_BAWAAN, type AturanKuis } from "../rules";
import { RuangKuis, bangunDek, hitungPoin } from "../engine";
import { type LihatHost, type LihatPemain } from "../room-types";
import type { SoalKuis } from "../types";

const MS_HITUNG = 3000;

function dasar(pilihan = 4, aturan?: Partial<AturanKuis>, tipe: readonly SoalKuis["tipe"][] = ["A", "A", "A"]) {
    let t = 1_000_000;
    const jam = {
        now: () => t,
        maju: (ms: number) => {
            t += ms;
        },
    };
    const bank: SoalKuis[] = tipe
        .map((tp, i) => i + 1)
        .map((n) => ({
            id: `x${n}`,
            tipe: tipe[n - 1],
            nomor: n,
            benar: n % pilihan,
            teks: { id: `Soal ${n}`, en: `Question ${n}` },
            pilihan: {
                id: Array.from({ length: pilihan }, (_, i) => `i${n}${i}`),
                en: Array.from({ length: pilihan }, (_, i) => `e${n}${i}`),
            },
            penjelasan: { id: `Jawab ${n}`, en: `Answer ${n}` },
        }));
    const r = new RuangKuis({
        sesiId: 7,
        soal: bank,
        now: jam.now,
        acak: () => 0,
        aturan: { ...ATURAN_BAWAAN, ...aturan },
    });
    return { r, jam, bank };
}

const host = (r: RuangKuis) => r.lihat(null, "host", "id") as LihatHost;
const pemain = (r: RuangKuis, nim: string, b: "id" | "en" = "id") => r.lihat(nim, "pemain", b) as LihatPemain;

function mainkanSampaiSoal(r: RuangKuis, jam: { maju: (ms: number) => void }) {
    expect(r.mulai()).toEqual({ ok: true });
    jam.maju(MS_HITUNG);
    r.tick();
    expect(r.faseSaatIni).toBe("soal");
}

describe("scoring", () => {
    it("gives full points at once and half at the last moment", () => {
        expect(hitungPoin(0, 20_000)).toBe(1000);
        expect(hitungPoin(10_000, 20_000)).toBe(750);
        expect(hitungPoin(20_000, 20_000)).toBe(500);
        expect(hitungPoin(99_000, 20_000)).toBe(500);
    });

    it("scores a right answer by speed and adds a growing streak bonus", () => {
        const { r, jam } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: 1 });
        r.gabung({ nim: "2", nama: "Budi", kelompok: 2 });
        r.atur({ detik: 20, jumlah: 3, acak: false });
        mainkanSampaiSoal(r, jam);
        // Q1: benar = 1
        jam.maju(5_000);
        expect(r.jawab("1", 1)).toEqual({ ok: true });
        r.jawab("2", 0);
        expect(r.faseSaatIni).toBe("buka"); // everyone answered
        expect(host(r).papan.find((b) => b.nim === "1")?.skor).toBe(hitungPoin(5_000, 20_000));
        r.lanjut(); // papan
        r.lanjut(); // hitung Q2
        jam.maju(MS_HITUNG);
        r.tick();
        r.jawab("1", 2); // Q2 benar = 2, streak 2 gives +100
        r.jawab("2", 0);
        const hasil = pemain(r, "1");
        expect(hasil.saya?.skor).toBe(hitungPoin(5_000, 20_000) + 1000 + 100);
    });

    it("works the TA score from right answers (80) plus speed (up to 20), not from the streak bonus", () => {
        const { r, jam } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: 1 });
        r.gabung({ nim: "2", nama: "Budi", kelompok: 2 });
        r.atur({ detik: 20, jumlah: 3, acak: false });
        mainkanSampaiSoal(r, jam);
        jam.maju(5_000);
        r.jawab("1", 1); // right at 5 s: 875 points, 4750 TA units
        r.jawab("2", 0); // wrong
        r.lanjut();
        r.lanjut();
        jam.maju(MS_HITUNG);
        r.tick();
        r.jawab("1", 2); // right at once: 1000 points (+100 streak), 5000 TA units
        r.jawab("2", 0); // wrong again
        const baris = (nim: string) => host(r).papan.find((b) => b.nim === nim)!;
        // (4750 + 5000) over the 2 closed questions x 50 = 97.5, rounded up; the 100 streak bonus is not in it
        expect(baris("1").ta).toBe(98);
        expect(baris("1").tepat).toBe(2);
        expect(baris("1").skor).toBe(875 + 1000 + 100);
        expect(baris("2").ta).toBe(0);
    });

    it("resets the streak on a wrong answer and on no answer", () => {
        const { r, jam } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: null });
        r.gabung({ nim: "2", nama: "Budi", kelompok: null });
        r.atur({ acak: false });
        mainkanSampaiSoal(r, jam);
        r.jawab("1", 1);
        r.jawab("2", 1);
        expect(host(r).papan.every((b) => b.streak === 1)).toBe(true);
        r.lanjut();
        r.lanjut();
        jam.maju(MS_HITUNG);
        r.tick();
        r.jawab("1", 0); // wrong
        jam.maju(21_000); // Budi never answers
        r.tick();
        expect(host(r).papan.every((b) => b.streak === 0)).toBe(true);
    });
});

describe("room rules", () => {
    it("needs a player online before it starts, and only starts from the lobby", () => {
        const { r } = dasar();
        expect(r.mulai()).toEqual({ ok: false, galat: "tanpa-pemain" });
        r.gabung({ nim: "1", nama: "Ani", kelompok: null });
        expect(r.mulai()).toEqual({ ok: true });
        expect(r.mulai()).toEqual({ ok: false, galat: "bukan-lobi" });
        expect(r.atur({ detik: 30 })).toEqual({ ok: false, galat: "bukan-lobi" });
    });

    it("clamps and validates the settings", () => {
        const { r } = dasar();
        r.atur({ detik: 999, jumlah: 999 });
        expect(host(r).pengaturan).toMatchObject({ detik: 120, jumlah: 3 });
        r.atur({ detik: 1, jumlah: 0 });
        expect(host(r).pengaturan).toMatchObject({ detik: 5, jumlah: 1 });
        expect(r.atur({ sumber: "Z" as never })).toEqual({ ok: false, galat: "pengaturan-salah" });
    });

    it("takes only the first answer, rejects bad options and late answers", () => {
        const { r, jam } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: null });
        r.gabung({ nim: "2", nama: "Budi", kelompok: null });
        expect(r.jawab("1", 0)).toEqual({ ok: false, galat: "fase-salah" });
        mainkanSampaiSoal(r, jam);
        expect(r.jawab("1", 9)).toEqual({ ok: false, galat: "pilihan-salah" });
        expect(r.jawab("1", "1")).toEqual({ ok: false, galat: "pilihan-salah" });
        expect(r.jawab("1", 1.5)).toEqual({ ok: false, galat: "pilihan-salah" });
        expect(r.jawab("1", 0)).toEqual({ ok: true });
        expect(r.jawab("1", 1)).toEqual({ ok: false, galat: "sudah-jawab" });
        expect(r.jawab("9", 1)).toEqual({ ok: false, galat: "bukan-pemain" });
        jam.maju(20_001);
        expect(r.jawab("2", 1)).toEqual({ ok: false, galat: "terlambat" });
    });

    it("ends the question by itself when the time is up", () => {
        const { r, jam } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: null });
        mainkanSampaiSoal(r, jam);
        jam.maju(19_000);
        expect(r.tick()).toBe(false);
        jam.maju(1_000);
        expect(r.tick()).toBe(true);
        expect(r.faseSaatIni).toBe("buka");
    });

    it("does not wait for a player who left", () => {
        const { r, jam } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: null });
        r.gabung({ nim: "2", nama: "Budi", kelompok: null });
        mainkanSampaiSoal(r, jam);
        r.putus("2");
        r.jawab("1", 0);
        expect(r.faseSaatIni).toBe("buka");
    });

    it("pauses and resumes the clock", () => {
        const { r, jam } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: null });
        mainkanSampaiSoal(r, jam);
        jam.maju(5_000);
        expect(r.jeda()).toEqual({ ok: true });
        jam.maju(60_000);
        expect(r.tick()).toBe(false);
        expect(r.jawab("1", 0)).toEqual({ ok: false, galat: "dijeda" });
        r.teruskan();
        jam.maju(14_000);
        expect(r.tick()).toBe(false);
        jam.maju(1_000);
        expect(r.tick()).toBe(true);
    });

    it("walks the phases to the podium and lets the host play again", () => {
        const { r, jam } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: 1 });
        r.atur({ jumlah: 2, acak: false });
        mainkanSampaiSoal(r, jam);
        r.jawab("1", 1);
        expect(r.faseSaatIni).toBe("buka");
        r.lanjut();
        expect(r.faseSaatIni).toBe("papan");
        r.lanjut();
        expect(r.faseSaatIni).toBe("hitung");
        jam.maju(MS_HITUNG);
        r.tick();
        r.lanjut(); // skip: ends the question
        expect(r.faseSaatIni).toBe("buka");
        r.lanjut(); // last question: straight to the podium
        expect(r.faseSaatIni).toBe("podium");
        expect(r.hasilAkhir()[0]).toMatchObject({ nim: "1", peringkat: 1 });
        expect(r.mainLagi()).toEqual({ ok: true });
        expect(host(r).fase).toBe("lobi");
        expect(host(r).papan[0].skor).toBe(0);
    });

    it("lets the host end the game early", () => {
        const { r, jam } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: null });
        expect(r.akhiri()).toEqual({ ok: false, galat: "fase-salah" });
        mainkanSampaiSoal(r, jam);
        expect(r.akhiri()).toEqual({ ok: true });
        expect(r.faseSaatIni).toBe("podium");
    });

    it("caps the room and lets a known player come back", () => {
        const { r } = dasar();
        for (let i = 0; i < 120; i++) r.gabung({ nim: `n${i}`, nama: "x", kelompok: null });
        expect(r.gabung({ nim: "extra", nama: "x", kelompok: null })).toEqual({
            ok: false,
            galat: "penuh",
        });
        r.putus("n3");
        expect(r.gabung({ nim: "n3", nama: "x", kelompok: null })).toEqual({ ok: true });
        expect(host(r).jumlahPemain).toBe(120);
    });

    it("ranks by score, then right answers, then speed, and reports rank moves", () => {
        const { r, jam } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: null });
        r.gabung({ nim: "2", nama: "Budi", kelompok: null });
        r.atur({ acak: false });
        mainkanSampaiSoal(r, jam);
        jam.maju(2_000);
        r.jawab("2", 1);
        jam.maju(2_000);
        r.jawab("1", 1);
        const p = host(r).papan;
        expect(p.map((b) => b.nim)).toEqual(["2", "1"]);
        // Before the first question nobody had a place to move from.
        expect(p.map((b) => b.naik)).toEqual([0, 0]);
        r.lanjut();
        r.lanjut();
        jam.maju(MS_HITUNG);
        r.tick();
        r.jawab("1", 2);
        r.jawab("2", 0);
        expect(host(r).papan.map((b) => [b.nim, b.naik])).toEqual([
            ["1", 1],
            ["2", -1],
        ]);
    });

    it("averages the score per group", () => {
        const { r, jam } = dasar();
        r.gabung({ nim: "1", nama: "A", kelompok: 3 });
        r.gabung({ nim: "2", nama: "B", kelompok: 3 });
        r.gabung({ nim: "3", nama: "C", kelompok: 5 });
        r.gabung({ nim: "4", nama: "D", kelompok: null });
        r.atur({ acak: false });
        mainkanSampaiSoal(r, jam);
        r.jawab("1", 1);
        r.jawab("2", 0);
        r.jawab("3", 1);
        r.jawab("4", 1);
        const g = host(r).kelompok;
        expect(g.map((x) => x.kelompok)).toEqual([5, 3]);
        expect(g.find((x) => x.kelompok === 3)).toMatchObject({ jumlah: 2 });
    });
});

describe("what a player may see", () => {
    it("never holds the right answer or the spread while the question is open", () => {
        const { r, jam } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: null });
        r.gabung({ nim: "2", nama: "Budi", kelompok: null });
        r.atur({ acak: false });
        r.mulai();
        for (const f of ["hitung", "soal"]) {
            const json = JSON.stringify(pemain(r, "1"));
            expect(json).not.toContain("benarIndeks");
            expect(json).not.toContain("Jawab 1");
            expect(json).not.toContain('"benar"');
            expect(pemain(r, "1").hasil).toBeNull();
            jam.maju(MS_HITUNG);
            r.tick();
            expect(f).toBeTruthy();
        }
        r.jawab("1", 0);
        const mid = pemain(r, "1");
        expect(mid.pilih).toBe(0);
        expect(JSON.stringify(mid)).not.toContain("benarIndeks");
        expect(mid.hasil).toBeNull();
    });

    it("shows the answer from the reveal on, in the viewer's own language", () => {
        const { r, jam } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: null });
        r.atur({ acak: false });
        mainkanSampaiSoal(r, jam);
        r.jawab("1", 0);
        expect(r.faseSaatIni).toBe("buka");
        const id = pemain(r, "1", "id");
        const en = pemain(r, "1", "en");
        expect(id.hasil).toMatchObject({ benar: false, benarIndeks: 1, penjelasan: "Jawab 1" });
        expect(en.hasil?.penjelasan).toBe("Answer 1");
        expect(id.soal?.teks).toBe("Soal 1");
        expect(en.soal?.teks).toBe("Question 1");
        expect(host(r).buka?.sebaran).toEqual([1, 0, 0, 0]);
    });

    it("keeps the real question bank free of answers in a player's view", () => {
        const r = new RuangKuis({ sesiId: 1, soal: SOAL_MODUL4, now: () => 5 });
        r.gabung({ nim: "1", nama: "Ani", kelompok: null });
        r.mulai();
        r.lanjut(); // skip the countdown
        const v = pemain(r, "1");
        expect(Object.keys(v.soal ?? {}).sort()).toEqual(["id", "nomor", "pilihan", "teks", "tipe"]);
    });

    it("gives a player the top 5 only on the leaderboard and the podium", () => {
        const { r, jam } = dasar();
        for (let i = 0; i < 8; i++) r.gabung({ nim: `n${i}`, nama: `P${i}`, kelompok: null });
        r.atur({ acak: false });
        mainkanSampaiSoal(r, jam);
        expect(pemain(r, "n0").papan).toEqual([]);
        for (let i = 0; i < 8; i++) r.jawab(`n${i}`, 1);
        r.lanjut();
        expect(r.faseSaatIni).toBe("papan");
        expect(pemain(r, "n7").papan).toHaveLength(5);
        expect(pemain(r, "n7").saya?.peringkat).toBe(8);
    });
});

describe("deck", () => {
    it("filters by Tipe, caps the count and shuffles only when asked", () => {
        const rng = () => 0.5;
        const semua = bangunDek(SOAL_MODUL4, { ...ATURAN_BAWAAN, sumber: "semua", jumlah: 25, acak: false }, rng);
        expect(semua.map((s) => s.id)).toEqual(SOAL_MODUL4.map((s) => s.id));
        const tipeC = bangunDek(SOAL_MODUL4, { ...ATURAN_BAWAAN, sumber: "C", jumlah: 25, acak: true }, rng);
        expect(tipeC).toHaveLength(5);
        expect(tipeC.every((s) => s.tipe === "C")).toBe(true);
        expect(bangunDek(SOAL_MODUL4, { ...ATURAN_BAWAAN, jumlah: 7, acak: true }, rng)).toHaveLength(7);
    });
});

describe("save and restore", () => {
    it("brings the room back paused with everyone offline", () => {
        const { r, jam, bank } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: 2 });
        r.atur({ acak: false });
        mainkanSampaiSoal(r, jam);
        r.jawab("1", 1);
        const simpanan = JSON.parse(JSON.stringify(r.simpan()));
        const baru = RuangKuis.pulihkan(simpanan, { soal: bank, now: jam.now });
        expect(baru).not.toBeNull();
        expect(baru!.faseSaatIni).toBe("buka");
        expect(host(baru!).jumlahOnline).toBe(0);
        expect(host(baru!).papan[0]).toMatchObject({ nim: "1", skor: expect.any(Number) });
        expect(baru!.gabung({ nim: "1", nama: "Ani", kelompok: 2 })).toEqual({ ok: true });
    });

    it("restores a timed phase paused, and refuses a save it cannot read", () => {
        const { r, jam, bank } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: null });
        mainkanSampaiSoal(r, jam);
        const baru = RuangKuis.pulihkan(JSON.parse(JSON.stringify(r.simpan())), {
            soal: bank,
            now: jam.now,
        })!;
        expect(host(baru).dijeda).toBe(true);
        jam.maju(60_000);
        expect(baru.tick()).toBe(false);
        expect(RuangKuis.pulihkan({ v: 1 } as never, { soal: bank })).toBeNull();
        const rusak = JSON.parse(JSON.stringify(r.simpan()));
        rusak.v = 2; // a save from before the questions were in it
        expect(RuangKuis.pulihkan(rusak, { soal: bank })).toBeNull();
    });
});

describe("the bank changes in the web", () => {
    it("a game uses the questions as they are when it starts, and says how many there are", () => {
        const { r, jam, bank } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: null });
        expect(host(r).bank).toEqual({ semua: 3, A: 3, B: 0, C: 0, D: 0, E: 0 });
        r.atur({ acak: false });
        const teks = { id: "Diperbaiki", en: "Corrected" };
        r.mulai(undefined, [{ ...bank[0], teks }, bank[1]]);
        jam.maju(MS_HITUNG);
        r.tick();
        expect(host(r).soal?.teks).toBe("Diperbaiki");
        expect([host(r).total, host(r).bank.semua]).toEqual([2, 2]);
    });

    it("a type without questions cannot be played", () => {
        const { r } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: null });
        r.atur({ sumber: "B" });
        expect(r.mulai()).toEqual({ ok: false, galat: "soal-kosong" });
        expect(r.faseSaatIni).toBe("lobi");
    });

    it("a game in progress keeps its questions after a restart, whatever happened to the bank", () => {
        const { r, jam, bank } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: null });
        r.atur({ acak: false });
        mainkanSampaiSoal(r, jam);
        const baru = RuangKuis.pulihkan(JSON.parse(JSON.stringify(r.simpan())), { soal: [bank[2]] })!;
        expect([host(baru).soal?.teks, host(baru).total]).toEqual(["Soal 1", 3]);
    });
});

describe("a fair game", () => {
    const dua = (r: RuangKuis) => {
        r.gabung({ nim: "1", nama: "Ani", kelompok: 1 });
        r.gabung({ nim: "2", nama: "Budi", kelompok: 2 });
        r.atur({ acak: false });
    };

    it("keeps a locked answer quiet until the question closes", () => {
        const { r, jam } = dasar();
        dua(r);
        mainkanSampaiSoal(r, jam);
        const awal = pemain(r, "1").saya;
        r.jawab("1", 1); // right
        expect(pemain(r, "1").saya).toEqual(awal);
        expect(host(r).papan.every((b) => b.skor === 0 && b.streak === 0)).toBe(true);
        r.jawab("2", 0);
        expect(pemain(r, "1").saya).toMatchObject({ skor: 1000, streak: 1, peringkat: 1 });
    });

    it("sends no question during the countdown", () => {
        const { r } = dasar();
        dua(r);
        r.mulai();
        expect(pemain(r, "1").soal).toBeNull();
        expect(host(r).soal).toBeNull();
    });

    it("a pause costs no speed", () => {
        const { r, jam } = dasar();
        dua(r);
        mainkanSampaiSoal(r, jam);
        jam.maju(5_000);
        r.jeda();
        jam.maju(60_000);
        r.teruskan();
        r.jawab("1", 1);
        r.jawab("2", 0);
        expect(pemain(r, "1").hasil?.poin).toBe(875);
    });

    it("keeps a removed player out until put back, with their score", () => {
        const { r, jam } = dasar();
        dua(r);
        mainkanSampaiSoal(r, jam);
        r.jawab("1", 1);
        r.jawab("2", 0);
        expect(r.tendang("1")).toEqual({ ok: true });
        expect(r.gabung({ nim: "1", nama: "Ani", kelompok: 1 })).toEqual({
            ok: false,
            galat: "dikeluarkan",
        });
        expect(host(r).dikeluarkan).toEqual([{ nim: "1", nama: "Ani" }]);
        expect(r.kembalikan("1")).toEqual({ ok: true });
        expect(r.kembalikan("1")).toEqual({ ok: false, galat: "bukan-pemain" });
        expect(r.gabung({ nim: "1", nama: "Ani", kelompok: 1 })).toEqual({ ok: true });
        expect(pemain(r, "1").saya?.skor).toBe(1000);
    });

    it("closes the question when the last one missing is removed; one who dropped still has the clock", () => {
        const { r, jam } = dasar();
        dua(r);
        mainkanSampaiSoal(r, jam);
        r.jawab("1", 1);
        r.putus("2");
        expect(r.faseSaatIni).toBe("soal");
        r.tendang("2");
        expect(r.faseSaatIni).toBe("buka");
    });

    it("does not close a question nobody is here for", () => {
        const { r, jam } = dasar();
        r.gabung({ nim: "1", nama: "Ani", kelompok: null });
        mainkanSampaiSoal(r, jam);
        r.putus("1");
        expect(r.faseSaatIni).toBe("soal");
    });

    it("asks for no more than the source holds", () => {
        const { r } = dasar(4, { jumlah: 4 }, ["A", "A", "B", "B", "B"]);
        expect(host(r).pengaturan.jumlah).toBe(4);
        r.atur({ sumber: "A" });
        expect(host(r).pengaturan.jumlah).toBe(2);
        r.atur({ jumlah: 5 });
        expect(host(r).pengaturan.jumlah).toBe(2);
        r.atur({ sumber: "semua" });
        expect(host(r).pengaturan.jumlah).toBe(4);
    });

    it("counts TA over the closed questions, also the one it is ended in", () => {
        const { r, jam } = dasar();
        dua(r);
        mainkanSampaiSoal(r, jam);
        r.jawab("1", 1);
        r.akhiri();
        expect(host(r)).toMatchObject({ fase: "podium", dinilai: 1 });
        expect(r.hasilAkhir().map((b) => [b.nim, b.ta, b.tepat])).toEqual([
            ["1", 100, 1],
            ["2", 0, 0],
        ]);
    });

    it("does not count a question that never opened", () => {
        const { r, jam } = dasar();
        dua(r);
        mainkanSampaiSoal(r, jam);
        r.jawab("1", 1);
        r.jawab("2", 0);
        r.lanjut();
        r.lanjut();
        r.akhiri(); // in the countdown of question 2
        expect(host(r).dinilai).toBe(1);
    });

    it("counts a saved open question once", () => {
        const { r, jam, bank } = dasar();
        dua(r);
        mainkanSampaiSoal(r, jam);
        r.jawab("1", 1);
        const baru = RuangKuis.pulihkan(JSON.parse(JSON.stringify(r.simpan())), {
            soal: bank,
            now: jam.now,
        })!;
        for (const nim of ["1", "2"]) baru.gabung({ nim, nama: nim, kelompok: null });
        expect(pemain(baru, "1").pilih).toBe(1);
        baru.teruskan();
        baru.jawab("2", 0);
        expect(pemain(baru, "1").saya?.skor).toBe(1000);
    });

    it("names the screen, so a press meant for another one can be dropped", () => {
        const { r } = dasar();
        dua(r);
        expect(r.posisi).toBe("lobi-0");
        r.mulai();
        expect(r.posisi).toBe("hitung-1");
        expect(host(r).posisi).toBe("hitung-1");
    });

    it("plays by the rules it was started with", () => {
        const { r, jam } = dasar();
        dua(r);
        r.mulai({
            ...ATURAN_BAWAAN,
            hitung: 5,
            poin: 2000,
            poinMin: 200,
            bonus: 50,
            bonusMaks: 50,
            taCepat: 50,
        });
        jam.maju(4_999);
        expect(r.tick()).toBe(false);
        jam.maju(1);
        r.tick();
        jam.maju(10_000); // half of the 20 seconds
        r.jawab("1", 1);
        r.jawab("2", 0);
        expect(pemain(r, "1").hasil).toMatchObject({ poin: 1100, bonus: 0 });
        expect(pemain(r, "1").saya?.ta).toBe(75);
        r.lanjut();
        r.lanjut();
        jam.maju(5_000);
        r.tick();
        r.jawab("1", 2);
        r.jawab("2", 0);
        expect(pemain(r, "1").hasil).toMatchObject({ poin: 2000, bonus: 50 });
    });

    it("remembers that TA went into Nilai until the next game", () => {
        const { r, jam } = dasar();
        dua(r);
        mainkanSampaiSoal(r, jam);
        r.akhiri();
        expect(pemain(r, "1").taMasuk).toBeNull();
        r.catatTA({ masuk: 2, sudah: 0, nim: ["1", "2"] });
        expect(pemain(r, "1").taMasuk).toBe(true);
        r.mainLagi();
        expect(host(r).ta).toBeNull();
    });

    it("tells a player how far the next one is: behind them when first, ahead of them otherwise", () => {
        const { r, jam } = dasar();
        dua(r);
        expect(pemain(r, "1").selisih).toBeNull();
        mainkanSampaiSoal(r, jam);
        r.jawab("1", 1);
        jam.maju(8_000);
        r.jawab("2", 1);
        expect(pemain(r, "1").selisih).toEqual({ nama: "Budi", poin: 200, depan: true });
        expect(pemain(r, "2").selisih).toEqual({ nama: "Ani", poin: 200, depan: false });
    });

    it("gives the host the numbers its texts name", () => {
        const { r } = dasar(4, { pemain: 60, taCepat: 30 });
        expect(host(r)).toMatchObject({ maksPemain: 60, taCepat: 30 });
    });
});

describe("who the TA is for", () => {
    it("leaves out whoever was never there while a question ran", () => {
        const { r, jam } = dasar();
        for (const n of ["1", "2", "3"]) r.gabung({ nim: n, nama: `P${n}`, kelompok: 1 });
        r.putus("2"); // left in the lobby
        mainkanSampaiSoal(r, jam);
        r.jawab("1", 1);
        r.putus("3"); // here for the question, without an answer
        r.gabung({ nim: "3", nama: "P3", kelompok: 1 });
        r.lanjut();
        r.akhiri();
        r.gabung({ nim: "4", nama: "P4", kelompok: 1 }); // came to see the podium
        expect(r.hasilAkhir().map((b) => b.nim)).toEqual(["1", "3"]);
        expect(host(r).papan.map((b) => [b.nim, b.ikut])).toEqual([
            ["1", true],
            ["2", false],
            ["3", true],
            ["4", false],
        ]);
        // The podium is for who played.
        expect(pemain(r, "4").papan.map((b) => b.nim)).toEqual(["1", "3"]);
        // Another game starts from nothing.
        r.mainLagi();
        expect(host(r).papan.some((b) => b.ikut)).toBe(false);
    });

    it("counts an answer of somebody who dropped before the reveal", () => {
        const { r, jam } = dasar();
        for (const n of ["1", "2"]) r.gabung({ nim: n, nama: `P${n}`, kelompok: 1 });
        mainkanSampaiSoal(r, jam);
        r.jawab("1", 1);
        r.putus("1");
        r.lanjut();
        expect(r.hasilAkhir().map((b) => b.nim)).toEqual(["1", "2"]);
    });

    it("tells each phone about its own score only", () => {
        const { r, jam } = dasar();
        for (const n of ["1", "2"]) r.gabung({ nim: n, nama: `P${n}`, kelompok: 1 });
        mainkanSampaiSoal(r, jam);
        r.jawab("1", 1);
        r.lanjut();
        r.akhiri();
        r.gabung({ nim: "9", nama: "P9", kelompok: 1 });
        r.catatTA({ masuk: 1, sudah: 1, nim: ["1"] });
        expect([pemain(r, "1").taMasuk, pemain(r, "2").taMasuk, pemain(r, "9").taMasuk]).toEqual([true, false, null]);
        expect(JSON.stringify(pemain(r, "2"))).not.toContain('"masuk"');
    });
});
