import { describe, expect, it } from "vitest";
import { tahap, type UploadLihat } from "../upload-stages";

const k = (pico: boolean, s: UploadLihat) => tahap(pico, s).map((x) => `${x.k}:${x.s}`);

describe("the stages of an upload, as the sheet lists them", () => {
    it("an ESP32 is built, downloaded, erased, written", () => {
        expect(k(false, { stage: "building" })).toEqual(["build:now", "dl:", "erase:", "write:", "done:"]);
        expect(k(false, { stage: "downloading" })).toEqual(["build:done", "dl:now", "erase:", "write:", "done:"]);
        expect(k(false, { stage: "flashing", phase: "erase", percent: 0, terhapus: true })).toEqual([
            "build:done",
            "dl:done",
            "erase:now",
            "write:",
            "done:",
        ]);
        expect(k(false, { stage: "flashing", phase: "write", percent: 62, terhapus: true })).toEqual([
            "build:done",
            "dl:done",
            "erase:done",
            "write:now",
            "done:",
        ]);
        expect(k(false, { stage: "done", terhapus: true })).toEqual([
            "build:done",
            "dl:done",
            "erase:done",
            "write:done",
            "done:done",
        ]);
    });
    it("the queue is a stage only while waiting in it", () => {
        expect(k(false, { stage: "building", pos: 2 })).toEqual([
            "queue:now",
            "build:",
            "dl:",
            "erase:",
            "write:",
            "done:",
        ]);
        expect(k(false, { stage: "building", pos: 0 })).not.toContain("queue:now");
    });
    it("a Pico has no build, queue or download", () => {
        expect(k(true, { stage: "building" })).toEqual(["write:now", "done:"]);
        expect(k(true, { stage: "flashing", percent: 40 })).toEqual(["write:now", "done:"]);
    });
    it("a write that never erased does not claim it did", () => {
        expect(k(false, { stage: "flashing", phase: "write", percent: 5 })).toEqual([
            "build:done",
            "dl:done",
            "write:now",
            "done:",
        ]);
    });
    it("a failure marks the stage it stopped at", () => {
        expect(
            k(false, {
                stage: "error",
                kode: "gagal_flash",
                terhapus: true,
                dari: { stage: "flashing", phase: "write", percent: 38 },
            }),
        ).toEqual(["build:done", "dl:done", "erase:done", "write:fail", "done:"]);
        expect(k(false, { stage: "error", kode: "sibuk", dari: { stage: "building" } })).toEqual([
            "build:fail",
            "dl:",
            "erase:",
            "write:",
            "done:",
        ]);
        expect(k(true, { stage: "error", kode: "gagal_tulis", dari: { stage: "flashing", percent: 38 } })).toEqual([
            "write:fail",
            "done:",
        ]);
    });
    it("a build that fails while its place was last heard of failed as a build", () => {
        expect(k(false, { stage: "error", kode: "galat_kompilasi", dari: { stage: "building", pos: 2 } })[0]).toBe(
            "build:fail",
        );
    });
    it("a failure before anything started has no stages", () => {
        expect(tahap(false, { stage: "error", kode: "port_baris_lain" })).toEqual([]);
        expect(tahap(false, { stage: "idle" })).toEqual([]);
    });
});
