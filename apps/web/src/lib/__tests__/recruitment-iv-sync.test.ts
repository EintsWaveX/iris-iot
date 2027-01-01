import { describe, expect, it } from "vitest";
import {
    SAVE_MAX_MS,
    SAVE_PAUSE_MS,
    SAVE_RETRY_MS,
    SAVE_WORD_MS,
    baseOf,
    endsWord,
    mixAll,
    mixSheet,
    saveDelay,
    sheetDelta,
    type SheetBase,
} from "../recruitment/iv-sync";

const empty = (): SheetBase => baseOf(null);

describe("sheetDelta", () => {
    it("sends nothing when nothing changed", () => {
        expect(sheetDelta(empty(), empty())).toBeNull();
    });

    it("sends only the answer keys that changed, never the whole map", () => {
        const old = { ...empty(), answers: { q1: "dari Bekasi", q2: "suka C" } };
        const cur = { ...old, answers: { q1: "dari Bekasi", q2: "suka C dan Python" } };
        const d = sheetDelta(old, cur);
        expect(d?.body.shared).toEqual({ answers: { q2: "suka C dan Python" } });
        expect(d?.next.answers).toEqual({ q1: "dari Bekasi", q2: "suka C dan Python" });
    });

    it("does not send a field the other examiner filled and this one never touched", () => {
        // The partner's verdict arrived (base has it), this examiner only typed an answer.
        const old = { ...empty(), verdict: "lolos" as const };
        const cur = { ...old, answers: { q1: "x" } };
        expect(sheetDelta(old, cur)?.body.shared).toEqual({ answers: { q1: "x" } });
    });

    it("sends a skip mark by itself, so two examiners never undo each other's", () => {
        const old = { ...empty(), skipped: ["a"] };
        expect(sheetDelta(old, { ...old, skipped: ["a", "b"] })?.body.shared).toEqual({
            skip: { b: true },
        });
        const off = sheetDelta(old, { ...old, skipped: [] });
        expect(off?.body.shared).toEqual({ skip: { a: false } });
        expect(off?.next.skipped).toEqual([]);
        expect(sheetDelta({ ...old, skipped: ["a", "b"] }, { ...old, skipped: ["b", "a"] })).toBeNull();
    });

    it("sends own levels apart from the shared part", () => {
        const d = sheetDelta(empty(), { ...empty(), levels: { teknis: 3 } });
        expect(d?.body.levels).toEqual({ teknis: 3 });
        expect(d?.body.shared).toEqual({});
    });
});

describe("mixSheet", () => {
    it("takes what the partner wrote in fields not touched here", () => {
        const old = empty();
        const nu = { ...old, answers: { q1: "dari partner" }, verdict: "ragu" as const };
        const r = mixSheet(old, old, nu);
        expect(r.next.answers).toEqual({ q1: "dari partner" });
        expect(r.next.verdict).toBe("ragu");
        expect(r.changed).toBe(true);
    });

    it("keeps what is being typed here, field by field", () => {
        const old = { ...empty(), answers: { q1: "a" } };
        const loc = { ...old, answers: { q1: "a (diketik)" } };
        const nu = { ...old, answers: { q1: "a dari partner", q2: "baru" } };
        const r = mixSheet(loc, old, nu);
        expect(r.next.answers).toEqual({ q1: "a (diketik)", q2: "baru" });
    });

    it("mixes the skip marks one by one", () => {
        const old = { ...empty(), skipped: ["x", "y"] };
        const r = mixSheet({ ...old, skipped: ["x", "y", "a"] }, old, { ...old, skipped: ["x", "b"] });
        expect([...r.next.skipped].sort()).toEqual(["a", "b", "x"]);
        expect(r.changed).toBe(true);
    });

    it("sees no change in levels the database answers in another order", () => {
        const old = { ...empty(), levels: { komitmen: 3, attitude: 4 } };
        expect(sheetDelta(old, { ...old, levels: { attitude: 4, komitmen: 3 } })).toBeNull();
    });

    it("lets untouched levels follow the server, and keeps the one just pressed", () => {
        const old = { ...empty(), levels: { a: 3, b: 4 } };
        expect(mixAll(old, old, empty()).next.levels).toEqual({});
        const r = mixAll({ ...old, levels: { a: 5, b: 4 } }, old, { ...old, levels: { a: 3, b: 2 } });
        expect(r.next.levels).toEqual({ a: 5, b: 2 });
        // Levels are the reader's own: they never say that somebody else wrote.
        expect(r.changed).toBe(false);
    });

    it("an answer asked for before my save does not put the older text back", () => {
        const b0 = { ...empty(), answers: { q1: "old", q2: "" } };
        const saved = { ...b0, answers: { q1: "new", q2: "" } };
        const nu = { ...b0, answers: { q1: "old", q2: "theirs" } };
        expect(mixAll(saved, b0, nu).next.answers).toEqual({ q1: "new", q2: "theirs" });
    });

    it("reports no change when the server copy equals the screen", () => {
        const old = { ...empty(), other: "catatan" };
        expect(mixSheet(old, old, old).changed).toBe(false);
    });

    it("the typed field then goes up in the next delta, the partner's does not", () => {
        const old = { ...empty(), answers: { q1: "a" } };
        const loc = { ...old, answers: { q1: "a (diketik)" } };
        const nu = { ...old, answers: { q1: "a dari partner", q2: "baru" } };
        const mixed = mixSheet(loc, old, nu).next;
        const d = sheetDelta(nu, { ...mixed, levels: nu.levels });
        expect(d?.body.shared).toEqual({ answers: { q1: "a (diketik)" } });
    });
});

describe("how fast typing is shared", () => {
    it("saves soon after a word ends and after a short pause otherwise", () => {
        expect(saveDelay(true, 0, false)).toBe(SAVE_WORD_MS);
        expect(saveDelay(false, 0, false)).toBe(SAVE_PAUSE_MS);
        expect(SAVE_WORD_MS).toBeLessThan(SAVE_PAUSE_MS);
    });

    it("never lets continuous typing wait longer than the maximum", () => {
        expect(saveDelay(false, SAVE_MAX_MS - 100, false)).toBe(100);
        expect(saveDelay(false, SAVE_MAX_MS, false)).toBe(0);
        expect(saveDelay(true, SAVE_MAX_MS + 500, false)).toBe(0);
    });

    it("waits longer to try again after a failed save", () => {
        expect(saveDelay(true, 0, true)).toBe(SAVE_RETRY_MS);
        expect(saveDelay(false, SAVE_MAX_MS, true)).toBe(SAVE_RETRY_MS);
    });

    it("knows a finished word", () => {
        for (const t of ["halo ", "halo.", "halo,", "halo)", "halo\n", "a:", "b?"]) expect(endsWord(t)).toBe(true);
        for (const t of ["halo", "", "h", "123"]) expect(endsWord(t)).toBe(false);
    });
});
