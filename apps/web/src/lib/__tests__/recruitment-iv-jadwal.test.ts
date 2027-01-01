import { describe, expect, it } from "vitest";
import { bentrok, kurang, muatan, tugas, type JadwalSlot } from "../recruitment/iv-jadwal";

const slot = (id: number, room: string, h: number, pairs: string[][], x: Partial<JadwalSlot> = {}): JadwalSlot => ({
    id,
    room,
    startsAt: `2026-12-01T${h}:00:00Z`,
    endsAt: `2026-12-01T${h + 2}:00:00Z`,
    capacity: 6,
    booths: pairs.map((pair, i) => ({
        id: id * 100 + i,
        nim: `${id}${i}`,
        kode: null,
        nama: `C${id}${i}`,
        kelas: "",
        pair,
    })),
    penguji: [],
    pjOut: [],
    pjIn: [],
    ...x,
});

describe("the shifts of Wawancara", () => {
    it("names somebody with two CaAs at one hour, in one room or in two, once", () => {
        const a = slot(1, "R1", 11, [["W", "B"], ["W"]]);
        const b = slot(2, "R2", 12, [["B"]]);
        expect(bentrok([a, b]).map((x) => [x.nim, x.di.map((d) => `${d.slot.room}:${d.booth.nama}`)])).toEqual([
            ["W", ["R1:C10", "R1:C11"]],
            ["B", ["R1:C10", "R2:C20"]],
        ]);
    });
    it("leaves back to back shifts and a PJ who also examines alone", () => {
        expect(bentrok([slot(1, "R1", 11, [["W"]], { pjIn: ["W"] }), slot(2, "R1", 13, [["W"]])])).toEqual([]);
    });
    it("counts a CaAs whose pair is short of the template, and an empty one", () => {
        expect([kurang([], 2), kurang(["W"], 2), kurang(["W", "B"], 2), kurang(["W", "B", "C"], 2)]).toEqual([
            2, 1, 0, 0,
        ]);
    });
    it("counts each Asisten's CaAs over every shift", () => {
        const n = muatan([slot(1, "R1", 11, [["W", "B"], ["W"]]), slot(2, "R2", 14, [["W"]])]);
        expect([n.get("W"), n.get("B"), n.get("X")]).toEqual([3, 1, undefined]);
    });
    it("says what somebody else's hour already holds, apart from the row being filled", () => {
        const s = [slot(1, "R1", 11, [["W"], []], { penguji: ["S"] }), slot(2, "R2", 12, [["B"]], { pjOut: ["P"] })];
        const di = (nim: string, booth = 101) => tugas(s, s[0], nim, booth);
        expect(di("W")).toEqual({ apa: "uji", room: "R1", nama: "C10" });
        expect(di("W", 100)).toBeNull();
        expect(di("B")).toEqual({ apa: "uji", room: "R2", nama: "C20" });
        expect(di("P")).toEqual({ apa: "pj", room: "R2" });
        expect(di("S")).toEqual({ apa: "siaga", room: "R1" });
        expect(di("X")).toBeNull();
    });
});
