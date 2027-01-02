/**
 * One WebSocket that looks after itself. A socket can die without closing (Wi-Fi changes, a sleeping
 * laptop), so every ping must be answered in time or the socket is replaced. A dropped one comes back after a
 * growing pause, and at once when the page is in view or online again.
 */

// ===== Types =====

/** live: open; putus: should be open, trying again; mati: there is no room to enter */
export type LiveStatus = "live" | "putus" | "mati";

interface LiveSocketOptions {
    /** Where to connect, or the status to rest in when there is no room. Throwing means: try again later. */
    address: (attempt: number) => Promise<{ url: string } | { rest: "putus" | "mati" }>;
    /** How long to wait, in ms, before try number `attempt` */
    pause: (attempt: number) => number;
    pingMs: number;
    onStatus: (status: LiveStatus) => void;
    /** `again`: this is a reconnection, and what was sent meanwhile is lost */
    onOpen: (again: boolean) => void;
    onFrame: (frame: unknown) => void;
}

// ===== Constants =====

const PONG_MS = 8_000;
/** The server's close code for a finished room */
const FINISHED = 4000;

// ===== Helpers =====

/** The address in a ticket answer: the relay's own, with the ticket. */
export const ticketUrl = (t: { url: string; tiket: string }) => `${t.url}?tiket=${encodeURIComponent(t.tiket)}`;

// ===== Class =====

export class LiveSocket {
    private ws: WebSocket | null = null;
    private attempt = 0;
    private openedBefore = false;
    private stopped = false;
    private retryTimer?: ReturnType<typeof setTimeout>;
    private pingTimer?: ReturnType<typeof setInterval>;
    private pongTimer?: ReturnType<typeof setTimeout>;

    constructor(private readonly options: LiveSocketOptions) {}

    // --- Public ---

    start() {
        document.addEventListener("visibilitychange", this.wake);
        window.addEventListener("online", this.wake);
        void this.connect();
    }

    stop() {
        this.stopped = true;
        document.removeEventListener("visibilitychange", this.wake);
        window.removeEventListener("online", this.wake);
        clearTimeout(this.retryTimer);
        this.release()?.close();
    }

    /** Sends one message; false when the socket is not open. */
    send(message: unknown): boolean {
        return this.write(JSON.stringify(message));
    }

    /** Back in view or online: test the socket there is, or connect without waiting. */
    wake = () => {
        if (this.stopped || document.hidden) return;
        if (this.ws) return this.ping();
        this.attempt = 0;
        void this.connect();
    };

    // --- Connecting ---

    private async connect() {
        clearTimeout(this.retryTimer);
        if (this.stopped || this.ws || document.hidden) return;
        let socket: WebSocket;
        try {
            const target = await this.options.address(this.attempt);
            if (this.stopped || this.ws) return;
            if ("rest" in target) return this.options.onStatus(target.rest);
            socket = new WebSocket(target.url);
        } catch {
            return this.retry();
        }
        this.ws = socket;
        // A socket that was given up may still report: only the current one counts.
        socket.onopen = () => this.ws === socket && this.opened();
        socket.onmessage = (e) => this.ws === socket && this.received(e.data);
        socket.onclose = (e) => this.ws === socket && this.closed(e.code);
    }

    private retry() {
        if (this.stopped || this.ws) return;
        this.options.onStatus("putus");
        clearTimeout(this.retryTimer);
        this.retryTimer = setTimeout(() => void this.connect(), this.options.pause(this.attempt++));
    }

    private release(): WebSocket | null {
        const socket = this.ws;
        this.ws = null;
        clearInterval(this.pingTimer);
        this.pongArrived();
        return socket;
    }

    // --- Socket events ---

    private opened() {
        this.attempt = 0;
        this.options.onStatus("live");
        this.options.onOpen(this.openedBefore);
        this.openedBefore = true;
        this.pingTimer = setInterval(() => this.ping(), this.options.pingMs);
    }

    private received(data: unknown) {
        this.pongArrived(); // any frame proves the socket is alive
        if (typeof data !== "string" || data === "pong") return;
        let frame: unknown;
        try {
            frame = JSON.parse(data);
        } catch {
            return;
        }
        this.options.onFrame(frame);
    }

    private closed(code: number) {
        this.release();
        if (code === FINISHED) this.options.onStatus("mati");
        else this.retry();
    }

    // --- Ping ---

    private ping() {
        if (this.pongTimer) return;
        if (this.write("ping")) this.pongTimer = setTimeout(() => this.giveUp(), PONG_MS);
    }

    private pongArrived() {
        clearTimeout(this.pongTimer);
        this.pongTimer = undefined;
    }

    /** It may never fire onclose, so it is forgotten here and a new one is tried. */
    private giveUp() {
        this.release()?.close();
        this.retry();
    }

    private write(text: string): boolean {
        if (this.ws?.readyState !== WebSocket.OPEN) return false;
        try {
            this.ws.send(text);
            return true;
        } catch {
            this.giveUp();
            return false;
        }
    }
}
