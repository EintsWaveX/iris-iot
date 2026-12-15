/**
 * The IRIS site and API as one plain Node HTTP server, for the PC Server
 * (and the laptop standby) behind a Cloudflare Tunnel.
 *
 * It does what Vercel did and nothing more: vercel.json's redirects,
 * rewrites and headers (server/rules.ts), file routing for api/
 * (server/routes.ts), the built site (server/static.ts), and Vercel's
 * conveniences on the request and response (`req.query`, a parsed
 * `req.body`, `res.status().json()`), so every handler runs unchanged.
 *
 * It listens on 127.0.0.1 only; the tunnel is the one way in.
 */
import http from "node:http";
import { hostname } from "node:os";
import { pathToFileURL } from "node:url";
import type { ApiHandler, ApiRequest, ApiResponse } from "../api/_lib/http.js";
import { jumlahLatar } from "../api/_lib/tunggu.js";
import { currentSession } from "../api/_lib/session.js";
import { dalamKonteksSesi } from "../src/lib/sesi-konteks.js";
import type { PenanyaSesi } from "../src/lib/sesi-paralel.js";
import { statusKolam } from "../src/lib/db.js";
import { compileRules, type VercelConfig } from "./rules.js";
import { cocokkanRute, petaRute, type Rute } from "./routes.js";
import { akhiriJson } from "./kompres.js";
import { sajikanBerkas, type BacaBerkas, type CekBerkas } from "./berkas.js";
import { cariBerkas, sajikan } from "./static.js";
import { aturKuis } from "./kuis-host.js";
import {
  bolehLihat,
  catat,
  dalamLingkup,
  jedaLoop,
  jumlahSoket,
  kunciRute,
  ringkas,
  ringkasDari,
  ulang,
  type Lingkup,
  type Mentah,
} from "./metrik.js";

/** Vercel's own body limit, kept so a handler sees what it sees there (JSON and forms). */
export const BATAS_BADAN = 4.5 * 1024 * 1024;
/** A binary body is an uploaded file (api/_lib/berkas.ts); its actions cap it lower themselves. */
export const BATAS_BERKAS = 21 * 1024 * 1024;
/** Vercel's default function time; vercel.json's `maxDuration` narrows it per route. */
export const DURASI_BAWAAN_DETIK = 300;

/** An answer slower than this is logged as `[server] slow ...` (IRIS_LAMBAT_MS, default 2000 ms). */
export const AMBANG_LAMBAT_MS =
  Number(process.env.IRIS_LAMBAT_MS) > 0 ? Number(process.env.IRIS_LAMBAT_MS) : 2000;

export interface OpsiApp {
  /** apps/web (holds api/, vercel.json and what handlers read from disk). */
  akar: string;
  /** The built site. */
  dist: string;
  config: VercelConfig;
  /** The commit this build is, for /api/sehat. */
  sha?: string;
  /** Loads a route's handler; the default imports the file. Tests pass fakes. */
  muat?: (rute: Rute) => Promise<ApiHandler>;
  /** Ran by /api/sehat?db=1; it rejects when the database does not answer. */
  periksaDb?: () => Promise<void>;
  /** Reads an uploaded file for /f/<id>/<name>; null when there is none. */
  bacaBerkas?: BacaBerkas;
  /** The same without the bytes, for a 304 or a HEAD; falls back to bacaBerkas. */
  cekBerkas?: CekBerkas;
  /** Announces topics to every page on the live-update hub; returns how many it reached. */
  siarkan?: (topik: readonly string[]) => number;
  /** Several workers: asks every worker for its numbers (stat, metrik) or to start them over (ulang). */
  kumpulkan?: (apa: "stat" | "metrik" | "ulang") => Promise<unknown[]>;
}

/** A small JSON body (at most `maks` bytes), or null when it is too big or unreadable. */
async function bacaBadanKecil(req: http.IncomingMessage, maks: number): Promise<unknown | null> {
  const bagian: Buffer[] = [];
  let ukuran = 0;
  for await (const b of req) {
    ukuran += (b as Buffer).length;
    if (ukuran > maks) return null;
    bagian.push(b as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(bagian).toString("utf8"));
  } catch {
    return null;
  }
}

const tak = (res: http.ServerResponse, status: number, badan: unknown) => {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(badan));
};

function ambilQuery(url: URL, param: Record<string, string>): ApiRequest["query"] {
  const q: Record<string, string | string[]> = {};
  for (const [k, v] of url.searchParams) {
    const ada = q[k];
    q[k] = ada === undefined ? v : Array.isArray(ada) ? [...ada, v] : [ada, v];
  }
  return { ...q, ...param };
}

/** Reads the body up to the limit; null when it is over. */
async function bacaBadan(req: http.IncomingMessage, batas: number): Promise<Buffer | null> {
  const potong: Buffer[] = [];
  let jumlah = 0;
  for await (const c of req) {
    const b = c as Buffer;
    jumlah += b.length;
    if (jumlah > batas) return null;
    potong.push(b);
  }
  return Buffer.concat(potong);
}

/** The body limit for a content type: files may be big, everything else keeps Vercel's. */
export function batasBadan(jenis: string): number {
  const t = jenis.toLowerCase();
  const teks =
    t === "" ||
    t.includes("json") ||
    t.includes("x-www-form-urlencoded") ||
    t.startsWith("text/") ||
    t.startsWith("multipart/");
  return teks ? BATAS_BADAN : BATAS_BERKAS;
}

/** What Vercel puts in `req.body` for a content type. `undefined` means invalid JSON. */
export function uraiBadan(jenis: string, mentah: Buffer): unknown {
  if (mentah.length === 0) return undefined;
  const t = jenis.toLowerCase();
  if (t.includes("application/json")) {
    try {
      return JSON.parse(mentah.toString("utf8"));
    } catch {
      return undefined;
    }
  }
  if (t.includes("application/x-www-form-urlencoded")) {
    return Object.fromEntries(new URLSearchParams(mentah.toString("utf8")));
  }
  if (t.startsWith("text/")) return mentah.toString("utf8");
  return mentah;
}

/** A session id from the X-Sesi header or the _sesi query, or null. */
function angkaSesi(v: string | string[] | null | undefined): number | null {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function buatApp(opsi: OpsiApp): Promise<{ server: http.Server; rute: Rute[] }> {
  const aturan = compileRules(opsi.config);
  const rute = petaRute(opsi.akar);
  const muat =
    opsi.muat ??
    (async (r: Rute) => {
      const mod = (await import(pathToFileURL(r.mutlak).href)) as { default?: unknown };
      if (typeof mod.default !== "function") throw new Error(`${r.berkas} has no default handler`);
      return mod.default as ApiHandler;
    });
  // Eager, so a handler that fails to load stops the start instead of the first visitor.
  const penangan = new Map<string, ApiHandler>();
  for (const r of rute) penangan.set(r.berkas, await muat(r));
  const mulai = Date.now();
  const halamanTiada = cariBerkas(opsi.dist, "/404.html");

  const jalankan = async (
    req: http.IncomingMessage,
    res: http.ServerResponse,
    url: URL,
    path: string,
  ): Promise<void> => {
    const hit = cocokkanRute(rute, path);
    if (!hit) return tak(res, 404, { ok: false, kode: "tidak_ditemukan" });
    const handler = penangan.get(hit.rute.berkas)!;
    const baca = req.method !== "GET" && req.method !== "HEAD";
    let badan: unknown;
    if (baca) {
      const mentah = await bacaBadan(req, batasBadan(String(req.headers["content-type"] ?? "")));
      if (mentah === null) {
        res.setHeader("Connection", "close");
        return tak(res, 413, { ok: false, kode: "badan_terlalu_besar" });
      }
      badan = uraiBadan(String(req.headers["content-type"] ?? ""), mentah);
      if (
        badan === undefined &&
        mentah.length > 0 &&
        String(req.headers["content-type"] ?? "").includes("json")
      ) {
        return tak(res, 400, { ok: false, kode: "json_tidak_sah" });
      }
    }
    const r = req as ApiRequest;
    r.query = ambilQuery(url, hit.param);
    r.body = badan;
    const s = res as ApiResponse;
    s.status = (kode: number) => {
      res.statusCode = kode;
      return s;
    };
    s.json = (b: unknown) => {
      if (!res.getHeader("Content-Type"))
        res.setHeader("Content-Type", "application/json; charset=utf-8");
      akhiriJson(req, res, JSON.stringify(b));
    };
    const detik = aturan.durasiMaks(hit.rute.berkas) ?? DURASI_BAWAAN_DETIK;
    const batas = setTimeout(() => {
      if (!res.writableEnded) tak(res, 504, { ok: false, kode: "kehabisan_waktu" });
    }, detik * 1000);
    // Which running session this request means, for currentSesi() (src/lib/sesi-konteks.ts).
    let penanya: PenanyaSesi | null | undefined;
    const konteks = {
      siapa: () => (penanya === undefined ? (penanya = currentSession(r)) : penanya),
      diminta: angkaSesi(req.headers["x-sesi"] ?? url.searchParams.get("_sesi")),
    };
    try {
      await dalamKonteksSesi(konteks, () => handler(r, s));
    } catch (err) {
      console.error(`[server] ${hit.rute.berkas} threw:`, err);
      tak(res, 500, { ok: false, kode: "galat_server" });
    } finally {
      clearTimeout(batas);
    }
  };

  const server = http.createServer((req, res) => {
    // An answer that takes long is named in the journal (route and action only, never the query string),
    // so a slow page can be traced to the request that held the process.
    const t0 = Date.now();
    const lingkup: Lingkup = { n: 0, ms: 0 };
    res.on("close", () => {
      const ms = Date.now() - t0;
      catat(kunciRute(req.method ?? "GET", req.url ?? "/"), res.statusCode, ms, lingkup);
      if (ms < AMBANG_LAMBAT_MS) return;
      const [jalur = "", kueri = ""] = (req.url ?? "").split("?");
      const aksi = new URLSearchParams(kueri).get("aksi");
      console.warn(
        `[server] slow ${req.method} ${jalur}${aksi ? `?aksi=${aksi.slice(0, 40)}` : ""} ${res.statusCode} ${ms} ms`,
      );
    });
    void dalamLingkup(lingkup, async () => {
      let url: URL;
      try {
        url = new URL(req.url ?? "/", "http://iris.local");
      } catch {
        return tak(res, 400, { ok: false, kode: "alamat_tidak_sah" });
      }
      const asli = url.pathname;

      // As on Vercel, a redirect carries only its Location (and the platform's
      // own HSTS), not vercel.json's header rules.
      const alih = aturan.alihkan(String(req.headers.host ?? ""), asli, url.search);
      if (alih) {
        res.statusCode = alih.status;
        res.setHeader("Location", alih.lokasi);
        res.setHeader("Strict-Transport-Security", "max-age=63072000");
        res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
        res.end();
        return;
      }

      // The games host (server/kuis-host.ts): its `/` is the quiz page, its other pages go back
      // to `/`, and /kuis on any other host forwards there.
      const kuis = aturKuis(String(req.headers.host ?? ""), asli, url.search);
      if (kuis?.jenis === "alih") {
        res.statusCode = 302;
        res.setHeader("Location", kuis.lokasi);
        res.setHeader("Cache-Control", "no-store");
        res.end();
        return;
      }

      // vercel.json's headers go on every other answer; a handler may still replace one.
      for (const [k, v] of aturan.header(asli)) res.setHeader(k, v);

      // A manual announcement to every open page, for load tests and for operations. Closed unless the
      // metrics token is configured and sent.
      if (asli === "/api/sehat" && url.searchParams.get("siarkan") === "1") {
        if (
          req.method !== "POST" ||
          !opsi.siarkan ||
          !bolehLihat(String(req.headers["x-metrik"] ?? ""))
        ) {
          return tak(res, 404, { ok: false, kode: "tidak_ditemukan" });
        }
        const b = (await bacaBadanKecil(req, 1024)) as { t?: unknown } | null;
        const t = Array.isArray(b?.t) ? b.t.filter((x): x is string => typeof x === "string") : [];
        if (!t.length) return tak(res, 400, { ok: false, kode: "format_salah" });
        return tak(res, 200, { ok: true, sampai: opsi.siarkan(t) });
      }

      if (asli === "/api/sehat") {
        const badan: Record<string, unknown> = {
          ok: true,
          host: hostname(),
          sha: opsi.sha ?? process.env.IRIS_BUILD_SHA ?? null,
          jalanDetik: Math.round((Date.now() - mulai) / 1000),
          latar: jumlahLatar(),
          kolam: statusKolam(),
          soket: jumlahSoket(),
          jedaLoopMs: jedaLoop(),
        };
        // Several workers: each one's own line, so a stuck or lagging worker shows (no token needed, no secrets).
        if (url.searchParams.get("klaster") === "1" && opsi.kumpulkan) {
          const baris = (await opsi.kumpulkan("stat")).filter((x) => x && typeof x === "object");
          badan.pekerja = baris;
        }
        // The per-route numbers, only with the metrics token (closed when none is configured).
        if (url.searchParams.get("metrik") === "1") {
          if (!bolehLihat(String(req.headers["x-metrik"] ?? ""))) {
            return tak(res, 404, { ok: false, kode: "tidak_ditemukan" });
          }
          // With several workers the numbers of all of them add up; `pekerja` says how many answered.
          let hasil;
          if (opsi.kumpulkan) {
            const daftar = (await opsi.kumpulkan("metrik")).filter(
              (x): x is Mentah => !!x && typeof x === "object" && Array.isArray((x as Mentah).rute),
            );
            hasil = { ...ringkasDari(daftar), pekerja: daftar.length };
            if (url.searchParams.get("ulang") === "1") await opsi.kumpulkan("ulang");
          } else {
            hasil = ringkas();
            if (url.searchParams.get("ulang") === "1") ulang();
          }
          return tak(res, 200, { ...badan, ...hasil });
        }
        if (url.searchParams.get("db") === "1" && opsi.periksaDb) {
          try {
            await Promise.race([
              opsi.periksaDb(),
              new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 3000)),
            ]);
            badan.db = true;
          } catch {
            badan.db = false;
            badan.ok = false;
          }
        }
        return tak(res, badan.ok ? 200 : 503, badan);
      }

      if (asli.startsWith("/f/"))
        return sajikanBerkas(req, res, asli, opsi.bacaBerkas, opsi.cekBerkas);

      const path = kuis?.jenis === "tulis" ? kuis.path : aturan.tulisUlang(asli);
      if (path === "/api" || path.startsWith("/api/")) {
        try {
          await jalankan(req, res, url, path);
        } catch (err) {
          console.error("[server] request failed:", err);
          tak(res, 500, { ok: false, kode: "galat_server" });
        }
        return;
      }

      if (req.method !== "GET" && req.method !== "HEAD") {
        res.setHeader("Allow", "GET, HEAD");
        res.statusCode = 405;
        res.end();
        return;
      }
      const f = cariBerkas(opsi.dist, path);
      if (f) return sajikan(req, res, f, path);
      if (halamanTiada) return sajikan(req, res, halamanTiada, path, 404);
      res.statusCode = 404;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end("Not found");
    }).catch((err) => {
      console.error("[server] unhandled:", err);
      if (!res.headersSent) tak(res, 500, { ok: false, kode: "galat_server" });
      else res.destroy();
    });
  });
  // cloudflared keeps connections open; stay longer than its idle time.
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.requestTimeout = 120_000;
  return { server, rute };
}
