// Phase 2, page 05: the Serial workspace, the Live step, the upload sheet and the capture. Plan: docs/superpowers/plans/2026-12-22-v2-phase2-live.md.
// On instance 1: rig/rig -i 1 restore rich && rig/rig -i 1 session 2 2026-12-01, then RIG_INSTANCE=1 node slices/v2-build/live.mjs [scenario ...]
import { errors, expect, failures, rig, sleep, S, start, txt, all, n, click, desk, wide, done } from "./konsol-kit.mjs";
import { open, BASE } from "../../lib.mjs";
import { baris, fakeSerial, noSerial } from "./live-kit.mjs";
import { readFileSync } from "node:fs";

const sql = (q) => rig("psql", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-c", q).trim();
const until = async (f, want, ms = 7000) => { let v; for (let i = 0; i < ms / 250; i++) { v = await f(); if (want instanceof RegExp ? want.test(v ?? "") : JSON.stringify(v) === JSON.stringify(want)) return want instanceof RegExp ? true : v; await sleep(250); } return v; };
const D1920 = { w: 1920, h: 1080 };
const server = async (p) => (await p.evaluate(async () => Date.parse((await fetch("/api/session/now", { method: "HEAD" })).headers.get("date")))) + 7 * 3600e3;
/** [text stamped at `at`, its time of day]: the board's own milliseconds stay, so a send comes before its receive. */
const cap = (at, x) => { const m = /^\[\d+:\d+:\d+:(\d+)\]/.exec(x); const w = m ? at - (at % 1000) - 1000 + Number(m[1]) : Math.floor(at); return [m ? x.replace(m[0], `[${new Date(w).toISOString().slice(11, 23).replace(".", ":")}]`) : x, w % 86400e3]; };
/** What my group 3's laptop sends now, through the API and the room, stamped as the boards stamp it. */
const kirim = async (p, lines, ago = 0) => {
  const at = (await server(p)) - ago;
  const r = await p.evaluate((baris) => fetch("/api/session/cermin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ baris, siar: true, kelompok: 3 }) }).then((x) => x.json()), lines.map(([sumber, x]) => { const [teks, t] = cap(at, x); return { sumber, teks, t }; }));
  if (!r.ok) expect("the mirror takes the lines", r, "ok");
};
/** What group g's laptop sent `ago` ms before the page opens it. */
const lama = async (p, g, lines, ago) => {
  const at = (await server(p)) - ago;
  sql(`insert into serial_cermin (sesi_id,kelompok_nomor,sumber,teks,t) values ${lines.map(([s, x]) => { const [teks, t] = cap(at, x); return `(${S},${g},'${s}','${teks}',${t})`; }).join(",")}`);
};
const putaran = (m, i) => baris(m, i).flatMap((x, b) => x.split("\n").filter(Boolean).map((l) => [`b${b}`, l]));
const bersih = () => sql(`delete from serial_cermin where sesi_id=${S}; delete from telemetri_log where sesi_id=${S}`);
const data = async (p, g) => { await desk(p, g); await click(p, ".gp__tabs [role=tab]", { hasText: "Data" }); };
const buka = async (p, g) => { await data(p, g); await click(p, ".gacts .btn", { hasText: "Buka Serial Monitor" }); };
const pill = (p) => txt(p, ".ws-dlg .ws__pill");
const log = (p) => all(p, ".ws-dlg .slog li:not(.gap) .msg");
const alat = (p, name) => click(p, ".ws-dlg .ws__tools button", { hasText: name });
const unduh = async (p, sel, opt) => { const [d] = await Promise.all([p.waitForEvent("download", { timeout: 5000 }).catch(() => null), p.locator(sel, opt).first().click()]); return d && { nama: d.suggestedFilename(), isi: readFileSync(await d.path(), "utf8").replace(/^\uFEFF/, "") }; };

// ---- The module's Live step
/** The step as `role` sees it. A praktikan has the steps before it finished in this browser. */
const langkah = async (role, m, { serial = fakeSerial, q = "", ...o } = {}) => {
  const s = await open(role, { ...D1920, ...o }); await serial(s.page.context()); s.page.setDefaultTimeout(5000);
  s.page.on("pageerror", (e) => e.message.startsWith("Transition was skipped") || errors.push(e.message));
  await s.page.context().addInitScript(([k]) => { const v = ["modul", "brief", "setup", "code"]; if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ lihat: v, selesai: v })); }, [`iris-langkah-s${S}-m${m}`]);
  await s.page.goto(`${BASE}/modules/${m}?${q}step=live`, { waitUntil: "domcontentloaded" });
  await s.page.waitForSelector(".live .ws", { timeout: 12000 }).catch(() => failures.push(`${role} ${m} ${q}: no Live step`)); await sleep(1200);
  return { ...s, close: async () => { await s.page.unrouteAll({ behavior: "ignoreErrors" }); await s.close(); } };
};
const lencana = (p) => txt(p, ".pp__head .badge");
const papan = (p) => all(p, ".pp .ws__board .small");
const tombol = (p, i) => all(p, `.pp .ws__board:nth-child(${i + 1}) .btn`);
const tekan = (p, i, t) => click(p, `.pp .ws__board:nth-child(${i + 1}) .btn`, { hasText: t });
const sambung = async (p, i, port = i) => { await p.evaluate((x) => window.__pick(x), port); await tekan(p, i, /^(Hubungkan|Hubungkan ke Laptopku)$/); };
/** Round after round, as boards print: Module 1 pairs its lines by what came in between. */
const cetak = (p, m, a, b = a) => p.evaluate(async (r) => { for (const [x, y] of r) { x.split("\n").forEach((l) => l && window.__ports[0].emit(l)); y && window.__ports[1].emit(y); await new Promise((ok) => setTimeout(ok, 30)); } }, Array.from({ length: b - a + 1 }, (_, i) => baris(m, a + i)));
const modul = (m) => sql(`update sesi set modul=${m} where id=${S}`);
const lp = (p) => txt(p, ".live .ws__pill");
const lg = (p) => all(p, ".live .slog li:not(.gap) .msg");
const up = (p) => p.$$eval("dialog.dlg[open] .upsteps li", (x) => x.map((e) => `${e.dataset.k}:${e.dataset.s ?? ""}`));
const aksi = (p) => all(p, "dialog.dlg[open] .dlg__acts .btn");
const dlg = (p, t) => click(p, "dialog.dlg[open] .btn", { hasText: t });

const SCENARIOS = {
  /** A praktikan's boards: every state of a row, and that the lines reach the session. */
  async boards() {
    bersih(); modul(1);
    const { page: p, close } = await langkah("praktikan", 1);
    expect("nothing plugged in: said everywhere, with what to do", [await lencana(p), await papan(p), await tombol(p, 0), await lp(p), await txt(p, ".live .ws__none b")], ["2 belum tersambung", ["Belum tersambung", "Belum tersambung"], ["Hubungkan", "Unggah"], "Belum ada baris", "Papan belum tersambung"]);
    await click(p, ".pp__head .btn", { hasText: "Cara Menyambung" }); expect("Cara Menyambung", [await txt(p, "dialog.dlg[open] h2"), await n(p, "dialog.dlg[open] .howto li")], ["Cara Menyambung", 3]); await dlg(p, "Mengerti");
    await sambung(p, 0); expect("one board", [await lencana(p), (await papan(p))[0], await tombol(p, 0)], ["1 belum tersambung", "Tersambung · 115200 baud · menunggu waktu PC", ["Unggah", "Kirim Waktu PC", "Mulai Ulang Papan", "Putuskan"]]);
    expect("connected, no line yet: why that can be", [await txt(p, ".live .ws__none b"), (await n(p, ".live .ws__none li")) > 1], ["Tersambung, tapi belum ada baris", true]);
    await tekan(p, 0, "Kirim Waktu PC"); expect("Kirim Waktu PC writes the clock to the board", /\d\d:\d\d:\d\d/.test(await p.evaluate(() => window.__ports[0].wrote)), true);
    await sambung(p, 1, 0); expect("the same port for the other row: the first lets go", [await papan(p), await lencana(p)], [["Belum tersambung", "Tersambung · 115200 baud · menunggu waktu PC"], "1 belum tersambung"]);
    await sambung(p, 0, 1); expect("both", await lencana(p), "Semua tersambung");
    await tekan(p, 0, "Putuskan"); await tekan(p, 1, "Putuskan"); await sambung(p, 0); await sambung(p, 1);
    await cetak(p, 1, 1, 6); expect("their lines flow", [await until(() => lp(p), "Data Asli · mengalir"), (await lg(p)).length, await all(p, ".live .ws__src button")], ["Data Asli · mengalir", 18, ["Gabungan", "Central", "Peripheral"]]);
    expect("the figures", await all(p, ".live .ws__figs dd"), ["Mati", "37 ms", "19 ms", "18"]);
    expect("the lines and the readings reach the session", [await until(() => Number(sql(`select count(*) from serial_cermin where sesi_id=${S} and kelompok_nomor=1`)), 18, 14000), await until(() => Number(sql(`select count(*) from telemetri_log where sesi_id=${S} and kelompok_nomor=1 and modul=1`)) > 0, true, 14000)], [18, true]);
    expect("and the card says so", await until(() => txt(p, ".pp > .small"), /^\d+ bacaan terkirim ke asisten$/, 12000), true);
    await tekan(p, 0, "Mulai Ulang Papan"); expect("Mulai Ulang Papan pulses the board and says when", [(await p.evaluate(() => window.__ports[0].signals)) >= 2, /^Dimulai ulang \d\d:\d\d\.$/.test((await papan(p))[0])], [true, true]);
    await p.evaluate(() => window.__ports[1].pull()); await sleep(400);
    expect("the cable comes out: that board, not the other", [(await papan(p))[1], (await tombol(p, 1)), (await txt(p, ".live .ws__id .small")).includes("Papan 2 · Peripheral terputus")], ["Terputus. Hubungkan lagi.", ["Hubungkan", "Unggah"], true]);
    await p.evaluate(() => { window.__ports[1].busy = true; }); await sambung(p, 1); expect("another app holds the port", (await papan(p))[1], "Port sedang dipakai aplikasi lain. Tutup Serial Monitor di Arduino IDE dulu, lalu tekan Hubungkan.");
    await p.evaluate(() => { window.__ports[1].busy = false; }); await sambung(p, 1); expect("free again: connected, its lines kept", [await lencana(p), (await lg(p)).length], ["Semua tersambung", 18]);
    expect("a praktikan has no Lapisan and no group choice", [await n(p, ".live__top"), (await all(p, ".live .ws__head .btn"))], [0, ["Tangkap 5 Data"]]);
    await click(p, "[id^=step-code]"); await sleep(900); await click(p, "[id^=step-live]"); await sleep(1200);
    expect("the step left and opened again: ready to connect", [await lencana(p), await wide(p)], ["2 belum tersambung", 0]);
    await sambung(p, 0); expect("and it connects", await lencana(p), "1 belum tersambung");
    await close();
  },
  /** The two boards the other way round: rows, uploads and the asisten's view follow what they print. */
  async swap() {
    bersih(); modul(3); let o = await langkah("adsHadir", 3, { q: "lihat=3&" }), p = o.page; const nama = (q) => all(p, `${q} .ws__board b`);
    const tukar = (a, b) => p.evaluate((r) => r.forEach(([x, y]) => { window.__ports[1].emit(x); window.__ports[0].emit(y); }), Array.from({ length: b - a + 1 }, (_, i) => baris(3, a + i)));
    await sambung(p, 0); await p.evaluate((x) => window.__ports[0].emit(x), baris(3, 1)[1]); expect("one board, plugged into the other row", await until(() => nama(".pp"), ["Papan 2 · Subscriber", "Papan 1 · Publisher"]), ["Papan 2 · Subscriber", "Papan 1 · Publisher"]);
    await sambung(p, 1); await tukar(2, 5); await until(() => nama(".pp"), ["Papan 2 · Subscriber", "Papan 1 · Publisher"]); await tekan(p, 0, "Unggah"); expect("Unggah writes what the row says", await txt(p, "dialog.dlg[open] h2"), "Unggah ke Papan 2 · Subscriber"); await dlg(p, "Batal");
    expect("the figures still pair", (await all(p, ".live .ws__figs dd"))[0], "55 %"); await until(() => Number(sql(`select count(*) from serial_cermin where sesi_id=${S} and kelompok_nomor=3`)) >= 8, true, 14000); await o.close();
    o = await start("adsHadir", D1920, (pg) => fakeSerial(pg.context())); p = o.page; await buka(p, 3); expect("the Konsol names them the same way", [await nama(".ws-dlg"), await all(p, '.ws-dlg .slog li[data-src="b0"] .src').then((x) => [...new Set(x)])], [["Papan 2 · Subscriber", "Papan 1 · Publisher"], ["Subscriber"]]); await o.close(); modul(1); bersih();
  },
  /** Who sees what. */
  async roles() {
    bersih(); modul(1);
    let o = await langkah("praktikan", 1, { serial: noSerial }); let p = o.page;
    expect("no Web Serial: said, nothing to press", [await lencana(p), await n(p, ".pp .ws__boards"), await txt(p, ".live .ws__none b"), (await txt(p, ".pp__none")).startsWith("Menyambungkan papan butuh Chrome atau Edge di laptop.")], ["Tidak bisa di peramban ini", 0, "Peramban ini tidak bisa membaca papan", true]); await o.close();
    o = await langkah("adsHadir", 1, { q: "lihat=3&" }); p = o.page;
    expect("the asisten of group 3 acts for it", [await txt(p, ".live .ws h2"), await n(p, ".pp"), await all(p, ".live .ws__head .btn"), await txt(p, ".ws__saved"), await n(p, ".live__top")], ["Serial Monitor · Kelompok 3", 1, ["Lapisan", "Tangkap 5 Data"], "Belum ada tangkapan", 0]);
    await sambung(p, 0); await cetak(p, 1, 1, 2);
    expect("its lines are stored for group 3", await until(() => Number(sql(`select count(*) from serial_cermin where sesi_id=${S} and kelompok_nomor=3`)), 4, 14000), 4); await o.close();
    bersih(); o = await langkah("adsHadir", 1, { q: "lihat=2&" }); p = o.page;
    expect("another group: only to look at", [await txt(p, ".live .ws h2"), await n(p, ".pp"), await all(p, ".live .ws__head .btn"), await txt(p, ".live .ws__none b")], ["Serial Monitor · Kelompok 2", 0, ["Lapisan"], "Belum ada baris dari laptop kelompok"]); await o.close();
    o = await langkah("adsHadir", 1); p = o.page;
    expect("the module itself: practice, said in words", [await all(p, ".live__top button"), await txt(p, ".live__top .small"), await lp(p), await all(p, ".live .ws__head .btn")], [["1", "2", "3", "4", "5"], "Latihan: tidak ada yang disimpan ke sesi mana pun.", "Simulasi", ["Lapisan"]]);
    await click(p, ".live__top button", { hasText: "4" }); expect("another group", await txt(p, ".live .ws h2"), "Serial Monitor · Kelompok 4");
    await sambung(p, 0); await sambung(p, 1); await cetak(p, 1, 1, 3); await until(() => lp(p), "Data Asli · mengalir"); await sleep(4000);
    expect("a board in practice shows its own lines and saves nothing", [await lp(p), (await lg(p)).length, sql(`select count(*) from serial_cermin where sesi_id=${S}`), sql(`select count(*) from telemetri_log where sesi_id=${S}`)], ["Data Asli · mengalir", 9, "0", "0"]);
    await click(p, ".live .ws__head .btn", { hasText: "Lapisan" }); expect("Lapisan opens", [await txt(p, "dialog.dlg[open] h2"), (await n(p, "dialog.dlg[open] h2")) > 1], ["Lapisan", true]); await o.close();
    modul(4); o = await langkah("adsHadir", 4, { q: "lihat=3&" }); p = o.page;
    expect("Modul 4: the Beacon is optional", [await lencana(p), await papan(p)], ["1 belum tersambung", ["Opsional, Hunter sudah cukup", "Belum tersambung"]]);
    await sambung(p, 1); expect("the Hunter alone is enough", await lencana(p), "Semua tersambung"); await o.close(); modul(1);
    o = await langkah("adsHadir", 1, { q: "proyektor=3&" }); p = o.page;
    expect("the projector: as the group sees it", [await txt(p, ".live .ws h2"), await n(p, ".live__top"), (await all(p, ".live .ws__head .btn")).includes("Lapisan")], ["Serial Monitor · Kelompok 3", 0, false]); await o.close();
    // two sessions at once: this one's groups are stored from 6
    const dulu = sql(`select id||':'||kelompok_id from sesi_asisten where sesi_id=${S} and asisten_nim='999000000023'`);
    try {
      sql(`update sesi set kelompok_dari=5 where id=${S}; insert into kelompok (nomor,nama,aktif) select n,'Kelompok '||n,true from generate_series(6,10) n on conflict (nomor) do update set aktif=true; update sesi_asisten set kelompok_id=(select id from kelompok where nomor=8) where sesi_id=${S} and asisten_nim='999000000023'`);
      await sleep(1500); o = await langkah("adsHadir", 1, { q: "lihat=8&" }); p = o.page;
      expect("a parallel session, stored group 8: read as 3, and mine", [await txt(p, ".live .ws h2"), await n(p, ".pp")], ["Serial Monitor · Kelompok 3", 1]);
      await sambung(p, 0); await cetak(p, 1, 1, 1); expect("its lines are stored for 8", await until(() => sql(`select string_agg(distinct kelompok_nomor::text,',') from serial_cermin where sesi_id=${S}`), "8", 14000), "8"); await o.close();
    } finally {
      const [id, k] = dulu.split(":"); sql(`update sesi set kelompok_dari=0 where id=${S}; update sesi_asisten set kelompok_id=${k} where id=${id}; update kelompok set aktif=false where nomor between 6 and 10`); bersih();
    }
  },
  /** The upload sheet: the settings, the stages of each kind of board, and what fails. */
  async upload() {
    bersih(); modul(3);
    let o = await langkah("adsHadir", 3, { q: "lihat=3&" }), p = o.page;
    await tekan(p, 0, "Unggah"); expect("it opens on the settings", [await txt(p, "dialog.dlg[open] h2"), await all(p, "dialog.dlg[open] .fld label"), await aksi(p), await txt(p, "dialog.dlg[open] .upform > .small")], ["Unggah ke Papan 1 · Publisher", ["Nama Wi-Fi", "Kata Sandi Wi-Fi"], ["Batal", "Unggah"], "Kode ini untuk Kelompok 3."]);
    await dlg(p, /^Unggah$/); expect("an empty name: said under the field, which gets the focus", [await txt(p, "dialog.dlg[open] .fld__error"), await p.evaluate(() => document.activeElement.name)], ["Nama Wi-Fi belum diisi.", "ssid"]);
    await p.fill("[name=ssid]", "HP Laras"); await p.fill("[name=password]", "pendek"); await dlg(p, /^Unggah$/); expect("a short password", await txt(p, "dialog.dlg[open] .fld__error"), "Kata sandi Wi-Fi minimal 8 karakter, atau kosongkan untuk jaringan terbuka.");
    await click(p, "dialog.dlg[open] .upform__pw button"); expect("the password can be shown", await p.getAttribute("[name=password]", "type"), "text");
    await p.fill("[name=password]", "12345678"); await p.evaluate(() => { window.__pick(0); window.__ports[0].lama = 60; });
    await dlg(p, /^Unggah$/); expect("a Pico: written, never built", [await until(() => up(p), ["write:now", "done:"]), await aksi(p)], [["write:now", "done:"], ["Tutup"]]);
    await dlg(p, "Tutup"); expect("closed while it writes: the row and the card go on saying it", [await n(p, "dialog.dlg[open]"), /^Mengunggah · menulis ke papan \d+%$/.test((await papan(p))[0]), await tombol(p, 0), await lencana(p)], [0, true, ["Lihat Proses"], "Mengunggah ke Papan 1 · Publisher"]);
    const tanya = await p.evaluate(() => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; }); expect("leaving the page now asks first", tanya, true);
    await tekan(p, 0, "Lihat Proses"); expect("opened again, still at it", (await up(p))[0], "write:now");
    await p.evaluate(() => { window.__ports[0].lama = 0; }); expect("written to the end", [await until(() => up(p), ["write:done", "done:done"], 20000), (await p.evaluate(() => window.__ports[0].file)) > 500, await txt(p, "dialog.dlg[open] .dlg__left")], [["write:done", "done:done"], true, "Papan 1 · Publisher menjalankan kode jurnal."]);
    await dlg(p, "Tutup"); expect("the board is connected again, and leaving asks nothing", [(await papan(p))[0], await p.evaluate(() => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })], ["Tersambung · 115200 baud", false]);
    await tekan(p, 1, "Unggah"); expect("the other board starts clean, the settings kept", [await txt(p, "dialog.dlg[open] h2"), await up(p), await p.inputValue("[name=ssid]")], ["Unggah ke Papan 2 · Subscriber", [], "HP Laras"]);
    await p.evaluate(() => { window.__pick(1); window.__ports[1].putusDi = 5; }); await dlg(p, /^Unggah$/);
    expect("the cable comes out while writing: which stage, what to do", [await until(() => up(p), ["write:fail", "done:"], 9000), await txt(p, "dialog.dlg[open] .upfail p"), await aksi(p)], [["write:fail", "done:"], "Penulisan main.py ke Pico terputus. Tutup Thonny, cabut dan colok lagi Pico-nya, lalu coba lagi.", ["Ubah Pengaturan", "Tutup", "Coba Lagi"]]);
    await click(p, "dialog.dlg[open] .disc"); expect("Detail Teknis", await n(p, "dialog.dlg[open] .uplog"), 1);
    await dlg(p, "Tutup"); expect("the row says so; the other board is untouched", [await papan(p), await tombol(p, 1), await lencana(p)], [["Tersambung · 115200 baud", "Gagal mengunggah."], ["Lihat dan Coba Lagi"], "Unggah gagal"]);
    await tekan(p, 1, "Lihat dan Coba Lagi"); await p.evaluate(() => { window.__ports[1].putusDi = 0; }); await dlg(p, "Coba Lagi"); expect("Coba Lagi writes it from the start", await until(() => up(p), ["write:done", "done:done"], 20000), ["write:done", "done:done"]);
    await dlg(p, "Tutup"); await p.evaluate(() => { window.__ports[0].file = 0; window.__ports[0].lama = 0; window.__ports[1].file = 0; window.__ports[1].lama = 300; });
    await tekan(p, 1, "Unggah"); await dlg(p, /^Unggah$/); await until(async () => (await up(p))[0], "write:now"); await dlg(p, "Tutup"); await tekan(p, 0, "Unggah"); await dlg(p, /^Unggah$/); await until(() => up(p), ["write:done", "done:done"], 20000);
    expect("one of two uploads ends: leaving still asks for the other", await p.evaluate(() => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; }), true); await dlg(p, "Tutup"); await p.evaluate(() => { window.__ports[1].lama = 0; }); await until(async () => (await tombol(p, 1)).includes("Putuskan"), true, 20000);
    // the sheet's owner leaves while a board is being written: the write ends, and its end is said
    await tekan(p, 0, "Unggah"); await p.evaluate(() => { window.__ports[0].file = 0; window.__ports[0].lama = 250; }); await dlg(p, /^Unggah$/); await until(async () => (await up(p))[0], "write:now"); await dlg(p, "Tutup"); await click(p, "[id^=step-code]"); await sleep(600);
    await click(p, "[id^=step-live]"); await sleep(1200); await sambung(p, 0); expect("back while it is still being written: said, not blamed on another app", (await papan(p))[0], "Papan ini sedang ditulis dari baris lain. Tunggu sampai selesai, lalu coba lagi."); await click(p, "[id^=step-code]");
    expect("the step left in the middle: the write goes on and says how it ended", await until(() => p.evaluate(() => document.body.innerText.includes("Papan 1 · Publisher: kode jurnal sudah ditulis.")), true, 25000), true); await o.close();

    modul(1); o = await langkah("praktikan", 1); p = o.page; let jawab = { ok: false, kode: "belum_lengkap" }, status = [];
    await p.route("**/api/session/bangun", (r) => r.fulfill({ json: jawab })); await p.route("**/api/session/bangun-status*", (r) => r.fulfill({ json: status.length > 1 ? status.shift() : status[0] }));
    await tekan(p, 0, "Unggah"); expect("Modul 1 has nothing to fill in", [await n(p, "dialog.dlg[open] input"), await txt(p, "dialog.dlg[open] .upform")], [0, "Kode ini untuk Kelompok 1."]);
    await dlg(p, /^Unggah$/); expect("the blanks are not done: refused, and why", [await until(() => up(p), ["build:fail", "dl:", "erase:", "write:", "done:"]), await txt(p, "dialog.dlg[open] .upfail p")], [["build:fail", "dl:", "erase:", "write:", "done:"], "Rumpang di langkah Kode belum benar semua. Selesaikan dulu, baru unggah kodenya ke papan."]);
    jawab = { ok: true, kind: "esp32", id: "x", state: "queued", pos: 2 }; status = [{ ok: true, state: "queued", pos: 2 }]; await dlg(p, "Coba Lagi");
    expect("in the queue, with its place", [await until(() => up(p), ["queue:now", "build:", "dl:", "erase:", "write:", "done:"]), (await all(p, "dialog.dlg[open] .upsteps li"))[0], await aksi(p)], [["queue:now", "build:", "dl:", "erase:", "write:", "done:"], "Antre, giliran ke-2", ["Batal"]]);
    await dlg(p, "Batal"); expect("Batal stops a build: back to the start, no failure", [await until(() => aksi(p), ["Batal", "Unggah"]), await n(p, "dialog.dlg[open] .upfail")], [["Batal", "Unggah"], 0]);
    await dlg(p, "Batal"); await sleep(400); expect("and the row and the card are as before", [(await papan(p))[0], await tombol(p, 0), await lencana(p)], ["Belum tersambung", ["Hubungkan", "Unggah"], "2 belum tersambung"]); await tekan(p, 0, "Unggah");
    status = [{ ok: true, state: "failed", kode: "galat_kompilasi", log: "error: 'LED' was not declared" }]; await dlg(p, /^Unggah$/); await until(() => n(p, "dialog.dlg[open] .upfail"), 1);
    await click(p, "dialog.dlg[open] .disc"); expect("a failed build shows the compiler's words", [await txt(p, "dialog.dlg[open] .upfail p"), await txt(p, "dialog.dlg[open] .uplog")], ["Kode gagal dibangun. Catatan kompiler ada di bawah.", "error: 'LED' was not declared"]);
    jawab = { ok: true, kind: "esp32", id: "x", state: "queued", pos: 1 }; status = [{ ok: true, state: "running" }]; let ambil = 0; await p.route("**/api/session/bangun-berkas*", (r) => { ambil++; return r.fulfill({ status: 404, body: "" }); });
    await dlg(p, "Coba Lagi"); await until(async () => (await up(p))[0], "build:now"); await click(p, "dialog.dlg[open] .dlg__head .icon-btn"); await sleep(300); await click(p, "[id^=step-code]"); await sleep(300); status = [{ ok: true, state: "done" }];
    expect("the step left while the code is still being built: cancelled, and said; nothing reaches the board", [await until(() => p.evaluate(() => document.body.innerText.includes("Papan 1 · Central: Dibatalkan.")), true), ambil, await p.evaluate(() => window.__ports[0].wrote ?? "")], [true, 0, ""]); await o.close();

    modul(4); o = await langkah("adsHadir", 4, { q: "lihat=3&" }); p = o.page; await p.route("**/api/session/perburuan*", (r) => r.fulfill({ json: { ok: true, kunciPapan: "HD9LAUK9", hotspot: { ssid: "HP Mira", sandi: "rahasia88" } } })); await p.reload(); await p.waitForSelector(".live .ws"); await sleep(1500);
    await tekan(p, 1, "Unggah"); expect("Modul 4: the key and the hotspot fill themselves", [await p.inputValue("[name=key]"), await p.inputValue("[name=ssid]"), (await all(p, "dialog.dlg[open] .fld .small")).at(-1)], ["HD9LAUK9", "HP Mira", "Diisi otomatis dari langkah Perburuan."]); await o.close();
    o = await langkah("adsHadir", 4); p = o.page; await tekan(p, 1, "Unggah"); await click(p, "dialog.dlg[open] .seg button", { hasText: "2" }); expect("practice picks the group in the sheet", [await p.getAttribute('dialog.dlg[open] .seg button[aria-label="Kelompok 2"]', "aria-pressed"), await txt(p, "dialog.dlg[open] .dlg__left")], ["true", "Latihan: tidak ada yang disimpan ke sesi mana pun."]); await o.close();

    // the Konsol: a board on the assistant's own laptop
    bersih(); modul(3); o = await start("adsHadir", D1920, (pg) => fakeSerial(pg.context())); p = o.page; await lama(p, 3, putaran(3, 1), 60e3); await buka(p, 3); const sp = (i) => `.ws-dlg .ws__board:nth-child(${i + 1}) .btn`;
    expect("the Konsol, my group: the laptop's last line, and my own port", [(await all(p, ".ws-dlg .ws__board .small")).every((x) => x.startsWith("Baris terakhir")), await all(p, sp(0))], [true, ["Hubungkan ke Laptopku", "Unggah"]]);
    await click(p, sp(0), { hasText: "Hubungkan" }); await cetak(p, 3, 5, 6); expect("connected here: its lines, not the mirror's", [(await all(p, ".ws-dlg .ws__board .small"))[0], await until(async () => (await all(p, '.ws-dlg .slog li[data-src="b0"] .msg')).length, 2)], ["Tersambung · 115200 baud", 2]);
    await click(p, sp(1), { hasText: "Unggah" }); expect("the upload sheet opens over it", await txt(p, "dialog.dlg[open] h2"), "Unggah ke Papan 2 · Subscriber"); await p.keyboard.press("Escape"); await sleep(300);
    await p.keyboard.press("Escape"); await sleep(400); await buka(p, 2); expect("not my group: no ports, no upload", await n(p, ".ws-dlg .ws__board .btn"), 0); await o.close(); modul(1);
  },
  /** A group that went quiet while nobody looked: old lines are old, also when they are fetched on top of kept ones. */
  async reopen() {
    bersih(); modul(1); const o = await start("adsHadir", D1920), p = o.page; const taruh = async (ago, i) => { const at = (await server(p)) - ago; const rows = baris(1, i).flatMap((x, b) => x.split("\n").map((l) => cap(at, l)).map(([t, w]) => `(${S},2,'b${b}','${t}',${w})`)); sql(`insert into serial_cermin (sesi_id,kelompok_nomor,sumber,teks,t) values ${rows.join(",")}`); };
    await taruh(900e3, 1); await buka(p, 2); expect("first look, fifteen minutes later", await pill(p), "Tidak ada data baru"); await p.keyboard.press("Escape"); await sleep(400);
    await taruh(300e3, 2); await click(p, ".gacts .btn", { hasText: "Buka Serial Monitor" }); await sleep(2500);
    expect("opened again: the newer lines are five minutes old, and it says so", [await pill(p), (await log(p)).length, /sudah 5 menit/.test(await txt(p, ".ws-dlg .slog .gap"))], ["Tidak ada data baru", 6, true]); await o.close(); bersih();
  },
  /** Tangkap 5 Data: the journal's own table, saved once. */
  async capture() {
    bersih(); sql(`delete from jurnal_tangkapan where sesi_id=${S}`); modul(3); const baru = () => sql(`select jenis||':'||count(*) from jurnal_tangkapan where sesi_id=${S} group by jenis order by jenis`);
    let o = await langkah("praktikan", 3), p = o.page; await p.context().grantPermissions(["clipboard-read", "clipboard-write"]); await sambung(p, 0); await sambung(p, 1);
    expect("nothing to capture yet", await p.isDisabled(".live .ws__head .btn--primary"), true); await cetak(p, 3, 1, 7); await sleep(600);
    await click(p, ".live .ws__head .btn--primary"); expect("the five newest complete records, in the journal's own columns", [await n(p, "dialog.dlg[open] tbody tr"), (await all(p, "dialog.dlg[open] th span")).slice(0, 5), /Diambil \d\d:\d\d:\d\d · 5 data terakhir yang lengkap$/.test(await txt(p, "dialog.dlg[open] .dlg__head .small"))], [5, ["Percobaan ke-...", "No. sampel", "Posisi", "Waktu publish", "Waktu terima"], true]);
    const isi = () => all(p, "dialog.dlg[open] tbody tr td:nth-child(2)"); const satu = await isi(); await cetak(p, 3, 8, 9); await sleep(500); expect("still while the stream goes on", await isi(), satu);
    await dlg(p, "Salin, siap"); expect("copied", (await p.evaluate(() => navigator.clipboard.readText())).split("\n").length >= 6, true); const c = await unduh(p, "dialog.dlg[open] .btn", { hasText: "Unduh CSV" }); expect("the file", c?.nama, "tangkapan-modul3-kelompok1.csv");
    await dlg(p, "Simpan ke Jurnal"); expect("saved: said here, it stays open, and once is enough", [await until(() => txt(p, "dialog.dlg[open] .dlg__left"), "Tersimpan di jurnalmu."), await p.isDisabled("dialog.dlg[open] .dlg__acts .btn--primary"), baru()], ["Tersimpan di jurnalmu.", true, "paket:1"]);
    expect("the count rises and the step is done", [await until(() => txt(p, ".ws__saved"), "1 tangkapan tersimpan"), await until(() => p.$eval("#step-live", (e) => e.dataset.st ?? ""), "ok")], ["1 tangkapan tersimpan", "ok"]);
    await dlg(p, "Tangkap Ulang"); expect("Tangkap Ulang takes the newest", [(await isi()).at(-1), await p.isDisabled("dialog.dlg[open] .dlg__acts .btn--primary")], ["9", false]);
    await p.route("**/api/session/tangkapan", (r) => (r.request().method() === "POST" ? r.fulfill({ json: { ok: false, kode: "tidak_ada_sesi" } }) : r.continue())); await dlg(p, "Simpan ke Jurnal");
    expect("refused: said, and still there to save", [await until(() => p.evaluate(() => document.body.innerText.includes("Sesi modul ini belum berjalan, jadi tangkapan belum bisa disimpan.")), true), await p.isDisabled("dialog.dlg[open] .dlg__acts .btn--primary"), baru()], [true, false, "paket:1"]); await o.close();
    sql(`delete from jurnal_tangkapan where sesi_id=${S}`); modul(4); o = await langkah("adsHadir", 4, { q: "lihat=3&" }); p = o.page; await sambung(p, 1); await sambung(p, 0); await cetak(p, 4, 1, 6); await sleep(600);
    await click(p, ".live .ws__head .btn--primary"); await click(p, "dialog.dlg[open] [role=tab]", { hasText: "Tabel Jarak" }); expect("Modul 4 has the distances too", await n(p, "dialog.dlg[open] tbody tr"), 3);
    await p.fill("dialog.dlg[open] .jin >> nth=0", "2,5"); await click(p, "dialog.dlg[open] .capmark .btn"); expect("Tandai puts the smoothed RSSI in its row", /^-6\d\.4$/.test((await all(p, "dialog.dlg[open] tbody tr:first-child td"))[2]), true);
    await p.keyboard.press("Escape"); await sleep(300); await click(p, ".live .ws__head .btn--primary"); await click(p, "dialog.dlg[open] [role=tab]", { hasText: "Tabel Jarak" }); expect("closed and opened between two places: the marks stay", await p.inputValue("dialog.dlg[open] .jin >> nth=0"), "2,5");
    await dlg(p, "Simpan ke Jurnal"); expect("both tables saved, under the asisten's name", [await until(() => txt(p, "dialog.dlg[open] .dlg__left"), "Tersimpan atas namamu dan tampil di jurnal kelompok."), baru(), sql(`select distinct nim from jurnal_tangkapan where sesi_id=${S}`)], ["Tersimpan atas namamu dan tampil di jurnal kelompok.", "jarak:1\npaket:1", "999000000023"]);
    await o.close(); sql(`delete from jurnal_tangkapan where sesi_id=${S}`); bersih(); modul(1);
  },
  /** The mirror of a group's boards, opened from its Data part. */
  async ws() {
    bersih();
    const { page: p, close } = await start("adsHadir", D1920);
    await buka(p, 3);
    expect("it opens over the Konsol", [await n(p, "dialog.ws-dlg[open]"), await txt(p, ".ws h2")], [1, "Serial Monitor · Kelompok 3"]);
    expect("nothing mirrored: it says so and what to do, with nothing to press", [await pill(p), (await txt(p, ".ws__none b")), await n(p, ".ws__figs"), await p.locator(".ws__tools :is(button,input):enabled").count()], ["Belum ada baris", "Belum ada baris dari laptop kelompok", 0, 0]);
    for (let i = 1; i <= 6; i++) await kirim(p, putaran(1, i), 7000 - i * 1000);
    expect("lines arrive: flowing", await until(() => pill(p), "Data Asli · mengalir"), "Data Asli · mengalir");
    expect("each line once, the stamp out of the text", [(await log(p)).length, (await log(p)).some((x) => x.includes("[")), /^\d\d:\d\d:\d\d$/.test(await txt(p, ".slog time"))], [18, false, true]);
    expect("its boards by name", [await all(p, ".ws__src button"), [...new Set(await all(p, ".slog .src"))].sort()], [["Gabungan", "Central", "Peripheral"], ["Central", "Peripheral"]]);
    expect("the module's figures", await all(p, ".ws__figs dt"), ["LED", "Delay round-trip", "Delay satu arah", "Baris per menit"]);
    expect("with values from the lines", await all(p, ".ws__figs dd"), ["Mati", "37 ms", "19 ms", "18"]);
    await alat(p, "Peripheral"); expect("one source", (await log(p)).length, 6);
    await alat(p, "Gabungan"); await p.fill(".ws__find input", "round-trip"); await sleep(200);
    expect("a search", (await log(p)).length, 6);
    await p.fill(".ws__find input", "zzz"); await sleep(200); expect("without a hit", await all(p, ".slog .gap"), ["Tidak ada baris yang cocok."]);
    await p.fill(".ws__find input", ""); await kirim(p, [["b0", "OSError: -2"]]);
    expect("an error is marked", await until(() => all(p, '.slog li[data-kind="err"] .msg'), ["OSError: -2"]), ["OSError: -2"]);
    await click(p, ".ws .switch"); expect("Hanya galat", await log(p), ["OSError: -2"]); await click(p, ".ws .switch");
    const l = await unduh(p, ".ws__tools button", { hasText: "Unduh Log" });
    expect("Unduh Log: what is shown", [l?.nama, l?.isi.split("\n").length, /^\d\d:\d\d:\d\d Central Tombol/.test(l?.isi ?? "")], ["kelompok3-serial.txt", 19, true]);
    await alat(p, "Jeda"); await kirim(p, putaran(1, 7)); await sleep(3000);
    expect("Jeda freezes the view, lines still arrive", [await pill(p), (await log(p)).length], ["Dijeda · baris tetap masuk", 19]);
    await alat(p, "Lanjutkan"); expect("Lanjutkan shows them", (await until(async () => (await log(p)).length, 22)), 22);
    await alat(p, "Bersihkan"); expect("Bersihkan says so", [await n(p, ".slog .msg"), /^Dibersihkan dari layar pukul \d\d:\d\d:\d\d\. Baris baru tetap masuk\.$/.test(await txt(p, ".slog .gap"))], [0, true]);
    await kirim(p, putaran(1, 8)); expect("and new lines come in", await until(async () => (await log(p)).length, 3), 3);
    const c = await unduh(p, ".ws__side button", { hasText: "Unduh CSV" });
    expect("Unduh CSV", [c?.nama, c?.isi.split("\n")[0], c?.isi.split("\n").length], ["kelompok3-bacaan.csv", "#,LED,Kirim,Terima,Delay (ms)", 9]);
    await p.context().grantPermissions(["clipboard-read", "clipboard-write"]); await click(p, ".ws__side button", { hasText: "Salin Tabel" });
    expect("Salin Tabel", (await p.evaluate(() => navigator.clipboard.readText())).split("\n").length, 9);
    expect("Bacaan shows five, Alur Pesan the last ten at most", [await n(p, ".ws .ttab tbody tr"), await n(p, ".ws__flow li")], [5, 8]);
    await click(p, ".ws__fig"); expect("a figure opens its chart over the sheet", [await n(p, "dialog.dlg[open]"), await txt(p, "dialog.dlg[open] h2")], [1, "Delay Round-Trip"]);
    await p.keyboard.press("Escape"); await sleep(300); expect("Escape closes the chart alone", [await n(p, "dialog.dlg[open]"), await n(p, "dialog.ws-dlg[open]")], [0, 1]);
    await click(p, ".ws__head .btn--primary"); expect("my group: Tangkap opens over it", await txt(p, "dialog.dlg[open] h2"), "Tangkapan untuk Jurnal"); await p.keyboard.press("Escape"); await sleep(300);
    for (let k = 0; k < 6; k++) await kirim(p, Array.from({ length: 50 }, (_, i) => ["b0", `${"panjang ".repeat(30)}${k}.${i}`]));
    await until(async () => (await log(p)).length > 250, true, 9000);
    const box = () => p.$eval(".slog", (e) => [Math.round(e.scrollHeight - e.scrollTop - e.clientHeight) < 30, e.scrollWidth > e.clientWidth]);
    expect("300 long lines: at the newest, no sideways scroll", [await box(), await wide(p)], [[true, false], 0]);
    await p.$eval(".slog", (e) => e.scrollTo(0, 0)); await sleep(300); await click(p, ".ws__follow");
    expect("Ikuti Baris Terbaru after scrolling up", [await box(), await n(p, ".ws__follow")], [[true, false], 0]);
    await p.keyboard.press("Escape"); await sleep(400);
    expect("Escape closes it and gives the focus back", [await n(p, "dialog.ws-dlg[open]"), await p.evaluate(() => document.activeElement?.innerText.trim())], [0, "Buka Serial Monitor"]);
    await lama(p, 2, [...putaran(1, 1), ["b0", "OSError: -2"]], 7 * 60e3 + 5e3); await buka(p, 2);
    expect("a quiet laptop: since when", [await until(() => pill(p), "Tidak ada data baru"), /^Tidak ada baris baru sejak \d\d:\d\d:\d\d, sudah 7 menit$/.test(await txt(p, ".slog .gap"))], ["Tidak ada data baru", true]);
    expect("not my group: no Tangkap, and why", [await n(p, ".ws__head .btn--primary"), (await all(p, ".ws__side .small")).includes("Hanya melihat. Tangkapan disimpan oleh asisten kelompok ini.")], [0, true]);
    await close();
    const h = await start("adsHadir", { w: 390, h: 844 }); await buka(h.page, 3); await until(async () => (await log(h.page)).length > 10, true);
    const terlihat = () => all(h.page, ".ws .ws__pane h3");
    expect("a phone: three tabs, one part at a time", [await all(h.page, ".ws__tabs [role=tab]"), await terlihat(), await wide(h.page)], [["Serial", "Alur Pesan", "Bacaan"], ["Papan"], 0]);
    await click(h.page, ".ws__tabs [role=tab]", { hasText: "Bacaan" }); expect("Bacaan alone", await terlihat(), ["Bacaan 5 terbaru"]);
    await h.close();
  },
  /** The other modules: their boards, figures and the PC Server's lines. */
  async wsmods() {
    const M = {
      2: [["Gabungan", "ESP32", "PC Server"], ["Suhu", "Kelembapan", "Delay round-trip", "Delay satu arah", "Pesan hilang", "Baris per menit"], 2],
      3: [["Gabungan", "Publisher", "Subscriber", "PC Server"], ["Posisi", "Delay satu arah", "Pesan hilang", "Baris per menit"], 2],
      4: [["Gabungan", "Beacon", "Hunter"], ["RSSI", "SNR", "Perkiraan jarak", "Delay satu arah", "Pesan hilang", "Baris per menit"], 2],
    };
    try {
      for (const [m, [src, figs, per]] of Object.entries(M).map(([k, v]) => [Number(k), v])) {
        bersih(); sql(`update sesi set modul=${m} where id=${S}`);
        const nilai = { 2: '{"suhu":27.3,"lembap":61.2}', 3: '{"posisi":67}' }[m];
        if (nilai) sql(`insert into telemetri_log (sesi_id,modul,kelompok_nomor,seq,tx,rx,delay_ms,nilai,dicatat_pada) select ${S},${m},3,s,'10:07:00:000','10:07:00:052',52,'${nilai}',now() from generate_series(1,3) s`);
        const { page: p, close } = await start("adsHadir", D1920);
        await buka(p, 3); for (let i = 1; i <= 3; i++) await kirim(p, putaran(m, i), 4000 - i * 1000);
         await until(() => pill(p), "Data Asli · mengalir");
        expect(`Modul ${m}: its sources and figures`, [await all(p, ".ws__src button"), await all(p, ".ws__figs dt")], [src, figs]);
        expect(`Modul ${m}: Gabungan leaves out the PC's copy`, [(await log(p)).length, (await all(p, ".slog .src")).includes("PC Server")], [3 * per, false]);
        if (nilai) { await alat(p, "PC Server"); expect(`Modul ${m}: the PC's own lines`, [(await log(p)).length, (await log(p))[0].startsWith(m === 2 ? "grup3 #1: 27.3 C, 61.2 %" : "iris/grup3/pot #1: 67 %")], [3, true]); }
        expect(`Modul ${m}: no value is missing that the lines carry`, (await all(p, ".ws__figs dd")).filter((x) => x === "belum ada").length, 0);
        await close();
      }
    } finally { bersih(); sql(`update sesi set modul=1 where id=${S}`); }
  },
};
const pilih = process.argv.slice(2);
for (const [k, f] of Object.entries(SCENARIOS)) if (!pilih.length || pilih.includes(k)) await f().catch((e) => expect(`${k} ran to its end`, e.message.split("\n")[0], "done"));
await done();
