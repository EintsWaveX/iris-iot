// What check.mjs does not reach on the Konsol band (page 04a): each dialog and the Lainnya menu, in both themes at 1440 and
// 390, measured as gaps04.mjs measures the mockup (overflow, contrast, clipped text, a dialog inside the window with every
// control reachable). Opens only; saves nothing. Needs the running session (rig session 2 2026-12-01).
// Usage (from rig/e2e): RIG_INSTANCE=1 node slices/v2-build/konsol-band-gaps.mjs
import { open, closeBrowser, BASE } from "../../lib.mjs";
import { measure } from "../v2-mockups/measure.mjs";

const btn = (p, text) => p.locator(".hero__acts button", { hasText: text }).first();
// Perpanjang and Akhiri Sesi sit in Lainnya on the phone
const band = (cls, label) => async (p) => {
  if (await p.locator(`.hero__acts ${cls}`).isVisible()) return p.locator(`.hero__acts ${cls}`).click();
  await btn(p, "Lainnya").click();
  await p.locator(".more__phone button", { hasText: label }).click();
};
const surfaces = [
  ["Umumkan", (p) => btn(p, "Umumkan").click(), "dialog[open]"],
  ["Absensi Asisten", (p) => p.locator(".hero__acts .att").click(), "dialog[open]"],
  ["Server", (p) => btn(p, "Server").click(), "dialog[open]"],
  ["Ada Masalah?", (p) => btn(p, "Ada Masalah?").click(), "dialog[open]"],
  ["Lainnya", (p) => btn(p, "Lainnya").click(), ".more[role=dialog]"],
  ["Perpanjang", band(".hero__ext", "Perpanjang"), "dialog[open]"],
  ["Akhiri Sesi", band(".hero__end", "Akhiri Sesi"), "dialog[open]"],
];
let fails = 0;
for (const theme of ["dark", "light"]) for (const [w, h] of [[1440, 900], [390, 844]]) {
  const { page, close } = await open("adsHadir", { w, h });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.addInitScript((t) => { localStorage.setItem("iris-theme", t); }, theme);
  for (const [name, openIt, root] of surfaces) {
    await page.goto(`${BASE}/session`, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    try { await openIt(page); } catch (e) { fails++; console.log(`FAIL ${theme} ${w} ${name}: cannot open (${e.message.split("\n")[0]})`); continue; }
    await page.waitForTimeout(500);
    const m = await page.evaluate(measure, root);
    const bad = m.over > 0 || m.low.length || m.clipped.length || m.dlgFits === false || m.dlgOver > 0 || m.unreachable?.length || errs.length;
    if (bad) fails++;
    console.log(`${bad ? "FAIL" : "ok  "} ${theme} ${w} ${name} ${bad ? JSON.stringify(m) + " " + errs.join("; ") : ""}`);
  }
  await close();
}
await closeBrowser();
console.log(fails ? `\n${fails} FAILED` : "\nall ok");
process.exit(fails ? 1 : 0);
