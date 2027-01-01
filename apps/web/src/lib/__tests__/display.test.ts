// @vitest-environment jsdom
/**
 * The page's ground and the reader's display choices: one plain ground in the theme's colour, no background drawing and
 * no blur anywhere (owner, 31 Dec 2026), and a theme that is on <html> before the first paint.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setTheme } from "../prefs";

// vitest runs from apps/web; under jsdom import.meta.url is not a file address
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const themeInit = read("public/theme-init.js");

function themeAt(stored: string, time = "2027-01-01T12:00:00+07:00") {
    vi.useFakeTimers({ now: new Date(time) });
    localStorage.setItem("iris-theme", stored);
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {} })) as never;
    window.eval(themeInit);
    return document.documentElement.dataset.theme;
}
afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
});

describe("the theme", () => {
    it("is dark unless chosen otherwise", () => {
        expect(themeAt("")).toBe("dark");
        expect(themeAt("light")).toBe("light");
    });

    it("Matahari follows the sun over Bandung: up around 05:35, down around 18:10 in January", () => {
        expect(themeAt("matahari", "2027-01-01T04:30:00+07:00")).toBe("dark");
        expect(themeAt("matahari", "2027-01-01T06:30:00+07:00")).toBe("light");
        expect(themeAt("matahari", "2027-01-01T17:30:00+07:00")).toBe("light");
        expect(themeAt("matahari", "2027-01-01T19:30:00+07:00")).toBe("dark");
    });

    it("applies a change at once", () => {
        themeAt("dark");
        setTheme("light");
        expect(document.documentElement.dataset.theme).toBe("light");
    });

    it("comes from a script whose address changes with its content, so no browser keeps last week's", () => {
        expect(read("src/layouts/Base.astro")).toMatch(/\/theme-init\.js\?v=\$\{createHash/);
    });
});

describe("the ground", () => {
    it("is the theme's own colour, not kosmik's dark-only gradient", () => {
        expect(read("src/styles/theme.css")).toMatch(/\nhtml body \{\s*background: var\(--bg\);/);
    });

    it("no stylesheet or component blurs what is behind it: every frame would pay for it", () => {
        const blurred = (readdirSync(join(process.cwd(), "src"), { recursive: true }) as string[])
            .filter((f) => /\.(css|astro|tsx)$/.test(f))
            .filter((f) => /backdrop-filter: (?!none)|backdrop-blur/.test(read(`src/${f}`)));
        expect(blurred).toEqual([]);
    });
});
