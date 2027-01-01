import { describe, expect, it } from "vitest";
import type { PartRun, RoomState } from "../recruitment/exam-types";
import { KONSOL_DEFAULT, aktivitas, bekerja, checkKonsol, panggilanTerbuka, sisaKumpul } from "../recruitment/konsol";
import type { ConsoleSeat, RoomLogLine } from "../recruitment/room-api";

/** The Master's console: its setting, the activity and the calls nobody answered yet. */

const seat = (over: Partial<ConsoleSeat> = {}): ConsoleSeat =>
    ({ candidateId: 7, seatId: 70, kejadian: [], warnings: [], ...over }) as ConsoleSeat;
let id = 0;
const log = (act: string, at: number, params: object | null = null): RoomLogLine => ({
    id: ++id,
    at,
    who: "1",
    nama: "Rina",
    act,
    params,
    seq: null,
});

describe("checkKonsol", () => {
    it("fills what is missing and sorts", () => {
        expect(checkKonsol({})).toEqual(KONSOL_DEFAULT);
        expect(checkKonsol({ kursiMenit: [10, 2] })?.kursiMenit).toEqual([2, 10]);
        expect(checkKonsol({ pesan: ["  Tenang ya. "] })?.pesan).toEqual(["Tenang ya."]);
    });
    it("refuses what the room itself would refuse", () => {
        for (const v of [
            null,
            { kursiMenit: [] },
            { kursiMenit: [31] },
            { kursiMenit: [1, 1] },
            { kursiMenit: [1.5] },
            { kursiMenit: [1, 2, 3, 4, 5, 6, 7] },
            { ulangMenit: [0] },
            { ruangDetik: [601] },
            { pesan: [""] },
            { pesan: ["a".repeat(301)] },
            { pesan: Array(9).fill("Tenang") },
            { pesan: "Tenang" },
        ])
            expect(checkKonsol(v)).toBeNull();
    });
});

describe("aktivitas", () => {
    it("names the part each line was about, not the one running now", () => {
        const rows = aktivitas([log("start", 1, { part: "logika" }), log("start", 9, { part: "fitb" })], []);
        expect(rows.map((x) => [x.jenis, x.part])).toEqual([
            ["start", "fitb"],
            ["start", "logika"],
        ]);
    });
    it("puts a seat to a line, by seat or by CaAs", () => {
        const rows = aktivitas([log("tahan", 2, { seatId: 70 }), log("panggil", 1, { candidateId: 7 })], [seat()]);
        expect(rows.map((x) => [x.jenis, x.candidateId])).toEqual([
            ["tahan", 7],
            ["panggil", 7],
        ]);
    });
    it("tells a forgiven strike once, and a release without its own time line", () => {
        const s = seat({
            kejadian: [
                {
                    id: "a",
                    part: "logika",
                    kinds: ["tab"],
                    at: 1,
                    backAt: 3,
                    excused: { by: "Rina", reason: "Listrik", at: 5 },
                },
            ],
            warnings: [{ id: 4, part: "logika", source: "auto", level: 2, text: "", by: null, at: 4, seen: false }],
        });
        const rows = aktivitas(
            [
                log("maafkan", 5, { seatId: 70, excuse: true, part: "logika" }),
                log("seat-time", 6, { seatId: 70, deltaMs: 60_000, held: true }),
                log("lepas", 6, { seatId: 70, creditedMs: 60_000 }),
            ],
            [s],
        );
        expect(rows.map((x) => x.jenis)).toEqual(["lepas", "maafkan", "peringatan", "kejadian"]);
        expect(rows[3]!.data).toEqual({ kinds: ["tab"], ms: 2, masih: false });
    });
    it("says still away only of the seat that is out now", () => {
        const k = { id: "a", part: "logika", kinds: ["tab"], at: 1, backAt: null, excused: null };
        const masih = (outSince: number | null) =>
            aktivitas([], [seat({ kejadian: [k], outSince } as Partial<ConsoleSeat>)])[0]!.data;
        expect(masih(1)).toEqual({ kinds: ["tab"], ms: null, masih: true });
        expect(masih(null)).toEqual({ kinds: ["tab"], ms: null, masih: false });
    });
});

const run = (over: Partial<PartRun> = {}): PartRun => ({
    durMs: 600_000,
    usedMs: 0,
    mark: 0,
    state: "running",
    pausedAt: null,
    extra: {},
    startedAt: 0,
    endedAt: null,
    endedBy: null,
    leftAtSkip: 0,
    reopened: 0,
    ...over,
});

describe("bekerja", () => {
    const state = (r: PartRun) => ({ cur: "logika", runs: { logika: r } }) as RoomState;
    const s = seat({ checkedIn: true, outSince: null, done: {} });
    it("holds as long as the seat itself has time, also past the room's end", () => {
        const r = run({ extra: { 70: 300_000 } });
        expect(bekerja(state(r), s, 700_000)).toBe(true);
        expect(bekerja(state(r), { ...s, seatId: 71 }, 700_000)).toBe(false);
    });
    it("not while it is paused, handed in, out, or never came", () => {
        expect(bekerja(state(run({ state: "paused", pausedAt: 5 })), s, 10)).toBe(false);
        expect(bekerja(state(run()), { ...s, done: { logika: 5 } }, 10)).toBe(false);
        expect(bekerja(state(run()), { ...s, outSince: 5 }, 10)).toBe(false);
        expect(bekerja(state(run()), { ...s, checkedIn: false }, 10)).toBe(false);
    });
});

describe("sisaKumpul", () => {
    // Ten minutes; paused from minute 4 to 14, so it ended at minute 20.
    const r = run({ state: "ended", mark: null, usedMs: 600_000, endedAt: 1_200_000 });
    const jeda = [log("resume", 840_000), log("pause", 240_000)];
    it("is what the seat's own clock still had, without the pause", () => {
        expect(sisaKumpul(r, 70, 180_000, jeda)).toBe(420_000);
        expect(sisaKumpul(r, 70, 900_000, jeda)).toBe(300_000);
    });
    it("does not count the time another seat got", () => {
        const lebih = { ...r, usedMs: 900_000, endedAt: 900_000, extra: { 71: 300_000 } };
        expect(sisaKumpul(lebih, 70, 540_000, [])).toBe(60_000);
        expect(sisaKumpul(lebih, 71, 540_000, [])).toBe(360_000);
    });
});

describe("panggilanTerbuka", () => {
    const call = (at: number, candidateId = 7) => log("panggil", at, { candidateId });
    const here = (at: number, candidateId = 7) => log("datang", at, { candidateId });
    it("is open until somebody answers, once per CaAs, from the first call", () => {
        expect(panggilanTerbuka([call(3), call(1)])).toEqual([{ candidateId: 7, at: 1 }]);
        expect(panggilanTerbuka([here(5), call(3), call(1)])).toEqual([]);
    });
    it("opens again with a call after the answer, and keeps two CaAs apart", () => {
        expect(panggilanTerbuka([call(9), here(5), call(8, 8), call(1)])).toEqual([
            { candidateId: 8, at: 8 },
            { candidateId: 7, at: 9 },
        ]);
    });
});
