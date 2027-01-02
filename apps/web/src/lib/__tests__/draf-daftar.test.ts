import { describe, expect, it } from "vitest";
import { gabungDaftar, gabungModul } from "../schedule/slot-draft";

describe("gabungDaftar: a colleague saved the slot I am arranging", () => {
    it("keeps my seat and takes theirs", () => {
        expect(gabungDaftar(["A", "B", "C"], ["X", "B", "C"], ["A", "B", "Y"])).toEqual(["X", "B", "Y"]);
    });
    it("on the same seat mine stays", () => {
        expect(gabungDaftar(["A", "B"], ["X", "B"], ["Y", "B"])).toEqual(["X", "B"]);
    });
    it("more groups now: nobody shifts; fewer: the rest falls off", () => {
        expect(gabungDaftar(["A", "B"], ["X", "B"], ["A", "B", "A"])).toEqual(["X", "B", "A"]);
        expect(gabungDaftar(["A", "B", "C"], ["X", "B", "Z"], ["A", "B"])).toEqual(["X", "B"]);
    });
});

describe("gabungModul: the same per module, null follows the default pairs", () => {
    const pool = ["A", "B", "C"];
    const g = (
        awal: Record<number, string[] | null>,
        draf: Record<number, string[] | null>,
        baru: Record<number, string[] | null>,
        bawaan = ["A", "B"],
        p = pool,
    ) => gabungModul(awal, draf, baru, { lama: ["A", "B"], kini: bawaan }, p);
    it("their module and mine both stay", () => {
        expect(g({ 1: null, 2: null }, { 1: ["B", "A"], 2: null }, { 1: null, 2: ["C", "C"] })).toEqual({
            1: ["B", "A"],
            2: ["C", "C"],
        });
    });
    it("one module changed by both is merged per group", () => {
        expect(g({ 1: ["A", "B"] }, { 1: ["C", "B"] }, { 1: ["A", "A"] })).toEqual({ 1: ["C", "A"] });
    });
    it("I changed one seat of the default while they gave the module its own list", () => {
        expect(g({ 1: null }, { 1: ["C", "B"] }, { 1: ["B", "A"] })).toEqual({ 1: ["C", "A"] });
    });
    it("back to the default stays back to the default", () => {
        expect(g({ 1: ["A", "B"] }, { 1: null }, { 1: ["A", "C"] })).toEqual({ 1: null });
    });
    it("a new group count or somebody who left the slot still gives a list the server takes", () => {
        expect(g({ 1: null }, { 1: ["B", "C"] }, { 1: null }, ["A", "B", "A"], ["A", "B"])).toEqual({
            1: ["B", "", "A"],
        });
    });
});
