/**
 * The SeeLabs gate: on its own host name, IRIS passes an Asisten's browser on to SeeLabs, which only
 * the campus network can reach. One person at a time; the turn (api/_lib/seelabs/gate-turns.ts) is read again for every
 * request, so when it ends, the next one is refused and what is still running is cut.
 *
 * What it may never do: reach any other address, keep or log a password, a cookie or a page, or let IRIS answer on
 * this host. So it comes before everything else in server/app.ts, the metrics and the slow-answer log included.
 *
 * Cloudflare sits between the browser and this server and can read what passes. The password is therefore sealed in
 * the browser (masuk.js), and SeeLabs' cookies are sealed here before they leave.
 */
import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import {
    bacaCookieMasuk,
    bacaTiket,
    buatCookieMasuk,
    buka,
    bukaLogin,
    kunciLogin,
    segel,
} from "../../api/_lib/seelabs/gate-crypto.js";
import { pakaiSekali } from "../../api/_lib/shared/workers.js";
import type { GiliranBuka, KeadaanGerbang } from "../../api/_lib/seelabs/gate-turns.js";
import { HOST_GERBANG, HOST_SEELABS, SITE_HOSTS } from "../../src/lib/hosts.js";
import type { Lang } from "../../src/lib/language.js";
import { paksaBerakhir, type CaraSelesai } from "../../src/lib/seelabs/gate.js";
import { halamanBilah, halamanMasuk, halamanPesan } from "./halaman.js";
import { TEKS } from "./teks.js";
import { halamanMasukSeelabs, tanpaSandi, tokenMasuk, untukPeramban, untukSeelabs } from "./tulis.js";

/** Where the turns live. The real one is api/_lib/seelabs/gate-turns.ts. */
export interface Toko {
    keadaan(): Promise<KeadaanGerbang>;
    denyut(id: number, aktif: boolean): Promise<void>;
    tutup(id: number): Promise<void>;
    akhiri(id: number, cara: CaraSelesai): Promise<boolean>;
}
interface Hulu {
    aman: boolean;
    host: string;
    port: number;
}

const ASAL = `https://${HOST_GERBANG}`;
const ASAL_SEELABS = `https://${HOST_SEELABS}`;
const KUE = "__Host-gerbang";
const SIFAT_KUE = "Path=/; Secure; HttpOnly; SameSite=Strict";
const MB = 1024 * 1024;
/** Text is held in memory to change the host name in it. */
const BATAS_TEKS = 16 * MB;
/** Cloudflare's own limit for one upload. */
const BATAS_UNGGAH = 100 * MB;
/** Passwords one Asisten may try, over all their turns and on all workers. */
const MAKS_COBA = 8;
const JEDA_COBA_MS = 15 * 60_000;
const TUNGGU_MS = 60_000;

/** Is this Host header the gate's? A final dot and the case do not matter to DNS, so not here either. */
export const hostGerbang = (host: string | undefined): boolean =>
    (host ?? "").toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "") === HOST_GERBANG;

/** SeeLabs, or null. `IRIS_GERBANG_HULU` names a fake on this computer, and nothing else; the rig has no other. */
export function huluDari(env: NodeJS.ProcessEnv): Hulu | null {
    const palsu = env.IRIS_GERBANG_HULU;
    if (!palsu) return env.IRIS_RIG === "1" ? null : { aman: true, host: HOST_SEELABS, port: 443 };
    const m = /^http:\/\/127\.0\.0\.1:(\d+)\/?$/.exec(palsu);
    return m ? { aman: false, host: "127.0.0.1", port: Number(m[1]) } : null;
}

const berkas = (nama: string, tipe: string) => ({
    isi: readFileSync(new URL(nama, import.meta.url)),
    tipe: `${tipe}; charset=utf-8`,
});
const BERKAS = new Map([
    ["/_iris/bilah.js", berkas("bilah.js", "text/javascript")],
    ["/_iris/masuk.js", berkas("masuk.js", "text/javascript")],
    ["/_iris/gaya.css", berkas("gaya.css", "text/css")],
]);

const BINGKAI = `frame-ancestors 'self' https://${SITE_HOSTS[0]}`;
const CSP_SENDIRI =
    `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src 'self'; ` +
    `base-uri 'none'; form-action 'none'; ${BINGKAI}`;
/** SeeLabs' pages keep their scripts and pictures, also those from other addresses: which ones they use is only known
 *  on the real site. So this keeps them from sending data by script or form, not from asking for a picture elsewhere;
 *  what keeps this host out of IRIS is the Origin check in server/app.ts. */
const CSP_SEELABS =
    `connect-src 'self'; form-action 'self'; frame-src 'self'; worker-src 'none'; object-src 'none'; ` +
    `base-uri 'self'; upgrade-insecure-requests; ${BINGKAI}`;

/** What SeeLabs may know of the browser's request; everything else stays here. */
const KEPALA_MASUK = [
    "accept",
    "accept-language",
    "content-type",
    "user-agent",
    "x-csrf-token",
    "x-livewire",
    "x-livewire-navigate",
    "x-requested-with",
];
const KEPALA_KELUAR = ["content-type", "content-disposition", "content-language"];
const TEKS_TIPE = /^(text\/|image\/svg|application\/([\w.+-]*\+)?(json|javascript|x-javascript|xml))/i;

class TerlaluBesar extends Error {}
async function baca(s: AsyncIterable<unknown>, maks: number): Promise<Buffer> {
    const potong: Buffer[] = [];
    let n = 0;
    for await (const b of s) {
        n += (b as Buffer).length;
        if (n > maks) throw new TerlaluBesar();
        potong.push(b as Buffer);
    }
    return Buffer.concat(potong);
}

function bacaKue(req: http.IncomingMessage): Map<string, string> {
    const m = new Map<string, string>();
    for (const c of (req.headers.cookie ?? "").split(/; */)) {
        const i = c.indexOf("=");
        if (i > 0) m.set(c.slice(0, i), c.slice(i + 1));
    }
    return m;
}
/** SeeLabs' cookie `nama` in this turn, as the browser knows it. */
const namaKue = (g: GiliranBuka, nama: string) => `__Host-sl${g.id}-${Buffer.from(nama).toString("base64url")}`;

/** The browser's sealed cookies of this turn, opened for SeeLabs. */
function kueSeelabs(g: GiliranBuka, kue: Map<string, string>): string {
    const awal = `__Host-sl${g.id}-`;
    const out: string[] = [];
    for (const [k, v] of kue) {
        if (!k.startsWith(awal)) continue;
        const nama = Buffer.from(k.slice(awal.length), "base64url").toString();
        const nilai = buka(g.kunci, "cookie", nama, v);
        if (nilai !== null) out.push(`${nama}=${nilai}`);
    }
    return out.join("; ");
}
/** SeeLabs' cookies, sealed for the browser. Their domain, path and flags are ours. */
function segelKue(g: GiliranBuka, daftar: string[] | undefined): string[] {
    return (daftar ?? []).flatMap((c) => {
        const [nv = "", ...sifat] = c.split(/; */);
        const m = /^([\w.!#$%&'*+^`|~-]{1,100})=([^\s",;\\]{0,3000})$/.exec(nv);
        if (!m) return [];
        const umur = sifat.map((s) => /^max-age=(-?\d+)$/i.exec(s)?.[1]).find((x) => x !== undefined);
        const usia = umur === undefined ? "" : `; Max-Age=${Math.max(0, Number(umur))}`;
        return [`${namaKue(g, m[1])}=${segel(g.kunci, "cookie", m[1], m[2])}; ${SIFAT_KUE}${usia}`];
    });
}

/** Where a redirect of SeeLabs leads inside the gate, or null when it leaves SeeLabs. */
function tujuan(lokasi: string, jalur: string): string | null {
    try {
        const u = new URL(lokasi, ASAL_SEELABS + jalur);
        if (u.hostname !== HOST_SEELABS || u.port || !/^https?:$/.test(u.protocol)) return null;
        // One slash only: two would name another host.
        return `/${(u.pathname + u.search + u.hash).replace(/^[/\\]+/, "")}`;
    } catch {
        return null;
    }
}

/** The path as SeeLabs' router reads it. */
function jalurPolos(p: string): string {
    try {
        p = decodeURIComponent(p);
    } catch {
        /* as it is */
    }
    return p.replace(/^\/+|\/+$/g, "").toLowerCase();
}

export function buatGerbang(o: { toko: Toko; hulu: Hulu | null; periksaMs?: number }) {
    const agen = o.hulu && new (o.hulu.aman ? https : http).Agent({ keepAlive: true });

    /** One of the tries, or false when they are used up. Taken before the password is looked at, so many at once are
     *  counted too. Only in memory: a wrong password is nobody's business later. */
    const ambilCoba = async (nim: string) => {
        for (let n = 0; n < MAKS_COBA; n++)
            if (await pakaiSekali(`gerbang-coba:${nim}:${n}`, JEDA_COBA_MS)) return true;
        return false;
    };

    /** One request to SeeLabs. The address is the gate's, never the caller's. */
    const keSeelabs = (method: string, path: string, headers: http.OutgoingHttpHeaders) =>
        new Promise<{ q: http.ClientRequest; r: Promise<http.IncomingMessage> }>((ok, no) => {
            if (!o.hulu || !agen) return no(Object.assign(new Error("no upstream"), { code: "TANPA_HULU" }));
            const { aman, host, port } = o.hulu;
            const q = (aman ? https : http).request({
                host,
                port,
                method,
                path,
                agent: agen,
                timeout: TUNGGU_MS,
                servername: HOST_SEELABS,
                headers: { ...headers, host: HOST_SEELABS, "accept-encoding": "identity" },
            });
            q.on("timeout", () => q.destroy(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" })));
            const r = new Promise<http.IncomingMessage>((a, b) => q.on("response", a).on("error", b));
            r.catch(() => {}); // the caller may have given up already
            ok({ q, r });
        });

    /** Signs in at SeeLabs as the robot does; the cookies it gives, or why not. */
    async function masukSeelabs(
        g: GiliranBuka,
        nim: string,
        sandi: string,
        ua: string,
    ): Promise<{ ke: string; kue: string[] } | "ditolak" | "galat"> {
        const simpan = new Map<string, string>();
        const ingat = (r: http.IncomingMessage) => {
            for (const c of r.headers["set-cookie"] ?? []) {
                const nv = c.split(";")[0];
                simpan.set(nv.slice(0, nv.indexOf("=")), c);
            }
        };
        const kue = () => [...simpan.values()].map((c) => c.split(";")[0]).join("; ");
        const awal = await keSeelabs("GET", "/", { "user-agent": ua });
        awal.q.end();
        const r1 = await awal.r;
        ingat(r1);
        const token = tokenMasuk(await baca(r1, MB));
        if (!token) return "galat";
        const badan = new URLSearchParams({
            _token: token,
            username: nim,
            password: sandi,
            role: "asisten",
        }).toString();
        const kirim = await keSeelabs("POST", "/login", {
            "user-agent": ua,
            cookie: kue(),
            origin: ASAL_SEELABS,
            referer: `${ASAL_SEELABS}/`,
            "content-type": "application/x-www-form-urlencoded",
            "content-length": Buffer.byteLength(badan),
        });
        kirim.q.end(badan);
        const r2 = await kirim.r;
        r2.resume();
        ingat(r2);
        const ke = r2.headers.location && tujuan(r2.headers.location, "/login");
        if (!ke) return "galat";
        return /^\/asisten\b/.test(ke) ? { ke, kue: segelKue(g, [...simpan.values()]) } : "ditolak";
    }

    return async function tangani(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
        let lang: Lang = "id";
        const kepala = (h: Record<string, string>) => {
            for (const [k, v] of Object.entries(h)) res.setHeader(k, v);
        };
        const kirim = (status: number, isi: string | Buffer, tipe = "text/html; charset=utf-8") => {
            if (res.headersSent) return void res.destroy();
            res.statusCode = status;
            kepala({ "Content-Type": tipe, "Content-Security-Policy": CSP_SENDIRI });
            res.end(req.method === "HEAD" ? undefined : isi);
            if (!req.complete) req.unpipe().resume();
        };
        const json = (status: number, isi: object) =>
            kirim(status, JSON.stringify(isi), "application/json; charset=utf-8");
        const pesan = (status: number, judul: string, isi: string, alamat?: string) =>
            kirim(status, halamanPesan(lang, judul, isi, alamat));

        try {
            kepala({
                "Cache-Control": "no-store",
                "Referrer-Policy": "same-origin",
                "Strict-Transport-Security": "max-age=63072000",
                "X-Content-Type-Options": "nosniff",
                "X-Robots-Tag": "noindex",
            });
            const method = req.method ?? "";
            if (!["GET", "HEAD", "POST"].includes(method)) return kirim(405, "", "text/plain");
            const url = new URL(`${ASAL}/`);
            // Only what stands after the host is taken, whatever host the request line names.
            const m = /^(?:[a-z]+:\/\/[^/?#]*)?(\/[^?#]*)?(\?[^#]*)?/i.exec(req.url ?? "/");
            url.pathname = m?.[1] ?? "/";
            url.search = m?.[2] ?? "";
            const jalur = url.pathname;
            const kue = bacaKue(req);
            const minta = url.searchParams.get("l") ?? /^\d+\.(\w\w)\./.exec(kue.get(KUE) ?? "")?.[1];
            if (minta === "en") lang = minta;
            const t = TEKS[lang];

            const tulis = method === "POST";
            if (tulis && req.headers.origin !== ASAL) return pesan(403, t.ditolakJudul, t.ditolakIsi);

            // ---- what anybody may fetch: the empty bar, and its files
            const statis = BERKAS.get(jalur);
            if (!tulis && statis) return kirim(200, statis.isi, statis.tipe);
            // A visit in a tab of its own gets the bar too, with the page inside, so the turn is always in sight.
            if (!tulis && (jalur === "/_iris/" || req.headers["sec-fetch-dest"] === "document"))
                return kirim(200, halamanBilah(lang));

            // ---- the turn
            const milikku = async (): Promise<KeadaanGerbang & { giliran: GiliranBuka }> => {
                const k = await o.toko.keadaan();
                const g = k.giliran;
                if (!g || !k.set.nyala || bacaCookieMasuk(kue.get(KUE), g) === null) throw new Berakhir();
                return { ...k, giliran: g };
            };
            const kabar = (k: KeadaanGerbang & { giliran: GiliranBuka }, aktif: Date) => {
                const diam = aktif.getTime() + k.set.diamMenit * 60_000;
                const paling = paksaBerakhir(k.giliran.mulai);
                return {
                    ok: true,
                    kode: k.giliran.kode,
                    mulai: k.giliran.mulai.toISOString(),
                    sisaMs: Math.min(diam, paling) - Date.now(),
                    tetap: paling <= diam,
                    ingatMs: k.set.ingatMenit * 60_000,
                };
            };

            if (jalur.startsWith("/_iris/")) {
                if (!tulis) return pesan(404, t.ditolakJudul, t.ditolakIsi);
                const isi = JSON.parse((await baca(req, 16 * 1024)).toString("utf8") || "{}") as Record<
                    string,
                    unknown
                >;
                if (jalur === "/_iris/masuk") {
                    const k = await o.toko.keadaan();
                    const g = k.giliran;
                    const tiket = g && k.set.nyala && bacaTiket(isi.tiket, g, Date.now());
                    if (!tiket || !(await pakaiSekali(`gerbang:${tiket.nonce}`, 120_000)))
                        return json(401, { ok: false, kode: "berakhir" });
                    const l = isi.lang === "en" ? isi.lang : "id";
                    const basi = [...kue.keys()].filter(
                        (n) => /^__Host-sl\d+-[\w-]+$/.test(n) && !n.startsWith(`__Host-sl${g.id}-`),
                    );
                    res.setHeader("Set-Cookie", [
                        `${KUE}=${buatCookieMasuk(g, l)}; ${SIFAT_KUE}`,
                        ...basi.map((n) => `${n}=; ${SIFAT_KUE}; Max-Age=0`),
                    ]);
                    // What an earlier turn's pages kept in this browser goes, but not under a second tab of this one.
                    if (bacaCookieMasuk(kue.get(KUE), g) === null) res.setHeader("Clear-Site-Data", '"storage"');
                    return json(200, kabar({ ...k, giliran: g }, g.aktif));
                }
                const k = await milikku();
                const g = k.giliran;
                if (jalur === "/_iris/denyut") {
                    const aktif = isi.aktif === true;
                    await o.toko.denyut(g.id, aktif);
                    return json(200, kabar(k, aktif ? new Date() : g.aktif));
                }
                if (jalur === "/_iris/tutup") {
                    await o.toko.tutup(g.id);
                    return json(200, { ok: true });
                }
                if (jalur === "/_iris/selesai") {
                    await o.toko.akhiri(g.id, "selesai");
                    res.setHeader("Clear-Site-Data", '"storage"');
                    return json(200, { ok: true });
                }
                if (jalur === "/_iris/login") {
                    // Each key works once, so a "no" brings the next one.
                    const tidak = (kode: string) =>
                        json(200, { ok: false, kode, kunci: kunciLogin(g.kunci, Date.now()) });
                    const s = bukaLogin(g.kunci, isi, Date.now());
                    if (!s || !(await pakaiSekali(`gerbang-login:${s.nonce}`, s.exp - Date.now() + 60_000)))
                        return tidak("kedaluwarsa");
                    if (!(await ambilCoba(g.nim))) return json(200, { ok: false, kode: "terlalu_sering" });
                    const h = await masukSeelabs(g, s.nim, s.sandi, String(req.headers["user-agent"] ?? "")).catch(
                        (e: unknown) => {
                            catatGalat(e);
                            return "tak_terjangkau" as const;
                        },
                    );
                    if (typeof h === "string") return tidak(h);
                    await milikku(); // it may have ended while SeeLabs was thinking
                    res.setHeader("Set-Cookie", h.kue);
                    return json(200, { ok: true, ke: h.ke });
                }
                return json(404, { ok: false, kode: "tidak_ditemukan" });
            }

            // ---- SeeLabs
            const { giliran: g } = await milikku();
            if (tulis && jalurPolos(jalur) === "login") return pesan(403, t.ditolakJudul, t.ditolakIsi);

            const ke: http.OutgoingHttpHeaders = {};
            for (const n of KEPALA_MASUK) if (req.headers[n] !== undefined) ke[n] = req.headers[n];
            const sesi = kueSeelabs(g, kue);
            if (sesi) ke.cookie = sesi;
            if (tulis) ke.origin = ASAL_SEELABS;
            const dari = req.headers.referer;
            if (dari?.startsWith(`${ASAL}/`) && !dari.startsWith(`${ASAL}/_iris/`))
                ke.referer = ASAL_SEELABS + dari.slice(ASAL.length);

            // Text goes in whole, with the host name changed back; a file goes through as it comes.
            const tipe = String(req.headers["content-type"] ?? "");
            const teksMasuk = /^application\/(x-www-form-urlencoded|([\w.+-]*\+)?json)/i.test(tipe);
            const badan = tulis && teksMasuk ? untukSeelabs(await baca(req, BATAS_TEKS)) : null;
            if (badan) ke["content-length"] = badan.length;
            else if (tulis) {
                const n = Number(req.headers["content-length"]);
                if (n > BATAS_UNGGAH) return pesan(413, t.galatJudul, t.besar);
                if (Number.isInteger(n)) ke["content-length"] = n;
            }

            const cari = untukSeelabs(Buffer.from(url.search, "latin1")).toString("latin1");
            const { q, r } = await keSeelabs(method, jalur + cari, ke);
            if (res.destroyed) return void q.destroy(); // gone already: "close" will not come again
            // While it runs, the turn is looked at again and again: over means cut, on both sides.
            const jaga = setInterval(() => {
                void milikku().catch(() => {
                    q.destroy();
                    res.destroy();
                });
            }, o.periksaMs ?? 5000);
            res.on("close", () => {
                clearInterval(jaga);
                if (!res.writableFinished) q.destroy();
            });
            if (tulis && !badan) {
                let n = 0;
                req.on("data", (b: Buffer) => (n += b.length) > BATAS_UNGGAH && q.destroy(new TerlaluBesar()));
                req.pipe(q);
            } else q.end(badan ?? undefined);

            const a = await r;
            const tipeKeluar = String(a.headers["content-type"] ?? "");
            const lokasi = a.headers.location;
            if (lokasi && (a.statusCode ?? 0) >= 300 && (a.statusCode ?? 0) < 400) {
                a.resume();
                const dalam = tujuan(lokasi, jalur);
                if (dalam === null) {
                    let alamat = "";
                    try {
                        alamat = new URL(lokasi, ASAL_SEELABS).host;
                    } catch {
                        /* unreadable: the page says enough */
                    }
                    return pesan(502, t.luar, t.luarIsi, alamat);
                }
                await milikku();
                res.setHeader("Set-Cookie", segelKue(g, a.headers["set-cookie"]));
                res.setHeader("Location", dalam);
                return kirim(a.statusCode!, "");
            }

            const lampiran = /^\s*attachment/i.test(String(a.headers["content-disposition"] ?? ""));
            const teks = TEKS_TIPE.test(tipeKeluar) && !lampiran && method !== "HEAD";
            let isi: Buffer | null = null;
            if (teks) {
                if (a.headers["content-encoding"] && a.headers["content-encoding"] !== "identity") {
                    a.destroy();
                    return pesan(502, t.galatJudul, t.bentuk);
                }
                isi = await baca(a, BATAS_TEKS);
                await milikku();
                const html = /^text\/html/i.test(tipeKeluar);
                if (html && halamanMasukSeelabs(isi))
                    return kirim(200, halamanMasuk(lang, g.nim, kunciLogin(g.kunci, Date.now())));
                if (html || /json/i.test(tipeKeluar)) isi = tanpaSandi(isi);
                isi = untukPeramban(isi);
            }
            res.statusCode = a.statusCode ?? 502;
            for (const n of KEPALA_KELUAR) if (a.headers[n] !== undefined) res.setHeader(n, a.headers[n] as string);
            res.setHeader("Content-Security-Policy", CSP_SEELABS);
            // Scripts, styles and fonts are the same for everyone; only this browser may keep them, and not for long.
            if (
                res.statusCode === 200 &&
                !tulis &&
                /^(text\/css|font\/|application\/(font|x-font)|(text|application)\/(x-)?javascript)/i.test(tipeKeluar)
            )
                res.setHeader("Cache-Control", "private, max-age=3600");
            const kueBaru = segelKue(g, a.headers["set-cookie"]);
            if (kueBaru.length) res.setHeader("Set-Cookie", kueBaru);
            if (isi) return void res.end(isi);
            if (a.headers["content-length"]) res.setHeader("Content-Length", a.headers["content-length"]);
            if (a.headers["content-encoding"]) res.setHeader("Content-Encoding", a.headers["content-encoding"]);
            a.on("error", () => res.destroy()).on("aborted", () => res.destroy());
            a.pipe(res);
        } catch (e) {
            const t = TEKS[lang];
            if (e instanceof Berakhir) {
                if (String(req.url).includes("/_iris/")) return json(401, { ok: false, kode: "berakhir" });
                return pesan(403, t.berakhir, t.berakhirIsi);
            }
            if (e instanceof TerlaluBesar) return pesan(413, t.galatJudul, t.besar);
            if (e instanceof SyntaxError) return json(400, { ok: false, kode: "json_tidak_sah" });
            catatGalat(e);
            return pesan(502, t.galatJudul, t.tak_terjangkau);
        }
    };
}

class Berakhir extends Error {}

/** Only the kind of fault: an address, a header or a body could hold what must not be written down. */
function catatGalat(e: unknown): void {
    const { code, name } = (e ?? {}) as { code?: unknown; name?: unknown };
    console.error("[gerbang] SeeLabs request failed:", String(code ?? name ?? "unknown").slice(0, 60));
}
