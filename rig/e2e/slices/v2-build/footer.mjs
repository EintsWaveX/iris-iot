// Phase 1, Task 9: the v2 footer and the phone tab bar. Run: cd rig/e2e && RIG_INSTANCE=N node slices/v2-build/footer.mjs
import { open, shot, closeBrowser, BASE } from "../../lib.mjs";

const failures = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failures.push(what); };
const go = async (page, path) => { await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" }); await page.waitForTimeout(800); };

// The phone: the header nav hides, the role's links sit in the tab bar with aria-current on the page
const tabs = { admin: ["Beranda", "Konsol", "Persiapan", "Penilaian", "Jadwal", "Lab"], praktikanLihat: ["Beranda", "Dasbor", "Modul"], guest: ["Beranda", "Modul"] };
for (const [role, want] of Object.entries(tabs)) {
  const { page, close } = await open(role, { w: 390, h: 844 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await go(page, "/modules");
  check((await page.$eval(".hdr .nav", (n) => getComputedStyle(n).display).catch(() => "none")) === "none", `${role} 390: the header nav is hidden`);
  const got = await page.$$eval(".tabbar a, .tabbar button", (as) => as.filter((a) => a.getClientRects().length).map((a) => a.textContent.trim()));
  check(got.join() === want.join(), `${role} 390: the tab bar shows ${want.join(", ")} (${got.join(", ")})`);
  const cur = await page.$eval('.tabbar [aria-current="page"]', (a) => a.textContent.trim()).catch(() => "");
  check(cur === "Modul" || (role === "admin" && cur === "Lab"), `${role} 390: the page's tab is current (${cur})`);
  if (role === "admin") {
    await page.click(".tabbar button");
    const sheet = await page.$eval("#m-lab", (m) => { const r = m.getBoundingClientRect(); return { shown: getComputedStyle(m).display !== "none", bottom: Math.round(r.bottom), vh: innerHeight, left: Math.round(r.left) }; });
    check(sheet.shown && sheet.bottom <= sheet.vh - 64 && sheet.left >= 0, `admin 390: Lab opens as a sheet above the tab bar (${JSON.stringify(sheet)})`);
    await shot(page, "v2-build", "tabbar-lab-sheet", { full: false });
    await page.keyboard.press("Escape");
  }
  // Review Focus 5: the footer's last link is clickable, not under the fixed tab bar
  await page.locator(".ftr .links a").last().scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(300);
  const free = await page.evaluate(() => {
    const els = [...document.querySelectorAll(".ftr .links a, .ftr .ver")];
    return els.every((a) => { const r = a.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return hit === a || a.contains(hit); });
  });
  check(free, `${role} 390: every footer link and the version button can be clicked at the page end`);
  if (role === "guest") await shot(page, "v2-build", "footer-390", { full: false });
  check(!errors.length, `${role}: no script errors ${errors.join(" | ")}`);
  await close();
}

// The desktop footer: the links answer, the Telkom mark is there, Yang baru opens its dialog
{
  const { page, context, close } = await open("guest", { w: 1440, h: 900 });
  await go(page, "/");
  check((await page.$(".hdr .nav")) !== null && (await page.$eval(".tabbar", (t) => getComputedStyle(t).display).catch(() => "none")) === "none", "1440: the tab bar is hidden");
  check((await page.$eval(".ftr .telu img", (i) => i.complete && i.naturalWidth > 0).catch(() => false)), "the Telkom University mark loads");
  const links = await page.$$eval(".ftr .links a", (as) => as.map((a) => [a.textContent.trim(), a.href]));
  check(links.map((l) => l[0]).join() === "Modul,Rekrutmen,Instagram,Privasi,Ketentuan", `the footer links (${links.map((l) => l[0]).join(", ")})`);
  for (const [name, url] of links.filter(([, u]) => u.startsWith(BASE))) {
    const r = await context.request.get(url);
    check(r.status() === 200, `${name} answers 200 (${r.status()} ${url})`);
  }
  await page.locator(".ftr").scrollIntoViewIfNeeded();
  await shot(page, "v2-build", "footer-1440", { full: false });
  await page.click(".ftr .ver");
  const dlg = await page.$eval("dialog.dlg[open] h2", (h) => h.textContent.trim()).catch(() => "");
  check(/^Yang baru di v2/.test(dlg), `Yang baru opens its dialog (${dlg})`);
  await close();
}
await closeBrowser();
console.log(failures.length ? `${failures.length} FAILED` : "all ok");
process.exitCode = failures.length ? 1 : 0;
