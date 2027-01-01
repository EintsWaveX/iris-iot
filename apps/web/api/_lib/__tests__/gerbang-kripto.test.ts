import { createECDH, createCipheriv, hkdfSync, randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
    bacaCookieMasuk,
    bacaTiket,
    buatCookieMasuk,
    buatTiket,
    buka,
    bukaLogin,
    INFO_LOGIN,
    kunciGiliran,
    kunciLogin,
    segel,
} from "../gerbang-kripto";

const T = 1_800_000_000_000;
beforeAll(() => void (process.env.SESSION_SECRET = "x".repeat(40)));

/** What the gate's sign-in page does in the browser (server/gerbang/masuk.js). */
function segelLogin(pub: string, isi: unknown) {
    const p = Buffer.from(pub, "base64url");
    const e = createECDH("prime256v1");
    const epk = e.generateKeys();
    const k = Buffer.from(hkdfSync("sha256", e.computeSecret(p), Buffer.concat([p, epk]), INFO_LOGIN, 32));
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", k, iv);
    const ct = Buffer.concat([c.update(JSON.stringify(isi)), c.final(), c.getAuthTag()]);
    return {
        epk: epk.toString("base64url"),
        iv: iv.toString("base64url"),
        isi: ct.toString("base64url"),
    };
}

describe("what a turn's key protects", () => {
    const a = kunciGiliran();
    const b = kunciGiliran();

    it("opens only with the same turn, purpose and name", () => {
        const s = segel(a, "cookie", "laravel_session", "rahasia");
        expect(s).not.toContain("rahasia");
        expect(buka(a, "cookie", "laravel_session", s)).toBe("rahasia");
        expect(buka(b, "cookie", "laravel_session", s)).toBeNull();
        expect(buka(a, "login", "laravel_session", s)).toBeNull();
        expect(buka(a, "cookie", "XSRF-TOKEN", s)).toBeNull();
        expect(buka(a, "cookie", "laravel_session", `${s.slice(0, -2)}AA`)).toBeNull();
        expect(buka(a, "cookie", "laravel_session", "")).toBeNull();
    });
    it("needs the server's secret as well as the row", () => {
        const s = segel(a, "cookie", "n", "v");
        process.env.SESSION_SECRET = "y".repeat(40);
        expect(buka(a, "cookie", "n", s)).toBeNull();
        process.env.SESSION_SECRET = "x".repeat(40);
        expect(buka(a, "cookie", "n", s)).toBe("v");
    });
    it("gives a ticket for this turn, for a minute", () => {
        const t = buatTiket({ id: 7, kunci: a }, T);
        expect(bacaTiket(t, { id: 7, kunci: a }, T + 59_000)).toMatchObject({ exp: T / 1000 + 60 });
        expect(bacaTiket(t, { id: 7, kunci: a }, T + 61_000)).toBeNull();
        expect(bacaTiket(t, { id: 7, kunci: b }, T)).toBeNull();
        expect(bacaTiket(t, { id: 8, kunci: a }, T)).toBeNull();
        expect(bacaTiket(t.replace(/^7/, "8"), { id: 8, kunci: a }, T)).toBeNull();
        expect(bacaTiket(undefined, { id: 7, kunci: a }, T)).toBeNull();
    });
    it("a ticket is no cookie and a cookie is no ticket", () => {
        const c = buatCookieMasuk({ id: 7, kunci: a }, "en");
        expect(bacaCookieMasuk(c, { id: 7, kunci: a })).toBe("en");
        expect(bacaCookieMasuk(c, { id: 7, kunci: b })).toBeNull();
        expect(bacaCookieMasuk(c.replace("en", "zh"), { id: 7, kunci: a })).toBeNull();
        expect(bacaCookieMasuk(buatTiket({ id: 7, kunci: a }, T), { id: 7, kunci: a })).toBeNull();
        expect(bacaTiket(c, { id: 7, kunci: a }, T)).toBeNull();
    });
});

describe("the SeeLabs password on its way", () => {
    const a = kunciGiliran();
    it("opens for the page it was made for, for two hours", () => {
        const k = kunciLogin(a, T);
        expect(JSON.stringify(k)).not.toMatch(/priv/i);
        const m = {
            ...segelLogin(k.pub, { nim: "102022400001", sandi: "pässword 1" }),
            segel: k.segel,
        };
        expect(bukaLogin(a, m, T + 1000)).toMatchObject({ nim: "102022400001", sandi: "pässword 1" });
        expect(bukaLogin(a, m, T + 121 * 60_000)).toBeNull();
        expect(bukaLogin(kunciGiliran(), m, T)).toBeNull();
    });
    it("refuses anything else without throwing", () => {
        const k = kunciLogin(a, T);
        const baik = { ...segelLogin(k.pub, { nim: "1", sandi: "2" }), segel: k.segel };
        for (const m of [
            null,
            {},
            { ...baik, epk: "AAAA" },
            { ...baik, iv: "" },
            { ...baik, isi: "AAAA" },
            { ...baik, segel: kunciLogin(a, T).segel },
            { ...segelLogin(k.pub, { nim: 1, sandi: "" }), segel: k.segel },
            { ...segelLogin(k.pub, { nim: "1", sandi: "x".repeat(500) }), segel: k.segel },
        ])
            expect(bukaLogin(a, m, T)).toBeNull();
    });
});
