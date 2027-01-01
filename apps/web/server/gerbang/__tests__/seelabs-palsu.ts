/**
 * A made-up SeeLabs for the gate's tests: what the robot recorded of the real one (Laravel, Livewire 3 with a
 * checksum over each snapshot, `role=asisten` at the sign-in), plus uploads, redirects, full links and answers a bad
 * SeeLabs could give. Also a program for the rig:
 *   node --import tsx server/gerbang/__tests__/seelabs-palsu.ts 9797
 */
import { createHmac, randomBytes } from "node:crypto";
import http from "node:http";
import { gzipSync } from "node:zlib";

const NAMA = "seelabs.telkomuniversity.ac.id";
const RAHASIA = "kunci-aplikasi-palsu";
export const ORANG: Record<string, string> = {
    "102022400001": "sandi-Satu#1",
    "102022400002": "sandi-Dua#2",
};
const cap = (s: string) => createHmac("sha256", RAHASIA).update(s).digest("hex");
const aman = (s: string) => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

interface Catatan {
    metode: string;
    url: string;
    kepala: http.IncomingHttpHeaders;
    badan: Buffer;
}

export function buatPalsu() {
    const sesi = new Map<string, { csrf: string; nim: string | null; kilat: string }>();
    const minta: Catatan[] = [];
    const nilai: Record<string, string> = {};
    const berkas: Buffer[] = [];

    const potret = (data: object) => {
        const isi = {
            data,
            memo: { name: "praktikum.asisten.input-nilai", path: `https://${NAMA}/asisten/input` },
        };
        return JSON.stringify({ ...isi, checksum: cap(JSON.stringify(isi)) });
    };
    const halaman = (judul: string, isi: string, csrf: string) =>
        `<!doctype html><html><head><meta name="csrf-token" content="${csrf}"><title>${judul}</title>` +
        `<link rel="stylesheet" href="https://${NAMA}/build/app.css"></head><body>${isi}` +
        `<script src="/livewire/livewire.js" data-csrf="${csrf}" data-update-uri="/livewire/update"></script></body></html>`;

    const server = http.createServer(async (req, res) => {
        const potong: Buffer[] = [];
        for await (const b of req) potong.push(b as Buffer);
        const badan = Buffer.concat(potong);
        const url = new URL(req.url ?? "/", `https://${NAMA}`);
        const jalur = url.pathname;
        minta.push({ metode: req.method ?? "", url: req.url ?? "", kepala: req.headers, badan });

        const kue = Object.fromEntries(
            (req.headers.cookie ?? "").split("; ").map((c) => [c.split("=")[0], c.slice(c.indexOf("=") + 1)]),
        );
        let sid = kue.laravel_session ?? "";
        if (!sesi.has(sid)) {
            sid = randomBytes(12).toString("hex");
            sesi.set(sid, { csrf: randomBytes(16).toString("hex"), nim: null, kilat: "" });
        }
        const s = sesi.get(sid)!;
        const kirim = (
            kode: number,
            isi: string | Buffer,
            tipe = "text/html; charset=UTF-8",
            h: http.OutgoingHttpHeaders = {},
        ) => {
            res.writeHead(kode, {
                "Content-Type": tipe,
                "Set-Cookie": [
                    `XSRF-TOKEN=${s.csrf}; expires=Wed, 30 Dec 2099 10:00:00 GMT; Max-Age=7200; path=/; domain=.telkomuniversity.ac.id; secure; samesite=lax`,
                    `laravel_session=${sid}; Max-Age=7200; path=/; httponly; samesite=lax`,
                ],
                "Content-Security-Policy": "frame-ancestors 'none'",
                "X-Frame-Options": "DENY",
                "X-Powered-By": "PHP/8.3",
                "Access-Control-Allow-Origin": "*",
                "Cache-Control": "public, max-age=600",
                ...h,
            });
            res.end(isi);
        };
        const pindah = (ke: string) => kirim(302, "", undefined, { Location: ke });

        if (jalur === "/") {
            return kirim(
                200,
                halaman(
                    "Seelab",
                    `${s.kilat}<form method="POST" action="https://${NAMA}/login"><input type="hidden" name="_token" value="${s.csrf}">` +
                        `<input id="username" name="username"><input id="password" type="password" name="password">` +
                        `<select name="role"><option value="web">Praktikan</option><option value="asisten">Asisten</option></select><button>Login</button></form>`,
                    s.csrf,
                ),
            );
        }
        if (jalur === "/login" && req.method === "POST") {
            const f = new URLSearchParams(badan.toString("utf8"));
            if (f.get("_token") !== s.csrf) return kirim(419, "Page Expired");
            if (f.get("role") === "asisten" && ORANG[f.get("username") ?? ""] === f.get("password")) {
                sesi.delete(sid); // Laravel gives a new session at the sign-in
                sid = randomBytes(12).toString("hex");
                sesi.set(sid, { ...s, nim: f.get("username") });
                return pindah(`https://${NAMA}/asisten`);
            }
            s.kilat = '<div class="alert">Username atau password salah.</div>';
            return pindah(`https://${NAMA}`);
        }
        if (jalur === "/build/app.css")
            return kirim(200, `body{font-family:sans-serif;background:url(https://${NAMA}/latar.png)}`, "text/css");
        if (jalur === "/livewire/livewire.js") return kirim(200, SKRIP, "application/javascript; charset=utf-8");
        if (!s.nim) return pindah(`http://${NAMA}/`);

        if (jalur === "/asisten")
            return kirim(
                200,
                halaman(
                    "Praktikum - Asisten",
                    `<h1>Selamat Datang, ${s.nim}!</h1><a href="https://${NAMA}/asisten/input">Input Nilai</a> ` +
                        `<a id="baru" href="/asisten/profil" target="_blank">Profil</a>`,
                    s.csrf,
                ),
            );
        if (jalur === "/asisten/input") {
            const p = potret({ nilai: nilai[s.nim] ?? "" });
            return kirim(
                200,
                halaman(
                    "Input",
                    `<div id="lw" wire:snapshot="${aman(p)}"><label>Nilai <input id="nilai" name="nilai" value="${nilai[s.nim] ?? ""}"></label>` +
                        `<button id="simpan" type="button">Simpan</button><p id="kabar"></p>` +
                        `<label>Berkas <input id="berkas" type="file"></label></div>`,
                    s.csrf,
                ),
            );
        }
        if (jalur === "/livewire/update" && req.method === "POST") {
            const b = JSON.parse(badan.toString("utf8")) as {
                _token: string;
                components: {
                    snapshot: string;
                    updates: Record<string, string>;
                    calls: { method: string }[];
                }[];
            };
            if (b._token !== s.csrf) return kirim(419, "Page Expired");
            const [k] = b.components;
            const { checksum, ...isi } = JSON.parse(k.snapshot) as {
                checksum: string;
                data: { nilai: string };
            };
            if (cap(JSON.stringify(isi)) !== checksum) return kirim(500, "Livewire encountered corrupt data");
            const data = { ...isi.data, ...k.updates };
            const effects: Record<string, unknown> = {
                returns: [null],
                html: `<div>${data.nilai}</div>`,
            };
            if (k.calls[0]?.method === "simpan") nilai[s.nim] = data.nilai;
            if (k.calls[0]?.method === "_startUpload")
                effects.dispatches = [
                    {
                        name: "upload:generatedSignedUrl",
                        params: {
                            url: `https://${NAMA}/livewire/upload-file?expires=1&signature=${cap(`https://${NAMA}/livewire/upload-file?expires=1`)}`,
                        },
                    },
                ];
            return kirim(
                200,
                JSON.stringify({ components: [{ snapshot: potret(data), effects }], assets: [] }),
                "application/json",
            );
        }
        if (jalur === "/livewire/upload-file" && req.method === "POST") {
            const asal = `https://${req.headers.host}${jalur}?expires=1`;
            if (url.searchParams.get("signature") !== cap(asal)) return kirim(401, "Invalid signature");
            berkas.push(badan);
            return kirim(200, JSON.stringify({ paths: ["sementara.bin"] }), "application/json");
        }
        if (jalur === "/asisten/profil")
            return kirim(
                200,
                halaman(
                    "Profil",
                    `<form action="/asisten/profil"><input type="password" name="new_password"></form>`,
                    s.csrf,
                ),
            );
        if (jalur === "/asisten/unduh")
            return kirim(200, Buffer.from([0, 255, 10, 13, 128]), "application/vnd.ms-excel", {
                "Content-Disposition": 'attachment; filename="nilai.xlsx"',
            });
        if (jalur === "/asisten/csv")
            return kirim(200, `alamat\nhttps://${NAMA}/x\n`, "text/csv", {
                "Content-Disposition": "attachment",
            });
        if (jalur === "/asisten/lambat") {
            res.writeHead(200, { "Content-Type": "application/octet-stream" });
            const t = setInterval(() => res.write(Buffer.alloc(1024)), 20);
            return void res.on("close", () => clearInterval(t));
        }
        if (jalur === "/asisten/tidur")
            return void setTimeout(() => kirim(200, halaman("Tidur", "rahasia", s.csrf)), 300);
        if (jalur === "/asisten/gzip")
            return kirim(200, gzipSync("<p>x</p>"), undefined, { "Content-Encoding": "gzip" });
        if (jalur === "/asisten/gema") return kirim(200, JSON.stringify(req.headers), "application/json");
        if (jalur === "/asisten/luar") return pindah("https://satu.telkomuniversity.ac.id/masuk?<b>");
        if (jalur === "/asisten/luar2") return pindah("//contoh.test/x");
        if (jalur === "/asisten/luar3") return pindah(`https://${NAMA}:8443/x`);
        if (jalur === "/asisten/ganda") return pindah(`https://${NAMA}//contoh.test/x`);
        if (jalur === "/asisten/aneh")
            return kirim(200, "ok", undefined, {
                "Set-Cookie": ["__Host-iris_session=palsu; Domain=.irisiotlab.com; Path=/", "a b=c", "=x", "kosong"],
            });
        if (jalur === "/logout" && req.method === "POST") {
            s.nim = null;
            return pindah(`https://${NAMA}`);
        }
        return kirim(404, "<h1>404</h1>");
    });
    return { server, minta, nilai, berkas, sesi };
}

/** Enough of Livewire to save a value and send a file from a real browser. */
const SKRIP = `
const lw = document.querySelector("#lw"), aku = document.querySelector("script[data-csrf]");
if (lw) {
  let potret = lw.getAttribute("wire:snapshot");
  const kirim = async (updates, method) => {
    const r = await fetch(aku.dataset.updateUri, { method: "POST", headers: { "Content-type": "application/json", "X-Livewire": "" },
      body: JSON.stringify({ _token: aku.dataset.csrf, components: [{ snapshot: potret, updates, calls: [{ path: "", method, params: [] }] }] }) });
    if (!r.ok) { document.querySelector("#kabar").textContent = "gagal " + r.status; return null; }
    const k = (await r.json()).components[0]; potret = k.snapshot; return k.effects;
  };
  document.querySelector("#simpan").onclick = async () => { if (await kirim({ nilai: document.querySelector("#nilai").value }, "simpan")) document.querySelector("#kabar").textContent = "Tersimpan"; };
  document.querySelector("#berkas").onchange = async (e) => {
    const f = new FormData(); f.append("files[]", e.target.files[0]);
    const r = await fetch((await kirim({}, "_startUpload")).dispatches[0].params.url, { method: "POST", body: f });
    document.querySelector("#kabar").textContent = r.ok ? "Terunggah" : "gagal " + r.status;
  };
}`;

if (process.argv[1]?.endsWith("seelabs-palsu.ts"))
    buatPalsu().server.listen(Number(process.argv[2] ?? 9797), "127.0.0.1");
