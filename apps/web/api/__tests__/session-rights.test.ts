/** Whose people a session control asks for when two sessions run at once. */
import { beforeEach, describe, expect, it, vi } from "vitest";

let cookie: { nim: string; role: "asisten" | "praktikan" } | null = null;
const checked: (number | null)[] = [];

vi.mock("../../src/lib/auth", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    readSessionCookie: () => cookie,
}));
vi.mock("../../src/lib/session/sessions", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    currentSesi: async () => ({ id: 11, modul: 2 }),
    sesiModul4: async () => ({ id: 10, modul: 4 }),
}));
vi.mock("../_lib/shared/broadcast", () => ({ denganSiaran: (_r: string, h: unknown) => h }));
vi.mock("../_lib/session/control-rights", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    cekKendaliSesi: async (
        res: { status: (n: number) => { json: (b: unknown) => void } },
        _nim: string,
        id: number,
    ) => {
        checked.push(id);
        res.status(403).json({ ok: false, kode: "bukan_slotmu" });
        return false;
    },
}));

const { default: handler } = await import("../session/[aksi]");

async function post(aksi: string, body: Record<string, unknown>) {
    const res = {
        code: 200,
        body: undefined as unknown,
        status: (n: number) => ((res.code = n), res),
        json: (b: unknown) => void (res.body = b),
        setHeader: () => undefined,
    };
    await handler({ method: "POST", query: { aksi }, body, headers: {} } as never, res as never);
    return res;
}

beforeEach(() => {
    cookie = { nim: "A1", role: "asisten" };
    checked.length = 0;
});

describe("a session's own people, with a Module 4 session beside a newer one", () => {
    it("the hunt asks for the Module 4 session's people, not the newest session's", async () => {
        expect((await post("perburuan", { langkah: "mulai" })).code).toBe(403);
        expect(checked).toEqual([10]);
    });

    it("a group's note asks for the named session's people", async () => {
        expect((await post("catatan", { sesiId: 10, kelompokId: 1, catatan: "" })).code).toBe(403);
        expect(checked).toEqual([10]);
    });

    it("a control that names no session is refused before the check", async () => {
        for (const aksi of ["catatan", "cancel", "lanjutkan"])
            expect((await post(aksi, {})).body, aksi).toEqual({ ok: false, kode: "format_salah" });
        expect(checked).toEqual([]);
    });
});
