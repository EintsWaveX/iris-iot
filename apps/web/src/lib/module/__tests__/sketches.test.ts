import { expect, it } from "vitest";
import { getSketchSource } from "../sketches";

// An import.meta.glob that matches nothing is an empty object, not an error, until a page is built
it("finds the bundled sketches", () => {
    expect(getSketchSource("id", "modul1_ble_central.ino")).toContain("void setup");
});
