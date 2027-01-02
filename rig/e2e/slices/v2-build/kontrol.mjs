// The controls IRIS draws itself: select, checkbox, radio, and the date and time field (components/ui/DateInput.tsx).
import fs from "node:fs";
import { all, click, clock, expect, fresh, n, run, sleep, start, txt } from "./kit.mjs";

const SHOTS = "../../.rig/shots/audit/kontrol"; fs.mkdirSync(SHOTS, { recursive: true });
const foto = (p, x) => p.screenshot({ path: `${SHOTS}/${x}.png` });
const POP = ".popover";

await run({
  async pilihan() {
    fresh(); clock("10:00");
    for (const theme of ["dark", "light"]) {
      const { p, close } = await start("admin", "/grading#histori", { theme, wait: ".hbar" });
      await p.locator(".hbar .seg button", { hasText: "Semua Sesi Lab" }).click(); await p.waitForSelector(".hbar select"); await sleep(600);
      await p.locator(".hbar select").click(); await sleep(400); await foto(p, `select-${theme}`);
      expect(`${theme}: the list opens as IRIS draws it`, await p.$eval(".hbar select", (e) => [e.matches(":open"), getComputedStyle(e).appearance, getComputedStyle(e, "::picker(select)").borderRadius !== "0px"]), [true, "base-select", true]);
      await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); await sleep(300);
      expect(`${theme}: the arrows and Enter choose`, await p.$eval(".hbar select", (e) => [e.matches(":open"), e.selectedIndex]), [false, 1]);
      await close();
    }
  },
  async tanggal() {
    fresh(); clock("10:00");
    for (const [w, h] of [[1920, 1080], [360, 740]]) {
      const { p, close } = await start("admin", "/reports", { w, h, wait: ".pick11" });
      await click(p, ".pick11", { hasText: "Rentang" }); await foto(p, `rentang-${w}`);
      const awal = ".menu11 input[type=date] >> nth=0";
      await p.fill(awal, "2026-11-16"); await p.locator(".menu11 button[aria-label='Pilih tanggal']").first().click(); await sleep(400); await foto(p, `tanggal-${w}`);
      expect(`${w}: the month of the date, which is chosen and has the focus`, [await txt(p, `${POP} b`), await all(p, `${POP} [aria-pressed=true]`), await p.evaluate(() => document.activeElement.innerText)], ["November 2026", ["16"], "16"]);
      expect(`${w}: it lies inside the window`, await p.$eval(POP, (e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }), true);
      expect(`${w}: a past day can be chosen`, await p.locator(`${POP} button[aria-label$='30 November 2026']`).isEnabled(), true);
      await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); await sleep(400);
      expect(`${w}: the arrows walk by day and by week, Enter takes it and shuts the month`, [await p.inputValue(awal), await n(p, POP)], ["2026-11-24", 0]);
      await p.locator(awal).focus(); await p.keyboard.press("Space"); await sleep(400); expect(`${w}: Space opens IRIS's own month`, await n(p, POP), 1);
      const bulan = async (k) => { await p.keyboard.press(k); await sleep(250); return [await txt(p, `${POP} b`), await p.evaluate(() => [document.activeElement.ariaLabel, scrollY])].flat(); }, y = await p.evaluate(() => scrollY);
      expect(`${w}: PageDown turns the month, the page behind stays`, await bulan("PageDown"), ["Desember 2026", "Selasa, 1 Desember 2026", y]);
      expect(`${w}: not past the last day that can be chosen`, await bulan("PageDown"), ["Desember 2026", "Selasa, 1 Desember 2026", y]);
      expect(`${w}: PageUp turns it back`, await bulan("PageUp"), ["November 2026", "Selasa, 24 November 2026", y]);
      await click(p, `${POP} button[aria-label='Bulan berikutnya']`); expect(`${w}: the next month`, [await txt(p, `${POP} b`), await p.locator(`${POP} button[aria-label$=' 2 Desember 2026']`).isDisabled()], ["Desember 2026", true]);
      await p.keyboard.press("Escape"); await sleep(300); expect(`${w}: Escape shuts only the month`, [await n(p, POP), await n(p, ".menu11")], [0, 1]);
      await close();
    }
  },
  /** Date and time together, inside a dialog; and the boxes and circles to tick. */
  async waktu() {
    fresh(); clock("12:30"); const { p, close } = await start("admin", "/tp?tab=pengaturan", { wait: ".ktp18-hal [role=tab]" });
    await click(p, "main .btn", { hasText: "Buka untuk Semua" }); await click(p, "dialog.dlg[open] .seg button", { hasText: "Lain" });
    const D = "dialog.dlg[open] input[type=datetime-local]"; await p.fill(D, "2026-12-03T18:07"); await click(p, "dialog.dlg[open] button[aria-label='Pilih tanggal']"); await foto(p, "waktu");
    expect("the day, the hour and the typed minute are marked, and in view", [await all(p, `${POP} [aria-pressed=true]`), await p.$$eval(`${POP} [role=group] [aria-pressed=true]`, (x) => x.every((e) => { const a = e.getBoundingClientRect(), b = e.parentElement.getBoundingClientRect(); return a.top >= b.top - 1 && a.bottom <= b.bottom + 1; }))], [["3", "18", "07"], true]);
    await click(p, `${POP} button[aria-label$=' 5 Desember 2026']`); await click(p, `${POP} [aria-label=Jam] button`, { hasText: "20" }); expect("a day and an hour leave it open", [await p.inputValue(D), await n(p, POP)], ["2026-12-05T20:07", 1]);
    await click(p, `${POP} [aria-label=Menit] button`, { hasText: "30" }); expect("the minute ends it, the dialog stays", [await p.inputValue(D), await n(p, POP), await n(p, "dialog.dlg[open]")], ["2026-12-05T20:30", 0, 1]);
    await close();
  },
});
