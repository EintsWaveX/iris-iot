// The Konsol home (page 04e): the day, the start, what waits, the makeup and the month. Each scenario restores the rig itself.
//   RIG_INSTANCE=1 node slices/v2-build/konsol-home.mjs [day start edges inbox makeup month]
import { execFileSync } from "node:child_process";
import { open, closeBrowser, BASE, INSTANCE } from "../../lib.mjs";

if (INSTANCE === 0) throw new Error("not on the shared instance");
const failures = [], errors = [];
const expect = (name, got, want) => {
  const ok = want instanceof RegExp ? want.test(String(got)) : JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures.push(name);
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : ` want ${want instanceof RegExp ? want : JSON.stringify(want)}`}`);
};
const rig = (...a) => execFileSync("../../rig/rig", ["-i", String(INSTANCE), ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const sql = (q) => rig("psql", "-At", "-c", q).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 6000) => { const t = Date.now(); let v; do { v = await f(); if (v) return v; await sleep(200); } while (Date.now() - t < ms); return v; };
const fresh = () => rig("restore", "rich");
const clock = (wib, hari = "01") => rig("clock", new Date(`2026-12-${hari}T${wib}${wib.length === 5 ? ":00" : ""}+07:00`).toISOString());
const start = async (role, { w = 1920, h = 1080, theme, before, wait = ".kslot" } = {}) => {
  const s = await open(role, { w, h, theme });
  s.page.setDefaultTimeout(5000);
  s.page.on("pageerror", (e) => e.message.startsWith("Transition was skipped") || errors.push(e.message));
  await before?.(s.page);
  await s.page.goto(`${BASE}/session`, { waitUntil: "domcontentloaded" });
  await s.page.waitForSelector(wait, { timeout: 9000 }).catch(() => {});
  await sleep(900);
  return { p: s.page, close: async () => { await s.page.unrouteAll({ behavior: "ignoreErrors" }); await s.close(); } };
};
const clean = (s) => s.replace(/\s+/g, " ").trim();
const txt = (p, sel) => p.$eval(sel, (e) => e.innerText).then(clean, () => null);
const all = (p, sel) => p.$$eval(sel, (x) => x.filter((e) => e.getClientRects().length).map((e) => e.innerText)).then((x) => x.map(clean));
const click = async (p, sel, opt) => { await p.locator(sel, opt).first().click({ timeout: 4000 }).catch((e) => failures.push(`click ${sel} ${opt?.hasText ?? ""}: ${e.message.split("\n")[0]}`)); await sleep(400); };
const wide = (p) => p.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));
const picked = (p) => p.$eval('.kslot[aria-pressed="true"]', (e) => Number(e.dataset.slot)).catch(() => null);
const toast = (p) => until(() => p.$$eval(".toast__msg, [role=status] .toast__msg", (x) => x.at(-1)?.innerText ?? "").catch(() => ""));
const acts = (p) => all(p, ".klaunch__main .btn");

const scenarios = {
  async day() {
    fresh(); clock("06:00");
    let { p, close } = await start("adsHadir");
    expect("the day is the server's, not the laptop's", await txt(p, ".ph .eyebrow"), "Konsol · Selasa, 1 Desember 2026");
    expect("one h1, my first name", await all(p, "h1"), ["Halo, Laras"]);
    expect("four slots, each with its time", await all(p, ".kslot__t"), ["06:30", "09:30", "12:30", "15:30"]);
    expect("before the day it opens on my next slot", await picked(p), 2);
    expect("and says when it starts by itself", await txt(p, ".klaunch h2"), "Slot 2 mulai otomatis pukul 09:25");
    expect("with what", await txt(p, ".klaunch__say"), "Dengan Modul 3, kelas Reguler, 150 menit. Kamu tidak perlu menekan apa-apa.");
    expect("and from when I may start it myself", await txt(p, ".klaunch__main > .small"), "Bisa dimulai sendiri mulai 09:15");
    expect("no start button yet", (await acts(p)).filter((x) => /Mulai/.test(x)), []);
    expect("my code stands out", await all(p, '.kslot[data-slot="2"] .kcode[data-me]'), ["LAD"]);
    expect("readiness names each check, and only an open one has a button", await p.$$eval(".kready li", (x) => x.map((e) => [e.querySelector("b").innerText, "ok" in e.dataset, !!e.querySelector(".btn")])),
      [["Roster", true, false], ["Akses modul", true, false], ["Presentasi", true, false], ["Skema", true, false], ["Server", false, true]]);
    await click(p, '.kslot[data-slot="1"]');
    expect("a slot that ran says how it went", [await txt(p, ".klaunch h2"), ...(await all(p, ".klaunch__figs dd"))], ["Modul 3 selesai pukul 08:28", "5", "19/20", "3/5"]);
    expect("and what is left", await txt(p, ".klaunch__say"), "2 kelompok belum dikirim ke praktikan, jadi belum dihitung ke pembayaran.");
    expect("its three doors, the unsent scores first", [await acts(p), await all(p, ".klaunch .btn--primary")], [["Buka Rekap Sesi", "Tabel Nilai", "SeeLabs"], ["Tabel Nilai"]]);
    await click(p, '.kslot[data-slot="3"]');
    expect("an empty slot says so", [await txt(p, ".klaunch h2"), await acts(p)], ["Tidak ada praktikum di slot 3", []]);
    await close();

    clock("09:16");
    ({ p, close } = await start("adsHadir"));
    expect("in the window I may start it", [await picked(p), await acts(p)], [2, ["Mulai Sekarang", "Ubah"]]);
    expect("the start says what it takes", await txt(p, ".kstart .small"), /^Modul 3 · Reguler · 150 menit, sampai 11:4[67]$/);
    await click(p, ".kstart .btn", { hasText: "Ubah" });
    await click(p, ".modpick button", { hasText: "WebSocket" }); await click(p, ".kopt .stepper button >> nth=0"); await click(p, ".kopt .seg button", { hasText: "Internasional" });
    expect("and follows a change", await txt(p, ".kstart .acts .small"), /^Modul 2 · Internasional · 135 menit, sampai 11:3[12]$/);
    await close();
    ({ p, close } = await start("asisten"));
    expect("someone else's slot: a reason, no button", [await txt(p, ".klaunch__main > .small"), await acts(p)], ["Bukan slotmu. Asisten slot ini, Pengelola atau Admin yang bisa memulainya.", []]);
    await close();
    ({ p, close } = await start("admin"));
    expect("an Admin may start it", await acts(p), ["Mulai Sekarang", "Ubah"]);
    await close();

    clock("20:00");
    ({ p, close } = await start("adsHadir"));
    expect("the day over: my next slot", await all(p, ".ph p:not(.eyebrow)"), ["Slot hari ini sudah selesai. Slotmu berikutnya Rabu, 2 Desember 2026, 06:30."]);
    expect("and it opens on my slot with unsent scores", await picked(p), 1);
    await click(p, '.kslot[data-slot="2"]');
    expect("a slot nobody started", await txt(p, ".klaunch h2"), "Slot 2 lewat tanpa sesi");
    await close();
  },

  async start() {
    fresh(); clock("05:30", "02");
    let { p, close } = await start("adsHadir");
    expect("the window can be set before it opens", await txt(p, ".kwin b[aria-live]"), "15 menit sebelum slot");
    await click(p, ".kwin .stepper button >> nth=1"); await click(p, ".kwin .btn", { hasText: "Simpan" });
    expect("saved", [await toast(p), await until(() => sql("select jendela_mulai_menit from jadwal where hari=3 and slot=1 and semester=(select max(semester) from jadwal)"))], ["Slot 1 bisa dimulai 20 menit sebelum jadwal.", "20"]);
    expect("and the page follows", await until(async () => (await txt(p, ".klaunch__main > .small")) === "Bisa dimulai sendiri mulai 06:10"), true);
    await click(p, ".kwin .btn", { hasText: "Ikut Umum" });
    expect("and back to the default", await until(async () => (await txt(p, ".klaunch__main > .small")) === "Bisa dimulai sendiri mulai 06:15"), true);
    await close();

    fresh(); clock("09:16");
    ({ p, close } = await start("adsHadir"));
    await click(p, ".kstart .btn", { hasText: "Ubah" });
    for (let i = 0; i < 2; i++) await click(p, ".kopt .stepper button >> nth=0");
    await click(p, ".kstart .btn", { hasText: "Mulai Sekarang" });
    expect("the lab check stops a start", await until(() => txt(p, "dialog[open] h2")), "Lab Belum Siap");
    const paksa = p.locator("dialog[open] .btn", { hasText: "Mulai Tetap" });
    expect("starting anyway needs a reason", await paksa.isDisabled(), true);
    await p.locator("dialog[open] input").fill("PC Server sedang diganti hari ini");
    await paksa.click();
    expect("then the class opens", await until(() => p.locator(".hero").count(), 9000), 1);
    expect("with my length", sql("select modul||' '||durasi_menit||' '||slot from sesi where status='berjalan'"), "3 120 2");
    await close();

    fresh(); clock("09:24:40");
    ({ p, close } = await start("adsHadir"));
    expect("just before its time", await txt(p, ".klaunch h2"), /^Slot 2 mulai otomatis (pukul 09:25|sebentar lagi)$/);
    expect("the lab clock starts it", await until(() => sql("select count(*) from sesi where status='berjalan' and slot=2") === "1", 95_000), true);
    await p.evaluate(() => { window.dispatchEvent(new Event("online")); document.dispatchEvent(new Event("visibilitychange")); });
    expect("and the page becomes the class by itself", await until(() => p.locator(".hero").count(), 65_000), 1);
    await close();
  },

  async edges() {
    fresh(); clock("09:16");
    const beranda = (f) => (p) => p.route("**/api/session/beranda", async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, json: f(await x.json()) }); });
    let { p, close } = await start("adsHadir", { wait: ".khome__fail", before: (p) => p.route("**/api/session/beranda", (r) => r.abort()) });
    expect("a day that does not load says so", await txt(p, ".khome__fail h2"), "Hari Ini Gagal Dimuat");
    await p.unroute("**/api/session/beranda"); await click(p, ".khome__fail .btn");
    expect("and loads on Coba Lagi", await until(() => p.locator(".kslot").count()), 4);
    await close();

    // LAD is on the first password on the rig
    const sandi = (v) => (p) => p.route(/\/api\/auth\/me/, async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, json: { ...(await x.json()), perluAturSandi: v } }); });
    ({ p, close } = await start("adsHadir", { before: sandi(true) }));
    expect("the password notice leads to the account", await p.$eval(".gbanner a", (e) => e.getAttribute("href")).catch(() => null), "/account#sandi");
    await close();
    ({ p, close } = await start("adsHadir", { before: sandi(false) }));
    expect("no password notice for who has one", await p.locator(".gbanner").count(), 0);
    await close();

    ({ p, close } = await start("adsHadir", { before: beranda((b) => ({ ...b, terbuka: [1, 2], modulKini: 2 })) }));
    expect("a closed module: it will not start by itself, and why", [await txt(p, ".klaunch h2"), await txt(p, ".klaunch__say")], ["Slot 2 tidak akan mulai otomatis", "Modul 3 masih tertutup. Buka di Akses Modul, lalu slot ini mulai otomatis."]);
    expect("the way out, and no other module picked for them", [await acts(p), await p.locator(".kstart .btn--primary").isDisabled(), await txt(p, ".kready li:nth-child(2) .small")], [["Buka Akses Modul", "Mulai Sekarang"], true, "Akses: Modul 3 masih tertutup"]);
    await click(p, ".modpick button >> nth=1");
    expect("picking another one is a choice", await p.locator(".kstart .btn--primary").isDisabled(), false);
    expect("and named", await txt(p, ".kstart .acts .small"), /^Modul 2 · Reguler · /);
    await close();

    ({ p, close } = await start("admin", { before: beranda((b) => ({ ...b, modeTot: true })) }));
    expect("Mode TOT: no start is offered", [await txt(p, ".klaunch__say"), await acts(p)], ["Mode TOT sedang aktif, jadi sesi praktikum tidak bisa dimulai.", []]);
    await close();

    for (const [w, h] of [[1920, 1080], [1440, 900], [390, 844]]) {
      ({ p, close } = await start("adsHadir", { w, h }));
      expect(`${w}: nothing wider than the page`, await wide(p), 0);
      await close();
    }
  },

  async inbox() {
    fresh(); clock("09:20");
    const nim = (kode) => sql(`select nim from asisten where kode='${kode}'`);
    const krm = nim("KRM"), lad = nim("LAD");
    const rows = (p) => all(p, ".kwait .task__t");
    let { p, close } = await start("asisten");
    expect("nothing waiting says so", await txt(p, ".kwait .todo__none"), /Tidak ada yang menunggumu/);
    await close();
    ({ p, close } = await start("asisten", { before: (p) => p.route("**/api/session/robot", (r) => r.abort()) }));
    expect("but not when a part did not load", [await p.locator(".kwait .todo__none").count(), await txt(p, ".kwait .kwait__fail")], [0, "Sebagian daftar gagal dimuat. Coba Lagi"]);
    await close();

    sql(`insert into seelabs_tugas (jenis, sesi_id, kelompok_nomor, akun_nim, status, galat_kode, oleh) values ('nilai', 15, 2, '${krm}', 'gagal', 'butuh_token', '${krm}')`);
    sql(`insert into penugasan_slot (jadwal_id, tanggal, kelompok_nomor, nim, jenis, status, diminta_oleh) values ((select id from jadwal where hari=2 and slot=2 and semester=(select max(semester) from jadwal)), '2026-12-01', 3, '${krm}', 'pengganti', 'diminta', '${lad}')`);
    ({ p, close } = await start("kepalaARM"));
    expect("a group short of a score is not offered for sending", (await rows(p)).filter((x) => /Kelompok 2 (belum lengkap|belum dikirim)/.test(x)), ["Nilai Kelompok 2 belum lengkap"]);
    await close();
    sql("insert into nilai (sesi_id, nim, komponen, skor, diubah_oleh) select 15, nim, 'L2', 80, 'rig' from sesi_anggota where sesi_id=15 and kelompok_nomor=2");
    ({ p, close } = await start("kepalaARM"));
    const awal = await rows(p);
    expect("the stopped robot first, then who asks me, then unsent scores, the old record last", awal.map((x) => ["Simpan Nilai · Kelompok 2", "memintamu", "belum dikirim", "Lupa Input Nilai"].findIndex((k) => x.includes(k))), [0, 1, 2, 3]);
    expect("the count is the rows", await txt(p, ".kwait .todo__head .tag"), String(awal.length));
    expect("what each one offers", await p.$$eval(".kwait .task", (x) => x.map((e) => [...e.querySelectorAll(".btn")].map((b) => b.innerText.trim()))), [["Kirim Token", "Abaikan"], ["Terima", "Tolak"], ["Kirim Nilai", "Tabel Nilai", "Abaikan"], ["Token Khusus", "Abaikan"]]);
    await click(p, ".kwait .btn", { hasText: "Terima" });
    expect("accepting puts me on today's slot", await until(async () => (await all(p, '.kslot[data-slot="2"] .kcode[data-me]')).join()), "KRM");
    expect("as a cover, not a regular", await p.$eval('.kslot[data-slot="2"] .kcode[data-me]', (e) => "ganti" in e.dataset).catch(() => null), true);
    const sebelum = Number(sql("select count(*) from nilai_kirim"));
    await click(p, ".kwait .btn", { hasText: "Kirim Nilai" });
    expect("sending from here sends them", await until(() => Number(sql("select count(*) from nilai_kirim")) > sebelum), true);
    expect("and the row goes", await until(async () => !(await rows(p)).some((x) => /Nilai .* belum dikirim$/.test(x))), true);
    await click(p, ".kwait .btn", { hasText: "Kirim Token" });
    expect("the token leads to that session's table", await until(() => p.locator(".kslot").count().then((n) => n === 0)), true);
    await close();

    // MAE is excused today: a slot that needs someone
    fresh(); clock("09:20");
    sql(`insert into izin (jadwal_id, tanggal, nim, alasan, dibuat_oleh) values ((select id from jadwal where hari=2 and slot=2 and semester=(select max(semester) from jadwal)), '2026-12-01', '${nim("MAE")}', 'Sakit', '${nim("MAE")}')`);
    ({ p, close } = await start("asisten"));
    expect("a slot short of someone asks for help", (await rows(p)).join(), /butuh bantuan/);
    await click(p, ".kwait .btn", { hasText: "Saya Bantu" });
    expect("offering says what it means first", await txt(p, "dialog[open] h2"), "Bantu Slot Ini?");
    await click(p, "dialog[open] .btn", { hasText: "Kirim Tawaran" });
    expect("the offer waits, and can be taken back", await until(async () => (await all(p, ".kwait .btn")).join()), "Batalkan,Abaikan");
    await close();
    clock("13:00");
    ({ p, close } = await start("devARM"));
    expect("a slot that is over asks no one new, an offer can still be answered", [(await rows(p)).some((x) => /butuh bantuan/.test(x)), (await rows(p)).some((x) => /menawarkan bantuan/.test(x))], [false, true]);
    await close();
  },

  async makeup() {
    fresh(); clock("09:20");
    let { p, close } = await start("adsHadir");
    expect("without the full Pair right there is no makeup", (await all(p, ".ph .btn")).join(), "Persiapan");
    await close();
    const buka = (p) => click(p, ".ph .btn", { hasText: "Praktikum Susulan" });
    ({ p, close } = await start("admin")); await buka(p);
    expect("the saved ones first, the first with people picked", await p.$$eval("dialog[open] .pick label", (x) => x.map((e) => [e.innerText.replace(/\s+/g, " ").trim(), e.querySelector("input").checked])),
      [["Kamis, 3 Desember 2026, 13:00 Modul 3 · 8 praktikan dalam 2 kelompok", true], ["Senin, 7 Desember 2026, 09:30 Modul 4 · roster masih kosong", false], ["Susulan baru", false]]);
    expect("its roster, by group", (await until(() => all(p, "dialog[open] .krost b").then((x) => x.length && x))), ["Kelompok 1", "Kelompok 2"]);
    await click(p, "dialog[open] .pick label", { hasText: "Senin, 7" });
    expect("an empty one asks for its roster", [await p.locator("dialog[open]").innerText().then((x) => x.includes("rosternya masih kosong")), (await all(p, "dialog[open] .dlg__acts .btn")).filter((x) => /Roster|Mulai/.test(x))], [true, ["Isi Roster"]]);
    const kosong = sql("select id from sesi where status='terjadwal' and tanggal='2026-12-07'");
    expect("and the server refuses to start it too", await p.evaluate((id) => fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jenis: "susulan", sesiId: id, modul: 4, kelas: "reguler", durasiMenit: 150, paksa: "alasan yang cukup panjang" }) }).then((r) => r.json()).then((x) => x.kode), Number(kosong)), "roster_kosong");
    await click(p, "dialog[open] .btn", { hasText: "Batalkan Susulan" });
    expect("cancelling takes it off", await until(async () => (await p.locator("dialog[open] .pick label").count()) === 2), true);
    await click(p, ".toast button", { hasText: "Urungkan" });
    expect("and Urungkan brings it back", await until(async () => (await p.locator("dialog[open] .pick label").count()) === 3), true);
    await click(p, "dialog[open] .pick label", { hasText: "Kamis, 3" });
    await click(p, "dialog[open] .btn", { hasText: "Mulai Sekarang" });
    if (await until(() => p.locator("dialog[open] .kcheck").count(), 3000)) { await p.locator("dialog[open] input:not([type=radio])").last().fill("PC Server sedang diganti hari ini"); await click(p, "dialog[open] .btn", { hasText: "Mulai Tetap" }); }
    expect("a filled one starts with its people", await until(() => sql("select count(*) from sesi_anggota a join sesi s on s.id=a.sesi_id where s.status='berjalan' and s.jenis='susulan'") === "8", 9000), true);
    expect("and opens", await until(() => p.locator(".hero").count(), 9000), 1);
    await close();

    fresh(); clock("09:20");
    ({ p, close } = await start("admin")); await buka(p);
    await click(p, "dialog[open] .pick label", { hasText: "Susulan baru" });
    expect("a new one starts at the server's day", await p.inputValue("dialog[open] input[type=date]"), "2026-12-01");
    await click(p, "dialog[open] .modpick button", { hasText: "WebSocket" });
    await click(p, "dialog[open] .btn", { hasText: "Buat dan Isi Roster" });
    expect("making it opens its roster in Persiapan", [await until(() => p.locator(".kslot").count().then((n) => n === 0)), sql("select tanggal||' '||mulai||' '||modul||' '||jumlah_kelompok from sesi where status='terjadwal' order by id desc limit 1")], [true, "2026-12-01 13:00 2 5"]);
    await close();
    clock("12:55:20");
    expect("an empty one does not start by itself either", await until(() => sql("select count(*) from audit where aksi='sesi_otomatis_tolak' and detail::jsonb->>'kode'='roster_kosong'") === "1", 80_000), true);
    expect("so nothing runs", sql("select count(*) from sesi where status='berjalan'"), "0");
  },

  async month() {
    fresh(); clock("09:20");
    let { p, close } = await start("adsHadir", { wait: ".kbig" });
    await until(async () => (await p.locator(".kbig").count()) === 2);
    expect("my week, slot by slot", await all(p, ".kweek li"), ["Selasa 06:30 Kelompok 5", "Selasa 09:30 Kelompok 3", "Rabu 06:30 Kelompok 1"]);
    expect("each one opens on the schedule", await p.$$eval(".kweek a", (x) => x.map((e) => e.getAttribute("href"))), ["/schedule?sorot=1&slot=2-1", "/schedule?sorot=1&slot=2-2", "/schedule?sorot=1&slot=3-1"]);
    const jumlah = (bulan) => Number(sql(`select coalesce(sum(bersih),0) from unit_bayar u join asisten a on a.nim=u.nim_penilai where a.kode='LAD' and u.tanggal like '${bulan}%'`));
    const rp = (n) => `Rp${n.toLocaleString("id-ID")}`, des = jumlah("2026-12"), nov = jumlah("2026-11");
    expect("this month's pay is the database's, against November", await txt(p, "section:has(#h-uang) .kbig"), `${rp(des)} ${rp(nov - des)} lebih sedikit dari November`);
    expect("by week", (await all(p, "section:has(#h-uang) .bars li"))[0], `Minggu 1 ${rp(des)}`);
    expect("the feedback is the database's", await txt(p, "section:has(#h-umpan) .kbig .small"), new RegExp(`^${sql("select count(*) from umpan_balik u join asisten a on a.nim=u.asisten_nim where a.kode='LAD'")} tanggapan, anonim`));
    const teks = new Set([await txt(p, ".kquote blockquote")]); // the rig repeats some comments word for word
    for (let i = 0; i < 6; i++) { await click(p, ".kquote .linkbtn"); teks.add(await txt(p, ".kquote blockquote")); }
    expect("another comment on request", teks.size, 3);
    await close();
    ({ p, close } = await start("admin")); await sleep(600);
    expect("someone who doesn't teach: said, not blank", [await txt(p, "section:has(#h-minggu) p"), await txt(p, "section:has(#h-umpan) p")], ["Kamu tidak punya slot tetap minggu ini.", "Belum ada umpan balik untukmu."]);
    await close();
    ({ p, close } = await start("adsHadir", { before: (p) => Promise.all([p.route("**/api/session/bayar", (r) => r.abort()), p.route("**/api/session/feedback*", (r) => r.abort())]) }));
    expect("a part that fails says so, the day stays", [await p.locator(".kslot").count(), await txt(p, "section:has(#h-uang) p"), await txt(p, "section:has(#h-umpan) p")], [4, "Pendapatan gagal dimuat. Coba Lagi", "Umpan balik gagal dimuat. Coba Lagi"]);
    await close();
  },

  // What the final review found (2026-12-22)
  async review() {
    fresh();
    const ubah = (over, more = {}) => (p) => p.route("**/api/session/beranda", async (r) => { const x = await r.fetch(), b = await x.json(); await r.fulfill({ response: x, json: { ...b, ...more, hariIni: b.hariIni.map((s) => (s.slot === 2 ? { ...s, ...over } : s)) } }); });
    clock("10:30"); sql(`insert into sesi (modul, slot, tanggal, mulai, status, jenis, durasi_menit, jumlah_kelompok) select modul, 2, '2026-12-01', '09:30', 'batal', 'reguler', 150, 5 from sesi where id=15`);
    let { p, close } = await start("adsHadir");
    expect("a cancelled slot is not promised again", [await txt(p, ".klaunch h2"), await txt(p, ".klaunch__say")], ["Slot 2 tidak akan mulai otomatis", "Sesi slot ini dibatalkan hari ini, jadi tidak mulai otomatis lagi. Kalau tetap ada kelas, mulai sendiri dari sini."]);
    expect("a late start says the length it gets", await txt(p, ".kstart .acts .small"), /^Modul 3 · Reguler · 11\d menit, sampai 12:25$/);
    await click(p, ".kstart .btn", { hasText: "Mulai Sekarang" });
    await until(() => p.locator("dialog[open] input").count()); await p.locator("dialog[open] input").fill("PC Server sedang diganti hari ini"); await click(p, "dialog[open] .btn", { hasText: "Mulai Tetap" });
    expect("and it does start by hand", await until(() => sql("select count(*) from sesi where status='berjalan' and slot=2 and durasi_menit between 110 and 115")), "1");
    await close();
    fresh(); clock("09:16");
    ({ p, close } = await start("admin", { before: ubah({ asisten: ["", "", "", "", ""], ganti: {} }) }));
    await click(p, ".kslot[data-slot='2']");
    expect("a slot nobody holds yet still starts, and says so", [await txt(p, ".klaunch h2"), await txt(p, ".klaunch__by"), await txt(p, ".kslot[data-slot='2'] .kslot__who")], ["Slot 2 mulai otomatis pukul 09:25", "Asisten Belum ada asisten", "Belum ada asisten"]);
    await close();
    ({ p, close } = await start("admin", { before: ubah({ status: "segera" }) }));
    await click(p, ".kslot[data-slot='2']");
    expect("a slot not opened yet: the full right may start it", await acts(p), ["Mulai Sekarang", "Ubah", "Praktikum Susulan"]);
    await close();
    ({ p, close } = await start("adsHadir", { before: ubah({ otomatis: { menit: 550, tolak: null } }) }));
    expect("a late lab clock is not waited for", await txt(p, ".klaunch__say"), "Waktu mulai otomatis sudah lewat, tapi sesinya belum mulai. Mulai sendiri dari sini.");
    await close();
    ({ p, close } = await start("adsHadir", { before: ubah({}, { kelompokDari: { 15: 5 }, mingguSaya: [{ hari: 3, slot: 1, kelas: "reguler", kelompok: [], kursi: [], ganti: true, status: "aktif" }, { hari: 4, slot: 1, kelas: "reguler", kelompok: [2], kursi: [], status: "libur" }], belumKirim: [{ sesiId: 15, modul: 3, tanggal: "2026-12-01", slot: null, kelompok: [{ nomor: 7, id: 1 }] }] }) }));
    expect("a parallel session's group by its own number", (await all(p, ".kwait .task__t")).some((x) => /Kelompok 2\b/.test(x)), true);
    expect("a volunteer without a group, and a holiday", await all(p, ".kweek li"), ["Rabu 06:30 Sukarela, tanpa kelompok", "Kamis 06:30 Libur Kelompok 2"]);
    await close();
    fresh(); clock("14:00");
    ({ p, close } = await start("admin")); await click(p, ".ph .btn", { hasText: "Praktikum Susulan" }); await until(() => p.locator("dialog[open]").count());
    await p.locator("dialog[open] label", { hasText: "Susulan baru" }).click(); await sleep(200);
    expect("a new makeup is never in the past by itself", await p.locator("dialog[open] input[type=date]").inputValue(), "2026-12-02");
    await p.locator("dialog[open] input[type=date]").fill("2026-12-01"); await sleep(200);
    expect("and a passed time says what happens", (await txt(p, "dialog[open] .kopt > .small")).includes("Jam ini sudah lewat"), true);
    await close();
  },
};

const mau = process.argv.slice(2);
for (const [k, f] of Object.entries(scenarios)) if (!mau.length || mau.includes(k)) { console.log(`-- ${k}`); await f().catch((e) => { failures.push(`${k}: ${e.message.split("\n")[0]}`); console.log(`FAIL ${k}: ${e.message.split("\n")[0]}`); }); }
expect("no page errors", errors, []);
await closeBrowser();
console.log(failures.length ? `\n${failures.length} FAILED:\n- ${failures.join("\n- ")}` : "\nall ok");
process.exit(failures.length ? 1 : 0);
