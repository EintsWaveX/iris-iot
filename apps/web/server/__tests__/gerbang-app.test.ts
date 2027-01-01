/** The SeeLabs gate's host and IRIS never answer for each other (DECISIONS 54), and a write comes from our own page. */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { Jaga, Putusan } from "../zsh-jaga";

vi.stubEnv("IRIS_LAMBAT_MS", "1");
const { buatApp } = await import("../app.js");
const { buatPengarah } = await import("../upgrade.js");
const { mentah } = await import("../metrik.js");
const { lingkupKini } = await import("../../src/lib/lingkup-query.js");

const AKAR = resolve(__dirname, "..", "..");
const config = JSON.parse(readFileSync(join(AKAR, "vercel.json"), "utf8"));
const GERBANG = "seelabs.irisiotlab.com";
const dist = mkdtempSync(join(tmpdir(), "iris-dist-"));
writeFileSync(join(dist, "zsh.html"), "panel");
const naik: string[] = [];
let server: http.Server;
let tanpa: http.Server;

const mulai = async (
    gerbang?: (q: http.IncomingMessage, r: http.ServerResponse) => Promise<void>,
    zsh?: boolean,
    jaga?: Jaga,
) => {
    const { server: s } = await buatApp({
        akar: AKAR,
        dist,
        config,
        muat: async () => (_q, r) => void r.status(200).json({ iris: true }),
        gerbang,
        zsh,
        jaga,
    });
    buatPengarah(s, jaga).daftar(
        () => true,
        (q, sok) => void (naik.push(q.headers.host ?? ""), sok.destroy()),
    );
    await new Promise<void>((ok) => s.listen(0, "127.0.0.1", ok));
    return s;
};
const minta = (s: http.Server, host: string, path: string, o: http.RequestOptions = {}) =>
    new Promise<{ s: number; t: string }>((ok) => {
        const q = http.request(
            {
                host: "127.0.0.1",
                port: (s.address() as AddressInfo).port,
                path,
                ...o,
                headers: { host, ...o.headers },
            },
            (r) => {
                let t = "";
                r.on("data", (d) => (t += d)).on("end", () => ok({ s: r.statusCode ?? 0, t }));
            },
        );
        q.on("error", () => ok({ s: 0, t: "" })).end();
    });

beforeAll(async () => {
    writeFileSync(join(dist, "index.html"), "IRIS");
    writeFileSync(join(dist, "404.html"), "IRIS 404");
    server = await mulai(async (_q, r) => {
        await new Promise((ok) => setTimeout(ok, 5));
        r.end("gerbang");
    });
    tanpa = await mulai();
});
afterAll(() => {
    server.close();
    tanpa.close();
    rmSync(dist, { recursive: true, force: true });
});

it("on the gate's host nothing of IRIS answers, whatever the path", async () => {
    for (const p of ["/", "/api/sehat", "/api/session/mine", "/f/1/x", "/kuis", "/index.html", "/_iris/"])
        expect((await minta(server, GERBANG, p)).t, p).toBe("gerbang");
});
it("without a gate that host answers nothing at all", async () => {
    expect(await minta(tanpa, GERBANG, "/")).toEqual({ s: 404, t: "" });
});
it("on the site's own host there is no gate", async () => {
    expect((await minta(server, "irisiotlab.com", "/_iris/")).t).toBe("IRIS 404");
    expect((await minta(server, "irisiotlab.com", "/")).t).toBe("IRIS");
});
it("what passes the gate is in no metric and no slow-answer line", async () => {
    const sebentar = () => new Promise((ok) => setTimeout(ok, 20)); // an answer is counted once it has closed
    await sebentar();
    const kata = vi.spyOn(console, "warn").mockImplementation(() => {});
    const sebelum = JSON.stringify(mentah().rute);
    await minta(server, GERBANG, "/asisten/rahasia");
    await sebentar();
    expect(JSON.stringify(mentah().rute)).toBe(sebelum);
    expect(kata).not.toHaveBeenCalled();
    kata.mockRestore();
});
it("no socket opens on the gate's host", async () => {
    const headers = { connection: "Upgrade", upgrade: "websocket" };
    await minta(server, GERBANG, "/siaran", { headers });
    await minta(server, "irisiotlab.com", "/siaran", { headers });
    expect(naik).toEqual(["irisiotlab.com"]);
});
it("a write from another address is refused, one without a browser is not", async () => {
    const kirim = (origin?: string) =>
        minta(server, "irisiotlab.com", "/api/session/mine", {
            method: "POST",
            headers: origin ? { origin } : {},
        });
    for (const o of [`https://${GERBANG}`, "https://games.irisiotlab.com", "null", "omong"])
        expect(await kirim(o), o).toEqual({ s: 403, t: '{"ok":false,"kode":"asal_lain"}' });
    expect((await kirim("https://irisiotlab.com")).s).toBe(200);
    expect((await kirim()).s).toBe(200);
});

it("a server without ZSH has no ZSH page either", async () => {
    const ada = await mulai(undefined, true);
    try {
        expect((await minta(ada, "localhost", "/zsh")).t).toBe("panel");
        for (const p of ["/zsh", "/zsh/", "/zsh.html", "/%7Ash"])
            expect((await minta(tanpa, "localhost", p)).s, p).toBe(404);
    } finally {
        ada.close();
    }
});

it("what ZSH's guard decides holds for pages, answers and sockets", async () => {
    let putusan: Putusan = { tolak: null, lihat: true };
    let hanyaBaca: boolean | undefined;
    const jaga = { periksa: async () => putusan, soket: () => {} } as unknown as Jaga;
    const { server: s } = await buatApp({
        akar: AKAR,
        dist,
        config,
        jaga,
        muat: async () => (_q, r) => {
            hanyaBaca = lingkupKini()?.hanyaBaca;
            r.setHeader("Set-Cookie", "__Host-iris_session=baru");
            r.status(200).json({});
        },
    });
    naik.length = 0;
    buatPengarah(s, jaga).daftar(
        () => true,
        (q, sok) => void (naik.push(q.url ?? ""), sok.destroy()),
    );
    await new Promise<void>((ok) => s.listen(0, "127.0.0.1", ok));
    const headers = { connection: "Upgrade", upgrade: "websocket" };
    try {
        // Looking at the site as somebody: no new sign-in comes out, the database takes no write, and no socket opens.
        const { port } = s.address() as AddressInfo;
        const r = await fetch(`http://127.0.0.1:${port}/api/session/mine`);
        expect([r.status, r.headers.get("set-cookie"), hanyaBaca]).toEqual([200, null, true]);
        await minta(s, "irisiotlab.com", "/siaran", { headers });
        // Mode Perawatan: the message is text, whatever it says, and no socket opens either.
        putusan = {
            tolak: { status: 503, kode: "perawatan", pesan: "<img src=x onerror=alert(1)>" },
            lihat: false,
        };
        const h = await minta(s, "irisiotlab.com", "/");
        expect([h.s, h.t.includes("<img src=x"), h.t.includes("img src=x")]).toEqual([503, false, true]);
        await minta(s, "irisiotlab.com", "/siaran", { headers });
        expect(naik).toEqual([]);
        putusan = { tolak: null, lihat: false };
        await minta(s, "irisiotlab.com", "/siaran", { headers });
        expect(naik).toEqual(["/siaran"]);
    } finally {
        s.close();
    }
});
