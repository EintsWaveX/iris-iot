// Phase 1, final review fixes: the header menus hand focus in and back, Keluar's first press keeps the menu open, Enter
// in a field does not close a v2 Dialog, a toast shows above an open dialog, and the projector's mini bar names the
// projected group. Needs a running session: `rig/rig -i N session` first.
// Run: cd rig/e2e && RIG_INSTANCE=N node slices/v2-build/review.mjs
import { open, closeBrowser, BASE } from "../../lib.mjs";

const failures = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failures.push(what); };
const go = async (page, path) => { await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" }); await page.waitForTimeout(1200); };

// Header menus: a disclosure, focus moves in on open and back to the button on Esc
{
  const { page, close } = await open("asisten", { w: 1280, h: 800 });
  await go(page, "/");
  check((await page.$$('[role="menu"], [aria-haspopup="menu"]')).length === 0, "menus are disclosures, not ARIA menus");
  await page.click("button.avatar");
  await page.waitForTimeout(100);
  check(await page.evaluate(() => !!document.activeElement?.closest(".menu.open")), "opening the account menu moves focus into it");
  await page.keyboard.press("Escape");
  check(await page.evaluate(() => document.activeElement?.matches("button.avatar")), "Esc gives focus back to the avatar");

  // Keluar during a running session asks first: the menu stays open to show the question
  await page.click("button.avatar");
  await page.waitForTimeout(100);
  const keluar = page.locator(".menu.open button.menu__link", { hasText: /^Keluar$/ });
  await keluar.click();
  await page.waitForTimeout(150);
  const asked = await page.$eval(".menu.open [data-sure]", (b) => b.textContent.trim()).catch(() => "");
  check(asked === "Ya, Keluar", `Keluar's first press keeps the menu open and asks ("${asked}")`);
  await close();
}

// Dialog and toast, on the footer's Yang baru dialog
{
  const { page, close } = await open("guest", { w: 1280, h: 800 });
  await go(page, "/");
  await page.click("button.ver");
  await page.waitForSelector("dialog.dlg[open]");
  await page.evaluate(() => {
    const i = document.createElement("input");
    i.id = "probe";
    document.querySelector("dialog.dlg[open] .dlg__head").after(i);
  });
  await page.focus("#probe");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  check(await page.$eval("dialog.dlg", (d) => d.open), "Enter in a field keeps the dialog open");

  if (!(await page.$eval("dialog.dlg", (d) => d.open))) await page.click("button.ver"); // the toast check needs it open
  await page.waitForSelector("dialog.dlg[open]");
  await page.evaluate(() => window.Toast?.show("Uji toast", "ok", { undo: () => {} }));
  await page.waitForSelector(".toast[data-shown]");
  await page.waitForTimeout(400);
  const onTop = await page.$eval(".toast[data-shown]", (t) => {
    const r = t.getBoundingClientRect();
    return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest(".toast");
  });
  check(onTop, "a toast shows above the open dialog");
  const undo = await page.locator(".toast button.btn--small").click({ trial: true, timeout: 2000 }).then(() => true, () => false);
  check(undo, "its Urungkan can be pressed while the dialog is open");
  await close();
}

// Projector: an Asisten projecting group 3 sees "Kelompok 3" in the mini bar
{
  const { page, close } = await open("asisten", { w: 1280, h: 800 });
  await page.goto(`${BASE}/`);
  await page.evaluate(() => sessionStorage.setItem("iris-proyektor", "3"));
  await go(page, "/dashboard");
  const bar = await page.$eval(".minibar .minibar__in b", (b) => b.textContent.trim()).catch(() => "");
  check(/Kelompok 3$/.test(bar), `the projector's mini bar names the projected group ("${bar}")`);
  await close();
}

await closeBrowser();
console.log(failures.length ? `\n${failures.length} FAIL` : "\nall ok");
process.exit(failures.length ? 1 : 0);
