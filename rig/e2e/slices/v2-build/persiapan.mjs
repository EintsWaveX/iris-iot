// Persiapan (page 06): the shell, the roster and its dialogs, and each tab. Every scenario restores the rig itself.
//   RIG_INSTANCE=1 node slices/v2-build/persiapan.mjs [shell roster dialogs tabs files kode review]
import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { open, closeBrowser, BASE, INSTANCE } from "../../lib.mjs";

if (INSTANCE === 0) throw new Error("not on the shared instance");
const writeXlsx = createRequire(new URL("../../../../apps/web/package.json", import.meta.url))("write-excel-file/node");
const failures = [], errors = [];
const expect = (name, got, want) => {
  const ok = want instanceof RegExp ? want.test(String(got)) : JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures.push(name);
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : ` want ${want instanceof RegExp ? want : JSON.stringify(want)}`}`);
};
const rig = (...a) => execFileSync("../../rig/rig", ["-i", String(INSTANCE), ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const sql = (q) => rig("psql", "-At", "-c", q).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, want, ms = 6000) => { const t = Date.now(); let v; do { v = await f(); if (want === undefined ? v : JSON.stringify(v) === JSON.stringify(want)) return v; await sleep(200); } while (Date.now() - t < ms); return v; };
const fresh = () => rig("restore", "rich");
const clock = (wib, hari = "01") => rig("clock", new Date(`2026-12-${hari}T${wib}:00+07:00`).toISOString());
const start = async (role, path = "", { w = 1920, h = 1080, theme, before, wait = ".ptabs6 [role=tab]" } = {}) => {
  const s = await open(role, { w, h, theme });
  s.page.setDefaultTimeout(5000);
  s.page.on("pageerror", (e) => e.message.startsWith("Transition was skipped") || errors.push(e.message));
  await before?.(s.page);
  await s.page.goto(`${BASE}/preparation${path}`, { waitUntil: "domcontentloaded" });
  await s.page.waitForSelector(wait, { timeout: 9000 }).catch(() => {});
  await sleep(1200);
  return { p: s.page, close: async () => { await s.page.unrouteAll({ behavior: "ignoreErrors" }); await s.close(); } };
};
const clean = (s) => s.replace(/\s+/g, " ").trim();
const txt = (p, sel) => p.$eval(sel, (e) => e.innerText).then(clean, () => null);
const all = (p, sel) => p.$$eval(sel, (x) => x.filter((e) => e.getClientRects().length).map((e) => e.innerText)).then((x) => x.map(clean));
const n = (p, sel) => p.$$eval(sel, (x) => x.filter((e) => e.getClientRects().length).length);
const click = async (p, sel, opt) => { await p.locator(sel, opt).filter({ visible: true }).first().click({ timeout: 4000 }).catch((e) => failures.push(`click ${sel} ${opt?.hasText ?? ""}: ${e.message.split("\n")[0]}`)); await sleep(350); };
const dlg = (p, t) => click(p, "dialog.dlg[open] .btn", { hasText: t });
const toast = (p, want) => until(() => p.$$eval(".toast__msg", (x) => x.at(-1)?.innerText ?? "").catch(() => ""), want);
const wide = (p) => p.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));
const tab = (p) => txt(p, ".ptabs6 [aria-selected=true]");
const dots = (p) => p.$$eval(".ptabs6 [role=tab]", (x) => x.map((e) => e.querySelector(".tdot")?.dataset.tone ?? ""));
const slot = (p) => txt(p, ".slotbtn b");

const scenarios = {
  async shell() {
    fresh(); clock("09:16");
    let { p, close } = await start("adsHadir");
    expect("one title, one line of context", [await all(p, "h1"), await txt(p, ".ph p")], [["Persiapan"], "Roster, modul, kode dan server untuk satu slot, sebelum praktikum dimulai."]);
    expect("it opens on my next slot", await slot(p), "Selasa · Slot 2 · 09:30");
    expect("ready, for which slot, and when it starts", [await txt(p, ".ready h2"), await txt(p, ".ready .small")], ["4/5 siap untuk Selasa Slot 2", "Praktikum mulai 09:30. Tekan nama bagian yang belum siap untuk membukanya."]);
    expect("what is left, by name", await all(p, ".ready__todo li"), ["Server Belum ada server terdaftar Abaikan"]);
    expect("six tabs without the code right; dots only where there is a check", [await all(p, ".ptabs6 [role=tab]"), await dots(p)], [["Roster", "Akses Modul", "Ringkasan Modul", "Presentasi", "Skema Rangkaian", "Server"], ["ok", "ok", "", "ok", "ok", "bad"]]);
    expect("the page uses the width of the screen", await p.$eval(".prep", (e) => e.getBoundingClientRect().width > 1850), true);
    await click(p, ".ready__todo button"); expect("a line opens its tab, and the address keeps it", [await tab(p), await p.evaluate(() => location.hash)], ["Server", "#server"]);
    await p.keyboard.press("ArrowLeft"); expect("arrows move between tabs", await tab(p), "Skema Rangkaian");
    await p.reload(); await sleep(1500); expect("a reload opens the same tab", await tab(p), "Skema Rangkaian");
    expect("every tab names its panel", await p.$$eval(".ptabs6 [role=tab]", (x) => x.every((e) => document.getElementById(e.getAttribute("aria-controls"))?.getAttribute("aria-labelledby") === e.id)), true);
    await click(p, ".slotbtn"); expect("the slot dialog: mine first, then the week", [await txt(p, "dialog.dlg[open] h2"), await all(p, "dialog.dlg[open] .slotrow")], ["Roster untuk", ["Selasa · Slot 1 · 06:30 Slotmu", "Selasa · Slot 2 · 09:30 Slotmu", "Rabu · Slot 1 · 06:30 Slotmu", "Senin · Slot 1 · 06:30", "Senin · Slot 2 · 09:30", "Rabu · Slot 2 · 09:30"].concat(await all(p, "dialog.dlg[open] .slotrow").then((x) => x.slice(6)))]);
    expect("two makeups, which this person can only look at", [(await all(p, "dialog.dlg[open] .slotrow")).slice(6).map((x) => /^\w+, \d+ Desember 2026 · \d\d:\d\d Susulan$/.test(x)), await all(p, "dialog.dlg[open] :is(.btn, .linkbtn)")], [[true, true], []]);
    await click(p, "dialog.dlg[open] .slotrow", { hasText: "Senin · Slot 1" }); expect("picked: the dialog closes, the page and the address follow", [await n(p, "dialog.dlg[open]"), await slot(p), await p.evaluate(() => new URLSearchParams(location.search).get("pilih"))], [0, "Senin · Slot 1 · 06:30", "1-1"]);
    await close();
    for (const [q, s, t] of [["?pilih=3-1#akses", "Rabu · Slot 1 · 06:30", "Akses Modul"], ["?pilih=d16", /^Praktikum Susulan · /, "Roster"], ["?pilih=1-2#kode", "Senin · Slot 2 · 09:30", "Roster"]]) {
      ({ p, close } = await start("adsHadir", q)); expect(`link ${q}: slot`, await slot(p), s); expect(`link ${q}: tab`, await tab(p), t); await close();
    }
    ({ p, close } = await start("adsHadir", "?pilih=4-1")); expect("a slot without a practicum says so, and offers the next one", [await txt(p, "#p-roster :is(.sv, .errview) h2"), await all(p, "#p-roster :is(.sv, .errview) .btn"), (await dots(p))[0]], ["Tidak ada praktikum di Kamis Slot 1", ["Buka Senin Slot 1"], "warn"]);
    await click(p, "#p-roster :is(.sv, .errview) .btn"); expect("which opens it", await slot(p), "Senin · Slot 1 · 06:30"); await close();
    sql("update jadwal set status='segera' where hari=1 and slot=3"); ({ p, close } = await start("adsHadir", "?pilih=1-3")); expect("announced only", await txt(p, "#p-roster :is(.sv, .errview) p"), "Slot ini sudah diumumkan, tapi praktikumnya belum ditambahkan."); await close();

    ({ p, close } = await start("admin", "#kode")); expect("the code tab with its right", [await tab(p), await n(p, ".ptabs6 [role=tab]")], ["Kode Jurnal", 7]);
    await click(p, ".slotbtn"); await dlg(p, "Praktikum Susulan Baru"); expect("a new makeup asks when, what and how many", [await txt(p, "dialog.dlg[open] h2"), await p.$$eval("dialog.dlg[open] :is(input[type=date], input[type=time], .stepper)", (x) => x.length)], ["Praktikum Susulan Baru", 3]);
    const plus = "dialog.dlg[open] .stepper button:last-child"; for (let i = 0; i < 6; i++) await p.click(plus, { force: true }); expect("at the most the focus stays on the button", [await txt(p, "dialog.dlg[open] .stepper b"), await p.evaluate(() => document.activeElement.getAttribute("aria-disabled"))], ["10", "true"]);
    await p.fill("dialog.dlg[open] input[type=date]", "2026-12-05"); await p.fill("dialog.dlg[open] input[type=time]", "10:15"); await dlg(p, "Buat"); await sleep(900);
    const id = sql("select max(id) from sesi"); expect("made with 10 groups, and its roster is open", [sql(`select jumlah_kelompok||' '||status from sesi where id=${id}`), await slot(p), await tab(p)], ["10 terjadwal", "Praktikum Susulan · Sabtu, 5 Desember 2026 · 10:15", "Roster"]);
    await click(p, ".slotbtn"); await p.locator("dialog.dlg[open] li", { hasText: "10:15" }).locator("button", { hasText: "Batalkan Susulan" }).click(); await sleep(900);
    expect("cancelled from the same list, with a way back", [sql(`select status from sesi where id=${id}`), await toast(p, "Susulan Sabtu, 5 Desember 2026, 10:15 dibatalkan.")], ["batal", "Susulan Sabtu, 5 Desember 2026, 10:15 dibatalkan."]);
    await p.locator(".toast button", { hasText: "Urungkan" }).last().click(); await sleep(900); expect("Urungkan brings it back", sql(`select status from sesi where id=${id}`), "terjadwal"); await close();

    ({ p, close } = await start("adsHadir", "", { before: (pg) => pg.route("**/api/session/schedule*", (r) => r.fulfill({ status: 500, body: "{}" })), wait: ":is(.sv, .errview)" })); await sleep(2500);
    expect("the schedule does not load: said, with a way on, and the other tabs work", [await txt(p, "#p-roster :is(.sv, .errview) h2"), await all(p, "#p-roster :is(.sv, .errview) .btn"), (await dots(p))[0]], ["Roster belum bisa dimuat", ["Coba Lagi"], "bad"]);
    await p.unroute("**/api/session/schedule*"); await click(p, "#p-roster :is(.sv, .errview) .btn"); await sleep(1200); expect("Coba Lagi loads it", await slot(p), "Selasa · Slot 2 · 09:30"); await close();
    ({ p, close } = await start("adsHadir", "", { before: (pg) => pg.route("**/api/session/beranda*", (r) => r.fulfill({ status: 500, body: "{}" })) })); await until(() => n(p, ".band--warn"), 1, 9000);
    expect("no home data: the page says it is offline, and claims nothing", [await n(p, ".band--warn"), await n(p, ".ready"), await dots(p)], [1, 0, ["ok", "", "", "", "", ""]]); await close();
    rig("session", "2", "2026-12-01"); ({ p, close } = await start("adsHadir")); expect("this slot is running: where its people change", await txt(p, "#p-roster .gbanner"), "Sesi slot ini sedang berjalan. Perubahan di sini dipakai mulai minggu depan; anggota sesi yang berjalan diubah di Konsol."); await close();
    ({ p, close } = await start("praktikan", "", { wait: ":is(.sv, .errview)" })); expect("a praktikan", [await n(p, ".ptabs6"), await n(p, ".errview")], [0, 1]); await close();
    ({ p, close } = await start("adsHadir", "", { w: 390, h: 844 })); expect("390: no sideways scroll, the open tab in view", [await wide(p), await p.$eval(".ptabs6 [aria-selected=true]", (e) => e.getBoundingClientRect().left >= 0)], [0, true]); await close();
    for (const [l, h] of [["en", "Preparation"]]) { const s = await open("adsHadir", { w: 1440, h: 900 }); await s.page.addInitScript((x) => localStorage.setItem("iris-lang", x), l); await s.page.goto(`${BASE}/${l}/preparation`); await s.page.waitForSelector(".ptabs6 [role=tab]"); await sleep(1000); expect(`${l}: its own words`, [await txt(s.page, "h1"), /siap|Kelompok|belum/i.test(await txt(s.page, ".ready"))], [h, false]); await s.close(); }
  },

  async roster() {
    fresh(); clock("09:16");
    const isi = (p) => p.$$eval(".rg", (x) => x.map((e) => e.querySelector(".rg__n").innerText));
    const orang = (p, g) => p.$$eval(`.rg[data-g="${g}"] .rm__who b`, (x) => x.map((e) => e.innerText));
    const bar = (p) => txt(p, ".savebar > span");
    const seret = async (p, dari, ke) => {
      await p.locator(dari).first().evaluate((e) => e.scrollIntoView({ block: "center" })); await sleep(100);
      const a = await p.locator(dari).first().boundingBox(), b = await p.locator(ke).first().boundingBox();
      await p.mouse.move(a.x + 60, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(a.x + 80, a.y + a.height / 2 + 8, { steps: 4 });
      await p.mouse.move(b.x + b.width / 2, b.y + 24, { steps: 12 }); await sleep(120); await p.mouse.up(); await sleep(350);
    };
    const fokus = (p) => p.evaluate(() => document.activeElement?.closest("[data-nim]")?.dataset.nim ?? document.activeElement?.tagName);
    const ALDI = "999100000061", BELLA = "999100000062", li = (nim) => `li[data-nim="${nim}"]`;
    const kirim = (p, isi) => p.evaluate(async (b) => (await fetch("/api/session/rosterslot", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(), isi);
    const muat = (p, q) => p.evaluate(async (x) => (await fetch(`/api/session/rosterslot?${x}`)).json(), q);

    let { p, close } = await start("adsHadir");
    expect("5 groups of 4, and 20 people", [await isi(p), await txt(p, ".rsay b"), await n(p, ".savebar")], [Array(5).fill("4/4"), "20 praktikan di roster", 0]);
    await seret(p, li(ALDI), '.rg[data-g="2"] .rg__head'); expect("dragged to another group, which may go over its size", [await isi(p), await bar(p), (await txt(p, ".rsay span"))], [["3/4", "5/4", "4/4", "4/4", "4/4"], "1 perubahan belum disimpan di Roster Selasa Slot 2.", "Aldi Sampel masuk Kelompok 2."]);
    await seret(p, li(ALDI), li(BELLA)); expect("dragged back to the same place: nothing to save", [await isi(p), await n(p, ".savebar")], [Array(5).fill("4/4"), 0]);
    await seret(p, li(ALDI), ".pool"); expect("dragged to the list", [(await isi(p))[0], await txt(p, ".pool > .small"), await all(p, ".pool__list b")], ["3/4", "120 praktikan semester ini · 1 belum dapat kelompok", ["Aldi Sampel"]]);
    await seret(p, `.pool ${li(ALDI)}`, '.rg[data-g="3"] .rg__head'); expect("and from the list into a group", [await orang(p, 3).then((x) => x.at(-1)), await n(p, ".pool__list li")], ["Aldi Sampel", 0]);
    await click(p, ".savebar .btn", { hasText: "Buang Perubahan" }); expect("Buang Perubahan: the saved roster", [await isi(p), await n(p, ".savebar"), (await orang(p, 1))[0]], [Array(5).fill("4/4"), 0, "Aldi Sampel"]);

    await p.focus(`${li(ALDI)} button`); await p.keyboard.press("Enter"); await sleep(300);
    expect("Enter on a name: where to", [await txt(p, "dialog.dlg[open] h2"), await n(p, "dialog.dlg[open] .slotrow"), await p.$eval("dialog.dlg[open] .slotrow", (e) => e.disabled)], ["Pindahkan Aldi Sampel", 6, true]);
    await click(p, "dialog.dlg[open] .slotrow", { hasText: "Kelompok 2" });
    expect("a full group gives one back, and says so", [await isi(p), await txt(p, ".rsay span"), await bar(p)], [Array(5).fill("4/4"), "Aldi Sampel masuk Kelompok 2; satu anggotanya pindah ke Kelompok 1.", "2 perubahan belum disimpan di Roster Selasa Slot 2."]);
    expect("the focus goes with the person", await fokus(p), ALDI);
    await p.keyboard.press("Enter"); await sleep(300); await click(p, "dialog.dlg[open] .slotrow", { hasText: "Keluarkan dari kelompok" });
    expect("out of the groups by keyboard too", [await all(p, ".pool__list b"), await fokus(p)], [["Aldi Sampel"], ALDI]);
    await p.keyboard.press("Enter"); await sleep(350); expect("Masukkan: the first group with room", [await isi(p), await txt(p, ".rsay span"), await fokus(p)], [Array(5).fill("4/4"), "Aldi Sampel masuk Kelompok 2.", ALDI]);
    await click(p, ".savebar .btn", { hasText: "Buang Perubahan" });

    const minus = (i) => `.rbar__n:nth-child(${i}) .stepper button:first-child`, plus = (i) => `.rbar__n:nth-child(${i}) .stepper button:last-child`;
    await click(p, minus(1)); expect("a group fewer: its people wait in the list", [await isi(p), await n(p, ".pool__list li")], [Array(4).fill("4/4"), 4]);
    await click(p, plus(1)); await click(p, plus(1)); await click(p, ".rbar__acts .btn", { hasText: "Isi Otomatis" });
    expect("Isi Otomatis fills the empty seats", [await isi(p), await n(p, ".pool__list li"), await txt(p, ".rsay span")], [["4/4", "4/4", "4/4", "4/4", "4/4", "0/4"], 0, "Kelompok yang belum penuh sudah diisi dari daftar."]);
    await click(p, minus(1)); expect("nothing left to save after that", await n(p, ".savebar"), 0);
    await click(p, minus(1)); await click(p, plus(1)); await click(p, ".rbar__acts .btn", { hasText: "Acak Sisanya" }); expect("Acak Sisanya fills them too", [await isi(p), await n(p, ".pool__list li")], [Array(5).fill("4/4"), 0]);
    await click(p, ".savebar .btn", { hasText: "Buang Perubahan" });
    await click(p, plus(2)); expect("a bigger group size is a change", [await isi(p), await bar(p)], [Array(5).fill("4/5"), "1 perubahan belum disimpan di Roster Selasa Slot 2."]);
    await click(p, '.rg[data-g="5"] .switch'); await seret(p, li(ALDI), '.rg[data-g="2"] .rg__head');
    await click(p, ".savebar .btn--primary"); await until(() => n(p, ".savebar"), 0);
    expect("saved: group size, the group that is off, the move", [await txt(p, ".rsay span"), sql("select anggota_per_kelompok from jadwal where hari=2 and slot=2"), sql("select nomor from roster_kelompok where hari=2 and slot=2 and not aktif"), sql(`select kelompok_nomor from roster_slot where nim='${ALDI}'`)], ["Roster Selasa Slot 2 disimpan. Dipakai setiap minggu.", "5", "5", "2"]);
    await p.reload(); await sleep(1500); expect("a reload shows the same", [await isi(p), await n(p, ".rg[data-off]"), await n(p, ".savebar")], [["3/5", "5/5", "4/5", "4/5", "4/5"], 1, 0]);

    // Unsaved work is asked about, every way out
    const kotor = () => seret(p, li(BELLA), '.rg[data-g="3"] .rg__head');
    const keSlot = async (t) => { await click(p, ".slotbtn"); await click(p, "dialog.dlg[open] .slotrow", { hasText: t }); };
    await kotor(); await keSlot("Rabu · Slot 1"); expect("another slot with unsaved moves: asked", [await txt(p, "dialog.dlg[open] h2"), await all(p, "dialog.dlg[open] .dlg__acts .btn")], ["Perubahan Belum Disimpan", ["Tetap di Sini", "Buang Perubahan", "Simpan dan Pindah"]]);
    await dlg(p, "Tetap di Sini"); expect("stay: still here, still changed", [await slot(p), await n(p, ".savebar")], ["Selasa · Slot 2 · 09:30", 1]);
    await keSlot("Rabu · Slot 1"); await dlg(p, "Buang Perubahan"); await until(() => n(p, ".rg")); expect("throw away: there, and nothing saved", [await slot(p), sql(`select kelompok_nomor from roster_slot where nim='${BELLA}'`)], ["Rabu · Slot 1 · 06:30", "1"]);
    await keSlot("Selasa · Slot 2"); await until(() => n(p, li(BELLA))); await kotor(); await keSlot("Rabu · Slot 1"); await dlg(p, "Simpan dan Pindah"); await until(() => slot(p), "Rabu · Slot 1 · 06:30"); expect("save and go", [await slot(p), sql(`select kelompok_nomor from roster_slot where nim='${BELLA}'`)], ["Rabu · Slot 1 · 06:30", "3"]);
    await keSlot("Selasa · Slot 2"); await until(() => n(p, li(BELLA))); await seret(p, li(BELLA), '.rg[data-g="1"] .rg__head');
    let tanya = 0; const tolak = async (d) => { tanya++; await d.dismiss(); }; p.on("dialog", tolak);
    await p.locator("header a", { hasText: "Jadwal" }).first().click().catch(() => {}); await sleep(900); expect("the menu: the browser asks, and staying keeps the work", [tanya, new URL(p.url()).pathname, await n(p, ".savebar")], [1, "/preparation", 1]);
    p.off("dialog", tolak);

    // Someone else saves the same slot meanwhile
    const lain = await start("admin", "?pilih=2-2"); const punya = await muat(lain.p, "hari=2&slot=2");
    const kini = { hari: 2, slot: 2, jumlahKelompok: punya.jumlahKelompok, anggotaPerKelompok: punya.anggotaPerKelompok, kelompok: punya.kelompok, anggota: punya.anggota.map((a) => ({ nim: a.nim, nomor: a.nim === ALDI ? 4 : a.nomor })) };
    expect("the other one saves", (await kirim(lain.p, { ...kini, versi: punya.versi.pada })).ok, true);
    await click(p, ".savebar .btn--primary"); await until(() => n(p, ".gbanner--warn"));
    expect("my save stops: who, and what to do", [/^Rina Koordinator mengubah roster ini .+, setelah kamu membukanya\. Bandingkan dulu, lalu pilih versi yang dipakai\. Tidak ada yang hilang\.$/.test(await txt(p, ".gbanner--warn p")), sql(`select kelompok_nomor from roster_slot where nim='${BELLA}'`)], [true, "3"]);
    await click(p, ".gbanner--warn .btn"); expect("both side by side, the differences marked", [await txt(p, "dialog.dlg[open] h2"), await n(p, "dialog.dlg[open] .cmp2 section"), (await all(p, "dialog.dlg[open] mark")).sort()], ["Bandingkan Roster", 2, ["Aldi Sampel", "Aldi Sampel", "Bella Sampel", "Bella Sampel"]]);
    await dlg(p, "Pakai Versi Terbaru"); expect("take theirs", [await n(p, ".savebar"), (await orang(p, 4)).includes("Aldi Sampel"), await n(p, ".gbanner--warn")], [0, true, 0]);
    await seret(p, li(BELLA), '.rg[data-g="1"] .rg__head'); const dua = await muat(lain.p, "hari=2&slot=2"); await kirim(lain.p, { ...kini, anggota: kini.anggota.map((a) => ({ ...a, nomor: a.nim === ALDI ? 5 : a.nomor })), versi: dua.versi.pada });
    await click(p, ".savebar .btn--primary"); await until(() => n(p, ".gbanner--warn")); await click(p, ".gbanner--warn .btn"); await dlg(p, "Simpan Versiku"); await until(() => n(p, ".savebar"), 0);
    expect("keep mine", [sql(`select kelompok_nomor from roster_slot where nim in ('${ALDI}','${BELLA}') order by nim`), await n(p, ".gbanner--warn")], ["4\n1", 0]);
    await close();

    // A makeup draft has the same protection
    const q = "sesiId=16"; const d = await muat(lain.p, q); expect("a draft names its version", "versi" in d, true);
    const drafIsi = (nomor) => ({ sesiId: 16, jumlahKelompok: 3, anggotaPerKelompok: 4, kelompok: [], anggota: [{ nim: ALDI, nomor }] });
    const satu = await kirim(lain.p, { ...drafIsi(1), versi: d.versi?.pada ?? null }); const basi = await kirim(lain.p, { ...drafIsi(2), versi: d.versi?.pada ?? null });
    expect("two saves from one loaded draft: the second is stopped, with who saved", [satu.ok, typeof satu.versi, basi.ok, basi.kode, basi.versi?.pada === satu.versi, !!basi.versi?.nama], [true, "string", false, "versi_berubah", true, true]);
    expect("nothing of the second was written; paksa writes it", [sql("select kelompok_nomor from roster_susulan where sesi_id=16"), (await kirim(lain.p, { ...drafIsi(2), versi: null, paksa: true })).ok, sql("select kelompok_nomor from roster_susulan where sesi_id=16")], ["1", true, "2"]);
    const kiniD = (await muat(lain.p, q)).versi.pada; const balap = await Promise.all([1, 2, 3, 4].map((x) => kirim(lain.p, { ...drafIsi((x % 2) + 1), versi: kiniD }))); expect("four at the same moment: one wins", balap.filter((x) => x.ok).length, 1);
    await kirim(lain.p, { ...drafIsi(2), paksa: true });
    expect("the other draft is not touched by this one's version", (await muat(lain.p, "sesiId=17")).versi, null);
    await lain.close();
    ({ p, close } = await start("admin", "?pilih=d16")); expect("a draft offers only what it can keep", [await n(p, ".rg .switch"), await all(p, ".rbar__acts .btn"), await isi(p)], [0, ["Isi Otomatis", "Acak Sisanya"], ["0/4", "1/4", "0/4"]]);
    await click(p, `.pool ${"li button"}`); await click(p, ".savebar .btn--primary"); await until(() => n(p, ".savebar"), 0); expect("and saves", [await txt(p, ".rsay span"), sql("select count(*) from roster_susulan where sesi_id=16")], ["Roster praktikum susulan disimpan.", "2"]); await close();

    for (const [q2, kata] of [["?pilih=1-1", "Ini bukan slotmu, jadi rosternya hanya bisa dilihat. Yang bisa mengubah: asisten slot ini, Kepala Divisi dan Inti."], ["?pilih=d16", "Roster susulan diubah oleh Kepala Divisi dan Inti. Kamu hanya bisa melihatnya."]]) {
      ({ p, close } = await start("adsHadir", q2)); expect(`${q2}: a reader sees why, and no control that would be refused`, [await txt(p, ".gbanner"), await n(p, ".rost :is(.stepper, .rbar__acts, .rm button:not(:disabled), .switch input:not(:disabled), .pool__list button)")], [kata, 0]); await close();
    }
    let gagal = true; ({ p, close } = await start("adsHadir", "", { before: (pg) => pg.route(/rosterslot|session\/praktikan/, (r) => (gagal ? r.fulfill({ status: 500, body: "{}" }) : r.continue())), wait: "#p-roster :is(.sv, .errview)" }));
    expect("the roster does not load: said, with a way on", [await txt(p, "#p-roster :is(.sv, .errview) h2"), await n(p, ".rg")], ["Roster belum bisa dimuat", 0]); gagal = false; await click(p, "#p-roster :is(.sv, .errview) .btn"); await until(() => n(p, ".rg"), 5); expect("Coba Lagi", [await n(p, ".rg"), await txt(p, ".pool > .small")], [5, "120 praktikan semester ini · 0 belum dapat kelompok"]); await close();
    ({ p, close } = await start("adsHadir", "", { before: (pg) => pg.route(/session\/praktikan/, (r) => r.fulfill({ status: 500, body: "{}" })) })); await until(() => n(p, ".pool [role=alert]"));
    expect("only the list fails: the groups stay, the list says it, and does not claim to be empty", [await n(p, ".rg"), await txt(p, ".pool [role=alert]"), (await all(p, ".pool > .small")).length], [5, "Daftar praktikan belum bisa dimuat. Coba Lagi", 1]); await close();

    // The biggest class: 10 groups of 8, with long names
    sql("update praktikan set nama='Muhammad Abdurrahman Al-Farisi Kusumawardhana Notonegoro' where nim like '9991000000%'");
    sql("update jadwal set jumlah_kelompok=10, anggota_per_kelompok=8 where hari=2 and slot=2; delete from roster_slot; insert into roster_slot (semester,hari,slot,kelompok_nomor,nim,urutan) select (select semester from jadwal where hari=2 and slot=2 limit 1),2,2,((row_number() over (order by nim))-1)/8+1,nim,((row_number() over (order by nim))-1)%8 from (select nim from praktikan order by nim limit 80) x");
    for (const [w, h] of [[1920, 1080], [1440, 900], [390, 844]]) { ({ p, close } = await start("adsHadir", "", { w, h })); expect(`10 groups of 8 at ${w}`, [await isi(p), await wide(p), await p.$$eval(".rm__who b", (x) => x.every((e) => e.getBoundingClientRect().right <= e.closest(".rg").getBoundingClientRect().right))], [Array(10).fill("8/8"), 0, true]); await close(); }
  },

  async dialogs() {
    fresh(); clock("09:16");
    const D = "dialog.dlg[open]", baris = (p) => p.$$eval(`${D} tbody tr`, (x) => x.map((e) => [...e.cells].map((c) => c.innerText).join("|")));
    const isiForm = async (p, nim, nama) => { await p.fill(`${D} .field input, ${D} .fld input`, nim); await p.locator(`${D} input`).nth(1).fill(nama); await sleep(150); };
    const utama = (p) => p.$eval(`${D} .dlg__acts .btn--primary`, (e) => [e.innerText, e.disabled]);
    let { p, close } = await start("adsHadir");
    await click(p, ".pool .btn", { hasText: "Tambah" }); expect("one praktikan by hand", [await txt(p, `${D} h2`), await utama(p)], ["Tambah Praktikan", ["Tambahkan", true]]);
    for (const [nim, kata] of [["10322abc", "NIM hanya angka."], ["12345", "NIM harus 10 atau 12 angka."], ["999100000061", "NIM ini sudah ada di daftar."]]) { await isiForm(p, nim, "Orang Baru"); expect(`NIM ${nim}`, [await txt(p, `${D} .fld__error`), (await utama(p))[1]], [kata, true]); }
    await isiForm(p, "1032239001", "Orang Baru"); await p.selectOption(`${D} select`, "4"); expect("a good one", [await n(p, `${D} .fld__error`), await utama(p)], [0, ["Tambahkan", false]]);
    await dlg(p, "Tambahkan"); await until(() => n(p, D), 0); expect("added, and straight in the group, to be saved", [await toast(p, "Orang Baru ditambahkan."), sql("select nama||' '||kelas from praktikan where nim='1032239001'"), (await all(p, '.rg[data-g="4"] .rm__who b')).at(-1), await n(p, ".savebar")], ["Orang Baru ditambahkan.", "Orang Baru reguler", "Orang Baru", 1]);
    await click(p, ".savebar .btn--primary"); await until(() => n(p, ".savebar"), 0); expect("saved", sql("select kelompok_nomor from roster_slot where nim='1032239001'"), "4");

    await click(p, ".pool .btn", { hasText: "Tambah" }); await click(p, `${D} .seg button`, { hasText: "Tempel Banyak" });
    await p.fill(`${D} textarea`, "1032239002\tTab Sari\tInternational\n1032239003, Koma Putra, Reguler\n1032239004;Titik Koma;reg\n12;Pendek;\n999100000062;Bella Lagi;\n1032239002;Dua Kali;\n1032239005;;"); await sleep(300);
    expect("pasted: tab, comma, semicolon, and why a row is left out", [await baris(p), await all(p, `${D} .badge`), await utama(p)], [["1|1032239002|Tab Sari|Internasional|OK", "2|1032239003|Koma Putra|Reguler|OK", "3|1032239004|Titik Koma|Reguler|OK", "4|12|Pendek|Reguler|NIM harus 10 atau 12 angka", "5|999100000062|Bella Lagi|Reguler|NIM sudah ada", "6|1032239002|Dua Kali|Reguler|Ganda di tempelan", "7|1032239005||Reguler|Nama kosong"], ["3 siap", "4 dilewati"], ["Tambahkan 3 Praktikan", false]]);
    await dlg(p, "Tambahkan 3"); await until(() => n(p, D), 0); await sleep(500); expect("three added, waiting in the list", [await toast(p, "3 praktikan ditambahkan."), (await all(p, ".pool__list b")).sort()], ["3 praktikan ditambahkan.", ["Koma Putra", "Tab Sari", "Titik Koma"]]);
    await click(p, ".pool .seg button", { hasText: "Internasional" }); expect("the class filter", await all(p, ".pool__list b"), ["Tab Sari"]); await click(p, ".pool .seg button", { hasText: "Semua Kelas" });
    await p.fill(".pool input[type=search]", "9003"); expect("search by NIM", await all(p, ".pool__list b"), ["Koma Putra"]); await p.fill(".pool input[type=search]", "zzz"); expect("nothing found", await txt(p, ".pool > .small:last-child"), "Tidak ada yang cocok."); await p.fill(".pool input[type=search]", "");

    // A real XLSX: a title row above the header, two sheets with people, one without
    const sel = (value) => ({ value, type: typeof value === "number" ? Number : String }); const tab2 = (rows) => rows.map((r) => r.map((x) => (x === null ? null : sel(x))));
    const buku = await writeXlsx([tab2([["Daftar Praktikan"], ["No", "Nama", "NIM", "Kelas"], [1, "Lembar Satu", 1032239006, "Reguler"], [2, "Bella Lagi", "999100000062", "Reguler"]]), tab2([["NIM", "Name"], ["1032239007", "Sheet Two"]]), tab2([["Catatan"], ["kosong"]])], { sheets: ["TK-01", "Inter A", "Catatan"], buffer: true });
    const berkas = (name, buffer) => p.setInputFiles(`${D} input[type=file]`, { name, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer });
    await click(p, ".pool .btn", { hasText: "Impor XLSX" }); expect("import asks for a file", [await txt(p, `${D} h2`), (await utama(p))[1]], ["Impor Daftar Praktikan dari XLSX", true]);
    await berkas("besar.xlsx", Buffer.alloc(10 * 1024 * 1024 + 1)); expect("over 10 MB", await until(() => txt(p, `${D} [role=alert]`), "Berkasnya lebih dari 10 MB."), "Berkasnya lebih dari 10 MB.");
    await berkas("rusak.xlsx", Buffer.from("bukan xlsx")); expect("not a workbook", await until(() => txt(p, `${D} [role=alert]`), "Berkas ini tidak bisa dibaca sebagai XLSX."), "Berkas ini tidak bisa dibaca sebagai XLSX.");
    await berkas("kelas.xlsx", buku); await until(() => n(p, `${D} tbody tr`), 3); expect("read: every sheet with people, the class from the sheet's name", [await txt(p, `${D} .dlg__head p`), await baris(p), await n(p, `${D} [role=alert]`)], ["kelas.xlsx · 3 sheet", ["TK-01|3|1032239006|Lembar Satu|Reguler|OK", "TK-01|4|999100000062|Bella Lagi|Reguler|NIM sudah ada", "Inter A|2|1032239007|Sheet Two|Internasional|OK"], 0]);
    await dlg(p, "Impor 2"); await until(() => n(p, D), 0); expect("imported", [await toast(p, "2 praktikan diimpor. 1 baris dilewati."), sql("select count(*) from praktikan where nim in ('1032239006','1032239007')")], ["2 praktikan diimpor. 1 baris dilewati.", "2"]);

    // Cocokkan KLP: the robot's last pull
    let tarikan = { ok: true, pada: null, kelompok: null }; await p.route(/session\/robot/, (r) => r.fulfill({ json: tarikan }));
    await click(p, ".rbar__acts .btn", { hasText: "Cocokkan KLP" }); expect("nothing pulled yet", [await txt(p, `${D} [role=status]`), (await utama(p))[1]], ["Belum ada pasangan KLP dan NIM yang terbaca.", true]);
    await dlg(p, "robot"); expect("the robot has none: said", await toast(p, "Belum ada tarikan dari robot. Pencipta atau Admin bisa menarik di Penilaian › Sumber SeeLabs."), "Belum ada tarikan dari robot. Pencipta atau Admin bisa menarik di Penilaian › Sumber SeeLabs.");
    const nim = (g) => p.$$eval(`.rg[data-g="${g}"] li`, (x) => x.map((e) => ({ nim: e.dataset.nim })));
    tarikan = { ok: true, pada: "2026-12-01T01:00:00.000Z", kelompok: { a: [{ klp: 11, anggota: await nim(1) }, { klp: 12, anggota: [...(await nim(2)).slice(0, 3), { nim: "1032239003" }] }] } };
    await dlg(p, "robot"); await until(() => n(p, `${D} .klpm li`)); expect("found: per group how many match", (await all(p, `${D} .klpm li`)).slice(0, 3), ["Kelompok 1 KLP 11 4 dari 4 NIM cocok", "Kelompok 2 KLP 12 3 dari 4 NIM cocok Cek NIM", "Kelompok 3 Tidak ada NIM yang cocok"]);
    await click(p, `${D} .klpm .linkbtn`); expect("Cek NIM: who is missing on which side", await all(p, `${D} .klpm__beda p`), ["999100000068 Hana Sampel tidak ada di SeeLabs", "1032239003 Koma Putra belum di kelompok mana pun"]);
    await dlg(p, "Pakai KLP Ini"); expect("on the groups, to be saved", [await all(p, ".rg .badge"), await txt(p, ".savebar b")], [["KLP 11", "KLP 12"], "2 perubahan"]); await click(p, ".savebar .btn--primary"); await until(() => n(p, ".savebar"), 0);
    expect("saved with the roster", sql("select nomor||':'||klp_seelabs from roster_kelompok where hari=2 and slot=2 and klp_seelabs is not null order by nomor"), "1:11\n2:12"); await close();
    ({ p, close } = await start("adsHadir", "?pilih=1-1")); await click(p, ".pool .btn", { hasText: "Tambah" }); expect("a reader of this roster may still add to the list, not to a group", await n(p, `${D} select`), 0); await close();
    for (const [w, h] of [[390, 844]]) { ({ p, close } = await start("adsHadir", "", { w, h })); await click(p, ".pool .btn", { hasText: "Tambah" }); expect("390: the dialog fits", await p.$eval(D, (e) => e.scrollWidth - e.clientWidth), 0); await close(); }
  },

  async tabs() {
    fresh(); clock("09:16");
    const K = "#p-akses", R = "#p-brief", V = "#p-server", kunci = "Hanya bisa dilihat. Mengubahnya butuh hak Jadwal, yang dipegang Kepala Divisi dan Inti.";
    const akses = () => p.evaluate(async () => (await (await fetch("/api/session/akses?meta=1")).json()).terbuka);
    const sakelar = () => p.$$eval(`${K} .switch input`, (x) => x.map((e) => [e.checked, e.disabled]));
    let { p, close } = await start("admin", "#akses");
    const awal = await akses();
    expect("Akses: four modules by name, open or closed in words", [(await all(p, `${K} .acm li`)).slice(0, 4), (await sakelar()).map((x) => x[1])], [[1, 2, 3, 4].map((m) => `Modul ${m} ${["Bluetooth Low Energy", "WebSocket", "MQTT", "LoRa"][m - 1]} ${awal.includes(m) ? "Terbuka" : "Tertutup"}`), [false, false, false, false]]);
    const m1 = awal.includes(1); await click(p, `${K} .acm li:first-child .switch`); await until(async () => (await akses()).includes(1), !m1); expect("a switch works at once, and says so", [(await akses()).includes(1), (await all(p, `${K} .acm li`))[0].endsWith(m1 ? "Tertutup" : "Terbuka"), /Rina Koordinator/.test(await until(() => txt(p, `${K} .card > .small`)))], [!m1, true, true]);
    await p.locator(".toast button", { hasText: "Urungkan" }).last().click(); await until(async () => (await akses()).includes(1), m1); expect("Urungkan", (await akses()).includes(1), m1);
    expect("the history rule, a line per module", (await all(p, `${K} .acm--plain li`)).length, 4);
    await click(p, `${K} .endrow .btn`); expect("finishing asks first", [await txt(p, "dialog.dlg[open] h2"), await all(p, "dialog.dlg[open] .dlg__acts .btn")], ["Selesaikan praktikum semester ini?", ["Batal", "Selesaikan"]]);
    await dlg(p, "Selesaikan"); await until(() => all(p, `${K} .acm--plain .badge--ok`).then((x) => x.length), 4); expect("finished: all four open, who and when, and a way back", [(await all(p, `${K} .acm--plain .badge--ok`)).length, /^Diselesaikan Rina Koordinator.*\. Riwayat keempat modul terbuka\.$/.test(await txt(p, `${K} .endrow .small`)), await all(p, `${K} .endrow .btn`)], [4, true, ["Batalkan"]]);
    await click(p, `${K} .endrow .btn`); await dlg(p, "Batalkan Penyelesaian"); await until(() => all(p, `${K} .endrow .btn`).then((x) => x[0]), "Selesaikan Praktikum"); expect("undone", await all(p, `${K} .endrow .btn`), ["Selesaikan Praktikum"]); await close();

    ({ p, close } = await start("admin", "#brief")); await until(() => p.locator(`${R} textarea`).count(), 2);
    const isi = (i) => p.locator(`${R} textarea`).nth(i).inputValue(), tekan = (t) => click(p, `${R} .seg button`, { hasText: t }), langkah = () => all(p, `${R} .brief__card li`);
    expect("Ringkasan: who changed it last, the text, and the praktikan's view of it", [/^Terakhir diubah oleh Rina Koordinator \(RKO\), /.test(await txt(p, `${R} .prbar .small`)), (await isi(1)).split("\n")[0], (await langkah())[0], await txt(p, `${R} .brief__card .eyebrow`)], [true, "Rangkai tombol dan LED sesuai skema", "Rangkai tombol dan LED sesuai skema", "MODUL 1 · BLUETOOTH LOW ENERGY"]);
    await p.locator(`${R} textarea`).nth(1).fill("Langkah satu\n\nLangkah dua"); expect("the preview follows the typing", await langkah(), ["Langkah satu", "Langkah dua"]);
    await tekan("Modul 2"); expect("another module: its own text, and what is still unsaved is named", [(await isi(1)).split("\n")[0], await txt(p, `${R} .endrow .small`)], ["Sambungkan board ke jaringan lab", "Belum disimpan: Modul 1 (ID)."]);
    await tekan("Modul 1"); expect("back: the typing is still there", await isi(1), "Langkah satu\n\nLangkah dua");
    await tekan("EN"); expect("another language has its own text", (await isi(1)).split("\n")[0], "Wire the button and LED from the schematic"); await tekan("ID");
    let tanya = 0; const tolak = async (d) => { tanya++; await d.dismiss(); }; p.on("dialog", tolak); await p.locator("header a", { hasText: "Jadwal" }).first().click().catch(() => {}); await sleep(900); expect("leaving with unsaved text asks", [tanya, new URL(p.url()).pathname], [1, "/preparation"]); p.off("dialog", tolak);
    await click(p, `${R} .btn--primary`); await until(() => sql("select isi->'langkah'->>1 from modul_brief where modul=1 and bahasa='id'"), "Langkah dua"); expect("saved: empty lines left out", [sql("select isi->'langkah' from modul_brief where modul=1 and bahasa='id'"), await toast(p, "Ringkasan disimpan."), await txt(p, `${R} .endrow .small`)], ['["Langkah satu", "Langkah dua"]', "Ringkasan disimpan.", ""]);
    await click(p, `${R} .btn`, { hasText: "Kembalikan Teks Bawaan" }); await until(() => sql("select count(*) from modul_brief where modul=1 and bahasa='id'"), "0"); expect("back to the module's own text", [sql("select count(*) from modul_brief where modul=1 and bahasa='id'"), await until(() => txt(p, `${R} .prbar .small`), "Masih teks bawaan modul."), (await isi(0)).length > 40, await isi(1), await all(p, `${R} .btn`)], ["0", "Masih teks bawaan modul.", true, "", ["Simpan Ringkasan"]]);
    await p.locator(".toast button", { hasText: "Urungkan" }).last().click(); await until(() => sql("select isi->'langkah'->>1 from modul_brief where modul=1 and bahasa='id'"), "Langkah dua"); expect("Urungkan puts the text back", await until(() => isi(1), "Langkah satu\nLangkah dua"), "Langkah satu\nLangkah dua"); await close();

    ({ p, close } = await start("adsHadir", "#akses")); expect("a reader of Akses sees why, and nothing to press", [await txt(p, `${K} .gbanner`), (await sakelar()).every((x) => x[1]), await n(p, `${K} .btn`)], [kunci, true, 0]);
    await click(p, ".ptabs6 [role=tab]", { hasText: "Ringkasan Modul" }); await until(() => p.locator(`${R} textarea`).count(), 2); expect("and of Ringkasan", [await txt(p, `${R} .gbanner`), await p.$$eval(`${R} textarea`, (x) => x.every((e) => e.readOnly)), await n(p, `${R} .btn`)], [kunci, true, 0]); await close();
    let gagal = true; ({ p, close } = await start("admin", "#brief", { before: (pg) => pg.route(/session\/(brief|akses|final)/, (r) => (gagal ? r.fulfill({ status: 500, body: "{}" }) : r.continue())), wait: `${R} .sv` }));
    expect("a brief that does not load says so", [await n(p, `${R} textarea`), await all(p, `${R} :is(.sv, .errview) .btn`)], [0, ["Coba Lagi"]]); await click(p, ".ptabs6 [role=tab]", { hasText: "Akses Modul" }); await until(() => n(p, `${K} .sv`), 2); expect("so do Akses and its history", await all(p, `${K} :is(.sv, .errview) .btn`), ["Coba Lagi", "Coba Lagi"]);
    gagal = false; for (const _ of [1, 2]) await click(p, `${K} :is(.sv, .errview) .btn`); await until(() => n(p, `${K} .acm li`), 8); expect("Coba Lagi", await n(p, `${K} .acm li`), 8); await close();

    ({ p, close } = await start("adsHadir", "#server")); expect("no server: where to add one", [await txt(p, `${V} :is(.sv, .errview) h2`), await p.$eval(`${V} .sv a`, (e) => [e.innerText, e.getAttribute("href")])], ["Belum ada server terdaftar", ["Buka Server", "/servers?dari=persiapan"]]); await close();
    const sid = sql("insert into server (nama, kode) values ('PC Server P313', 'RIGSRV') returning id").split("\n")[0];
    ({ p, close } = await start("adsHadir", "#server")); expect("a server that never beat", [await txt(p, `${V} h2`), await p.$$eval(`${V} .srvlights li`, (x) => x.map((e) => [e.dataset.tone, e.innerText.replace(/\s+/g, " ")]))], ["PC Server P313", [["bad", "PC Server Belum pernah berdenyut"], ["warn", "Cek Siap Praktikum Belum dijalankan hari ini"]]]); await close();
    clock("09:16"); const kini = "2026-12-01T02:15:30Z"; sql(`insert into denyut (server_id, pada) values (${sid}, '${kini}')`); ({ p, close } = await start("adsHadir", "#server"));
    expect("alive", [await p.$$eval(`${V} .srvlights li`, (x) => x.map((e) => e.dataset.tone)), await dots(p).then((x) => x.at(-1)), await p.$eval(`${V} .card__head a`, (e) => e.getAttribute("href"))], [["ok", "warn"], "warn", `/servers?id=${sid}&dari=persiapan#siap`]);
    await click(p, `${V} .btn--primary`); expect("the check runs on the PC, and the page waits for it", [await txt(p, `${V} .srvlights li:nth-child(2) .small`), await p.$eval(`${V} .btn--primary`, (e) => e.disabled), sql(`select aksi||' '||status from perintah where server_id=${sid}`)], ["Dijalankan di PC Server…", true, "diag.siap menunggu"]);
    sql(`update perintah set status='selesai', selesai_pada='2026-12-01T02:17:00Z', keluaran='{"modul":"","waktu":null,"lulus":true,"cek":[{"id":"x","status":"ok","judul":"Broker"}]}' where server_id=${sid}`);
    await until(() => p.$eval(`${V} .srvlights li:nth-child(2)`, (e) => e.dataset.tone), "ok", 9000); expect("its answer shows by itself, here and on the card", [await p.$eval(`${V} .srvlights li:nth-child(2)`, (e) => e.dataset.tone), await txt(p, ".ready h2"), await p.$eval(`${V} .btn--primary`, (e) => e.disabled)], ["ok", "5/5 siap untuk Selasa Slot 2", false]);
    expect("the whole card then says so", await txt(p, ".ready .small"), "Praktikum mulai 09:30. Semua bagian sudah siap."); await close();
    ({ p, close } = await start("admin", "#akses", { w: 390, h: 844 })); const lebar = []; for (const t of ["Akses Modul", "Ringkasan Modul", "Server"]) { await click(p, ".ptabs6 [role=tab]", { hasText: t }); await sleep(400); lebar.push(await wide(p)); } expect("390: nothing wider than the screen", lebar, [0, 0, 0]); await close();
  },
  async files() {
    fresh(); clock("09:16");
    const pdf = (nama, mb = 0) => { const f = join(mkdtempSync(join(tmpdir(), "iris-")), nama); writeFileSync(f, Buffer.concat([Buffer.from("%PDF-1.4\n%%EOF\n"), Buffer.alloc(mb * 1024 * 1024)])); return f; };
    const png = { name: "rangkaian.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") };
    const luar = (pg) => pg.route(/canva\.com|wokwi\.com|\.invalid/, (r) => r.abort()); // the rig never leaves localhost
    const kartu = (tab, m) => `#p-${tab} .decks > :nth-child(${m})`, lencana = (tab) => all(p, `#p-${tab} .decks .card__head .badge`), file = (tab, m, f) => p.locator(`${kartu(tab, m)} input[type=file]`).setInputFiles(f), mode = (tab, m, t) => click(p, `${kartu(tab, m)} .seg button`, { hasText: t });
    let { p, close } = await start("admin", "#slides", { before: luar }); await until(() => n(p, "#p-slides .decks > *"), 4);
    expect("Presentasi: a card per module, with what it has", await lencana("slides"), ["PDF", "PDF", "PDF", "Canva"]);
    expect("the source in use is the one shown", [await txt(p, `${kartu("slides", 1)} .pthumb`), await txt(p, `${kartu("slides", 4)} .pthumb`)], ["Modul1-slides.pdf", "Pratinjau langsung canva.com/design/DAFrigfa…"]);
    await file("slides", 2, pdf("Baru.pdf")); expect("a new PDF replaces the old one", [await toast(p, "Presentasi Modul 2 diganti."), await until(() => txt(p, `${kartu("slides", 2)} .pthumb`), "Baru.pdf"), sql("select count(*) from presentasi where modul=2 and aktif and jenis='berkas'")], ["Presentasi Modul 2 diganti.", "Baru.pdf", "1"]);
    await file("slides", 1, { name: "catatan.txt", mimeType: "text/plain", buffer: Buffer.from("x") }); expect("not a PDF", await txt(p, `${kartu("slides", 1)} [role=alert]`), "Jenis berkas ini tidak diterima.");
    await file("slides", 1, pdf("Besar.pdf", 21)); expect("over 20 MB: how big, and the way out", await until(() => txt(p, `${kartu("slides", 1)} .gbanner`)), /^Berkas yang kamu pilih 22 MB\. Batasnya 20 MB\. Kecilkan PDF-nya, atau pakai tautan Canva\./);
    await click(p, `${kartu("slides", 1)} .gbanner button`); expect("which opens the link", await txt(p, `${kartu("slides", 1)} .seg [aria-pressed=true]`), "Canva");
    const K1 = kartu("slides", 1), url = p.locator(`${K1} input[type=url]`), simpan = () => click(p, `${K1} form .btn`);
    await url.fill("https://www.canva.com/design/DAFabc12345/edit"); await simpan(); expect("an edit link is refused, with the reason at the field", [await txt(p, `${K1} .fld__error`), await url.getAttribute("aria-invalid")], ["Ini tautan untuk mengedit. Ambil tautan 'Lihat saja' dari tombol Bagikan di Canva.", "true"]);
    await url.fill("https://www.canva.com/design/DAFabc12345/view"); await p.locator(`${K1} form input`).nth(1).fill("Pengantar"); await simpan(); expect("a link for the regular class, with its name", [await toast(p, "Tautan Canva Modul 1 untuk Reguler (ID) dipasang."), await until(() => txt(p, `${K1} .card__head .badge`), "PDF + Canva"), sql("select nama_berkas from presentasi where modul=1 and aktif and jenis='tautan'")], ["Tautan Canva Modul 1 untuk Reguler (ID) dipasang.", "PDF + Canva", "Pengantar"]);
    await mode("slides", 1, "Internasional (EN)"); expect("the international class has its own", [await url.inputValue(), await txt(p, `${K1} .pthumb`)], ["", "Belum ada tautan. Tempel tautan Canva di bawah."]);
    await url.fill("https://www.canva.com/design/DAFen999999/view"); await simpan(); await until(() => sql("select count(*) from presentasi where modul=1 and aktif and jenis='tautan'"), "2"); expect("both stay", sql("select string_agg(bahasa, ',' order by bahasa) from presentasi where modul=1 and aktif and jenis='tautan'"), "en,id");
    await click(p, `${K1} .btn`, { hasText: "Lihat" }); expect("Lihat opens it", await until(() => p.$eval("dialog[open] iframe", (e) => e.src).catch(() => null)), "https://www.canva.com/design/DAFen999999/view?embed"); await p.keyboard.press("Escape"); await sleep(500);
    await click(p, `${K1} .btn`, { hasText: "Hapus" }); expect("deleting asks", [await txt(p, "dialog.dlg[open] h2"), await all(p, "dialog.dlg[open] .dlg__acts .btn")], ["Hapus Presentasi Modul 1?", ["Batal", "Hapus"]]);
    await dlg(p, "Hapus"); expect("deleted: only that one", [await toast(p, "Presentasi Modul 1 dihapus."), await until(() => sql("select count(*) from presentasi where modul=1 and aktif"), "2")], ["Presentasi Modul 1 dihapus.", "2"]);
    sql("insert into presentasi (modul, nama_berkas, url, jenis, aktif, bahasa, diunggah_oleh) values (null, 'Lama.pdf', '/f/x/Lama.pdf', 'berkas', false, 'id', '999000000001')"); await p.reload(); await until(() => n(p, "#p-slides .oldlist li"), 1);
    expect("a deck without a module waits below", await txt(p, "#p-slides .oldlist li b"), "Lama.pdf"); await click(p, "#p-slides .oldlist button", { hasText: "Modul 3" }); expect("and gets one", [await toast(p, "Lama.pdf sekarang dipakai Modul 3."), await until(() => txt(p, `${kartu("slides", 3)} .pthumb`), "Lama.pdf"), await n(p, "#p-slides .oldlist li")], ["Lama.pdf sekarang dipakai Modul 3.", "Lama.pdf", 0]);

    await click(p, ".ptabs6 [role=tab]", { hasText: "Skema Rangkaian" }); await until(() => n(p, "#p-skema .decks > *"), 4);
    expect("Skema: what each has, and who has none", [await lencana("skema"), await txt(p, "#p-skema .prsub")], [["Gambar", "Gambar", "Bawaan", "Kosong"], "Modul 4 belum punya skema. Tautan yang diterima: Wokwi, Tinkercad dan Canva, atau alamat gambar langsung."]);
    await file("skema", 4, png); expect("an image", [await toast(p, "Skema Modul 4 diganti."), await until(() => lencana("skema").then((x) => x[3]), "Gambar"), await txt(p, "#p-skema .prsub")], ["Skema Modul 4 diganti.", "Gambar", "Tautan yang diterima: Wokwi, Tinkercad dan Canva, atau alamat gambar langsung."]);
    const K4 = kartu("skema", 4); await click(p, `${K4} .btn`, { hasText: "Lihat" }); expect("seen full screen", await until(() => n(p, ".schemv__img"), 1), 1); await p.keyboard.press("Escape"); await sleep(500);
    await mode("skema", 4, "Tautan"); const tautan = async (u) => { await p.locator(`${K4} input[type=url]`).fill(u); await click(p, `${K4} form .btn`); };
    await tautan("https://contoh.invalid/halaman"); expect("an unknown link", await txt(p, `${K4} .fld__error`), "Tautan ini tidak dikenal. Pakai Wokwi, Tinkercad, Canva atau alamat gambar.");
    await tautan("https://wokwi.com/projects/123456789"); expect("image and link together", [await until(() => lencana("skema").then((x) => x[3]), "Gambar + Tautan"), await txt(p, `${K4} .pthumb b`)], ["Gambar + Tautan", "Wokwi"]);
    await click(p, `${K4} .btn`, { hasText: "Lihat" }); expect("a design opens in a frame, with a way out", [await p.$eval("dialog.dlg[open] iframe", (e) => e.src).catch(() => null), await p.$eval("dialog.dlg[open] .dlg__acts a", (e) => e.target).catch(() => null)], ["https://wokwi.com/projects/123456789", "_blank"]); await p.keyboard.press("Escape"); await sleep(400);
    await tautan("https://contoh.invalid/a.png"); expect("an image that does not load says so", await until(() => txt(p, `${K4} .pthumb`), "Gambar tidak bisa dimuat. Ganti dengan berkas atau tautan lain."), "Gambar tidak bisa dimuat. Ganti dengan berkas atau tautan lain.");
    await click(p, `${K4} .btn`, { hasText: "Hapus" }); expect("deleting the link keeps the image", await txt(p, "dialog.dlg[open] .dlg__head .small"), "Tautan ini dilepas dari modul. Gambarnya tetap ada."); await dlg(p, "Hapus"); await until(() => lencana("skema").then((x) => x[3]), "Gambar"); await mode("skema", 4, "Gambar");
    await click(p, `${K4} .btn`, { hasText: "Hapus" }); await dlg(p, "Hapus"); expect("and the image: none again", await until(() => lencana("skema").then((x) => x[3]), "Kosong"), "Kosong");

    const pin = (m) => all(p, `#p-skema .pincard:nth-child(${m}) tbody tr`); expect("the pins of each module, with the constant they set", [await n(p, ".pincard"), await pin(1)], [4, ["Tombol (kaki 1) 3V3", "LED (anoda) GPIO16 LED_PIN", "Tombol (kaki 2) GPIO17 PB_PIN", "LED (katoda, lewat resistor 220 Ohm) GND"]]);
    await click(p, ".pincard:nth-child(1) .btn", { hasText: "Atur Pin" }); expect("Atur Pin opens the board", await until(() => n(p, "dialog[open] .pindlg__board").then((x) => x > 0), true), true); await p.keyboard.press("Escape"); await sleep(400);
    const lama = await p.evaluate(async () => (await (await fetch("/api/presentasi/pin")).json()).bawaan["1"]); await p.evaluate(async (b) => { const x = b.map((r) => r.map((c) => c.replace("GPIO16", "GPIO18"))); const r = await fetch("/api/presentasi/pin-simpan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ modul: 1, baris: x }) }); return r.status; }, lama);
    await p.reload(); await until(() => n(p, ".pincard"), 4); expect("a changed table shows here", [(await pin(1))[1], await txt(p, ".pincard:nth-child(1) .badge")], ["LED (anoda) GPIO18 LED_PIN", "Diubah"]); await close();

    ({ p, close } = await start("adsHadir", "#slides", { before: luar })); await until(() => n(p, "#p-slides .decks > *"), 4); expect("a reader sees and opens, and changes nothing", [await n(p, "#p-slides input"), [...new Set(await all(p, "#p-slides .decks .btn"))]], [0, ["Lihat"]]);
    await click(p, ".ptabs6 [role=tab]", { hasText: "Skema Rangkaian" }); await until(() => n(p, ".pincard"), 4); expect("so too Skema and the pins", [await n(p, "#p-skema input"), [...new Set(await all(p, "#p-skema .btn"))].sort()], [0, ["Lihat", "Lihat Pin"]]); await close();
    let gagal = true; ({ p, close } = await start("admin", "#slides", { before: (pg) => pg.route(/presentasi\/(slides-list|schematic-list|pin)/, (r) => (gagal ? r.fulfill({ status: 500, body: "{}" }) : r.continue())), wait: "#p-slides :is(.sv, .errview)" })); expect("a list that does not load is not an empty one", [await n(p, "#p-slides .decks"), await all(p, "#p-slides :is(.sv, .errview) .btn")], [0, ["Coba Lagi"]]);
    await click(p, ".ptabs6 [role=tab]", { hasText: "Skema Rangkaian" }); await until(() => n(p, "#p-skema .sv"), 2); await sleep(1100); gagal = false; for (const _ of [1, 2]) await click(p, "#p-skema :is(.sv, .errview) .btn"); expect("Coba Lagi", [await until(() => n(p, "#p-skema .decks > *"), 4), await until(() => n(p, ".pincard"), 4)], [4, 4]); await close();
    ({ p, close } = await start("admin", "#slides", { w: 390, h: 844, before: luar })); const lebar = [await wide(p)]; await click(p, ".ptabs6 [role=tab]", { hasText: "Skema Rangkaian" }); await sleep(600); lebar.push(await wide(p)); expect("390: nothing wider than the screen", lebar, [0, 0]); await close();
  },
  async kode() {
    fresh(); clock("09:16"); sql("delete from kode_versi");
    const K = "#p-kode", D = "dialog.dlg[open]", C = `${K} .codev`, V = `${K} .gapform`;
    const daftar = () => all(p, `${K} .gaps li`), tekan = (t) => click(p, `${K} .btn`, { hasText: t }), seg = (label, t) => click(p, `${K} .seg[aria-label="${label}"] button`, { hasText: t }), isi = (label) => p.locator(`${V} .fld`, { hasText: label }).locator("input, textarea").first();
    const draf = (q) => sql(`select ${q} from kode_versi where modul=1 and status='draf'`), modul = () => txt(p, `${K} .seg[aria-label="Modul"] [aria-pressed=true]`);
    let { p, close } = await start("admin", "#kode"); await until(() => n(p, `${K} .gaps li`), 6);
    expect("what is published, and that there is no draft", [await txt(p, `${K} .kver .badge`), /Belum ada draf\. Perubahan pertama yang disimpan menjadi draf\.$/.test(await txt(p, `${K} .kver .small`))], ["Terbit: Versi 1", true]);
    expect("the gaps of this file, in order, with their line", (await daftar()).slice(0, 2), ["(1) BLEScan.h Baris 9", "(2) digitalRead Baris 116"]);
    await click(p, `${K} .gaps button`, { hasText: "digitalRead" }); expect("a gap opens beside the code, which scrolls to it", [await txt(p, `${V} h2`), await p.$eval(`${C} mark[aria-current]`, (e) => { const a = e.getBoundingClientRect(), b = e.closest(".codev").getBoundingClientRect(); return e.innerText + (a.top > b.top && a.bottom < b.bottom); }), await p.evaluate(() => !!document.activeElement.closest(".gapform"))], ["Celah (2)", "digitalReadtrue", true]);
    await click(p, `${V} .linkbtn`, { hasText: "Daftar Celah" }); expect("back to the list, on the same gap", await p.evaluate(() => document.activeElement.innerText.includes("digitalRead")), true);

    await tekan("Jadikan Celah"); expect("nothing marked: it says what to do", await toast(p, "Blok dulu teks yang mau dijadikan celah."), "Blok dulu teks yang mau dijadikan celah.");
    await p.locator(`${C} .tok--func`, { hasText: /^setup$/ }).first().dblclick(); await sleep(400); expect("marked by mouse: the button comes to the text", await n(p, `${K} .codev__float .btn`), 1); await click(p, `${K} .codev__float .btn`); expect("a gap, opened", [await txt(p, `${V} h2`), await isi("Jawaban").inputValue()], ["Celah (7)", "setup"]);
    await tekan("Hapus Celah"); expect("deleting asks", await txt(p, `${D} h2`), "Hapus Celah (7)?"); await dlg(p, "Hapus Celah"); expect("gone", (await daftar()).length, 6);
    await p.focus(C); await p.keyboard.press("Control+Home"); for (let i = 0; i < 6; i++) await p.keyboard.press("ArrowDown"); await p.keyboard.press("End"); await p.keyboard.press("Shift+Home"); await sleep(350); await p.keyboard.press("x"); await p.keyboard.press("Backspace"); await p.keyboard.press("Enter"); await sleep(400);
    expect("marked and made by keyboard alone; typing changes nothing in the code", [await isi("Jawaban").inputValue(), (await txt(p, `${C} .kline:nth-child(7)`)).endsWith("#include <BLEDevice.h>")], ["#include <BLEDevice.h>", true]);

    await isi("Ejaan lain").fill('#include "BLEDevice.h"'); await p.keyboard.press("Enter"); expect("another spelling", await all(p, `${V} .juga li`), ['#include "BLEDevice.h"']);
    await click(p, `${V} .switch`); await isi("Jawaban per Kelompok").fill("tanpa"); const teks = {};
    for (const [b, x] of [["ID", "id"], ["EN", "en"]]) { await click(p, `${V} .seg button`, { hasText: b }); await isi("Petunjuk").fill(`petunjuk ${x}`); await isi("Kenapa jawabannya ini").fill(`kenapa ${x}`); for (const k of [1, 2, 3]) { await click(p, `${V} .seg button`, { hasText: `${k}x salah` }); await p.locator(`${V} textarea`).first().fill(`bantuan ${k} ${x}`); } }
    expect("unsaved, and it says so", await txt(p, `${K} .kver .small`), /Belum disimpan\.?$/);
    await tekan("Terbitkan"); expect("a heavy problem blocks publishing", [await all(p, `${D} .gbanner--warn li`), await p.locator(`${D} .btn--primary`).isDisabled()], [["modul1_ble_central.ino (7) Jawaban per kelompok belum memakai {n}."], true]);
    await click(p, `${D} .gbanner--warn button`); expect("and leads to its gap", [await n(p, D), await txt(p, `${V} h2`), await txt(p, `${V} .gbanner`)], [0, "Celah (7)", "Jawaban per kelompok belum memakai {n}."]);
    await isi("Jawaban per Kelompok").fill("lib{n}"); expect("an example follows", /Kelompok 3: lib3/.test(await txt(p, V)), true);
    await tekan("Simpan Draf"); await isi("Jawaban per Kelompok").press("End"); await p.keyboard.type("x"); expect("saved", await until(() => draf("count(*)"), "1"), "1"); await sleep(900); expect("what was typed during the save stays", [await isi("Jawaban per Kelompok").inputValue(), /Belum disimpan/.test(await txt(p, `${K} .kver .small`))], ["lib{n}x", true]);
    await tekan("Simpan Draf"); await until(async () => /Ada draf/.test(await txt(p, `${K} .kver .small`)), true); await p.reload(); await until(() => n(p, `${K} .gaps li`), 7); await click(p, `${K} .gaps li:last-child button`);
    for (const [b, x] of [["ID", "id"], ["EN", "en"]]) { await click(p, `${V} .seg button`, { hasText: b }); teks[x] = [await isi("Petunjuk").inputValue(), await isi("Kenapa jawabannya ini").inputValue()]; for (const k of [1, 2, 3]) { await click(p, `${V} .seg button`, { hasText: `${k}x salah` }); teks[x].push(await p.locator(`${V} textarea`).first().inputValue()); } }
    expect("every field comes back", [teks, await all(p, `${V} .juga li`), await isi("Jawaban per Kelompok").inputValue()], [Object.fromEntries(["id", "en"].map((x) => [x, [`petunjuk ${x}`, `kenapa ${x}`, `bantuan 1 ${x}`, `bantuan 2 ${x}`, `bantuan 3 ${x}`]])), ['#include "BLEDevice.h"'], "lib{n}x"]);
    await click(p, `${V} .stepper button`); expect("the number swaps with its neighbour", await txt(p, `${V} h2`), "Celah (6)"); await click(p, `${V} .stepper button:last-child`);

    await seg("Bahasa Berkas", "EN"); expect("the same gap in the English file", /Baris 7/.test(await txt(p, `${V} .card__head`)), true); await seg("Bahasa Berkas", "ID");
    await seg("Tampilan", "Pratinjau Praktikan"); expect("the praktikan's view hides the answers", [(await p.$$eval(`${C} .isian`, (x) => x.length)) >= 7, await n(p, `${K} .kside`), (await txt(p, C)).includes("BLEScan.h")], [true, 0, false]);
    await seg("Tampilan", "Berkas Lengkap"); const area = p.locator(`${K} textarea`); const utuh = await area.inputValue(); await area.fill(`// baru\n${utuh}`); await seg("Tampilan", "Celah"); await seg("Tampilan", "Berkas Lengkap"); expect("a pasted file waits while another view is open", (await area.inputValue()).startsWith("// baru"), true);
    await area.focus(); await p.keyboard.press("Escape"); await p.keyboard.press("Tab"); expect("Esc then Tab leaves the text", await p.evaluate(() => document.activeElement.tagName), "BUTTON");
    await tekan("Terapkan"); expect("applied: the gaps moved with their lines", await toast(p, "Berkas diganti. 7 celah tetap di tempatnya."), "Berkas diganti. 7 celah tetap di tempatnya."); await seg("Tampilan", "Celah"); await click(p, `${V} .linkbtn`, { hasText: "Daftar Celah" }); expect("one line down", (await daftar())[0], "(1) BLEScan.h Baris 10");

    await seg("Modul", "Modul 2"); expect("another module with unsaved work asks", [await txt(p, `${D} h2`), await all(p, `${D} .dlg__acts .btn`)], ["Perubahan Belum Disimpan", ["Tetap di Sini", "Buang Perubahan", "Simpan dan Pindah"]]); await dlg(p, "Tetap di Sini"); expect("staying", await modul(), "Modul 1");
    sql("update kode_versi set diubah_pada=diubah_pada + interval '5 seconds', diubah_oleh='999000000023' where modul=1 and status='draf'"); await tekan("Simpan Draf"); expect("another person saved first: refused, with who", await until(() => txt(p, `${K} .gbanner--warn`)), /^Draf baru saja diubah oleh .+\. Muat Ulang$/); expect("nothing overwritten", draf("diubah_oleh"), "999000000023");
    await click(p, `${K} .gbanner--warn button`); await until(() => n(p, `${K} .gbanner--warn`), 0); await until(() => daftar().then((x) => x[0]), "(1) BLEScan.h Baris 9"); expect("Muat Ulang takes theirs", (await daftar())[0], "(1) BLEScan.h Baris 9");

    sql("update sesi set status='berjalan', modul=1, tanggal='2026-12-01', mulai_pada='2026-12-01T02:10:00Z', selesai_pada=null where id=15"); await sleep(6000); await p.reload(); await until(() => n(p, `${K} .gaps li`), 7); expect("while a session of this module runs: why not", [await txt(p, `${K} .gbanner`), await p.locator(`${K} .kver .btn--primary`).isDisabled()], ["Sesi Modul 1 sedang berjalan. Draf tetap bisa disimpan, tapi baru bisa diterbitkan setelah sesinya selesai.", true]);
    sql("update sesi set status='selesai' where id=15"); await sleep(6000); await p.reload(); await until(() => n(p, `${K} .gaps li`), 7); await tekan("Terbitkan"); await p.fill(`${D} input`, "celah (7) baru"); await dlg(p, "Terbitkan"); expect("published with a note", [await toast(p, "Versi 2 terbit."), await until(() => txt(p, `${K} .kver .badge`), "Terbit: Versi 2"), sql("select catatan from kode_versi where status='terbit' and modul=1")], ["Versi 2 terbit.", "Terbit: Versi 2", "celah (7) baru"]);
    await tekan("Riwayat Versi"); expect("the history, with the site's own file", (await all(p, `${D} .versi li b`)), ["Berkas Bawaan Situs", "Versi 2", "Versi 1"]); await p.locator(`${D} .versi li`, { hasText: "Versi 1" }).locator(".btn").click(); expect("an old version becomes the draft", [await toast(p, "Versi 1 jadi draf."), await until(() => daftar().then((x) => x.length), 6)], ["Versi 1 jadi draf.", 6]);
    await tekan("Buang Draf"); expect("throwing it away asks", await txt(p, `${D} h2`), "Buang Draf?"); await dlg(p, "Buang Draf"); expect("thrown away", [await toast(p, "Draf dibuang."), await until(() => draf("count(*)"), "0"), await until(() => daftar().then((x) => x.length), 7)], ["Draf dibuang.", "0", 7]);
    await seg("Modul", "Modul 3"); await until(() => txt(p, `${K} .seg[aria-label="Berkas"] button`).then((x) => /\.py$/.test(x)), true); expect("a clean change of module does not ask", [await n(p, D), await modul(), await wide(p)], [0, "Modul 3", 0]); await close();
    ({ p, close } = await start("admin", "#kode", { before: (pg) => pg.route(/kode-edit/, (r) => r.fulfill({ status: 500, body: "{}" })), wait: `${K} .sv` })); expect("not loaded: it says so", await all(p, `${K} :is(.sv, .errview) .btn`), ["Coba Lagi"]); await close();
    ({ p, close } = await start("admin", "#kode", { w: 390, h: 844 })); await until(() => n(p, `${K} .gaps li`), 6); expect("390: only the code scrolls sideways", await wide(p), 0); await close();
  },

  /** What the final review found: each was red on the build before its fix. */
  async review() {
    fresh(); clock("09:16"); sql("delete from kode_versi");
    const D = "dialog.dlg[open]", K = "#p-kode", C = `${K} .codev`, seg = (p, label, t) => click(p, `${K} .seg[aria-label="${label}"] button`, { hasText: t });
    const slow = (pg, glob, ms = 1800) => pg.route(glob, async (r) => { if (r.request().method() === "POST") await sleep(ms); await r.continue(); });
    const kursi = (p) => p.$$eval(".rg", (x) => x.map((e) => e.querySelectorAll("li[data-nim]").length));
    const seret = async (p, dari, ke) => { await p.locator(dari).first().evaluate((e) => e.scrollIntoView({ block: "center" })); await sleep(100); const a = await p.locator(dari).first().boundingBox(), b = await p.locator(ke).first().boundingBox(); await p.mouse.move(a.x + 60, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(a.x + 80, a.y + a.height / 2 + 8, { steps: 4 }); await p.mouse.move(b.x + b.width / 2, b.y + 24, { steps: 12 }); await sleep(120); await p.mouse.up(); await sleep(350); };

    let { p, close } = await start("adsHadir", "", { before: (pg) => slow(pg, "**/api/session/rosterslot*") });
    await click(p, ".pool .seg button", { hasText: "Semua" }); await click(p, ".pool .seg button", { hasText: "Belum Dapat Kelompok" });
    await seret(p, '.rg[data-g="1"] li[data-nim]', '.rg[data-g="2"] .rg__head'); expect("2: a seated name still drags after the list showed everyone", await kursi(p), [3, 5, 4, 4, 4]);
    await click(p, ".savebar .btn--primary"); await seret(p, '.rg[data-g="3"] li[data-nim]', '.rg[data-g="4"] .rg__head'); await sleep(2500);
    expect("3: a move made while saving stays, still to be saved", [await kursi(p), /^1 perubahan/.test(await txt(p, ".savebar") ?? "")], [[3, 5, 3, 5, 4], true]);
    await click(p, ".savebar .btn--primary"); await sleep(2500); expect("3: and saves on top of the first", [await kursi(p), await n(p, ".savebar")], [[3, 5, 3, 5, 4], 0]); await close();

    sql("insert into praktikan (nim,nama,kelas,semester) values ('999000000023','Laras Anggota ADS','reguler','2026-ganjil'),('999555000001','Ulang Mata Kuliah','reguler','2025-ganjil') on conflict do nothing");
    ({ p, close } = await start("adsHadir")); expect("12: an asisten in the list is not counted as praktikan", await txt(p, ".pool > .small"), "120 praktikan semester ini · 0 belum dapat kelompok");
    await click(p, ".pool .btn", { hasText: "Tambah" }); await p.locator(`${D} input`).nth(0).fill("999555000001"); await p.locator(`${D} input`).nth(1).fill("Ulang Mata Kuliah"); await click(p, `${D} .dlg__acts .btn--primary`); await sleep(600);
    expect("7: a NIM the server skipped is not called added", await toast(p, "NIM ini sudah terdaftar di semester lain, jadi tidak ditambahkan."), "NIM ini sudah terdaftar di semester lain, jadi tidak ditambahkan."); await close();

    ({ p, close } = await start("admin", "?pilih=d17"));
    const jalan = new Promise((r) => execFile("../../rig/rig", ["-i", String(INSTANCE), "psql", "-At", "-c", "begin; update sesi set status='berjalan', jumlah_kelompok=5 where id=16; select pg_sleep(2.5); commit"], r)); await sleep(900);
    const jawab = await p.evaluate(() => fetch("/api/session/rosterslot", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sesiId: 16, paksa: true, jumlahKelompok: 2, anggotaPerKelompok: 4, kelompok: [], anggota: [] }) }).then((r) => r.json())); await jalan;
    expect("6: a makeup that starts while its roster is being saved is left alone", [jawab.kode, sql("select jumlah_kelompok from sesi where id=16")], ["draf_tidak_ada", "5"]);
    sql("update sesi set status='batal' where id=17"); await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); expect("10: a makeup started or cancelled elsewhere says so", await until(() => txt(p, "#p-roster :is(.sv, .errview) h2"), "Praktikum susulan ini sudah dimulai atau dibatalkan"), "Praktikum susulan ini sudah dimulai atau dibatalkan"); await close();

    ({ p, close } = await start("admin", "#brief", { before: (pg) => slow(pg, "**/api/session/brief*") })); const ta = p.locator("#p-brief textarea").first(); await ta.fill("Teks pertama."); await click(p, "#p-brief .btn--primary"); await ta.fill("Teks pertama. Lalu kedua."); await sleep(2500);
    expect("3: text typed while saving stays", [await ta.inputValue(), sql("select isi->>'ringkasan' from modul_brief where modul=1 and bahasa='id'")], ["Teks pertama. Lalu kedua.", "Teks pertama."]);
    await click(p, "#p-brief .btn", { hasText: "Kembalikan Teks Bawaan" }); await sleep(2300); await p.locator(".toast button", { hasText: "Urungkan" }).last().click(); await until(() => ta.inputValue(), "Teks pertama. Lalu kedua."); expect("9: undoing the reset brings back what was typed too", await ta.inputValue(), "Teks pertama. Lalu kedua."); await close();

    ({ p, close } = await start("admin", "#kode")); await until(() => n(p, `${K} .gaps li`), 6);
    await p.focus(C); await p.keyboard.press("Control+Home"); for (let i = 0; i < 6; i++) await p.keyboard.press("ArrowDown"); await p.keyboard.press("Home"); await p.keyboard.press("Shift+ArrowRight"); await sleep(300); await p.keyboard.press("Shift+End"); await p.keyboard.press("Enter"); await sleep(400);
    expect("11: Enter takes the selection of this moment", await p.locator(`${K} .gapform input`).first().inputValue(), "#include <BLEDevice.h>");
    await click(p, `${K} .btn`, { hasText: "Simpan Draf" }); await until(() => sql("select count(*) from kode_versi where status='draf'"), "1");
    const buang = await p.evaluate(() => fetch("/api/modul/kode-buang", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ modul: 1, dasar: null }) }).then((r) => r.json())); expect("1: a draft somebody else saved is not thrown away unseen", [buang.kode, sql("select count(*) from kode_versi where status='draf'")], ["draf_berubah", "1"]);
    await seg(p, "Tampilan", "Berkas Lengkap"); await p.setInputFiles(`${K} input[type=file]`, { name: "a.ino", mimeType: "text/plain", buffer: Buffer.from("int a;\r\nint b;\r\nint kata;\r\n") }); await sleep(400);
    await p.$eval(`${K} textarea`, (e) => { e.focus(); const i = e.value.indexOf("kata"); e.setSelectionRange(i, i + 4); }); await p.keyboard.press("Tab"); expect("5: Tab replaces the selected word in a Windows file", await p.locator(`${K} textarea`).inputValue(), "int a;\nint b;\nint   ;\n");
    expect("4: a file not applied yet is named, and nothing is published without it", [await all(p, `${K} .kver .gbanner--warn .linkbtn`), await p.locator(`${K} .kver .btn`, { hasText: "Terbitkan" }).isDisabled()], [["modul1_ble_central.ino (ID)"], true]);
    await seg(p, "Berkas", "peripheral"); await click(p, `${K} .kver .gbanner--warn .linkbtn`); expect("4: its name leads to it", await p.locator(`${K} textarea`).inputValue(), "int a;\nint b;\nint   ;\n"); await close();
  },
};

const want = process.argv.slice(2);
for (const k of want.length ? want : Object.keys(scenarios)) {
  console.log(`-- ${k}`);
  try { await scenarios[k](); } catch (e) { failures.push(`${k}: ${e.message.split("\n")[0]}`); console.log(`FAIL ${k} stopped: ${e.message.split("\n")[0]}`); }
}
expect("no page errors", errors, []);
await closeBrowser();
if (failures.length) { console.log(`\n${failures.length} FAILED:\n- ${failures.join("\n- ")}`); process.exit(1); }
console.log("\nall ok");
