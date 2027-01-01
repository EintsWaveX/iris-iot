import { describe, expect, it } from "vitest";
import { setelanZsh, tolakan, type Kunci } from "../zsh-gerbang";

const T = Date.parse("2026-12-29T10:00:00Z");
const lalu = (menit: number) => new Date(T - menit * 60_000);
const semua: Kunci = {
    nyala: true,
    metode: "POST",
    asal: "https://irisiotlab.com",
    host: "irisiotlab.com",
    akses: true,
    sesi: { mulai: lalu(60), aktif: lalu(1), kodePada: lalu(1), terkunci: false, selesai: null },
};
const coba = (ubah: Partial<Kunci>, perlu: Parameters<typeof tolakan>[1] = "baca") =>
    tolakan({ ...semua, ...ubah }, perlu, T)?.kode ?? null;

describe("the settings", () => {
    const env: Record<string, string> = {
        ZSH_AKSES_TIM: "contoh.cloudflareaccess.com",
        ZSH_AKSES_AUD: "a".repeat(64),
        ZSH_EMAIL: "a@contoh.test",
        ZSH_SANDI_HASH: "a2id$x",
        ZSH_TOTP_RAHASIA: "A".repeat(32),
        ZSH_DB_BACA: "postgresql://iris_zsh_baca:x@127.0.0.1/iris",
        ZSH_DB_TULIS: "postgresql://iris_zsh_tulis:x@127.0.0.1/iris",
    };
    it("all of them: ZSH is there", () => expect(setelanZsh(env)).not.toBeNull());
    it.each(Object.keys(env))("without %s there is no ZSH", (k) =>
        expect(setelanZsh({ ...env, [k]: undefined })).toBeNull(),
    );
});

describe("the locks of /api/zsh, in order", () => {
    it("everything right", () => {
        for (const perlu of ["akses", "sesi", "baca", "tulis"] as const) expect(coba({}, perlu)).toBeNull();
    });
    it("switched off: the address does not exist, whatever else is right", () => {
        expect(tolakan({ ...semua, nyala: false }, "akses", T)).toEqual({
            status: 404,
            kode: "tidak_ditemukan",
        });
    });
    it.each(["GET", "HEAD", "PUT", undefined])("%s never", (metode) =>
        expect(coba({ metode }, "akses")).toBe("metode_tidak_diizinkan"),
    );
    // Elsewhere a write without an Origin is a board or a PC. Nothing but the panel talks to ZSH.
    it.each([undefined, "null", "", "https://seelabs.irisiotlab.com", "https://irisiotlab.com.evil.test"])(
        "from %j never",
        (asal) => expect(coba({ asal }, "akses")).toBe("asal_lain"),
    );
    it("no Access token: nothing further is looked at", () => {
        expect(coba({ akses: false }, "akses")).toBe("akses");
        expect(coba({ akses: false, sesi: null }, "baca")).toBe("akses");
    });
    it("Access alone lets a person try to sign in, no more", () => {
        expect(coba({ sesi: null }, "akses")).toBeNull();
        for (const perlu of ["sesi", "baca", "tulis"] as const) expect(coba({ sesi: null }, perlu)).toBe("masuk");
    });
    it("locked: only the code and the way out", () => {
        const sesi = { ...semua.sesi!, terkunci: true };
        expect(coba({ sesi }, "sesi")).toBeNull();
        expect(coba({ sesi }, "baca")).toBe("terkunci");
        expect(coba({ sesi }, "tulis")).toBe("terkunci");
    });
    it("a write with an old code asks for a new one, a read does not", () => {
        const sesi = { ...semua.sesi!, kodePada: lalu(11) };
        expect(coba({ sesi }, "baca")).toBeNull();
        expect(coba({ sesi }, "tulis")).toBe("perlu_kode");
    });
    it("an ended sign-in is no sign-in", () =>
        expect(coba({ sesi: { ...semua.sesi!, mulai: lalu(721) } }, "sesi")).toBe("masuk"));
});
