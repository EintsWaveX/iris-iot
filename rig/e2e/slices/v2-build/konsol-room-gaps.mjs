// What check.mjs does not reach in the Konsol room (page 04b): the five lenses, the keys, the comparison, a group's four parts
// with their dialogs, Riwayat Kelas, SeeLabs and the score table, in both themes at 1440 and 390, measured as konsol-band-gaps.mjs. Opens only; saves nothing.
// Run konsol-room.mjs first: it writes the class these states need. Then, from rig/e2e:
//   RIG_INSTANCE=1 node slices/v2-build/konsol-room-gaps.mjs
import { open, closeBrowser, BASE } from "../../lib.mjs";
import { measure } from "../v2-mockups/measure.mjs";

const SHOTS = process.env.SHOTS; // a folder: also save each state
const lens = (name) => (p) => p.locator(".lensbar [role=tab]", { hasText: name }).click();
const part = (name) => (p) => p.locator(".gp__tabs [role=tab]", { hasText: name }).click();
const shut = async (p) => { const x = p.locator(".side__close:visible"); if (await x.count()) await x.first().click(); await p.waitForTimeout(250); };
const states = [
  ["Semua", async () => {}, ".room"],
  ["Data", lens("Data"), ".room"],
  ["Nilai", lens("Nilai"), ".room"],
  ["Anggota", lens("Anggota"), ".room"],
  ["Blank and Kunci", async (p) => { await lens("Blank")(p); await p.locator(".bheads .switch").click(); }, ".room"],
  ["One blank", async (p) => p.locator(".bh.hot").first().click(), ".side"],
  ["Group: Blank with Kunci", async (p) => { await shut(p); await p.locator(".desk__open").nth(0).click(); await p.locator(".gp__bar .switch").click(); }, ".side"],
  ["Group: Data, stopped", async (p) => { await shut(p); await p.locator(".desk__open").nth(1).click(); await part("Data")(p); }, ".side"],
  ["Bandingkan Kelompok", async (p) => p.locator(".gacts .btn", { hasText: "Bandingkan" }).click(), "dialog[open]"],
  ["Ganti Asisten", async (p) => { await p.keyboard.press("Escape"); await p.locator(".gp__acts .btn", { hasText: "Ganti Asisten" }).click(); }, "dialog[open]"],
  ["Group: Nilai with Isi Sekaligus", async (p) => { await p.keyboard.press("Escape"); await shut(p); await p.locator(".desk__open").nth(2).click(); await part("Nilai")(p); await p.locator(".bulk__t").click(); }, ".side"],
  ["Group: Anggota", async (p) => { await shut(p); await p.locator(".desk__open").nth(0).click(); await part("Anggota")(p); }, ".side"],
  ["Pindah Kelompok", async (p) => p.locator(".gp__body .acts .btn", { hasText: "Pindah Kelompok" }).click(), "dialog[open]"],
  ["Untuk Dikerjakan", async (p) => { await p.keyboard.press("Escape"); await shut(p); }, ".side"],
  ["Riwayat Kelas", async (p) => p.locator(".todo__foot .btn", { hasText: "Riwayat Kelas" }).click(), "dialog[open]"],
  ["SeeLabs", async (p) => { await p.keyboard.press("Escape"); await p.locator(".hero__acts button", { hasText: "Lainnya" }).click(); await p.locator(".mrow", { hasText: "SeeLabs" }).click(); }, "dialog[open]"],
  ["Tabel Nilai", async (p) => { await p.keyboard.press("Escape"); await lens("Nilai")(p); await p.locator(".room button", { hasText: "Tabel Nilai" }).click(); await p.waitForSelector("dialog[open] table.tbl"); }, "dialog[open]"],
];
let fails = 0;
const run = async (theme, w, h) => {
  const { page, close } = await open("adsHadir", { w, h, theme });
  page.setDefaultTimeout(6000);
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${BASE}/session`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".v2 .desk");
  await page.waitForTimeout(1500);
  for (const [name, go, root] of states) {
    try { await go(page); } catch (e) { fails++; console.log(`FAIL ${theme} ${w} ${name}: cannot open (${e.message.split("\n")[0]})`); continue; }
    await page.waitForTimeout(500);
    const m = await page.evaluate(measure, root);
    const bad = m.over > 0 || m.low.length || m.clipped.length || m.dlgFits === false || m.dlgOver > 0 || m.unreachable?.length || errs.length;
    if (bad) fails++;
    console.log(`${bad ? "FAIL" : "ok  "} ${theme} ${w} ${name} ${bad ? JSON.stringify(m) + " " + errs.join("; ") : ""}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/g-${theme}-${w}-${name.split(" ")[0]}${name.startsWith("One") ? "blank" : ""}.png` });
  }
  await close();
};
await Promise.all([run("dark", 1440, 900), run("light", 1440, 900), run("dark", 390, 844), run("light", 390, 844)]);
await Promise.all([run("dark", 1024, 768), run("light", 1024, 768), run("dark", 1920, 1080), run("light", 1920, 1080)]);
await closeBrowser();
console.log(fails ? `\n${fails} FAILED` : "\nall ok");
process.exit(fails ? 1 : 0);
