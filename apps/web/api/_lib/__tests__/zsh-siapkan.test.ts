import { describe, expect, it } from "vitest";
import { isiEnv, siapkan, type Alat } from "../../../scripts/zsh-siapkan.js";
import { verifyPasswordHash } from "../../../src/lib/auth.js";
import { dariBase32, kodeOtp } from "../zsh-totp.js";
import { setelanZsh } from "../zsh-gerbang.js";

const LAMA = "# settings\nDATABASE_URL=postgresql://iris:abc@127.0.0.1:5432/iris\nSESSION_SECRET=s3cret\n#ZSH_EMAIL=\n";
const ARG = ["iris.cloudflareaccess.com", "a".repeat(64), "Pemilik@contoh.test"];

/** The questions answered as a person would, the code from what the QR says. */
function alat(jawab: { sandi: string[]; kode?: (benar: string) => string }) {
    const a = { env: LAMA, sql: "", kata: [] as string[], alamat: "" };
    const sandi = [...jawab.sandi];
    const d: Alat = {
        baca: () => a.env,
        tulis: (isi) => void (a.env = isi),
        psql: (s) => void (a.sql += s),
        rahasia: async () => sandi.shift()!,
        tanya: async () => {
            const r = dariBase32(new URL(a.alamat).searchParams.get("secret")!)!;
            const benar = kodeOtp(r, Math.floor(Date.now() / 30_000));
            return jawab.kode ? jawab.kode(benar) : benar;
        },
        tampil: (x) => void (a.alamat = x),
        kata: (t) => void a.kata.push(t),
    };
    return { a, d };
}
/** What systemd makes of the file. */
const baca = (isi: string) =>
    Object.fromEntries(
        isi
            .split("\n")
            .filter((b) => /^\w+=/.test(b))
            .map((b) => [b.slice(0, b.indexOf("=")), b.slice(b.indexOf("=") + 1).replace(/^'(.*)'$/, "$1")]),
    );

describe("isiEnv", () => {
    it("replaces a value in its place, adds what is not there, touches nothing else", () => {
        const x = isiEnv("A=1\nZSH_EMAIL=lama\nB=2\n", { ZSH_EMAIL: "baru", ZSH_DIR: "/x" });
        expect(x).toBe("A=1\nZSH_EMAIL='baru'\nB=2\nZSH_DIR='/x'\n");
        expect(isiEnv("A=1", { B: "$1$&" })).toBe("A=1\nB='$1$&'\n");
    });
    it("refuses a value that would break out of its line", () => {
        for (const v of ["a\nB=1", "a'b"]) expect(() => isiEnv("", { A: v })).toThrow();
    });
});

describe("siapkan", () => {
    it("leaves settings ZSH accepts, with the password only as a hash", async () => {
        const { a, d } = alat({ sandi: ["kata sandi panjang", "kata sandi panjang"] });
        await siapkan(d, ARG);
        const env = baca(a.env);
        expect(setelanZsh(env)).not.toBeNull();
        expect(verifyPasswordHash("kata sandi panjang", env.ZSH_SANDI_HASH)).toBe(true);
        expect(env.SESSION_SECRET).toBe("s3cret");
        expect(new URL(env.ZSH_DB_TULIS).pathname).toBe("/iris");
        // The two logins get the passwords the settings name, and the statement stays out of Postgres' log.
        for (const n of ["ZSH_DB_BACA", "ZSH_DB_TULIS"]) expect(a.sql).toContain(new URL(env[n]).password);
        expect(a.sql.indexOf("log_statement")).toBeLessThan(a.sql.indexOf("alter role"));
        // Whoever is in with the old password and phone is out.
        expect(a.sql).toContain("update public.zsh_masuk set selesai = now() where selesai is null;");
        // Nothing secret is said.
        const kata = a.kata.join("\n");
        for (const r of [env.ZSH_TOTP_RAHASIA, env.ZSH_SANDI_HASH, new URL(env.ZSH_DB_BACA).password])
            expect(kata).not.toContain(r);
    });
    it.each([
        ["a short password", { sandi: ["pendek", "pendek"] }],
        ["two different ones", { sandi: ["kata sandi panjang", "kata sandi lain ya"] }],
        ["a wrong code", { sandi: ["kata sandi panjang", "kata sandi panjang"], kode: () => "12345" }],
    ])("%s: nothing is changed", async (_n, j) => {
        const { a, d } = alat(j);
        await expect(siapkan(d, ARG)).rejects.toThrow();
        expect(a.env).toBe(LAMA);
        expect(a.sql).toBe("");
    });
    it("refuses a team, tag or email that ZSH would not accept", async () => {
        for (const arg of [
            ["contoh.com", ARG[1], ARG[2]],
            [ARG[0], ARG[1]],
            [ARG[0], "pendek", ARG[2]],
        ]) {
            const { a, d } = alat({ sandi: ["kata sandi panjang", "kata sandi panjang"] });
            await expect(siapkan(d, arg)).rejects.toThrow();
            expect(a.env).toBe(LAMA);
        }
    });
});
