/**
 * Loaded with `node --import` by `rig` (server and seed). Three jobs:
 *
 *  1. Guard: refuse to run unless DATABASE_URL is a local iris_rig* database.
 *  2. Network fence: global fetch may only reach loopback hosts, so nothing in the rig can talk to a
 *     real service by accident (the web server's optional outbound calls, such as the Google Sheet QR
 *     watch or canva short links, fail loudly instead).
 *  3. Clock: a settable JavaScript clock, so a test can stand inside a slot's WIB window at any hour.
 *     POST http://127.0.0.1:$RIG_CLOCK_PORT/jam {"iso":"2026-11-02T09:00:00+07:00"} moves "now" (and lets it tick
 *     on from there), {"reset":true} goes back to the real clock, {} only reports. Only JavaScript time
 *     moves (the Date header with it); Postgres now() stays real.
 */
import http from "node:http";

const url = process.env.DATABASE_URL ?? "";
if (!/^postgres(ql)?:\/\/[^@/]*@(127\.0\.0\.1|localhost|\[::1\])(:\d+)?\/iris_rig\w*(\?.*)?$/.test(url)) {
  console.error("[rig] refusing to start: DATABASE_URL must be a local iris_rig* database");
  process.exit(1);
}
if (process.env.IRIS_RIG !== "1") {
  console.error("[rig] refusing to start: IRIS_RIG=1 is not set (run through ./rig/rig)");
  process.exit(1);
}

// ---- network fence -------------------------------------------------------------------------------
const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const u = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (!LOOPBACK.has(u.hostname)) {
    return Promise.reject(new Error(`[rig] outbound request blocked: ${u.hostname}`));
  }
  return realFetch(input, init);
};

// ---- settable clock ------------------------------------------------------------------------------
let offsetMs = 0;
const RealDate = Date;
class RigDate extends RealDate {
  constructor(...a) {
    if (a.length === 0) super(RealDate.now() + offsetMs);
    else super(...a);
  }
  static now() {
    return RealDate.now() + offsetMs;
  }
}
globalThis.Date = RigDate;

// Node writes the Date header from its own clock, which the swap above does not reach. The page measures the
// server's clock from that header (src/lib/clock.ts), so it follows the rig's clock too, as a real server's follows its own.
const writeHead = http.ServerResponse.prototype.writeHead;
http.ServerResponse.prototype.writeHead = function (...a) {
  if (!this.headersSent && this.sendDate) this.setHeader("Date", new RigDate().toUTCString());
  return writeHead.apply(this, a);
};

const port = Number(process.env.RIG_CLOCK_PORT ?? 8791);
if (!process.env.RIG_NO_CLOCK_SERVER) {
  const srv = http.createServer(async (req, res) => {
    if (req.method !== "POST" || req.url !== "/jam") {
      res.statusCode = 404;
      res.end("{}");
      return;
    }
    const chunks = [];
    for await (const c of req) chunks.push(c);
    let b = {};
    try {
      b = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
    } catch {
      res.statusCode = 400;
      res.end('{"ok":false}');
      return;
    }
    if (b.reset) offsetMs = 0;
    else if (typeof b.iso === "string") {
      const t = new RealDate(b.iso).getTime();
      if (Number.isNaN(t)) {
        res.statusCode = 400;
        res.end('{"ok":false,"why":"bad iso"}');
        return;
      }
      offsetMs = t - RealDate.now();
    }
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ ok: true, now: new RealDate(RealDate.now() + offsetMs).toISOString() }));
  });
  srv.on("error", () => {
    /* a second process (the seed) may find the port taken: the server's clock is the one that matters */
  });
  srv.listen(port, "127.0.0.1");
  srv.unref();
}
