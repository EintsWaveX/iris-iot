// Phase 2, page 17: Mode TOT (/tot), docs/superpowers/plans/2026-12-23-v2-phase2-tot.md.
//   cd rig/e2e && RIG_INSTANCE=1 RIG_DIST=… node slices/v2-build/tot.mjs [scenario…]
import { all, click, clock, dlg, expect, fresh, n, rig, run, sleep, sql, start, toast, txt, until, wide } from "./kit.mjs";

const SHOT = "../../.rig/shots/audit/v2-build/";
const foto = (p, nama) => p.screenshot({ path: `${SHOT}tot-${nama}.png`, fullPage: true });
const siap = { wait: ".tot17 [role=tab]" };
const API = "/api/session/tot";
/** One request as the page's own person. */
const api = (p, url, body) => p.evaluate(([u, b]) => fetch(u, b ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) } : undefined).then((r) => r.json()), [url, body]);
const detail = (p) => api(p, `${API}?detail=1`);
const nyala = (p) => api(p, API, { aktif: true });
const mulai = (p, modul = 1, durasiMenit = 120) => api(p, "/api/session", { jenis: "tot", modul, durasiMenit, paksa: "latihan di rig" });
const lagi = async (p, tab = "") => { await p.goto(`${new URL(p.url()).origin}/tot${tab}`, { waitUntil: "domcontentloaded" }); await p.waitForSelector(siap.wait, { timeout: 9000 }); };
/** A dummy's sign-in now, in the running session or outside one. */
const masuk = (nim, sesiId = "null") => sql(`insert into percobaan_masuk (nim,ip,jenis,berhasil,sesi_id,pada) values ('${nim}','127.0.0.1','praktikan',true,${sesiId},'2026-12-01 20:50+07')`);
const saklar = (p) => p.locator(".tot17 input[role=switch]");
const isi = (p, sel = ".tot17") => txt(p, sel).then((x) => x ?? "");
const tekan = (p, teks) => click(p, ".tot17 .btn", { hasText: teks });
const lampau = (k, modul = 2) => sql(`insert into sesi (jenis,tanggal,mulai,modul,status,jumlah_kelompok,dibuat_pada,mulai_pada,selesai_pada) select 'tot','2026-11-20',to_char(time '10:00' + i * interval '1 minute','HH24:MI'),${modul},'selesai',6,now(),now(),now() from generate_series(1,${k}) i`);

await run({
  /** The server: what the page may believe, and which session an order is about. */
  async aturan() {
    fresh(); clock("20:40"); const { p, close } = await start("admin", "/tot");
    expect("nothing runs", (await detail(p)).adaSesi, false);
    await nyala(p); const s = (await mulai(p)).sesi?.id; expect("a TOT session runs", [typeof s, (await detail(p)).adaSesi], ["number", true]);
    masuk("100000", s); masuk("100000", s); masuk("100001", s); masuk("300004", s);
    expect("who joined, per group", (await detail(p)).berjalan.kelompok.map((k) => k.hadir), [2, 0, 1, 0, 0, 0]);
    expect("T5: lengthening another session is refused", (await api(p, "/api/session/durasi", { menit: 135, sesiId: s + 99 })).kode, "sesi_tidak_ada");
    expect("T5: ending another session is refused", [(await api(p, "/api/session/end", { sesiId: s + 99 })).kode, sql(`select status from sesi where id=${s}`)], ["sesi_tidak_ada", "berjalan"]);
    expect("this one is lengthened", (await api(p, "/api/session/durasi", { menit: 135, sesiId: s })).durasiMenit, 135);
    expect("and ended", [(await api(p, "/api/session/end", { sesiId: s })).ok, sql(`select status from sesi where id=${s}`)], [true, "selesai"]);
    await close();
  },

  /** On and off, each asked first; never while a session runs. */
  async saklar() {
    fresh(); clock("00:30"); let { p, close } = await start("admin", "/tot", siap);
    expect("three tabs, off", [await all(p, ".tot17 [role=tab]"), await saklar(p).isChecked(), (await isi(p)).includes("Mode TOT masih mati")], [["Sesi", "Peserta", "Riwayat"], false, true]);
    expect("T1: what stays open to real students", [(await isi(p)).includes("masih bisa masuk untuk melihat dan mengumpulkan TP"), (await isi(p)).includes("tidak bisa masuk sama sekali")], [true, false]);
    expect("1920: nothing sticks out", await wide(p), 0); await foto(p, "mati");
    await saklar(p).click({ force: true }); expect("asked first", [await txt(p, "dialog.dlg[open] h2"), await saklar(p).isChecked()], ["Nyalakan Mode TOT?", false]);
    await dlg(p, "Batal"); expect("no: still off", [await n(p, "dialog.dlg[open]"), (await detail(p)).aktif], [0, false]);
    await saklar(p).click({ force: true }); await dlg(p, "Nyalakan"); expect("on", [await toast(p, "Mode TOT aktif."), await until(() => saklar(p).isChecked(), true)], ["Mode TOT aktif.", true]);
    expect("T4: since when, in the lab's own day, and by whom", /Aktif sejak Selasa, 1 Desember 2026,? 00[.:]3\d, dinyalakan .*RKO/.test(await isi(p)), true);
    await foto(p, "aktif"); const lain = await start("asisten", "/schedule"); expect("T1: the notice on every other page", await until(async () => (await txt(lain.p, "body")).includes("Praktikan asli tidak bisa ikut sesi sampai Mode TOT dimatikan."), true), true); await lain.close();
    await saklar(p).click({ force: true }); await dlg(p, "Matikan"); expect("off, the roster is back", [await toast(p, "Mode TOT dimatikan. Roster asli sudah kembali."), await until(() => saklar(p).isChecked(), false)], ["Mode TOT dimatikan. Roster asli sudah kembali.", false]);
    await close();
    clock("09:35"); rig("session", "2", "2026-12-01"); ({ p, close } = await start("admin", "/tot", siap));
    expect("a session runs: locked, and why", [await saklar(p).isDisabled(), (await isi(p)).includes("Akhiri sesi yang sedang berjalan dulu sebelum mengubah Mode TOT.")], [true, true]); await close();
  },

  /** Start, follow, lengthen, clear, end. */
  async sesi() {
    fresh(); clock("20:40"); let { p, close } = await start("admin", "/tot"); await nyala(p); await lagi(p);
    expect("the start form", [await n(p, ".tot17 .modpick button"), await txt(p, ".tot17 .stepper b"), (await isi(p)).includes("Mulai sekarang dengan 6 kelompok")], [4, "120 menit", true]);
    await click(p, ".tot17 .modpick button", { hasText: "MQTT" }); await click(p, ".tot17 .seg button", { hasText: "90" });
    expect("module and length", [await n(p, ".tot17 .btn:has-text('Mulai TOT Modul 3')"), await txt(p, ".tot17 .stepper b")], [1, "90 menit"]); await foto(p, "mulai");
    await tekan(p, "Mulai TOT Modul 3"); await until(() => n(p, "dialog.dlg[open]"), 1, 4000);
    if (await n(p, "dialog.dlg[open]")) { await p.locator("dialog.dlg[open] :is(input,textarea)").first().fill("latihan di rig"); await dlg(p, "Mulai Tetap"); }
    expect("to the Konsol", await until(() => new URL(p.url()).pathname, "/session", 9000), "/session");
    const s = sql("select id||' '||modul||' '||durasi_menit from sesi where jenis='tot' and status='berjalan'").split(" "); expect("started as chosen", s.slice(1), ["3", "90"]);
    masuk("200001", s[0]); const k = sql("select id from kelompok where nomor=2"); sql(`insert into jawaban (sesi_id,kelompok_id,soal_kode,isi,benar) values (${s[0]},${k},'m3-x','x',true)`);
    await lagi(p); const baris = () => all(p, ".tot17-prog li"); await until(baris, undefined);
    expect("running, a line per group", [/Modul 3 MQTT berjalan sejak 20[.:]4\d sisa \d+ menit dari 90/i.test(await isi(p)), (await baris()).length, /Kelompok 2 .*ARD.* 1 hadir 1 blank benar 0 tangkapan/.test((await baris())[1])], [true, 6, true]);
    expect("1920: nothing sticks out", await wide(p), 0); await foto(p, "berjalan");
    await click(p, ".tot17-prog li:nth-child(2) .btn", { hasText: "Kosongkan" }); expect("asked, for that group", await txt(p, "dialog.dlg[open] h2"), "Kosongkan Kelompok 2?"); await dlg(p, "Kosongkan");
    expect("cleared", [await toast(p, "Kelompok 2 dikosongkan."), sql(`select count(*) from jawaban where sesi_id=${s[0]}`)], ["Kelompok 2 dikosongkan.", "0"]);
    await tekan(p, "Perpanjang"); expect("fifteen minutes to begin with", await txt(p, "dialog.dlg[open] .stepper b"), "15 menit"); await click(p, "dialog.dlg[open] .stepper button:last-child"); await dlg(p, "Perpanjang");
    expect("lengthened", [await toast(p, "Durasi sekarang 110 menit."), sql(`select durasi_menit from sesi where id=${s[0]}`)], ["Durasi sekarang 110 menit.", "110"]);
    sql(`update sesi set durasi_menit=143 where id=${s[0]}`); await lagi(p); await tekan(p, "Perpanjang"); expect("never past 150", await txt(p, "dialog.dlg[open] .stepper b"), "7 menit"); await dlg(p, "Batal");
    await tekan(p, "Akhiri Sesi TOT"); await dlg(p, "Akhiri Sesi TOT"); expect("ended", [await toast(p, "Sesi TOT diakhiri. Ada di Riwayat."), sql(`select status from sesi where id=${s[0]}`)], ["Sesi TOT diakhiri. Ada di Riwayat.", "selesai"]);
    expect("back to the start form", await until(() => n(p, ".tot17 .modpick button"), 4), 4); await close();
    // T5: the page is stale, a real session runs by now
    await start("admin", "/tot").then(async (a) => { await mulai(a.p); await a.close(); });
    ({ p, close } = await start("admin", "/tot", siap)); await until(baris.bind(null), undefined).catch(() => {});
    const basi = sql("select id from sesi where status='berjalan'"); sql(`update sesi set status='selesai' where id=${basi}`); sql("update sesi set status='berjalan', mulai_pada=now(), durasi_menit=120 where id=(select max(id) from sesi where jenis='reguler')");
    
    const asli = sql("select id from sesi where status='berjalan'"); expect("the stale page still offers it", await n(p, ".tot17 .btn:has-text('Akhiri Sesi TOT')"), 1); await tekan(p, "Akhiri Sesi TOT"); await dlg(p, "Akhiri Sesi TOT");
    expect("T5: the real session goes on", sql(`select status from sesi where id=${asli}`), "berjalan"); await close();
  },

  /** The review's findings: a page that has not heard of a change yet (its read is frozen) neither ends, shortens nor mislabels anything. */
  async basi() {
    fresh(); clock("20:40"); let { p, close } = await start("admin", "/tot", siap); const beku = async () => { const d = await detail(p); await p.route(/session\/tot\?detail=1/, (r) => r.fulfill({ json: d })); }, cair = () => p.unrouteAll({ behavior: "ignoreErrors" });
    const jalan = () => sql("select id||' '||modul||' '||durasi_menit from sesi where status='berjalan'").split(" ");
    await beku(); await nyala(p); await saklar(p).click({ force: true }); await dlg(p, "Nyalakan"); expect("I3: a colleague was first: said, and the question is gone", [await toast(p, "Mode TOT sudah aktif."), await until(() => n(p, "dialog.dlg[open]"), 0, 2000)], ["Mode TOT sudah aktif.", 0]); await cair(); await lagi(p);
    await p.route("**/api/session/tot", (r) => r.fulfill({ status: 403, json: { ok: false, kode: "tanpa_hak" } })); await saklar(p).click({ force: true }); await dlg(p, "Matikan"); expect("I3: no right any more: said so", await toast(p, "Kamu tidak punya hak untuk ini."), "Kamu tidak punya hak untuk ini."); await cair(); await lagi(p);
    await beku(); const s = (await mulai(p, 1)).sesi.id; await tekan(p, "Mulai TOT Modul 1"); if (await until(() => n(p, "dialog.dlg[open]"), 1, 3000)) { await p.locator("dialog.dlg[open] :is(input,textarea)").first().fill("latihan di rig"); await dlg(p, "Mulai Tetap"); }
    expect("I1: a start never ends the running session", [await toast(p, "Masih ada sesi yang berjalan. Akhiri dulu."), jalan()[0], new URL(p.url()).pathname], ["Masih ada sesi yang berjalan. Akhiri dulu.", String(s), "/tot"]); await cair(); await lagi(p);
    await beku(); await api(p, "/api/session/durasi", { menit: 150, sesiId: s }); await tekan(p, "Perpanjang"); await dlg(p, "Perpanjang"); expect("I4: lengthening never shortens", [await toast(p, "Durasinya baru diubah orang lain. Coba lagi."), jalan()[2]], ["Durasinya baru diubah orang lain. Coba lagi.", "150"]); await cair();
    sql(`update sesi set durasi_menit=60, mulai_pada=mulai_pada - interval '56 minutes' where id=${s}`); await sleep(1200); await lagi(p); await until(() => n(p, ".tot17-prog li"), 6); await tekan(p, "Perpanjang"); const step = () => txt(p, "dialog.dlg[open] .stepper b"); for (let i = 0; i < 4; i++) await p.locator("dialog.dlg[open] .stepper button").first().click({ force: true, timeout: 1000 }).catch(() => {});
    expect("I5: the least it offers is what the server takes", await step(), "15 menit"); await dlg(p, "Perpanjang"); expect("four minutes left: lengthened", [await toast(p, "Durasi sekarang 75 menit."), jalan()[2]], ["Durasi sekarang 75 menit.", "75"]);
    expect("M4: emptying a group names its session", (await api(p, API, { resetKelompok: 1, sesiId: s + 99 })).kode, "sesi_tidak_ada");
    await api(p, "/api/session/end", { sesiId: s }); await api(p, API, { atur: { divisi: ["ARM", "ARD"], perKelompok: 3 } }); expect("resumed", (await api(p, "/api/session/lanjutkan", { sesiId: s })).ok, true); masuk("100000", s); masuk("600000", s);
    expect("M2: a resumed session shows its own groups", (await detail(p)).berjalan.kelompok.map((g) => `${g.nomor}${g.divisi}${g.hadir}`), ["1ASO1", "2ARD0", "3ADS0", "4ADC0", "5AER0", "6ARM1"]);
    await api(p, "/api/session/end", { sesiId: s }); await lagi(p, "?tab=riwayat"); await click(p, ".tot17-hist .btn--danger"); await until(() => n(p, "dialog.dlg[open]"), 1); await api(p, API, { hapusSesi: s }); await click(p, "dialog.dlg[open] .btn--danger"); expect("I3: deleted by somebody else: said, and the question is gone", [await toast(p, "Sesi itu sudah tidak ada."), await until(() => n(p, "dialog.dlg[open]"), 0, 2000)], ["Sesi itu sudah tidak ada.", 0]);
    lampau(3); await lagi(p, "?tab=riwayat"); await tekan(p, "Hapus Semua"); await until(() => n(p, "dialog.dlg[open]"), 1); sql("delete from sesi where jenis='tot' and id=(select max(id) from sesi where jenis='tot')"); const sisa = `${sql("select count(*) from sesi where jenis='tot'")} sesi TOT dihapus.`; await dlg(p, "Hapus Semua"); expect("M8: how many went, by the server", await toast(p, sisa), sisa); 
    await lagi(p, "?tab=peserta"); await click(p, ".tot17-divs button", { hasText: "AER" }); expect("M9: the unsaved choice shows its accounts", (await txt(p, ".tot17-pra"))?.includes("Kelompok 3 · AER 500000 … 500002"), true); await p.route(/session\/tot\?detail=1/, async (r) => { await sleep(4000); await r.continue().catch(() => {}); }); await tekan(p, "Simpan Peserta"); await toast(p, "Peserta disimpan. Roster TOT sudah mengikuti."); expect("M1: what I saved stays on screen", (await all(p, ".tot17-divs [aria-pressed=true]")).length, 3); await cair(); await close();
    ({ p, close } = await start("devARM", "/tot", siap)); const d = await mulai(p, 2); expect("I2: whoever has the Jadwal right may start, lengthen and end it", [d.ok, (await api(p, "/api/session/durasi", { menit: 135, sesiId: d.sesi?.id })).ok, (await api(p, "/api/session/end", { sesiId: d.sesi?.id })).ok], [true, true, true]); await close();
    const a = await start("asisten", "/tot"); expect("I2: nobody else", (await mulai(a.p, 2)).kode, "tanpa_hak"); await a.close();
    await start("admin", "/tot").then(async (x) => { await mulai(x.p); await x.close(); }); ({ p, close } = await start("admin", "/tot", { ...siap, w: 390, h: 844 })); expect("M10: on a phone the running session comes first", await p.evaluate(() => document.querySelector(".tot17-sesi").getBoundingClientRect().top < document.querySelector(".tot17-sw").getBoundingClientRect().top), true); await close();
  },

  /** Which divisions, in what order, how many accounts; nothing chosen is lost. */
  async peserta() {
    fresh(); clock("20:40"); const { p, close } = await start("admin", "/tot?tab=peserta", { ...siap });
    const div = () => all(p, ".tot17-divs button"), klik = (d) => click(p, ".tot17-divs button", { hasText: d }), tersimpan = () => sql("select nilai->'atur' from pengaturan where kunci='tot'").replace(/\s/g, "");
    expect("the address opens the tab, six divisions", [await txt(p, ".tot17 [aria-selected=true]"), (await div()).length, (await isi(p)).includes("6 kelompok, 60 akun")], ["Peserta", 6, true]);
    expect("nothing to save yet", await p.locator(".tot17 .btn", { hasText: "Simpan Peserta" }).isDisabled(), true);
    await klik("ASO"); await klik("ADS"); await klik("ASO"); expect("the order is the order picked", [(await div())[0], (await isi(p)).includes("5 kelompok, 50 akun")], ["5 ASO", true]);
    // T6: a live update and a colleague's save do not throw it away
    await api(p, API, { atur: { divisi: ["ARM", "AER"], perKelompok: 4 } }); await p.waitForTimeout(1500);
    expect("T6: my choice stays", (await div())[0], "5 ASO");
    await click(p, ".tot17 [role=tab]", { hasText: "Riwayat" }); expect("T6: leaving asks", await n(p, "dialog.dlg[open]"), 1); await click(p, "dialog.dlg[open] .dlg__left");
    await tekan(p, "Kembalikan"); expect("Kembalikan: what is saved now", (await isi(p)).includes("2 kelompok, 8 akun"), true);
    await klik("ASO"); await tekan(p, "Simpan Peserta"); expect("saved", [await toast(p, "Peserta disimpan."), tersimpan()], ["Peserta disimpan.", '{"divisi":["ARM","AER","ASO"],"perKelompok":4}']);
    for (const d of ["ARM", "AER", "ASO"]) await klik(d); expect("none at all: said, cannot be saved", [(await isi(p)).includes("Pilih minimal satu divisi."), await p.locator(".tot17 .btn", { hasText: "Simpan Peserta" }).isDisabled()], [true, true]); await tekan(p, "Kembalikan");
    await nyala(p); await mulai(p); await lagi(p, "?tab=peserta"); expect("locked while a session runs, and why", [await p.locator(".tot17-divs button").first().isDisabled(), (await isi(p)).includes("Peserta bisa diubah lagi setelah sesi selesai.")], [true, true]);
    await close();
  },

  /** The accounts, folded per group: who is in, copy a NIM, sign out one or all. */
  async akun() {
    fresh(); clock("20:40"); const { p, close } = await start("admin", "/tot"); await api(p, API, { atur: { divisi: ["ARD", "ASO"], perKelompok: 8 } }); await nyala(p); sql("delete from percobaan_masuk where length(nim)=6"); masuk("200000"); masuk("200003"); masuk("100001"); await lagi(p, "?tab=peserta");
    const grup = () => all(p, ".tot17-grp summary"); expect("groups in their order, then who sits out", [(await grup()).slice(0, 3), (await grup()).length], [["Kelompok 1 · ARD 200000 … 200007 2 masuk", "Kelompok 2 · ASO 100000 … 100007 1 masuk", "ADS 300000 … 300009 Tidak ikut"], 6]);
    await click(p, ".tot17 .seg button", { hasText: "Sedang Masuk · 3" }); expect("only who is in, unfolded", [(await grup()).length, await n(p, ".tot17-grp li")], [2, 3]); await foto(p, "akun");
    await p.context().grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {}); await click(p, ".tot17-nim", { hasText: "200003" }); expect("copied", [await toast(p, "200003 disalin."), await p.evaluate(() => navigator.clipboard.readText())], ["200003 disalin.", "200003"]);
    clock("21:00"); await click(p, ".tot17-grp li .btn", { hasText: "Keluarkan" }); expect("one out", [await toast(p, "200000 dikeluarkan."), await until(() => n(p, ".tot17-grp li"), 2)], ["200000 dikeluarkan.", 2]);
    await tekan(p, "Keluarkan Semua"); await dlg(p, "Keluarkan Semua"); expect("all out", [await toast(p, "Semua akun TOT dikeluarkan."), await until(async () => (await isi(p)).includes("Belum ada akun TOT yang masuk."), true)], ["Semua akun TOT dikeluarkan.", true]);
    expect("nobody left to sign out", await p.locator(".tot17 .btn", { hasText: "Keluarkan Semua" }).first().isDisabled(), true); await close();
  },

  /** What was practised; delete one or all, by their true number. */
  async riwayat() {
    fresh(); clock("20:40"); lampau(61); const semua = +sql("select count(*) from sesi where jenis='tot' and status<>'berjalan'"); const { p, close } = await start("admin", "/tot?tab=riwayat", siap);
    expect("the newest sixty, ten to a page, and that there are more", [await until(() => n(p, ".tot17-hist li"), 10), (await isi(p)).includes(`60 terbaru dari ${semua}`)], [10, true]);
    expect("a report each", await p.locator(".tot17-hist li a").first().getAttribute("href"), /^\/reports\?sesi=\d+$/);
    await click(p, ".tot17-hist li:first-child .btn--danger"); await dlg(p, "Hapus"); expect("one deleted", [await toast(p, "1 sesi TOT dihapus."), +sql("select count(*) from sesi where jenis='tot'")], ["1 sesi TOT dihapus.", semua - 1]);
    await tekan(p, "Hapus Semua"); expect("T3: the true number is named", (await txt(p, "dialog.dlg[open]")).includes(`${semua - 1} sesi TOT yang sudah selesai dihapus`), true); await dlg(p, "Hapus Semua");
    expect("all deleted", [await toast(p, `${semua - 1} sesi TOT dihapus.`), await until(async () => (await isi(p)).includes("Belum ada sesi TOT yang selesai."), true), sql("select count(*) from sesi where jenis='tot'")], [`${semua - 1} sesi TOT dihapus.`, true, "0"]); await close();
  },

  /** An asisten without the right sees all of it and is offered nothing. */
  async baca() {
    fresh(); clock("20:40"); lampau(2); const a = await start("admin", "/tot"); await nyala(a.p); await mulai(a.p); await a.close();
    const { p, close } = await start("asisten", "/tot", siap); expect("said once", (await isi(p)).includes("Hanya Kepala Divisi, DEV dan Admin yang bisa mengubahnya."), true);
    expect("Sesi: to the Konsol only", [await all(p, ".tot17 .gpanel .btn"), await saklar(p).isDisabled()], [["Buka Konsol"], true]);
    await click(p, ".tot17 [role=tab]", { hasText: "Peserta" }); expect("Peserta: nothing to press but copy", [await all(p, ".tot17 .gpanel .btn"), await p.locator(".tot17-divs button").first().isDisabled()], [[], true]);
    await click(p, ".tot17 [role=tab]", { hasText: "Riwayat" }); expect("Riwayat: reports only", [...new Set(await all(p, ".tot17 .gpanel .btn"))], ["Laporan"]); await foto(p, "baca"); await close();
    for (const [siapa, teks] of [["guest", "Masuk"]]) { const g = await start(siapa, "/tot"); expect(`${siapa}: sent to sign in`, (await txt(g.p, "main")).includes(teks), true); await g.close(); }
  },

  /** A failed load or action says so. */
  async galat() {
    fresh(); clock("20:40"); let mati = true; const { p, close } = await start("admin", "/tot", { before: (x) => x.route(`**${API}?detail=1`, (r) => (mati ? r.fulfill({ status: 500, json: { ok: false } }) : r.continue())) });
    expect("T7: said, with a way to try again", await until(() => n(p, "main .btn:has-text('Coba Lagi')"), 1), 1); mati = false; await click(p, "main .btn", { hasText: "Coba Lagi" }); expect("then it is there", await until(() => n(p, ".tot17 [role=tab]"), 3), 3);
    await p.route(`**${API}`, (r) => (r.request().method() === "POST" ? r.abort() : r.continue())); await saklar(p).click({ force: true }); await dlg(p, "Nyalakan");
    expect("a failed action: said, still off, the question stays", [await toast(p, "Tidak dapat menghubungi server. Coba lagi."), await saklar(p).isChecked(), await n(p, "dialog.dlg[open]")], ["Tidak dapat menghubungi server. Coba lagi.", false, 1]); await close();
    for (const [h, t] of [[844, "dark"], [844, "light"]]) { const s = await start("admin", "/tot?tab=peserta", { ...siap, w: 390, h, theme: t }); expect(`390 ${t}: nothing sticks out`, await wide(s.p), 0); await foto(s.p, `hp-${t}`); await s.close(); }
  },
});
