import { describe, expect, it } from "vitest";
import { hashPassword } from "../../../../src/lib/auth";
import { bolehTulis, keadaanSesi, rahasiaDari } from "../session";

const T = Date.parse("2026-12-29T10:00:00Z");
const lalu = (menit: number) => new Date(T - menit * 60_000);
const sesi = (s: Partial<Parameters<typeof keadaanSesi>[0]> = {}) => ({
    mulai: lalu(60),
    aktif: lalu(1),
    kodePada: lalu(60),
    terkunci: false,
    selesai: null,
    ...s,
});

describe("the ZSH session", () => {
    it.each<[string, Parameters<typeof sesi>[0], string]>([
        ["in use", {}, "terbuka"],
        ["14 minutes 59 idle", { aktif: new Date(T - 899_000) }, "terbuka"],
        ["15 minutes idle", { aktif: lalu(15) }, "terkunci"],
        ["idle, but a code was just given", { aktif: lalu(40), kodePada: lalu(0) }, "terbuka"],
        ["locked by hand", { terkunci: true }, "terkunci"],
        ["12 hours old, in use", { mulai: lalu(720) }, "habis"],
        ["ended", { selesai: lalu(0) }, "habis"],
        ["ended and locked", { selesai: lalu(0), terkunci: true }, "habis"],
    ])("%s", (_n, s, mau) => expect(keadaanSesi(sesi(s), T)).toBe(mau));
    it("writes need a code younger than ten minutes, however busy the person is", () => {
        expect(bolehTulis({ kodePada: new Date(T - 599_000) }, T)).toBe(true);
        expect(bolehTulis({ kodePada: lalu(10) }, T)).toBe(false);
    });
});

describe("the secrets on the server", () => {
    const ZSH_SANDI_HASH = hashPassword("contoh-sandi-uji");
    const ZSH_TOTP_RAHASIA = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    it("both there: on", () => expect(rahasiaDari({ ZSH_SANDI_HASH, ZSH_TOTP_RAHASIA })?.totp).toHaveLength(20));
    it.each([
        [{ ZSH_SANDI_HASH }],
        [{ ZSH_TOTP_RAHASIA }],
        [{ ZSH_SANDI_HASH, ZSH_TOTP_RAHASIA: "GEZDGNBV" }],
        [{ ZSH_SANDI_HASH, ZSH_TOTP_RAHASIA: "bukan base32!" }],
        [{ ZSH_SANDI_HASH: "contoh-sandi-uji", ZSH_TOTP_RAHASIA }],
        [{}],
    ])("off: %#", (env) => expect(rahasiaDari(env)).toBeNull());
});
