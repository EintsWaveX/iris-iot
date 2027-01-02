// Page 03 in the Konsol: the Tabel Nilai view is the v2 ScoreTable, and a value typed there shows in the group's page.
// Needs a running session, so it is its own file. On instance 1:
//   rig/rig -i 1 restore rich && rig/rig -i 1 session 2 2026-12-01   (demo session 19, Modul 1; LAD holds group 3)
//   cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-nilai-konsol.mjs
//   rig/rig -i 1 restore rich
import { open, closeBrowser, BASE } from "../../lib.mjs";

const failures = [];
const expect = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures.push(name);
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : ` want ${JSON.stringify(want)}`}`);
};

const { page, close } = await open("adsHadir", { w: 1440, h: 900 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(`${BASE}/session`, { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
// since page 04b the table is a sheet over the room, opened from the Nilai lens
const K = "dialog[open]";
const table = async () => {
  await page.locator(".lensbar [role=tab]", { hasText: "Nilai" }).click();
  await page.locator(".room button", { hasText: "Tabel Nilai" }).click();
  await page.waitForSelector(`${K} input.cell`, { timeout: 8000 }).catch(() => {});
};
await table();

expect("Tabel Nilai is the v2 table, v1's is gone", [await page.$$eval(`${K} table.tbl`, (x) => x.length), await page.$$eval(".ntable", (x) => x.length)], [1, 0]);
expect("its head: title, SeeLabs, XLSX", await page.$eval(`${K} .dlg__head`, (h) => [h.querySelector("h2").textContent, ...[...h.querySelectorAll("button")].map((b) => b.textContent).slice(0, 2)]).catch(() => []), ["Tabel Nilai", "Cara Kerjanya", "Unduh XLSX"]);

const ivan = `${K} input.cell[aria-label="Ivan Sampel, TA"]`;
const before = await page.$eval(ivan, (e) => e.value).catch(() => null);
expect("LAD's own row is open", await page.$eval(ivan, (e) => e.readOnly).catch(() => null), false);
const v = before === "77" ? "76" : "77";
await page.click(ivan);
await page.keyboard.press("Control+A");
await page.keyboard.type(v);
await page.keyboard.press("Enter");
await page.waitForTimeout(1500);

// the group's page reads the same NilaiLive: under the Nilai lens, group 3's desk opens on its Nilai part
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
await page.locator('.desk__open[data-g="3"]').click();
await page.waitForTimeout(1000);
expect(`the group's page shows the value typed in the table (${v})`, await page.$eval('.gp .ntab input.cell[aria-label="Ivan Sampel, TA"]', (e) => e.value).catch(() => null), v);

// back to the table: the value is there
await table();
await page.waitForSelector(ivan, { timeout: 5000 }).catch(() => {});
expect("and the table still shows it", await page.$eval(ivan, (e) => e.value).catch(() => null), v);
expect("no page errors", errors, []);

await close();
await closeBrowser();
if (failures.length) {
  console.log(`\n${failures.length} FAIL`);
  process.exit(1);
}
console.log("\nall ok");
