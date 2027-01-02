import { describe, expect, it } from "vitest";
import { newRoomState } from "../../../src/lib/recruitment/exam/room";
import type { PartRun, RoomState } from "../../../src/lib/recruitment/exam/types";
import { faseLc } from "../recruitment/livecode-common";

const MIN = 60_000;
const T = 1_000_000_000;
const ruang = (run: Partial<PartRun> | null, o: Partial<RoomState> = {}): RoomState => ({
    ...newRoomState(),
    stage: "parts",
    cur: "livecode",
    runs: run
        ? {
              livecode: {
                  durMs: 60 * MIN,
                  usedMs: 0,
                  mark: T,
                  state: "running",
                  pausedAt: null,
                  extra: {},
                  startedAt: T,
                  endedAt: null,
                  endedBy: null,
                  leftAtSkip: 0,
                  reopened: 0,
                  ...run,
              },
          }
        : {},
    startedAt: T,
    ...o,
});

describe("faseLc: the seat's own Live Coding phase", () => {
    it("before it, during the draw, and after the room finished", () => {
        expect(faseLc(ruang(null, { cur: "logika" }), 5, T)).toBe("belum");
        expect(faseLc(ruang(null, { stage: "spin" }), 5, T)).toBe("spin");
        expect(faseLc(ruang({}, { stage: "finished" }), 5, T)).toBe("selesai");
    });
    it("runs through a pause, and for five seconds past the seat's end", () => {
        expect(faseLc(ruang({ state: "paused", mark: null, usedMs: MIN, pausedAt: T + MIN }), 5, T + 9 * MIN)).toBe(
            "kerja",
        );
        expect(faseLc(ruang({}), 5, T + 60 * MIN + 4000)).toBe("kerja");
        expect(faseLc(ruang({}), 5, T + 60 * MIN + 6000)).toBe("usai");
    });
    it("a seat's extra time is its own", () => {
        const r = ruang({ extra: { "5": 5 * MIN } });
        expect(faseLc(r, 5, T + 62 * MIN)).toBe("kerja");
        expect(faseLc(r, 6, T + 62 * MIN)).toBe("usai");
        expect(faseLc(r, 5, T + 65 * MIN + 6000)).toBe("usai");
    });
});
