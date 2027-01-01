import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { putFile } from "../put-file";

/** Answers each PUT with the next status; 0 is a dropped connection. */
function server(...statuses: number[]) {
    const sent: string[] = [];
    vi.stubGlobal(
        "XMLHttpRequest",
        class {
            upload: { onprogress?: (e: object) => void } = {};
            status = 0;
            onload = () => {};
            onerror = () => {};
            open = (method: string, url: string) => sent.push(`${method} ${url}`);
            setRequestHeader() {}
            abort() {}
            send() {
                this.status = statuses.shift() ?? 0;
                this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 });
                queueMicrotask(() => (this.status ? this.onload() : this.onerror()));
            }
        },
    );
    return sent;
}

describe("putFile", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals()));
    const put = async (o = {}) => {
        const answer = putFile("/r2/x", new Uint8Array(4), "application/pdf", o).catch((e: Error) => e.name);
        await vi.runAllTimersAsync();
        return answer;
    };

    it("tries a dropped connection and a server fault again", async () => {
        const sent = server(0, 503, 200);
        const seen: number[][] = [];
        expect(await put({ onPercent: (p: number, attempt: number) => seen.push([p, attempt]) })).toBe(200);
        expect(sent).toHaveLength(3);
        expect(seen).toEqual([0, 1, 2].flatMap((a) => [[0, a], [50, a]])); // prettier-ignore
    });
    it("does not repeat a refusal, and gives up after its tries", async () => {
        const refused = server(413, 200);
        expect([await put(), refused.length]).toEqual([413, 1]);
        const dropped = server(0, 0, 200);
        expect([await put({ tries: 2 }), dropped.length]).toEqual([0, 2]);
    });
    it("stops between tries when aborted", async () => {
        const sent = server(0, 200);
        const stop = new AbortController();
        setTimeout(() => stop.abort(), 500);
        expect([await put({ signal: stop.signal }), sent.length]).toEqual(["AbortError", 1]);
    });
});
