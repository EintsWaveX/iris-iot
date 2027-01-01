import { describe, expect, it } from "vitest";
import { hariTanggal, jamSisa, perpanjang, ringkasCek, sisaDetik, timeline } from "../konsol-band";

describe("the band's time left", () => {
    const mulai = "2026-12-01T02:30:00.000Z"; // 09:30 WIB
    const at = (min: number) => Date.parse(mulai) + min * 60_000;
    it("counts down from the session's length", () => {
        expect([sisaDetik(mulai, 120, at(0)), sisaDetik(mulai, 120, at(47) + 20_000)]).toEqual([7200, 4360]);
    });
    it("stops at zero past the end, and counts the full length before the start time is known", () => {
        expect([sisaDetik(mulai, 120, at(130)), sisaDetik(null, 120, at(5))]).toEqual([0, 7200]);
    });
    it("reads as hours, minutes and seconds", () => {
        expect([jamSisa(4360), jamSisa(0), jamSisa(59)]).toEqual(["01:12:40", "00:00:00", "00:00:59"]);
    });
});

describe("the band's date", () => {
    it("names the day and a short month", () => {
        expect([hariTanggal("2026-12-01", "id"), hariTanggal("2026-12-01", "en")]).toEqual([
            "Selasa, 1 Des",
            "Tuesday 1 Dec",
        ]);
    });
});

describe("the band's timeline", () => {
    const mulai = Date.parse("2026-12-01T02:30:00.000Z");
    const at = (min: number) => mulai + min * 60_000;
    it("spans the start to 150 minutes: the end, now and the marks in time order (mockup minute 47 of 120)", () => {
        const tl = timeline(
            mulai,
            120,
            [
                { t: at(35), label: "Pengumuman dikirim" },
                { t: at(0), label: "Sesi dimulai" },
                { t: at(17), label: "Blank benar pertama, Kelompok 3", warn: false },
            ],
            at(47),
        );
        expect([tl.end, tl.nowPct, tl.marks.map((m) => [m.pct, m.label, m.warn])]).toEqual([
            80,
            31.3,
            [
                [0, "Sesi dimulai", false],
                [11.3, "Blank benar pertama, Kelompok 3", false],
                [23.3, "Pengumuman dikirim", false],
            ],
        ]);
    });
    it("keeps now on the track past the end", () => {
        expect(timeline(mulai, 120, [], at(200)).nowPct).toBe(100);
    });
});

describe("Ada Masalah?'s checks", () => {
    const sys: [boolean, string, string][] = [
        [true, "Situs", "normal"],
        [false, "Data kelompok", "Kelompok 2, 4 dan 5 tidak mengirim"],
        [true, "PC Server", "denyut 3 dtk lalu"],
        [true, "Mosquitto", "berjalan"],
    ];
    it("lists what needs a look, then one line for everything normal", () => {
        expect(ringkasCek(sys, "id")).toEqual({
            warn: [["Data kelompok", "Kelompok 2, 4 dan 5 tidak mengirim"]],
            ok: "Situs, PC Server dan Mosquitto normal",
        });
    });
    it("joins in each language, and says nothing when nothing is normal", () => {
        expect([ringkasCek(sys, "en").ok, ringkasCek([[false, "Situs", "x"]], "id").ok]).toEqual([
            "Situs, PC Server and Mosquitto normal",
            null,
        ]);
    });
});

describe("Perpanjang's length", () => {
    const MULAI = "2026-12-01T02:30:00Z"; // 09:30 WIB
    it("allows from 15 minutes past now to the 150-minute cap", () => {
        expect(perpanjang(60, 47, MULAI, 120, "id")).toMatchObject({
            ok: false,
            note: "Antara 62 dan 150 menit.",
        });
        expect(perpanjang(151, 47, MULAI, 120, "id").ok).toBe(false);
        expect(perpanjang(62, 47, MULAI, 120, "id").ok).toBe(true);
        expect(perpanjang(62.5, 47, MULAI, 120, "en").note).toBe("Between 62 and 150 minutes.");
    });
    it("says when it ends against the session's length", () => {
        expect(perpanjang(125, 47, MULAI, 120, "id")).toEqual({
            ok: true,
            note: null,
            end: "11:35",
            diff: "5 menit lebih lama",
        });
        expect(perpanjang(120, 47, MULAI, 120, "id").diff).toBe("sesuai jadwal");
        expect(perpanjang(105, 47, MULAI, 120, "id").diff).toBe("15 menit lebih awal");
    });
});
