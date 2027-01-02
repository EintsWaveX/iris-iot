// Phase 2, page 04d: the Konsol after a session (mockup 04 selesai, diakhiri-lain): the ended room, the four steps, resume,
// Siapkan Sesi Berikutnya, the old links. Plan: docs/superpowers/plans/2026-12-22-v2-phase2-konsol-after.md. On instance 1:
//   rig/rig -i 1 restore rich && rig/rig -i 1 session 2 2026-12-01   (demo session 19, Modul 1; LAD holds group 3)
//   cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/konsol-after.mjs
// It ends session 19 for good: restore before another suite.
import { BASE } from "../../lib.mjs";
import { expect, failures, rig, sleep, S, at, start, txt, all, n, mode, pressed, click, lens, desk, wide, done } from "./konsol-kit.mjs";

const sql = (q) => rig("psql", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-c", q).trim();
const LAD = "999000000023", NAS = "999000000021";
const D1920 = { w: 1920, h: 1080 };
const until = async (f, want, ms = 6000) => { let v; for (let i = 0; i < ms / 250; i++) { v = await f(); if (JSON.stringify(v) === JSON.stringify(want)) break; await sleep(250); } return v; };
const steps = (p) => p.$$eval(".wrapup li", (x) => x.map((e) => e.dataset.st || ""));
const step = (p, i) => txt(p, `.wrapup li:nth-child(${i}) .small`);
const stepBtn = (p, i) => txt(p, `.wrapup li:nth-child(${i}) .btn`);
const band = (p) => txt(p, ".band p");
const acts = (p) => p.$$eval(".hero__acts button", (x) => x.filter((e) => e.getClientRects().length).map((e) => e.innerText.trim()));
const post = (p, path, body) => p.evaluate(async ([u, b]) => (await fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(), [path, body]);
/** The rig has no live push: a page asks again when it wakes up. */
const wake = (p) => p.evaluate(() => { window.dispatchEvent(new Event("online")); document.dispatchEvent(new Event("visibilitychange")); });
/** Session 19 ended at 10:07 by `oleh` (null: nobody left a name), as the server writes it. */
const ended = (oleh = LAD, detik = 2820) => sql(`
  update sesi set status='selesai', selesai_pada='${at("10:07:00")}', durasi_detik=${detik} where id=${S};
  delete from sesi_kejadian where sesi_id=${S} and jenis in ('akhiri','lanjutkan');
  ${oleh ? `insert into sesi_kejadian (sesi_id,jenis,detail,aktor_nim,pada) values (${S},'akhiri','{}','${oleh}','${at("10:07:00")}');` : ""}`);
/** Opens the ended session by its address, as Rekap does. */
const rekap = (role, o = D1920, before) => start(role, { ...o, hash: `?sesi=${S}` }, before);

sql(`delete from nilai where sesi_id=${S} and komponen<>'TP'; delete from nilai_absen where sesi_id=${S}; delete from nilai_kirim where sesi_id=${S}; delete from seelabs_baca where sesi_id=${S};`);

/** Akhiri, and the same room stays */
async function ends() {
  const { page: p, close } = await start("adsHadir", D1920);
  await click(p, ".hero__acts .hero__end"); await sleep(400);
  const hold = await p.locator("dialog[open] .btn--hold").boundingBox();
  await p.mouse.move(hold.x + 20, hold.y + 10); await p.mouse.down(); await sleep(1700); await p.mouse.up();
  expect("Akhiri leaves the class on screen, ended", [await until(() => txt(p, ".hero__state"), "Sesi Selesai"), await n(p, ".desk")], ["Sesi Selesai", 5]);
  expect("on the Nilai lens", await txt(p, '.lensbar [role=tab][aria-selected="true"]'), "Nilai 0/1");
  expect("nothing of a running class is left", [await n(p, ".hero__code"), await n(p, ".hero__time"), await n(p, ".tl"), await n(p, ".mini")], [0, 0, 0, 0]);
  expect("only the actions that still work", await acts(p), ["Server", "Ada Masalah?", "Lainnya", "Kembali ke Konsol"]);
  expect("no band for the one who ended it", await band(p), null);
  expect("four steps, one to do now", [await all(p, ".wrapup b"), (await steps(p)).filter((x) => x === "now").length], [["Rekap", "Nilai", "SeeLabs", "Selesai"], 1]);
  expect("the first asks about the two who never came", [await step(p, 1), await steps(p)], ["18 hadir. Cahya dan Olla belum ditandai Tidak Hadir.", ["now", "", "", ""]]);
  expect("the second counts the groups and its limit", await step(p, 2), "5 kelompok belum dikirim. Batas 23:59.");
  expect("the side has nothing to do", await txt(p, ".todo__none"), "Tidak ada yang perlu dikerjakan sekarang.");
  await lens(p, "Blank");
  expect("what was typed is still there", (await n(p, ".bh")) > 0, true);
  await p.reload(); await p.waitForSelector(".v2 .desk"); await sleep(900);
  expect("a reload keeps it", [await txt(p, ".hero__state"), await n(p, ".desk")], ["Sesi Selesai", 5]);
  expect("no sideways scroll", await wide(p), 0);
  await close();
}

/** Scoring from the steps */
async function scores() {
  ended();
  sql(`insert into nilai_absen (sesi_id,nim,ditandai_oleh) values (${S},'999100000063','${LAD}'),(${S},'999100000075','${LAD}') on conflict do nothing`);
  const { page: p, close } = await rekap("adsHadir");
  expect("everyone recorded: the scores are next", [await step(p, 1), await steps(p)], ["Semua tercatat: 18 hadir, Cahya dan Olla tidak hadir.", ["done", "now", "", ""]]);
  expect("the button is my own group's", await stepBtn(p, 2), "Nilai Kelompok 3");
  await click(p, ".wrapup li:nth-child(2) .btn");
  expect("it opens that group on Nilai", [await mode(p), await pressed(p), await p.$eval(".gp__body", (e) => e.dataset.part)], ["group", ["3"], "nilai"]);
  for (const nim of ["69", "70", "71", "72"]) for (const k of ["TP", "TA", "D1", "D2", "D3", "D4", "L1", "L2"]) await post(p, "/api/session/nilai", { sesiId: S, nim: `9991000000${nim}`, komponen: k, skor: 80 });
  await sleep(800);
  const kirim = p.locator(".gp .btn", { hasText: "Kirim Nilai" }).first();
  expect("Kirim Nilai is ready", await until(() => kirim.isEnabled().catch(() => false), true), true);
  await kirim.click().catch(() => {}); await sleep(600);
  await p.locator("dialog[open] .btn--primary").click({ timeout: 1500 }).catch(() => {}); await sleep(800);
  expect("sent: the step counts one less and offers nobody else's group", [await until(() => step(p, 2), "4 kelompok belum dikirim. Batas 23:59."), await stepBtn(p, 2)], ["4 kelompok belum dikirim. Batas 23:59.", null]);
  await click(p, ".gp__tabs [role=tab]", { hasText: "Anggota" });
  expect("Anggota offers nothing that needs a running class", await all(p, ".gp__body .btn"), []);
  const baris = await all(p, ".gp__body .rows li > .mono");
  expect("who was in reads as signed in, not as marked by an assistant", [baris.length, baris.every((x) => /^masuk · \d+ blank$/.test(x))], [4, true]);
  await click(p, ".side__close"); await click(p, ".room .btn", { hasText: "Tabel" });
  expect("the whole table opens over the room", [(await txt(p, "dialog[open] h2"))?.startsWith("Tabel"), (await n(p, "dialog[open] tbody tr")) > 15], [true, true]);
  await p.locator("dialog[open] .btn", { hasText: "Unduh XLSX" }).hover();
  expect("a button's explanation opens over the dialog, not behind it", await until(() => p.$eval("#iris-tip", (e) => !e.hidden && e.matches(":popover-open")).catch(() => false), true, 3000), true);
  await close();
}

/** Who ended it, and who is looking */
async function others() {
  ended(NAS);
  const lad = await rekap("adsHadir");
  expect("ended by someone else: who and when", await band(lad.page), "Sesi diakhiri oleh NAS pukul 10:07. Ruang dan papan berhenti. Nilai kelompokmu masih bisa diisi dan dikirim sampai 23:59.");
  await desk(lad.page, 3); await click(lad.page, ".gp__tabs [role=tab]", { hasText: "Anggota" });
  expect("in the slot: the group's note can be written", await lad.page.locator(".gp .notes").isEditable(), true);
  sql(`delete from sesi_asisten where sesi_id=${S} and kelompok_id=5`);
  const luar = await rekap("asisten"); const tombol = [];
  for (const k of [1, 5]) { await desk(luar.page, k); tombol.push(await all(luar.page, ".gp__acts .btn")); }
  await click(luar.page, ".gp__tabs [role=tab]", { hasText: "Anggota" });
  expect("off the slot: nothing the server would refuse", [tombol, await luar.page.locator(".gp .notes").isEditable()], [[[], []], false]);
  await luar.close(); sql(`insert into sesi_asisten (sesi_id,kelompok_id,asisten_nim) values (${S},5,'999000000025')`);
  await click(lad.page, ".hero__acts .btn", { hasText: "Ada Masalah?" });
  const g = await all(lad.page, "dialog[open] .guide-q");
  expect("Ada Masalah? keeps what still means something", [g.some((x) => /PC Server/.test(x)), g.some((x) => /[Ww]aktu|masuk/.test(x)), await n(lad.page, ".hero__acts .btn__n")], [true, false, 0]);
  await lad.close();
  ended(null, 9000);
  const habis = await rekap("adsHadir");
  expect("time ran out: no name", (await band(habis.page))?.startsWith("Waktu sesi habis pukul 10:07."), true);
  await habis.close();
  // ended while it is open here
  sql(`update sesi set status='berjalan', selesai_pada=null, durasi_detik=null where id=${S}; delete from sesi_kejadian where sesi_id=${S} and jenis='akhiri'`);
  await sleep(1500); // the server keeps the running sessions for a second
  const buka = await start("adsHadir", D1920);
  const nas = await start("admin", { w: 1440, h: 900 });
  await post(nas.page, "/api/session/end", {});
  await sleep(1200);
  expect("it changes in place when another assistant ends it", await until(async () => (await wake(buka.page), txt(buka.page, ".hero__state")), "Sesi Selesai", 9000), "Sesi Selesai");
  await click(buka.page, ".hero__acts .btn", { hasText: "Kembali ke Konsol" }); await sleep(900);
  expect("Kembali ke Konsol leads home", [await n(buka.page, ".wrapup"), await n(buka.page, ".desk")], [0, 0]);
  await buka.close(); await nas.close();
}

/** The next class, the connection, the languages, the phone */
async function edges() {
  ended();
  const { page: p, close } = await rekap("adsHadir");
  await p.route("**/api/**", (r) => r.abort());
  for (let i = 0; i < 24 && !(await n(p, ".band--warn")); i++) { await wake(p); await sleep(400); }
  expect("offline: the band says since when, the class stays", [/^Koneksi ke server terputus sejak \d\d:\d\d\./.test((await txt(p, ".band--warn p")) ?? ""), await n(p, ".desk")], [true, 5]);
  await close();
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const q = await rekap("adsHadir", { w, h });
    expect(`${w}: four steps, nothing wider than the screen`, [await n(q.page, ".wrapup li"), await wide(q.page)], [4, 0]);
    await q.close();
  }
  const e = await rekap("adsHadir", D1920, (q) => q.addInitScript(() => localStorage.setItem("iris-lang", "en")));
  expect("English", [await txt(e.page, ".hero__state"), await step(e.page, 2)], ["Session Ended", "4 groups not sent yet. Due 23:59."]);
  await e.close();
}

/** Resume and the borrowed account */
async function resume() {
  ended();
  const off = await rekap("asisten");
  expect("off the slot: no Lanjutkan Sesi", [await n(off.page, ".wrapup li"), await n(off.page, ".hero__done .btn")], [4, 0]);
  await off.close();
  // another regular session holds the same groups: the server refuses and says why; a TOT session would be ended, so that is asked first
  sql(`delete from sesi where id=900; insert into sesi select (jsonb_populate_record(s, '{"id":900,"slot":3,"mulai":"12:30","modul":2,"status":"berjalan","selesai_pada":null,"durasi_detik":null,"kode_masuk":null}')).* from sesi s where id=${S}`);
  await sleep(1300);
  const q = await rekap("adsHadir");
  expect("the running session stays one press away", await all(q.page, ".sesis .seg button"), ["Modul 2 · 12:30 · 5 kelompok"]);
  await click(q.page, ".hero__done .btn"); await sleep(500);
  expect("groups taken by the running session: refused, with the reason", [(await q.page.locator("body").innerText()).includes("Kelompok sesi ini bertabrakan dengan sesi lain yang sedang berjalan."), sql(`select status from sesi where id=${S}`)], [true, "selesai"]);
  sql("update sesi set jenis='tot' where id=900"); await sleep(1300); await q.page.reload(); await q.page.waitForSelector(".hero__done .btn"); await sleep(900);
  await click(q.page, ".hero__done .btn");
  expect("resuming asks first and names what it ends", [await txt(q.page, "dialog[open] h2"), await txt(q.page, "dialog[open] p"), sql(`select status from sesi where id=${S}`)], ["Lanjutkan sesi ini?", "Modul 2 · 12:30 sedang berjalan dan akan diakhiri, karena keduanya tidak bisa berjalan bersamaan.", "selesai"]);
  await q.close();
  sql("delete from sesi where id=900"); await sleep(1300);
  // a borrowed account: LAD also holds group 4
  sql(`update sesi_asisten set asisten_nim='${LAD}' where sesi_id=${S} and kelompok_id=4`);
  const { page: p, close } = await rekap("adsHadir");
  expect("a group that needs an account comes first", await until(() => step(p, 3), "Kelompok 4 butuh akun SeeLabs pinjaman."), "Kelompok 4 butuh akun SeeLabs pinjaman.");
  const pemberi = await p.evaluate(async (id) => (await (await fetch(`/api/session/seelabs?sesiId=${id}`)).json()).pemberi[0], S);
  await post(p, "/api/session/seelabs", { aksi: "akun", sesiId: S, kelompok: 4, akun: pemberi });
  await p.reload(); await p.waitForSelector(".wrapup li"); await sleep(1200);
  expect("the loan is named, with the way back", [/^Akun pinjaman [A-Z]{3} masih di Kelompok 4\.$/.test(await step(p, 3)), await stepBtn(p, 3)], [true, "Kembalikan Akun"]);
  await click(p, ".wrapup li:nth-child(3) .btn"); await sleep(700);
  expect("Kembalikan Akun returns it and says when", [await txt(p, ".wrapup .fixline"), await until(() => step(p, 3), "Kelompok 4 butuh akun SeeLabs pinjaman.")].map((x) => x?.replace(/\d\d:\d\d/, "JAM")), ["Dikembalikan JAM.", "Kelompok 4 butuh akun SeeLabs pinjaman."]);
  // sent through the loan, the robot not done yet: taking it back would drop the job for good
  await post(p, "/api/session/seelabs", { aksi: "akun", sesiId: S, kelompok: 4, akun: pemberi });
  sql(`insert into nilai_kirim (sesi_id,kelompok_nomor,dikirim_oleh) values (${S},4,'${LAD}')`);
  await p.reload(); await p.waitForSelector(".wrapup li"); await sleep(1200);
  expect("a sent group keeps its loan until SeeLabs has it", [(await all(p, ".wrapup .btn")).includes("Kembalikan Akun"), /pinjaman/.test(await step(p, 3))], [false, false]);
  sql(`delete from nilai_kirim where sesi_id=${S} and kelompok_nomor=4; update sesi_asisten set asisten_nim='999000000024' where sesi_id=${S} and kelompok_id=4`);
  await click(p, ".hero__done .btn"); await sleep(900);
  expect("Lanjutkan Sesi: the class runs again, and it says until when", [await until(() => txt(p, ".hero__state"), "Sesi Berjalan"), sql(`select status from sesi where id=${S}`), /berjalan lagi sampai \d\d:\d\d, menit \d+\.(?! Tercatat)/.test(await p.locator("body").innerText())], ["Sesi Berjalan", "berjalan", true]);
  expect("the address no longer names an ended session", await p.evaluate(() => location.search), "");
  await close();
  const mulai = sql(`select mulai_pada from sesi where id=${S}`);
  sql(`update sesi set mulai_pada='${at("07:30:00")}' where id=${S}`); ended();
  const late = await rekap("adsHadir");
  expect("past minute 150 a line says why not", [await n(late.page, ".hero__done .btn"), (await txt(late.page, ".hero__done"))?.endsWith("Sudah lewat menit 150, jadi sesi ini tidak bisa dilanjutkan.")], [0, true]);
  await late.close(); sql(`update sesi set mulai_pada='${mulai}' where id=${S}`);
}

/** Siapkan Sesi Berikutnya, and the old links */
async function next() {
  ended();
  sql(`update sesi set kit=null where id=${S}`);
  const { page: p, close } = await rekap("admin");
  const dlg = "dialog[open]";
  await click(p, ".wrapup li:nth-child(4) .btn");
  expect("it opens from the last step", [await txt(p, `${dlg} h2`), (await n(p, `${dlg} .lanjut li`)) >= 3], ["Siapkan Sesi Berikutnya", true]);
  const semua = await n(p, `${dlg} .lanjut li`);
  await p.locator(`${dlg} .lanjut li`).first().getByRole("button", { name: "Tutup Saja" }).click();
  await p.locator(`${dlg} input[type=date]`).fill("2026-12-04"); await p.locator(`${dlg} input[type=time]`).fill("13:00");
  await click(p, `${dlg} .btn`, { hasText: "Buat Draf" }); await sleep(700);
  expect("the draft holds the chosen groups", [(await txt(p, `${dlg} .fixline`))?.startsWith("Draf susulan dibuat untuk"), Number(sql(`select jumlah_kelompok from sesi where lanjutan_dari=${S} order by id desc limit 1`))], [true, semua - 1]);
  await p.locator(`${dlg} .kit .stepper`).nth(1).getByRole("button").nth(1).click(); await sleep(1300);
  await p.keyboard.press("Escape"); await sleep(300); await click(p, ".wrapup li:nth-child(4) .btn");
  expect("a kit count survives closing", [await p.locator(`${dlg} .kit .stepper b`).nth(1).innerText(), sql(`select kit->>'rusak' from sesi where id=${S}`)], ["1", "1"]);
  const kirim = p.waitForRequest((r) => r.url().endsWith("/api/action") && r.method() === "POST", { timeout: 1500 }).catch(() => null);
  expect("Modul 1 runs no service, so nothing to restart", [await p.locator(`${dlg} .btn`, { hasText: "Jalankan" }).count(), !!(await kirim)], [0, false]);
  await close();
  // all the tools are back: closing the lab saves that count, and the step is done
  sql(`update sesi set kit=null where id=${S}`);
  const k0 = await rekap("admin");
  await click(k0.page, ".wrapup li:nth-child(4) .btn"); await sleep(600); await click(k0.page, `${dlg} .btn--primary`); await sleep(900);
  expect("Selesai, Tutup Lab saves the count as it stands", [sql(`select kit->>'kembali', kit->>'rusak' from sesi where id=${S}`), await n(k0.page, ".wrapup")], ["5|0", 0]);
  await k0.close();
  sql(`update sesi set modul=2 where id=${S};
    delete from sesi where id=900; insert into sesi select (jsonb_populate_record(s, '{"id":900,"slot":3,"mulai":"12:30","modul":2,"status":"berjalan","selesai_pada":null,"durasi_detik":null,"kode_masuk":null}')).* from sesi s where id=${S}`); await sleep(1300);
  const r0 = await rekap("admin");
  await click(r0.page, ".wrapup li:nth-child(4) .btn");
  expect("while a class runs, no command that would cut it off", [await txt(r0.page, `${dlg} h2`), await r0.page.locator(`${dlg} .btn`, { hasText: "Jalankan" }).count()], ["Siapkan Sesi Berikutnya", 0]);
  await r0.close(); sql("delete from sesi where id=900"); await sleep(1300);
  const m0 = await rekap("admin");
  await click(m0.page, ".wrapup li:nth-child(4) .btn"); await click(m0.page, `${dlg} .btn`, { hasText: "Jalankan" }); await sleep(300);
  expect("with no PC Server it says so instead", (await m0.page.locator("body").innerText()).includes("Tidak ada satu PC Server tunggal untuk dikirimi perintah."), true);
  await m0.close(); let body = null;
  const m2 = await rekap("admin", D1920, (q) => q.route("**/api/server", (r) => r.fulfill({ json: { ok: true, server: [{ id: 1, nama: "PC-Lab", denyutTerakhir: null, batasLuringDetik: 75 }] } })).then(() => q.route("**/api/server/1", (r) => r.fulfill({ json: { ok: false } }))));
  await m2.page.route("**/api/action", (r) => { body = r.request().postDataJSON(); return r.fulfill({ json: { ok: true } }); });
  await click(m2.page, ".wrapup li:nth-child(4) .btn"); await click(m2.page, `${dlg} .btn`, { hasText: "Jalankan" }); await sleep(500);
  expect("Modul 2: one command restarts its service", [body?.aksi, body?.argumen, await n(m2.page, `${dlg} .fixline`)], ["layanan.mulai_ulang", { layanan: "modul2-ws" }, 1]);
  await m2.close(); sql(`update sesi set modul=1 where id=${S}`);
  // another slot today: the day is the server's, whatever the laptop's calendar says
  sql(`update jadwal set status='aktif', asisten='["NAS","EAR"]' where hari=2 and slot=3`); await sleep(1300);
  const h = await rekap("admin");
  await click(h.page, ".wrapup li:nth-child(4) .btn"); await sleep(900);
  expect("a slot follows today: it is named, and the date starts at the server's today", [/^Slot 3 mulai \d\d:\d\d · Modul 1 NAS EAR · \d+ praktikan$/.test((await all(h.page, `${dlg} p`)).find((x) => x.startsWith("Slot"))?.replace(/\s+/g, " ") ?? ""), await h.page.locator(`${dlg} input[type=date]`).inputValue()], [true, "2026-12-01"]);
  await h.page.locator(`${dlg} .kit .stepper`).nth(1).getByRole("button").nth(1).click();
  await h.page.locator(`${dlg} .btn--primary`).click(); await h.page.waitForURL(/pilih=|2-3/, { timeout: 4000 }).catch(() => {});
  expect("and its Persiapan opens, with the count just changed saved", [/2-3/.test(h.page.url()), sql(`select kit->>'rusak' from sesi where id=${S}`)], [true, "1"]);
  await h.close(); sql("update jadwal set status='kosong', asisten='[]' where hari=2 and slot=3");
  const lad = await rekap("asisten");
  await click(lad.page, ".wrapup li:nth-child(4) .btn");
  expect("without the right: the groups, no draft", [await n(lad.page, `${dlg} .lanjut li`) > 0, await lad.page.locator(`${dlg} .btn`, { hasText: "Buat Draf" }).count()], [true, 0]);
  await lad.close();
  const cara = await start("adsHadir", { ...D1920, hash: "#seelabs", wait: dlg });
  expect("Cara Pakai on the Account page, with no class: how it works", [await txt(cara.page, `${dlg} h2`), await n(cara.page, `${dlg} .steps li`) > 2, await cara.page.locator(`${dlg} .skeleton`).count()], ["SeeLabs", true, 0]);
  await cara.close();
  for (const [q, h] of [["tabel", "Tabel"], ["seelabs", "SeeLabs"]]) {
    const o = await start("adsHadir", { ...D1920, hash: `?${q}=${S}` });
    expect(`?${q}= opens it over the ended session`, [(await txt(o.page, `${dlg} h2`))?.includes(h), await n(o.page, ".wrapup li"), await o.page.evaluate(() => location.search)], [true, 4, `?sesi=${S}`]);
    if (q === "seelabs") expect("how it works starts with connecting my account, and leads there", [(await txt(o.page, `${dlg} .steps li`))?.startsWith("Hubungkan akun SeeLabs di Akun."), await o.page.locator(`${dlg} a.btn`, { hasText: "Buka Akun" }).getAttribute("href", { timeout: 900 }).catch(() => null)], [true, "/account?tab=seelabs"]);
    await o.close();
  }
}

/** What the plan says is most likely to bite */
async function focus() {
  // the connection drops right after Akhiri
  sql(`update sesi set status='berjalan', selesai_pada=null, durasi_detik=null where id=${S}; delete from sesi_kejadian where sesi_id=${S} and jenis='akhiri'`); await sleep(1300);
  const { page: p, close } = await start("adsHadir", D1920);
  await p.route("**/api/session/laporan?sesiId=*", (r) => r.abort());
  const dibaca = await txt(p, ".tl__now b");
  await click(p, ".hero__acts .hero__end"); await sleep(400);
  const hold = await p.locator("dialog[open] .btn--hold").boundingBox();
  await p.mouse.move(hold.x + 20, hold.y + 10); await p.mouse.down(); await sleep(1700); await p.mouse.up();
  expect("the connection drops right after Akhiri: the ended class shows", [await until(() => txt(p, ".hero__state"), "Sesi Selesai"), await n(p, ".desk"), await n(p, ".wrapup li")], ["Sesi Selesai", 5, 4]);
  // no answer from here on (each one corrects the page's clock), and ten minutes pass
  await p.route("**/api/**", (r) => r.abort());
  await p.evaluate(() => { const asli = Date.now.bind(Date); Date.now = () => asli() + 600_000; });
  for (let i = 0; i < 12; i++) { await wake(p); await sleep(400); } // draws again with each failed answer
  const per = (await p.locator(".room").innerText()).match(/meja per (\d\d:\d\d)/)?.[1] ?? null;
  expect("and says when the desks were last read, not the time now", per, dibaca);
  await close();
  // the next class starts while this one is still open
  ended();
  const a = await rekap("adsHadir");
  sql(`delete from sesi where id=900; insert into sesi select (jsonb_populate_record(s, '{"id":900,"slot":3,"mulai":"12:30","modul":2,"status":"berjalan","selesai_pada":null,"durasi_detik":null,"kode_masuk":null}')).* from sesi s where id=${S};
    update anggota set nama='Kelas Berikutnya' where kelompok_id=1`);
  await sleep(1300); await wake(a.page); await sleep(900);
  await desk(a.page, 1); await click(a.page, ".gp__tabs [role=tab]", { hasText: "Anggota" });
  expect("the next class starts: this one keeps its own students", [await txt(a.page, ".hero__state"), await txt(a.page, ".gp .rows li b"), await all(a.page, ".sesis .seg button")], ["Sesi Selesai", sql(`select nama from sesi_anggota where sesi_id=${S} and kelompok_nomor=1 order by nim limit 1`), ["Modul 2 · 12:30 · 5 kelompok"]]);
  // the same module runs, and its Kelompok 1 sends too
  sql(`update sesi set modul=1 where id=900; insert into telemetri_log (sesi_id,modul,kelompok_nomor,seq,tx,rx,delay_ms,nilai,dicatat_pada) values (900,1,1,1,'10:00:00:000','10:00:00:999',999,'{"led":1}',now())`); await sleep(1300);
  await click(a.page, ".gp__tabs [role=tab]", { hasText: "Data" }); await sleep(2500);
  expect("Data shows this class's readings, not the running one's", [(await all(a.page, ".gp .figs dd")).some((x) => /nyala/i.test(x)), (await all(a.page, ".gp .figs dd")).some((x) => x.startsWith("180")), /^Berhenti|^Papan|berhenti/.test(await txt(a.page, ".gp .lead"))], [false, true, true]);
  await click(a.page, ".sesis .seg button"); await sleep(900);
  expect("and the running one is one press away", [await txt(a.page, ".hero__state"), await a.page.evaluate(() => location.search)], ["Sesi Berjalan", ""]);
  sql(`update sesi set status='selesai', selesai_pada=now(), durasi_detik=2820 where id=900`); await sleep(1300);
  expect("someone ends that one too: its room stays, not the home", await until(async () => (await wake(a.page), txt(a.page, ".hero__state")), "Sesi Selesai", 7000), "Sesi Selesai");
  await a.close(); sql("delete from telemetri_log where sesi_id=900; delete from sesi where id=900");
  // a parallel session's groups are stored from 2 on and switched off when it ends
  sql(`update sesi set kelompok_dari=1, jumlah_kelompok=4 where id=${S}; update kelompok set aktif=false where nomor between 2 and 5`); await sleep(1300);
  const q = await rekap("adsHadir");
  await desk(q.page, 3);
  expect("an ended parallel session: its groups are there, from Kelompok 1", [(await all(q.page, ".desk .desk__open")).map((x) => x.match(/Kelompok \d/)?.[0]), await txt(q.page, "#h-gp")], [["Kelompok 1", "Kelompok 2", "Kelompok 3", "Kelompok 4"], "Kelompok 2"]);
  await q.close(); sql(`update sesi set kelompok_dari=0, jumlah_kelompok=5 where id=${S}; update kelompok set aktif=true where nomor between 2 and 5`);
  // no group of mine
  ended(NAS);
  const o = await rekap("asisten");
  expect("no group here: no score button, no promise about my group", [await stepBtn(o.page, 2), await band(o.page)], [null, "Sesi diakhiri oleh NAS pukul 10:07. Ruang dan papan berhenti."]);
  await o.close();
  // the day after
  rig("clock", "2026-12-02T03:00:00.000Z");
  const d = await rekap("adsHadir");
  expect("the day after: the limit names its day and is past", [(await step(d.page, 2))?.replace(/^.*?belum dikirim\. /, ""), await txt(d.page, ".hero__done .small")], ["Batas Selasa, 1 Des 23:59 sudah lewat: tercatat Lupa Input Nilai.", "Batas Kirim Nilai Selasa, 1 Des 23:59 sudah lewat."]);
  await d.close(); rig("clock", "2026-12-01T03:07:00.000Z");
}

const go = (f) => f().catch((e) => { failures.push(`${f.name} stopped: ${e.message.split("\n")[0]}`); console.log(`FAIL ${failures.at(-1)}`); });
const only = process.argv.slice(2); // e.g. `konsol-after.mjs resume next`; all of them without names
for (const f of [ends, scores, others, resume, next, edges, focus]) if (!only.length || only.includes(f.name)) await go(f);
await done();
