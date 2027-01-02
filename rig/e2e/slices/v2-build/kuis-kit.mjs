// The quiz on the rig: a running Module 4 session, real players over the game's own socket, and pages on the games host.
import { BASE } from "../../lib.mjs";
import { chromium } from "playwright-core";
import { WebSocket } from "../../../../apps/web/node_modules/ws/wrapper.mjs";
import { kue, rig, sleep, sql, until } from "./kit.mjs";

export const GAMES = BASE.replace("//localhost", "//games.localhost");
const H = (o) => ({ origin: o, "content-type": "application/json" });
const masuk = async (asal, jalan, body) => {
  const minta = () => fetch(`${asal}/api/auth/${jalan}`, { method: "POST", headers: H(asal), body: JSON.stringify(body) });
  const r = await minta().catch(minta), d = await r.json(); // the first try after a restore may reuse a connection of the old server
  if (!d.ok) throw new Error(`${jalan} ${body.nim}: ${JSON.stringify(d)}`);
  return r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
};
export const asisten = (nim = "999000000001", asal = GAMES) => masuk(asal, "assistant", { nim, password: `${nim}rig` });

/** Slot 2 on Tuesday 1 December runs Module 4; answers its code. */
export async function sesiEmpat(kelas = "reguler", sisa = 5) {
  // Just after a restore the clock and the server may not answer yet.
  try { rig("clock", "2026-12-01T09:31:00+07:00"); return await mulaiEmpat(kelas); } catch (e) { if (!sisa) throw e; await sleep(1000); return sesiEmpat(kelas, sisa - 1); }
}
async function mulaiEmpat(kelas) {
  const cookie = await asisten("999000000001", BASE);
  const r = await (await fetch(`${BASE}/api/session`, { method: "POST", headers: { ...H(BASE), cookie }, body: JSON.stringify({ tanggal: "2026-12-01", modul: 4, slot: 2, kelas, paksa: "uji kuis di rig, bukan sesi sungguhan" }) })).json();
  if (!r.ok) throw new Error(`session: ${JSON.stringify(r)}`);
  return (await (await fetch(`${BASE}/api/session/current`, { headers: { cookie } })).json()).sesi.kodeMasuk;
}
export const roster = (n) => sql(`select nim from sesi_anggota where sesi_id=(select id from sesi where status='berjalan') order by nim limit ${n}`).split("\n").filter(Boolean);

/** A player's phone without a screen: `lihat` is the last view, `kirim` sends, `pesan` is everything that came. */
export async function pemain(nim, kode) {
  const cookie = await masuk(GAMES, "student", { nim, kodeSesi: kode, tujuan: "praktikum" });
  return sambung(cookie, nim);
}
export async function sambung(cookie, nim, b = "id") {
  const ws = new WebSocket(`${GAMES.replace("http", "ws")}/kuis/ws?b=${b}`, { headers: { cookie, origin: GAMES } });
  const o = { nim, cookie, ws, lihat: null, aku: null, pesan: [], tutup: null, kirim: (m) => ws.send(JSON.stringify(m)), putus: () => ws.close() };
  ws.on("message", (x) => { const m = JSON.parse(x); o.pesan.push(m); if (m.t === "lihat") o.lihat = m.d; if (m.t === "aku") o.aku = m; });
  ws.on("close", (k, a) => { o.tutup = { kode: k, alasan: String(a) }; });
  ws.on("error", (e) => { o.tutup ??= { kode: 0, alasan: e.message }; });
  await until(() => o.lihat || o.tutup, undefined, 5000);
  return o;
}
export const semua = async (n, kode) => { const out = []; for (const nim of roster(n)) { out.push(await pemain(nim, kode)); await sleep(20); } return out; };

const DIR = "../../.rig/shots/audit/v2-build/kuis";
let peramban; // its own: the games host needs a name of its own
/** The game in a browser, signed in with `cookie`. */
export async function layar(cookie, { w = 1920, h = 1080, tema = "dark", diam = true, hp = false } = {}) {
  peramban ??= await chromium.launch({ executablePath: "/usr/bin/google-chrome-stable", args: ["--host-resolver-rules=MAP games.localhost 127.0.0.1"] });
  const c = await peramban.newContext({ viewport: { width: w, height: h }, reducedMotion: diam ? "reduce" : "no-preference", locale: "id-ID", hasTouch: hp, isMobile: hp, deviceScaleFactor: hp ? 2 : 1 });
  await c.addCookies(kue(cookie, GAMES));
  await c.addInitScript((t) => localStorage.setItem("iris-theme", t), tema);
  const p = await c.newPage();
  p.setDefaultTimeout(6000);
  p.salah = [];
  p.on("pageerror", (e) => p.salah.push(e.message));
  p.on("console", (m) => m.type() === "error" && p.salah.push(m.text()));
  await p.goto(GAMES + "/");
  // The bar ignores presses for half a second after the screen changed (a slow double click).
  p.tekan = async (nama) => { await sleep(550); await p.locator(".kz-act").getByRole("button", { name: nama }).click(); };
  /** Two presses on one spot, `jeda` ms apart, whatever stands there by then. */
  p.dobel = async (nama, jeda = 300) => { await sleep(550); const b = await p.locator(".kz-act").getByRole("button", { name: nama }).boundingBox(), x = b.x + b.width - 24, y = b.y + b.height / 2; await p.mouse.click(x, y); await sleep(jeda); await p.mouse.click(x, y); };
  p.fase = (f) => until(() => p.locator(`.kz-main[data-fase="${f}"]`).count(), 1, 6000);
  p.foto = (n) => p.screenshot({ path: `${DIR}/${n}.png` });
  return p;
}
/** Closes every page of `layar`: one left open would go on holding the next scenario's quiz. */
export const tutupLayar = async () => { for (const c of peramban?.contexts() ?? []) await c.close(); };
