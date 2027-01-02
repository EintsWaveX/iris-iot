import { globSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("FLOWS.md names every page", () => {
    const drawn = readFileSync(new URL("../../../../../FLOWS.md", import.meta.url), "utf8");
    const pages = globSync("**/*.astro", { cwd: new URL("../../pages", import.meta.url).pathname })
        .filter((f) => !f.startsWith("en/"))
        .map((f) => `/${f.replace(/(\/?index)?\.astro$/, "")}`)
        .filter((p) => !p.includes("["));
    expect(pages.length).toBeGreaterThan(20);
    expect(pages.filter((p) => !new RegExp(`${p}(?![\\w-])`).test(drawn))).toEqual([]);
});
