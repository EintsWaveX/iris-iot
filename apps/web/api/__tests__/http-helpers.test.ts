import { describe, expect, it } from "vitest";
import { posInt, posIntTo } from "../_lib/shared/http";

describe("posInt", () => {
    it("reads ids from a query or a body", () => {
        expect([posInt("19"), posInt(7), posInt(["5", "6"])]).toEqual([19, 7, 5]);
        expect([posInt("0"), posInt("-1"), posInt("1.5"), posInt("x"), posInt(undefined)]).toEqual(Array(5).fill(null));
    });
    it("can be handed to map: the index is not taken for a limit", () => {
        expect(["19", "20", "21"].map(posInt)).toEqual([19, 20, 21]);
    });
    it("posIntTo stops at its limit", () => {
        expect([posIntTo(4, "4"), posIntTo(4, "5")]).toEqual([4, null]);
    });
});
