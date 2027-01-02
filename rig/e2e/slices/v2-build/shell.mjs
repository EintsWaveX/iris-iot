// Phase 1, Task 7: the v2 site header on the real site, per role, its menus, a ClientRouter round trip and the theme choice.
// Run: cd rig/e2e && RIG_INSTANCE=N node slices/v2-build/shell.mjs
import { open, shot, closeBrowser } from "../../lib.mjs";

const failures = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failures.push(what); };
const links = (p) => p.$$eval(".hdr .nav a", (as) => as.map((a) => a.textContent.trim()));

const want = {
  admin: ["Beranda", "Konsol", "Persiapan", "Penilaian", "Jadwal"],
  praktikanLihat: ["Beranda", "Dasbor", "Modul"],
  guest: ["Beranda", "Modul"],
};
for (const [role, list] of Object.entries(want)) {
  const { page, close } = await open(role, { w: 1280, h: 800 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${(await import("../../lib.mjs")).BASE}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  check((await links(page)).join() === list.join(), `${role}: the header shows ${list.join(", ")} (${(await links(page)).join(", ")})`);
  if (role === "guest") {
    // v1's .btn floor (48px) must not reach v2 buttons (DECISIONS 42): h-11 is 44px
    const hb = await page.$eval(".hdr .btn", (b) => Math.round(b.getBoundingClientRect().height));
    check(hb === 44, `guest: the header button is 44px tall (${hb})`);
  }
  check(((await page.$(".hdr .nav__more")) !== null) === (role === "admin"), `${role}: the Lab menu is ${role === "admin" ? "there" : "absent"}`);
  const opener = role === "guest" ? 'button.icon-btn[data-pop="m-display"]' : "button.avatar";
  const menuId = role === "guest" ? "#m-display" : "#m-account";
  check((await page.$(opener)) !== null, `${role}: ${role === "guest" ? "the Tampilan button, no avatar" : "an avatar"}`);
  const isOpen = () => page.$eval(menuId, (m) => m.classList.contains("open") && getComputedStyle(m).display !== "none");
  await page.click(opener);
  check(await isOpen(), `${role}: the menu opens on click`);
  await shot(page, "v2-build", `shell-${role}-menu`, { full: false });
  await page.keyboard.press("Escape");
  check(!(await isOpen()), `${role}: Esc closes it`);
  await page.click(opener);
  await page.mouse.click(640, 600);
  check(!(await isOpen()), `${role}: an outside click closes it`);
  if (role === "admin") {
    await page.click(".hdr .nav__more");
    check(await page.$eval("#m-lab", (m) => getComputedStyle(m).display !== "none"), "admin: the Lab menu opens");
    await page.keyboard.press("Escape");
  }
  // a ClientRouter round trip: the header persists, its menu still opens
  await page.click('.hdr .nav a:has-text("Modul"), .hdr .nav a:has-text("Konsol")');
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(400);
  await page.click('.hdr .nav a:has-text("Beranda")');
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(400);
  check((await page.$eval('.hdr .nav a[aria-current="page"]', (a) => a.textContent.trim()).catch(() => "")) === "Beranda", `${role}: after the round trip Beranda is current`);
  await page.click(opener);
  check(await isOpen(), `${role}: after the round trip the menu still opens`);
  await page.keyboard.press("Escape");
  check(!errors.length, `${role}: no script errors ${errors.join(" | ")}`);
  if (role === "guest") {
    await page.click(opener);
    const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
    await page.locator(`${menuId} .menu__row`, { hasText: "Tema" }).getByRole("button", { name: "Terang" }).click();
    check((await theme()) === "light", "Tema Terang applies at once");
    await page.locator(`${menuId} .menu__row`, { hasText: "Jam di navigasi" }).getByRole("button", { name: "Sembunyikan" }).click();
    await page.reload({ waitUntil: "networkidle" });
    check(!/\d\d:\d\d:\d\d/.test(await page.innerText(".hdr")), "a hidden clock stays hidden after a reload");
  }
  await close();
}
await closeBrowser();
console.log(failures.length ? `${failures.length} FAILED` : "all ok");
process.exitCode = failures.length ? 1 : 0;
