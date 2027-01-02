/** A closed part and maintenance hold for every way to write an address: the real app, router and guard together. */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PARTS, readSiteState } from "../../src/lib/site-state";
import { buatApp } from "../app";
import { buatPengarah } from "../upgrade";
import { buatJaga } from "../zsh-jaga";

const AKAR = resolve(__dirname, "..", "..");
const PAGES = [
    "index",
    "zsh",
    "tp",
    "kuis",
    "reports",
    "modules/index",
    "modules/2/live",
    "recruitment/index",
    "en/tp",
];
const CLOSED = { bagian_tutup: Object.fromEntries(Object.keys(PARTS).map((id) => [id, { sampai: null }])) };
const MAINTENANCE = { perawatan: { nyala: true } };

let dist: string;
let server: http.Server;
let settings: Record<string, unknown> = {};
const guard = buatJaga({
    baca: async () => ({ situs: readSiteState(settings, Date.now()), putus: new Map() }),
    zsh: async () => null,
});
const set = async (x: Record<string, unknown>) => {
    settings = x;
    await guard.segarkan();
};

beforeAll(async () => {
    dist = mkdtempSync(join(tmpdir(), "iris-dist-"));
    for (const p of [...PAGES.map((x) => `${x}.html`), "_astro/a.js"]) {
        mkdirSync(dirname(join(dist, p)), { recursive: true });
        writeFileSync(join(dist, p), `built ${p}`);
    }
    ({ server } = await buatApp({
        akar: AKAR,
        dist,
        config: JSON.parse(readFileSync(join(AKAR, "vercel.json"), "utf8")),
        muat: async (r) => (req, res) => void res.status(200).json({ file: r.berkas, aksi: req.query.aksi }),
        bacaBerkas: async () => ({ nama: "a.png", tipe: "image/png", ukuran: 1, isi: Buffer.from("x") }),
        jaga: guard,
        zsh: true,
    }));
    const sockets = buatPengarah(server, guard);
    sockets.daftar(
        (path) => path === "/siaran" || /^\/ujian\/[^/]+$/.test(path),
        (_req, socket) =>
            void socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n"),
    );
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
});
beforeEach(() => set({}));
afterAll(() => {
    server.close();
    rmSync(dist, { recursive: true, force: true });
});

/** The path goes out as it stands here; fetch would tidy it first. */
const ask = (path: string, headers: Record<string, string> = {}) =>
    new Promise<{ status: number; text: string; closed: Promise<unknown> }>((ok, no) => {
        const { port } = server.address() as AddressInfo;
        const q = http.request({ port, path, headers: { host: "localhost", ...headers }, agent: false }, (r) => {
            let text = "";
            r.on("data", (d) => (text += d));
            r.on("end", () => ok({ status: r.statusCode!, text, closed: Promise.resolve() }));
        });
        q.on("upgrade", (_r, s) => ok({ status: 101, text: "", closed: new Promise((end) => s.on("close", end)) }));
        q.on("error", no).end();
    });
const UPGRADE = { connection: "Upgrade", upgrade: "websocket" };

/** Each one is really answered while the part is open, so each one has to be closed with it. */
const SPELLINGS = [
    ["/tp", "built tp"],
    ["/%74p", "built tp"],
    ["/tp.html", "built tp"],
    ["/t%70%2ehtml", "built tp"],
    ["/en/tp.html", "built en/tp"],
    ["/%65n%2ftp", "built en/tp"],
    ["/%2ftp", "built tp"],
    ["/x%2f..%2ftp", "built tp"],
    ["/tp.html%2f.", "built tp"],
    ["/_astro/..%2ftp", "built tp"],
    ["/fonts/%2e%2e%2freports.html", "built reports"],
    ["//other/tp", "built tp"],
    ["http://other/tp", "built tp"],
    ["/reports?x=/zsh", "built reports"],
    ["/modules/", "built modules"],
    ["/modules/index", "built modules"],
    ["/modules/index.html", "built modules"],
    ["/modules//2/live", "built modules/2"],
    ["/recruitment/index.html", "built recruitment"],
    ["/kuis.html", "built kuis"],
    ["/api/tp/unggah", "unggah"],
    ["/api/tp/unggah/", "unggah"],
    ["/api/tp//unggah", "unggah"],
    ["/api//tp/unggah", "unggah"],
    ["/api/tp/%75nggah", "unggah"],
    ["/api/tp/unggah?aksi=kelompok", "unggah"],
    ["/api/session/rekap", "rekap"],
    ["/api/sesi/rekap", "rekap"],
    ["/api/sesi/%72ekap", "rekap"],
    ["/api/sesi//rekap/", "rekap"],
    ["/api/recruitment/%6de", "me"],
] as const;

describe.each(SPELLINGS)("%s", (path, text) => {
    it("is answered while open, and closed with its part", async () => {
        const open = await ask(path);
        expect([open.status, open.text.includes(text)]).toEqual([200, true]);
        await set(CLOSED);
        expect((await ask(path)).status).toBe(503);
    });
    it("is closed under maintenance", async () => {
        await set(MAINTENANCE);
        expect((await ask(path)).status).toBe(503);
    });
    it("is closed for the page that asks the news, too", async () => {
        if (path.includes("//") || path.startsWith("http")) return;
        await set(CLOSED);
        const news = await ask(`/api/site?path=${encodeURIComponent(path.split("?")[0])}`);
        expect(JSON.parse(news.text).shut).toBe(true);
    });
});

describe("forms that reach nothing", () => {
    it.each([
        "/TP",
        "/en/en/tp",
        "/api/%74p/unggah",
        "/api%2ftp%2funggah",
        "/api/s%65si/rekap",
        "/tp%00",
        "/tp%5c",
        "/%zz",
    ])("%s", async (path) => expect((await ask(path)).status).toBe(404));
    it("the folder of the built site by its own name", async () =>
        expect((await ask(`/..%2f${basename(dist)}%2ftp`)).status).toBe(404));
});

describe("what stays open", () => {
    it("everything in no part", async () => {
        await set(CLOSED);
        for (const path of ["/", "/index.html", "/zsh", "/api/session/now", "/api/sesi/now", "/f/1/a.png"])
            expect((await ask(path)).status, path).toBe(200);
    });
    it("ZSH and its files under maintenance; an uploaded file does not pass for one", async () => {
        await set(MAINTENANCE);
        for (const path of ["/zsh", "/api/zsh/masuk", "/_astro/a.js"]) expect((await ask(path)).status, path).toBe(200);
        expect((await ask("/f/1/..%2f..%2f_astro%2fa.js")).status).toBe(503);
    });
});

it("the quiz is the front page of its own host only", async () => {
    await set(CLOSED);
    expect((await ask("/", { host: "games.localhost" })).status).toBe(503);
    expect((await ask("/")).status).toBe(200);
});

describe("sockets", () => {
    it("another spelling of a room reaches nothing", async () => {
        for (const path of ["/%75jian/3", "/ujian//3", "/ujian/3/", "/siaran/"])
            expect((await ask(path, UPGRADE)).status, path).toBe(404);
    });
    it.each(["/ujian/3", "/ujian/..%2fzsh", "//other/ujian/3"])(
        "%s is refused, and an open one is ended",
        async (path) => {
            const open = await ask(path, UPGRADE);
            expect(open.status).toBe(101);
            await set(CLOSED);
            await open.closed;
            expect((await ask(path, UPGRADE)).status).toBe(503);
        },
    );
});
