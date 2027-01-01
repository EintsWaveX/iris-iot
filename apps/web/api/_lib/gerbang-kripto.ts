/**
 * Everything the SeeLabs gate seals or signs (DECISIONS 54). A turn has 32 random bytes in its row; mixed with
 * SESSION_SECRET they give one key per purpose. The row loses the bytes when the turn ends, so its ticket, its
 * cookies and the SeeLabs session inside them are dead from that moment, whoever still holds them.
 */
import { createCipheriv, createDecipheriv, createECDH, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { getSessionSecret, safeEqual } from "../../src/lib/auth.js";

type Untuk = "tiket" | "masuk" | "cookie" | "login";
type Giliran = { id: number; kunci: string };

const TIKET_DETIK = 60;
/** The longest a turn may sit unused (BATAS_GERBANG), so the page does not go stale before the turn does. */
const LOGIN_MENIT = 120;
/** Shared with server/gerbang/masuk.js, which seals the password in the browser. */
export const INFO_LOGIN = "iris seelabs login";

export const kunciGiliran = (): string => randomBytes(32).toString("base64url");

const turunan = (kunci: string, untuk: Untuk) =>
    Buffer.from(
        hkdfSync("sha256", Buffer.from(kunci, "base64url"), getSessionSecret(), `seelabs-gerbang ${untuk}`, 32),
    );
const tanda = (kunci: string, untuk: Untuk, isi: string) =>
    createHmac("sha256", turunan(kunci, untuk)).update(isi).digest("base64url");

/** Seals `teks`; it opens only for the same turn, purpose and name. */
export function segel(kunci: string, untuk: Untuk, nama: string, teks: string): string {
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", turunan(kunci, untuk), iv).setAAD(Buffer.from(nama));
    return Buffer.concat([iv, c.update(teks, "utf8"), c.final(), c.getAuthTag()]).toString("base64url");
}

function bukaGcm(k: Buffer, iv: Buffer, isi: Buffer, aad?: string): string | null {
    if (iv.length !== 12 || isi.length < 16) return null;
    try {
        const d = createDecipheriv("aes-256-gcm", k, iv, { authTagLength: 16 });
        if (aad !== undefined) d.setAAD(Buffer.from(aad));
        d.setAuthTag(isi.subarray(-16));
        return Buffer.concat([d.update(isi.subarray(0, -16)), d.final()]).toString("utf8");
    } catch {
        return null;
    }
}

export function buka(kunci: string, untuk: Untuk, nama: string, s: string): string | null {
    const b = Buffer.from(s, "base64url");
    return bukaGcm(turunan(kunci, untuk), b.subarray(0, 12), b.subarray(12), nama);
}

/** The ticket that carries a turn from IRIS to the gate's own address: one minute, and once (`nonce`). */
export function buatTiket(g: Giliran, nowMs: number): string {
    const isi = `${g.id}.${randomBytes(9).toString("base64url")}.${Math.floor(nowMs / 1000) + TIKET_DETIK}`;
    return `${isi}.${tanda(g.kunci, "tiket", isi)}`;
}

export function bacaTiket(v: unknown, g: Giliran, nowMs: number): { nonce: string; exp: number } | null {
    const m = typeof v === "string" ? /^((\d+)\.([\w-]{12})\.(\d+))\.([\w-]{43})$/.exec(v) : null;
    if (!m || Number(m[2]) !== g.id || !safeEqual(tanda(g.kunci, "tiket", m[1]), m[5])) return null;
    const exp = Number(m[4]);
    return exp * 1000 > nowMs ? { nonce: m[3], exp } : null;
}

/** The gate's own cookie: which turn, and the language of its bar. */
export function buatCookieMasuk(g: Giliran, lang: string): string {
    const isi = `${g.id}.${lang}`;
    return `${isi}.${tanda(g.kunci, "masuk", isi)}`;
}

export function bacaCookieMasuk(v: string | undefined, g: Giliran): string | null {
    const m = /^((\d+)\.(id|en))\.([\w-]{43})$/.exec(v ?? "");
    if (!m || Number(m[2]) !== g.id || !safeEqual(tanda(g.kunci, "masuk", m[1]), m[4])) return null;
    return m[3];
}

/** A key pair for one sign-in page. The private half travels with the page, sealed, so nothing is kept here. */
export function kunciLogin(kunci: string, nowMs: number): { pub: string; segel: string } {
    const e = createECDH("prime256v1");
    const pub = e.generateKeys("base64url");
    const isi = {
        p: e.getPrivateKey("base64url"),
        n: randomBytes(9).toString("base64url"),
        exp: nowMs + LOGIN_MENIT * 60_000,
    };
    return { pub, segel: segel(kunci, "login", "", JSON.stringify(isi)) };
}

/** The NIM and password somebody typed on that page, or null. `nonce` works once (the caller asks). */
export function bukaLogin(
    kunci: string,
    v: unknown,
    nowMs: number,
): { nim: string; sandi: string; nonce: string; exp: number } | null {
    const m = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    const [s, epk64, iv, isi] = [m.segel, m.epk, m.iv, m.isi].map((x) =>
        typeof x === "string" && x.length < 4000 ? x : "",
    );
    const dalam = buka(kunci, "login", "", s);
    if (!dalam) return null;
    const { p, n, exp } = JSON.parse(dalam) as { p: string; n: string; exp: number };
    if (exp <= nowMs) return null;
    try {
        const e = createECDH("prime256v1");
        e.setPrivateKey(p, "base64url");
        const epk = Buffer.from(epk64, "base64url");
        const garam = Buffer.concat([e.getPublicKey(), epk]);
        const k = Buffer.from(hkdfSync("sha256", e.computeSecret(epk), garam, INFO_LOGIN, 32));
        const teks = bukaGcm(k, Buffer.from(iv, "base64url"), Buffer.from(isi, "base64url"));
        const o = JSON.parse(teks ?? "null") as { nim?: unknown; sandi?: unknown } | null;
        const sah = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= 200;
        return o && sah(o.nim) && sah(o.sandi) ? { nim: o.nim, sandi: o.sandi, nonce: n, exp } : null;
    } catch {
        return null; // a point off the curve, or text that is no JSON
    }
}
