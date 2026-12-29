import { afterEach, describe, expect, it, vi } from "vitest";
import { readLangPref } from "../hooks";

/** A saved 中文 while Mandarin is off: the server sends /zh to /en, so asking for /zh would reload for ever. */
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
  it("a saved zh is English while Mandarin is off", () => {
    simpan("zh");
    expect(readLangPref()).toBe("en");
    simpan(null, "iris-lang=zh");
    expect(readLangPref()).toBe("en");
  });
});
