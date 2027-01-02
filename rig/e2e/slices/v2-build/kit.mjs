// What every v2 page suite from page 07 on shares: the rig, a page as somebody, and what is on it.
import { execFileSync } from "node:child_process";
import { open, closeBrowser, BASE, INSTANCE } from "../../lib.mjs";

if (INSTANCE === 0) throw new Error("not on the shared instance");
export const failures = [], errors = [];
export const expect = (name, got, want) => {
  const ok = want instanceof RegExp ? want.test(String(got)) : JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures.push(name);
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : ` want ${want instanceof RegExp ? want : JSON.stringify(want)}`}`);
};
export const rig = (...a) => execFileSync("../../rig/rig", ["-i", String(INSTANCE), ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
export const sql = (q) => rig("psql", "-At", "-c", q).trim();
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const until = async (f, want, ms = 6000) => { const t = Date.now(); let v; do { v = await f(); if (want === undefined ? v : JSON.stringify(v) === JSON.stringify(want)) return v; await sleep(200); } while (Date.now() - t < ms); return v; };
export const fresh = () => rig("restore", "rich");
export const clock = (wib, hari = "01") => rig("clock", new Date(`2026-12-${hari}T${wib}:00+07:00`).toISOString());
export const start = async (role, path, { w = 1920, h = 1080, theme, before, wait, live, csp } = {}) => {
  const s = await open(role, { w, h, theme, live, csp });
  s.page.setDefaultTimeout(5000);
  s.page.on("pageerror", (e) => e.message.startsWith("Transition was skipped") || errors.push(e.message));
  await before?.(s.page);
  await s.page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  if (wait) await s.page.waitForSelector(wait, { timeout: 9000 }).catch(async () => console.log(`-- waited in vain for ${wait}: ${(await txt(s.page, "body"))?.slice(0, 400)}`));
  await sleep(1200);
  return { p: s.page, close: async () => { await s.page.unrouteAll({ behavior: "ignoreErrors" }); await s.close(); } };
};
/** "name=value; …" as cookies for a browser. Marked secure, as the server sends them: Chrome refuses a "__Host-" one otherwise, also on localhost. */
export const kue = (teks, url = BASE) => teks.split("; ").map((x) => { const [name, value] = x.split(/=(.*)/s); return { name, value, url: url.replace("http:", "https:") }; });
export const clean = (s) => s.replace(/\s+/g, " ").trim();
export const txt = (p, sel) => p.$eval(sel, (e) => e.innerText).then(clean, () => null);
export const all = (p, sel) => p.$$eval(sel, (x) => x.filter((e) => e.getClientRects().length).map((e) => e.innerText)).then((x) => x.map(clean));
export const n = (p, sel) => p.$$eval(sel, (x) => x.filter((e) => e.getClientRects().length).length);
export const click = async (p, sel, opt) => { await p.locator(sel, opt).filter({ visible: true }).first().click({ timeout: 4000 }).catch((e) => failures.push(`click ${sel} ${opt?.hasText ?? ""}: ${process.env.RINCI ? e.message : e.message.split("\n")[0]}`)); await sleep(350); };
export const dlg = (p, t) => click(p, "dialog.dlg[open] .btn", { hasText: t });
export const toast = (p, want) => until(() => p.$$eval(".toast__msg", (x) => x.at(-1)?.innerText ?? "").catch(() => ""), want);
export const wide = (p) => p.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));

/** Runs the scenarios named on the command line, or all, and ends the process. */
export async function run(scenarios) {
  const want = process.argv.slice(2);
  for (const k of want.length ? want : Object.keys(scenarios)) {
    console.log(`-- ${k}`);
    try { await scenarios[k](); } catch (e) { failures.push(`${k}: ${e.message.split("\n")[0]}`); console.log(`FAIL ${k} stopped: ${e.message.split("\n")[0]}`); }
  }
  expect("no page errors", errors, []);
  await closeBrowser();
  if (failures.length) { console.log(`\n${failures.length} FAILED:\n- ${failures.join("\n- ")}`); process.exit(1); }
  console.log("\nall ok");
}
