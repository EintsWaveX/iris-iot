// Phase 1, Task 8: the rail under the header, the session mini bars, the
// portal between the practicum and Rekrutmen, and Lihat sebagai Peran. Needs a running session on the instance:
// `rig/rig -i N session` first. Run: cd rig/e2e && RIG_INSTANCE=N node slices/v2-build/rail.mjs
import { open, shot, closeBrowser, BASE } from "../../lib.mjs";

const failures = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failures.push(what); };
const watch = (page) => { const e = []; page.on("pageerror", (x) => e.push(x.message)); return e; };
const go = async (page, path) => { await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" }); await page.waitForTimeout(1200); };
const visible = (page, sel) => page.$$eval(sel, (es) => es.filter((e) => e.getClientRects().length > 0).length);

// An asisten's rail on the real page: hidden while quiet, then the offline notice as a v2 rail row. The fold of two or
// more is pinned by components/ui/__tests__/rail.test.ts (the rig's attendance states depend on the clock).
{
  const { page, context, close } = await open("asisten", { w: 1280, h: 800 });
  const errors = watch(page);
  await go(page, "/");
  check(await page.$eval(".rail:not(.role-preview)", (r) => r.hidden), "asisten: no alert, no rail");
  await context.setOffline(true);
  await page.waitForSelector(".rail > .rail__in", { timeout: 5000 }).catch(() => {});
  const row = await page.$eval(".rail > .rail__in", (r) => r.textContent.trim()).catch(() => "");
  check(/^Kamu sedang offline/.test(row), `asisten offline: the rail shows the notice (${row.slice(0, 40)})`);
  check((await page.$(".rail__more")) === null, "asisten offline: one alert, no fold button");
  await page.waitForTimeout(700); // past the row's fade-in
  await shot(page, "v2-build", "rail-offline", { full: false });
  await context.setOffline(false);
  check(!errors.length, `asisten: no script errors ${errors.join(" | ")}`);
  await close();
}

// The praktikan in the running session: the mini bar names the module and the group
{
  const { page, close } = await open("praktikan", { w: 1280, h: 800 });
  const errors = watch(page);
  await go(page, "/");
  const bar = await page.$eval(".minibar .minibar__in b", (b) => b.textContent.trim()).catch(() => "");
  check(/^Modul \d · Kelompok \d+$/.test(bar), `praktikan: the mini bar says "${bar}"`);
  check((await page.$(".minibar .minibar__bell")) !== null, "praktikan: the announcement bell is there");
  await shot(page, "v2-build", "minibar-praktikan", { full: false });
  check(!errors.length, `praktikan: no script errors ${errors.join(" | ")}`);
  await close();
}

// The portal: in from Beranda while Oprec is shown, back from every recruitment page
{
  const { page, close } = await open("admin", { w: 1280, h: 800 });
  const errors = watch(page);
  await go(page, "/");
  check(/Masuk ke Rekrutmen/.test(await page.$eval(".portal:not(.portal--out)", (p) => p.textContent).catch(() => "")), "Beranda: the portal leads in");
  await go(page, "/recruitment");
  check(/Kembali ke Praktikum/.test(await page.$eval(".portal--out", (p) => p.textContent).catch(() => "")), "/recruitment: the portal leads back");
  await shot(page, "v2-build", "portal-out", { full: false });
  await page.click(".portal--out a");
  await page.waitForURL((u) => new URL(u).pathname === "/", { timeout: 8000 }).catch(() => {});
  check(new URL(page.url()).pathname === "/", `the way back lands on Beranda (${page.url()})`);

  // A laptop screen (1366 x 768): the account menu fits the window or scrolls inside it, never off the bottom
  await page.setViewportSize({ width: 1366, height: 768 });
  await go(page, "/");
  await page.click("button.avatar");
  const fit = await page.$eval("#m-account", (m) => {
    const r = m.getBoundingClientRect();
    return { bottom: Math.round(r.bottom), vh: innerHeight, scrolls: m.scrollHeight > m.clientHeight && getComputedStyle(m).overflowY !== "visible" };
  });
  check(fit.bottom <= fit.vh, `the account menu ends inside the window at 768 (bottom ${fit.bottom}, scrolls ${fit.scrolls})`);
  await page.keyboard.press("Escape");

  // Lihat sebagai Peran: the picker, then the rail while it runs, then Kembali
  await go(page, "/");
  await page.click("button.avatar");
  await page.locator("#m-account").getByText("Lihat sebagai Peran").click();
  const dlg = page.locator("dialog.dlg[open]");
  check((await dlg.locator(".role-preview__opt").count()) >= 4, "Lihat sebagai Peran: the dialog lists the presets");
  await shot(page, "v2-build", "role-preview-dialog", { full: false });
  await dlg.locator(".role-preview__opt", { hasText: "ASO" }).first().click();
  await dlg.getByRole("button", { name: "Lihat", exact: true }).click();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1200);
  const rail = await page.$eval(".rail.role-preview", (r) => r.textContent).catch(() => "");
  check(/Hanya melihat, tidak ada yang tersimpan\./.test(rail), `the preview rail says so (${rail.trim().slice(0, 80)})`);
  await shot(page, "v2-build", "role-preview-rail", { full: false });
  await page.click(".rail.role-preview button");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1200);
  check((await page.$(".rail.role-preview")) === null, "Kembali ends the preview");
  check(!errors.length, `admin: no script errors ${errors.join(" | ")}`);
  await close();
}
await closeBrowser();
console.log(failures.length ? `${failures.length} FAILED` : "all ok");
process.exitCode = failures.length ? 1 : 0;
