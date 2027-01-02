// Phase 2, page 04b: the Konsol room of a running session (mockup 04 checks, rewritten against /session).
// Plan: docs/superpowers/plans/2026-12-22-v2-phase2-konsol-room.md. On instance 1:
//   rig/rig -i 1 restore rich && rig/rig -i 1 session 2 2026-12-01   (demo session 19, Modul 1; LAD holds group 3)
//   cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/konsol-room.mjs
// It writes its own answers, telemetry and attendance for session 19 and marks two of its students not signed in; it never
// ends the session, so it runs again as is.
import { failures, expect, sleep, S, SOAL, LABEL, ok, at, answers, sent, start, txt, all, n, mode, pressed, click, lens, desk, wide, says, done } from "./konsol-kit.mjs";
import { open } from "../../lib.mjs";

/** 1440: what the desks say, the lenses, the comparison, opening a group */
async function desktop() {
  const { page: p, close } = await start("adsHadir", { w: 1440, h: 900 });
  expect("Semua: each desk says its most urgent thing", await says(p), [
    ["Salah di Blank P4, 3 kali", "warn"], ["Papan berhenti sejak 09:59", "warn"], ["Semua blank benar", "ok"],
    ["Papan belum pernah mengirim", ""], ["Tertinggal, asisten belum hadir", "warn"]]);
  expect("the desks name their assistants, mine says so", await all(p, ".desk__as"), ["NAS", "EAR", "LAD · kamu", "GAC", "MAE"]);
  expect("a warned desk is framed whole", await p.$eval('.desk[data-tone="warn"] .desk__open', (e) => { const c = getComputedStyle(e); return new Set(["Top", "Right", "Bottom", "Left"].map((s) => c[`border${s}Color`] + c[`border${s}Width`])).size; }).catch(() => 0), 1);
  expect("nobody's group is open at first", [await mode(p), await pressed(p)], ["todo", []]);
  expect("the band and the room run edge to edge, on one left line", await p.evaluate(() => [Math.round(document.querySelector(".hero").getBoundingClientRect().x), document.querySelector(".hero__id").getBoundingClientRect().x === document.querySelector(".room").getBoundingClientRect().x]), [0, true]);
  expect("the lens counts", await all(p, ".lensbar [role=tab] .n"), ["35/60", "2/5", "0/1", "18/20"]);
  expect("v1's counters, view tabs and rail are gone", [await n(p, ".kpis"), await n(p, ".console__modes"), await n(p, ".rail__list, .rrow")], [0, 0, 0]);
  expect("the room starts near the band", await p.evaluate(() => { const a = document.querySelector(".hero")?.getBoundingClientRect().bottom, b = document.querySelector(".v2 .room")?.getBoundingClientRect().top; return b - a >= 0 && b - a < 300; }), true);
  await lens(p, "Blank");
  expect("Blank: each desk's blanks", await says(p), [["9/12 benar, P4 salah 3 kali", "warn"], ["8/12 benar, P4 salah 4 kali", "warn"], ["12/12 benar", "ok"], ["4/12 benar, C5 salah 2 kali", ""], ["2/12 benar", "warn"]]);
  expect("Blank: a cell per blank", await p.$$eval(".desk", (x) => x.map((d) => d.querySelectorAll(".bcell").length)), [12, 12, 12, 12, 12]);
  expect("one head per blank, hot where two groups are wrong", [await all(p, ".bh b"), await all(p, ".bh.hot b"), await txt(p, ".bh.hot span")], [LABEL, ["P4"], "1/5"]);
  // the comparison
  await click(p, ".bh.hot");
  expect("a head opens that blank across the groups", [await mode(p), await p.$$eval('.bh[aria-pressed="true"]', (x) => x.length), await all(p, ".xb .blk li .badge")], ["blank", 1, ["Salah 3 kali", "Salah 4 kali", "Benar", "Kosong", "Kosong"]]);
  expect("its head: the file, the line and the counts", await txt(p, ".xb__head + .small"), "File modul1_ble_peripheral.ino, baris 153 · 1/5 benar, 2 salah");
  expect("each row shows the line with the group's answer", await p.$$eval(".xb .blk code mark", (x) => x.map((e) => [e.textContent, e.className])), [["salah_1", "no"], ["salah_2", "no"], ["isi_benar", ""], ["________", ""], ["________", ""]]);
  expect("who answered and when", (await txt(p, ".xb .blk li .blk__who"))?.includes("09:49"), true);
  expect("the key is hidden until asked for", [await n(p, ".xb .key"), await n(p, ".kwarn")], [0, 0]);
  await click(p, ".bheads .switch");
  expect("Tampilkan Kunci shows it with the projector warning", [/^Kunci: \S+/.test((await txt(p, ".xb .key")) ?? ""), await txt(p, ".kwarn")], [true, "Kunci tampil hanya di layarmu. Matikan sebelum menyambung ke proyektor."]);
  await click(p, ".bheads .switch");
  await click(p, ".xb__foot button");
  expect("Umumkan Petunjuk opens Umumkan with the blank named", await p.$eval("dialog[open] textarea", (e) => e.value).catch(() => null), "Blank P4: ");
  await p.keyboard.press("Escape"); await sleep(350);
  expect("Esc closes the dialog, not the comparison", [await n(p, "dialog[open]"), await mode(p)], [0, "blank"]);
  const box = () => p.$eval("dialog[open] textarea", (e) => e.value).catch(() => null);
  const leave = async () => { await p.keyboard.press("Escape"); await sleep(350); };
  await click(p, ".hero button", { hasText: "Umumkan" });
  const plain = await box();
  await p.locator("dialog[open] textarea").fill("Istirahat 5 menit").catch(() => {});
  await leave();
  await click(p, ".xb__foot button");
  expect("a hint left unsent does not come back, what I typed does", [plain, await box()], ["", "Istirahat 5 menit"]);
  await p.locator("dialog[open] textarea").fill("").catch(() => {});
  await leave();
  await click(p, ".xb .blk button", { hasText: "Buka Kelompok 2" });
  expect("Buka Kelompok opens it on Blank", [await mode(p), await pressed(p), await n(p, ".side .blankp, .side .bl, .side [data-soal]") > 0 || (await txt(p, ".side"))?.includes("Kelompok 2")], ["group", ["2"], true]);
  await click(p, ".bh", { hasText: "C5" });
  await click(p, ".xb__head button");
  expect("closing a comparison returns to the open group", [await mode(p), await pressed(p)], ["group", ["2"]]);
  await click(p, ".bh", { hasText: "C5" });
  expect("one group wrong: no announcement offered", await n(p, ".xb__foot"), 0);
  await lens(p, "Data");
  expect("leaving Blank closes the comparison", await mode(p), "group");
  await p.keyboard.press("Escape"); await sleep(350);
  expect("Esc closes the group and focus is back on its desk", [await mode(p), await p.evaluate(() => document.activeElement?.dataset.g)], ["todo", "2"]);
  expect("Data: sending, stopped or never", await says(p), [["Mengirim, delay 180 ms", "ok"], ["Berhenti sejak 09:59", "warn"], ["Mengirim, delay 210 ms", "ok"], ["Belum pernah mengirim", ""], ["Belum pernah mengirim", ""]]);
  expect("Data: when each last sent", await all(p, ".desk__pulse"), ["pesan terakhir 10:06:58", "pesan terakhir 09:59:41", "pesan terakhir 10:06:59", "belum ada pesan", "belum ada pesan"]);
  await lens(p, "Nilai");
  expect("Nilai: what is filled and whose it is", (await says(p)).map(([s]) => s.replace(/^\d+\/32 terisi, /, "")), ["diisi NAS", "diisi EAR", "belum dikirim", "diisi GAC", "diisi MAE"]);
  await click(p, ".room button", { hasText: "Tabel Nilai" });
  expect("Tabel Nilai opens the whole table with its buttons", [await n(p, "dialog[open].dlg--sheet table.tbl"), (await all(p, "dialog[open] .dlg__head button")).slice(0, 2)], [1, ["Cara Kerjanya", "Unduh XLSX"]]);
  await p.keyboard.press("Escape"); await sleep(350);
  await lens(p, "Anggota");
  expect("Anggota: who is missing", await says(p), [["3/4 masuk, Cahya belum", "warn"], ["4/4 masuk", ""], ["4/4 masuk", ""], ["3/4 masuk, Olla belum", "warn"], ["4/4 masuk", ""]]);
  await lens(p, "Semua");
  // opening
  await desk(p, 2);
  expect("a desk opens its group on what it says", [await mode(p), await pressed(p), await p.$eval('.side [aria-checked="true"], .side [data-state="on"], .side [aria-pressed="true"], .side [aria-selected="true"]', (e) => e.innerText.trim()).catch(() => null)], ["group", ["2"], "Data"]);
  expect("the open group is wide, the desks keep two columns", await p.evaluate(() => [document.querySelector(".side").getBoundingClientRect().width >= 680, new Set([...document.querySelectorAll(".desk")].map((d) => Math.round(d.getBoundingClientRect().x))).size]), [true, 2]);
  await desk(p, 2);
  expect("pressing it again closes it", [await mode(p), await pressed(p)], ["todo", []]);
  await p.keyboard.press("3"); await sleep(350);
  expect("key 3 opens group 3", await pressed(p), ["3"]);
  expect("the address names it", await p.evaluate(() => location.hash), "#k3");
  await click(p, ".side__close");
  expect("the close button closes it", await mode(p), "todo");
  await click(p, ".room__mine");
  expect("Hanya kelompokku leaves mine", await all(p, ".desk .grp b"), ["Kelompok 3"]);
  await click(p, ".room__mine");
  await p.locator('.lensbar [aria-selected="true"]').focus().catch(() => {});
  await p.keyboard.press("ArrowRight"); await sleep(200);
  expect("arrows move the lens, one Tab stop", [await p.$eval('.lensbar [aria-selected="true"]', (e) => e.innerText.split("\n")[0].trim()).catch(() => null), await p.$$eval('.lensbar [tabindex="0"]', (x) => x.length)], ["Blank", 1]);
  await click(p, ".hero button", { hasText: "Lainnya" });
  await click(p, ".mrow", { hasText: "Persiapan" });
  await p.waitForSelector(".ptabs6").catch(() => {});
  expect("Lainnya, Persiapan opens the page", await p.evaluate(() => location.pathname), "/preparation");
  await close();
}

/** 390: one column, the group and the comparison as sheets */
async function phone() {
  const { page: p, close } = await start("adsHadir", { w: 390, h: 844 });
  expect("390: one column, nothing sideways", [await p.evaluate(() => new Set([...document.querySelectorAll(".desk")].map((d) => Math.round(d.getBoundingClientRect().x))).size), await wide(p)], [1, 0]);
  await desk(p, 2);
  // 390 less the page's scrollbar
  expect("390: the group is a sheet that scrolls", await p.$eval(".side", (e) => { const r = e.getBoundingClientRect(); return [getComputedStyle(e).position, Math.round(r.x), r.width >= 375, Math.round(r.height), getComputedStyle(e).overflowY]; }).catch(() => null), ["fixed", 0, true, 844, "auto"]);
  expect("390: focus is on its close button", await p.evaluate(() => document.activeElement?.classList.contains("side__close")), true);
  await click(p, ".side__close");
  expect("390: closing returns to the desk", [await mode(p), await p.evaluate(() => document.activeElement?.dataset.g)], ["todo", "2"]);
  await lens(p, "Blank");
  await click(p, ".bh.hot");
  expect("390: the comparison is a sheet too, nothing sideways", [await p.$eval(".side", (e) => Math.round(e.getBoundingClientRect().x)), await wide(p)], [0, 0]);
  await close();
  const m = await start("adsHadir", { w: 800, h: 900 });
  await desk(m.page, 1);
  await m.page.mouse.click(20, 500); await sleep(350);
  expect("800: the scrim closes the sheet", await mode(m.page), "todo");
  await m.close();
}

/** Links, and an assistant off the slot */
async function links() {
  const names = async (hash) => { const s = await start("adsHadir", { w: 1440, h: 900, hash, wait: ".v2 .desk" }); if (hash === "#table") await s.page.waitForSelector("dialog[open] table.tbl", { timeout: 6000 }).catch(() => {}); const r = await s.page.evaluate(() => [document.querySelector(".room")?.dataset.lens ?? null, document.querySelector(".side")?.dataset.mode ?? null, document.querySelector('.desk__open[aria-pressed="true"]')?.dataset.g ?? null, document.querySelectorAll("dialog[open] table.tbl").length]); await s.close(); return r; };
  const [k, m, t] = await Promise.all([names("#k5"), names("#matrix"), names("#table")]);
  expect("#k5, #matrix and #table still lead somewhere", [k, m, t], [["semua", "group", "5", 0], ["blank", "todo", null, 0], ["semua", "todo", null, 1]]);
  for (const [hash, to] of [["#prep", "/preparation"], ["#persiapan", "/preparation"], ["#persiapan=akses", "/preparation#akses"]]) {
    const s = await start("adsHadir", { w: 1440, h: 900, hash, wait: ".ptabs6" });
    expect(`${hash} opens Persiapan`, await s.page.evaluate(() => location.pathname + location.hash), to);
    await s.close();
  }
  { // the answers whose jobs were on v1's live preparation
    const s = await start("adsHadir", { w: 1440, h: 900 });
    for (const [q, title, act, want] of [["wrong", "Praktikan di kelompok yang salah", "Lihat Anggota", "anggota"], ["absent", "Hadir tapi tercatat tidak hadir", "Lihat Anggota", "anggota"], ["leaving", "Asisten harus pergi", "Buka Absensi", "absensi"]]) {
      await click(s.page, ".hero button", { hasText: "Ada Masalah?" });
      const row = s.page.locator(".guide-q", { hasText: title });
      if ((await row.getAttribute("aria-expanded")) !== "true") await row.click();
      await click(s.page, ".guide__acts .btn", { hasText: act });
      expect(`Ada Masalah, ${q}: where it is done`, want === "anggota" ? [await s.page.$eval(".room", (e) => e.dataset.lens), await n(s.page, "dialog[open]")] : [await n(s.page, "dialog[open]")], want === "anggota" ? ["anggota", 0] : [1]);
      if (want === "anggota") await lens(s.page, "Semua");
    }
    await s.close();
  }
  const { page: p, close } = await start("asisten", { w: 1440, h: 900 });
  await lens(p, "Blank");
  await click(p, ".bh.hot");
  expect("off the slot: the comparison without Umumkan", [await mode(p), await n(p, ".xb .blk li"), await n(p, ".xb__foot button")], ["blank", 5, 0]);
  await close();
}

/** Rooms the demo session does not have, answered through the report */
async function odd() {
  const report = (change) => (p) => p.route("**/api/session/laporan*", async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, json: change(await x.json()) }); });
  const empty = async () => {
    const { page: p, close } = await start("adsHadir", { w: 1440, h: 900, wait: ".room__empty" }, report((d) => ({ ...d, kelompok: [] })));
    expect("an empty class says so and how to fill it", [await txt(p, ".room__empty b"), await all(p, ".room__empty button"), await n(p, ".desk"), await n(p, ".lensbar")], ["Belum ada praktikan di kelas ini", ["Tambah Praktikan", "Buka Persiapan"], 0, 0]);
    await close();
  };
  const parallel = async () => {
    const { page: p, close } = await start("adsHadir", { w: 1440, h: 900 }, async (q) => {
      await report((d) => ({ ...d, kelompok: d.kelompok.map((g) => ({ ...g, nomor: g.nomor + 5, id: g.id + 80, klp: g.nomor === 1 ? ["12", "15"] : [] })), pemilik: Object.fromEntries(Object.entries(d.pemilik).map(([k, v]) => [Number(k) + 80, v])) }))(q);
      await q.route("**/api/session/current*", async (r) => { const x = await r.fetch(); const d = await x.json(); if (d.sesi) d.sesi.kelompokDari = 5; await r.fulfill({ response: x, json: d }); });
    });
    expect("groups stored from 6 read 1 to 5", await all(p, ".desk .grp b"), [1, 2, 3, 4, 5].map((g) => `Kelompok ${g}`));
    expect("and wear those colours", await p.$$eval(".desk", (x) => x.map((d) => d.style.getPropertyValue("--g"))), [1, 2, 3, 4, 5].map((g) => `var(--group-${g})`));
    expect("the KLP badge and what it means", [await all(p, ".desk .badge"), await txt(p, ".plan__klp")], [["KLP 12 · 15"], "KLP = kelompok praktikan di SeeLabs."]);
    await lens(p, "Blank");
    expect("the blanks keep their own numbers", await all(p, ".bh b"), LABEL);
    await p.keyboard.press("4"); await sleep(400);
    expect("key 4 opens the session's own Kelompok 4", [await pressed(p), await p.evaluate(() => location.hash)], [["84"], "#k4"]);
    await close();
  };
  const offline = async () => {
    const { page: p, close } = await start("adsHadir", { w: 1440, h: 900 });
    await p.route("**/api/**", (r) => r.abort());
    for (let i = 0; i < 24 && !(await n(p, ".room__stale")); i++) { await p.evaluate(() => { window.dispatchEvent(new Event("online")); document.dispatchEvent(new Event("visibilitychange")); }); await click(p, ".band .btn").catch(() => {}); failures.splice(failures.findIndex((f) => f.startsWith("click .band")), failures.some((f) => f.startsWith("click .band")) ? 1 : 0); await sleep(500); }
    expect("offline: the room says how old it is", /^Keadaan meja per \d\d:\d\d, menunggu sambungan\.$/.test((await txt(p, ".room__stale")) ?? ""), true);
    expect("offline: the desks are dashed", await p.$eval(".desk__open", (e) => getComputedStyle(e).borderTopStyle).catch(() => null), "dashed");
    await p.evaluate(() => { const real = Date.now.bind(Date); Date.now = () => real() + 4 * 60_000; });
    await sleep(16_000); // the page's clock ticks every 15 s
    await lens(p, "Data");
    expect("offline for 4 minutes: no board is said to have stopped", (await says(p)).map(([s]) => s).slice(0, 3), ["Mengirim, delay 180 ms", "Berhenti sejak 09:59", "Mengirim, delay 210 ms"]);
    await close();
  };
  const late = async () => {
    const { page: p, close } = await start("adsHadir", { w: 1440, h: 900 }, (q) => q.route("**/api/session/hadir*", async (r) => {
      const x = await r.fetch(), d = await x.json();
      d.hadir?.baris?.forEach((b) => { if (!b.hadirPada) b.status = "berjalan"; });
      await r.fulfill({ response: x, json: d });
    }));
    expect("an assistant still within the lateness window is not called absent", (await says(p))[4], ["Tertinggal, 2/12 blank benar", "warn"]);
    await close();
  };
  // Two sessions at once: 20 is session 19 again with every blank right.
  const change = async () => {
    const { page: p, close } = await start("adsHadir", { w: 1440, h: 900 }, (q) => q.route(/\/api\/(session\/|modul\/matriks)/, async (r) => {
      const { "x-sesi": pick, ...headers } = r.request().headers();
      const x = await r.fetch({ headers }), url = r.request().url();
      if (!/current|matriks/.test(url)) return r.fulfill({ response: x });
      const d = await x.json();
      if (url.includes("current")) { d.berjalan = [d.berjalan[0], { ...d.berjalan[0], id: 20 }]; if (pick === "20") d.sesi.id = 20; }
      else if (pick === "20") for (const g of [1, 2, 3, 4, 5]) d.sel[g] = Object.fromEntries(SOAL.map((s) => [s, { ...d.sel[3][s], benar: true }]));
      await r.fulfill({ response: x, json: d });
    }));
    await lens(p, "Blank");
    const before = (await all(p, ".bh span"))[11];
    await click(p, '.sesis [aria-pressed="false"]');
    await sleep(2500);
    expect("another session brings its own answers at once", [before, new Set(await all(p, ".bh span")).size, (await all(p, ".bh span"))[11]], ["1/5", 1, "5/5"]);
    await close();
  };
  const gone = async () => {
    let drop = false;
    const { page: p, close } = await start("adsHadir", { w: 800, h: 900 }, report((d) => (drop ? { ...d, kelompok: d.kelompok.filter((g) => g.id !== 1) } : d)));
    await desk(p, 1);
    const open = await n(p, ".scrim");
    drop = true; await p.evaluate(() => void window.dispatchEvent(new Event("online"))); // a faked change sends no live update
    await p.waitForFunction(() => !document.querySelector('.desk__open[data-g="1"]'), null, { timeout: 30000 }).catch(() => {});
    expect("a group that leaves the room takes its sheet and the dimming with it", [open, await n(p, ".desk"), await mode(p), await n(p, ".scrim")], [1, 4, "todo", 0]);
    await close();
  };
  const keys = async () => {
    const { page: p, close } = await start("adsHadir", { w: 1440, h: 900 }, (q) => q.route("**/api/modul/matriks*", async (r) => {
      const x = await r.fetch(), d = await x.json();
      for (const g of [1, 2, 3]) if (d.sel[g]?.[SOAL[9]]) d.sel[g][SOAL[9]].kunci = `/grup${g}`;
      await r.fulfill({ response: x, json: d });
    }));
    await lens(p, "Blank");
    await click(p, ".bh.hot");
    await click(p, ".bheads .switch");
    expect("a blank with a key per group shows each group its own", [await n(p, ".xb > .key"), await p.$$eval(".xb .blk li", (x) => x.map((e) => e.querySelector(".key")?.innerText.trim() ?? null))], [0, ["Kunci: /grup1", "Kunci: /grup2", "Kunci: /grup3", null, null]]);
    await close();
  };
  await Promise.all([empty(), parallel(), offline()]);
  await Promise.all([late(), change(), gone(), keys()]);
}

await Promise.all([desktop(), phone()]);
await Promise.all([links(), odd()]);
await done();
