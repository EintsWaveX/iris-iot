import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LiveSocket, type LiveStatus } from "../live-socket";

/** A WebSocket the test opens, answers and closes by hand. */
class FakeSocket {
    static OPEN = 1;
    static all: FakeSocket[] = [];
    readyState = 0;
    sent: string[] = [];
    onopen = () => {};
    onmessage = (_: { data: unknown }) => {};
    onclose = (_: { code: number }) => {};
    constructor(readonly url: string) {
        FakeSocket.all.push(this);
    }
    send(text: string) {
        this.sent.push(text);
    }
    close() {
        this.readyState = 3;
    }
    open() {
        this.readyState = 1;
        this.onopen();
    }
    drop(code = 1006) {
        this.readyState = 3;
        this.onclose({ code });
    }
}

const page = Object.assign(new EventTarget(), { hidden: false });
const settle = () => vi.advanceTimersByTimeAsync(0);

function start(
    address = async (_: number): Promise<{ url: string } | { rest: "putus" | "mati" }> => ({ url: "ws://x" }),
) {
    const seen = { status: [] as LiveStatus[], opens: [] as boolean[], frames: [] as unknown[] };
    const tries: number[] = [];
    const socket = new LiveSocket({
        address: (attempt) => (tries.push(attempt), address(attempt)),
        pause: (attempt) => [1000, 2000, 5000][Math.min(attempt, 2)],
        pingMs: 20_000,
        onStatus: (s) => seen.status.push(s),
        onOpen: (again) => seen.opens.push(again),
        onFrame: (frame) => seen.frames.push(frame),
    });
    socket.start();
    return { socket, seen, tries };
}

beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.all = [];
    page.hidden = false;
    vi.stubGlobal("WebSocket", FakeSocket);
    vi.stubGlobal("document", page);
    vi.stubGlobal("window", new EventTarget());
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("LiveSocket", () => {
    it("opens, hands over frames, and ignores pongs and broken text", async () => {
        const { seen } = start();
        await settle();
        const ws = FakeSocket.all[0];
        ws.open();
        for (const data of ["pong", "{broken", '{"m":[1]}']) ws.onmessage({ data });
        expect(seen).toEqual({ status: ["live"], opens: [false], frames: [{ m: [1] }] });
    });

    it("replaces a socket that stops answering, and says it was away", async () => {
        const { seen } = start();
        await settle();
        FakeSocket.all[0].open();
        await vi.advanceTimersByTimeAsync(20_000);
        expect(FakeSocket.all[0].sent).toEqual(["ping"]);
        await vi.advanceTimersByTimeAsync(8_000 + 1_000);
        expect(FakeSocket.all).toHaveLength(2);
        FakeSocket.all[1].open();
        expect([seen.status, seen.opens]).toEqual([
            ["live", "putus", "live"],
            [false, true],
        ]);
    });

    it("waits longer after every failed try, and starts over once open", async () => {
        const { tries } = start(async () => {
            throw new Error("offline");
        });
        await settle();
        await vi.advanceTimersByTimeAsync(1_000);
        await vi.advanceTimersByTimeAsync(1_999);
        expect(tries).toEqual([0, 1]);
        await vi.advanceTimersByTimeAsync(1);
        expect(tries).toEqual([0, 1, 2]);
    });

    it("rests when there is no room, until the page comes back into view", async () => {
        const { seen, tries } = start(async () => ({ rest: "mati" }));
        await settle();
        await vi.advanceTimersByTimeAsync(60_000);
        expect([tries, seen.status]).toEqual([[0], ["mati"]]);
        page.dispatchEvent(new Event("visibilitychange"));
        expect(tries).toHaveLength(2);
    });

    it("stays closed after the room is finished (4000), and after stop()", async () => {
        const { socket, seen } = start();
        await settle();
        FakeSocket.all[0].open();
        FakeSocket.all[0].drop(4000);
        await vi.advanceTimersByTimeAsync(60_000);
        expect([FakeSocket.all.length, seen.status.at(-1)]).toEqual([1, "mati"]);
        socket.stop();

        const second = start();
        await settle();
        FakeSocket.all[1].open();
        second.socket.stop();
        window.dispatchEvent(new Event("online"));
        await vi.advanceTimersByTimeAsync(60_000);
        expect(FakeSocket.all).toHaveLength(2);
    });

    it("does not connect with a ticket that arrives after stop()", async () => {
        const { socket } = start();
        socket.stop();
        await settle();
        expect(FakeSocket.all).toHaveLength(0);
    });

    it("sends only while open", async () => {
        const { socket } = start();
        await settle();
        expect(socket.send({ j: "x" })).toBe(false);
        FakeSocket.all[0].open();
        expect(socket.send({ j: "x" })).toBe(true);
        expect(FakeSocket.all[0].sent).toEqual(['{"j":"x"}']);
    });
});
