import { describe, expect, it } from "vitest";
import { bacaTautan, buatTautan } from "../accounts";

process.env.SESSION_SECRET = "x".repeat(40);
const T = 1_800_000_000_000;
describe("the link that sets a new password", () => {
    it("works for the password it was made for", () => {
        const t = bacaTautan(buatTautan("1101", "a2id$lama", T), T)!;
        expect(t.nim).toBe("1101");
        expect(t.cocok("a2id$lama")).toBe(true);
    });
    it("dies with it: used once, or changed another way", () =>
        expect(bacaTautan(buatTautan("1101", "a2id$lama", T), T)!.cocok("a2id$baru")).toBe(false));
    it("an account still on its first password", () => {
        const t = bacaTautan(buatTautan("1101", null, T), T)!;
        expect([t.cocok(null), t.cocok("a2id$x")]).toEqual([true, false]);
    });
    it("30 minutes", () => {
        const t = buatTautan("1101", null, T);
        expect(bacaTautan(t, T + 1_799_000)).not.toBeNull();
        expect(bacaTautan(t, T + 1_800_000)).toBeNull();
    });
    it.each([undefined, null, 5, "", "a", "a.b", {}, "x".repeat(500)])("refuses %j", (x) =>
        expect(bacaTautan(x)).toBeNull(),
    );
    it("refuses another person's name under the same signature", () => {
        const [, tanda] = buatTautan("1101", null, T).split(".");
        const isi = buatTautan("2202", null, T).split(".")[0];
        expect(bacaTautan(`${isi}.${tanda}`, T)).toBeNull();
    });
});
