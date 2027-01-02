import { describe, expect, it } from "vitest";
import { HttpError } from "../app";
import { kodeGalat } from "../hooks";

describe("kodeGalat", () => {
    it("reads the status of a failed fetch, whoever threw it", () => {
        expect(kodeGalat(new HttpError("403"))).toBe(403);
        expect(kodeGalat(new Error("503"))).toBe(503);
    });
    it("calls a lost or hanging connection 408, and everything else 500", () => {
        expect(kodeGalat(new TypeError("Failed to fetch"))).toBe(408);
        expect(kodeGalat(new DOMException("late", "AbortError"))).toBe(408);
        expect([kodeGalat(new Error("502")), kodeGalat(new Error("oops")), kodeGalat("x")]).toEqual([500, 500, 500]);
    });
});
