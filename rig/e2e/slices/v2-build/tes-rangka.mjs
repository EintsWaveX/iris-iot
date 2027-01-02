// The frame of the test room (phase 3d, Task 3): the ways it says no, check-in, waiting room, covers, the end.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/tes-rangka.mjs [scenario ...]
import { all, click, clock, expect, fresh, n, run, sleep, sql, start, toast, txt, until, wide } from "./kit.mjs";
import { BASE } from "../../lib.mjs";
import { caasBaru, duduk, sebagai, slotBaru } from "./caas-kit.mjs";
import { TES, bankC, keUndian, kursi, layarPenuh, malamTes, masukKursi } from "./tes-kit.mjs";

const H1 = "main h1, .tes h1";
const ada = async (p, s) => ((await txt(p, "body")) ?? "").includes(s);
const berjalan = async (x) => { const m = await malamTes(1); const s = await kursi(m.caas[0], x); await m.aksi("start"); await until(() => n(s.p, ".tes-kepala"), undefined, 9000); await layarPenuh(s.p); return { ...m, ...s, c: m.caas[0], seat: m.caas[0].seat }; };
/** The cover on screen: its heading, whether the page under it is stopped, where the keyboard is. */
const tutup = (p) => p.evaluate(() => { const c = [...document.querySelectorAll('[role="alertdialog"]')].at(-1); return c && { h: c.querySelector("h2")?.innerText, diam: !!document.querySelector("[inert] .soal-opsi"), fokus: c.contains(document.activeElement) }; }).then((x) => x ?? null);

await run({
  /** Signed out, not a CaAs, no server, not open yet. */
  async gerbang() {
    fresh(); clock("20:05"); const admin = await sebagai("admin");
    let s = await start("guest", TES); expect("signed out: says so, with the way in", [await txt(s.p, ".tes .errview h1"), await s.p.$eval(".tes .btn--primary", (a) => a.getAttribute("href"))], ["Masuk Dulu", "/login?next=%2Frecruitment%2Ftest"]); await s.close();
    let mati = true; s = await start("guest", TES, { before: (p) => p.route("**/api/recruitment/test?*", (r) => (mati ? r.abort() : r.continue())).then(() => p.route("**/api/recruitment/test", (r) => (mati ? r.abort() : r.continue()))) });
    expect("no server: said after two tries", await until(() => txt(s.p, ".tes h2"), "Tesmu Belum Bisa Dimuat", 12000), "Tesmu Belum Bisa Dimuat"); mati = false; await click(s.p, ".tes .btn", { hasText: "Coba Lagi" }); expect("Coba Lagi loads it", await until(() => txt(s.p, ".tes .errview h1"), "Masuk Dulu"), "Masuk Dulu"); await s.close();
    const slot = slotBaru("tes_tulis", 0, "null", 10), c = await caasBaru(admin, "101012300300", { nama: "Rani Contoh" }); duduk(c.id, slot, "tes_tulis"); await admin("room-setup", { slotId: slot, pengawas: ["999000000001"] });
    s = await kursi(c, { cek: false }); expect("not open: date, hours and room, with the menu of the site", [await txt(s.p, H1), await all(s.p, ".tes-belum dt"), await n(s.p, "header nav, header .btn, header button") > 0], ["Ruang tesmu belum dibuka", ["Tanggal", "Jam", "Ruang"], true]); await s.close();
    sql(`update rec_candidate set edition_id=2 where id=${c.id}`); s = await kursi(c, { cek: false }); expect("a CaAs of another year", await txt(s.p, ".tes h2"), "Kamu Tidak Terdaftar di Tes Ini"); await s.close();
  },

  async cek() {
    const m = await malamTes(1), c = m.caas[0]; const s = await kursi(c, { cek: false }), p = s.p;
    expect("who and where", [await txt(p, H1), await ada(p, "Rani Contoh"), await ada(p, c.nim)], ["Masuk ke Ruang Tes", true, true]); expect("the checks", await all(p, ".tes-cek li b"), ["Server IRIS", "Jam laptopmu", "C judge", "Layar", "Siaran langsung"]);
    await click(p, "button", { hasText: "Panggil Asisten" }); expect("Panggil Asisten: said", await toast(p, "Asisten sudah dipanggil. Angkat tanganmu juga supaya kelihatan."), "Asisten sudah dipanggil. Angkat tanganmu juga supaya kelihatan.");
    await click(p, "button", { hasText: "Panggil Asisten" }); expect("a second press within the minute", await toast(p, "Asisten sudah dipanggil tadi. Angkat tanganmu juga supaya kelihatan."), "Asisten sudah dipanggil tadi. Angkat tanganmu juga supaya kelihatan.");
    expect("one line in the room log, with the name for the pengawas", [sql(`select count(*) from rec_exam_log where act='panggil'`), (await m.admin(`room-log?id=${m.room}`)).log.filter((x) => x.act === "panggil").map((x) => x.nama)], ["1", ["Rani Contoh"]]);
    clock("20:07"); await click(p, "button", { hasText: "Bukan Aku" }); expect("Bukan Aku calls one too", await until(() => sql(`select count(*) from rec_exam_log where act='panggil'`), "2"), "2"); clock("20:05");
    await click(p, "button", { hasText: "Benar, Ini Aku. Masuk Layar Penuh" }); expect("in full screen, in the waiting room", [await until(() => txt(p, H1), "Kamu Sudah Masuk"), await p.evaluate(() => !!document.fullscreenElement), sql(`select count(*) from rec_exam_seat where room_id=${m.room} and checkin ? 'name'`)], ["Kamu Sudah Masuk", true, "1"]); await s.close();
  },
  async putus() {
    const m = await malamTes(1); let mati = false; const { p, close } = await kursi(m.caas[0], { cek: false, before: async (q) => { let i = 0; await q.route(/\/api\/recruitment\/test(\?|$)/, (r) => (i++ > 0 && !mati ? r.abort() : r.continue())); } });
    expect("the server check fails: said, and no way in yet", [await until(() => ada(p, "Server tidak terhubung"), true), await n(p, ".tes .btn:text-is('Benar, Ini Aku. Masuk Layar Penuh')")], [true, 0]); mati = true; await click(p, ".tes .btn", { hasText: "Coba Lagi" }); expect("Coba Lagi opens it", await until(() => n(p, ".tes .btn--primary:enabled:text-is('Benar, Ini Aku. Masuk Layar Penuh')"), 1), 1); await close();
  },

  /** The language is chosen where nothing runs, without a reload. */
  async bahasa() {
    const m = await malamTes(1); let muat = 0; const { p, close } = await kursi(m.caas[0], { cek: false }); p.on("load", () => muat++);
    await click(p, ".tes-bahasa button", { hasText: "EN" }); expect("English in place", [await txt(p, H1), await p.evaluate(() => [document.documentElement.lang, location.pathname])], ["Enter the Test Room", ["en", "/en/recruitment/test"]]);
    await click(p, ".tes .btn--primary"); await until(() => txt(p, H1), "You're Checked In"); await click(p, ".tes-bahasa button", { hasText: "ID" }); expect("in the waiting room too, still in full screen", [await p.evaluate(() => [document.documentElement.lang, !!document.fullscreenElement]), muat], [["id", true], 0]);
    await m.aksi("start"); await until(() => n(p, ".tes-kepala"), 1); expect("none while a part runs", await n(p, ".tes-bahasa"), 0); await close();
  },

  async lobi() {
    const m = await malamTes(1), c = m.caas[0]; const { p, close } = await kursi(c); const bagian = () => p.$$eval(".tes-malam li", (x) => x.map((e) => [e.querySelector("b").innerText, e.dataset.st]));
    expect("waiting, with what comes next", [await txt(p, H1), await txt(p, ".tes-tunggu")], ["Kamu Sudah Masuk", "Menunggu pengawas memulai · berikutnya PU dan Dasar IoT, 15 menit"]); expect("tonight", await bagian(), [["PU dan Dasar IoT", "nanti"], ["FITB", "nanti"], ["Code Tracing", "nanti"], ["Live Coding", "nanti"]].map(([a], i) => [a, i ? "nanti" : "berikut"]));
    await m.aksi("start"); await until(() => n(p, ".tes-kepala"), 1); await layarPenuh(p); await c.ke("test-submit", { part: "logika" }); expect("a part handed in: said, with its time", [await until(() => txt(p, H1), "PU dan Dasar IoT selesai", 12000)], ["PU dan Dasar IoT selesai"]); expect("the time", await txt(p, ".tes-malam li"), /Dikumpulkan \d\d:\d\d/); expect("and the next one", (await bagian()).map((x) => x[1]), ["selesai", "berikut", "nanti", "nanti"]); await close();
  },
  /** Out of full screen while waiting (a reload, Esc, a second laptop): said, with the way back, before a part can count it. */
  async layar() {
    const m = await malamTes(2), KE = "Kembali ke Layar Penuh", penuh = (p) => p.evaluate(() => !!document.fullscreenElement); let s = await kursi(m.caas[0]); const { p } = s;
    expect("the waiting room says it", [await n(p, ".tes-lobi button", { hasText: KE }), await ada(p, "supaya tidak tercatat sebagai pelanggaran")], [1, true]); await click(p, "button", { hasText: KE }); expect("back, and quiet again", [await until(() => penuh(p), true), await until(() => n(p, ".tes-lobi button", { hasText: KE }), 0)], [true, 0]); await s.close();
    const c = m.caas[1]; await c.ke("test-checkin", { step: "fullscreen", tab: "tab-kit00", info: {} }); s = await kursi(c, { cek: false }); await click(s.p, "button", { hasText: "Benar, Ini Aku. Masuk Layar Penuh" }); expect("checking in again after a reload enters full screen too", [await until(() => txt(s.p, H1), "Kamu Sudah Masuk"), await penuh(s.p)], ["Kamu Sudah Masuk", true]); await s.close();
  },
  /** A Susulan seat: a part started in another room stays there. */
  async susulan() {
    const m = await malamTes(1), c = m.caas[0]; const seat = await masukKursi(c); sql(`update rec_exam_seat set draw='{"logika":{"at":1,"room":${m.room - 1},"items":[]}}' where id=${seat}`); const { p, close } = await kursi(c, { cek: false });
    expect("what is left tonight", [await txt(p, H1), await p.$$eval(".tes-malam li", (x) => x.map((e) => e.dataset.st)), await ada(p, "Sudah dikerjakan di ruang sebelumnya")], ["Bagian yang Tersisa", ["selesai", "berikut", "nanti", "nanti"], true]); await m.aksi("start"); await sleep(1500); expect("its part runs for the others only", [await txt(p, H1), await n(p, ".tes-kepala")], ["Bagian yang Tersisa", 0]); await close();
  },

  /** Every cover stops the page under it and takes the keyboard. */
  async tutup() {
    const { p, aksi, tahan, seat, close } = await berjalan(); await p.evaluate(() => document.exitFullscreen()); expect("out of full screen", await until(() => tutup(p), { h: "Kembali ke Layar Penuh", diam: true, fokus: true }), { h: "Kembali ke Layar Penuh", diam: true, fokus: true });
    await p.keyboard.press("Enter"); expect("Enter goes back in", await until(() => p.evaluate(() => !!document.fullscreenElement), true), true); await layarPenuh(p);
    await aksi("pause"); expect("paused", await until(() => tutup(p), { h: "Dijeda", diam: true, fokus: true }), { h: "Dijeda", diam: true, fokus: true }); const sisa = await txt(p, '[role="alertdialog"] [role="timer"]'); await sleep(1500); expect("the clock stands still", await txt(p, '[role="alertdialog"] [role="timer"]'), sisa); await aksi("resume"); expect("on again", await until(() => tutup(p), null), null);
    await tahan(seat, true); expect("held", await until(() => tutup(p), { h: "Kursimu ditahan pengawas", diam: true, fokus: true }, 14000), { h: "Kursimu ditahan pengawas", diam: true, fokus: true }); await tahan(seat, false); expect("let go", await until(() => tutup(p), null, 14000), null); await close();
  },
  /** The same three over Live Coding. */
  async tutupLc() {
    const m = await malamTes(1), c = m.caas[0]; bankC(); const { p, close } = await kursi(c); keUndian(m.room); await m.aksi("start"); await until(() => n(p, ".cm-editor, .monaco-editor, textarea"), undefined, 9000); await layarPenuh(p); const h = async () => (await tutup(p))?.h ?? null;
    await p.evaluate(() => document.exitFullscreen()); expect("out of full screen", await until(h, "Kembali ke Layar Penuh"), "Kembali ke Layar Penuh"); await layarPenuh(p); await m.aksi("pause"); expect("paused", await until(h, "Dijeda"), "Dijeda"); expect("nothing under it can be reached", await p.evaluate(() => !!document.querySelector("[inert] .cm-editor, [inert] .monaco-editor, [inert] textarea")), true); await close();
  },

  async selesai() {
    const m = await malamTes(1), c = m.caas[0]; const { p, close } = await kursi(c); await m.aksi("start"); await until(() => n(p, ".tes-kepala"), 1); await layarPenuh(p); await c.ke("test-submit", { part: "logika" }); await m.aksi("skip"); await sleep(5500); await m.aksi("finish", { early: true, reason: "contoh" });
    expect("the end, no score", [await until(() => txt(p, H1), "Tes Selesai", 12000), await p.$$eval(".tes-akhir li", (x) => x.map((e) => e.innerText.replace(/\s+/g, " ").replace(/\d\d:\d\d/, "JJ:MM")))], ["Tes Selesai", ["PU dan Dasar IoT Dikumpulkan JJ:MM", "FITB Tidak dikerjakan", "Code Tracing Tidak dikerjakan", "Live Coding Tidak dikerjakan"]]); expect("nothing about boards", await ada(p, "papan"), false);
    await click(p, "button", { hasText: "Keluar dari Layar Penuh" }); expect("out of full screen, and the button goes", [await p.evaluate(() => !!document.fullscreenElement), await n(p, "button:text-is('Keluar dari Layar Penuh')")], [false, 0]); await click(p, "a", { hasText: "Kembali ke Rekrutmen" }); expect("back to the CaAs page", await until(() => p.evaluate(() => location.pathname), "/recruitment"), "/recruitment"); await close();
  },

  /** A small laptop and a phone: the button that matters is on the screen, nothing scrolls sideways. */
  async kecil() {
    const m = await malamTes(1);
    for (const [w, h] of [[1366, 768], [1280, 720], [390, 844]]) {
      const { p, close } = await kursi(m.caas[0], { cek: false, w, h }); const b = await p.locator(".tes .btn--primary").first().boundingBox(); expect(`${w}: check-in fits`, [b && b.y + b.height <= h, await wide(p)], [true, 0]); await close();
    }
    const { p, close } = await kursi(m.caas[0], { w: 1366, h: 768 }); expect("waiting room fits", [await p.evaluate(() => document.querySelector(".tes-malam").getBoundingClientRect().bottom <= innerHeight), await wide(p)], [true, 0]); await close();
  },
});
