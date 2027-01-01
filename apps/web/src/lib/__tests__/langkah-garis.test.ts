import { describe, expect, it } from "vitest";
import { sudahLewat, tetangga } from "../langkah-garis";
import type { StepId } from "../../components/module/useLangkah";

/**
 * The module page's steps: where Prev and Next lead, and what being further on finishes.
 */

const SESI: StepId[] = ["modul", "brief", "tp", "setup", "code", "live"];

describe("tetangga", () => {
    const PRA: StepId[] = ["modul", "brief", "tp", "praktikum"];
    const tpTunggu = (s: StepId) => s === "tp";

    it("gives the steps either side when nothing is passed over", () => {
        expect(tetangga(SESI, "setup", () => false)).toEqual({ prev: "tp", next: "code" });
    });

    it("names the step Next really opens when a waiting TP is passed over", () => {
        expect(tetangga(PRA, "brief", tpTunggu)).toEqual({ prev: "modul", next: "praktikum" });
    });

    it("names the step Prev really opens when a waiting TP is passed over", () => {
        expect(tetangga(PRA, "praktikum", tpTunggu)).toEqual({ prev: "brief", next: null });
    });

    it("has no Prev on the first step and no Next on the last", () => {
        expect(tetangga(SESI, "modul", () => false).prev).toBeNull();
        expect(tetangga(SESI, "live", () => false).next).toBeNull();
    });
});

describe("sudahLewat", () => {
    it("names the steps to read that lie before the one on screen", () => {
        expect(sudahLewat(SESI, "modul")).toEqual([]);
        expect(sudahLewat(SESI, "brief")).toEqual(["modul"]);
        expect(sudahLewat(SESI, "setup")).toEqual(["modul", "brief"]);
        expect(sudahLewat(SESI, "live")).toEqual(["modul", "brief"]);
    });
});
