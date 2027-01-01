// Where a person goes after signing in: the page they came from, and never another site.
import { describe, expect, it } from "vitest";
import { tujuanMasuk } from "../signin";

describe("tujuanMasuk", () => {
    it("never leaves the site, whatever the address was written like", () => {
        for (const jahat of [
            "//evil.example/x",
            "/en//evil.example/x",
            "/zh//evil.example/x",
            "/\\evil.example/x",
            "/en/\\evil.example/x",
            "/\t/evil.example/x",
            "https://evil.example/x",
            "javascript:alert(1)",
            "evil.example",
        ])
            for (const lang of ["id", "en"] as const) {
                const ke = tujuanMasuk(jahat, "praktikan", lang);
                expect(new URL(ke, "https://iris.example").origin, `${jahat} in ${lang}`).toBe("https://iris.example");
            }
        expect(tujuanMasuk("/en//evil.example/x", "asisten", "id")).toBe("/session");
    });

    it("goes back to the page they came from, in their language", () => {
        expect(tujuanMasuk("/modules/3?step=kode#blank-2", "praktikan", "id")).toBe("/modules/3?step=kode#blank-2");
        expect(tujuanMasuk("/en/modules/3?step=kode", "praktikan", "id")).toBe("/modules/3?step=kode");
        expect(tujuanMasuk("/schedule", "asisten", "en")).toBe("/en/schedule");
        expect(tujuanMasuk("/", "praktikan", "en")).toBe("/en/");
    });

    it("falls back to the role's own page without an address, or when it is the sign-in page itself", () => {
        expect(tujuanMasuk(null, "asisten", "id")).toBe("/session");
        expect(tujuanMasuk("", "praktikan", "en")).toBe("/en/dashboard");
        expect(tujuanMasuk("/login?next=/x", "praktikan", "id")).toBe("/dashboard");
        expect(tujuanMasuk("/en/login", "asisten", "id")).toBe("/session");
    });

    it("brings a CaAs back to the recruitment side, and nowhere else", () => {
        expect(tujuanMasuk(null, "caas", "en")).toBe("/en/recruitment");
        expect(tujuanMasuk("/recruitment/hadir?t=1.2.3", "caas", "id")).toBe("/recruitment/hadir?t=1.2.3");
        for (const x of ["/modules/3", "/recruitmentx", "//evil.example/recruitment", "/schedule?x=/recruitment"])
            expect(tujuanMasuk(x, "caas", "id")).toBe("/recruitment");
    });
});
