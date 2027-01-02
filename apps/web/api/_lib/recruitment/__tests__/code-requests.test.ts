/** Deciding a code request, through the real handler. The database is a fake keyed by table; changing a code is only counted. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { asisten, codeRequest, recAcceptance, recEdition } from "../../../../src/lib/schema";

const rows = new Map<unknown, unknown[]>();
const writes: { table: unknown; value: unknown }[] = [];
const changeCode = vi.fn(async () => "AAA");

/** Any query on a table gives all its rows; what is written is kept. */
function query(table?: unknown): unknown {
    const p: Record<string, unknown> = {};
    for (const m of ["where", "orderBy", "limit", "innerJoin", "leftJoin", "for", "onConflictDoUpdate"]) p[m] = () => p;
    p.from = (t: unknown) => query(t);
    p.values = (value: unknown) => (writes.push({ table, value }), p);
    p.then = (ok: (v: unknown) => unknown) => ok(rows.get(table) ?? []);
    return p;
}
vi.mock("../../../../src/lib/db.js", () => {
    const db = {
        ...{ select: () => query(), insert: query, execute: async () => [] },
        transaction: async (f: (tx: unknown) => unknown) => f(db),
    };
    return { getDb: () => db };
});
vi.mock("../rights.js", async (real) => ({
    ...(await real<object>()),
    muatPelaku: async () => ({ hak: { accept: true } }),
}));
vi.mock("../../team/assistant-code.js", async (real) => ({ ...(await real<object>()), changeCode }));

const { CODE_POST } = await import("../code-requests");

async function decide(body: object, caller = "9") {
    const res = {
        code: 0,
        body: {} as { kode?: string },
        status: (n: number) => ((res.code = n), res),
        json: (b: object) => ((res.body = b), res),
    };
    await CODE_POST["code-decide"]({ body } as never, res as never, { nim: caller } as never);
    return [res.code, res.body.kode];
}
const target = (badges: string[] = [], tier = "asisten") =>
    rows.set(asisten, [{ nim: "1", kode: "AAA", status: "aktif", badges, tier }]);
const asked = (wanted: string) => rows.set(codeRequest, [{ wanted }]);

beforeEach(() => {
    rows.clear();
    writes.length = 0;
    changeCode.mockClear();
    rows.set(recEdition, [{ id: 1, status: "live" }]);
    rows.set(recAcceptance, []);
});

describe("code-decide", () => {
    it("gives a Pencipta nothing they did not ask for", async () => {
        target(["pencipta"]);
        expect(await decide({ nim: "1", dari: "AAA", wanted: [], code: "ZED" })).toEqual([403, "tanpa_hak"]);
        asked("ZOE,ZAK");
        expect(await decide({ nim: "1", dari: "AAA", wanted: ["ZOE", "ZAK"], code: "ZED" })).toEqual([
            403,
            "tanpa_hak",
        ]);
        expect(changeCode).not.toHaveBeenCalled();
        expect(writes).toEqual([]);
        expect((await decide({ nim: "1", dari: "AAA", wanted: ["ZOE", "ZAK"], code: "ZAK" }))[0]).toBe(200);
    });
    it("lets nobody decide on their own code: not give, set or refuse", async () => {
        target(["pencipta"], "admin");
        asked("ZOE");
        const mine = { nim: "1", dari: "AAA", wanted: ["ZOE"] };
        for (const answer of [{ code: "ZOE" }, { code: "ZED" }, { reason: "no" }])
            expect(await decide({ ...mine, ...answer }, "1")).toEqual([403, "kode_sendiri"]);
        expect(writes).toEqual([]);
    });
    it("sets a fixed code for anybody else, an Admin too, and says it was not one they asked for", async () => {
        target([], "admin");
        asked("ZOE");
        expect((await decide({ nim: "1", dari: "AAA", wanted: ["ZOE"], code: "ZED" }))[0]).toBe(200);
        expect(writes.map((w) => (w.value as { aksi?: string }).aksi)).toContain("rec_kode_tetap");
    });
    it("decides only on what the page showed: the wishes, and the code they have", async () => {
        target();
        asked("ZOE");
        expect(await decide({ nim: "1", dari: "AAA", wanted: ["ZAK"], code: "ZAK" })).toEqual([409, "berubah"]);
        expect(await decide({ nim: "1", dari: "AAA", wanted: [], code: "ZED" })).toEqual([409, "berubah"]);
        // Somebody else set a code for them first.
        rows.delete(codeRequest);
        expect(await decide({ nim: "1", dari: "BBB", wanted: [], code: "ZED" })).toEqual([409, "berubah"]);
        // Answered by somebody else meanwhile: there is nothing left to refuse.
        expect(await decide({ nim: "1", dari: "AAA", wanted: ["ZOE"], reason: "Mirip" })).toEqual([409, "berubah"]);
        expect(changeCode).not.toHaveBeenCalled();
    });
    it("gives no code that somebody here already has", async () => {
        target();
        asked("AAA");
        expect(await decide({ nim: "1", dari: "AAA", wanted: ["AAA"], code: "AAA" })).toEqual([409, "kode_bermasalah"]);
    });
});
