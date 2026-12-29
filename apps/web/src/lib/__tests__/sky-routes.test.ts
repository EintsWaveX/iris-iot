import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The painted sky is switched off on the pages that most need their frames (perf work, Nov 2026): the exam room,
 * the QR wall and attendance on a phone. Off means nothing is built, drawn or animated there. Every other
 * page, the Konsol included, moves when the reader chose Hidup (owner, 29 Dec 2026). These hold the wiring: Base's
 * `sky` prop, the views that use it, the CSS rules, and the scripts that honour it.
 */

const read = (rel: string) =>
  readFileSync(fileURLToPath(new URL(`../../${rel}`, import.meta.url)), "utf8");

describe("Base.astro", () => {
  const base = read("layouts/Base.astro");
  it("has a sky prop that defaults to on and stamps html[data-sky=off] when it is false", () => {
    expect(base).toMatch(/sky\?: boolean;/);
    expect(base).toMatch(/sky = true,/);
    expect(base).toMatch(/data-sky=\{sky \? undefined : "off"\}/);
  });
  it("gives the start script an address that changes with its content, so no browser keeps last week's", () => {
    expect(base).toMatch(/src=\{themeInit\}/);
    expect(base).toMatch(/\/theme-init\.js\?v=\$\{createHash/);
  });
});

describe("the pages that turn the sky off", () => {
  it.each([
    ["views/RecruitmentTestView.astro", "the exam room"],
    ["views/RecruitmentQrView.astro", "the QR wall"],
    ["views/RecruitmentHadirView.astro", "attendance on a phone"],
  ])("%s (%s) passes sky={false}", (file) => {
    expect(read(file)).toMatch(/<Base[\s\S]*?sky=\{false\}[\s\S]*?>/);
  });

  it("no other page turns it off: a sky off is a decision about a page that needs its frames", () => {
    const root = fileURLToPath(new URL("../../", import.meta.url));
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith(".astro") && /sky=\{false\}/.test(readFileSync(p, "utf8")))
          found.push(relative(root, p).replaceAll("\\", "/"));
      }
    };
    walk(root);
    expect(found.sort()).toEqual([
      "views/RecruitmentHadirView.astro",
      "views/RecruitmentQrView.astro",
      "views/RecruitmentTestView.astro",
    ]);
  });
});

describe("a page with no sky draws nothing", () => {
  it("scene.css hides the sky", () => {
    expect(read("styles/scene.css")).toMatch(/html\[data-sky="off"\] \.sky \{\s*display: none;/);
  });
  it("the page ground there is the theme's own, not kosmik's dark-only gradient", () => {
    expect(read("styles/scene.css")).toMatch(
      /html\[data-sky="off"\] body \{\s*background: var\(--bg\);/,
    );
  });
});

describe("the ground under every backdrop", () => {
  it("is the theme's own on every page, not kosmik's dark-only gradient", () => {
    expect(read("styles/v2/backdrop.css")).toMatch(/\nhtml body \{\s*background: var\(--bg\);/);
  });
});
