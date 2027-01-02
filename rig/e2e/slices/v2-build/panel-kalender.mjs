// The panel's Kalender (phase 3e, Task 4): the month, the list, and every way to change it.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-kalender.mjs [scenario ...]
import { all, click, clock, dlg, expect, fresh, n, run, sleep, sql, start, txt, until, wide } from "./kit.mjs";
import { caasBaru, sebagai } from "./caas-kit.mjs";

const URL = "/recruitment/panel?bagian=kalender", D = "dialog.dlg[open]", LIST = ".pan-daftar li";
const buka = async (role = "admin", x = {}) => { const s = await start(role, URL, x); await until(() => n(s.p, ".pan-bln"), 1, 9000); return s; };
const bar = (p, id) => p.locator(`.pan-bar[data-id="${id}"]`).first();
const tgl = (id) => sql(`select starts_on||' '||ends_on from rec_event where id=${id}`);
const kata = (p) => until(async () => (await p.$$eval(".toast__msg", (x) => x.at(-1)?.innerText ?? "")) || undefined);
const urung = async (p) => { await p.locator(".toast button", { hasText: "Urungkan" }).last().dblclick(); await sleep(900); };
const isi = (p, label, v) => p.locator(D).last().getByLabel(label, { exact: true }).fill(v);
const pilih = (p, label, v) => p.locator(D).last().getByLabel(label, { exact: true }).selectOption({ label: v });
const salah = (p) => txt(p, `${D} .fld__error`);
/** Drags from a point of a bar to the middle of a day. */
const seret = async (p, id, tujuan, dari = 0.5, lepas = true) => { const b = await bar(p, id).boundingBox(), c = await p.locator(`[data-date="${tujuan}"]`).boundingBox(); await p.mouse.move(b.x + (dari === 1 ? b.width - 3 : dari === 0 ? 3 : b.width * dari), b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2, { steps: 6 }); if (lepas) { await p.mouse.up(); await sleep(900); } };
const siap = () => { fresh(); clock("10:00"); };

await run({
  async bulan() {
    siap(); const { p, close } = await buka(); expect("the month", await txt(p, ".pan-kal h2"), "Desember 2026"); expect("today", await p.locator('[data-date][aria-current="date"]').getAttribute("data-date"), "2026-12-01"); expect("three colours, each said", await all(p, ".pan-kunci li"), ["Untuk kandidat", "Internal Panitia", "Pengumuman"]);
    const w = await bar(p, 12).boundingBox(), h = await p.locator('[data-date="2026-12-01"]').boundingBox(); expect("one bar across its three days", Math.round(w.width / h.width), 3); expect("its colours", [await bar(p, 12).getAttribute("data-k"), await bar(p, 15).getAttribute("data-k"), await p.locator('.pan-bar[data-k="internal"]').count() > 0], ["kandidat", "umum", true]);
    expect("what is next, at most six", (await all(p, LIST)).length, 6); expect("the running one says until when", /Tes Wawancara.*Sampai Kamis, 3 Desember 2026/.test((await all(p, LIST)).join(" ")), true);
    await p.locator('[data-date="2026-12-11"]').click({ position: { x: 8, y: 8 } }); expect("a day lists its own", [await txt(p, ".pan-daftar h2"), (await all(p, LIST)).length], ["Jumat, 11 Desember 2026", 1]); await p.locator('[data-date="2026-12-07"]').click({ position: { x: 8, y: 8 } }); expect("an empty day says so", await txt(p, ".pan-daftar p"), "Tidak ada acara di hari ini."); await click(p, "button", { hasText: "Lihat Berikutnya" }); expect("back", await txt(p, ".pan-daftar h2"), "Berikutnya");
    await p.getByLabel("Bulan berikutnya").click(); expect("next month", await txt(p, ".pan-kal h2"), "Januari 2027"); await click(p, "button", { hasText: "Bulan Ini" }); expect("and back to this one", await txt(p, ".pan-kal h2"), "Desember 2026");
    await click(p, ".pan-kal .seg button", { hasText: "Agenda" }); expect("the agenda goes by stage", (await all(p, ".pan-agenda h3")).slice(0, 3), ["Seleksi Berkas", "First Meet", "Tes Tulis dan Program"]); expect("every event is in it", (await all(p, ".pan-agenda li")).length, +sql("select count(*) from rec_event where edition_id=1")); await close();
  },
  /** A new event with every mistake first, then an edit by its dates. */
  async tulis() {
    siap(); const { p, close } = await buka(); await click(p, "button", { hasText: "Tambah Acara" }); expect("the dialog", await txt(p, `${D} h2`), "Tambah Acara"); await dlg(p, "Simpan"); expect("no name", await salah(p), "Isi nama acaranya dulu."); await isi(p, "Nama acara", "Rapat Contoh"); await isi(p, "Dari", "2026-12-16"); expect("the end follows the start", await p.locator(D).getByLabel("Sampai", { exact: true }).inputValue(), "2026-12-16"); await isi(p, "Sampai", "2026-12-15"); await dlg(p, "Simpan"); expect("an end before the start", await salah(p), "Tanggal selesai tidak boleh sebelum tanggal mulai."); await isi(p, "Sampai", "2026-12-16"); await isi(p, "Mulai", "20:00"); await isi(p, "Selesai", "19:00"); await dlg(p, "Simpan"); expect("an end hour before the start", await salah(p), "Jam selesai harus setelah jam mulai."); await isi(p, "Selesai", "21:00"); await isi(p, "Tempat", "P313"); await click(p, `${D} .seg button`, { hasText: "Internal Panitia" }); await dlg(p, "Simpan"); await until(() => n(p, D), 0);
    const [id, ...baris] = sql("select id,starts_on,ends_on,day_start,day_end,place,internal from rec_event where title='Rapat Contoh'").split("|"); expect("saved", baris, ["2026-12-16", "2026-12-16", "20:00", "21:00", "P313", "t"]); expect("on the month, striped", await until(() => bar(p, id).getAttribute("data-k").catch(() => null), "internal"), "internal");
    await bar(p, id).click(); await isi(p, "Dari", "2026-12-21"); await isi(p, "Nama acara", "Rapat Dua"); await click(p, `${D} .seg button`, { hasText: "Sepanjang Hari" }); await dlg(p, "Simpan"); await until(() => n(p, D), 0); expect("edited; all day", sql(`select title,starts_on,ends_on,day_start is null from rec_event where id=${id}`), "Rapat Dua|2026-12-21|2026-12-21|t"); await urung(p); expect("Urungkan brings all of it back", await until(() => sql(`select title,starts_on,day_start from rec_event where id=${id}`), "Rapat Contoh|2026-12-16|20:00"), "Rapat Contoh|2026-12-16|20:00");
    await bar(p, 16).click(); await isi(p, "Tempat", "Lain"); await p.keyboard.press("Escape"); expect("leaving with changes is asked", await until(() => n(p, D), 2), 2); await dlg(p, "Tetap"); expect("still there", await p.locator(D).getByLabel("Tempat", { exact: true }).inputValue(), "Lain"); await close();
  },
  /** By mouse: move, stretch, think again; by keyboard the bar opens. */
  async seret() {
    siap(); const { p, close } = await buka(); await seret(p, 16, "2026-12-14"); expect("moved", [tgl(16), await kata(p)], ["2026-12-14 2026-12-14", "Techmeet Tubes: Senin, 14 Desember 2026. Halaman kandidat ikut berubah."]); expect("the dialog did not open", await n(p, D), 0); await urung(p); expect("Urungkan", await until(() => tgl(16), "2026-12-12 2026-12-12"), "2026-12-12 2026-12-12");
    await seret(p, 16, "2026-12-13", 1); expect("its end pulled out", tgl(16), "2026-12-12 2026-12-13"); await seret(p, 16, "2026-12-11", 0); expect("its start pulled out", tgl(16), "2026-12-11 2026-12-13");
    await seret(p, 16, "2026-12-16", 0.5, false); expect("while dragging the new dates are said", /Desember 2026/.test(await txt(p, ".pan-geser")), true); await p.keyboard.press("Escape"); await p.mouse.up(); await sleep(600); expect("Escape drops it", [tgl(16), await n(p, D)], ["2026-12-11 2026-12-13", 0]);
    await bar(p, 16).focus(); await p.keyboard.press("Enter"); expect("Enter opens it", await until(() => txt(p, `${D} h2`), "Ubah Acara"), "Ubah Acara"); await close();
  },
  /** Two drags right after each other, and what is said when an event is gone or changed again. */
  async beruntun() {
    siap(); let tahan = 1500; const { p, close } = await buka("admin", { before: async (p) => { await p.route("**/api/recruitment/event-move", async (r) => { await sleep(tahan); await r.continue(); }); } });
    await seret(p, 16, "2026-12-14", 0.5, true); await seret(p, 16, "2026-12-15"); await sleep(1600); expect("a second drag waits for the first: nothing is lost or blamed on a colleague", [tgl(16), /Panitia lain/.test((await all(p, ".toast__msg")).join(" "))], ["2026-12-14 2026-12-14", false]);
    tahan = 0; await p.route("**/api/recruitment/calendar*", async (r) => { await sleep(2500); await r.continue(); }); await seret(p, 16, "2026-12-15"); await seret(p, 16, "2026-12-16"); expect("a drag before the calendar is read again builds on the last one", [tgl(16), /Panitia lain/.test((await all(p, ".toast__msg")).join(" "))], ["2026-12-16 2026-12-16", false]); await p.unroute("**/api/recruitment/calendar*"); await sleep(2700);
    sql("update rec_event set place='Zoom', updated_at=now() + interval '1 day' where id=16"); await urung(p); expect("an undo that came too late says so", await until(async () => /tidak jadi dibatalkan/.test(await kata(p)), true), true); await sleep(800); sql("delete from rec_event where id=16"); await seret(p, 16, "2026-12-17"); expect("a drag on a deleted event", await until(async () => /menghapus acara itu/.test(await kata(p)), true), true); await close();
  },
  /** An event cut off by the month's edge has no handle there. */
  async tepi() {
    siap(); sql("update rec_event set starts_on='2026-11-30' where id=12"); const { p, close } = await buka(); expect("only its real end can be pulled", await p.locator('.pan-bar[data-id="12"]').evaluateAll((x) => x.flatMap((b) => [...b.querySelectorAll("i")].map((i) => i.dataset.ujung))), ["akhir"]); await close();
  },
  /** A stage that has begun is asked about, with the envelopes that go along. */
  async mulai() {
    siap(); const admin = await sebagai("admin"), a = await caasBaru(admin, "101012300441"); const jam = sql("select coalesce(day_start,'12:00') from rec_event where id=15"); sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked,reveal_at) values (${a.id},'wawancara','lolos',true,'2026-12-11T${jam}+07')`);
    const { p, close } = await buka(); await seret(p, 15, "2026-12-10"); expect("asked", await txt(p, `${D} h2`), "Tahap Ini Sudah Berjalan"); const t = await txt(p, D); expect("from, to and the envelopes", [/Jumat, 11 Desember 2026/.test(t), /Kamis, 10 Desember 2026/.test(t), /1 amplop/.test(t)], [true, true, true]); await dlg(p, "Batal"); expect("back where it was", [tgl(15), await until(async () => (await bar(p, 15).getAttribute("aria-label")).includes("11 Desember"), true)], ["2026-12-11 2026-12-11", true]);
    await seret(p, 15, "2026-12-10"); await dlg(p, "Tetap Simpan"); await sleep(900); expect("moved, the envelope with it", [tgl(15), sql(`select to_char(reveal_at at time zone 'Asia/Jakarta','DD') from rec_stage_result where candidate_id=${a.id}`)], ["2026-12-10 2026-12-10", "10"]); await close();
  },
  async hapus() {
    siap(); const admin = await sebagai("admin"), c = await caasBaru(admin, "101012300442"); sql(`insert into rec_attendance (candidate_id,event_id,via) values (${c.id},5,'qr')`); const { p, close } = await buka(); await bar(p, 16).click(); await dlg(p, "Hapus Acara"); expect("asked", (await all(p, `${D} h2`)).at(-1), "Hapus Acara Ini?"); await p.locator(D).last().locator(".btn", { hasText: "Hapus" }).click(); await until(() => sql("select count(*) from rec_event where id=16"), "0"); expect("gone", await until(() => n(p, D), 0), 0);
    await urung(p); expect("Urungkan makes it again", await until(() => sql("select starts_on,kind,stage from rec_event where title='Techmeet Tubes' and edition_id=1"), "2026-12-12|meeting|tubes"), "2026-12-12|meeting|tubes"); expect("the same event, not a copy", sql("select id from rec_event where title='Techmeet Tubes' and edition_id=1"), "16"); await click(p, ".pan-kal .seg button", { hasText: "Agenda" }); await p.getByLabel("Ubah First Meet", { exact: true }).click(); await dlg(p, "Hapus Acara"); await p.locator(D).last().locator(".btn", { hasText: "Hapus" }).click(); expect("one with attendance stays, and why", await until(async () => /1 catatan kehadiran/.test((await all(p, D)).join(" ")), true), true); expect("still there", sql("select count(*) from rec_event where id=5"), "1"); await close();
  },
  /** Somebody else saved, or deleted, the event that is open here. */
  async berubah() {
    siap(); const { p, close } = await buka(); await bar(p, 16).click(); await isi(p, "Tempat", "Ruang Saya"); sql("update rec_event set title='Techmeet Baru', starts_on='2026-12-13', ends_on='2026-12-13', updated_at=now() + interval '1 day' where id=16"); await dlg(p, "Simpan"); expect("told, with the newer dates", await until(async () => /Minggu, 13 Desember 2026/.test((await txt(p, `${D} .gbanner`)) ?? ""), true), true); expect("what was typed stays", await p.locator(D).getByLabel("Tempat", { exact: true }).inputValue(), "Ruang Saya"); expect("nothing overwritten", sql("select title from rec_event where id=16"), "Techmeet Baru");
    await click(p, `${D} .gbanner .btn`, { hasText: "Pakai yang Terbaru" }); expect("the newer one", await p.locator(D).getByLabel("Nama acara", { exact: true }).inputValue(), "Techmeet Baru"); await isi(p, "Tempat", "Ruang Saya"); await dlg(p, "Simpan"); await until(() => n(p, D), 0); expect("then it saves", sql("select title,place from rec_event where id=16"), "Techmeet Baru|Ruang Saya");
    await bar(p, 16).click(); await isi(p, "Tempat", "Lagi"); sql("delete from rec_event where id=16"); await dlg(p, "Simpan"); expect("deleted meanwhile", await until(async () => /menghapus acara ini/.test((await txt(p, `${D} .gbanner`)) ?? ""), true), true); await dlg(p, "Simpan"); await until(() => n(p, D), 0); expect("saving makes it again", sql("select place from rec_event where title='Techmeet Baru'"), "Lagi"); await close();
  },
  /** What the colleague changed is named, also when the dates are the same. */
  async beda() {
    siap(); sql("update rec_event set place='P313', day_start='18:30', day_end='21:00', internal=false where id=16"); const { p, close } = await buka(); await bar(p, 16).click(); await isi(p, "Nama acara", "Punya Saya"); sql("update rec_event set place='Zoom', day_start='19:00', internal=true, updated_at=now() + interval '1 day' where id=16"); await dlg(p, "Simpan"); const s = await until(() => txt(p, `${D} .gbanner p`)); expect("hours, place and who sees it", [/19[:.]00/.test(s), /Zoom/.test(s), /Internal Panitia/i.test(s)], [true, true, true]); await close();
  },
  /** A Pengumuman with sealed results is not dragged into the past. */
  async lampau() {
    siap(); clock("10:00", "09"); const admin = await sebagai("admin"), a = await caasBaru(admin, "101012300443"), jam = sql("select coalesce(day_start,'12:00') from rec_event where id=15"); sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked,reveal_at) values (${a.id},'wawancara','lolos',true,'2026-12-11T${jam}+07')`); const { p, close } = await buka(); await seret(p, 15, "2026-12-08"); expect("refused, and why", [await until(async () => /1 amplop/.test((await kata(p)) ?? ""), true), tgl(15), await n(p, D)], [true, "2026-12-11 2026-12-11", 0]); await close();
  },
  /** Without the right it is read only; on a phone a day is what one taps. */
  async baca() {
    siap(); let s = await buka("asisten"); expect("nothing to change", [await n(s.p, "button.pan-bar"), await n(s.p, ".pan-daftar .icon-btn"), await s.p.locator("button", { hasText: "Tambah Acara" }).count()], [0, 0, 0]); expect("and why", /Hanya Ketua/.test(await txt(s.p, ".pan-kal")), true); await s.close();
    s = await buka("admin", { w: 390, h: 844 }); const { p } = s; expect("nothing beside the screen", await wide(p), 0); await p.locator('[data-date="2026-12-12"]').click(); expect("a tapped day", await txt(p, ".pan-daftar h2"), "Sabtu, 12 Desember 2026"); await p.getByLabel("Ubah Techmeet Tubes", { exact: true }).click(); const b = await p.locator(D).boundingBox(); expect("the dialog fits", [b.x >= 0, b.x + b.width <= 390], [true, true]); await s.close();
  },
});
