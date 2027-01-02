import { afterEach, describe, expect, it, vi } from "vitest";
import { alamatJaringan, clientIp, type ApiRequest } from "../shared/http.js";

const req = (headers: Record<string, string>) =>
    ({ headers, socket: { remoteAddress: "10.0.0.9" } }) as unknown as ApiRequest;
const spoof = { "x-vercel-forwarded-for": "203.0.113.5", "x-forwarded-for": "1.2.3.4" };

describe("clientIp", () => {
    afterEach(() => vi.unstubAllEnvs());

    it("behind the tunnel, takes Cloudflare's address over any header the caller wrote", () => {
        vi.stubEnv("IRIS_PERCAYA_CF", "1");
        expect(clientIp(req({ ...spoof, "cf-connecting-ip": " 198.51.100.7 " }))).toBe("198.51.100.7");
    });

    it("never trusts x-forwarded-for or the old Vercel header", () => {
        vi.stubEnv("IRIS_PERCAYA_CF", "1");
        expect(clientIp(req(spoof))).toBe("10.0.0.9");
    });

    it("ignores cf-connecting-ip when the deploy is not behind the tunnel", () => {
        vi.stubEnv("IRIS_PERCAYA_CF", "");
        expect(clientIp(req({ "cf-connecting-ip": "198.51.100.7" }))).toBe("10.0.0.9");
        expect(clientIp({ headers: {} } as unknown as ApiRequest)).toBe("unknown");
    });
});

describe("alamatJaringan", () => {
    it("counts a whole /64 as one address, and IPv4 as itself", () => {
        const satu = alamatJaringan("2001:db8:1:2:aaaa::1");
        expect(alamatJaringan("2001:0db8:0001:0002:bbbb:cccc:dddd:eeee")).toBe(satu);
        expect(alamatJaringan("2001:db8:1:3::1")).not.toBe(satu);
        expect(alamatJaringan("2001:db8::1")).toBe(alamatJaringan("2001:db8:0:0:9::"));
        expect(alamatJaringan("198.51.100.7")).toBe("198.51.100.7");
        expect(alamatJaringan("::ffff:198.51.100.7")).toBe("198.51.100.7");
        expect(alamatJaringan("unknown")).toBe("unknown");
    });
});
