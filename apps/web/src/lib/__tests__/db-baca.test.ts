import { describe, expect, it, vi } from "vitest";
import { bacaSaja, ukurQuery } from "../db";
import { dalamLingkup } from "../lingkup-query";

describe("a request that may only read", () => {
    it.each([
        "select 1",
        " SELECT * from a",
        "begin",
        "commit",
        "with a as (select 1) select * from a",
        "/* x */ select 1",
    ])("%s runs", (s) => expect(bacaSaja(s)).toBe(true));
    it.each([
        "insert into a values (1)",
        "update a set b=1",
        "delete from a",
        "with a as (insert into b values (1) returning 1) select * from a",
        "truncate a",
        "select 1; delete from a",
        "",
    ])("%s does not", (s) => expect(bacaSaja(s)).toBe(false));

    it("a write in it answers as if no row matched, elsewhere it runs", async () => {
        const asli = vi.fn(async () => ({ rows: [1], rowCount: 1 }));
        const kolam = { query: asli as (...a: never[]) => unknown };
        ukurQuery(kolam);
        const jalan = (q: unknown) => (kolam.query as (q: unknown) => Promise<unknown>)(q);
        const s = { n: 0, ms: 0, hanyaBaca: true };
        expect(await dalamLingkup(s, () => jalan({ text: "update a set b=1" }))).toMatchObject({
            rows: [],
            rowCount: 0,
        });
        expect(asli).not.toHaveBeenCalled();
        await dalamLingkup(s, () => jalan("select 1"));
        await dalamLingkup({ n: 0, ms: 0 }, () => jalan({ text: "update a set b=1" }));
        expect(asli).toHaveBeenCalledTimes(2);
    });
});
