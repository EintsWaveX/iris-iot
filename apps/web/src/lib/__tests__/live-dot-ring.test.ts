import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * A live dot's pulse is a ring on its ::after, `position: absolute; inset: 0`, scaled by a transform
 * (styles/app.css). That only works if the dot itself is a positioned box: against a static dot the ring was sized to
 * the nearest positioned ancestor (the whole navbar, 1440 x 64) and scaled x3, which let the page scroll sideways.
 * (Nov 2026, found while building the layout column.)
 */

const read = (rel: string) =>
  readFileSync(fileURLToPath(new URL(`../../${rel}`, import.meta.url)), "utf8");

const app = read("styles/app.css");

/** The classes the ring rule lists */
const ringHosts = (() => {
  const m = app.match(/:is\(([^)]*)\)::after \{\s*animation: live-ring/);
  expect(m, "the live-ring rule").not.toBeNull();
  return m![1].split(",").map((s) => s.trim().replace(/^\./, ""));
})();

describe("live dot rings", () => {
  it("lists the three dots that still pulse (the v1 nav and mini bar dots left with the v2 shell)", () => {
    expect(ringHosts.sort()).toEqual(["dot--pulse", "rec-labpc__dot", "rec-oprec__dot"].sort());
  });

  it("every host is a positioned box, so the ring is sized by the dot and not by an ancestor", () => {
    const rel = app.match(/(\.dot--pulse,[^{]*) \{\s*position: relative;\s*\}/);
    expect(rel, "the shared position: relative rule").not.toBeNull();
    const positioned = rel![1].split(",").map((s) => s.trim().replace(/^\./, ""));
    for (const h of ringHosts) expect(positioned, h).toContain(h);
  });
});
