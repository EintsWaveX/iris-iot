import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * A live dot's pulse is a ring on its ::after, `position: absolute; inset: 0`, scaled by a transform
 * (styles/app.css). That only works if the dot itself is a positioned box: against a static dot the ring was sized to
 * the nearest positioned ancestor (the whole navbar, 1440 x 64) and scaled x3, which let the page scroll sideways.
 * (Nov 2026, found while building the layout column.)
 */

const read = (rel: string) => readFileSync(fileURLToPath(new URL(`../../${rel}`, import.meta.url)), "utf8");

const app = read("styles/app.css");

describe("live dot rings", () => {
    it("the dot is a positioned box, so the ring is sized by it and not by an ancestor", () => {
        expect(app).toMatch(/\.rec-labpc__dot::after \{\s*animation: live-ring/);
        expect(app).toMatch(/\.rec-labpc__dot \{\s*position: relative;\s*\}/);
    });
});
