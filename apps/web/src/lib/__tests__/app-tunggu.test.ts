import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { aturSesiPilihan, getJson, postJson } from "../app";

/** A server that answers after `ms`, or gives up when the page aborts. */
function lambat(ms: number) {
    return vi.fn(
        (_url: string, init: RequestInit) =>
            new Promise<Response>((resolve, reject) => {
                const t = setTimeout(() => resolve(new Response('{"ok":true}', { status: 200 })), ms);
                init.signal?.addEventListener("abort", () => {
                    clearTimeout(t);
                    reject(new DOMException("aborted", "AbortError"));
                });
            }),
    );
}

describe("how long a POST waits", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it("gives up after 15 s by default", async () => {
        vi.stubGlobal("fetch", lambat(20_000));
        const r = postJson("/api/x").catch((e: unknown) => e);
        await vi.advanceTimersByTimeAsync(20_000);
        expect(await r).toBeInstanceOf(DOMException);
    });

    // A slow action may ask for longer (10-18: a 39 s read once said "Belum
    // berhasil" for a run that went through).
    it("waits longer when asked to", async () => {
        vi.stubGlobal("fetch", lambat(39_000));
        const r = postJson("/api/x", {}, 60_000);
        await vi.advanceTimersByTimeAsync(39_000);
        expect(await r).toEqual({ ok: true });
    });
});

describe("the session the Konsol has open rides along (parallel sessions)", () => {
    afterEach(() => {
        aturSesiPilihan(null);
        vi.unstubAllGlobals();
    });
    const dengar = () => {
        const f = vi.fn(async (_url: string, _init: RequestInit) => new Response('{"ok":true}'));
        vi.stubGlobal("fetch", f);
        return f;
    };
    const kepala = (f: ReturnType<typeof dengar>) => new Headers(f.mock.calls[0][1].headers).get("x-sesi");

    it("as X-Sesi on a POST and a GET once picked", async () => {
        aturSesiPilihan(11);
        const f = dengar();
        await postJson("/api/x");
        expect(kepala(f)).toBe("11");
        const g = dengar();
        await getJson("/api/x");
        expect(kepala(g)).toBe("11");
    });
    it("not at all when none is picked", async () => {
        aturSesiPilihan(null);
        const f = dengar();
        await postJson("/api/x");
        expect(kepala(f)).toBeNull();
    });
});
