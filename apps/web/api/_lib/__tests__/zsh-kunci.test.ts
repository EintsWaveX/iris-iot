import { createSign, generateKeyPairSync, type KeyObject } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buatPemeriksaAkses, setAksesDari } from "../zsh/access";
import { alamatOtp, base32, cocokKode, dariBase32 } from "../zsh/totp";

/** RFC 6238, appendix B: the shared secret of the SHA-1 vectors, last six of its eight digits. */
const RFC = Buffer.from("12345678901234567890");

describe("the one-time code", () => {
    it.each([
        [59, "287082"],
        [1111111109, "081804"],
        [1111111111, "050471"],
        [1234567890, "005924"],
        [2000000000, "279037"],
    ])("RFC 6238 at %i s", (detik, kode) => {
        expect(cocokKode(RFC, kode, detik * 1000, 0)).toBe(Math.floor(detik / 30));
    });
    it("allows one step either way, not two", () => {
        const kini = 1111111109_000;
        expect(cocokKode(RFC, "081804", kini + 30_000, 0)).not.toBeNull();
        expect(cocokKode(RFC, "081804", kini - 30_000, 0)).not.toBeNull();
        expect(cocokKode(RFC, "081804", kini + 61_000, 0)).toBeNull();
        expect(cocokKode(RFC, "081804", kini - 61_000, 0)).toBeNull();
    });
    it("never twice, and nothing older than the last one used", () => {
        const langkah = cocokKode(RFC, "081804", 1111111109_000, 0)!;
        expect(cocokKode(RFC, "081804", 1111111109_000, langkah)).toBeNull();
        expect(cocokKode(RFC, "081804", 1111111109_000, langkah + 1)).toBeNull();
    });
    it.each(["", "81804", "0818041", "08180a", " 81804", "٠٨١٨٠٤", null, 81804, ["081804"]])("refuses %j", (kode) =>
        expect(cocokKode(RFC, kode, 1111111109_000, 0)).toBeNull(),
    );
    it("base32 there and back, and the address an authenticator reads", () => {
        expect(base32(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
        expect(dariBase32("mzxw 6ytb oi")?.toString()).toBe("foobar");
        expect(dariBase32("MZXW1")).toBeNull();
        expect(alamatOtp(RFC, "irisiotlab.com")).toBe(
            "otpauth://totp/IRIS%20ZSH:irisiotlab.com?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=IRIS%20ZSH",
        );
    });
});

describe("the Cloudflare Access token", () => {
    const AUD = "a".repeat(64);
    const satu = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const dua = generateKeyPairSync("rsa", { modulusLength: 2048 });
    let kunci: { kid: string; k: KeyObject }[] = [];
    let diminta = 0;
    let mati = false;
    const penerbit = http.createServer((_q, r) => {
        diminta++;
        if (mati) return void r.writeHead(500).end();
        r.setHeader("content-type", "application/json");
        r.end(
            JSON.stringify({
                keys: kunci.map(({ kid, k }) => ({ ...k.export({ format: "jwk" }), kid, alg: "RS256" })),
            }),
        );
    });
    let env: Record<string, string>;
    let kini = 1_800_000_000_000;
    beforeAll(async () => {
        await new Promise<void>((ok) => penerbit.listen(0, "127.0.0.1", ok));
        env = {
            ZSH_AKSES_TIM: "iris.cloudflareaccess.com",
            ZSH_AKSES_AUD: AUD,
            ZSH_EMAIL: "Pemilik@Contoh.test",
            ZSH_AKSES_KUNCI: `http://127.0.0.1:${(penerbit.address() as AddressInfo).port}/certs`,
        };
    });
    afterAll(() => void penerbit.close());
    beforeEach(() => {
        kunci = [{ kid: "satu", k: satu.publicKey }];
        diminta = 0;
        mati = false;
        kini += 86_400_000;
    });

    const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString("base64url");
    function token(isi: Record<string, unknown> = {}, kepala: Record<string, unknown> = {}, k = satu) {
        const s = Math.floor(kini / 1000);
        const badan = `${b64({ alg: "RS256", kid: "satu", typ: "JWT", ...kepala })}.${b64({
            aud: [AUD],
            iss: "https://iris.cloudflareaccess.com",
            email: "pemilik@contoh.test",
            type: "app",
            iat: s - 10,
            nbf: s - 10,
            exp: s + 600,
            ...isi,
        })}`;
        return `${badan}.${createSign("RSA-SHA256").update(badan).sign(k.privateKey, "base64url")}`;
    }
    const pemeriksa = (ubah: Record<string, string | undefined> = {}) =>
        buatPemeriksaAkses(setAksesDari({ ...env, ...ubah }), () => kini);

    it("lets the owner in", async () => expect(await pemeriksa()(token())).toBe(true));
    it.each<[string, Record<string, unknown>]>([
        ["another application", { aud: ["b".repeat(64)] }],
        ["no application", { aud: undefined }],
        ["another team", { iss: "https://lain.cloudflareaccess.com" }],
        ["somebody else", { email: "lain@contoh.test" }],
        ["no email (a service token)", { email: undefined }],
        ["an email that is a list", { email: ["pemilik@contoh.test"] }],
        ["an old one", { exp: 1 }],
        ["one without an end", { exp: undefined }],
        ["one from the future", { nbf: 9_999_999_999 }],
    ])("refuses %s", async (_n, isi) => expect(await pemeriksa()(token(isi))).toBe(false));
    it.each<[string, () => string | undefined]>([
        ["nothing", () => undefined],
        ["rubbish", () => "a.b.c"],
        ["alg none", () => token({}, { alg: "none" }).replace(/\.[^.]*$/, ".")],
        ["HS256 with the public key as the secret", () => token({}, { alg: "HS256" })],
        ["a signature by another key under the same name", () => token({}, {}, dua)],
        ["a changed body", () => token().replace(/\.([^.]*)\./, `.${b64({ email: "pemilik@contoh.test" })}.`)],
    ])("refuses %s", async (_n, buat) => expect(await pemeriksa()(buat())).toBe(false));

    it("fetches the keys once, and again when Cloudflare changes them", async () => {
        const periksa = pemeriksa();
        await Promise.all([periksa(token()), periksa(token()), periksa(token())]);
        expect(diminta).toBe(1);
        kunci = [{ kid: "dua", k: dua.publicKey }];
        kini += 61_000;
        expect(await periksa(token({}, { kid: "dua" }, dua))).toBe(true);
        expect(diminta).toBe(2);
    });
    it("a flood of unknown keys does not become a flood of requests", async () => {
        const periksa = pemeriksa();
        for (let i = 0; i < 20; i++) expect(await periksa(token({}, { kid: `x${i}` }))).toBe(false);
        expect(diminta).toBe(1);
    });
    it("no answer from Cloudflare: nobody gets in", async () => {
        mati = true;
        expect(await pemeriksa()(token())).toBe(false);
    });
    it.each(["ZSH_AKSES_TIM", "ZSH_AKSES_AUD", "ZSH_EMAIL"])("off without %s", (nama) =>
        expect(setAksesDari({ ...env, [nama]: undefined })).toBeNull(),
    );
    it.each(["https://evil.test/certs", "http://127.0.0.1.evil.test:1/", "http://localhost:80/x"])(
        "a key address may only be this computer, for tests: %s",
        (a) => expect(setAksesDari({ ...env, ZSH_AKSES_KUNCI: a })).toBeNull(),
    );
    it("and never on the real site", () =>
        expect(
            setAksesDari({
                ...env,
                ZSH_AKSES_KUNCI: "http://127.0.0.1:1/certs",
                NODE_ENV: "production",
            }),
        ).toBeNull());
    it("the team is a Cloudflare address, not any address", () =>
        expect(setAksesDari({ ...env, ZSH_AKSES_KUNCI: undefined, ZSH_AKSES_TIM: "evil.test" })).toBeNull());
});
