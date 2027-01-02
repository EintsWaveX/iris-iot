// Phase 2, page 04a: the Konsol band of a running session (mockup 04 checks, rewritten against /session).
// Plan: docs/superpowers/plans/2026-12-21-v2-phase2-konsol-band.md. On instance 1:
//   rig/rig -i 1 restore rich && rig/rig -i 1 session 2 2026-12-01   (demo session 19, Modul 1; LAD holds group 3)
//   cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/konsol-band.mjs
//   rig/rig -i 1 restore rich
// The suite ends the session at its last step (Akhiri Sesi), so restore before running it again.
import { execSync } from "node:child_process";
import { open, closeBrowser, BASE, INSTANCE } from "../../lib.mjs";

const failures = [];
const expect = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures.push(name);
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : ` want ${JSON.stringify(want)}`}`);
};
const txt = (p, sel) => p.$eval(sel, (e) => e.innerText.replace(/\s+/g, " ").trim()).catch(() => null);
const vis = (p, sel) => p.$$eval(sel, (x) => x.filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden").length);
const go = async (p) => { await p.goto(`${BASE}/session`, { waitUntil: "networkidle" }); await p.waitForSelector(".v2 .hero", { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(800); };

const { page, close } = await open("adsHadir", { w: 1440, h: 900 });
// Minute 47 of demo session 19 (started 09:20 WIB by "rig session"), as the mockup draws it: the server's clock (the band
// reads the server's time, as every v1 figure does) and the browser's (Playwright's installed clock) stand there together.
const MULAI = Date.parse("2026-12-01T02:20:00Z");
const serverClock = (ms) => execSync(`../../rig/rig -i ${INSTANCE} clock ${new Date(ms).toISOString()}`, { stdio: "ignore" });
serverClock(MULAI + 47 * 60_000);
await page.clock.install({ time: MULAI + 47 * 60_000 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await go(page);

// ---- Task 1: the hero
expect("the band is v2's hero", await vis(page, ".v2 .hero"), 1);
const fs = (s) => page.$eval(s, (e) => parseFloat(getComputedStyle(e).fontSize)).catch(() => 0);
const h1 = await fs(".hero__id h1");
expect("type scale: code and time still outrank the title, body is small", [h1 > 0, (await fs(".kode b")) > h1, (await fs(".hero__time b")) > h1, (await fs(".hero__meta")) < 20], [true, true, true, true]);
expect("the state line and the meta", [await txt(page, ".hero__state"), await txt(page, ".hero__meta")], ["Sesi Berjalan", "Reguler · Selasa, 1 Des · Slot 2 NAS EAR LAD GAC MAE"]);
// measured from the hero's own corner: a shell notice that arrives a few seconds after load moves the whole page, not the hero
const box = () => page.$$eval(".hero__time b, .hero__code", (x) => { const h = document.querySelector(".hero").getBoundingClientRect(); return x.map((e) => { const r = e.getBoundingClientRect(); return [r.x - h.x, r.y - h.y, r.width, r.height].map(Math.round).join(","); }); });
const t0 = await txt(page, "#sisa"), b0 = await box();
await page.waitForTimeout(2100);
expect("time left counts down and nothing around it moves", [/^\d\d:\d\d:\d\d$/.test(t0 ?? ""), (await txt(page, "#sisa")) !== t0, JSON.stringify(await box()) === JSON.stringify(b0)], [true, true, true]);
await page.locator(".hero__codeacts button", { hasText: "Kode Besar" }).click().catch(() => {});
await page.waitForTimeout(300);
expect("Kode Besar shows the four digits big, with Salin Kode", [await page.$$eval("dialog[open] .kode-big span", (x) => x.length).catch(() => 0), await vis(page, 'dialog[open] button:has-text("Salin Kode")')], [4, 1]);
await page.keyboard.press("Escape");
await page.screenshot({ path: "../../.rig/shots/audit/v2-build/konsol-hero-1440.png" });

// ---- Task 2: the timeline
await page.keyboard.press("Tab"); // keyboard focus, as a keyboard user reaches the marks (a mouse click earlier turns :focus-visible off)
await page.focus(".tl__mk", { timeout: 3000 }).catch(() => {});
// the fade waits for the first frames under the installed clock (about 1 s here), so wait for it rather than a fixed 300 ms
await page.waitForFunction(() => getComputedStyle(document.querySelector(".tl__mk > span")).opacity === "1", null, { timeout: 2000 }).catch(() => {});
expect("a checkpoint says what happened on focus", await page.$eval(".tl__mk > span", (e) => [getComputedStyle(e).opacity, e.innerText.replace(/\s+/g, " ")]).catch(() => null), ["1", "Sesi dimulai 09:20"]);
expect("the axis shows the start and the end", await page.$$eval(".tl__axis > span", (x) => x.map((e) => e.innerText)).catch(() => []), ["09:20", "11:50"]);
expect("now sits at minute 47 of 150", await page.$eval(".tl__now", (e) => e.style.left).catch(() => null), "clamp(8px, 31.3%, 100% - 8px)");
// past the end of the session: see the note in the Task 8 section

// ---- Task 3: the actions row, Lainnya, POV and the off-slot note
const row = () => page.$$eval(".hero__acts button:not(.mrow)", (x) => x.filter((e) => e.getClientRects().length).map((e) => e.innerText.replace(/\s+/g, "").replace(/[\d/]+$/, "")));
expect("every session action is in view", await row(), ["Umumkan", "AbsensiAsisten", "Server", "AdaMasalah?", "Lainnya", "Perpanjang", "AkhiriSesi"]);
const more = async () => { await page.locator(".hero__acts button", { hasText: "Lainnya" }).click(); await page.waitForSelector(".more", { timeout: 3000 }).catch(() => {}); };
const moreRow = (name) => page.locator(".more .mrow", { hasText: name }).first().click();
await more();
expect("Lainnya lists the class's tools and the fixes", await page.$$eval(".more .mrow b", (x) => x.filter((e) => e.getClientRects().length).map((e) => e.innerText)), ["Akses Modul", "Presentasi", "SeeLabs", "Persiapan", "Kode Besar", "Ganti Modul", "Ubah Jenis Kelas"]);
await moreRow("Akses Modul");
await page.waitForTimeout(600);
expect("Akses Modul opens in place: one switch per module", await page.$$eval(".more__panel .access li input[role=switch]", (x) => x.length).catch(() => 0), 4);
await page.locator(".more__back").click();
expect("Kembali returns to the list", await vis(page, ".more .more__list"), 1);
await moreRow("SeeLabs");
await page.waitForTimeout(800);
expect("SeeLabs closes the menu and opens the SeeLabs sheet", [await vis(page, ".more"), await page.$eval("dialog[open] h2", (e) => e.textContent).catch(() => null)], [0, "SeeLabs"]);
await go(page);
await page.keyboard.press("e");
await page.waitForTimeout(400);
expect("pressing E opens nothing (DECISIONS 23)", await vis(page, "dialog[open], [data-radix-popper-content-wrapper]"), 0);
await page.locator(".hero__codeacts button", { hasText: "Buka POV Praktikan" }).click();
await page.waitForTimeout(400);
expect("POV: a pick per group, the one LAD holds first", await page.$$eval("dialog[open] .pick label", (x) => x.map((e) => e.innerText.replace(/\s+/g, " ").trim().slice(0, 22))).then((l) => [l.length > 1, l[0]]).catch(() => null), [true, "Kelompok 3 Kelompokmu:"]);
const [popup] = await Promise.all([page.waitForEvent("popup", { timeout: 5000 }).catch(() => null), page.locator("dialog[open] button", { hasText: "Buka di Tab Baru" }).click().catch(() => {})]);
if (popup) await popup.waitForLoadState("networkidle").catch(() => {});
expect("Buka di Tab Baru opens the projector on that group", popup ? [new URL(popup.url()).pathname, await popup.getByText("Keluar Proyektor").count().then((n) => n > 0)] : null, ["/dashboard", true]);
await popup?.close();
await page.keyboard.press("Escape");

{ // a non-slot assistant watches but does not run the session
  const o = await open("asisten", { w: 1440, h: 900 });
  await o.page.clock.install({ time: MULAI + 47 * 60_000 });
  await go(o.page);
  expect("off the slot: the note says why, and Umumkan, Perpanjang and Akhiri Sesi are gone", [await txt(o.page, ".hero__note b"), await o.page.$$eval(".hero__acts button", (x) => x.map((e) => e.innerText.trim()).filter((t) => /Umumkan|Perpanjang|Akhiri/.test(t)).length)], ["Slot ini bukan slotmu.", 0]);
  await o.page.locator(".hero__acts button", { hasText: "Lainnya" }).click(); await o.page.waitForSelector(".more", { timeout: 3000 }).catch(() => {});
  expect("off the slot: Lainnya offers no Perbaiki Sesi (the server refuses it)", await o.page.$$eval(".more .more__h, .more .mrow", (x) => x.map((e) => e.innerText).filter((t) => /Perbaiki Sesi|Ganti Modul|Ubah Jenis Kelas/.test(t)).length), 0);
  await o.page.keyboard.press("Escape");
  await o.close();
}

{ // Module 4 through Ganti Modul (no blank is right yet): the hunt and Papan Skor
  await more(); await moreRow("Akses Modul"); await page.waitForTimeout(600);
  const m4 = page.locator(".more__panel .access li", { hasText: "Modul 4" }).locator("input");
  if (!(await m4.isChecked())) await m4.click({ force: true });
  await page.waitForTimeout(600);
  await page.keyboard.press("Escape");
  await more(); await moreRow("Ganti Modul"); await page.waitForTimeout(400);
  await page.locator("dialog[open] .seg button", { hasText: "Modul 4" }).click();
  await page.locator("dialog[open] .btn--primary").click();
  await page.waitForTimeout(1500);
  await go(page);
  await more();
  expect("Module 4: Mulai Perburuan in the row, Papan Skor in Lainnya", [await vis(page, '.hero__acts button:has-text("Mulai Perburuan")'), await vis(page, '.more .mrow:has-text("Papan Skor")')], [1, 1]);
  await page.keyboard.press("Escape");
  await more(); await moreRow("Ganti Modul"); await page.waitForTimeout(400);
  await page.locator("dialog[open] .seg button", { hasText: "Modul 1" }).click();
  await page.locator("dialog[open] .btn--primary").click();
  await page.waitForTimeout(1500);
  await go(page);
}

await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(400);
await more();
expect("phone: Lainnya holds Perpanjang and Akhiri Sesi", await page.$$eval(".more .more__phone .mrow b", (x) => x.filter((e) => e.getClientRects().length).map((e) => e.innerText)), ["Perpanjang", "Akhiri Sesi"]);
expect("phone: nothing scrolls sideways", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
await page.keyboard.press("Escape");
await page.setViewportSize({ width: 1440, height: 900 });

// ---- Task 4: Umumkan
const umumkan = async () => { await page.locator(".hero__acts button", { hasText: "Umumkan" }).click(); await page.waitForTimeout(400); };
await umumkan();
expect("Umumkan opens its dialog", await txt(page, "dialog[open] h2"), "Umumkan ke Semua Praktikan");
await page.locator("dialog[open] textarea").fill("Sisa 10 menit.");
expect("typing counts and previews", [await txt(page, "dialog[open] .ann__foot .mono"), await txt(page, "dialog[open] .ann__bell")], ["14/200", "Sisa 10 menit."]);
await page.keyboard.press("Control+Enter");
await page.waitForTimeout(1500);
expect("Ctrl+Enter sends and closes", await vis(page, "dialog[open]"), 0);
await page.waitForFunction(() => [...document.querySelectorAll(".tl__mk > span")].some((e) => e.textContent.includes("Pengumuman dikirim")), null, { timeout: 5000 }).catch(() => {});
expect("the timeline gains the announcement", await page.$$eval(".tl__mk > span", (x) => x.some((e) => e.textContent.includes("Pengumuman dikirim"))), true);
await umumkan();
expect("the last announcement shows with its time", [await txt(page, "dialog[open] .ann__last p"), /^Terakhir \d\d:\d\d$/.test((await txt(page, "dialog[open] .ann__last .small")) ?? "")], ["Sisa 10 menit.", true]);
await page.locator("dialog[open] .ann__last button", { hasText: "Hapus Pengumuman" }).click();
await page.waitForTimeout(1200);
await umumkan();
expect("Hapus Pengumuman clears it", await vis(page, "dialog[open] .ann__last"), 0);
await page.keyboard.press("Escape");

// ---- Task 5: Ada Masalah?
// a 120-minute session, so Perpanjang has room (the rig's demo session is 150, the cap); through the app, which
// clears its cached /api/session/current (a database write would not)
await page.evaluate(() => fetch("/api/session/durasi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ menit: 120 }) }));
await go(page);
const masalah = async () => { await page.locator(".hero__acts button", { hasText: "Ada Masalah?" }).click(); await page.waitForTimeout(500); };
await masalah();
expect("Ada Masalah? opens the sheet: the checks, at most one line for what is normal", [await txt(page, "dialog[open] h2"), (await page.$$("dialog[open] .checks li")).length > 0, (await page.$$("dialog[open] .checks li.ok")).length <= 1], ["Ada Masalah?", true, true]);
await page.locator("dialog[open] input[type=search]").fill("broker");
await page.waitForTimeout(200);
expect("search narrows the guides", await page.$$eval("dialog[open] .guides > li", (x) => x.map((e) => e.textContent.trim().slice(0, 30))), ["Server", "Broker atau layanan modul mati"]);
await page.locator("dialog[open] input[type=search]").fill("");
const waktu = page.locator('dialog[open] .guide-q:has-text("Waktu kurang")');
if ((await waktu.getAttribute("aria-expanded")) !== "true") await waktu.click(); // a detected guide opens by itself
await page.waitForTimeout(200);
expect("opening a guide keeps Ada Masalah? open", [await vis(page, "dialog[open]"), await page.$eval('dialog[open] .guide-q:has-text("Waktu kurang")', (e) => e.getAttribute("aria-expanded"))], [1, "true"]);
await page.locator("dialog[open] .guide__acts button", { hasText: "+15 Menit" }).click();
await page.waitForTimeout(1500);
expect("a one-click fix says who did it and when, and the band follows", [/^Diperpanjang 15 menit \d\d:\d\d oleh LAD\. Selesai 11:35\.$/.test((await txt(page, "dialog[open] .guides .fixline")) ?? ""), await txt(page, ".hero__time .small")], [true, "selesai 11:35"]);
await page.locator("dialog[open] .dev textarea").fill("Router lab mati lima menit.");
await page.locator("dialog[open] .dev button", { hasText: "Catat di Riwayat Kelas" }).click();
await page.waitForTimeout(800);
expect("Catat di Riwayat Kelas says when", /^Dicatat di Riwayat Kelas \d\d:\d\d\.$/.test((await txt(page, "dialog[open] .dev .fixline")) ?? ""), true);
await page.locator("dialog[open] .dev button", { hasText: "Panggil DEV" }).click();
await page.waitForTimeout(1000);
expect("Panggil DEV can be taken back", await vis(page, 'dialog[open] .dev button:has-text("Batalkan Panggilan")'), 1);
await page.locator("dialog[open] .dev button", { hasText: "Batalkan Panggilan" }).click();
await page.waitForTimeout(1000);
expect("taking it back offers Panggil DEV again", await vis(page, 'dialog[open] .dev button:has-text("Panggil DEV")'), 1);
await page.keyboard.press("Escape");

// ---- Task 6: Server (the rig has no PC Server: the empty state; health, services, hotspot and commands are judged from code)
await page.locator(".hero__acts button", { hasText: "Server" }).click();
await page.waitForTimeout(500);
expect("Server opens its side sheet and says plainly there is no PC yet", [await txt(page, "dialog[open] h2"), await page.$eval("dialog[open]", (e) => e.classList.contains("dlg--side")).catch(() => null), await txt(page, "dialog[open] .note")], ["Server", true, "Belum ada PC Server yang terdaftar."]);
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
expect("Escape closes it", await vis(page, "dialog[open]"), 0);

// ---- Task 7: Absensi Asisten (rich: five expected on slot 2, none checked in for the slot, so all past the limit; PJ NAS; slot clock 09:25)
const att = page.locator(".hero__acts .att");
expect("the band button: a dot per expected assistant, none lit, 0/5 in red", [await att.locator(".att__dots i").count(), await att.locator(".att__dots i.on").count(), await att.locator("b").innerText().catch(() => null), await att.locator("b.att__no").count()], [5, 0, "0/5", 1]);
await att.click();
await page.waitForTimeout(500);
expect("it opens the slot's attendance as a side sheet", [await txt(page, "dialog[open] h2"), await page.$eval("dialog[open]", (e) => e.classList.contains("dlg--side")).catch(() => null), await txt(page, "dialog[open] .dlg__head .small")], ["Absensi Asisten", true, "Slot 2 hari ini. Hadir dari tombol Saya Sudah di Ruang Praktikum, atau ditandai PJ."]);
expect("the counts", await page.$$eval("dialog[open] .asum > span", (x) => x.map((e) => e.innerText.replace(/\s+/g, " ").trim())), ["0 Tepat", "0 Telat", "5 Belum hadir"]);
expect("the zones: on time to 09:25, late to 09:36, then Mangkir Mengajar", [await page.$$eval("dialog[open] .zones .z", (x) => x.map((e) => e.innerText.replace(/\s+/g, " ").trim())), await page.$$eval("dialog[open] .zwrap .ext__scale span", (x) => x.map((e) => e.innerText))], [["Tepat sampai 09:25", "Telat", "Mangkir Mengajar"], ["09:00", "09:25", "09:36", "09:50"]]);
const arow = (k) => page.locator("dialog[open] .asis li", { has: page.locator(".av", { hasText: k }) }).first();
expect("one row per assistant: who, what they hold, not here yet, the status with its pay, and the PJ's two acts", [await arow("EAR").locator(".who__b").innerText().then((x) => x.replace(/\s+/g, " ")), await arow("EAR").locator(".arr").innerText(), await arow("EAR").locator(".badge").innerText(), await arow("EAR").locator(".pay").innerText(), await arow("EAR").locator(".acts button").allInnerTexts()], ["Eko Anggota ARD Memegang Kelompok 2", "Belum datang", "Belum Hadir · Lewat Batas", "Hadir sekarang: Mangkir Mengajar", ["Tandai Hadir", "Ubah"]]);
expect("the foot names the PJ and offers Geser Jam Sesi", [await txt(page, "dialog[open] .asis__foot .small"), await txt(page, "dialog[open] .asis__foot button")], ["PJ: Nadia Anggota ASO (NAS)", "Geser Jam Sesi"]);
await arow("GAC").locator("button", { hasText: "Tandai Hadir" }).click();
await page.waitForTimeout(1200);
expect("Tandai Hadir: the PJ vouches GAC was here, so on time, at 10:07, and the band says 1/5", [await arow("GAC").locator(".arr").innerText(), await arow("GAC").locator(".badge").innerText(), await arow("GAC").locator(".pay").innerText(), await att.locator("b").innerText()], ["10:07", "Tepat Waktu", "Dibayar penuh", "1/5"]);
await arow("EAR").locator("button", { hasText: "Ubah" }).click();
await page.waitForTimeout(500);
expect("Ubah Status opens over the sheet with the six choices", [await page.locator("dialog[open] h2", { hasText: "Ubah Status EAR" }).count(), await page.locator("dialog[open] .pick input[type=radio]").count()], [1, 6]);
const ubah = page.locator("dialog[open]", { hasText: "Ubah Status EAR" });
await ubah.locator(".pick label", { hasText: "Izin" }).click();
expect("Simpan waits for a reason of five letters", await ubah.locator(".dlg__acts .btn--primary").isDisabled(), true);
await ubah.locator("input:not([type=radio])").last().fill("Sudah izin di chat");
await ubah.locator(".dlg__acts .btn--primary").click();
await page.waitForTimeout(1200);
expect("saved: the dialog closes and EAR is Izin", [await ubah.count(), await arow("EAR").locator(".badge").innerText()], [0, "Izin"]);
await page.locator("dialog[open] .asis__foot button", { hasText: "Geser Jam Sesi" }).click();
await page.waitForTimeout(500);
const geser = page.locator("dialog[open]", { hasText: "Jam hadir baru" });
expect("Geser Jam Sesi: a 5-minute stepper from 20 minutes later", await geser.locator(".stepper b").innerText(), "09:45");
await geser.locator(".stepper button").last().click();
await geser.locator(".stepper button").last().click();
await geser.locator("input").fill("Hujan deras di Bandung");
await geser.locator(".dlg__acts .btn--primary").click();
await page.waitForTimeout(1200);
expect("shifted: the zones follow the new clock", await page.$$eval("dialog[open] .zones .z", (x) => x[0]?.innerText.replace(/\s+/g, " ").trim()), "Tepat sampai 09:55");
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
expect("Escape closes the sheet", await vis(page, "dialog[open]"), 0);

// ---- Task 8: Perpanjang, the strip, the mini bar, past the end, offline, Akhiri Sesi (last: it ends the session)
const psql = (q) => execSync(`../../rig/rig -i ${INSTANCE} psql -tAc "${q}"`).toString().trim();
const at = async (menit) => { serverClock(MULAI + menit * 60_000); await page.clock.setSystemTime(MULAI + menit * 60_000); await go(page); };
await at(47);
await page.locator(".hero__acts .hero__ext").click();
await page.waitForTimeout(500);
const ext = page.locator("dialog[open]", { hasText: "Perpanjang Sesi" });
const extNow = async () => [await ext.locator(".ext__num input").inputValue(), await ext.locator(".ext__end b").innerText(), await ext.locator(".ext__end .n").innerText()];
expect("Perpanjang says how long it ran and the cap", await ext.locator(".dlg__head .small").innerText().catch(() => null), "Sudah berjalan 47 menit. Paling lama 150 menit.");
expect("it starts at the session's length (135 after Task 5)", await extNow(), ["135", "11:35", "sesuai jadwal"]);
await ext.locator(".ext__num input").fill("60");
expect("a typed 60 is too short: the note says the bounds and Simpan waits", [await ext.locator(".cell-note").innerText(), await ext.locator(".dlg__acts .btn--primary").isDisabled()], ["Antara 62 dan 150 menit.", true]);
await ext.locator(".ext__num input").fill("125");
expect("a typed 125 ends 11:25, ten minutes earlier", [...(await extNow()).slice(1), await ext.locator(".cell-note").count()], ["11:25", "10 menit lebih awal", 0]);
await ext.locator(".chipbtn", { hasText: "Paling Lama" }).click();
expect("Perpanjang stops at 150 minutes", [...(await extNow()), await ext.locator(".ext__dial button").last().isDisabled()], ["150", "11:50", "15 menit lebih lama", true]);
await ext.locator(".dlg__acts .btn--primary").click();
await page.waitForTimeout(1500);
expect("Simpan closes it and Sisa Waktu moves to 150 minutes", [await ext.count(), /^01:4[23]:/.test(await txt(page, "#sisa"))], [0, true]);

// two sessions at once: the strip shows, each chip switches
const login = await fetch(`${BASE}/api/auth/assistant`, { method: "POST", headers: { "content-type": "application/json", origin: BASE }, body: JSON.stringify({ nim: "999000000001", password: "999000000001rig" }) });
const cookie = login.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const sus = await (await fetch(`${BASE}/api/session`, { method: "POST", headers: { "content-type": "application/json", origin: BASE, cookie }, body: JSON.stringify({ jenis: "susulan", tanggal: "2026-12-01", mulai: "10:00", modul: 3, jumlahKelompok: 2, paksa: "konsol-band suite: a second session" }) })).json();
expect("a Modul 3 susulan starts beside it", sus.ok, true);
await go(page);
const chips = () => page.$$eval(".sesis .seg button", (x) => x.map((e) => e.innerText.replace(/\s+/g, " ").trim()));
expect("the strip shows both running sessions and Sesi Lain", [await chips(), await txt(page, ".sesis > .btn")], [["Modul 3 · 10:00 · 2 kelompok", "Modul 1 · 09:30 · 5 kelompok"], "Sesi Lain"]);
await page.locator(".sesis .seg button", { hasText: "Modul 3" }).click();
await page.waitForTimeout(1500);
expect("a chip switches the Konsol", [(await txt(page, ".hero h1"))?.startsWith("Modul 3"), await page.locator(".sesis .seg button[aria-pressed=true]").innerText()], [true, "Modul 3 · 10:00 · 2 kelompok"]);
await page.locator(".sesis .seg button", { hasText: "Modul 1" }).click();
await page.waitForTimeout(1500);
expect("and back", (await txt(page, ".hero h1"))?.startsWith("Modul 1"), true);

// the mini bar
const mini = () => page.$eval(".mini", (e) => ({ v: getComputedStyle(e).visibility, top: Math.round(e.getBoundingClientRect().top), code: e.querySelector(".mini__code b")?.textContent, time: e.querySelector(".mini__time b")?.textContent })).catch(() => null);
expect("the hidden mini bar is not painted", (await mini())?.v, "hidden");
await page.mouse.wheel(0, 1600);
await page.waitForTimeout(1500);
const m1 = await mini();
expect("code and time stay under the header after scrolling", [m1?.v, m1?.top === 64, m1?.code === (await txt(page, ".hero__codes .kode") ?? "").replace(/\s/g, "") || m1?.code?.length === 4, /^\d\d:\d\d:\d\d$/.test(m1?.time ?? "")], ["visible", true, true, true]);
await page.evaluate(() => scrollTo(0, 0)); // a wheel would land on whatever scroller sits under the mouse
await page.waitForTimeout(1500);
expect("back at the top it hides again", (await mini())?.v, "hidden");

// past the end: the clamps of time left and of now on the track are pinned by konsol-band.test.ts; the server ends a
// session lazily once it passes its planned length, so the rig cannot hold that state for a check here.

// offline: every poll fails; the band says since when, and nothing throws
// polls run only when the test moves the clock. "sejak" names the last answer (usePoll updatedAt); going offline retries at
// once, so here the last answer and the failures share a minute (the rig cannot pull them apart deterministically)
const tLepas = await page.evaluate(() => Date.now());
const putusPada = Math.ceil((tLepas + 5000) / 60_000) * 60_000 - 3000; // 3 s before a minute turns
await page.clock.pauseAt(putusPada);
await page.context().setOffline(true);
await page.clock.runFor(45_000);
await page.waitForTimeout(800);
const jamWib = (ms) => new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });
expect("offline: the band says since the last answer", await txt(page, ".band--warn b"), `Koneksi ke server terputus sejak ${jamWib(putusPada)}.`);
await page.context().setOffline(false);
await page.locator(".band--warn button", { hasText: "Coba Sekarang" }).click();
await page.waitForTimeout(1500);
expect("back online, Coba Sekarang clears it", await vis(page, ".band--warn"), 0);
await page.clock.resume();
await at(48);

// Akhiri Sesi
const akhiri = async () => { await page.locator(".hero__acts .hero__end").click(); await page.waitForTimeout(600); };
await akhiri();
const end = page.locator("dialog[open]", { hasText: "Tahan untuk Akhiri" });
expect("Akhiri Sesi lists what is still open, with a count", [await end.locator("h2").innerText(), /^\d+ dari \d+ beres$/.test(await end.locator(".endsum b").innerText()), (await end.locator(".endc").count()) >= 4], ["Akhiri Sesi", true, true]);
const chip = end.locator(".endc .gchip").first();
const chipText = await chip.innerText();
await chip.click();
await page.waitForTimeout(800);
expect("an Akhiri Sesi chip opens that group", [await end.count(), await page.evaluate(() => /^#k\d+$/.test(location.hash))], [0, true]);
await akhiri();
await end.locator(".dlg__acts .btn--text-danger").click();
await page.waitForTimeout(400);
expect("Batalkan Sesi asks first", await page.locator("dialog[open] h2", { hasText: "Batalkan" }).count(), 1);
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
const hold = end.locator(".btn--hold");
let hb = await hold.boundingBox();
await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
await page.mouse.down(); await page.waitForTimeout(300); await page.mouse.up();
await page.waitForTimeout(1500);
expect("a short press does not end the session", [await end.count(), psql("select status from sesi where id = 19")], [1, "berjalan"]);
await page.mouse.down(); await page.waitForTimeout(1600); await page.mouse.up();
await page.waitForTimeout(1500);
expect("holding ends it", [await end.count(), psql("select status from sesi where id = 19")], [0, "selesai"]);
console.log(`(Akhiri chip opened ${chipText})`);

expect("no page errors", errors, []);
await close();
await closeBrowser();
console.log(failures.length ? `\n${failures.length} FAILED` : "\nall ok");
process.exit(failures.length ? 1 : 0);
