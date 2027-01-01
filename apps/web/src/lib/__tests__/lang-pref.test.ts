import { afterEach, describe, expect, it, vi } from "vitest";
import { readLangPref } from "../hooks";

describe("readLangPref", () => {
    const simpan = (v: string | null, cookie = "") => {
        vi.stubGlobal("localStorage", { getItem: () => v });
        vi.stubGlobal("document", { cookie });
    };
    afterEach(() => vi.unstubAllGlobals());
    it("gives the saved choice, from the storage or the cookie", () => {
        simpan("en");
        expect(readLangPref()).toBe("en");
        simpan(null, "a=1; iris-lang=id");
        expect(readLangPref()).toBe("id");
        simpan("fr");
        expect(readLangPref()).toBeNull();
    });
    it("a language the site no longer has counts as no choice", () => {
        simpan("zh");
        expect(readLangPref()).toBeNull();
        simpan(null, "iris-lang=zh");
        expect(readLangPref()).toBeNull();
    });
});
