// The QR wall, /recruitment/qr, and its Atur QR (phase 3c). No mockup draws it: v1's behaviour, sized for a wall.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/qr-dinding.mjs [scenario ...]
import { all, click, dlg, expect, fresh, n, rig, run, sleep, sql, start, toast, txt, until, wide } from "./kit.mjs";
import { caasBaru, hasil, sebagai, slotBaru } from "./caas-kit.mjs";

const Q = "/recruitment/qr", W = ".rkq", K = ".rkq__qr", D = "dialog[open]", FORM = "https://forms.gle/contohUji", SHEET = "https://docs.google.com/spreadsheets/d/contohcontohcontohcontoh";
const jam = (t, hari = "2026-11-12") => rig("clock", new Date(`${hari}T${t}:00+07:00`).toISOString());
const simpan = (admin, value) => admin("setting-save", { key: "qr", value });
const peta = async (admin) => (await admin("settings")).settings.find((x) => x.key === "qr")?.value ?? {};
const lebar = (p) => p.$eval(K, (e) => Math.round(e.getBoundingClientRect().width)).catch(() => 0);
const kode = (p) => txt(p, ".rkq__kode");
/** First Meet, 12 November 18.30 to 21.00, its attendance open from 20.30; two CaAs who may come. */
const malam = async (t = "20:40") => {
  fresh(); jam(t); const admin = await sebagai("admin"), a = await caasBaru(admin, "101012300191", { nama: "Rani Contoh" }), b = await caasBaru(admin, "101012300192", { nama: "Tono Contoh Bernama Sangat Panjang Sekali" });
  for (const x of [a, b]) hasil(x.id, "berkas", "lolos", true); sql("update rec_stage_result set reveal_at='2026-11-11T19:00:00+07'");
  return { admin, a, b, scan: async (c) => c.ke("attend", { token: (await admin("qr-token?event=5")).token }) };
};
const tulis = async (p, label, v) => p.locator(`${D} .fld`, { hasText: label }).locator("input").fill(v);

await run({
  /** The IRIS QR: large, with a code, a count and the names; the next period swaps it. */
  async iris() {
    const { a, b, scan } = await malam(); const { p, close } = await start("admin", Q, { wait: `${K} svg` });
    expect("large enough for a room, nothing to scroll", [await lebar(p) >= 640, await p.evaluate(() => document.documentElement.scrollHeight - innerHeight), await wide(p)], [true, 0, 0]);
    expect("the event, the code, the count", [await txt(p, `${W} h1`), /^[A-Z0-9]{3} [A-Z0-9]{3}$/.test(await kode(p)), await txt(p, ".rkq__n b")], ["First Meet", true, "0"]); expect("nobody yet: said", (await txt(p, ".rkq__nama")).includes("Belum ada yang scan"), true);
    expect("a scan counts", (await scan(a)).s, 200); expect("the count follows by itself", await until(() => txt(p, ".rkq__n b"), "1", 9000), "1"); await scan(b); await until(() => n(p, ".rkq__nama li"), 2, 9000);
    expect("the newest first, a long name inside its place", [(await all(p, ".rkq__nama li"))[1], await p.$$eval(".rkq__nama li", (x) => x.every((e) => e.getBoundingClientRect().right <= innerWidth))], ["Rani Contoh", true]);
    const k = await kode(p); expect("the code changes with its period", (await until(async () => (await kode(p)) !== k, true, 24000)), true); await close();
  },

  /** A gathering before its last half hour: the hour, opened by hand, handed back. */
  async akhir() {
    const { admin } = await malam("19:00"); const { p, close } = await start("admin", Q, { wait: `${W} h1` });
    expect("no QR yet: the hour it opens", [await n(p, `${K} svg`), (await txt(p, K)).includes("20:30"), await n(p, ".rkq__kode")], [0, true, 0]);
    await click(p, `${W} .btn`, { hasText: "Buka Absensi Sekarang" }); expect("opened by hand", [await until(() => n(p, `${K} svg`), 1), (await peta(admin))["5"]?.buka], [1, true]);
    await click(p, `${W} .btn`, { hasText: "Kembalikan ke jadwal" }); expect("and handed back", [await until(() => n(p, `${K} svg`), 0), (await peta(admin))["5"]], [0, undefined]);
    jam("20:29"); await p.reload(); await p.waitForSelector(`${W} h1`); rig("clock", new Date("2026-11-12T20:29:50+07:00").toISOString()); await p.reload(); expect("it opens by itself at its hour", await until(() => n(p, `${K} svg`), 1, 25000), 1); await close();
  },

  /** A Google Form: the QR of its link, no code, and why no names. */
  async luar() {
    const { admin } = await malam(); await simpan(admin, { 5: { mode: "luar", link: FORM, sheet: "" } }); let isi = { ok: true, scans: [{ nama: "Rani Contoh", jam: "20:41" }], now: "" };
    const { p, close } = await start("admin", Q, { wait: `${K} svg`, before: (p) => p.route("**/api/recruitment/qr-recent*", (r) => r.fulfill({ status: isi.ok ? 200 : 502, contentType: "application/json", body: JSON.stringify(isi) })) });
    expect("a QR, no IRIS code or count", [await lebar(p) >= 640, await n(p, ".rkq__kode"), await n(p, ".rkq__n")], [true, 0, 0]); expect("no spreadsheet: said", (await txt(p, W)).includes("belum dihubungkan"), true);
    await simpan(admin, { 5: { mode: "luar", link: FORM, sheet: SHEET } }); await p.reload(); await p.waitForSelector(".rkq__nama li"); expect("the last scans", await all(p, ".rkq__nama li"), ["Rani Contoh 20:41"]);
    isi = { ok: false, kode: "sheet_tertutup" }; await p.reload(); expect("a closed spreadsheet: how to open it", await until(async () => (await txt(p, W))?.includes("Cek sharing-nya"), true), true); await close();
  },

  /** Q4: the wall keeps its event when the list changes, and says when that event is over. */
  async pilih() {
    const { a, admin, scan } = await malam("20:58"); const { p, close } = await start("admin", Q, { wait: `${K} svg` }); expect("the running event first", await txt(p, `${W} h1`), "First Meet");
    sql("update rec_event set starts_on='2026-11-10' where id=7"); await scan(a); await until(() => txt(p, ".rkq__n b"), "1", 9000); expect("another one sorts before it: still First Meet", await txt(p, `${W} h1`), "First Meet");
    expect("both can be picked", (await p.$$eval(`${W} select option`, (x) => x.length)) >= 2, true); await p.selectOption(`${W} select`, "7"); expect("the other event", await until(() => txt(p, `${W} h1`), "Tes Tulis & Program"), "Tes Tulis & Program"); await p.selectOption(`${W} select`, "5"); await until(() => txt(p, `${W} h1`), "First Meet");
    await admin("qr-events"); rig("clock", new Date("2026-11-12T20:59:50+07:00").toISOString()); await p.reload(); await p.waitForSelector(`${K} svg`); await p.selectOption(`${W} select`, "5").catch(() => {}); expect("over: said, no QR left, no jump to another", [await until(async () => (await txt(p, W)).includes("sudah selesai"), true, 25000), await n(p, `${K} svg`)], [true, 0]); await close();
  },

  /** Q2 and Q3: a wall without a connection never shows a dead QR, and a failed list is not "no event". */
  async putus() {
    await malam(); let mati = false; const { p, close } = await start("admin", Q, { wait: `${K} svg`, before: (p) => p.route("**/api/recruitment/qr-token*", (r) => (mati ? r.abort() : r.continue())) });
    mati = true; expect("the old QR leaves once it no longer counts", await until(() => n(p, `${K} svg`), 0, 32000), 0); expect("and the wall says so", [(await txt(p, K)).includes("belum bisa dimuat"), await n(p, ".rkq__kode")], [true, 0]);
    mati = false; expect("it comes back by itself", await until(() => n(p, `${K} svg`), 1, 9000), 1); await close();
    const q = await start("admin", Q, { wait: `${W} :is(.sv, .errview) .btn`, before: (p) => p.route("**/api/recruitment/qr-events*", (r) => r.abort()) }); expect("a failed list: said, with Coba Lagi", [(await txt(q.p, W)).includes("Tidak ada acara"), await all(q.p, `${W} :is(.sv, .errview) .btn`)], [false, ["Coba Lagi"]]); await q.close();
  },

  /** Who sees what: nobody, no right, an outside PJ, and nothing on. */
  async hak() {
    await malam(); let s = await start("guest", Q, { wait: `${W} .sv` }); expect("a guest: sign in", [(await txt(s.p, W)).includes("Masuk sebagai Panitia"), await all(s.p, `${W} .btn`)], [true, ["Masuk"]]); await s.close();
    s = await start("asisten", Q, { wait: `${W} .sv` }); expect("no right: said", (await txt(s.p, W)).includes("untuk Panitia yang mengurus absensi"), true); await s.close();
    sql("update rec_event set starts_on='2026-11-12' where id=7"); const slot = slotBaru("tes_tulis", 409, 7); sql(`insert into rec_slot_examiner (slot_id,asisten_nim,role) values (${slot},'999000000027','pj_luar')`);
    s = await start("asisten", Q, { wait: `${K} svg` }); expect("an outside PJ: their own event, the count, no names, no settings", [await txt(s.p, `${W} h1`), await n(s.p, ".rkq__n"), await n(s.p, ".rkq__nama"), await n(s.p, `${W} [aria-label="Atur QR"]`)], ["Tes Tulis & Program", 1, 0, 0]); await s.close();
    jam("10:00", "2026-10-01"); s = await start("admin", Q, { wait: `${W} .sv` }); expect("nothing on: said", (await txt(s.p, W)).includes("Tidak ada acara yang sedang berjalan"), true); await s.close();
  },

  /** A laptop of the lab and a phone. */
  async kecil() {
    const { a, scan } = await malam(); await scan(a); const { p, close } = await start("admin", Q, { wait: `${K} svg`, w: 1366, h: 768 }); expect("1366x768: the QR whole and large, nothing sideways", [await lebar(p) >= 440, await p.$eval(K, (e) => e.getBoundingClientRect().bottom <= innerHeight), await wide(p)], [true, true, 0]);
    await p.setViewportSize({ width: 390, height: 844 }); await sleep(400); expect("390: nothing sideways, the QR nearly as wide as the phone", [await wide(p), await lebar(p) >= 300], [0, true]); await close();
  },

  /** Atur QR: the kind, its links, and an update meanwhile that must not wipe them. */
  async atur() {
    const { a, admin, scan } = await malam(); const { p, close } = await start("admin", Q, { wait: `${K} svg` }); await click(p, '[aria-label="Atur QR"]'); await click(p, `${D} .seg button`, { hasText: "Google Form" });
    await tulis(p, "Link Google Form", "bukan link"); await tulis(p, "Link Spreadsheet", "https://contoh.test/x"); await dlg(p, "Simpan"); expect("both links wrong: said at their fields, nothing saved", [await n(p, `${D} .fld__error`), await peta(admin)], [2, {}]);
    await tulis(p, "Link Google Form", FORM); await scan(a); await until(() => txt(p, ".rkq__n b"), "1", 9000); expect("a scan meanwhile leaves what was typed", await p.locator(`${D} .fld input`).first().inputValue(), FORM); expect("the QR to come", await n(p, `${D} .rkq__pratinjau svg`), 1);
    await tulis(p, "Link Spreadsheet", ""); await dlg(p, "Simpan"); expect("saved, the wall shows the form", [await until(() => n(p, D), 0), (await peta(admin))["5"]?.link, await until(() => n(p, ".rkq__kode"), 0)], [0, FORM, 0]); await close();
  },

  /** Q1: Simpan never writes over the other events' QR. */
  async peta() {
    const { admin } = await malam(); const lain = { mode: "luar", link: "https://forms.gle/acaraLain", sheet: "" }; await simpan(admin, { 7: lain }); let tahan = 1;
    const { p, close } = await start("admin", Q, { wait: `${K} svg`, before: (p) => p.route("**/api/recruitment/settings*", async (r) => { if (tahan-- > 0) await sleep(4000); await r.continue().catch(() => {}); }) });
    await click(p, '[aria-label="Atur QR"]'); await click(p, `${D} .seg button`, { hasText: "Google Form" }); await tulis(p, "Link Google Form", FORM); await dlg(p, "Simpan"); await until(() => n(p, D), 0, 9000); expect("both events keep their QR", [(await peta(admin))["5"]?.link, (await peta(admin))["7"]], [FORM, lain]);
    await p.unroute("**/api/recruitment/settings*"); await p.route("**/api/recruitment/settings*", (r) => r.abort()); await click(p, '[aria-label="Atur QR"]'); await click(p, `${D} .seg button`, { hasText: "QR IRIS" }); await dlg(p, "Simpan"); expect("the settings cannot be read: nothing saved, still open", [await n(p, `${D} [role=alert]`), (await peta(admin))["7"]], [1, lain]); await close();
  },

  /** Test mode: plainly a test, its scans apart, reset asks, off cleans up. */
  async uji() {
    const { a, admin, scan } = await malam("10:00"); const { p, close } = await start("admin", Q, { wait: `${W} h1` }); const uji = () => sql("select count(*) from rec_attendance where via='uji'");
    await click(p, '[aria-label="Atur QR"]'); await click(p, `${D} label.switch`); expect("on: the QR shows before its hour, and says it is a test", [await until(() => n(p, `${K} svg`), 1), (await txt(p, W)).includes("Mode Uji Coba")], [1, true]);
    expect("a scan is a test scan", [(await scan(a)).s, uji()], [200, "1"]); expect("counted in the dialog", await until(async () => (await txt(p, D)).includes("1 data uji tersimpan"), true, 9000), true); await click(p, `${D} .btn`, { hasText: "Reset Data Uji" }); expect("reset asks", await txt(p, `${D}:last-of-type h2`) !== null && uji(), "1"); await click(p, `${D} .btn`, { hasText: "Hapus Data Uji" }); expect("then removes them", [await toast(p, "1 data uji dihapus."), uji()], ["1 data uji dihapus.", "0"]);
    await scan(a); await click(p, `${D} label.switch`); expect("off: the test scans go too", [await until(async () => (await peta(admin))["5"] ?? null, undefined, 1500) ?? null, uji()], [null, "0"]); await close();
  },

  /** The sign-in ends while the wall stands: it asks to sign in, it does not blame the connection or the right. */
  async habis() {
    await malam(); rig("clock", new Date("2026-11-12T20:40:45+07:00").toISOString()); const { p, close } = await start("admin", Q, { wait: `${K} svg` }); await p.context().clearCookies();
    expect("sign in again", [await until(async () => (await txt(p, W)).includes("Masuk sebagai Panitia"), true, 30000), await all(p, `${W} .btn`)], [true, ["Masuk"]]); await close();
  },

  /** What the wall must not hide: a test whose scans count, a practice edition, a QR that never came. */
  async jujur() {
    const { admin } = await malam(); await simpan(admin, { 5: { mode: "iris", link: "", sheet: "", uji: true } }); let s = await start("admin", Q, { wait: `${K} svg` });
    expect("test mode inside the real window: scans count", [(await txt(s.p, ".rkq__uji")).includes("dihitung sebagai kehadiran asli"), (await txt(s.p, ".rkq__uji")).includes("tidak dihitung")], [true, false]); await s.close(); await simpan(admin, {});
    s = await start("admin", Q, { wait: `${W} h1`, before: (p) => p.route("**/api/recruitment/qr-token*", (r) => r.abort()) }); expect("a QR that never came: said", await until(async () => (await txt(s.p, K)).includes("belum bisa dimuat"), true, 6000), true); await s.close();
    s = await start("latihanPanel", Q, { wait: `${W} h1` }); expect("a practice edition is named on the wall", (await txt(s.p, W)).includes("Mode Latihan"), true); await s.close();
  },

  /** Atur QR beside others: an untouched Simpan undoes nothing, and an event that ends takes its dialog with it. */
  async berdua() {
    const { admin } = await malam(); let { p, close } = await start("admin", Q, { wait: `${K} svg` }); await click(p, '[aria-label="Atur QR"]'); await simpan(admin, { 5: { mode: "luar", link: FORM, sheet: "" } }); await dlg(p, "Simpan"); await until(() => n(p, D), 0);
    expect("a colleague's link stays", (await peta(admin))["5"]?.link, FORM); await close(); await simpan(admin, {});
    sql("update rec_event set starts_on='2026-11-12' where id=7"); rig("clock", new Date("2026-11-12T20:59:40+07:00").toISOString()); ({ p, close } = await start("admin", Q, { wait: `${W} h1` })); await p.selectOption(`${W} select`, "5"); await click(p, '[aria-label="Atur QR"]'); expect("it ends: the dialog goes", await until(async () => (await txt(p, W)).includes("sudah selesai") && (await n(p, D)) === 0, true, 35000), true);
    await p.selectOption(`${W} select`, "7"); await until(() => txt(p, `${W} h1`), "Tes Tulis & Program"); expect("and does not come back for the next event", await n(p, D), 0); await close();
  },

  /** The form's names: two from one person in a minute both show, and another spreadsheet never keeps the old names. */
  async sheet() {
    const { admin } = await malam(); await simpan(admin, { 5: { mode: "luar", link: FORM, sheet: SHEET } }); const x = { nama: "Rani Contoh", jam: "20:41" }; let kode = 200;
    const { p, close } = await start("admin", Q, { wait: `${K} svg`, before: (p) => p.route("**/api/recruitment/qr-recent*", (r) => r.fulfill({ status: kode, contentType: "application/json", body: JSON.stringify(kode === 200 ? { ok: true, scans: [x, x], now: "" } : { ok: false, kode: "sheet_tertutup" }) })) });
    expect("both rows", await until(() => n(p, ".rkq__nama li"), 2), 2);
    kode = 409; await simpan(admin, { 5: { mode: "luar", link: FORM, sheet: `${SHEET}2` } }); expect("the new spreadsheet cannot be read: the old names go, and why", [await until(() => n(p, ".rkq__nama li"), 0, 15000), await until(async () => (await txt(p, W)).includes("Cek sharing-nya"), true)], [0, true]); await close();
  },
});
