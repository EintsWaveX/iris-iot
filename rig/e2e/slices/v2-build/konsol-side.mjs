// Phase 2, page 04c: the Konsol's right side (mockup 04): Untuk Dikerjakan, Riwayat Kelas, a group's page, the SeeLabs sheet.
// Plan: docs/superpowers/plans/2026-12-22-v2-phase2-konsol-side.md. On instance 1:
//   rig/rig -i 1 restore rich && rig/rig -i 1 session 2 2026-12-01   (demo session 19, Modul 1; LAD holds group 3)
//   cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/konsol-side.mjs
// It puts session 19's scores, pairings, notes and sign-ins back before it starts and never ends the session, so it runs again as is.
import { expect, failures, rig, sleep, S, SOAL, at, start, txt, all, n, mode, pressed, click, lens, desk, wide, done } from "./konsol-kit.mjs";

/** What was changed straight in the database: the page asks again at once, as after a lost connection. */
const bangun = (p) => p.evaluate(() => void window.dispatchEvent(new Event("online")));
const sql = (q) => rig("psql", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-c", q).trim();
const ASIS = { 1: "999000000021", 2: "999000000022", 3: "999000000023", 4: "999000000024", 5: "999000000025" };
const LAD = ASIS[3];
const mirror = [["09:58:50", "MQTT terhubung"], ["09:59:42", "OSError: -2"], ["09:59:50", "menyambung ke WiFi..."]]
  .map(([t, x]) => { const [h, m, s] = t.split(":").map(Number); return `(${S},2,'pc','${x}',${((h * 60 + m) * 60 + s) * 1000},'${at(t)}')`; });
sql(`
  delete from nilai where sesi_id=${S} and komponen<>'TP'; delete from nilai_absen where sesi_id=${S}; delete from nilai_kirim where sesi_id=${S};
  delete from seelabs_baca where sesi_id=${S}; delete from sesi_kejadian where sesi_id=${S} and jenis in ('pasangan','pindah');
  delete from sesi_asisten where sesi_id=${S};
  insert into sesi_asisten (sesi_id,kelompok_id,asisten_nim) values ${Object.entries(ASIS).map(([g, a]) => `(${S},${g},'${a}')`).join(",")};
  update sesi_kelompok set catatan=null where sesi_id=${S};
  update anggota set kelompok_id=4 where nim='999100000075'; update sesi_anggota set kelompok_nomor=4 where sesi_id=${S} and nim='999100000075';
  delete from serial_cermin where sesi_id=${S}; insert into serial_cermin (sesi_id,kelompok_nomor,sumber,teks,t,dibuat_pada) values ${mirror.join(",")};
  delete from percobaan_masuk where sesi_id=${S} and (jenis in ('kode','buka') or ip like 'manual:%');
  insert into percobaan_masuk (pada,nim,ip,jenis,berhasil,sesi_id) select timestamptz '${at("10:06:50")}','999100000063','10.0.0.9','kode',false,${S} from generate_series(1,12);`);

const task = (p, text) => p.locator(".todo .task", { hasText: text }).first();
const titles = (p) => all(p, ".todo .tasks:not(.tasks--done) .task__t");
const part = (p, name) => click(p, ".gp__tabs [role=tab]", { hasText: name });
const lead = (p) => txt(p, ".gp .lead");
const gone = async (p, sel, ms = 4000) => { for (let i = 0; i < ms / 200 && (await n(p, sel)); i++) await sleep(200); return (await n(p, sel)) === 0; };
const until = async (f, want, ms = 6000) => { let v; for (let i = 0; i < ms / 250; i++) { v = await f(); if (JSON.stringify(v) === JSON.stringify(want)) break; await sleep(250); } return v; };
const cell = (p, g, who, c) => p.locator(`.ntab:not(.ntab--bulk) tr[data-g="${g}"]`, { has: p.locator(`th[title^="${who}"]`) }).locator(`input.cell[data-part="${c}"]`);
const bulk = (p, c) => p.locator(`.ntab--bulk input.cell[data-part="${c}"]`);
const focused = (p) => p.evaluate(() => document.activeElement?.innerText || document.activeElement?.getAttribute("aria-label") || document.activeElement?.tagName);
const D1920 = { w: 1920, h: 1080 }; // the owner's screen

/** Untuk Dikerjakan: what is listed, Beres, Nanti, and what each action opens */
async function todo() {
  const { page: p, close } = await start("adsHadir", D1920);
  expect("the open work, what spans the class first", await titles(p), ["Blank P4 salah di Kelompok 1 dan 2", "Kelompok 5 belum ada asisten", "Cahya (Kelompok 1) belum masuk", "Olla (Kelompok 4) belum masuk"]);
  expect("it counts them, under Kelas alone while none is mine", [await txt(p, ".todo__head .small"), await all(p, ".todo__sec")], ["4 terbuka", ["Kelas"]]);
  expect("a blank task says what they entered", await txt(p, ".todo .task:first-child .small"), "Yang masuk salah_1");
  await task(p, "Blank P4").locator("[data-beres]").click(); await sleep(300);
  expect("Beres moves it to Sudah Beres and the focus to the next", [(await titles(p)).length, await txt(p, ".todo__foot .btn"), await focused(p)], [3, "Sudah Beres 1", "Beres: Kelompok 5 belum ada asisten"]);
  await task(p, "Cahya").getByRole("button", { name: /^Nanti/ }).click(); await sleep(300);
  expect("Nanti puts it off, one quiet line with its time", [await txt(p, ".todo__head .small"), await txt(p, ".task.is-later .task__b")], ["2 terbuka", "Cahya (Kelompok 1) belum masuk Muncul lagi 10:17"]);
  await p.reload(); await p.waitForSelector(".todo .task"); await sleep(900);
  expect("both survive a reload", [await txt(p, ".todo__head .small"), await txt(p, ".todo__foot .btn"), await n(p, ".task.is-later")], ["2 terbuka", "Sudah Beres 1", 1]);
  await click(p, ".todo__foot .btn", { hasText: "Sudah Beres" });
  expect("Sudah Beres says when", (await txt(p, ".tasks--done .task"))?.replace(/\d\d:\d\d/, "JAM"), "Blank P4 salah di Kelompok 1 dan 2 Beres JAM");
  await task(p, "Kelompok 5").getByRole("button", { name: "Absensi Asisten" }).click(); await sleep(400);
  expect("Absensi Asisten opens it", await txt(p, "dialog[open] h2"), "Absensi Asisten");
  await p.keyboard.press("Escape"); await sleep(300);
  await click(p, ".todo__foot .btn", { hasText: "Riwayat Kelas" });
  expect("Riwayat Kelas opens from the right, newest first", [await txt(p, "dialog[open] h2"), await p.$$eval("dialog[open] .log time", (x) => { const t = x.map((e) => e.innerText); return t.length > 5 && t.every((v, i) => !i || t[i - 1] >= v); }).catch(() => false)], ["Riwayat Kelas", true]);
  await click(p, 'dialog[open] .seg button[aria-label="Kelompok 2"]');
  expect("one group's story alone", await p.$$eval("dialog[open] .log li b", (x) => [...new Set(x.map((e) => e.innerText))]), ["Kelompok 2"]);
  expect("the log knows the board that stopped", (await all(p, "dialog[open] .log li")).some((x) => x.startsWith("09:59 Data Kelompok 2 papan berhenti mengirim")), true);
  await p.locator("dialog[open] .log li", { hasText: "berhenti" }).getByRole("button").click(); await sleep(400);
  expect("a row opens its group on the part it is about", [await mode(p), await pressed(p), await lead(p)], ["group", ["2"], "Papan berhenti mengirim sejak 09:59."]);
  await close();

  const u = await start("adsHadir", D1920);
  await task(u.page, "Blank P4").getByRole("button", { name: "Umumkan Petunjuk" }).click(); await sleep(400);
  expect("Umumkan Petunjuk opens Umumkan with the blank named", await u.page.$eval("dialog[open] textarea", (e) => e.value).catch(() => null), "Blank P4: ");
  await u.close();
  const { page: e, close: end } = await start("adsHadir", D1920, (q) => q.route("**/api/session/laporan*", async (r) => {
    const x = await r.fetch(), d = await x.json();
    for (const g of d.kelompok ?? []) for (const a of g.anggota) a.hadir = true;
    d.pemilik = Object.fromEntries(Object.entries(d.pemilik ?? {}).map(([k]) => [k, LAD]));
    await r.fulfill({ response: x, json: d });
  }).then(() => q.route("**/api/modul/matriks*", async (r) => { const x = await r.fetch(), d = await x.json(); for (const g of Object.values(d.sel)) for (const c of Object.values(g)) c.benar = true; await r.fulfill({ response: x, json: d }); })));
  expect("with nothing to do it says so", await txt(e, ".todo__none"), "Tidak ada yang perlu dikerjakan sekarang.");
  await end();
}

/** A group's page: who holds it, Blank, Data in its three states, the comparison */
async function group() {
  const { page: p, close } = await start("adsHadir", D1920);
  await desk(p, 1);
  expect("the page names the group, its assistant and its four parts", [await txt(p, ".gp h2"), (await txt(p, ".gp__head .small"))?.includes("Nadia"), (await all(p, ".gp__tabs [role=tab]")).map((x) => x.trim())], ["Kelompok 1", true, ["Blank", "Data", "Nilai", "Anggota"]]);
  expect("a part that needs someone carries the dot", await p.$$eval('.gp__tabs [data-tone="warn"]', (x) => x.map((e) => e.innerText.trim())), ["Blank", "Anggota"]);
  expect("v1's inspector is gone", await n(p, ".inspector, .side__v1"), 0);
  expect("Blank opens on what is not right", [await lead(p), await all(p, ".gp__bar .seg button"), await n(p, ".gp .blk li[data-soal]")], ["9/12 benar, P4 salah 3 kali", ["Semua 12", "Belum Benar 3", "Macet 1"], 3]);
  await click(p, ".gp__bar .seg button", { hasText: "Macet" });
  expect("a stuck blank: its label, tries, who, when, line and answer", /^P4 Salah 3 kali Aldi.* · 09:49 · baris \d+ .*salah_1/.test((await txt(p, ".gp .blk li[data-soal]")) ?? ""), true);
  expect("it links to the group's Code page at that blank", (await p.$eval(".gp .blk a", (a) => a.getAttribute("href")).catch(() => "")).replace(/^\/(id\/)?/, "/"), "/modules/1?lihat=1&step=code&blank=modul1_ble_peripheral.4");
  expect("no key until asked", await n(p, ".gp .key"), 0);
  await click(p, ".gp__bar .switch");
  expect("Kunci shows it, with the warning", [await n(p, ".gp .key"), await n(p, ".gp .kwarn")], [1, 1]);
  await click(p, ".gp__bar .switch");
  await click(p, ".gp__bar .seg button", { hasText: "Semua" }); // a long part, scrolled
  await p.$eval(".side", (e) => e.scrollTo(0, 9999)); await part(p, "Data"); 
  expect("a part starts at its top", await p.$eval(".side", (e) => e.scrollTop), 0);
  expect("a sending board: the sentence and the module's own value", [/^Papan mengirim\./.test(await lead(p)), await all(p, ".gp .figs dt"), await n(p, ".gp .cause")], [true, ["LED", "Delay", "Pesan hilang", "Pesan"], 0]);
  expect("another's board: no Tangkap, and why", [await n(p, ".gacts .btn--primary"), (await all(p, ".gp__body > .small")).at(-1)?.startsWith("Hanya melihat.")], [0, true]);
  expect("Buka Serial Monitor is a button that opens the sheet (live.mjs)", await p.locator(".gacts .btn", { hasText: "Buka Serial Monitor" }).getAttribute("aria-haspopup"), "dialog");
  await desk(p, 2); await part(p, "Data");
  expect("a stopped board says since when and the cause from its laptop", [await lead(p), await until(() => txt(p, ".gp .cause"), "Dari serial laptop kelompok 09:59 OSError: -2")], ["Papan berhenti mengirim sejak 09:59.", "Dari serial laptop kelompok 09:59 OSError: -2"]);
  await desk(p, 4); await part(p, "Data");
  expect("a board that never sent: no figures, no cause", [await lead(p), await n(p, ".gp .figs"), await n(p, ".gp .cause")], ["Papan belum pernah mengirim.", 0, 0]);
  await click(p, ".gacts .btn", { hasText: "Bandingkan" });
  const bars = () => all(p, "dialog[open] .bars li");
  const delay = await bars();
  await click(p, "dialog[open] .seg button", { hasText: "Blank Benar" });
  expect("Bandingkan: a bar per group, by measure", [delay.length, delay[0], (await bars())[2]], [5, "Kelompok 1 180 ms", "Kelompok 3 12/12"]);
  const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 4000 }).catch(() => null), click(p, "dialog[open] .btn", { hasText: "Unduh CSV" })]);
  expect("Unduh CSV", dl?.suggestedFilename(), "kelompok-blank-modul1.csv");
  await p.locator("dialog[open] .dlg__acts .btn", { hasText: "Tutup" }).click(); await sleep(300);
  expect("closing it gives the focus back", await focused(p), "Bandingkan Kelompok");
  await desk(p, 3); await part(p, "Data");
  expect("my own sending board: Tangkap 5 Data", [await txt(p, ".gp__head .small"), await txt(p, ".gacts .btn--primary")], ["Kamu yang memegang", "Tangkap 5 Data"]);
  // no live boards on the rig: the dialog itself is page 05's
  expect("Tangkap waits for data to reach the page, and says so", [await p.$eval(".gacts .btn--primary", (e) => e.disabled), await txt(p, ".gacts + .small")], [true, "Tangkap menyala begitu data papan sampai di halaman ini."]);
  await click(p, ".gp__acts .btn", { hasText: "Lihat Sebagai Kelompok" });
  expect("Lihat Sebagai Kelompok opens with this group picked", await p.$eval('dialog[open] input[type="radio"]:checked', (e) => e.closest("label").innerText.replace(/\s+/g, " ").includes("Kelompok 3")).catch(() => null), true);
  await p.keyboard.press("Escape"); await sleep(300);
  await click(p, ".side__close");
  await lens(p, "Blank"); await click(p, ".bh.hot"); await click(p, ".xb .blk li .btn"); await sleep(900);
  expect("a blank opened from the comparison is in view", await p.$eval(".gp .blk li[data-focus]", (e) => { const r = e.getBoundingClientRect(), s = e.closest(".side").getBoundingClientRect(); return [e.dataset.soal, r.top >= s.top && r.bottom <= s.bottom + 1]; }).catch(() => null), ["m1.modul1_ble_peripheral.4", true]);
  await click(p, ".side__close");
  await click(p, ".bh.hot"); await click(p, ".side__close");
  expect("closing a comparison gives the focus back to its blank", await p.evaluate(() => document.activeElement?.className.split(" ")[0]), "bh");
  await close();

  const f = await start("adsHadir", D1920, (q) => q.route("**/api/modul/matriks*", (r) => r.abort()));
  await lens(f.page, "Blank");
  expect("answers that fail to load are said, not hidden", await until(() => txt(f.page, ".room .kwarn"), "Jawaban kelompok belum termuat. Dicoba lagi sendiri."), "Jawaban kelompok belum termuat. Dicoba lagi sendiri.");
  await f.close();
}

/** Nilai in my group: typing, Isi Sekaligus, Hadir, Kirim Nilai; another's is read only */
async function scores() {
  const { page: p, close } = await start("adsHadir", D1920);
  await desk(p, 3); await part(p, "Nilai");
  const total = async () => Number((await lead(p))?.match(/\d+/)?.[0]);
  const mula = await total();
  expect("the lead counts the empty boxes", [await lead(p), mula === await p.$$eval(".ntab:not(.ntab--bulk) input.cell", (x) => x.filter((e) => !e.value).length)], [`Masih ${mula} kolom kosong.`, true]);
  expect("a row per student, first names, TP locked from grading", [await p.$$eval(".ntab:not(.ntab--bulk) tbody th", (x) => x.map((e) => e.firstChild.textContent)), await cell(p, 3, "Ivan", "TP").getAttribute("title")], [["Ivan", "Jihan", "Kevin", "Lutfi"], "Dari Penilaian TP, ubah di sana"]);
  expect("the table fits the side", await p.$eval(".gp .tscroll", (e) => e.scrollWidth - e.clientWidth), 0);
  expect("Kirim Nilai waits and says why", [await p.$eval(".nsend .btn--primary", (e) => e.getAttribute("aria-disabled")), await txt(p, "#nsend-why")], ["true", "Isi semua kotak atau matikan Hadir dulu."]);
  await cell(p, 3, "Ivan", "D1").focus(); await sleep(150);
  expect("the box in focus explains itself, over everything", [(await txt(p, ".cellpop"))?.startsWith("D1"), await p.$eval(".cellpop", (e) => { const r = e.getBoundingClientRect(); return [r.top + 4, r.bottom - 4].every((y) => e.contains(document.elementFromPoint(r.left + 20, y))); })], [true, true]);
  await p.keyboard.type("8"); await p.keyboard.press("Enter"); await sleep(500);
  expect("a digit types its level, Enter goes to the next student", [await cell(p, 3, "Ivan", "D1").inputValue(), await focused(p), await total()], ["80", "Jihan Sampel, D1", mula - 1]);
  expect("Isi Sekaligus is closed at first", [await p.$eval(".bulk__t", (e) => e.getAttribute("aria-expanded")), await n(p, ".bulk__body")], ["false", 0]);
  await p.locator('.ntab input[aria-label="Lutfi Sampel hadir"]').click(); await sleep(400);
  if (await n(p, "dialog[open]")) { expect("Hadir off asks before zeroing real scores", (await txt(p, "dialog[open] p"))?.includes("Lutfi"), true); await p.locator("dialog[open] .btn--primary").click(); await sleep(500); }
  expect("an absent student is marked and not typed in", [await until(async () => (await n(p, ".ntab tbody th .tag")), 1), await cell(p, 3, "Lutfi", "TA").getAttribute("readonly") !== null], [1, true]);
  await click(p, ".bulk__t");
  expect("it says whom it is for", await txt(p, ".bulk__acts .small"), "Untuk Ivan, Jihan, dan Kevin. Isi kolom yang sama untuk semua, misalnya TA.");
  await bulk(p, "TA").focus(); await p.keyboard.type("85");
  expect("it says what it will fill before it does", [await txt(p, ".bulk__acts .small"), await txt(p, ".bulk__acts .btn"), await p.$eval(".bulk__acts .btn", (e) => e.disabled)], ["Mengisi TA untuk Ivan, Jihan, dan Kevin. Yang Hadir-nya mati tidak ikut.", "Terapkan ke 3 Praktikan", false]);
  await p.keyboard.type("0"); await sleep(100);
  expect("a value over the maximum is not offered", [await p.$eval(".bulk__acts .btn", (e) => e.disabled), await n(p, ".gp .cell-note")], [true, 1]);
  await p.keyboard.press("Backspace"); await click(p, ".bulk__acts .btn"); await sleep(700);
  expect("Terapkan fills who is present, not who is absent", [await txt(p, ".bulk__acts .small"), await Promise.all(["Ivan", "Jihan", "Kevin", "Lutfi"].map((w) => cell(p, 3, w, "TA").inputValue()))], ["Terisi: TA untuk Ivan, Jihan, dan Kevin.", ["85", "85", "85", "0"]]);
  expect("the bulk TP is locked: it is graded elsewhere", await bulk(p, "TP").getAttribute("readonly") !== null, true);
  for (const [c, k] of [["D1", "8"], ["D2", "9"], ["D3", "8"], ["D4", "8"], ["L1", "80"], ["L2", "8"]]) { await bulk(p, c).focus(); await p.keyboard.type(k); }
  await click(p, ".bulk__acts .btn"); await sleep(1500);
  expect("a full group may be sent", [await lead(p), await p.$eval(".nsend .btn--primary", (e) => e.getAttribute("aria-disabled")), await txt(p, "#nsend-why")], ["Semua terisi. Kirim setelah praktik selesai.", null, "Setelah dikirim, nilai terkunci untuk praktikan."]);
  await click(p, ".nsend .btn--primary"); await sleep(1500);
  expect("Kirim Nilai says when, and the button is gone", [/^Terkirim \d\d:\d\d\. Praktikan bisa melihat nilainya\.$/.test(await until(async () => await lead(p), "", 1500)), await n(p, ".nsend .btn--primary")], [true, 0]);
  await desk(p, 1); await part(p, "Nilai");
  expect("another's group is read only, with who may", [(await lead(p))?.startsWith("Diisi Nadia Anggota ASO"), (await lead(p))?.endsWith("Kamu hanya melihat."), await p.$$eval(".ntab input.cell", (x) => x.every((e) => e.readOnly)), await n(p, ".bulk, .nsend"), (await all(p, ".gp__body .gv > .small")).at(-1)], [true, true, true, 0, "Hanya NAS yang bisa mengisi dan mengirim nilai kelompok ini."]);
  await close();
}

/** Who holds a group: free, absent, Ganti Asisten; then the borrowed account and the SeeLabs sheet */
async function pairing() {
  const free = await start("adsHadir", D1920, (q) => q.route("**/api/session/laporan*", async (r) => { const x = await r.fetch(), d = await x.json(); if (d.pemilik) delete d.pemilik["4"]; await r.fulfill({ response: x, json: d }); }));
  await desk(free.page, 4);
  expect("a free group offers Pegang Kelompok Ini, not Ganti Asisten", [await txt(free.page, ".gp__head .small"), await all(free.page, ".gp__acts .btn")], ["Belum ada yang memegang", ["Lihat Sebagai Kelompok", "Pegang Kelompok Ini"]]);
  await free.close();

  const { page: p, close } = await start("adsHadir", D1920);
  await desk(p, 5);
  expect("an absent assistant's group can be taken over", await all(p, ".gp__acts .btn"), ["Lihat Sebagai Kelompok", "Ganti Asisten", "Ambil Alih Kelompok Ini"]);
  await click(p, ".gp__acts .btn--primary"); await sleep(900);
  expect("Ambil Alih says it is recorded, and I hold it", [/^Kelompok 5 sekarang kamu pegang, \d\d:\d\d\. Tercatat di Laporan\.$/.test(await txt(p, ".gp__acts .fixline") ?? ""), await until(() => txt(p, ".gp__head .small"), "Kamu yang memegang")], [true, "Kamu yang memegang"]);
  expect("the change carries its reason", sql(`select detail->>'ke', detail->>'alasan' from sesi_kejadian where sesi_id=${S} and jenis='pasangan' order by id desc limit 1`), `${LAD}|MAE belum hadir, diambil alih dari Konsol.`);
  await part(p, "Nilai");
  expect("my second group needs a borrowed account", await until(async () => (await txt(p, ".lend b")), "Kamu memegang 2 kelompok di sesi ini"), "Kamu memegang 2 kelompok di sesi ini");
  expect("the pairing history is under the scores", await until(async () => !!(await txt(p, ".gp .h3 + .rows"))?.includes("MAE belum hadir"), true), true);
  await click(p, ".side__close"); await sleep(300);
  expect("the account becomes my task", await until(async () => (await titles(p))[0], "Kelompok 5 butuh akun SeeLabs pinjaman"), "Kelompok 5 butuh akun SeeLabs pinjaman");
  await click(p, ".hero__acts button", { hasText: "Lainnya" });
  const baris = p.locator(".mrow", { hasText: "SeeLabs" });
  expect("Lainnya counts it", await baris.locator(".n").innerText().catch(() => null), "1");
  await baris.click(); await sleep(500);
  expect("SeeLabs is a sheet over the room: my groups, account, status", [await txt(p, "dialog[open] h2"), await n(p, ".desk"), (await all(p, "dialog[open] .sl li")).map((x) => x.replace(/ (Belum Ada Nilai|Siap|Terkirim|Berubah)/, " STATUS"))], ["SeeLabs", 5, ["Kelompok 3 Akun LAD STATUS", "Kelompok 5 Akun pinjaman – Butuh Akun Pilih di Nilai"]]);
  expect("and how the robot works, in four steps with the account first", await n(p, "dialog[open] .steps li"), 4);
  const tanda = p.locator("dialog[open] .rows:not(.sl) li", { hasText: "Kelompok 3" });
  await tanda.getByRole("button").click(); await sleep(300);
  expect("Tandai Sudah Kuinput asks first", await p.locator("dialog[open]").last().locator("h2").innerText(), "Tandai Kelompok 3 sudah diinput di SeeLabs?");
  await p.locator("dialog[open]").last().locator(".btn--primary").click(); await sleep(900);
  expect("the mark shows and can be taken back", await until(async () => (await tanda.getByRole("button").innerText()), "Batalkan Tanda"), "Batalkan Tanda");
  await tanda.getByRole("button").click(); await sleep(700);
  await click(p, "dialog[open] .sl .btn"); await sleep(400);
  expect("Pilih di Nilai opens the group there", [await n(p, "dialog[open]"), await txt(p, ".gp h2"), await p.$eval(".gp__body", (e) => e.dataset.part)], [0, "Kelompok 5", "nilai"]);
  const pilihan = await p.$$eval(".lend option:not(:disabled)", (x) => x.map((e) => e.value));
  await p.locator(".lend select").selectOption(pilihan.at(-1)); await sleep(900);
  expect("picking a lender is saved", await until(() => p.$eval(".lend select", (e) => e.value).catch(() => null), pilihan.at(-1)), pilihan.at(-1));

  await click(p, ".gp__acts .btn", { hasText: "Ganti Asisten" });
  expect("Ganti Asisten: this slot first, then the lab", await all(p, "dialog[open] .apick__sec"), ["Di slot ini", "Asisten lain"]);
  await p.locator("dialog[open] input[type=search]").fill("citra"); await sleep(150);
  expect("the search finds one across the lab", await all(p, "dialog[open] .arow"), ["CAD Citra Anggota ADS Tidak terjadwal di slot ini"]);
  await click(p, "dialog[open] .arow");
  expect("no reason, no change", await p.$eval("dialog[open] .btn--primary", (e) => e.disabled), true);
  await p.locator("dialog[open] textarea").fill("Laras memegang dua kelompok.");
  expect("the line Laporan will show follows the pick", (await txt(p, "dialog[open] .audit p"))?.includes("Citra"), true);
  await click(p, "dialog[open] .btn--primary"); await sleep(900);
  expect("the holder changes", [await n(p, "dialog[open]"), (await until(async () => ((await txt(p, ".gp__head .small"))?.includes("Citra") ? "ya" : ""), "ya"))], [0, "ya"]);
  await close();

  const h = await start("adsHadir", { ...D1920, hash: "#seelabs" });
  expect("#seelabs opens the sheet while a session runs", await txt(h.page, "dialog[open] h2"), "SeeLabs");
  await h.close();
}

/** Anggota: the locked NIM, Tandai Hadir, moving a student, the note */
async function members() {
  const { page: p, close } = await start("adsHadir", D1920);
  const row = (who) => p.locator(".gp .rows li", { hasText: who });
  await desk(p, 1); await part(p, "Anggota"); await sleep(600);
  expect("who signed in when, with how many blanks", /^Aldi Sampel 999100000061 (masuk \d\d:\d\d|ditandai asisten) · 10 blank$/.test((await txt(p, ".gp .rows li")) ?? ""), true);
  expect("a locked NIM says so and can be opened", (await row("Cahya").innerText()).replace(/\s+/g, " "), "Cahya Sampel 999100000063 NIM terkunci Buka Kunci NIM Tandai Hadir");
  await row("Cahya").getByRole("button", { name: "Buka Kunci NIM" }).click(); await sleep(700);
  expect("Buka Kunci NIM says who opened it and when", /belum masuk Tandai Hadir Dibuka \d\d:\d\d oleh LAD\. Ia bisa masuk lagi dengan kode kelas\.$/.test((await row("Cahya").innerText()).replace(/\s+/g, " ")), true);
  await row("Cahya").getByRole("button", { name: "Tandai Hadir" }).click(); await sleep(900);
  expect("Tandai Hadir signs them in by hand", (await until(async () => /ditandai asisten/.test(await row("Cahya").innerText()), true)), true);
  await p.locator(".notes").fill("Kabel sensor longgar, sudah diganti."); 
  expect("the note saves itself", await until(() => txt(p, ".notes__foot [role=status]"), "Tersimpan"), "Tersimpan");
  await part(p, "Blank"); await part(p, "Anggota");
  expect("it is there when the part opens again", await p.locator(".notes").inputValue(), "Kabel sensor longgar, sudah diganti.");
  await p.reload(); await p.waitForSelector(".v2 .desk"); await sleep(1200); await part(p, "Anggota"); // the address keeps the group open
  expect("and after a reload", await p.locator(".notes").inputValue(), "Kabel sensor longgar, sudah diganti.");
  await p.route("**/api/session/catatan", (r) => r.abort());
  await p.locator(".notes").fill("Papan diganti."); await p.locator(".gp h2").click();
  expect("a note that did not save says so", await until(() => txt(p, ".notes__foot [role=status]"), "Belum tersimpan. Dicoba lagi saat kamu mengetik."), "Belum tersimpan. Dicoba lagi saat kamu mengetik.");
  await part(p, "Blank"); await part(p, "Anggota");
  expect("and keeps what was typed", await p.locator(".notes").inputValue(), "Papan diganti.");
  await p.unroute("**/api/session/catatan");
  await p.locator(".notes").focus(); await p.locator(".notes").press("End"); await p.keyboard.type(" Beres."); 
  expect("typing on saves it", [await until(() => txt(p, ".notes__foot [role=status]"), "Tersimpan"), sql(`select catatan from sesi_kelompok where sesi_id=${S} and kelompok_id=1`)], ["Tersimpan", "Papan diganti. Beres."]);
  await desk(p, 4); await part(p, "Anggota"); await click(p, ".gp__body .acts .btn", { hasText: "Pindah Kelompok" });
  await p.locator("dialog[open] .pick label", { hasText: "Olla" }).click(); await p.locator("dialog[open] select").selectOption("2");
  expect("moving someone needs a reason", await p.$eval("dialog[open] .btn--primary", (e) => e.disabled), true);
  await p.locator("dialog[open] textarea").fill("Kelompok 2 kurang orang."); await click(p, "dialog[open] .btn--primary"); await sleep(900);
  await desk(p, 2); await part(p, "Anggota"); await sleep(400);
  expect("the student is in the other group, with where from", (await until(async () => /Olla Sampel.*dari Kelompok 4/.test((await all(p, ".gp .rows li")).join("|")), true)), true);
  await click(p, ".gp__body .acts .btn", { hasText: "Tambah Praktikan" });
  expect("Tambah Praktikan opens", (await all(p, "[role=dialog] h2, dialog[open] h2")).some((x) => x.includes("Tambah Praktikan")), true);
  expect("the group it was opened from is chosen", await txt(p, "[role=dialog] .btn--primary, dialog[open] .btn--primary"), `Masukkan ke ${(await txt(p, ".gp h2")).match(/Kelompok \d+/)[0]}`);
  await close();
}

/** What changes under an open page: a score from elsewhere, the holder, a send, a task's facts */
async function live() {
  const { page: p, close } = await start("adsHadir", D1920);
  // a task signs a student in, and leaves
  await task(p, "Olla").getByRole("button", { name: "Tandai Hadir" }).click();
  expect("Tandai Hadir on a task signs them in and the task leaves", await until(async () => (await titles(p)).some((x) => x.startsWith("Olla")), false), false);
  // a ticked blank task comes back when another group is stuck on it too
  await task(p, "Blank P4").locator("[data-beres]").click(); await sleep(300);
  expect("ticked", (await titles(p)).some((x) => x.startsWith("Blank P4")), false);
  await p.route("**/api/modul/matriks*", async (r) => { const x = await r.fetch(), d = await x.json(); d.sel[5] = { ...d.sel[5], "m1.modul1_ble_peripheral.4": { ...d.sel[2]["m1.modul1_ble_peripheral.4"] } }; await r.fulfill({ response: x, json: d }); });
  await bangun(p); expect("it opens again when another group joins it", await until(async () => (await titles(p)).find((x) => x.startsWith("Blank P4")), "Blank P4 salah di Kelompok 1, 2, dan 5", 25_000), "Blank P4 salah di Kelompok 1, 2, dan 5");
  // a value from elsewhere, while the box is being typed in
  await desk(p, 3); await part(p, "Nilai");
  await cell(p, 3, "Ivan", "TA").focus(); await p.keyboard.press("Control+A"); await p.keyboard.type("7");
  sql(`update nilai set skor=61, diubah_pada=now() where sesi_id=${S} and komponen='TA' and nim in ('999100000069','999100000070')`);
  await bangun(p); expect("a value from elsewhere arrives in the box next to it", await until(() => cell(p, 3, "Jihan", "TA").inputValue(), "61", 30_000), "61");
  expect("and leaves the box being typed in alone", await cell(p, 3, "Ivan", "TA").inputValue(), "7");
  await p.keyboard.press("Escape"); await sleep(300);
  // what SeeLabs holds is not what was sent
  sql(`insert into seelabs_baca (sesi_id,kelompok_nomor,akun_nim,status,seelabs) values (${S},3,'${LAD}','beda','{}')`);
  await p.reload(); await p.waitForSelector(".gp__tabs"); await sleep(1200); await part(p, "Nilai");
  expect("SeeLabs differs: the page says so and offers Kirim Ulang", [await until(() => n(p, ".gp .slbaca__tbl, .gp .slbaca"), 1) > 0, (await all(p, ".nsend .btn")).includes("Kirim Ulang ke SeeLabs")], [true, true]);
  // the holder changes elsewhere
  sql(`update sesi_asisten set asisten_nim='${ASIS[1]}' where sesi_id=${S} and kelompok_id=3`);
  await bangun(p); expect("another assistant takes it: read only, with who holds it now", [await until(async () => (await lead(p))?.startsWith("Diisi Nadia"), true, 30_000), await p.$$eval(".gp .ntab input.cell", (x) => x.every((e) => e.readOnly)), await n(p, ".bulk, .nsend")], [true, true, 0]);
  sql(`update sesi_asisten set asisten_nim='${LAD}' where sesi_id=${S} and kelompok_id=3; insert into nilai_absen (sesi_id,nim,ditandai_oleh) select ${S}, nim, '${LAD}' from anggota where kelompok_id=3 on conflict do nothing`);
  await bangun(p); expect("everyone absent arrives", await until(() => n(p, ".ntab tbody th .tag"), 4, 30_000), 4);
  await click(p, ".bulk__t"); await bulk(p, "TA").focus(); await p.keyboard.type("85");
  expect("nobody present: Terapkan stays off", await p.$eval(".bulk__acts .btn", (e) => e.disabled), true);
  // a note typed and the group closed at once
  await desk(p, 2); await part(p, "Anggota"); await p.locator(".notes").fill("Ditutup cepat."); await click(p, ".side__close"); await sleep(900);
  expect("a note typed and closed at once is saved", sql(`select catatan from sesi_kelompok where sesi_id=${S} and kelompok_id=2`), "Ditutup cepat.");
  await close();
}

/** What the final review found: work that a note, a move or a refusal used to lose */
async function review() {
  const status = (p) => txt(p, ".notes__foot [role=status]");
  sql(`delete from nilai_absen where sesi_id=${S}; delete from nilai_kirim where sesi_id=${S}`); // the scenarios before it mark group 3 absent and send its scores
  const { page: p, close } = await start("adsHadir", D1920);
  // a pause after a space: the save must not take the space away
  await desk(p, 5); await part(p, "Anggota"); await p.locator(".notes").fill("");
  await p.locator(".notes").focus(); await p.keyboard.type("kabel ");
  await until(() => status(p), "Tersimpan"); await sleep(1500);
  await p.keyboard.type("longgar");
  expect("a pause while typing keeps the space", await p.locator(".notes").inputValue(), "kabel longgar");
  await until(() => status(p), "Tersimpan");
  // a note whose save failed after its part was closed
  await p.route("**/api/session/catatan", (r) => r.abort());
  await p.locator(".notes").fill("Sensor diganti."); await click(p, ".side__close");
  expect("a note that failed after closing says so", await until(async () => (await p.locator("body").innerText()).includes("Catatan Kelompok 5 belum tersimpan"), true), true);
  await p.reload(); await p.waitForSelector(".v2 .desk"); await sleep(900); await desk(p, 5); await part(p, "Anggota"); await sleep(300);
  expect("and is still there after a reload, marked as not saved", [await p.locator(".notes").inputValue(), await status(p)], ["Sensor diganti.", "Belum tersimpan. Dicoba lagi saat kamu mengetik."]);
  await p.unroute("**/api/session/catatan"); await click(p, ".notes__foot .btn");
  expect("Simpan Lagi saves it", [await until(() => status(p), "Tersimpan"), sql(`select catatan from sesi_kelompok where sesi_id=${S} and kelompok_id=5`)], ["Tersimpan", "Sensor diganti."]);
  await close();

  // a student moves out of my group: its scores follow at once
  const q = await start("adsHadir", D1920);
  await desk(q.page, 3); await part(q.page, "Nilai"); await sleep(500);
  const nama = () => q.page.$$eval(".ntab:not(.ntab--bulk) tbody th", (x) => x.map((e) => e.firstChild.textContent));
  const mula = await nama();
  await part(q.page, "Anggota"); await click(q.page, ".gp__body .acts .btn", { hasText: "Pindah Kelompok" });
  await q.page.locator("dialog[open] .pick label", { hasText: "Lutfi" }).click(); await q.page.locator("dialog[open] select").selectOption("4");
  await q.page.locator("dialog[open] textarea").fill("Kelompok 4 kurang orang."); await click(q.page, "dialog[open] .btn--primary"); await sleep(900);
  await part(q.page, "Nilai");
  expect("a student who moved leaves this group's scores", [mula.length, await until(nama, ["Ivan", "Jihan", "Kevin"])], [4, ["Ivan", "Jihan", "Kevin"]]);
  // Isi Sekaligus says what it replaces
  await cell(q.page, 3, "Ivan", "TA").fill("90"); await q.page.keyboard.press("Enter"); await sleep(700);
  await click(q.page, ".bulk__t"); await bulk(q.page, "TA").focus(); await q.page.keyboard.type("90");
  const lain = Number(sql(`select count(*) from nilai where sesi_id=${S} and komponen='TA' and skor<>90 and nim in ('999100000069','999100000070','999100000071')`));
  expect("Isi Sekaligus says how many scores it replaces", (await txt(q.page, ".bulk__acts .small"))?.endsWith(lain ? `Mengganti ${lain} nilai yang sudah ada.` : "tidak ikut."), true);
  await q.page.keyboard.press("Backspace"); await q.page.keyboard.type("1"); await sleep(200);
  expect("all three when all differ", (await txt(q.page, ".bulk__acts .small"))?.includes("Mengganti"), true);
  await q.close();

  // TP graded elsewhere for all but one: only that one is named and counted
  const u = await start("adsHadir", D1920, (x) => x.route("**/api/session/nilai?*", async (r) => {
    const f = await r.fetch(), d = await f.json();
    if (d.tpDari) d.tpDari = d.tpDari.filter((nim) => nim !== "999100000069");
    await r.fulfill({ response: f, json: d });
  }));
  await desk(u.page, 3); await part(u.page, "Nilai"); await click(u.page, ".bulk__t"); await bulk(u.page, "TP").focus(); await u.page.keyboard.type("80");
  expect("TP names and counts who it fills", [(await txt(u.page, ".bulk__acts .small"))?.startsWith("Mengisi TP untuk Ivan."), await txt(u.page, ".bulk__acts .btn")], [true, "Terapkan ke 1 Praktikan"]);
  await u.close();

  // taking a free group changed nobody: it is not in the history of changes
  const c = await start("adsHadir", D1920, (x) => x.route("**/api/session/kejadian?*", async (r) => {
    const f = await r.fetch(), d = await f.json(), pada = at("10:00:00");
    d.kejadian = [{ jenis: "pasangan", aktorNim: LAD, pada, detail: { kelompokId: 3, nomor: 3, dari: null, ke: LAD, awal: LAD, alasan: null } }];
    await r.fulfill({ response: f, json: d });
  }));
  await desk(c.page, 3); await part(c.page, "Nilai"); await sleep(600);
  expect("taking a free group is not listed as a change", await n(c.page, ".gp .h3 + .rows"), 0);
  await c.close();

  // a refusal says why; nothing loaded is not nothing to do
  const w = await start("adsHadir", D1920, (x) => x.route("**/api/session/assignment", (r) => (r.request().method() === "POST" ? r.fulfill({ status: 403, json: { ok: false, kode: "tanpa_hak", hak: "pair" } }) : r.fallback())));
  await desk(w.page, 1); await click(w.page, ".gp__acts .btn", { hasText: "Ganti Asisten" });
  await w.page.locator("dialog[open] .arow").first().click(); await w.page.locator("dialog[open] textarea").fill("Bertukar kelompok."); await click(w.page, "dialog[open] .btn--primary");
  expect("a refusal says why", await until(async () => (await w.page.locator("body").innerText()).includes("Kamu tidak punya hak untuk ini."), true), true);
  await w.close();
  const v = await start("adsHadir", D1920, (x) => x.route("**/api/session/laporan*", (r) => r.abort()));
  expect("nothing loaded is not nothing to do", [await n(v.page, ".todo__none"), await n(v.page, ".side .skeleton")], [0, 1]);
  await v.close();
  const y = await start("adsHadir", D1920, (x) => x.route("**/api/modul/matriks*", (r) => r.abort()));
  expect("answers that did not load are said in the list", await until(async () => (await y.page.locator(".todo").innerText()).includes("Jawaban kelompok belum termuat"), true), true);
  await y.close();
}

/** 390 and 820: the group page as a sheet */
async function phone() {
  const { page: p, close } = await start("adsHadir", { w: 390, h: 844 });
  expect("390: the list is in the page, nothing sideways", [await mode(p), await wide(p)], ["todo", 0]);
  await desk(p, 1);
  expect("390: the focus goes into the sheet", await p.evaluate(() => document.activeElement?.classList.contains("side__close")), true);
  await p.$eval(".side", (e) => e.scrollTo(0, 500)); await sleep(150);
  expect("390: the close button stays while the page scrolls", await p.$eval(".side__close", (e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom < 90; }), true);
  expect("390: the head leaves the page its room", await p.$eval(".gp__head", (e) => e.offsetHeight <= 230), true);
  for (let i = 0; i < 40; i++) await p.keyboard.press("Tab");
  expect("390: Tab stays inside", await p.evaluate(() => !!document.activeElement?.closest(".side")), true);
  await p.keyboard.down("Shift"); for (let i = 0; i < 45; i++) await p.keyboard.press("Tab"); await p.keyboard.up("Shift");
  expect("390: and backwards", await p.evaluate(() => !!document.activeElement?.closest(".side")), true);
  await part(p, "Nilai"); await sleep(300);
  expect("390: only the table scrolls sideways, the names stay", [await p.$eval(".side", (e) => e.scrollWidth - e.clientWidth), await p.$eval(".gp .tscroll", (e) => { e.scrollTo(300, 0); return e.scrollWidth > e.clientWidth && e.querySelector("tbody th").getBoundingClientRect().left >= 0; })], [0, true]);
  await p.goBack(); await sleep(400);
  expect("390: Back closes the sheet and stays in the Konsol", [await mode(p), new URL(p.url()).hash, await p.$$eval(".side__close", (e) => e.length)], ["todo", "#board", 0]);
  const langkah = await p.evaluate(() => history.length);
  await desk(p, 1); await p.click(".side__close"); await sleep(400);
  expect("390: the X closes it too, and leaves no extra step behind", [await mode(p), await p.evaluate(() => history.state?.lembar ?? null), (await p.evaluate(() => history.length)) <= langkah + 1], ["todo", null, true]);
  await close();
  const e = await start("adsHadir", D1920, (q) => q.addInitScript(() => localStorage.setItem("iris-lang", "en")));
  expect("English", [await txt(e.page, "#h-todo"), (await titles(e.page))[0]], ["To Do", "Blank P4 is wrong in Groups 1 and 2"]);
  await e.close();
}

/** 1920 and 1440: the page uses the screen, and the lens strip shows every tab whole, beside the list and beside a group */
async function wideRoom() {
  for (const [w, h, margin] of [[1920, 1080, 56], [1440, 900, 49]]) {
    const { page: p, close } = await start("adsHadir", { w, h });
    const cut = () => p.$eval(".lensbar .tabs", (e) => [e.scrollWidth - e.clientWidth, getComputedStyle(e).borderLeftWidth]);
    expect(`${w}: the room starts at the side margin`, await p.$eval(".room", (e) => Math.round(e.getBoundingClientRect().x)), margin);
    const list = await cut(); await desk(p, 1); await sleep(300);
    expect(`${w}: the lens strip is outlined and whole, group closed and open`, [list, await cut()], [[0, "1px"], [0, "1px"]]);
    await close();
  }
}

/** An Akhiri chip leads to the part that settles it */
async function ending() {
  const { page: p, close } = await start("adsHadir", { ...D1920, hash: "#cmd=end" });
  await p.waitForSelector("dialog[open] .endc", { timeout: 5000 }).catch(() => {});
  const chip = async (title) => { await p.locator("dialog[open] .endc", { hasText: title }).locator(".gchip").first().click(); await sleep(500); return p.$eval(".gp__body", (e) => e.dataset.part).catch(() => null); };
  expect("Akhiri: a group without a note opens on Anggota", await chip(/catatan/i), "anggota");
  await close();
}

// a scenario that cannot go on is a failure, and the others still run
const go = (f) => f().catch((e) => { failures.push(`${f.name} stopped: ${e.message.split("\n")[0]}`); console.log(`FAIL ${failures.at(-1)}`); });
await Promise.all([todo, group, phone, ending].map(go));
await go(wideRoom);
await go(scores);
await Promise.all([pairing, members].map(go));
await go(live);
await go(review);
await done();
