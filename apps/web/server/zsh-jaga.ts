/**
 * What ZSH decides about every request, before any page or handler sees it: Mode Perawatan (closed for everybody but
 * ZSH), Keluarkan (a sign-in from before the cut does not count) and Lihat Sebagai (reads as somebody, writes nothing).
 * The state is read every five seconds, so no request waits for it.
 */
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { parseCookies, type ApiRequest } from "../api/_lib/http.js";
import { OPREC_COOKIE } from "../api/_lib/recruitment-akun.js";
import { bacaLihat, KUE_LIHAT, kueDilihat } from "../api/_lib/zsh-lihat.js";
import { KUE_ZSH } from "../api/_lib/zsh-sesi.js";
import { KUE_SESI, readSessionCookie, SESSION_TTL_SEC } from "../src/lib/auth.js";

export interface KeadaanJaga {
    perawatan: { pesan: string } | null;
    /** NIM to the moment (ms) before which sign-ins are void. */
    putus: ReadonlyMap<string, number>;
}
interface TokoJaga {
    baca(): Promise<KeadaanJaga>;
    zsh(token: string | undefined): Promise<{ id: number; terbuka: boolean } | null>;
}
export interface Putusan {
    tolak: { status: number; kode: string; pesan?: string } | null;
    lihat: boolean;
}
export type Jaga = ReturnType<typeof buatJaga>;

const SEGAR_MS = 5_000;
/** ZSH itself, the health check, and the files its page is made of. */
const SELALU = /^\/(zsh\/?$|api\/zsh\/|api\/sehat$|theme-init\.js$|_astro\/|brand\/|fonts\/)/;
const KUE_ORANG = [KUE_SESI, OPREC_COOKIE];

function tanpaKue(req: IncomingMessage, nama: string[], tambah?: string): void {
    const sisa = (req.headers.cookie ?? "")
        .split(";")
        .map((x) => x.trim())
        .filter((x) => x && !nama.includes(x.split("=")[0].trim()));
    req.headers.cookie = [...sisa, ...(tambah ? [tambah] : [])].join("; ");
}

export function buatJaga(toko: TokoJaga) {
    let keadaan: KeadaanJaga = { perawatan: null, putus: new Map() };
    const soket = new Map<Duplex, IncomingMessage>();

    const terputus = (req: IncomingMessage) => {
        if (!keadaan.putus.size) return false;
        const s = readSessionCookie(parseCookies(req as ApiRequest)[KUE_SESI]);
        const batas = s && keadaan.putus.get(s.nim);
        return !!batas && (s.exp - SESSION_TTL_SEC) * 1000 <= batas;
    };

    async function segarkan(): Promise<void> {
        try {
            keadaan = await toko.baca();
        } catch (e) {
            console.error("[zsh] state not read, the last one stands:", (e as Error).message);
            return;
        }
        for (const [s, req] of soket) if (keadaan.perawatan || terputus(req)) s.destroy();
    }

    return {
        segarkan,
        mulai: async () => {
            await segarkan();
            setInterval(() => void segarkan(), SEGAR_MS).unref();
        },
        soket(req: IncomingMessage, s: Duplex): void {
            soket.set(s, req);
            s.once("close", () => soket.delete(s));
        },
        async periksa(req: IncomingMessage, jalur: string): Promise<Putusan> {
            const lolos: Putusan = { tolak: null, lihat: false };
            if (SELALU.test(jalur)) return lolos;
            const kue = parseCookies(req as ApiRequest);
            const l = bacaLihat(kue[KUE_LIHAT]);
            const zsh = l || keadaan.perawatan ? await toko.zsh(kue[KUE_ZSH]) : null;
            if (keadaan.perawatan && !zsh?.terbuka)
                return {
                    tolak: { status: 503, kode: "perawatan", pesan: keadaan.perawatan.pesan },
                    lihat: false,
                };
            if (l) {
                // Also when the view has ended: a click meant for "as somebody" must not write as oneself.
                if (req.method !== "GET" && req.method !== "HEAD")
                    return { tolak: { status: 403, kode: "lihat_saja" }, lihat: false };
                if (zsh?.terbuka && zsh.id === l.zid && l.sampai > Date.now()) {
                    tanpaKue(req, KUE_ORANG, kueDilihat(l.siapa));
                    return { tolak: null, lihat: true };
                }
            }
            if (terputus(req)) tanpaKue(req, [KUE_SESI]);
            return lolos;
        },
    };
}
