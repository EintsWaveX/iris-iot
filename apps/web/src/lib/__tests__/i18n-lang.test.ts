import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isLang, langOfPath, pathForLang } from "../language";
import { href, localeOf } from "../app";

describe("the site's two languages", () => {
    it("accepts Indonesian and English only", () => {
        expect(["id", "en", "zh", "cn", null].map(isLang)).toEqual([true, true, false, false, false]);
    });

    it("maps a path to the other language, keeping query and hash", () => {
        expect(pathForLang("/modules/2/live?x=1#a", "en")).toBe("/en/modules/2/live?x=1#a");
        expect(pathForLang("/en/modules/2/live?x=1#a", "id")).toBe("/modules/2/live?x=1#a");
        expect(pathForLang("/en", "id")).toBe("/");
        expect(pathForLang("/", "en")).toBe("/en/");
    });

    it("does not mistake a path that only starts with the letters for a prefix", () => {
        expect(pathForLang("/english", "en")).toBe("/en/english");
        expect(langOfPath("/english")).toBe("id");
    });

    it("reads the language from a path, and writes links and dates in it", () => {
        expect([langOfPath("/en/"), langOfPath("/servers")]).toEqual(["en", "id"]);
        expect([href("en", "/servers"), href("id", "/servers")]).toEqual(["/en/servers", "/servers"]);
        expect([localeOf("en"), localeOf("id")]).toEqual(["en-GB", "id-ID"]);
    });
});

it("no text table has an em or en dash (the copy rule)", () => {
    const src = join(__dirname, "..", "..");
    const tables = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => /trings\.ts$/.test(f));
    expect(tables.length).toBeGreaterThan(80);
    const text = (f: string) => readFileSync(join(src, f), "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
    expect(tables.filter((f) => /[\u2013\u2014]/.test(text(f)))).toEqual([]);
});
