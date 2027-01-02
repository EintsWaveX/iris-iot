/**
 * Lihat Sebagai: which account ZSH looks at, in a signed cookie of its own. It holds no sign-in of that person: the
 * server makes one per request (server/zsh-jaga.ts), and only while ZSH's own sign-in is open.
 */
import { createHmac } from "node:crypto";
import { createSessionCookie, KUE_SESI, safeEqual, type SessionPayload } from "../../../src/lib/auth.js";
import { buatTokenOprec, OPREC_COOKIE } from "../recruitment/accounts.js";

export const KUE_LIHAT = "__Host-zsh-lihat";
export const LIHAT_MENIT = 30;

export type Dilihat =
    | { jenis: "asisten"; nim: string; nama: string }
    | ({ jenis: "praktikan" } & Pick<SessionPayload, "nim" | "nama" | "sesiId" | "kelompokId" | "kelompokNomor">)
    | { jenis: "caas"; nim: string; nama: string; v: number; ed: number };
interface Lihat {
    /** The ZSH sign-in it belongs to. */
    zid: number;
    sampai: number;
    siapa: Dilihat;
}

const tanda = (isi: string) => {
    const s = process.env.SESSION_SECRET;
    if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set");
    return createHmac("sha256", s).update(`zsh-lihat\n${isi}`).digest("base64url");
};
export function buatLihat(l: Lihat): string {
    const isi = Buffer.from(JSON.stringify(l)).toString("base64url");
    return `${isi}.${tanda(isi)}`;
}
/** Ours and intact, or null; whether it still counts is for the caller. */
export function bacaLihat(nilai: string | undefined): Lihat | null {
    const [isi, t] = (nilai ?? "").split(".");
    if (!isi || !t || !safeEqual(tanda(isi), t)) return null;
    return JSON.parse(Buffer.from(isi, "base64url").toString("utf8")) as Lihat;
}
/** The cookie a handler would find if this person had signed in. */
export function kueDilihat(d: Dilihat): string {
    if (d.jenis === "caas") return `${OPREC_COOKIE}=${buatTokenOprec({ nim: d.nim, nama: d.nama, v: d.v, ed: d.ed })}`;
    const { jenis, ...isi } = d;
    return `${KUE_SESI}=${createSessionCookie({ role: jenis, ...isi })}`;
}
