import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Overlays that used to vanish at once now fade out (motion phase 5b): Radix keeps a dialog mounted while its
 * `data-state="closed"` rule animates, so each of these needs that rule.
 */
const read = (rel: string) => readFileSync(fileURLToPath(new URL(`../../${rel}`, import.meta.url)), "utf8");

describe("overlay exits", () => {
    it("the schematic viewer fades out", () => {
        expect(read("styles/v2/skema.css")).toMatch(/&\.schemv\[data-state="closed"\] \{[^}]*animate-\[pop-out/);
    });
});
