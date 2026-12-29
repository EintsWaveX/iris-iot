// @vitest-environment jsdom
/**
 * The v2 Tampilan adds Latar (the backdrop, iris-bg) and Gerak latar (its motion, iris-bg-motion), both with a default the
 * reader can change (DECISIONS 31). The v1 choices a reader already saved keep their meaning (plan Review Focus 1).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { readPrefs, setBackground, setBackgroundMotion } from "../prefs";

// vitest runs from apps/web; under jsdom import.meta.url is not a file address
const themeInit = readFileSync(join(process.cwd(), "public/theme-init.js"), "utf8");
const html = () => document.documentElement;

function boot(store: Record<string, string>) {
  localStorage.clear();
  for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v);
  for (const a of ["data-bg", "data-bg-motion"]) html().removeAttribute(a);
  window.matchMedia ??= ((q: string) => ({
    matches: false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as never;
  window.eval(themeInit);
}

describe("display prefs for the backdrop", () => {
  beforeEach(() => boot({}));

  it("default to Arus, moving, when nothing is stored", () => {
    expect(readPrefs()).toMatchObject({ background: "current", backgroundMotion: "live" });
    expect(html().dataset.bg).toBe("current");
    expect(html().dataset.bgMotion).toBe("live");
  });

  it("read a stored choice, and fall back to the default for anything unknown", () => {
    boot({ "iris-bg": "mist", "iris-bg-motion": "still" });
    expect(readPrefs()).toMatchObject({ background: "mist", backgroundMotion: "still" });
    expect([html().dataset.bg, html().dataset.bgMotion]).toEqual(["mist", "still"]);
    boot({ "iris-bg": "nonsense", "iris-bg-motion": "fast" });
    expect(readPrefs()).toMatchObject({ background: "current", backgroundMotion: "live" });
    expect([html().dataset.bg, html().dataset.bgMotion]).toEqual(["current", "live"]);
  });

  it("apply a change to the page at once", () => {
    setBackground("grid");
    setBackgroundMotion("still");
    expect(localStorage.getItem("iris-bg")).toBe("grid");
    expect([html().dataset.bg, html().dataset.bgMotion]).toEqual(["grid", "still"]);
  });

  it("leave the v1 choices a reader saved as they were", () => {
    boot({
      "iris-theme": "matahari",
      "iris-detail": "auto",
      "iris-clock": "off",
      "iris-zh-weight": "500",
    });
    expect(readPrefs()).toMatchObject({
      theme: "matahari",
      detail: "auto",
      clock: "off",
      zhWeight: "500",
    });
    boot({ "iris-theme": "system" });
    expect(readPrefs().theme).toBe("system");
  });
});
