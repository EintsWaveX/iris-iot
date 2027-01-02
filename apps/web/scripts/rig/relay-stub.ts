/**
 * The rig's stand-in for the Cloudflare relay worker (apps/relay): the same TP file contract
 * (PUT /tp/unggah, GET /tp/berkas, POST /tp/srv) over a plain folder instead of R2, plus a proxy of
 * /siaran to the server's own live-update hub (the client points a localhost page at :8788/siaran).
 *
 * Started by `rig/rig up` on 127.0.0.1:8788. Files live in .rig/r2/. Same checks as the worker: ticket
 * signature and expiry, size, SHA-256, file header.
 */
import http from "node:http";
import net from "node:net";
import fs from "node:fs";
import path from "node:path";
import { LC_BIN_MAKS, isiCocok, putBebas } from "../../src/lib/recruitment/livecode/r2.js";
import {
    REK_BANK_RE,
    REK_TUBES_RE,
    TP_BERKAS_MAKS,
    TP_MIME,
    awalOk,
    bacaTiketTp,
    sha256Hex,
} from "../../src/lib/tp/r2.js";

const SECRET = process.env.KONSOL_RELAY_SECRET ?? "";
const PORT = Number(process.env.RIG_RELAY_PORT ?? 8788);
const WEB_PORT = Number(process.env.PORT ?? 8787);
const ROOT = process.env.RIG_R2_DIR ?? path.resolve(process.cwd(), "../../.rig/r2");
if (SECRET.length < 32) {
    console.error("[relay-stub] KONSOL_RELAY_SECRET missing or short; run through rig/rig");
    process.exit(1);
}
fs.mkdirSync(ROOT, { recursive: true });

const fileOf = (k: string) => path.join(ROOT, Buffer.from(k).toString("base64url"));
const metaOf = (k: string) => `${fileOf(k)}.json`;
const head = (k: string) => (fs.existsSync(fileOf(k)) ? JSON.parse(fs.readFileSync(metaOf(k), "utf8")) : null);
function put(k: string, isi: Uint8Array, meta: Record<string, unknown>) {
    fs.writeFileSync(fileOf(k), isi);
    fs.writeFileSync(metaOf(k), JSON.stringify({ size: isi.length, ...meta }));
}
const namaAman = (n: string) => n.replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "berkas";

function cors(req: http.IncomingMessage): Record<string, string> {
    const o = req.headers.origin;
    if (!o || !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)) return {};
    return {
        "access-control-allow-origin": o,
        "access-control-allow-methods": "GET, HEAD, PUT, OPTIONS",
        "access-control-allow-headers": "content-type, range, if-none-match",
        "access-control-expose-headers": "content-range, accept-ranges, content-length, etag, content-disposition",
        vary: "origin",
    };
}
async function body(req: http.IncomingMessage): Promise<Uint8Array> {
    const c: Buffer[] = [];
    for await (const x of req) c.push(x as Buffer);
    return new Uint8Array(Buffer.concat(c));
}
function send(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    status: number,
    text: string | Uint8Array | null,
    h: Record<string, string> = {},
) {
    res.writeHead(status, { "content-type": "text/plain; charset=utf-8", ...cors(req), ...h });
    res.end(text === null ? undefined : text);
}
const json = (req: http.IncomingMessage, res: http.ServerResponse, status: number, v: unknown) =>
    send(req, res, status, JSON.stringify(v), { "content-type": "application/json" });

const server = http.createServer(async (req, res) => {
    try {
        const url = new URL(req.url ?? "/", "http://x");
        if (req.method === "OPTIONS") return send(req, res, 204, null);
        const jalan = url.pathname.replace(/^\/tp\//, "");
        if (url.pathname === "/tp/unggah" && req.method === "PUT") {
            const t = await bacaTiketTp(url.searchParams.get("t") ?? "", SECRET, "tp-put");
            if (!t) return send(req, res, 403, "tiket ditolak");
            const bebas = putBebas(t);
            const maks = bebas ? LC_BIN_MAKS : TP_BERKAS_MAKS;
            const isi = await body(req);
            if (isi.length > maks) return send(req, res, 413, "terlalu besar");
            if (!bebas && isi.length !== t.n) return send(req, res, 400, "ukuran salah");
            if (!isiCocok(t.k, isi)) return send(req, res, 415, t.k.includes("/lc/") ? "bukan citra" : "bukan pdf");
            if (REK_BANK_RE.test(t.k) && !awalOk(t.k, isi)) return send(req, res, 415, "bukan gambar");
            if (REK_TUBES_RE.test(t.k) && !awalOk(t.k, isi)) return send(req, res, 415, "isi tidak cocok");
            const hash = await sha256Hex(isi);
            if (!bebas && hash !== t.s) return send(req, res, 400, "isi berubah");
            if (!head(t.k)) {
                const ext = t.k.slice(t.k.lastIndexOf(".") + 1);
                put(t.k, isi, {
                    sha256: hash,
                    contentType: bebas ? TP_MIME.bin : (TP_MIME[ext] ?? TP_MIME.pdf),
                    halaman: String(t.h),
                });
            }
            return json(req, res, 201, {
                ok: true,
                k: t.k,
                ...(bebas ? { n: isi.length, sha256: hash } : {}),
            });
        }
        if (url.pathname === "/tp/berkas" && (req.method === "GET" || req.method === "HEAD")) {
            const t = await bacaTiketTp(url.searchParams.get("t") ?? "", SECRET, "tp-baca");
            if (!t) return send(req, res, 403, "tiket ditolak");
            const m = head(t.k);
            if (!m) return send(req, res, 404, "berkas hilang");
            const mime = Object.values(TP_MIME).includes(t.m) ? t.m : TP_MIME.bin;
            const aman = mime === TP_MIME.pdf || (mime.startsWith("image/") && mime !== TP_MIME.svg);
            const h: Record<string, string> = {
                "content-type": mime,
                "content-disposition": `${t.d === "u" || !aman ? "attachment" : "inline"}; filename="${namaAman(t.nm)}"`,
                "x-content-type-options": "nosniff",
                "content-length": String(m.size),
            };
            if (!aman) h["content-security-policy"] = "sandbox; default-src 'none'";
            return send(req, res, 200, req.method === "HEAD" ? null : fs.readFileSync(fileOf(t.k)), h);
        }
        if (url.pathname === "/tp/srv" && req.method === "POST") {
            const t = await bacaTiketTp(String(req.headers["x-tp-tiket"] ?? ""), SECRET, "tp-srv");
            if (!t) return send(req, res, 403, "tiket ditolak");
            if (t.op === "head") {
                const m = head(t.k);
                return json(
                    req,
                    res,
                    200,
                    m
                        ? {
                              ada: true,
                              ukuran: m.size,
                              sha256: m.sha256 ?? null,
                              halaman: Number(m.halaman) || null,
                          }
                        : { ada: false },
                );
            }
            if (t.op === "get") {
                const m = head(t.k);
                if (!m) return send(req, res, 404, "berkas hilang");
                return send(req, res, 200, fs.readFileSync(fileOf(t.k)), {
                    "content-type": m.contentType ?? TP_MIME.bin,
                });
            }
            if (t.op === "put") {
                const isi = await body(req);
                if (isi.length > TP_BERKAS_MAKS) return send(req, res, 413, "terlalu besar");
                if ((await sha256Hex(isi)) !== t.s) return send(req, res, 400, "isi berubah");
                const mime = String(req.headers["x-tp-mime"] ?? TP_MIME.bin);
                put(t.k, isi, {
                    sha256: t.s,
                    contentType: Object.values(TP_MIME).includes(mime) ? mime : TP_MIME.bin,
                    halaman: String(req.headers["x-tp-halaman"] ?? ""),
                });
                return json(req, res, 201, { ok: true });
            }
            if (t.op === "hapus-awalan") {
                let n = 0;
                for (const f of fs.readdirSync(ROOT)) {
                    if (!f.endsWith(".json")) continue;
                    const k = Buffer.from(f.slice(0, -5), "base64url").toString();
                    if (k.startsWith(t.k)) {
                        fs.rmSync(path.join(ROOT, f));
                        fs.rmSync(path.join(ROOT, f.slice(0, -5)), { force: true });
                        n++;
                    }
                }
                return json(req, res, 200, { ok: true, hapus: n });
            }
        }
        void jalan;
        return send(req, res, 404, "tidak ditemukan");
    } catch (e) {
        console.error("[relay-stub]", e);
        if (!res.headersSent) send(req, res, 500, "galat");
    }
});

// /siaran: hand the WebSocket to the server's own hub, byte for byte.
server.on("upgrade", (req, socket, headBuf) => {
    if (!req.url?.startsWith("/siaran")) return socket.destroy();
    const up = net.connect(WEB_PORT, "127.0.0.1", () => {
        up.write(
            `GET ${req.url} HTTP/1.1\r\n` +
                Object.entries({
                    ...req.headers,
                    host: req.headers.origin ? new URL(req.headers.origin).host : `127.0.0.1:${WEB_PORT}`,
                })
                    .map(([k, v]) => `${k}: ${v}`)
                    .join("\r\n") +
                "\r\n\r\n",
        );
        if (headBuf.length) up.write(headBuf);
        socket.pipe(up).pipe(socket);
    });
    up.on("error", () => socket.destroy());
    socket.on("error", () => up.destroy());
});
server.listen(PORT, "127.0.0.1", () => console.log(`[relay-stub] on 127.0.0.1:${PORT}, files in ${ROOT}`));
