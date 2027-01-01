import { describe, expect, it } from "vitest";
import {
    blankOf,
    boxNote,
    canEditGroup,
    emptyLeft,
    emptyParts,
    filterScores,
    memberStatus,
    statusCounts,
    typeLevel,
    typeNumber,
} from "../score-entry";
import type { NilaiKelompok } from "../../components/console/types";

const K = ["TP", "TA", "D1", "D2", "D3", "D4", "L1", "L2"];
/** Types keys one by one from an empty buffer, as a focused level box does. */
function levelKeys(keys: string[], start = "") {
    let typed = "";
    let value = start;
    let refused = false;
    for (const k of keys) {
        const r = typeLevel(typed, k);
        typed = r.typed;
        refused = r.refused;
        if (r.value !== undefined) value = r.value;
    }
    return { value, refused };
}

describe("level boxes (D1 to D4, L2)", () => {
    it("a digit picks its level", () => {
        expect(levelKeys(["8"]).value).toBe("80");
        expect(levelKeys(["6"]).value).toBe("65");
        expect(levelKeys(["9"]).value).toBe("90");
        expect(levelKeys(["0"]).value).toBe("0");
    });
    it("'4' then '5' stays 45", () => expect(levelKeys(["4", "5"])).toEqual({ value: "45", refused: false }));
    it("'3' is refused and keeps the value", () =>
        expect(levelKeys(["3"], "65")).toEqual({ value: "65", refused: true }));
    it("a letter is ignored", () => expect(levelKeys(["a"], "65")).toEqual({ value: "65", refused: false }));
    it("Backspace clears", () => expect(levelKeys(["Backspace"], "65").value).toBe(""));
});

describe("number boxes (TP, TA 0 to 100, L1 0 to 90)", () => {
    it("keeps digits only", () => expect(typeNumber("9x8", 100)).toEqual({ value: "98", over: false }));
    it("flags over the maximum", () => expect(typeNumber("150", 100)).toEqual({ value: "150", over: true }));
    it("at most three digits", () => expect(typeNumber("1234", 100).value).toBe("123"));
    it("L1 95 is over 90", () => expect(typeNumber("95", 90).over).toBe(true));
});

describe("notes", () => {
    it("say why, in the mockup's words", () => {
        expect(boxNote("id", "TA", "over", 100)).toBe("TA: maksimal 100.");
        expect(boxNote("id", "L1", "over", 90)).toBe("L1: maksimal 90.");
        expect(boxNote("id", "D4", "level")).toBe("D4: pilih 0, 45, 65, 80 atau 90 (ketik 0, 4, 6, 8 atau 9).");
    });
});

const m = (nama: string, nim: string, skor: Record<string, number>, absen = false) => ({
    nim,
    nama,
    skor,
    total: 0,
    lengkap: false,
    absen,
});
const full = { TP: 80, TA: 70, D1: 80, D2: 80, D3: 80, D4: 80, L1: 70, L2: 80 };

describe("counts", () => {
    it("empty parts: missing TA and L2", () => {
        const { TA: _a, L2: _b, ...rest } = full;
        expect(emptyParts(m("A", "1", rest), K, 63)).toBe(2);
    });
    it("an absent member has nothing empty", () => expect(emptyParts(m("A", "1", {}, true), K, 63)).toBe(0));
    it("an untyped L1 takes the group's automatic one", () => {
        const { L1: _l, ...rest } = full;
        expect(emptyParts(m("A", "1", rest), K, 63)).toBe(0);
    });
    it("status", () => {
        expect(memberStatus(m("A", "1", full), K, 0)).toEqual({ kind: "lengkap", empty: 0 });
        expect(memberStatus(m("A", "1", { TP: 80 }), K, 0)).toEqual({ kind: "kurang", empty: 6 });
        expect(memberStatus(m("A", "1", {}, true), K, 0)).toEqual({ kind: "absen", empty: 0 });
    });
});

const groups: NilaiKelompok[] = [
    {
        id: 11,
        nomor: 1,
        nama: "Vela",
        l1: 63,
        anggota: [
            m("Aldi Contoh", "999100000001", full),
            m("Cahya Contoh", "999100000003", { TP: 80 }),
            m("Dewi Contoh", "999100000004", {}, true),
        ],
    },
    {
        id: 12,
        nomor: 2,
        nama: "Lyra",
        l1: 63,
        anggota: [m("Evan Contoh", "999100000005", { TP: 80 })],
    },
];

describe("filters", () => {
    const f = (q = "", status: "semua" | "kurang" | "lengkap" = "semua", group: number | null = null) =>
        filterScores(groups, { q, status, group }, K).map((g) => [g.nomor, g.anggota.map((a) => a.nama)]);
    it("by name, case ignored", () => expect(f("cahya")).toEqual([[1, ["Cahya Contoh"]]]));
    it("by NIM", () => expect(f("100000005")).toEqual([[2, ["Evan Contoh"]]]));
    it("by status", () =>
        expect(f("", "kurang")).toEqual([
            [1, ["Cahya Contoh"]],
            [2, ["Evan Contoh"]],
        ]));
    it("by group", () => expect(f("", "semua", 2)).toEqual([[2, ["Evan Contoh"]]]));
    it("counts: absent only in Semua", () =>
        expect(statusCounts(groups, K)).toEqual({ semua: 4, kurang: 2, lengkap: 1 }));
});

describe("a group's empty boxes", () => {
    it("adds every member's, absent ones none", () => expect(emptyLeft(groups[0], K)).toBe(6));
});

describe("a group's blank counts", () => {
    const k = { blank: { benar: 0, total: 12 } };
    it("follow the live roster when there is one (it moves during a session)", () =>
        expect(blankOf(k, { benar: 9, total: 12 })).toEqual({ benar: 9, total: 12 }));
    it("else come from the scores response", () => expect(blankOf(k, undefined)).toEqual({ benar: 0, total: 12 }));
    it("are unknown when neither has them", () => expect(blankOf({}, undefined)).toBeUndefined());
});

describe("the groups I may type in", () => {
    const pemilik = { 1: "me", 2: "other" };
    it("are mine and free ones, not another assistant's", () =>
        expect([1, 2, 3].map((k) => canEditGroup(pemilik, k, "me"))).toEqual([true, false, true]));
});
