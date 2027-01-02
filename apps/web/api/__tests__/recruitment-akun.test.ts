/**
 * CaAs accounts through the real dispatcher: the cookie is its own (a practicum
 * cookie never passes, nor the other way round) and lives as long as the
 * account's versi. The database is a fake keyed by table.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    asisten,
    percobaanMasuk,
    praktikan,
    recAccount,
    recCandidate,
    recCommittee,
    recEdition,
    recEvent,
} from "../../src/lib/schema";
import { EVENT_SEED } from "../../src/lib/recruitment/seed";
import { createSessionCookie } from "../../src/lib/auth";
import { cekNama, cekNimOprec } from "../../src/lib/recruitment/accounts";

type Rows = Record<string, unknown[]>;
const tabelNama = new Map<unknown, string>([
    [asisten, "asisten"],
    [percobaanMasuk, "percobaan"],
    [praktikan, "praktikan"],
    [recAccount, "account"],
    [recCandidate, "candidate"],
    [recCommittee, "committee"],
    [recEdition, "edition"],
    [recEvent, "event"],
]);

let rows: Rows = {};
const tulis: { op: string; tabel: string; nilai?: unknown }[] = [];

function chain(): unknown {
    let tabel = "";
    const p: Record<string, unknown> = {};
    for (const m of ["where", "orderBy", "limit", "innerJoin", "leftJoin", "groupBy"]) p[m] = () => p;
    p.from = (t: unknown) => {
        tabel = tabelNama.get(t) ?? "";
        return p;
    };
    p.then = (ok: (v: unknown) => unknown) => ok(rows[tabel] ?? []);
    return p;
}
function tulisan(op: string, t: unknown) {
    const tabel = tabelNama.get(t) ?? "";
    const p: Record<string, unknown> = {};
    for (const m of ["where", "onConflictDoUpdate"]) p[m] = () => p;
    p.values = (nilai: unknown) => (tulis.push({ op, tabel, nilai }), p);
    p.set = (nilai: unknown) => (tulis.push({ op, tabel, nilai }), p);
    p.returning = () => p;
    p.then = (ok: (v: unknown) => unknown) => ok(rows[`${tabel}:${op}`] ?? rows[tabel] ?? []);
    return p;
}
vi.mock("../../src/lib/db", () => {
    const db = {
        select: () => chain(),
        insert: (t: unknown) => tulisan("insert", t),
        update: (t: unknown) => tulisan("update", t),
        delete: (t: unknown) => tulisan("delete", t),
        transaction: async (fn: (tx: unknown) => unknown) => fn(db),
    };
    return { getDb: () => db };
});
vi.mock("../_lib/shared/broadcast", () => ({ denganSiaran: (_r: string, h: unknown) => h }));
vi.mock("../../src/lib/auth", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    writeAudit: async () => undefined,
}));

const { default: handler } = await import("../recruitment/[aksi]");
const { buatTokenOprec, bacaTokenOprec } = await import("../_lib/recruitment/accounts");

const NIM = "102022500001";
const EDISI = { id: 1, year: 2026, title: "Open Recruitment Asisten IRIS 2026", status: "live" };
const EVENT_ROWS = EVENT_SEED.map((e, i) => ({
    ...e,
    id: i + 1,
    editionId: 1,
    updatedBy: null,
    updatedAt: new Date("2026-10-01T00:00:00Z"),
}));

async function panggil(method: "GET" | "POST", aksi: string, o: { body?: unknown; cookie?: string } = {}) {
    const res = {
        code: 200,
        statusCode: 200,
        body: undefined as unknown as Record<string, unknown>,
        headers: {} as Record<string, string>,
        status(n: number) {
            res.code = n;
            res.statusCode = n;
            return res;
        },
        json(b: Record<string, unknown>) {
            res.body = b;
            return res;
        },
        setHeader(k: string, v: string) {
            res.headers[k.toLowerCase()] = v;
        },
        end() {},
    };
    const headers: Record<string, string> = {};
    if (o.cookie) headers.cookie = o.cookie;
    await (handler as unknown as (q: never, r: never) => Promise<void>)(
        { method, query: { aksi }, body: o.body ?? {}, headers } as never,
        res as never,
    );
    return res;
}
const oprecCookie = (v = 1, nim = NIM, ed = 1) => `__Host-iris_oprec=${buatTokenOprec({ nim, nama: "Sari", v, ed })}`;

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-28T12:00:00+07:00"));
    process.env.SESSION_SECRET = "x".repeat(40);
    tulis.length = 0;
    rows = { edition: [EDISI], event: EVENT_ROWS, percobaan: [{ n: 0 }] };
});
afterEach(() => vi.useRealTimers());

describe("the checks", () => {
    it("takes a 10 or 12 digit NIM and a real name", () => {
        expect([NIM, "1103221234", "12345", 1103221234].map(cekNimOprec)).toEqual([true, true, false, false]);
        expect(cekNama("  Sari  Dewi ")).toBe("Sari Dewi");
        expect(cekNama("Muhammad Al-Fatih O'Neil")).toBe("Muhammad Al-Fatih O'Neil");
        expect(cekNama("李小龙")).toBe("李小龙");
        expect(cekNama("<b>x</b>")).toBeNull();
    });
});

describe("the cookie is its own", () => {
    it("reads back what it signed, and nothing a practicum cookie carries", () => {
        const t = buatTokenOprec({ nim: NIM, nama: "Sari", v: 2, ed: 1 });
        expect(bacaTokenOprec(t)).toMatchObject({ nim: NIM, v: 2 });
        expect(bacaTokenOprec(`${t.split(".")[0]}.AAAA`)).toBeNull();
        const praktikum = createSessionCookie({ role: "praktikan", nim: NIM, nama: "Sari" });
        expect(bacaTokenOprec(praktikum)).toBeNull();
    });
    it("is a candidate only while the account still has that versi", async () => {
        rows.account = [{ nama: "Sari", versi: 1 }];
        rows.candidate = [{ id: 7, nim: NIM, kode: "E07" }];
        const ok = await panggil("GET", "account", { cookie: oprecCookie(1) });
        expect(ok.body.account).toEqual({ nim: NIM, nama: "Sari", kode: "E07" });
        // Signed in to another edition (last year's, or the practice one)
        expect((await panggil("GET", "account", { cookie: oprecCookie(1, NIM, 2) })).body.account).toBeNull();
        rows.account = [{ nama: "Sari", versi: 2 }];
        expect((await panggil("GET", "account", { cookie: oprecCookie(1) })).body.account).toBeNull();
        rows.account = [];
        expect((await panggil("GET", "account", { cookie: oprecCookie(1) })).body.account).toBeNull();
    });
    it("a practicum cookie in the oprec slot is not a session", async () => {
        rows.account = [{ nama: "Sari", versi: 1 }];
        const praktikum = createSessionCookie({ role: "praktikan", nim: NIM, nama: "Sari" });
        const r = await panggil("GET", "me", { cookie: `__Host-iris_oprec=${praktikum}` });
        expect(r.code).toBe(401);
        expect(r.body.kode).toBe("belum_masuk_oprec");
    });
    it("goes when they sign out", async () => {
        const r = await panggil("POST", "account-signout");
        expect(r.headers["set-cookie"]).toMatch(/^__Host-iris_oprec=; .*Max-Age=0/);
    });
});

// Locks, races, rights and the database itself: rig/e2e/slices/v2-build/caas-api.mjs, scenarios kode and kunci.
describe("signing in", () => {
    it("names the field that cannot be right before it looks anything up", async () => {
        for (const [body, field] of [
            [{ nim: "abc", kode: "E07" }, "nim"],
            [{ nim: NIM }, "kode"],
            [{ nim: NIM, kode: "007" }, "kode"],
            [{ nim: NIM, kode: { a: 1 } }, "kode"],
        ] as const)
            expect((await panggil("POST", "account-signin", { body })).body).toMatchObject({
                kode: "data_salah",
                field,
            });
        expect(tulis).toHaveLength(0);
    });
    it("nobody signs up or sets a password any more", async () => {
        for (const aksi of ["account-signup", "account-password"])
            expect((await panggil("POST", aksi, { body: { nim: NIM } })).code).toBeGreaterThanOrEqual(400);
        expect(tulis).toHaveLength(0);
    });
});
