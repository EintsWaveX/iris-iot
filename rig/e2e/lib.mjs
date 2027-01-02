/**
 * Helpers for interactive audit scripts (open a drawer, a dialog, a popover, take a screenshot).
 * Signs in as a fictional role through the real API, like sweep.mjs. Local rig only.
 *
 *   import { open, shot } from "../lib.mjs";           // from rig/e2e/slices/<slice>/x.mjs
 *   const { page, close } = await open("admin", { w: 1280, h: 720, theme: "dark" });
 *   await page.goto(`${BASE}/team`); await page.click("text=Tambah Asisten"); await shot(page, "S3c", "team-add");
 *   await close();
 *
 * Roles: guest, praktikan (joined to the running demo session), praktikanTeman (the same group), praktikanLihat, admin (Koordinator),
 * kepalaASO, kepalaARM, devARM, asisten, adsHadir, pencipta, latihanPanel (Recruitment panel in practice
 * mode), latihanCaas (Recruitment as a candidate). Shots go to .rig/shots/audit/<slice>/<name>.png.
 * RULES on the SHARED instance 0 (port 8787): never move the rig clock, never end or cancel the demo session,
 * never call latihan-ulang, latihan-samakan or latihan-keluar, never run rig reset/down. Read, open, look, shoot.
 * On YOUR OWN instance (`rig -i N up`, then `eval "$(rig -i N env)"`) you may do all of that: it is yours, and
 * `rig -i N reset` puts it back to the golden snapshot. Never touch an instance another agent owns.
 */
import { chromium, request } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

/** Which rig instance to talk to: RIG_BASE wins, else RIG_INSTANCE (default 0 = port 8787; instance N = 8787 + 10N). */
export const INSTANCE = Number(process.env.RIG_INSTANCE ?? 0);
export const BASE = process.env.RIG_BASE ?? `http://localhost:${8787 + 10 * INSTANCE}`;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const ROLES = {
  guest: { kind: "guest" },
  praktikan: { kind: "student", nim: "999100000061", join: true },
  praktikanTeman: { kind: "student", nim: "999100000062", join: true },
  praktikanLihat: { kind: "student", nim: "999100000001" },
  admin: { kind: "asisten", nim: "999000000001" },
  kepalaASO: { kind: "asisten", nim: "999000000011" },
  kepalaARM: { kind: "asisten", nim: "999000000016" },
  devARM: { kind: "asisten", nim: "999000000026" },
  asisten: { kind: "asisten", nim: "999000000027" },
  adsHadir: { kind: "asisten", nim: "999000000023" },
  pencipta: { kind: "asisten", nim: "999000000030" },
  latihanPanel: { kind: "asisten", nim: "999000000001", latihan: "asisten" },
  latihanCaas: { kind: "asisten", nim: "999000000001", latihan: "caas" },
};
let browser;
const H = { origin: BASE, "content-type": "application/json" };

export async function open(roleName, { live = true, w = 1280, h = 720, theme = "dark", lang = "id", csp = false } = {}) {
  const role = ROLES[roleName];
  if (!role) throw new Error(`unknown role ${roleName}`);
  browser ??= await chromium.launch({ executablePath: "/usr/bin/google-chrome-stable", headless: true });
  const context = await browser.newContext({ viewport: { width: w, height: h }, bypassCSP: !csp, reducedMotion: "reduce", locale: lang === "en" ? "en-US" : "id-ID" });
  // A page on localhost dials instance 0's relay (8788); each instance has its own. `live: false` dials nobody: a page that hears nothing of what others save.
  await context.addInitScript((port) => { const W = window.WebSocket; window.WebSocket = class extends W { constructor(u, ...x) { super(String(u).replace(":8788/", `:${port}/`), ...x); } }; }, live ? 8788 + 10 * INSTANCE : 1);
  await context.addInitScript(({ theme }) => { try { localStorage.setItem("iris-theme", theme); } catch {} }, { theme });
  if (role.kind === "asisten") {
    const r = await context.request.post(`${BASE}/api/auth/assistant`, { headers: H, data: { nim: role.nim, password: `${role.nim}rig` } });
    if (!(await r.json()).ok) throw new Error("asisten sign-in failed");
    if (role.latihan) await context.request.post(`${BASE}/api/recruitment/latihan-masuk`, { headers: H, data: { as: role.latihan } });
  } else if (role.kind === "student") {
    let data = { nim: role.nim, tujuan: "lihat" };
    if (role.join) {
      const a = await request.newContext();
      await a.post(`${BASE}/api/auth/assistant`, { headers: H, data: { nim: "999000000001", password: "999000000001rig" } });
      const cur = await (await a.get(`${BASE}/api/session/current`, { headers: { origin: BASE } })).json();
      await a.dispose();
      data = { nim: role.nim, kodeSesi: cur.sesi.kodeMasuk, tujuan: "praktikum" };
    }
    const r = await context.request.post(`${BASE}/api/auth/student`, { headers: H, data });
    if (!(await r.json()).ok) throw new Error("student sign-in failed");
  }
  const page = await context.newPage();
  return { page, context, close: () => context.close() };
}

/** Full-page screenshot with the RIG badge, saved under .rig/shots/audit/<slice>/<name>.png. Returns the path. */
export async function shot(page, slice, name, { full = true } = {}) {
  const dir = path.join(ROOT, ".rig/shots/audit", slice);
  fs.mkdirSync(dir, { recursive: true });
  await page.evaluate(() => {
    if (document.getElementById("rig-badge")) return;
    const b = document.createElement("div");
    b.id = "rig-badge"; b.textContent = "RIG: FAKE DATA";
    b.style.cssText = "position:fixed;z-index:2147483647;left:8px;bottom:8px;padding:2px 8px;font:700 11px/1.6 monospace;background:#ffd23f;color:#111;border-radius:4px;pointer-events:none";
    document.body.appendChild(b);
  });
  const p = path.join(dir, `${name}.png`);
  await page.screenshot({ path: p, fullPage: full });
  return p;
}
export const closeBrowser = async () => { await browser?.close(); browser = undefined; };
