/**
 * Smoke test: signs in as a few fictional roles on the chosen rig instance, opens key pages and fails on page errors,
 * console errors, non-200 responses or horizontal overflow. `rig doctor --deep` runs it.
 *   RIG_INSTANCE=1 node smoke.mjs        (or RIG_BASE=http://localhost:8797)
 */
import { open, BASE, closeBrowser } from "./lib.mjs";

const plan = [
  ["guest", ["/", "/login", "/lab-profile", "/modules", "/privacy", "/en/"]],
  ["admin", ["/dashboard", "/servers", "/reports", "/team", "/schedule", "/account", "/kuis"]],
  ["asisten", ["/dashboard", "/grading", "/tp", "/preparation"]],
  ["latihanPanel", ["/recruitment/panel", "/recruitment/hadir", "/recruitment/qr"]],
  ["latihanCaas", ["/recruitment", "/recruitment/test"]],
];
let bad = 0, n = 0;
for (const [role, routes] of plan) {
  const { page, close } = await open(role, { w: 1280, h: 720 });
  const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && errs.push("console: " + m.text().slice(0, 140)));
  for (const r of routes) {
    errs.length = 0;
    const resp = await page.goto(BASE + r, { waitUntil: "networkidle", timeout: 30000 }).catch((e) => ({ status: () => "ERR " + e.message }));
    const st = resp.status();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth).catch(() => 0);
    // The client is built with instance 0's relay port, so on another instance that socket is refused.
    const real = errs.filter((e) => !/401|404|Failed to load resource/.test(e) && !(/:8788\/siaran/.test(e) && !BASE.endsWith(":8787")));
    const ok = st === 200 && over <= 1 && real.length === 0;
    n++; if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${role.padEnd(13)} ${r.padEnd(24)} ${st}${over > 1 ? ` overflow+${over}` : ""}${real.length ? " " + real[0] : ""}`);
  }
  await close();
}
await closeBrowser();
console.log(`smoke: ${n - bad}/${n} ok on ${BASE}`);
process.exit(bad ? 1 : 0);
