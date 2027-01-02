/**
 * What ZSH decides about every request, before any page or handler sees it: Mode Perawatan and a closed part (closed
 * for everybody but ZSH), Keluarkan (a sign-in from before the cut does not count) and Lihat Sebagai (reads as somebody,
 * writes nothing). The state is read every five seconds, so no request waits for it. It also remembers who was here in
 * the last minutes, and tells a page what to show under the header (GET /api/site). Every `jalur` here is the address as
 * the router reads it (server/address.ts), never as it was written.
 */
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { parseCookies, type ApiRequest } from "../api/_lib/shared/http.js";
import { bacaTokenOprec, OPREC_COOKIE } from "../api/_lib/recruitment/accounts.js";
import { bacaLihat, KUE_LIHAT, kueDilihat } from "../api/_lib/zsh/view-as.js";
import { KUE_ZSH } from "../api/_lib/zsh/session.js";
import { KUE_SESI, readSessionCookie, SESSION_TTL_SEC } from "../src/lib/auth.js";
import {
    closedPart,
    readSiteState,
    runningMaintenance,
    type PartId,
    type SiteNotice,
    type SiteState,
} from "../src/lib/site-state.js";

export interface KeadaanJaga {
    situs: SiteState;
    /** NIM to the moment (ms) before which sign-ins are void. */
    putus: ReadonlyMap<string, number>;
}
interface TokoJaga {
    baca(): Promise<KeadaanJaga>;
    zsh(token: string | undefined): Promise<{ id: number; terbuka: boolean } | null>;
}
export interface Putusan {
    tolak: { status: number; kode: string; pesan?: string; bagian?: PartId; sampai?: number | null } | null;
    lihat: boolean;
}
/** Somebody signed in who asked for something in the last minutes. */
export interface Online {
    role: "asisten" | "praktikan" | "caas";
    nim: string;
    nama: string;
    kelompok: number | null;
    /** When this sign-in was made; a CaAs also has the number it was made under. Both tell one that was ended apart. */
    masuk: number;
    versi: number | null;
    /** The page they are on, without its query. */
    halaman: string;
    sejak: number;
    terakhir: number;
}
export type Jaga = ReturnType<typeof buatJaga>;

const SEGAR_MS = 5_000;
export const ONLINE_MS = 5 * 60_000;
/** ZSH itself, the health check, what a page asks about its own closing, and the files ZSH's page is made of. */
const SELALU = /^\/(zsh\/?$|api\/zsh\/|api\/(sehat|site)$|theme-init\.js$|_astro\/|brand\/|fonts\/)/;
const KUE_ORANG = [KUE_SESI, OPREC_COOKIE];

function tanpaKue(req: IncomingMessage, nama: string[], tambah?: string): void {
    const sisa = (req.headers.cookie ?? "")
        .split(";")
        .map((x) => x.trim())
        .filter((x) => x && !nama.includes(x.split("=")[0].trim()));
    req.headers.cookie = [...sisa, ...(tambah ? [tambah] : [])].join("; ");
}

/** Who asks, from either sign-in; an Asisten or Praktikan comes before the CaAs they may also be. */
function siapa(req: IncomingMessage): Omit<Online, "halaman" | "sejak" | "terakhir"> | null {
    const kue = parseCookies(req as ApiRequest);
    const s = readSessionCookie(kue[KUE_SESI]);
    if (s) {
        const masuk = (s.exp - SESSION_TTL_SEC) * 1000;
        return { role: s.role, nim: s.nim, nama: s.nama, kelompok: s.kelompokNomor ?? null, masuk, versi: null };
    }
    const c = bacaTokenOprec(kue[OPREC_COOKIE]);
    return c && { role: "caas", nim: c.nim, nama: c.nama, kelompok: null, masuk: 0, versi: c.v };
}
/** The page a request belongs to: itself, or for a call the page that made it. */
function halamanDari(req: IncomingMessage, jalur: string): string | null {
    if (!jalur.startsWith("/api/")) return /\.\w+$|^\/(f|siaran|aliran|ujian)(\/|$)/.test(jalur) ? null : jalur;
    try {
        return new URL(req.headers.referer ?? "").pathname;
    } catch {
        return null;
    }
}

export function buatJaga(toko: TokoJaga) {
    let keadaan: KeadaanJaga = { situs: readSiteState({}, 0), putus: new Map() };
    /** `zsh`: opened by ZSH while the address was closed for everybody else. */
    const soket = new Map<Duplex, { req: IncomingMessage; jalur: string; zsh: boolean }>();
    const hadir = new Map<string, Online>();

    /** Why this address is closed for everybody but ZSH, or null. */
    const ditutup = (jalur: string): Putusan["tolak"] => {
        const kini = Date.now();
        const m = runningMaintenance(keadaan.situs, kini);
        if (m) return { status: 503, kode: "perawatan", pesan: m.message, sampai: m.until };
        const p = closedPart(keadaan.situs, jalur, kini);
        return p && { status: 503, kode: "bagian_tutup", bagian: p.part, sampai: p.until };
    };

    function catatHadir(req: IncomingMessage, jalur: string): void {
        const s = siapa(req);
        if (!s) return;
        const kini = Date.now();
        const kunci = `${s.role}:${s.nim}`;
        const lama = hadir.get(kunci);
        const halaman = (halamanDari(req, jalur) ?? lama?.halaman ?? "").slice(0, 80);
        const sejak = lama && kini - lama.terakhir < ONLINE_MS ? lama.sejak : kini;
        hadir.set(kunci, { ...s, halaman, sejak, terakhir: kini });
    }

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
        for (const [s, { req, jalur, zsh }] of soket) if ((!zsh && ditutup(jalur)) || terputus(req)) s.destroy();
        for (const [k, o] of hadir)
            if (
                Date.now() - o.terakhir > ONLINE_MS ||
                (o.role !== "caas" && o.masuk <= (keadaan.putus.get(o.nim) ?? 0))
            )
                hadir.delete(k);
    }

    return {
        segarkan,
        mulai: async () => {
            await segarkan();
            setInterval(() => void segarkan(), SEGAR_MS).unref();
        },
        soket(req: IncomingMessage, s: Duplex, jalur: string): void {
            soket.set(s, { req, jalur, zsh: !!ditutup(jalur) });
            s.once("close", () => soket.delete(s));
        },
        /** The signed-in people this process heard from in the last minutes. */
        online: (): Online[] => [...hadir.values()],
        /** What the page at `jalur` shows under its header, for whoever asks. */
        async kabar(req: IncomingMessage, jalur: string): Promise<SiteNotice> {
            const { maintenance: m, announcement: a } = keadaan.situs;
            const tutup = ditutup(jalur) && !SELALU.test(jalur);
            const role = a && a.audience !== "semua" ? siapa(req)?.role : null;
            return {
                shut: !!tutup && !(await toko.zsh(parseCookies(req as ApiRequest)[KUE_ZSH]))?.terbuka,
                planned: m?.from && m.from > Date.now() ? { from: m.from, until: m.until } : null,
                announcement:
                    a && a.until > Date.now() && (a.audience === "semua" || a.audience === role)
                        ? { id: a.id, text: a.text, tone: a.tone }
                        : null,
            };
        },
        async periksa(req: IncomingMessage, jalur: string): Promise<Putusan> {
            const lolos: Putusan = { tolak: null, lihat: false };
            if (SELALU.test(jalur)) return lolos;
            const kue = parseCookies(req as ApiRequest);
            const l = bacaLihat(kue[KUE_LIHAT]);
            const tutup = ditutup(jalur);
            const zsh = l || tutup ? await toko.zsh(kue[KUE_ZSH]) : null;
            if (tutup && !zsh?.terbuka) return { tolak: tutup, lihat: false };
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
            catatHadir(req, jalur);
            return lolos;
        },
    };
}
