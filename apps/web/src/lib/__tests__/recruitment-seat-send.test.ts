import { afterEach, expect, it, vi } from "vitest";
import { sendAnswer } from "../../components/recruitment/exam/seatApi";

afterEach(() => vi.unstubAllGlobals());
const jawaban = { part: "logika" as const, q: 1, value: { pick: "a" }, rev: 0, tab: "tab-aaaa" };
const balas = (status: number, body: string) =>
    vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(body, { status })),
    );

it("a page that is not from the API (a Cloudflare 403) is tried again, not taken as a refusal (F2)", async () => {
    balas(403, "<html>blocked</html>");
    expect(await sendAnswer(jawaban)).toEqual({ ok: false, offline: true });
});
it("the API's own refusal keeps its reason", async () => {
    balas(400, JSON.stringify({ ok: false, kode: "data_salah" }));
    expect(await sendAnswer(jawaban)).toMatchObject({ ok: false, kode: "data_salah" });
});
it("a newer answer from another device comes back with its value and rev (F4)", async () => {
    balas(409, JSON.stringify({ ok: false, kode: "basi", value: { pick: "b" }, rev: 4 }));
    expect(await sendAnswer(jawaban)).toEqual({
        ok: false,
        kode: "basi",
        value: { pick: "b" },
        rev: 4,
    });
});
