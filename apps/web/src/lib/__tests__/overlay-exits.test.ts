import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Overlays that used to vanish at once now fade out (motion phase 5b): Radix keeps a dialog mounted while its
 * `data-state="closed"` rule animates, so each of these needs that rule.
 */
const read = (rel: string) => readFileSync(fileURLToPath(new URL(`../../${rel}`, import.meta.url)), "utf8");

describe("overlay exits", () => {
    it("the schematic viewer and its overlay fade out", () => {
        const css = read("components/ui/SchematicViewer.css");
        expect(css).toMatch(/\.schemv__overlay\[data-state="closed"\][^}]*animation: dialog-fade-out/);
        expect(css).toMatch(/\.schemv\[data-state="closed"\][^}]*animation: dialog-fade-out/);
    });
});
