import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * The layout kit (docs/design/home-anatomy.md, Nov 2026): one shared column and one section header band. Home is the
 * first user; these hold the numbers the sign-off agreed and that Home really uses them.
 */

const read = (rel: string) =>
  readFileSync(fileURLToPath(new URL(`../../${rel}`, import.meta.url)), "utf8");

describe("layout.css", () => {
  const css = read("styles/layout.css");
  it("caps the column at 1360 px with a gutter that grows from 16 to 56 px", () => {
    expect(css).toMatch(/--col: 1360px;/);
    expect(css).toMatch(/--gutter: clamp\(16px, 3\.4vw, 56px\);/);
  });
  it("has the agreed radius scale and rhythm", () => {
    expect(css).toMatch(/--r-card: 16px;/);
    expect(css).toMatch(/--r-ctl: 12px;/);
    expect(css).toMatch(/--r-pill: 999px;/);
    expect(css).toMatch(/--sec-gap: clamp\(56px, 8vw, 112px\);/);
  });
  it(".page-col is the column plus its gutters, centred", () => {
    expect(css).toMatch(
      /\.page-col \{[^}]*max-width: calc\(var\(--col\) \+ 2 \* var\(--gutter\)\)/,
    );
    expect(css).toMatch(/\.page-col \{[^}]*margin-inline: auto/);
  });
  it("is loaded for every page", () => {
    expect(read("layouts/Base.astro")).toMatch(/import "\.\.\/styles\/layout\.css";/);
  });
});

describe("Home uses the kit", () => {
  it("Beranda's main leaves the width to v2's .wrap", () => {
    expect(read("views/LandingPage.astro")).toMatch(/<main id="main" class="page-main">/);
    expect(read("views/ServersPage.astro")).toMatch(/<main id="main" class="page-main">/);
    expect(read("views/ReportsPage.astro")).toMatch(/<main id="main" class="page-main">/);
    expect(read("views/LabProfileView.astro")).toMatch(/<main id="main" class="page-main">/);
    expect(read("views/TeamView.astro")).toMatch(/<main id="main" class="page-main">/);
    expect(read("views/TotView.astro")).toMatch(/<main id="main" class="page-main">/);
    expect(read("views/KelolaTpView.astro")).toMatch(/<main id="main" class="page-main">/);
    expect(read("views/RecruitmentPanelView.astro")).toMatch(/<main id="main" class="page-main">/);
    expect(read("views/AccountView.astro")).toMatch(/<main id="main" class="page-main">/);
  });
});

describe("Praktikum views sit in the shared column", () => {
  const views: [string, RegExp][] = [
    ["components/ModuleLiveView.astro", /<main id="main" class="page-col page-main">/],
  ];
  for (const [file, re] of views)
    it(`${file} uses .page-col`, () => expect(read(file)).toMatch(re));
});

describe("page header matches the section band", () => {
  const css = read("styles/page-header.css");
  it("has the band's padding, heading size and weight, and sub width", () => {
    expect(css).toMatch(/\.page-header \{[^}]*padding: 20px 28px/);
    expect(css).toMatch(
      /\.page-header__title \{[^}]*font-weight: 700;[^}]*font-size: clamp\(1\.75rem, 1\.3rem \+ 1\.5vw, 2\.75rem\)/,
    );
    expect(css).toMatch(/\.page-header__subtitle \{[^}]*max-width: 60ch/);
    expect(css).toMatch(/\.page-header__title \{[^}]*overflow-wrap: anywhere/);
  });
});

describe("radius scale reaches the whole app", () => {
  const css = read("styles/layout.css");
  it("maps the shared kosmik radius tokens onto 16 / 12", () => {
    expect(css).toMatch(/--radius-xl: var\(--r-card\);/);
    expect(css).toMatch(/--radius-lg: var\(--r-card\);/);
    expect(css).toMatch(/--radius-md: var\(--r-ctl\);/);
  });
});

describe("Asisten console views sit in the shared column", () => {
  const views = ["GradingView"];
  for (const v of views)
    it(`views/${v}.astro uses .page-col`, () =>
      expect(read(`views/${v}.astro`)).toMatch(/<main id="main" class="page-col page-main">/));
  it("the Session page keeps the wide container until its running views are seen at 1360 px", () => {
    expect(read("views/SessionPage.astro")).toMatch(/class="page-wide page-main"/);
  });
});
