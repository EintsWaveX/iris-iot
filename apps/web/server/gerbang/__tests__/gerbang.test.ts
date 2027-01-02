/** The SeeLabs gate against a fake SeeLabs: what works, and what an attacker, a next user or a bad SeeLabs may not do. */
import { execFileSync } from "node:child_process";
import { createCipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";
import http from "node:http";
import net, { type AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buatTiket, INFO_LOGIN, kunciGiliran } from "../../../api/_lib/seelabs/gate-crypto";
import { lupakanBersama } from "../../../api/_lib/shared/workers";
import { HOST_SEELABS } from "../../../src/lib/hosts";
import { BAWAAN_GERBANG } from "../../../src/lib/seelabs/gate";
import type { GiliranBuka, KeadaanGerbang } from "../../../api/_lib/seelabs/gate-turns";
import { buatGerbang, hostGerbang, huluDari, type Toko } from "../gerbang";
import { tanpaSandi, tokenMasuk } from "../tulis";
import { buatPalsu, ORANG } from "./seelabs-palsu";

const HOST = "seelabs.irisiotlab.com";
const ASAL = `https://${HOST}`;
const [NIM, SANDI] = Object.entries(ORANG)[0];

let palsu: ReturnType<typeof buatPalsu>;
let gerbang: http.Server;
let hulu: ReturnType<typeof huluDari>;
let keadaan: KeadaanGerbang;
const akhir: string[] = [];
const denyut: boolean[] = [];
let log: string[] = [];

const toko: Toko = {
    keadaan: async () => keadaan,
    denyut: async (_id, aktif) => void denyut.push(aktif),
    tutup: async () => void akhir.push("tutup"),
    akhiri: async (_id, cara) => {
        akhir.push(cara);
        keadaan = { ...keadaan, giliran: null };
        return true;
    },
};
const port = (s: http.Server) => (s.address() as AddressInfo).port;
const dengar = (s: http.Server) => new Promise<void>((ok) => s.listen(0, "127.0.0.1", ok));

let id = 0;
/** A new turn begins (the one before is over, as the lock guarantees). */
function giliranBaru(): GiliranBuka {
    const kini = new Date();
    const g = {
        id: ++id,
        nim: NIM,
        kode: "ABC",
        nama: "Asisten Contoh",
        kunci: kunciGiliran(),
        mulai: kini,
        aktif: kini,
        denyut: kini,
        tutup: null,
    };
    keadaan = { set: { ...BAWAAN_GERBANG, nyala: true }, giliran: g };
    return g;
}

interface Jawab {
    s: number;
    h: http.IncomingHttpHeaders;
    b: Buffer;
    t: string;
    j: Record<string, never> & { ok?: boolean; kode?: string; ke?: string };
}
/** A browser that keeps its cookies for the gate's address. */
function peramban() {
    const kue = new Map<string, string>();
    const minta = (
        jalur: string,
        o: { method?: string; body?: string | Buffer; h?: Record<string, string | undefined> } = {},
    ) =>
        new Promise<Jawab>((ok, no) => {
            const method = o.method ?? (o.body === undefined ? "GET" : "POST");
            const headers: Record<string, string> = {
                host: HOST,
                cookie: [...kue].map(([k, v]) => `${k}=${v}`).join("; "),
            };
            if (method === "POST") headers.origin = ASAL;
            for (const [k, v] of Object.entries(o.h ?? {})) {
                if (v === undefined) delete headers[k];
                else headers[k] = v;
            }
            const r = http.request({ host: "127.0.0.1", port: port(gerbang), path: jalur, method, headers }, (res) => {
                const p: Buffer[] = [];
                res.on("data", (c: Buffer) => p.push(c));
                res.on("error", no);
                res.on("end", () => {
                    for (const c of res.headers["set-cookie"] ?? []) {
                        const [nv, ...a] = c.split("; ");
                        const i = nv.indexOf("=");
                        if (a.includes("Max-Age=0")) kue.delete(nv.slice(0, i));
                        else kue.set(nv.slice(0, i), nv.slice(i + 1));
                    }
                    const b = Buffer.concat(p);
                    const t = b.toString("utf8");
                    let j = {} as Jawab["j"];
                    try {
                        j = JSON.parse(t) as Jawab["j"];
                    } catch {
                        /* a page */
                    }
                    ok({ s: res.statusCode ?? 0, h: res.headers, b, t, j });
                });
            });
            r.on("error", no);
            r.end(o.body);
        });
    const json = (jalur: string, isi: unknown, h: Record<string, string | undefined> = {}) =>
        minta(jalur, { body: JSON.stringify(isi), h: { "content-type": "application/json", ...h } });
    return { kue, minta, json };
}

/** What server/gerbang/masuk.js sends. */
function segelLogin(halaman: string, nim: string, sandi: string) {
    const pub = Buffer.from(/data-pub="([\w-]+)"/.exec(halaman)![1], "base64url");
    const segel = /data-segel="([\w-]+)"/.exec(halaman)![1];
    const e = createECDH("prime256v1");
    const epk = e.generateKeys();
    const k = Buffer.from(hkdfSync("sha256", e.computeSecret(pub), Buffer.concat([pub, epk]), INFO_LOGIN, 32));
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", k, iv);
    const isi = Buffer.concat([c.update(JSON.stringify({ nim, sandi })), c.final(), c.getAuthTag()]);
    return {
        segel,
        epk: epk.toString("base64url"),
        iv: iv.toString("base64url"),
        isi: isi.toString("base64url"),
    };
}

/** The same test against a gate set up another way. */
async function gerbangLain<T>(o: Partial<Parameters<typeof buatGerbang>[0]>, kerja: () => Promise<T>): Promise<T> {
    const s = http.createServer(buatGerbang({ toko, hulu, ...o }));
    await dengar(s);
    const asli = gerbang;
    gerbang = s;
    try {
        return await kerja();
    } finally {
        gerbang = asli;
        s.closeAllConnections();
        s.close();
    }
}

async function masuk() {
    const g = giliranBaru();
    const p = peramban();
    const tiket = buatTiket(g, Date.now());
    const r = await p.json("/_iris/masuk", { tiket, lang: "id" });
    return { ...p, g, tiket, r };
}
async function masukSeelabs() {
    const p = await masuk();
    const login = segelLogin((await p.minta("/")).t, NIM, SANDI);
    return { ...p, login, l: await p.json("/_iris/login", login) };
}

beforeAll(async () => {
    process.env.SESSION_SECRET = "r".repeat(40);
    palsu = buatPalsu();
    await dengar(palsu.server);
    hulu = huluDari({ IRIS_GERBANG_HULU: `http://127.0.0.1:${port(palsu.server)}` });
    gerbang = http.createServer(buatGerbang({ toko, hulu, periksaMs: 50 }));
    await dengar(gerbang);
});
afterAll(() => {
    gerbang.closeAllConnections();
    gerbang.close();
    palsu.server.closeAllConnections();
    palsu.server.close();
});
beforeEach(() => {
    palsu.minta.length = akhir.length = denyut.length = 0;
    lupakanBersama();
    log = [];
    for (const k of ["log", "warn", "error"] as const)
        vi.spyOn(console, k).mockImplementation((...a: unknown[]) => void log.push(a.map(String).join(" ")));
});
afterEach(() => vi.restoreAllMocks());

describe("whose gate this is", () => {
    it("is the host's, however it is written", () => {
        for (const h of [HOST, `${HOST}:443`, HOST.toUpperCase(), `${HOST}.`]) expect(hostGerbang(h)).toBe(true);
        for (const h of [undefined, "", "irisiotlab.com", `x.${HOST}`, `${HOST}.contoh.test`])
            expect(hostGerbang(h)).toBe(false);
    });
    it("reaches one address: SeeLabs, or a fake on this computer", () => {
        expect(huluDari({})).toMatchObject({
            aman: true,
            host: "seelabs.telkomuniversity.ac.id",
            port: 443,
        });
        expect(huluDari({ IRIS_GERBANG_HULU: "http://127.0.0.1:9797" })).toMatchObject({
            aman: false,
            host: "127.0.0.1",
            port: 9797,
        });
        for (const u of [
            "http://10.0.0.5",
            "http://10.0.0.5:80",
            "http://127.0.0.1:80@contoh.test",
            "https://contoh.test",
            "http://127.0.0.1.contoh.test",
            "omong",
        ])
            expect(huluDari({ IRIS_GERBANG_HULU: u })).toBeNull();
        expect(huluDari({ IRIS_RIG: "1" })).toBeNull();
    });
});

describe("without a turn", () => {
    it("nothing reaches SeeLabs", async () => {
        giliranBaru();
        const p = peramban();
        for (const j of ["/", "/asisten", "/build/app.css", "/api/sehat", "/_iris/tidak-ada"]) {
            const r = await p.minta(j);
            expect(r.s, j).toBeGreaterThanOrEqual(400);
            expect(r.t).not.toContain("ABC");
        }
        expect((await p.minta("/asisten", { body: "a=1" })).s).toBe(403);
        expect((await p.json("/_iris/denyut", { aktif: true })).s).toBe(401);
        expect(palsu.minta).toHaveLength(0);
    });
    it("a gate that is switched off is shut, whoever still has a turn", async () => {
        const p = await masuk();
        const g = keadaan.giliran!;
        keadaan = { ...keadaan, set: { ...keadaan.set, nyala: false } };
        expect((await p.minta("/")).s).toBe(403);
        expect((await p.json("/_iris/masuk", { tiket: buatTiket(g, Date.now()), lang: "id" })).s).toBe(401);
        expect(palsu.minta).toHaveLength(0);
    });
    it("a ticket opens it once, for the turn it was made for", async () => {
        const a = await masuk();
        expect(a.r.j).toMatchObject({ ok: true, kode: "ABC" });
        expect((await peramban().json("/_iris/masuk", { tiket: a.tiket, lang: "id" })).s).toBe(401);
        const lama = giliranBaru();
        giliranBaru();
        expect((await peramban().json("/_iris/masuk", { tiket: buatTiket(lama, Date.now()), lang: "id" })).s).toBe(401);
        keadaan = { ...keadaan, giliran: null };
        expect((await peramban().json("/_iris/masuk", { tiket: a.tiket })).s).toBe(401);
    });
    it("what SeeLabs kept in the browser is cleared at a new turn, not at a second tab of the same one", async () => {
        const p = await masuk();
        expect(p.r.h["clear-site-data"]).toBe('"storage"');
        const lagi = await p.json("/_iris/masuk", { tiket: buatTiket(p.g, Date.now()), lang: "id" });
        expect([lagi.j.ok, lagi.h["clear-site-data"]]).toEqual([true, undefined]);
    });
    it("the time left is the turn's, also near its longest", async () => {
        const p = await masuk();
        p.g.mulai = new Date(Date.now() - 179 * 60_000);
        const j = (await p.json("/_iris/denyut", { aktif: true })).j as unknown as {
            sisaMs: number;
            tetap: boolean;
        };
        expect(j.tetap).toBe(true); // "Masih Dipakai" would change nothing
        expect(j.sisaMs).toBeGreaterThan(50_000);
        expect(j.sisaMs).toBeLessThan(61_000);
    });
    it("the cookie is this host's alone, and no script or other site can use it", async () => {
        const a = await masuk();
        const [c] = a.r.h["set-cookie"]!;
        expect(c).toMatch(/^__Host-gerbang=[^;]+; Path=\/; Secure; HttpOnly; SameSite=Strict$/);
    });
});

describe("a turn", () => {
    it("shows the gate's own sign-in page, never SeeLabs'", async () => {
        const p = await masuk();
        const r = await p.minta("/");
        expect(r.s).toBe(200);
        expect(r.t).toContain("/_iris/masuk.js");
        expect(r.t).not.toContain("_token");
        expect(r.h["set-cookie"]).toBeUndefined();
        expect((await p.minta("/asisten")).h.location).toBe("/");
    });
    it("signs in with a sealed password and lets the person work", async () => {
        const p = await masukSeelabs();
        expect(p.l.j).toEqual({ ok: true, ke: "/asisten" });
        const f = new URLSearchParams(palsu.minta.find((m) => m.url === "/login")!.badan.toString());
        expect([f.get("username"), f.get("password"), f.get("role")]).toEqual([NIM, SANDI, "asisten"]);
        const r = await p.minta("/asisten");
        expect(r.t).toContain(`Selamat Datang, ${NIM}`);
        expect(r.t).toContain(`href="${ASAL}/asisten/input"`);
        expect(r.t).not.toContain("telkomuniversity");
    });
    it("says so when SeeLabs refuses, and stops guessing", async () => {
        const p = await masuk();
        for (let i = 0; i < 8; i++) {
            const s = segelLogin((await p.minta("/")).t, NIM, "salah");
            expect((await p.json("/_iris/login", s)).j).toMatchObject({ ok: false, kode: "ditolak" });
        }
        palsu.minta.length = 0;
        const s = segelLogin((await p.minta("/")).t, NIM, SANDI);
        expect((await p.json("/_iris/login", s)).j.kode).toBe("terlalu_sering");
        expect(palsu.minta.some((m) => m.url === "/login")).toBe(false);
        // Another turn does not start the count again.
        const r2 = await masuk();
        const s2 = segelLogin((await r2.minta("/")).t, NIM, SANDI);
        expect((await r2.json("/_iris/login", s2)).j.kode).toBe("terlalu_sering");
    });
    it("counts tries that come all at once one by one", async () => {
        const q = await masuk();
        const semua = [];
        for (let i = 0; i < 12; i++) semua.push(segelLogin((await q.minta("/")).t, NIM, "salah"));
        const r = await Promise.all(semua.map((x) => q.json("/_iris/login", x)));
        expect(r.filter((x) => x.j.kode === "ditolak")).toHaveLength(8);
    });
    it("a refused try brings the key for the next one", async () => {
        const p = await masuk();
        const r = await p.json("/_iris/login", segelLogin((await p.minta("/")).t, NIM, "salah"));
        const k = (r.j as unknown as { kunci: { pub: string; segel: string } }).kunci;
        const lagi = segelLogin(`data-pub="${k.pub}" data-segel="${k.segel}"`, NIM, SANDI);
        expect((await p.json("/_iris/login", lagi)).j).toEqual({ ok: true, ke: "/asisten" });
    });
    it("saves through Livewire, whose checksum survives the changed address", async () => {
        const p = await masukSeelabs();
        const h = (await p.minta("/asisten/input")).t;
        const token = /data-csrf="(\w+)"/.exec(h)![1];
        const snapshot = /wire:snapshot="([^"]+)"/.exec(h)![1].replaceAll("&quot;", '"').replaceAll("&amp;", "&");
        expect(snapshot).toContain(HOST);
        const kirim = (nilai: string, s: string) =>
            p.json(
                "/livewire/update",
                {
                    _token: token,
                    components: [{ snapshot: s, updates: { nilai }, calls: [{ method: "simpan" }] }],
                },
                { "x-livewire": "" },
            );
        const r = await kirim("87 é 🎓", snapshot);
        expect(r.s).toBe(200);
        expect(palsu.nilai[NIM]).toBe("87 é 🎓");
        const lagi = (JSON.parse(r.t) as { components: { snapshot: string }[] }).components[0].snapshot;
        expect((await kirim("88", lagi)).s).toBe(200);
        expect(palsu.minta.at(-1)!.kepala).toMatchObject({
            "x-livewire": "",
            origin: "https://seelabs.telkomuniversity.ac.id",
            host: "seelabs.telkomuniversity.ac.id",
        });
    });
    it("sends a file byte for byte, to the signed address SeeLabs gave", async () => {
        const p = await masukSeelabs();
        const h = (await p.minta("/asisten/input")).t;
        const token = /data-csrf="(\w+)"/.exec(h)![1];
        const snapshot = /wire:snapshot="([^"]+)"/.exec(h)![1].replaceAll("&quot;", '"');
        const m = await p.json("/livewire/update", {
            _token: token,
            components: [{ snapshot, updates: {}, calls: [{ method: "_startUpload" }] }],
        });
        const url = new URL(/"url":"([^"]+)"/.exec(m.t)![1]);
        expect(url.host).toBe(HOST);
        const isi = Buffer.concat([Buffer.from(`--b\r\n\r\n${HOST} `), randomBytes(200_000), Buffer.from("\r\n--b--")]);
        const r = await p.minta(url.pathname + url.search, {
            body: isi,
            h: { "content-type": "multipart/form-data; boundary=b" },
        });
        expect(r.s).toBe(200);
        expect(palsu.berkas.at(-1)!.equals(isi)).toBe(true);
    });
    it("hands downloads over as they are", async () => {
        const p = await masukSeelabs();
        const x = await p.minta("/asisten/unduh");
        expect([...x.b]).toEqual([0, 255, 10, 13, 128]);
        expect(x.h["content-disposition"]).toBe('attachment; filename="nilai.xlsx"');
        expect((await p.minta("/asisten/csv")).t).toContain("seelabs.telkomuniversity.ac.id");
    });
    it("passes on SeeLabs' own errors", async () => {
        const p = await masukSeelabs();
        expect((await p.minta("/asisten/tidak-ada")).s).toBe(404);
    });
    it("counts a key or a click, and nothing else", async () => {
        const p = await masuk();
        const r = await p.json("/_iris/denyut", { aktif: false });
        expect(r.j).toMatchObject({ ok: true, kode: "ABC", ingatMs: 120_000 });
        expect((r.j as unknown as { sisaMs: number }).sisaMs).toBeGreaterThan(14 * 60_000);
        await p.json("/_iris/denyut", { aktif: true });
        await p.minta("/asisten");
        expect(denyut).toEqual([false, true]);
        await p.minta("/_iris/tutup", { method: "POST" });
        expect(akhir).toEqual(["tutup"]);
    });
    it("a visit in a tab of its own gets the bar around the page, which itself says nothing", async () => {
        const p = peramban();
        const r = await p.minta("/asisten/input?a=1", { h: { "sec-fetch-dest": "document" } });
        expect(r.s).toBe(200);
        expect(r.t).toContain("/_iris/bilah.js");
        expect(r.t).not.toContain("ABC");
        expect(palsu.minta).toHaveLength(0);
    });
});

describe("after a turn", () => {
    it("the very next request is refused, and SeeLabs is not asked", async () => {
        const p = await masukSeelabs();
        expect((await p.json("/_iris/selesai", {})).j.ok).toBe(true);
        expect(akhir).toEqual(["selesai"]);
        palsu.minta.length = 0;
        expect((await p.minta("/asisten")).s).toBe(403);
        expect((await p.json("/_iris/denyut", { aktif: true })).s).toBe(401);
        expect(palsu.minta).toHaveLength(0);
    });
    it("the next person starts signed out, even in the same browser", async () => {
        const p = await masukSeelabs();
        const lama = new Map(p.kue);
        const g = giliranBaru();
        expect((await p.minta("/asisten")).s).toBe(403);
        // The new ticket in the old browser: the old session does not come along, and its cookies are cleared.
        const r = await p.json("/_iris/masuk", { tiket: buatTiket(g, Date.now()), lang: "en" });
        expect(r.h["set-cookie"]!.filter((c) => c.includes("Max-Age=0")).length).toBe(2);
        expect((await p.minta("/asisten")).h.location).toBe("/");
        // The old cookies renamed for the new turn do not open either.
        for (const [k, v] of lama)
            if (k.startsWith("__Host-sl")) p.kue.set(k.replace(/^__Host-sl\d+/, `__Host-sl${g.id}`), v);
        palsu.minta.length = 0;
        expect((await p.minta("/asisten")).h.location).toBe("/");
        expect(palsu.minta[0].kepala.cookie).toBeUndefined();
    });
    it("cuts a download that is still running", async () => {
        const p = await masukSeelabs();
        const mulai = Date.now();
        const jalan = p.minta("/asisten/lambat").then(
            () => "selesai",
            () => "putus",
        );
        setTimeout(() => (keadaan = { ...keadaan, giliran: null }), 100);
        expect(await jalan).toBe("putus");
        expect(Date.now() - mulai).toBeLessThan(2000);
    });
    it("hands out no session when the turn ended during the sign-in", async () => {
        const p = await masuk();
        const login = segelLogin((await p.minta("/")).t, NIM, SANDI);
        let ke = 0;
        const habis = async () => (ke++ ? { ...keadaan, giliran: null } : keadaan);
        await gerbangLain({ toko: { ...toko, keadaan: habis } }, async () => {
            const r = await p.json("/_iris/login", login);
            expect([r.s, r.h["set-cookie"]]).toEqual([401, undefined]);
        });
    });
    it("a visit broken off at once leaves nothing running", async () => {
        let tanya = 0;
        const lambat = async () => {
            tanya++;
            await new Promise((ok) => setTimeout(ok, 20));
            return keadaan;
        };
        await gerbangLain({ periksaMs: 20, toko: { ...toko, keadaan: lambat } }, async () => {
            const p = await masuk();
            const cookie = [...p.kue].map(([k, v]) => `${k}=${v}`).join("; ");
            await Promise.all(
                Array.from({ length: 10 }, async () => {
                    const s = net.connect(port(gerbang), "127.0.0.1");
                    s.write(`GET /asisten HTTP/1.1\r\nHost: ${HOST}\r\nCookie: ${cookie}\r\n\r\n`);
                    await new Promise((ok) => setTimeout(ok, 8));
                    s.destroy();
                }),
            );
            await new Promise((ok) => setTimeout(ok, 150));
            tanya = 0;
            await new Promise((ok) => setTimeout(ok, 150));
            expect(tanya).toBe(0);
        });
    });
    it("does not deliver a page that SeeLabs was still making", async () => {
        // No regular look at the turn here, so only the one before sending can stop it.
        await gerbangLain({ periksaMs: 60_000 }, async () => {
            const p = await masukSeelabs();
            const jalan = p.minta("/asisten/tidur");
            setTimeout(() => (keadaan = { ...keadaan, giliran: null }), 100);
            const r = await jalan;
            expect([r.s, r.t.includes("rahasia")]).toEqual([403, false]);
        });
    });
});

describe("what may not come through", () => {
    it("only GET, HEAD and POST, and a write only from the gate's own page", async () => {
        const p = await masukSeelabs();
        palsu.minta.length = 0;
        for (const method of ["PUT", "DELETE", "PATCH", "OPTIONS", "TRACE"])
            expect((await p.minta("/asisten", { method })).s, method).toBe(405);
        for (const origin of ["https://irisiotlab.com", `http://${HOST}`, `${ASAL}.contoh.test`, "null", undefined]) {
            expect((await p.minta("/logout", { body: "x=1", h: { origin } })).s, origin).toBe(403);
            expect((await p.json("/_iris/selesai", {}, { origin })).s, origin).toBe(403);
        }
        expect(palsu.minta).toHaveLength(0);
        expect(akhir).toEqual([]);
    });
    it("a readable password is not passed on", async () => {
        const p = await masuk();
        for (const j of ["/login", "/login/", "/%6Cogin", "//login"])
            expect(
                (
                    await p.minta(j, {
                        body: `username=${NIM}&password=${SANDI}`,
                        h: { "content-type": "application/x-www-form-urlencoded" },
                    })
                ).s,
                j,
            ).toBe(403);
        expect(palsu.minta).toHaveLength(0);
    });
    it("a sealed password works once, for this turn", async () => {
        const p = await masukSeelabs();
        palsu.minta.length = 0;
        expect((await p.json("/_iris/login", p.login)).j).toMatchObject({
            ok: false,
            kode: "kedaluwarsa",
        });
        const lain = await masuk();
        expect((await lain.json("/_iris/login", p.login)).j).toMatchObject({
            ok: false,
            kode: "kedaluwarsa",
        });
        expect((await lain.json("/_iris/login", { segel: 1 })).j).toMatchObject({
            ok: false,
            kode: "kedaluwarsa",
        });
        expect(palsu.minta).toHaveLength(0);
    });
    it("no other address, whatever the request line says", async () => {
        const p = await masukSeelabs();
        const kue = [...p.kue].map(([k, v]) => `${k}=${v}`).join("; ");
        const mentah = (baris: string) =>
            new Promise<string>((ok) => {
                const s = net.connect(port(gerbang), "127.0.0.1", () =>
                    s.write(`${baris}\r\nHost: ${HOST}\r\nCookie: ${kue}\r\nConnection: close\r\n\r\n`),
                );
                let t = "";
                s.on("data", (d) => (t += d))
                    .on("close", () => ok(t))
                    .on("error", () => ok(t));
            });
        palsu.minta.length = 0;
        for (const b of [
            "GET http://169.254.169.254/latest HTTP/1.1",
            "GET //contoh.test/x HTTP/1.1",
            "GET /../../x HTTP/1.1",
            "GET /a\\b HTTP/1.1",
            "CONNECT contoh.test:443 HTTP/1.1",
        ])
            await mentah(b);
        for (const m of palsu.minta) expect(m.url).toMatch(/^\//);
        expect(palsu.minta.every((m) => m.kepala.host === "seelabs.telkomuniversity.ac.id")).toBe(true);
        // Still standing.
        expect((await p.minta("/asisten")).s).toBe(200);
    });
    it("a redirect stays inside, and one that leaves stops on a page that says where to", async () => {
        const p = await masukSeelabs();
        for (const [j, ke] of [
            ["luar", "satu.telkomuniversity.ac.id"],
            ["luar2", "contoh.test"],
            ["luar3", "seelabs.telkomuniversity.ac.id:8443"],
        ]) {
            const r = await p.minta(`/asisten/${j}`);
            expect([r.s, r.h.location, r.t.includes(ke), r.t.includes("<b>")], j).toEqual([
                502,
                undefined,
                true,
                false,
            ]);
        }
        // Two slashes at the start of a path name another host to a browser.
        expect((await p.minta("/asisten/ganda")).h.location).toBe("/contoh.test/x");
    });
    it("an upload larger than Cloudflare takes is refused before SeeLabs hears of it", async () => {
        const p = await masukSeelabs();
        palsu.minta.length = 0;
        const h = {
            "content-type": "application/octet-stream",
            "content-length": "104857601",
            connection: "close", // the body never comes, so nothing else may use this connection
        };
        expect((await p.minta("/livewire/upload-file", { method: "POST", h })).s).toBe(413);
        expect(palsu.minta).toHaveLength(0);
    });
    it("only the request headers SeeLabs needs", async () => {
        const p = await masukSeelabs();
        p.kue.set("__Host-iris_session", "milik-iris");
        p.kue.set("lain", "x");
        const r = await p.minta("/asisten/gema", {
            h: {
                "x-forwarded-for": "1.2.3.4",
                "cf-connecting-ip": "1.2.3.4",
                authorization: "Basic x",
                referer: `${ASAL}/_iris/?l=id`,
                "x-sesi": "9",
                accept: "a/b",
                "user-agent": "Peramban",
            },
        });
        const h = JSON.parse(r.t) as Record<string, string>;
        expect(Object.keys(h).sort()).toEqual([
            "accept",
            "accept-encoding",
            "connection",
            "cookie",
            "host",
            "user-agent",
        ]);
        expect(
            h.cookie
                .split("; ")
                .map((c) => c.split("=")[0])
                .sort(),
        ).toEqual(["XSRF-TOKEN", "laravel_session"]);
        expect(
            JSON.parse((await p.minta("/asisten/gema", { h: { referer: `${ASAL}/asisten/input` } })).t),
        ).toMatchObject({ referer: `${ASAL}/asisten/input` });
        expect(palsu.minta.at(-1)!.kepala.referer).toBe("https://seelabs.telkomuniversity.ac.id/asisten/input");
    });
    it("SeeLabs' session is unreadable in the browser, and its headers do not decide ours", async () => {
        const p = await masukSeelabs();
        const r = await p.minta("/asisten");
        const semua = JSON.stringify([r.h, [...p.kue]]);
        for (const sid of palsu.sesi.keys()) expect(semua).not.toContain(sid);
        for (const c of r.h["set-cookie"]!)
            expect(c).toMatch(
                /^__Host-sl\d+-[\w-]+=[\w-]+; Path=\/; Secure; HttpOnly; SameSite=Strict(; Max-Age=\d+)?$/,
            );
        expect(r.h["cache-control"]).toBe("no-store");
        expect(r.h["access-control-allow-origin"]).toBeUndefined();
        expect(r.h["x-powered-by"]).toBeUndefined();
        expect(r.h["x-frame-options"]).toBeUndefined();
        const csp = String(r.h["content-security-policy"]);
        for (const d of [
            "connect-src 'self'",
            "form-action 'self'",
            "frame-src 'self'",
            "worker-src 'none'",
            "frame-ancestors 'self' https://irisiotlab.com",
        ])
            expect(csp).toContain(d);
        const aneh = await p.minta("/asisten/aneh");
        expect(aneh.h["set-cookie"]!.join()).not.toMatch(/__Host-iris_session|irisiotlab/);
    });
    it("no password can be typed on any other SeeLabs page", async () => {
        const p = await masukSeelabs();
        expect((await p.minta("/asisten/profil")).t).toContain('<input disabled type="password"');
    });
    it.each([
        ['<input x-on:input="v => cek(v)" type="password">', true],
        [String.raw`{"html":"<input x-on:input=\"v => cek(v)\" type=\"password\">"}`, true],
        ["<input title=it's type=password>", true],
        ["<input value=it's><input type='password' title='x'>", true],
        ['<input name="nim"> Password <b>', false],
        ['<input value="a > b"> password', false],
    ])("a password field is found however it is written: %s", (html, ada) => {
        const t = tanpaSandi(Buffer.from(html)).toString();
        expect(/<input disabled[^<]*password/.test(t)).toBe(ada);
        expect(t.replaceAll("<input disabled", "<input")).toBe(html);
    });
    it("a page made to be slow to read is not", () => {
        for (const s of ["<input ", '<input "', "<input '=>"]) {
            const b = Buffer.from(s.repeat(Math.ceil((4 * 1024 * 1024) / s.length)));
            const mulai = performance.now();
            tanpaSandi(b);
            tokenMasuk(b.subarray(0, 1024 * 1024));
            expect(performance.now() - mulai, s).toBeLessThan(1500);
        }
    });
    it("text it cannot read is stopped, not guessed at", async () => {
        const p = await masukSeelabs();
        expect((await p.minta("/asisten/gzip")).s).toBe(502);
    });
    it("nothing about SeeLabs or the person is written to the log", async () => {
        const p = await masukSeelabs();
        await p.minta("/asisten/input?rahasia=1");
        await p.minta("/asisten/gzip");
        for (const s of ["rahasia", "/asisten", NIM, SANDI, "laravel"]) expect(log.join("\n")).not.toContain(s);
    });
});

describe("when SeeLabs cannot be reached", () => {
    const coba = (hulu: ReturnType<typeof huluDari>) =>
        gerbangLain({ hulu }, async () => (await masuk()).minta("/asisten?rahasia=1"));
    it("says so, with no fake on the rig and with a dead address", async () => {
        expect((await coba(null)).s).toBe(502);
        expect((await coba(huluDari({ IRIS_GERBANG_HULU: "http://127.0.0.1:1" }))).s).toBe(502);
    });
    it("writes down that it failed, and nothing more", async () => {
        await coba(huluDari({ IRIS_GERBANG_HULU: "http://127.0.0.1:1" }));
        expect(log).toEqual(["[gerbang] SeeLabs request failed: ECONNREFUSED"]);
    });
    it("refuses a SeeLabs whose certificate does not hold", async () => {
        const https = await import("node:https");
        const pem = execFileSync(
            "openssl",
            [
                "req",
                "-x509",
                "-newkey",
                "ec",
                "-pkeyopt",
                "ec_paramgen_curve:prime256v1",
                "-nodes",
                "-keyout",
                "-",
                "-out",
                "-",
                "-subj",
                `/CN=${HOST_SEELABS}`,
                "-addext",
                `subjectAltName=DNS:${HOST_SEELABS}`,
            ],
            { stdio: ["ignore", "pipe", "ignore"] },
        );
        const s = https.createServer({ cert: pem, key: pem }, (_q, r) => r.end("tak boleh sampai"));
        await new Promise<void>((ok) => s.listen(0, "127.0.0.1", ok));
        const r = await coba({
            aman: true,
            host: "127.0.0.1",
            port: (s.address() as AddressInfo).port,
        });
        s.close();
        expect([r.s, r.t.includes("tak boleh sampai")]).toEqual([502, false]);
    });
});
