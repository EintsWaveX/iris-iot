import { expect, it } from "vitest";
import { EVERY_MS, POINTS } from "../../../lib/health";
import { sehari } from "../Kesehatan";

const KINI = 1_800_000_000_000;
const titik = (menitLalu: number, cpu: number) => ({ t: KINI - menitLalu * 60_000, cpu, ram: 1, p95: null, errors: 0 });

it("a whole day, with a gap where the server was off", () => {
    const s = sehari([titik(20, 5), titik(1, 9)], KINI);
    expect(s.length).toBe(POINTS);
    expect(s.at(-1)!.v.cpu).toBe(9);
    expect(s.at(-2)!.v.cpu).toBeUndefined();
    expect(s.at(-5)!.v.cpu).toBe(5);
});
it("leaves out what is older than a day, or not yet", () => {
    const s = sehari([titik(25 * 60, 5), titik(-5, 7)], KINI);
    expect(s.every((x) => x.v.cpu === undefined)).toBe(true);
    expect(s[0].t).toBe(KINI - (POINTS - 1) * EVERY_MS);
});
