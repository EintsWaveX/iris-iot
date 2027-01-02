/**
 * ZSH's first lock: the token Cloudflare Access puts on a request it let through. A request that reached this server
 * another way (the tunnel's other names, the lab network) has none, or one that does not verify.
 */
import { createPublicKey, verify, type JsonWebKeyInput, type KeyObject } from "node:crypto";

interface SetAkses {
    tim: string;
    aud: string;
    email: string;
    kunci: string;
}

/** Null when anything is missing or odd: ZSH is then switched off as a whole. */
export function setAksesDari(env: Record<string, string | undefined>): SetAkses | null {
    const { ZSH_AKSES_TIM: tim, ZSH_AKSES_AUD: aud, ZSH_EMAIL: email, ZSH_AKSES_KUNCI: uji } = env;
    if (!tim || !aud || !email) return null;
    if (!/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(tim)) return null;
    // Only for tests, and only on this computer.
    if (uji && (env.NODE_ENV === "production" || !/^http:\/\/127\.0\.0\.1:\d+\/[a-z]*$/.test(uji))) return null;
    return {
        tim,
        aud,
        email: email.trim().toLowerCase(),
        kunci: uji || `https://${tim}/cdn-cgi/access/certs`,
    };
}

/** How long fetched keys are trusted, and the shortest time between two fetches. */
const UMUR_MS = 60 * 60_000;
const JEDA_MS = 60_000;

const urai = (bagian: string): Record<string, unknown> | null => {
    try {
        const v: unknown = JSON.parse(Buffer.from(bagian, "base64url").toString("utf8"));
        return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
    } catch {
        return null;
    }
};

export function buatPemeriksaAkses(set: SetAkses | null, kini: () => number = Date.now) {
    let kunci = new Map<string, KeyObject>();
    let diambil = -Infinity;
    let sedang: Promise<void> | null = null;

    async function ambil(): Promise<void> {
        diambil = kini();
        const r = await fetch(set!.kunci, { signal: AbortSignal.timeout(5000), redirect: "error" });
        if (!r.ok) throw new Error(`certs ${r.status}`);
        const { keys } = (await r.json()) as {
            keys: (JsonWebKeyInput["key"] & { kid?: string; kty?: string })[];
        };
        kunci = new Map(
            keys
                .filter((k) => k.kty === "RSA" && k.kid)
                .map((k) => [k.kid!, createPublicKey({ key: k, format: "jwk" })]),
        );
    }
    async function kunciUntuk(kid: string): Promise<KeyObject | undefined> {
        const umur = kini() - diambil;
        if (sedang || umur > UMUR_MS || (!kunci.has(kid) && umur > JEDA_MS)) {
            sedang ??= ambil().finally(() => (sedang = null));
            await sedang;
        }
        return kunci.get(kid);
    }

    return async function periksa(token: unknown): Promise<boolean> {
        if (!set || typeof token !== "string" || token.length > 8192) return false;
        const [k, b, t, lebih] = token.split(".");
        if (!k || !b || !t || lebih !== undefined) return false;
        const kepala = urai(k);
        if (kepala?.alg !== "RS256" || typeof kepala.kid !== "string") return false;
        try {
            const pub = await kunciUntuk(kepala.kid);
            if (!pub || !verify("RSA-SHA256", Buffer.from(`${k}.${b}`), pub, Buffer.from(t, "base64url"))) return false;
        } catch (e) {
            console.error("[zsh] Cloudflare Access keys:", (e as Error).message);
            return false;
        }
        const isi = urai(b);
        if (!isi) return false;
        const detik = kini() / 1000;
        const { aud, exp, nbf, iss, email } = isi;
        return (
            (Array.isArray(aud) ? aud.includes(set.aud) : aud === set.aud) &&
            iss === `https://${set.tim}` &&
            typeof exp === "number" &&
            exp > detik &&
            (nbf === undefined || (typeof nbf === "number" && nbf <= detik + 60)) &&
            typeof email === "string" &&
            email.toLowerCase() === set.email
        );
    };
}
