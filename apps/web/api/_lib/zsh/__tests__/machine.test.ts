import { mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { guards, tunnelConnections } from "../machine";

const HOUR = 3_600_000;

describe("the tunnel's connections, from cloudflared's own numbers", () => {
    const answer = (byPort: Record<number, string>) =>
        vi.fn(async (url: string) => {
            const text = byPort[Number(new URL(url).port)];
            if (text === undefined) throw new Error("refused");
            return new Response(text);
        }) as unknown as typeof fetch;
    it("reads the first port that answers as cloudflared", async () => {
        const text = "# HELP x\ncloudflared_tunnel_ha_connections 4\n";
        expect(await tunnelConnections(answer({ 20241: "another program", 20242: text }))).toBe(4);
    });
    it("tells none from unknown", async () => {
        expect(await tunnelConnections(answer({ 20241: "cloudflared_tunnel_ha_connections 0\n" }))).toBe(0);
        expect(await tunnelConnections(answer({}))).toBeNull();
    });
});

describe("what the alert outside this PC asks about", () => {
    const folder = (ageHours: number | null) => {
        const d = mkdtempSync(join(tmpdir(), "iris-jaga-"));
        if (ageHours !== null) {
            const f = join(d, "iris-2027-01-01T1900Z.dump");
            writeFileSync(f, "x");
            utimesSync(f, new Date(), new Date(Date.now() - ageHours * HOUR));
        }
        return d;
    };
    it("the last backup is from the last night", async () => {
        expect((await guards(folder(10))).cadangan).toBe(true);
        expect((await guards(folder(31))).cadangan).toBe(false);
        expect((await guards(folder(null))).cadangan).toBe(false);
        expect((await guards("/tidak/ada")).cadangan).toBe(false);
    });
    it("says yes or no only, no numbers of the PC", async () => {
        expect(Object.values(await guards(folder(1))).every((v) => typeof v === "boolean")).toBe(true);
    });
});
