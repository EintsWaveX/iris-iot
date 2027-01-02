/** ZSH's one-time code (RFC 6238: SHA-1, 6 digits, 30 seconds), as every authenticator app makes it. */
import { createHmac } from "node:crypto";
import { safeEqual } from "../../../src/lib/auth.js";

const HURUF = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const DETIK = 30;

export function base32(b: Buffer): string {
    const bit = [...b].map((x) => x.toString(2).padStart(8, "0")).join("");
    return (bit.match(/.{1,5}/g) ?? []).map((x) => HURUF[parseInt(x.padEnd(5, "0"), 2)]).join("");
}

export function dariBase32(teks: string): Buffer | null {
    const t = teks.replace(/[\s=-]/g, "").toUpperCase();
    if (!t || [...t].some((h) => !HURUF.includes(h))) return null;
    const bit = [...t].map((h) => HURUF.indexOf(h).toString(2).padStart(5, "0")).join("");
    return Buffer.from((bit.match(/.{8}/g) ?? []).map((x) => parseInt(x, 2)));
}

export function kodeOtp(rahasia: Buffer, langkah: number): string {
    const b = Buffer.alloc(8);
    b.writeBigUInt64BE(BigInt(langkah));
    const h = createHmac("sha1", rahasia).update(b).digest();
    const n = h.readUInt32BE(h[h.length - 1] & 15) & 0x7fffffff;
    return String(n % 1_000_000).padStart(6, "0");
}

/**
 * The step a right code belongs to, or null. A clock may be one step off either way. `terakhir` is the last step that
 * was used: that one and older ones are refused, so a code seen over a shoulder is worth nothing.
 */
export function cocokKode(rahasia: Buffer, kode: unknown, kiniMs: number, terakhir: number): number | null {
    if (typeof kode !== "string" || !/^[0-9]{6}$/.test(kode)) return null;
    const tengah = Math.floor(kiniMs / 1000 / DETIK);
    for (const langkah of [tengah, tengah - 1, tengah + 1])
        if (langkah > terakhir && safeEqual(kodeOtp(rahasia, langkah), kode)) return langkah;
    return null;
}

/** What the QR of the setup says. */
export const alamatOtp = (rahasia: Buffer, situs: string) =>
    `otpauth://totp/IRIS%20ZSH:${encodeURIComponent(situs)}?secret=${base32(rahasia)}&issuer=IRIS%20ZSH`;
