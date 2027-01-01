import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnswerSaver, isAnswered, type SaveResult, type SaverStorage } from "../recruitment/seat-answers";

describe("isAnswered", () => {
    it("is false for null and for values with nothing picked", () => {
        expect(isAnswered(null)).toBe(false);
        expect(isAnswered({ pick: null })).toBe(false);
        expect(isAnswered({ picks: [] })).toBe(false);
        expect(isAnswered({ picks: { 3: null } })).toBe(false);
        expect(isAnswered({ pairs: { a: null, b: null } })).toBe(false);
        expect(isAnswered({ blanks: { 1: "  ", 2: "" } })).toBe(false);
    });
    it("is true when any part is set", () => {
        expect(isAnswered({ pick: "ab12cd" })).toBe(true);
        expect(isAnswered({ picks: [4] })).toBe(true);
        expect(isAnswered({ picks: ["x"] })).toBe(true);
        expect(isAnswered({ picks: { 3: "id" } })).toBe(true);
        expect(isAnswered({ order: ["a", "b"] })).toBe(true);
        expect(isAnswered({ pairs: { a: "r1", b: null } })).toBe(true);
        expect(isAnswered({ blanks: { 1: "OUTPUT" } })).toBe(true);
    });
});

function memory(): SaverStorage & { data: Map<string, string> } {
    const data = new Map<string, string>();
    return {
        data,
        getItem: (k) => data.get(k) ?? null,
        setItem: (k, v) => void data.set(k, v),
        removeItem: (k) => void data.delete(k),
    };
}

describe("AnswerSaver", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const make = (send: (b: unknown) => Promise<SaveResult>, storage = memory(), rev: Record<number, number> = {}) => {
        const states: string[] = [];
        const saver = new AnswerSaver({
            seat: 7,
            part: "logika",
            tab: "tabA",
            send: send as never,
            storage,
            revs: rev,
            onState: (s) => states.push(s),
        });
        return { saver, storage, states };
    };

    it("sends only the last value after the debounce, with the rev it last saw", async () => {
        const send = vi.fn(async () => ({ ok: true as const, rev: 4, at: 1 }));
        const { saver } = make(send, memory(), { 11: 3 });
        saver.set(11, { pick: "a" });
        saver.set(11, { pick: "b" });
        await vi.advanceTimersByTimeAsync(500);
        expect(send).toHaveBeenCalledTimes(1);
        expect(send).toHaveBeenCalledWith({
            part: "logika",
            q: 11,
            value: { pick: "b" },
            rev: 3,
            tab: "tabA",
        });
    });

    it("goes saving, then saved, and takes the rev the server gave", async () => {
        const send = vi.fn(async () => ({ ok: true as const, rev: 9, at: 1 }));
        const { saver, states } = make(send);
        saver.set(1, { pick: "a" });
        expect(states.at(-1)).toBe("ing");
        await vi.advanceTimersByTimeAsync(500);
        expect(states.at(-1)).toBe("ok");
        saver.set(1, { pick: "b" });
        await vi.advanceTimersByTimeAsync(500);
        expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ rev: 9 }));
    });

    it("keeps an unsent answer in storage and retries until the server takes it", async () => {
        let up = false;
        const send = vi.fn(async (): Promise<SaveResult> =>
            up ? { ok: true, rev: 1, at: 1 } : { ok: false, offline: true },
        );
        const { saver, storage, states } = make(send);
        saver.set(5, { picks: [2] });
        await vi.advanceTimersByTimeAsync(500);
        expect(states.at(-1)).toBe("wait");
        expect([...storage.data.keys()][0]).toContain("7:logika");
        up = true;
        await vi.advanceTimersByTimeAsync(20_000);
        expect(states.at(-1)).toBe("ok");
        expect(storage.data.size).toBe(0);
    });

    it("a fresh saver sends what an old page left in storage", async () => {
        const storage = memory();
        const down = vi.fn(async (): Promise<SaveResult> => ({ ok: false, offline: true }));
        const a = make(down, storage);
        a.saver.set(5, { picks: [2] });
        await vi.advanceTimersByTimeAsync(500);
        a.saver.dispose();
        const up = vi.fn(async (): Promise<SaveResult> => ({ ok: true, rev: 1, at: 1 }));
        const b = make(up, storage);
        const back = b.saver.resume();
        // The page gets the restored answers back so it can show what it is about to send
        expect(back).toEqual({ 5: { picks: [2] } });
        await vi.advanceTimersByTimeAsync(500);
        expect(up).toHaveBeenCalledWith(expect.objectContaining({ q: 5, value: { picks: [2] } }));
    });

    it("a refusal that is not about time does not claim the time is over", async () => {
        const send = vi.fn(async (): Promise<SaveResult> => ({ ok: false, kode: "jawaban_dikunci" }));
        const onRefused = vi.fn();
        const states: string[] = [];
        const saver = new AnswerSaver({
            seat: 7,
            part: "logika",
            tab: "t1",
            send,
            storage: memory(),
            revs: {},
            onState: (s) => states.push(s),
            onRefused,
        });
        saver.set(5, { pick: "x" });
        await vi.advanceTimersByTimeAsync(500);
        expect(onRefused).toHaveBeenCalledWith("jawaban_dikunci");
        expect(states.at(-1)).toBe("ok");
    });

    it("drops a refused answer (time is over) instead of retrying, and says so", async () => {
        const send = vi.fn(async (): Promise<SaveResult> => ({ ok: false, kode: "waktu_habis" }));
        const { saver, storage, states } = make(send);
        saver.set(5, { pick: "x" });
        await vi.advanceTimersByTimeAsync(500);
        await vi.advanceTimersByTimeAsync(60_000);
        expect(send).toHaveBeenCalledTimes(1);
        expect(storage.data.size).toBe(0);
        expect(states.at(-1)).toBe("closed");
    });

    it.each(["bagian_ditahan", "belum_masuk_oprec", "tidak_ada_edisi", "belum_masuk"])(
        "keeps an answer refused with %s, says so, and sends it once it is taken (F1, F2)",
        async (kode) => {
            let boleh = false;
            const send = vi.fn(async (): Promise<SaveResult> =>
                boleh ? { ok: true, rev: 1, at: 1 } : { ok: false, kode },
            );
            const { saver, storage, states } = make(send);
            saver.set(5, { pick: "x" });
            await vi.advanceTimersByTimeAsync(500);
            expect(storage.data.get("iris-rec-ans:7:logika")).toContain('"pick":"x"');
            expect(states.at(-1)).toBe("wait");
            expect(await saver.flush()).toBe(false);
            expect(saver.sisa).toBe(1);
            boleh = true;
            await vi.advanceTimersByTimeAsync(20_000);
            expect(storage.data.size).toBe(0);
            expect(states.at(-1)).toBe("ok");
            expect(saver.sisa).toBe(0);
        },
    );

    it("takes the newer answer another device left, instead of sending its own again (F4)", async () => {
        const send = vi.fn(async (): Promise<SaveResult> => ({
            ok: false,
            kode: "basi",
            value: { pick: "baru" },
            rev: 4,
        }));
        const onBasi = vi.fn();
        const revs: Record<number, number> = { 5: 1 };
        const saver = new AnswerSaver({
            seat: 7,
            part: "logika",
            tab: "tabA",
            send,
            storage: memory(),
            revs,
            onState: () => {},
            onBasi,
        });
        saver.set(5, { pick: "lama" });
        await vi.advanceTimersByTimeAsync(60_000);
        expect(send).toHaveBeenCalledTimes(1);
        expect(onBasi).toHaveBeenCalledWith(5, { pick: "baru" });
        expect(revs[5]).toBe(4);
    });

    it("also when a key was pressed while the older answer was on its way: blanks of the other device are not erased", async () => {
        const send = vi.fn(async (): Promise<SaveResult> => {
            await new Promise((r) => setTimeout(r, 80));
            return { ok: false, kode: "basi", value: { blanks: { 1: "int", 2: "x" } }, rev: 4 };
        });
        const onBasi = vi.fn();
        const saver = new AnswerSaver({
            seat: 7,
            part: "fitb",
            tab: "tabA",
            send,
            storage: memory(),
            revs: { 5: 1 },
            onState: () => {},
            onBasi,
        });
        saver.set(5, { blanks: { 1: "i" } });
        await vi.advanceTimersByTimeAsync(440);
        saver.set(5, { blanks: { 1: "in" } });
        await vi.advanceTimersByTimeAsync(60_000);
        expect(send).toHaveBeenCalledTimes(1);
        expect(onBasi).toHaveBeenCalledWith(5, { blanks: { 1: "int", 2: "x" } });
        expect(saver.sisa).toBe(0);
    });

    it("a reloaded page sends the rev the answer was typed on, not the newest one (F4)", async () => {
        const storage = memory();
        const mati = make(async () => ({ ok: false, offline: true }), storage, { 5: 1 });
        mati.saver.set(5, { pick: "lama" });
        await vi.advanceTimersByTimeAsync(500);
        mati.saver.dispose();
        const send = vi.fn(async (_b: unknown): Promise<SaveResult> => ({ ok: true, rev: 5, at: 1 }));
        make(send, storage, { 5: 4 }).saver.resume();
        await vi.advanceTimersByTimeAsync(500);
        expect(send.mock.calls[0][0]).toMatchObject({ q: 5, rev: 1 });
    });

    it("passes the other-tab warning on", async () => {
        const send = vi.fn(async (): Promise<SaveResult> => ({
            ok: true,
            rev: 2,
            at: 1,
            warn: "tab_lain",
        }));
        const warned = vi.fn();
        const saver = new AnswerSaver({
            seat: 1,
            part: "fitb",
            tab: "t",
            send: send as never,
            storage: memory(),
            revs: {},
            onState: () => {},
            onWarn: warned,
        });
        saver.set(2, { blanks: { 1: "x" } });
        await vi.advanceTimersByTimeAsync(500);
        expect(warned).toHaveBeenCalledWith("tab_lain");
    });

    it("flush sends at once, for the instant a seat's time ends", async () => {
        const send = vi.fn(async () => ({ ok: true as const, rev: 1, at: 1 }));
        const { saver } = make(send);
        saver.set(3, { pick: "z" });
        await saver.flush();
        expect(send).toHaveBeenCalledTimes(1);
    });

    describe("flush before a hand-in", () => {
        it("waits for a save in flight and re-sends the newer value of that question", async () => {
            const gate: (() => void)[] = [];
            const sent: unknown[] = [];
            const send = vi.fn(async (b: { q: number; value: unknown }) => {
                sent.push(b.value);
                await new Promise<void>((ok) => gate.push(ok));
                return { ok: true as const, rev: sent.length, at: 1 };
            });
            const { saver } = make(send as never);
            saver.set(5, { pick: "a" });
            await vi.advanceTimersByTimeAsync(500);
            expect(sent).toEqual([{ pick: "a" }]);
            // The candidate changes the answer while the first save is still in flight.
            saver.set(5, { pick: "b" });
            let clean: boolean | null = null;
            const flushing = saver.flush().then((c) => (clean = c));
            await vi.advanceTimersByTimeAsync(0);
            expect(clean).toBe(null);
            gate.shift()!();
            await vi.advanceTimersByTimeAsync(0);
            // Only after the first save returned does the newest value go out.
            expect(sent).toEqual([{ pick: "a" }, { pick: "b" }]);
            gate.shift()!();
            await flushing;
            expect(clean).toBe(true);
        });

        it("sends the newest value of a question changed while another was in flight", async () => {
            const gate: (() => void)[] = [];
            const sent: { q: number; value: unknown }[] = [];
            const send = vi.fn(async (b: { q: number; value: unknown }) => {
                sent.push({ q: b.q, value: b.value });
                await new Promise<void>((ok) => gate.push(ok));
                return { ok: true as const, rev: sent.length, at: 1 };
            });
            const { saver } = make(send as never);
            saver.set(1, { pick: "a" });
            saver.set(2, { pick: "x" });
            await vi.advanceTimersByTimeAsync(500);
            saver.set(2, { pick: "y" });
            gate.shift()!();
            await vi.advanceTimersByTimeAsync(0);
            expect(sent.find((x) => x.q === 2)?.value).toEqual({ pick: "y" });
            const flushing = saver.flush();
            for (let i = 0; i < 6; i++) {
                await vi.advanceTimersByTimeAsync(0);
                gate.splice(0).forEach((g) => g());
            }
            expect(await flushing).toBe(true);
            expect(sent.filter((x) => x.q === 2).at(-1)?.value).toEqual({ pick: "y" });
        });

        it("says no while a dirty answer could not be sent (offline)", async () => {
            const send = vi.fn(async () => ({ ok: false as const, offline: true as const }));
            const { saver } = make(send);
            saver.set(3, { pick: "z" });
            expect(await saver.flush()).toBe(false);
            saver.dispose();
        });

        it("says yes when nothing is dirty, and when the server refused (time is over)", async () => {
            const ok = vi.fn(async () => ({ ok: true as const, rev: 1, at: 1 }));
            expect(await make(ok).saver.flush()).toBe(true);
            const closed = vi.fn(async () => ({ ok: false as const, kode: "waktu_habis" }));
            const { saver } = make(closed);
            saver.set(3, { pick: "z" });
            expect(await saver.flush()).toBe(true);
        });
    });
});
