import { describe, expect, it } from "vitest";
import { alamatServer, bacaTab } from "../server-tab";

describe("bacaTab", () => {
    it("reads the tab from ?tab=", () => {
        expect(bacaTab("?id=1&tab=pemb", "")).toBe("pemb");
    });
    it("still reads v1's hash, which links in chats and in the Konsol carry", () => {
        expect(["#ringkasan", "#siap", "#pengaturan", "#konsol"].map((h) => bacaTab("?id=1", h))).toEqual([
            "ring",
            "siap",
            "atur",
            "kon",
        ]);
    });
    it("falls back to the overview", () => {
        expect([bacaTab("?id=1", ""), bacaTab("?tab=x", "#y"), bacaTab("?tab=constructor", "#constructor")]).toEqual([
            "ring",
            "ring",
            "ring",
        ]);
    });
});

describe("alamatServer", () => {
    it("keeps where the visitor came from and leaves the first tab out", () => {
        expect([
            alamatServer(3, "ring", null),
            alamatServer(3, "siap", "persiapan"),
            alamatServer(null, "ring", "persiapan"),
            alamatServer(null, "ring", null),
        ]).toEqual(["?id=3", "?id=3&dari=persiapan&tab=siap", "?dari=persiapan", ""]);
    });
});
