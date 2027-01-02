// Jadwal (page 07). Every scenario restores the rig itself.
//   RIG_INSTANCE=3 node slices/v2-build/jadwal.mjs [data week slot slotPergi slotHak slotModul modul kalender impor atur basi rekan sisa tim]
import { all, click, clock, dlg, expect, fresh, n, run, sleep, sql, start, toast, txt, until, wide } from "./kit.mjs";

/** The sheet as it is copied: 24 columns, Senin slot 1 to Sabtu slot 4, one line per group. */
const lembar = (isi) => {
  const kolom = Array.from({ length: 24 }, (_, j) => isi[`${Math.floor(j / 4) + 1}-${(j % 4) + 1}`] ?? []);
  return Array.from({ length: Math.max(...kolom.map((x) => x.length)) }, (_, i) => kolom.map((x) => x[i] ?? "").join("\t")).join("\n");
};
const post = (p, url, isi) => p.evaluate(([u, b]) => fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), [url, isi]);

const W = { wait: ".wk .c7" };
/** What a cell says, without the words only a screen reader gets. */
const sel = (p, id) => p.$eval(`.c7[data-slot="${id}"]`, (e) => { const x = e.cloneNode(true); x.querySelectorAll(".sr").forEach((y) => y.remove()); return [...x.querySelectorAll(".badge, .ac, .c7__say, .c7__none")].map((y) => y.textContent.trim()).join(" "); }).catch(() => null);
const nim = (kode) => sql(`select nim from asisten where kode='${kode}'`);
/** Every kind of cell, on Selasa 1 Desember: this week's from Selasa on, next week's Senin. */
const ragam = () => {
  sql(`update jadwal set pengganti='[{"kode":"BAR","tag":"fit"},{"kode":"CAD","tag":"a24"}]' where id=1; update jadwal set libur_tanggal='2026-12-01' where id=7; update jadwal set status='segera', asisten='[]' where id=8`);
  sql(`update jadwal set asisten='["KAE","KRM","","EAR","ZZZ"]' where id=13; update jadwal set kelas='internasional', jumlah_kelompok=10, asisten='["MAE","SAR","WAS","BAR","CAD","KAS","KAR","KAD","KAC","KRM"]' where id=10; update jadwal set warna_kosong='merah' where id=3`);
  sql(`insert into izin (nim,jadwal_id,tanggal,dibuat_oleh) values ('${nim("KRM")}',2,'2026-12-07','x'),('${nim("KAD")}',2,'2026-12-07','x')`);
  sql(`insert into penugasan_slot (jadwal_id,tanggal,kelompok_nomor,nim,jenis,diminta_oleh) values (2,'2026-12-07',4,'${nim("BAR")}','pengganti','x'),(9,'2026-12-02',3,'${nim("CAD")}','sukarela','x'),(9,'2026-12-02',null,'${nim("KAS")}','sukarela','x')`);
};

const D = "dialog.dlg--side[open]";
const TOP = "dialog.dlg[open]:not(.dlg--side)";
const buka = async (p, id) => { await click(p, `.c7[data-slot="${id}"]`); await until(() => n(p, D)); };
const simpan = async (p) => { await click(p, `${D} .dlg__acts .btn--primary`); return until(async () => !(await n(p, `${D} .dlg__acts .badge--warn`)), true); };
const tutup = async (p) => { await click(p, `${D} .dlg__acts .btn:not(.btn--primary)`); };
/** Picks a person for a button of the sheet. */
const pilih = async (p, tombol, kode) => { await click(p, `${D} ${tombol}`); await click(p, `${TOP} .arow`, { hasText: kode }); await until(async () => !(await n(p, TOP)), true); };
const grup = (i, x) => `.pairs > li:nth-child(${i}) ${x}`;
const baris = (id, kolom) => sql(`select ${kolom} from jadwal where id=${id}`);

const S = "/api/session/schedule", G = "2026-ganjil", ubah = (p, hari, slot, x) => post(p, S, { semester: G, hari, slot, ubah: x });
const mod = (id, m) => `.pmrow[data-slot="${id}"] .pmc:nth-of-type(${m})`;
const kode = (p, id, m) => all(p, `${mod(id, m)} .pmk`).then((x) => x.join(" "));
const lists = (id) => JSON.parse(baris(id, "asisten_modul::text"));

run({
  /** Pairs per module: the switch, a code changed in place, Acak and Putar, what already ran, a PJ. */
  async modul() {
    fresh(); clock("09:16"); let p, close; const MW = { wait: ".pmrow" };
    sql("update sesi set jenis='susulan' where jenis='reguler' and id<>1"); // only Senin slot 1 taught, Module 1
    ({ p, close } = await start("admin", "/schedule?tab=modul", MW)); const T = ".pmtop";
    expect("a row per slot, a column per module", [await n(p, ".pmrow"), await n(p, '.pmrow[data-slot="1-1"] .pmc'), await txt(p, ".tabs [aria-selected=true]")], [6, 4, "Per Modul"]);
    expect("off: the lists wait", (await txt(p, `${T} .pmtop__sw .small`)).startsWith("Mati."), true); await click(p, `${T} .switch`); expect("the switch saves at once", [await toast(p, "Pasangan per Modul menyala."), await until(() => txt(p, `${T} .pmtop__sw .small`).then((x) => x.startsWith("Menyala.")), true)], ["Pasangan per Modul menyala.", true]);
    expect("every slot starts from its default pairs, met again and again", [await kode(p, "1-2", 4), await txt(p, `${mod("1-2", 4)} .badge--warn`)], ["KAD KAC KAE KRM NAS", "5 bertemu lagi"]);
    expect("a module that ran is locked", [await txt(p, `${mod("1-1", 1)} .badge`), await n(p, `${mod("1-1", 1)} button`)], ["Sudah Berjalan", 0]);
    await click(p, `${mod("1-2", 2)} button.pmk`); expect("the slot's own people, and nobody", [await txt(p, `${TOP} h2`), await all(p, `${TOP} .arow b.mono`), await txt(p, `${TOP} .arow`)], ["Pilih Asisten Modul 2, Kelompok 1", ["KAD", "KAC", "KAE", "KRM", "NAS"], "Kosongkan"]); await click(p, `${TOP} .arow`, { hasText: "NAS" });
    expect("changed where it stands, not saved yet", [await kode(p, "1-2", 2), await txt(p, ".savebar > span"), lists(2)], ["NAS KAC KAE KRM NAS", "1 slot berubah belum disimpan", {}]);
    await click(p, `${T} .stepper button:last-child`); expect("the module count waits for it", await toast(p, "Simpan atau buang perubahan pasangan dulu sebelum mengubah jumlah modul."), "Simpan atau buang perubahan pasangan dulu sebelum mengubah jumlah modul.");
    await click(p, ".tabs [role=tab]", { hasText: "Mingguan" }); expect("another tab asks", await txt(p, `${TOP} .dlg__head .small`), "Perubahan pasangan per modul hilang kalau kamu kembali sekarang."); await dlg(p, "Tetap di Sini"); expect("and stays", [await n(p, ".pmrow"), await kode(p, "1-2", 2)], [6, "NAS KAC KAE KRM NAS"]);
    await click(p, ".slotbtn"); await click(p, ".slotrow", { hasText: "Genap 2026/2027" }); expect("another semester too", await txt(p, `${TOP} h2`), "Perubahan Belum Disimpan"); await dlg(p, "Tetap di Sini");
    await click(p, ".savebar .btn--primary"); expect("saved", [await toast(p, "Pasangan 1 slot tersimpan."), await until(async () => !(await n(p, ".savebar")), true), lists(2)["2"]], ["Pasangan 1 slot tersimpan.", true, ["NAS", "KAC", "KAE", "KRM", "NAS"]]);
    await click(p, ".pmbar .btn", { hasText: "Putar Semua" }); expect("rotate: nobody meets the same asisten twice; what ran stays", [await n(p, `${mod("1-2", 4)} .badge--warn`), await kode(p, "1-2", 1), await kode(p, "1-2", 2), await kode(p, "1-1", 1)], [0, "KAD KAC KAE KRM NAS", "KAC KAE KRM NAS KAD", "KAS KAR KAD KAC KAE"]);
    await click(p, ".savebar .btn", { hasText: "Buang" }); expect("dropped", [await n(p, ".savebar"), await kode(p, "1-2", 2)], [0, "NAS KAC KAE KRM NAS"]);
    await click(p, ".pmbar .btn", { hasText: "Acak Semua" }); await click(p, ".savebar .btn--primary"); await until(async () => !(await n(p, ".savebar")), true); expect("shuffle: every slot saved, what ran untouched, no group meets anyone twice", [sql("select count(*) from jadwal where asisten_modul::text <> '{}'"), lists(1)["1"] ?? null, (() => { const l = lists(2); return [0, 1, 2, 3, 4].every((g) => new Set([1, 2, 3, 4].map((m) => l[m][g])).size === 4); })()], ["6", null, true]);
    await click(p, '.pmrow[data-slot="1-2"] [aria-label^="Kembali ke Bawaan"]'); await click(p, ".savebar .btn--primary"); await until(async () => !(await n(p, ".savebar")), true); expect("one slot back to its default", [lists(2), (await txt(p, '.pmrow[data-slot="1-2"] header .small'))], [{}, "PJ KAD · Bawaan"]);
    await click(p, `${T} .stepper button:last-child`); expect("five modules", [await until(() => n(p, '.pmrow[data-slot="1-1"] .pmc'), 5), await wide(p)], [5, 0]);
    await click(p, '.pmrow[data-slot="3-1"] .btn', { hasText: "Lihat di Jadwal" }); expect("to the slot in the week", [await txt(p, `${D} .dlg__head .small`), await n(p, ".wk")], ["Rabu · Slot 1 · 06:30", 1]);
    await click(p, `${D} .btn`, { hasText: "Buka Per Modul" }); await sleep(300); expect("and back to its row", [await n(p, D), await p.evaluate(() => [document.activeElement.dataset.slot, "fokus" in document.activeElement.dataset])], [0, ["3-1", true]]); await close();

    ({ p, close } = await start("adsHadir", "/schedule?tab=modul", MW)); expect("a PJ changes only their own slot", [await p.$$eval(".pmrow:has(button.pmk)", (x) => x.map((e) => e.dataset.slot)), await p.isDisabled(`${T} input`), await n(p, `${T} .stepper`)], [["3-1"], true, 0]);
    await click(p, ".pmbar .btn", { hasText: "Putar Semua" }); await click(p, ".savebar .btn--primary"); expect("also with Putar Semua Slot", await toast(p, "Pasangan 1 slot tersimpan."), "Pasangan 1 slot tersimpan."); await close();
    ({ p, close } = await start("asisten", "/schedule?tab=modul", W)); expect("no tab for who can't change any", [await all(p, ".tabs [role=tab]"), await n(p, ".wk")], [["Mingguan", "Kalender"], 1]); await close();
    ({ p, close } = await start("admin", "/schedule?tab=modul", { ...MW, w: 390, h: 844 })); expect("390: what ran is folded, nothing sticks out", [await n(p, '.pmrow[data-slot="1-1"] .pmc'), await wide(p)], [4, 0]); await click(p, ".pmran"); expect("until asked", await n(p, '.pmrow[data-slot="1-1"] .pmc'), 5); await close();
  },

  /** Kalender, Deteksi Modul and Pengaturan Jadwal. */
  async kalender() {
    fresh(); clock("09:16"); let p, close; const K = { wait: ".kd" };
    ({ p, close } = await start("admin", "/schedule?tab=kalender", K));
    expect("two months, today picked", [await all(p, ".kbl h2"), await p.getAttribute(".kd[aria-pressed=true]", "aria-label"), await n(p, ".kd[aria-current=date]"), await wide(p)], [["Desember 2026", "Januari 2027"], "Selasa, 1 Desember 2026, Minggu Modul 3", 1, 0]);
    expect("the day's list", [await txt(p, ".kal__side .lbl"), await all(p, ".kal__side > div:first-child li b")], ["Selasa, 1 Desember 2026 · Hari Ini", ["Minggu Modul 3"]]);
    expect("what comes next", await all(p, ".kal__side > div:last-child li b"), ["TP Modul 4", "Minggu Modul 4"]);
    await click(p, ".kal__side li button", { hasText: "Minggu Modul 4" }); expect("a next event opens its day", await txt(p, ".kal__side .lbl"), "Senin, 7 Desember 2026");
    await click(p, '[aria-label="Bulan lalu"]'); expect("a month back, and the way home", [await all(p, ".kbl h2"), await txt(p, ".kal__nav .btn")], [["November 2026", "Desember 2026"], "Bulan Ini"]); await click(p, ".kal__nav .btn"); expect("this month again", [(await all(p, ".kbl h2"))[0], await n(p, ".kal__nav .btn")], ["Desember 2026", 0]);

    await click(p, ".ph .btn", { hasText: "Deteksi Modul" }); expect("four weeks", await all(p, ".dtl b"), ["Minggu Ini", "Minggu Depan", "2 Minggu Lagi", "3 Minggu Lagi"]);
    expect("which module each has", await all(p, ".dtl .small"), ["30 November sampai 5 Desember · Modul 3", "7 sampai 12 Desember · Modul 4", "14 sampai 19 Desember · Belum ada modul", "21 sampai 26 Desember · Belum ada modul"]);
    await click(p, ".dtl li:nth-child(2) .switch"); expect("next week postponed, Modul 4 a week later", [await toast(p, "Minggu itu ditunda. Semua slotnya libur."), await until(async () => (await all(p, ".dtl .small")).slice(1, 3).join(" | "), "7 sampai 12 Desember · Ditunda | 14 sampai 19 Desember · Modul 4")], ["Minggu itu ditunda. Semua slotnya libur.", "7 sampai 12 Desember · Ditunda | 14 sampai 19 Desember · Modul 4"]);
    await click(p, `${TOP} .dlg__acts .btn`); expect("the banner and the calendar agree", [await n(p, ".gbanner--warn"), await until(() => p.getAttribute('.kd[aria-label^="Senin, 7 Desember"]', "aria-label"), "Senin, 7 Desember 2026, Tanpa Praktikum")], [1, "Senin, 7 Desember 2026, Tanpa Praktikum"]);
    await click(p, ".ph .btn", { hasText: "Deteksi Modul" }); await click(p, ".dtl li:nth-child(2) .switch"); expect("and back", [await toast(p, "Penundaan dibatalkan. Deteksi modul menyala lagi."), await until(() => n(p, ".gbanner--warn"), 0)], ["Penundaan dibatalkan. Deteksi modul menyala lagi.", 0]); await click(p, `${TOP} .dlg__acts .btn`);

    await click(p, '.ph [aria-label="Pengaturan Jadwal"]'); expect("nothing changed, nothing to save", await p.isDisabled(`${TOP} .btn--primary`), true);
    const langkah = (i, k) => click(p, `${TOP} .ed__row >> nth=${i - 1} >> .stepper button:${k}`);
    await langkah(1, "last-child"); await langkah(3, "first-child"); expect("five minutes a step", await p.$$eval(`${TOP} .ed__row .stepper`, (x) => x.map((e) => e.textContent.match(/\d+/)[0])), ["20", "5", "25", "3"]);
    await langkah(4, "last-child"); await p.screenshot({ path: "../../.rig/shots/audit/v2-build/jadwal-setelan-1920.png" });
    await langkah(3, "first-child"); expect("the most stops at the default", await p.isDisabled(`${TOP} .ed__row >> nth=2 >> .stepper button:first-child`), true);
    await click(p, `${TOP} .btn--primary`); await until(async () => !(await n(p, TOP)), true); expect("saved", sql("select string_agg(nilai::text, ' ' order by kunci) from pengaturan where kunci like 'jendela%' or kunci='board_silence'"), '4 {"max": 20, "min": 5} 20');
    await click(p, ".slotbtn"); await click(p, ".slotrow", { hasText: "Genap 2026/2027" }); expect("another semester has no calendar and no detection", [await until(() => n(p, ".kd"), 0), (await all(p, ".tabs [role=tab]")).includes("Kalender"), await n(p, ".ph .btn:not(.slotbtn)")], [0, false, 0]); await close();

    ({ p, close } = await start("adsHadir", "/schedule?tab=kalender", K)); expect("an Asisten: the calendar, no settings", [await all(p, ".tabs [role=tab]"), await n(p, ".ph .acts button")], [["Mingguan", "Per Modul", "Kalender"], 1]); await close();
    ({ p, close } = await start("adsHadir", "/schedule?tab=kalender", { wait: ":is(.sv, .errview)", before: (pg) => pg.route("**/api/tp/kalender*", (r) => r.fulfill({ status: 500, body: "x" })) })); expect("it cannot load", [await txt(p, ":is(.sv, .errview) h2"), await all(p, ":is(.sv, .errview) .btn")], ["Kalender belum bisa dimuat.", ["Coba Lagi"]]); await close();
    ({ p, close } = await start("adsHadir", "/schedule?tab=kalender", { ...K, w: 390, h: 844 })); expect("390: one month, nothing sticks out", [await p.$$eval(".kbl", (x) => x.filter((e) => e.offsetParent).length), await wide(p)], [1, 0]); await close();
  },

  /** Paste the sheet: the live preview, what it cannot read, and the question. */
  async impor() {
    fresh(); clock("09:16"); let p, close;
    const semua = JSON.parse(sql("select json_object_agg(hari||'-'||slot, asisten) from jadwal where status='aktif'"));
    ({ p, close } = await start("admin", "/schedule?tab=impor", { wait: ".imp" })); const L = ".imp > .card:last-child", isi = (i, x) => p.fill(`.imp .fld:nth-of-type(${i}) textarea`, x), siap = () => until(() => n(p, `${L} .imp__akibat`));
    expect("nothing pasted yet", [await txt(p, `${L} p`), await n(p, `${L} .btn`)], ["Tempel blok Asisten Default dulu.", 0]);
    await p.fill(".imp textarea >> nth=0", lembar(semua)); await siap(); expect("the same sheet changes nothing", [await all(p, `${L} .imp__akibat li`), await p.isDisabled(`${L} .btn--primary`)], [["Tempelan ini sama dengan jadwal sekarang."], true]);
    const { "3-2": pergi, ...baru } = { ...semua, "2-2": ["EAR", "LAD", "GAC", "QQQ"], "5-1": ["KAS", "KAR"] };
    await p.fill(".imp textarea >> nth=0", lembar(baru)); await until(() => n(p, `${L} .badge--warn`)); expect("unknown codes are named", [await all(p, `${L} .badge--warn`), await n(p, `${L} .imp__akibat`)], [["QQQ"], 1]);
    const { "3-2": _, ...pas } = { ...semua, "2-2": ["EAR", "LAD", "GAC", "MAE"], "5-1": ["KAS", "KAR"] };
    await p.fill(".imp textarea >> nth=0", `${lembar(pas)}\ncatatan panjang`); await until(async () => (await all(p, `${L} .badge--warn`)).join(), "CATATAN PANJANG");
    expect("what changes and what goes, by name", await all(p, `${L} .imp__akibat li`), ["1 slot berubah, 1 slot baru.", "Tidak ada di tempelan, jadi ditandai tidak ada praktikum: Rabu · Slot 2 · 09:30. Asisten dan riwayatnya tetap tersimpan.", "Tidak lagi di slotnya, jadi dilepas dari PJ: NAS.", "Blok pengganti kosong, jadi daftar pengganti tidak berubah.", "Izin, pengganti per tanggal, jumlah kelompok dan jendela mulai slot lain tetap."]);
    await click(p, `${L} .btn--primary`); expect("the question says it again", [await txt(p, `${TOP} h2`), (await txt(p, `${TOP} .dlg__head .small`)).includes("Rabu · Slot 2 · 09:30")], ["Ganti Seluruh Jadwal Semester?", true]); await dlg(p, "Batal"); expect("no writes nothing", sql("select count(*) from jadwal where hari=5"), "0");
    await click(p, `${L} .btn--primary`); await dlg(p, "Ganti Jadwal Ganjil 2026/2027"); expect("yes replaces it and opens the week", [await until(() => n(p, ".wk")), await sel(p, "2-2"), sql("select status from jadwal where hari=3 and slot=2")], [1, "EAR EAR LAD GAC MAE", "kosong"]); await close();
    ({ p, close } = await start("admin", "/schedule?tab=impor", { wait: ".imp" })); await p.fill(".imp textarea >> nth=0", "catatan panjang"); expect("nothing readable", await until(async () => (await txt(p, L)).includes("Tidak ada slot yang terbaca dari tempelan ini."), true), true);
    await p.route("**/api/session/schedule", (r) => r.fulfill({ status: 500, body: "x" })); await p.fill(".imp textarea >> nth=0", lembar(semua)); expect("no preview: say so, try again", [await until(() => n(p, `${L} .btn`)), await txt(p, `${L} .btn`)], [1, "Coba Lagi"]); await p.unroute("**/api/session/schedule"); await click(p, `${L} .btn`); expect("and again", await until(() => n(p, `${L} .imp__akibat`)), 1); await close();
    ({ p, close } = await start("adsHadir", "/schedule?tab=impor", W)); expect("only for the jadwal right", (await all(p, ".tabs [role=tab]")).includes("Impor"), false); await close();
    ({ p, close } = await start("admin", "/schedule?tab=impor", { wait: ".imp", w: 390, h: 844 })); expect("390: nothing sticks out", await wide(p), 0); await close();
  },

  /** Atur dengan Seret: pick and press, swap, undo, drag, and a save that stops half way. */
  async atur() {
    fresh(); clock("09:16"); let p, close; const A = async (o) => { ({ p, close } = await start("admin", "/schedule?tab=impor", { wait: ".imp", ...o })); await click(p, ".seg--big button", { hasText: "Atur dengan Seret" }); await until(() => n(p, ".kursi")); };
    const k = (id, g) => `.atur__s[data-slot="${id}"] li:nth-child(${g}) .kursi`, isi = (id) => p.$$eval(`.atur__s[data-slot="${id}"] .kursi > span:first-child`, (x) => x.map((e) => e.textContent).join(" ")), org = (c) => click(p, ".atur__o", { hasText: c });
    await A(); const awal = { a: await isi("1-1"), b: await isi("1-2") }; expect("every running slot, every asisten", [await n(p, ".atur__s"), awal, await n(p, ".savebar")], [6, { a: "KAS KAR KAD KAC KAE", b: "KAD KAC KAE KRM NAS" }, 0]);
    await org("BAR"); expect("picked: what to do next", await txt(p, ".atur__pool > .small"), "BAR dipilih. Tekan kursi tujuannya."); await click(p, k("1-1", 1)); await click(p, k("1-2", 1)); expect("one person into two slots", [await isi("1-1"), await isi("1-2"), await txt(p, ".savebar b")], ["BAR KAR KAD KAC KAE", "BAR KAC KAE KRM NAS", "2 slot berubah"]);
    await org("BAR"); await click(p, k("1-1", 2)); await click(p, k("1-2", 5)); expect("two seats pressed: swapped", [await isi("1-1"), await isi("1-2")], ["BAR NAS KAD KAC KAE", "BAR KAC KAE KRM KAR"]); expect("said in the save bar", await txt(p, ".savebar .small"), "KAR dan NAS bertukar tempat.");
    await click(p, ".savebar .btn", { hasText: "Urungkan" }); expect("undone, one step", [await isi("1-1"), await isi("1-2")], ["BAR KAR KAD KAC KAE", "BAR KAC KAE KRM NAS"]);
    await p.dragAndDrop('.atur__o:has-text("CAD")', k("1-1", 5)); expect("dragged from the list", await isi("1-1"), "BAR KAR KAD KAC CAD"); await p.dragAndDrop(k("1-1", 3), k("1-1", 4)); expect("dragged seat to seat: swapped", [await isi("1-1"), await n(p, ".atur__o[aria-pressed=true]")], ["BAR KAR KAC KAD CAD", 0]);
    await click(p, ".seg--big button", { hasText: "Tempel" }); expect("leaving asks", await txt(p, `${TOP} .dlg__head .small`), "Susunan yang belum disimpan hilang kalau kamu pindah sekarang."); await dlg(p, "Tetap di Sini");
    let ke = 0; await p.route("**/api/session/schedule", (r) => (r.request().method() === "POST" && ++ke === 2 ? r.fulfill({ status: 500, body: "x" }) : r.continue())); await click(p, ".savebar .btn--primary");
    expect("half way: how many are in", [await until(async () => (await all(p, ".toast__msg")).find((x) => x.startsWith("1 slot tersimpan")), "1 slot tersimpan, 1 belum. Senin · Slot 2: Gagal menyimpan. Coba lagi."), await until(() => txt(p, ".savebar b"), "1 slot berubah"), baris(1, "asisten::text"), JSON.parse(baris(2, "asisten::text")).join(" "), await isi("1-2")], ["1 slot tersimpan, 1 belum. Senin · Slot 2: Gagal menyimpan. Coba lagi.", "1 slot berubah", '["BAR", "KAR", "KAC", "KAD", "CAD"]', awal.b, "BAR KAC KAE KRM NAS"]);
    await click(p, ".savebar .btn--primary"); expect("the rest", [await until(() => n(p, ".savebar"), 0), JSON.parse(baris(2, "asisten::text")).join(" ")], [0, "BAR KAC KAE KRM NAS"]); await close();
    await A({ w: 390, h: 844 }); expect("390: nothing sticks out", [await wide(p), await p.$eval(".seg--big button", (e) => Math.round(e.offsetHeight)), await p.$eval(".tabs [aria-selected=true]", (e) => e.getBoundingClientRect().right <= innerWidth)], [0, 44, true]); await org("CAD"); await click(p, k("3-1", 1)); expect("a press is enough on a phone", (await isi("3-1")).slice(0, 3), "CAD"); await close();
  },

  /** An import while a colleague changes the schedule, and what leaves the sheet. */
  async basi() {
    fresh(); clock("09:16"); let p, close;
    const semua = JSON.parse(sql("select json_object_agg(hari||'-'||slot, asisten) from jadwal where status='aktif'")), { "3-2": _, ...tanpa } = semua, tujuh = { ...tanpa, "5-1": ["KAS", "KAR", "KAD", "KAC", "KAE", "NAS", "MAE"], "1-2": ["KAD", "KAC", "KAE", "KRM", "NAS", "BAR"] };
    sql(`insert into izin (nim,jadwal_id,tanggal,dibuat_oleh) values ('${nim("MAE")}',10,'2026-11-25','x')`);
    ({ p, close } = await start("admin", "/schedule?tab=impor", { wait: ".imp" })); const L = ".imp > .card:last-child", ya = async () => { await click(p, `${L} .btn--primary`); await dlg(p, "Ganti Jadwal Ganjil 2026/2027"); };
    await p.fill(".imp textarea >> nth=0", lembar(tujuh)); await until(() => n(p, `${L} .imp__akibat`)); expect("more asisten than groups is named", (await all(p, `${L} .imp__akibat li`)).find((x) => x.startsWith("Asistennya")), "Asistennya lebih banyak dari kelompoknya, sisanya tidak memegang kelompok: Senin · Slot 2 · 09:30 (6 asisten, 5 kelompok).");
    await click(p, ".seg--big button", { hasText: "Atur dengan Seret" }); await until(() => n(p, ".kursi")); await click(p, ".seg--big button", { hasText: "Tempel" }); expect("the paste is still there after a look at the other way", (await p.inputValue(".imp textarea >> nth=0")).length > 50, true); await until(() => n(p, `${L} .imp__akibat`));
    await ubah(p, 4, 1, { status: "aktif", asisten: ["WAS", "", "", "", ""] }); await ya(); const beda = "Jadwal diubah orang lain sejak pratinjau dibuat. Periksa lagi pratinjaunya."; expect("a colleague added a slot meanwhile: refused, nothing written", [await toast(p, beda), sql("select status from jadwal where hari=4 and slot=1"), sql("select count(*) from jadwal where hari=5")], [beda, "aktif", "0"]);
    expect("and the new preview names it", await until(async () => (await all(p, `${L} .imp__akibat li`)).some((x) => x.includes("Kamis · Slot 1")), true), true); await ya(); await until(() => n(p, ".wk"));
    expect("then it saves: a slot that left keeps its row and its past leave, a new one gets its groups", [sql("select status from jadwal where id=10"), sql("select count(*) from izin where jadwal_id=10 and tanggal='2026-11-25'"), sql("select jumlah_kelompok from jadwal where hari=5 and slot=1")], ["kosong", "1", "7"]); await close();
  },

  /** Two people arrange the same slots: nobody's change is lost, one refused slot holds nobody back. */
  async rekan() {
    fresh(); clock("09:16"); let p, close; ({ p, close } = await start("admin", "/schedule?tab=impor", { wait: ".imp" })); await click(p, ".seg--big button", { hasText: "Atur dengan Seret" }); await until(() => n(p, ".kursi"));
    const k = (id, g) => `.atur__s[data-slot="${id}"] li:nth-child(${g}) .kursi`, isi = (id) => p.$$eval(`.atur__s[data-slot="${id}"] .kursi > span:first-child`, (x) => x.map((e) => e.textContent).join(" ")), org = (c) => click(p, ".atur__o", { hasText: c });
    await org("BAR"); await click(p, k("1-1", 1)); await ubah(p, 1, 1, { asisten: ["KAS", "KAR", "KAD", "KAC", "CAD"] }); expect("a colleague's seat arrives, mine stays", await until(() => isi("1-1"), "BAR KAR KAD KAC CAD"), "BAR KAR KAD KAC CAD");
    await org("SAR"); await click(p, k("1-1", 2)); await click(p, k("1-1", 2)); await click(p, ".savebar .btn", { hasText: "Urungkan" }); expect("undo lets go of the seat, and keeps the colleague's", [await isi("1-1"), await n(p, ".kursi[aria-pressed=true]")], ["BAR KAR KAD KAC CAD", 0]);
    await org("SAR"); await click(p, k("1-2", 1)); await p.route(`**${S}`, (r) => { const b = r.request().method() === "POST" && r.request().postDataJSON(); return b && b.hari === 1 && b.slot === 1 ? r.fulfill({ json: { ok: false, kode: "sesi_berjalan" } }) : r.continue(); }); await click(p, ".savebar .btn--primary");
    const tolak = "1 slot tersimpan, 1 belum. Senin · Slot 1: Sesi slot ini sedang berjalan. Pindahkan setelah sesinya selesai."; const pj = "Tidak lagi di slotnya, jadi dilepas dari PJ: KAD."; expect("one refused slot is named and holds nobody back", [await until(() => all(p, ".toast__msg").then((x) => x.slice(-2)), [tolak, pj]), JSON.parse(baris(2, "asisten::text"))[0], await until(() => txt(p, ".savebar b"), "1 slot berubah")], [[tolak, pj], "SAR", "1 slot berubah"]);
    await click(p, ".savebar .btn", { hasText: "Buang" }); expect("and can be dropped", [await n(p, ".savebar"), await isi("1-1")], [0, "KAS KAR KAD KAC CAD"]); await close();

    ({ p, close } = await start("admin", "/schedule?tab=modul", { wait: ".pmrow" })); await click(p, `${mod("3-2", 3)} button.pmk`); await click(p, `${TOP} .arow`, { hasText: "WAS" }); await post(p, S, { semester: G, pasanganModul: [{ hari: 3, slot: 2, modul: { 4: ["SAR", "SAR", "SAR", "SAR", "SAR"] } }] }); await until(() => kode(p, "3-2", 4), "SAR SAR SAR SAR SAR");
    await click(p, ".savebar .btn--primary"); await until(() => n(p, ".savebar"), 0); expect("Per Modul: my module and theirs are both saved", [lists(10)["3"]?.[0], lists(10)["4"]?.join(" ")], ["WAS", "SAR SAR SAR SAR SAR"]); await close();
  },

  /** Unsaved settings, a cover without a person, an empty semester by hand, my own leave. */
  async sisa() {
    fresh(); clock("09:16"); let p, close;
    ({ p, close } = await start("admin", "/schedule", W)); await buka(p, "3-1"); await click(p, `${D} ${grup(1, ".seg button")}`, { hasText: "Pengganti" }); await click(p, `${D} .dlg__acts .btn--primary`); const pilihDulu = "Pilih dulu asistennya. Sebelum itu kelompok ini tetap dipegang asisten bawaannya."; expect("a cover without a person is not saved", [await toast(p, pilihDulu), await txt(p, `${D} .pair__warn`), await n(p, `${D} .dlg__acts .badge--warn`)], [pilihDulu, pilihDulu, 1]); await tutup(p); await dlg(p, "Buang Perubahan");
    await click(p, 'button[aria-label="Pengaturan Jadwal"]'); await click(p, `${TOP} .stepper button:last-child`); await p.keyboard.press("Escape"); await sleep(300); expect("the settings ask too", await all(p, "dialog.dlg[open] h2"), ["Pengaturan Jadwal", "Perubahan Belum Disimpan"]); await dlg(p, "Buang Perubahan"); expect("and close", await until(() => n(p, TOP), 0), 0);
    await click(p, ".slotbtn"); await click(p, ".slotrow", { hasText: "Genap 2026/2027" }); await click(p, "main .btn", { hasText: "Isi per Slot" }); await click(p, '.c7[data-slot="1-1"]'); await until(() => n(p, D)); await click(p, `${D} .seg button`, { hasText: "Aktif" }); await pilih(p, grup(1, ".pickbtn"), "KAS"); expect("an empty semester is filled by hand", [await simpan(p), sql(`select status, asisten::json->>0 from jadwal where semester<>'${G}'`), await until(() => sel(p, "1-1").then((x) => x?.startsWith("KAS")), true)], [true, "aktif|KAS", true]); await close();

    const lad = nim("LAD"); sql(`insert into izin (nim,jadwal_id,tanggal,dibuat_oleh) values ('${lad}',7,'2026-12-01','x')`); ({ p, close } = await start("adsHadir", "/schedule", W)); await buka(p, "2-2"); expect("my own leave: I can look for my cover", (await all(p, `${D} .pair__cover .btn`)).includes("Cari Pengganti"), true); await close();
  },

  /** The slot editor: every field. */
  async slot() {
    fresh(); clock("09:16"); let p, close;
    ({ p, close } = await start("admin", "/schedule", W)); await buka(p, "1-1");
    expect("the sheet says which slot and which date", [await txt(p, `${D} h2`), await txt(p, `${D} .dlg__head .small`), await txt(p, ".ed__date")], ["Ubah Slot", "Senin · Slot 1 · 06:30", "Minggu depan: Senin, 7 Desember 2026"]);
    expect("1920: two columns beside the week", await p.evaluate(() => { const [a, b] = [...document.querySelectorAll(".ed__col")].map((e) => e.getBoundingClientRect()); return [a.right <= b.left, document.querySelector(".dlg--side").getBoundingClientRect().width]; }), [true, 1080]);
    expect("nothing to save yet", [await p.isDisabled(`${D} .btn--primary`), await txt(p, `${D} .dlg__acts`)], [true, "Tutup Simpan"]);
    expect("the clock", await all(p, ".ed__clock dd"), ["06:25", "06:26 sampai 06:35", "mulai 06:36", "08:55"]);
    await click(p, `${D} .seg button`, { hasText: "Internasional" }); expect("a change says it is not saved", await txt(p, `${D} .dlg__acts`), "Belum disimpan Batal Simpan");
    sql("update jadwal set jendela_mulai_menit=25 where id=1");
    expect("saved, and the sheet stays open", [await simpan(p), await toast(p, "Slot disimpan."), await n(p, D)], [true, "Slot disimpan.", 1]);
    expect("only what I changed went out: a colleague's window stands", baris(1, "kelas, jendela_mulai_menit"), "internasional|25");
    await until(() => txt(p, `${D} .stepper b`), "25"); await click(p, `${D} .ed__col:nth-of-type(1) .stepper button:last-child`); await simpan(p); expect("the window in steps of five", [baris(1, "jendela_mulai_menit, jendela_diatur_oleh"), await p.getAttribute(`${D} .ed__col:nth-of-type(1) .stepper button:last-child`, "aria-disabled")], [`30|${nim("RKO")}`, "true"]);
    await click(p, `${D} .seg button`, { hasText: "Ikut Default" }); await pilih(p, ".ed__col:nth-of-type(1) .pickbtn", "KAR"); await simpan(p); expect("back to the default window; another PJ", baris(1, "jendela_mulai_menit is null, pj"), "t|KAR");
    await click(p, `${D} .ed__col:nth-of-type(2) .stepper button:last-child`); await pilih(p, grup(6, ".pickbtn"), "GAC"); await simpan(p); expect("a sixth group with its asisten", baris(1, "jumlah_kelompok, asisten::text"), '6|["KAS", "KAR", "KAD", "KAC", "KAE", "GAC"]');
    await pilih(p, grup(2, ".pickbtn"), "KAS"); expect("two groups in one hand is said", [await n(p, `${D} .pairs .tag--warn`), await txt(p, grup(2, ".pickbtn"))], [2, "KAS Kirana Kepala ASO"]);
    await simpan(p); expect("the PJ left the slot: none", baris(1, "pj is null"), "t");

    await click(p, `${D} .btn`, { hasText: "Tambah Pengganti" }); await p.fill(`${TOP} input`, "bima"); expect("the picker searches", await all(p, `${TOP} .arow`), ["BAR Bima Anggota ARD"]); await p.keyboard.press("Tab"); await p.keyboard.press("Enter");
    await until(() => n(p, ".subr")); await click(p, `${D} .btn`, { hasText: "Tambah Pengganti" }); await click(p, `${TOP} .arow`, { hasText: "CAD" }); await click(p, ".subr:nth-child(1) .chipbtn", { hasText: "FIT" }); await click(p, ".subr:nth-child(2) .chipbtn", { hasText: "Angkatan 24" }); await click(p, ".subr:nth-child(2) .icon-btn[aria-label^=Naikkan]"); await simpan(p);
    expect("substitutes with their order and marks", baris(1, "(select string_agg((x->>'kode')||':'||(x->>'tag'), ' ') from json_array_elements(pengganti::json) x)"), "CAD:a24 BAR:fit");
    await click(p, ".subr:nth-child(1) .icon-btn[aria-label^=Hapus]"); await simpan(p); expect("and one out", baris(1, "json_array_length(pengganti::json)"), "1");

    await click(p, `${D} ${grup(1, ".seg button")}`, { hasText: "Izin" }); expect("on leave without a cover: said, and the search waits for the save", [await txt(p, grup(1, ".pair__warn")), await p.isDisabled(grup(1, ".pair__cover .btn--small"))], ["Kelompok ini belum punya asisten di tanggal ini.", true]);
    await simpan(p); await until(() => p.isEnabled(grup(1, ".pair__cover .btn--small"))); expect("the leave is that date's", sql("select tanggal, status from izin where jadwal_id=1"), "2026-12-07|aktif");
    await click(p, grup(1, ".pair__cover .btn--small")); const bebas = await all(p, `${TOP} .cari li b`); expect("who is free: nobody who teaches or is on leave", [await txt(p, `${TOP} h2`), ["KAS", "KAC", "GAC"].some((k) => bebas.includes(k)), bebas.includes("BAR")], ["Cari Pengganti Kelompok 1", false, true]);
    await click(p, `${TOP} .cari li`, { hasText: "BAR" }); await p.locator(`${TOP} .cari li`, { hasText: "BAR" }).locator(".btn").click(); expect("asked", [await toast(p, "Permintaan terkirim ke Bima Anggota ARD (BAR)."), await until(() => p.locator(`${TOP} .cari li`, { hasText: "BAR" }).locator(".badge").innerText().catch(() => "")), sql("select nim,status,kelompok_nomor from penugasan_slot where jadwal_id=1")], ["Permintaan terkirim ke Bima Anggota ARD (BAR).", "Diminta", `${nim("BAR")}|diminta|1`]);
    await click(p, `${TOP} .btn`, { hasText: "Umumkan" }); expect("told to everyone", [await until(() => sql("select status from izin where jadwal_id=1"), "dicari"), await until(async () => !(await n(p, TOP)), true)], ["dicari", true]);
    await click(p, grup(3, ".seg button"), { hasText: "Sukarela" }); await pilih(p, grup(3, ".pair__cover .pickbtn"), "WAS"); await simpan(p); await tutup(p); expect("a volunteer shows in the week", await until(() => sel(p, "1-1"), "Internasional KAS kosong KAS kosong KAD WAS KAC KAE GAC 1 pengganti"), "Internasional KAS kosong KAS kosong KAD WAS KAC KAE GAC 1 pengganti");

    await buka(p, "3-2"); await click(p, `${D} .seg button`, { hasText: "Tidak Ada Praktikum" }); await click(p, `${D} .seg button`, { hasText: "Merah" }); expect("no practicum folds the rest away", [await n(p, `${D} .pairs li`), await txt(p, `${D} .ed__col:nth-of-type(2) .lbl`)], [0, "Yang Tersimpan untuk Slot Ini"]);
    await simpan(p); expect("with its colour", baris(10, "status, warna_kosong"), "kosong|merah"); await tutup(p);
    await buka(p, "2-1"); await click(p, `${D} .seg button`, { hasText: "Libur" }); await simpan(p); expect("a holiday is one date", baris(13, "status, libur_tanggal"), "aktif|2026-12-01"); await tutup(p);
    await click(p, ".wk__fold button"); await buka(p, "5-3"); expect("a slot that was never there; Friday slot 3 says why", [await txt(p, ".ed__date"), await txt(p, `${D} .ed__col:nth-of-type(1) .seg--wrap [aria-pressed=true]`)], [null, "Tidak Ada Praktikum"]);
    await click(p, `${D} .seg button`, { hasText: "Segera" }); expect("its hours", [await all(p, ".ed__clock dd").then((x) => x[0]), (await txt(p, `${D} .ed__col:nth-of-type(1)`)).includes("Jumat Sesi 3 mulai 13:00 karena Sholat Jum'at")], ["13:00", true]); await simpan(p); expect("is made", sql("select status from jadwal where hari=5 and slot=3"), "segera");
    await tutup(p); await buka(p, "5-2"); await click(p, `${D} .seg button`, { hasText: "Internasional" }); await simpan(p); expect("made with only its class said, it stays without practicum", sql("select kelas, status, warna_kosong from jadwal where hari=5 and slot=2"), "internasional|kosong|oranye");
    await close();
  },

  /** Leaving the editor with something unsaved. */
  async slotPergi() {
    fresh(); clock("09:16"); const { p, close } = await start("admin", "/schedule", W);
    await buka(p, "1-2"); await click(p, `${D} .seg button`, { hasText: "Internasional" }); await p.keyboard.press("Escape"); await sleep(300); expect("Esc asks", [await txt(p, `${TOP} h2`), await txt(p, `${TOP} .dlg__head .small`), await all(p, `${TOP} .dlg__acts .btn`)], ["Perubahan Belum Disimpan", "Perubahan di Senin · Slot 2 · 09:30 hilang kalau kamu pindah sekarang.", ["Tetap di Sini", "Buang Perubahan", "Simpan dan Pindah"]]);
    await p.keyboard.press("Escape"); await p.keyboard.press("Escape"); await p.keyboard.press("Escape"); await sleep(400); expect("Esc again and again never drops it", [await n(p, D), await txt(p, `${D} .seg [aria-pressed=true]`)], [1, "Internasional"]);
    if (await n(p, TOP)) await dlg(p, "Tetap di Sini"); await click(p, `${D} .dlg__head .icon-btn`); expect("so does the X", await txt(p, `${TOP} h2`), "Perubahan Belum Disimpan"); await dlg(p, "Buang Perubahan"); expect("dropped", [await n(p, D), baris(2, "kelas")], [0, "reguler"]);
    await buka(p, "1-2"); await click(p, `${D} .seg button`, { hasText: "Internasional" }); await tutup(p); await dlg(p, "Simpan dan Pindah"); expect("or saved on the way out", [await until(async () => !(await n(p, D)), true), baris(2, "kelas")], [true, "internasional"]);
    await buka(p, "1-2"); await p.keyboard.press("Escape"); await sleep(300); expect("nothing changed: Esc closes", await n(p, D), 0);
    await p.route("**/api/session/schedule", (r) => (r.request().method() === "POST" ? r.fulfill({ status: 500, body: "x" }) : r.continue())); await buka(p, "1-2"); await click(p, `${D} .seg button`, { hasText: "Reguler" }); await click(p, `${D} .btn--primary`); expect("a failed save keeps the edit", [await toast(p, "Gagal menyimpan. Coba lagi."), await n(p, `${D} .dlg__acts .badge--warn`)], ["Gagal menyimpan. Coba lagi.", 1]); await close();

  },

  /** LAD is the PJ of 3-1, teaches 2-2, and has nothing in 1-1. */
  async slotHak() {
    fresh(); clock("09:16"); let p, close;
    ({ p, close } = await start("adsHadir", "/schedule", W)); await buka(p, "3-1"); expect("the PJ is told so", await txt(p, ".ed__all"), "Kamu PJ slot ini, jadi semua isinya bisa kamu ubah.");
    await click(p, `${D} .seg button`, { hasText: "Internasional" }); await pilih(p, grup(5, ".pickbtn"), "BAR"); expect("the PJ saves", [await simpan(p), baris(9, "kelas, asisten::json->>4")], [true, "internasional|BAR"]); await tutup(p);
    await buka(p, "2-2"); expect("the slot's own asisten: the window alone", await p.$$eval(`${D} button:not([disabled])`, (x) => x.map((e) => e.innerText.trim()).filter(Boolean)), ["Ikut Default (15 Menit)", "Atur Sendiri", "Tutup"]);
    await click(p, `${D} .seg button`, { hasText: "Atur Sendiri" }); await click(p, `${D} .stepper button:last-child`); await simpan(p); expect("saves it", [await toast(p, "Jendela mulai disimpan."), baris(7, "jendela_mulai_menit, kelas")], ["Jendela mulai disimpan.", "20|reguler"]); await tutup(p);
    await buka(p, "1-1"); expect("anyone else reads", [await txt(p, `${D} h2`), await txt(p, ".ed__all"), await all(p, `${D} .dlg__acts .btn`), await p.$$eval(`${D} button:not([disabled], .toast *)`, (x) => x.map((e) => e.getAttribute("aria-label") ?? e.innerText))], ["Isi Slot", "Hanya Pengelola, Admin dan PJ slot ini yang bisa mengubahnya.", ["Tutup"], ["Tutup", "Tutup"]]); await close();

  },

  /** Pairs per module on, and the phone. */
  async slotModul() {
    fresh(); clock("09:16"); let p, close;
    ({ p, close } = await start("admin", "/schedule", W));
    await post(p, "/api/session/schedule", { semester: "2026-ganjil", bergilir: true }); const m = await p.evaluate(() => fetch("/api/session/schedule?semester=2026-ganjil").then((r) => r.json()).then((d) => d.minggu["1"].modul)); await p.reload(); await until(() => n(p, ".c7")); await buka(p, "1-1");
    expect("the module's own list, then the slot's people", (await all(p, `${D} .ed__col:nth-of-type(2) .lbl`)).slice(0, 4), ["Jumlah kelompok", `Asisten per Kelompok di Modul ${m}`, "Asisten Bawaan Slot", "Pengganti"]);
    await pilih(p, `.ed__sec:nth-child(2) ${grup(1, ".pickbtn")}`, "KAR"); await simpan(p); expect("saved as that module's list only", [baris(1, `asisten_modul->>'${m}'`), baris(1, "asisten::json->>0")], ['["KAR", "KAR", "KAD", "KAC", "KAE"]', "KAS"]);
    await pilih(p, `.ed__sec:nth-child(3) ${grup(5, ".pickbtn")}`, "GAC"); expect("a new default takes the module's seat too", await txt(p, `.ed__sec:nth-child(2) ${grup(5, ".pickbtn")}`), "GAC Gilang Anggota ADC"); await simpan(p); expect("both saved", [baris(1, `asisten_modul->'${m}'->>4`), baris(1, "asisten::json->>4")], ["GAC", "GAC"]);
    await close();

    ({ p, close } = await start("admin", "/schedule", { ...W, w: 390, h: 844 })); await buka(p, "3-2"); expect("390: the whole screen, one column, nothing sticks out", await p.evaluate(() => { const d = document.querySelector(".dlg--side"); return [innerWidth - d.getBoundingClientRect().width <= 10, d.scrollWidth - d.clientWidth]; }), [true, 0]); await close();
  },

  /** The page and its week. */
  async week() {
    fresh(); clock("09:16"); ragam();
    let { p, close } = await start("admin", "/schedule", W);
    expect("one title, one line, the semester", [await all(p, "h1"), await txt(p, ".ph p"), await txt(p, ".slotbtn")], [["Jadwal Mengajar"], "Siapa mengajar di slot mana, minggu ini dan per modul.", "Semester Ganjil 2026/2027"]);
    expect("codes in group order, and how many substitutes", await sel(p, "1-1"), "KAS KAR KAD KAC KAE 2 pengganti");
    expect("next Monday: on leave with nobody, on leave with a cover", await sel(p, "1-2"), "KAD kosong KAC KAE KRM BAR NAS");
    expect("struck through, and the cover marked", [await p.$$eval('.c7[data-slot="1-2"] .ac--izin', (x) => x.map((e) => getComputedStyle(e).textDecorationLine)), await n(p, '.c7[data-slot="1-2"] .ac--sub')], [["line-through", "line-through"], 1]);
    expect("a seat nobody has, and a code nobody has", [await sel(p, "2-1"), await txt(p, '.c7[data-slot="2-1"] .ac--asing b')], ["KAE KRM kosong EAR ZZZ", "ZZZ"]);
    expect("a holiday keeps its people", await sel(p, "2-2"), "Libur minggu ini NAS EAR LAD GAC MAE");
    expect("announced, without people", await sel(p, "2-3"), "Segera Slotnya ada, asistennya belum.");
    expect("handed over to a volunteer, and a helper without a group", [await sel(p, "3-1"), await n(p, '.c7[data-slot="3-1"] .ac--vol')], ["LAD GAC MAE CAD SAR WAS KAS", 2]);
    expect("International, ten groups, each its own colour", [await sel(p, "3-2"), await p.$$eval('.c7[data-slot="3-2"] .ac i', (x) => new Set(x.map((e) => getComputedStyle(e).backgroundColor)).size)], ["Internasional MAE SAR WAS BAR CAD KAS KAR KAD KAC KRM", 10]);
    expect("a screen reader hears the day, the time and the groups", (await p.$eval('.c7[data-slot="1-1"]', (e) => { const x = e.cloneNode(true); x.querySelectorAll("[aria-hidden]").forEach((y) => y.remove()); return x.textContent.replace(/\s+/g, " "); })).startsWith("Senin · Slot 1 · 06:30 Kelompok 1: KAS"), true);
    expect("no practicum, with the sheet's colour", [await sel(p, "1-3"), await p.$eval('.c7[data-slot="1-3"] i', (e) => e.dataset.tone), await sel(p, "3-3")], ["Tidak ada praktikum", "merah", "Tidak ada praktikum"]);
    expect("today is marked", await txt(p, ".wk__row[data-today] .wk__day"), "Selasa Hari Ini");
    expect("days without a practicum are one line", [await all(p, ".wk__day b"), await txt(p, ".wk__fold span")], [["Senin", "Selasa", "Rabu"], "Kamis, Jumat dan Sabtu tidak ada praktikum."]);
    await click(p, ".wk__fold button"); expect("and open", [await n(p, ".wk__day"), await txt(p, ".wk__fold button")], [6, "Sembunyikan Slotnya"]);
    const beban = (await all(p, ".ld .badge")).map((x) => parseInt(x)); expect("the load: a stranger's code first, then most first, three or more in amber", [beban.every((x, i) => i < 2 || beban[i - 1] >= x), await n(p, ".ld .badge--warn"), (await all(p, ".ld")).filter((x) => x.startsWith("ZZZ"))], [true, beban.filter((x) => x >= 3).length, ["ZZZ Kode tidak dikenal 1 sesi"]]);
    await click(p, ".ld", { hasText: "ZZZ" }); expect("a row opens to its slots", [await all(p, ".ld__slots .badge"), await p.locator(".ld", { hasText: "ZZZ" }).getAttribute("aria-expanded")], [["Selasa · 06:30"], "true"]);
    await click(p, ".btn", { hasText: "Keterangan" }); expect("the legend", [await txt(p, "dialog.dlg[open] h2"), await n(p, "dialog.dlg[open] dt")], ["Keterangan", 9]); await p.keyboard.press("Escape");
    expect("it uses the width of the screen, and nothing sticks out", [await p.$eval(".jad", (e) => e.getBoundingClientRect().width > 1850), await wide(p)], [true, 0]);
    await click(p, ".slotbtn"); expect("four semesters at most, this one marked", await all(p, "dialog.dlg[open] .slotrow"), ["Ganjil 2026/2027 Semester ini", "Genap 2026/2027", "Ganjil 2027/2028"]);
    await click(p, "dialog.dlg[open] .slotrow", { hasText: "Genap 2026/2027" }); expect("an empty semester says so and leads on", [await txt(p, ":is(.sv, .errview) h2"), await all(p, ":is(.sv, .errview) .btn"), await p.evaluate(() => new URLSearchParams(location.search).get("semester"))], ["Belum ada jadwal untuk Genap 2026/2027", ["Impor dari Sheet", "Isi per Slot", "Kembali ke Ganjil 2026/2027"], "2027-genap"]);
    await p.reload(); await until(() => txt(p, ":is(.sv, .errview) h2")); expect("a reload stays there", await txt(p, ".slotbtn b"), "Genap 2026/2027");
    await click(p, ":is(.sv, .errview) .btn", { hasText: "Kembali" }); await until(() => n(p, ".c7")); expect("and back", await txt(p, ".slotbtn b"), "Ganjil 2026/2027"); await close();

    ({ p, close } = await start("adsHadir", "/schedule?sorot=1&slot=3-1", W));
    expect("the Konsol's link: my slots lit, the slot flashed and focused", [await p.isChecked(".jbar input"), await p.evaluate(() => [document.activeElement.dataset.slot, document.activeElement.dataset.fokus])], [true, ["3-1", ""]]);
    expect("others step back; my code stands out", [await p.$$eval(".c7[data-mine]", (x) => x.map((e) => e.dataset.slot)), await p.$eval('.c7[data-slot="1-1"]', (e) => Number(getComputedStyle(e).opacity) < 0.5), await n(p, ".ac--me")], [["2-2", "3-1"], true, 2]);
    await close();
    ({ p, close } = await start("adsHadir", "/schedule?slot=5-2", W)); expect("a link to a folded day opens it", [await n(p, ".wk__day"), await p.evaluate(() => document.activeElement.dataset.slot)], [6, "5-2"]); await close();

    sql("insert into pengaturan (kunci,nilai) values ('modul_tunda','{\"2026-ganjil\":[{\"senin\":\"2026-12-07\",\"oleh\":\"x\",\"pada\":\"\",\"libur\":{}}]}') on conflict (kunci) do update set nilai=excluded.nilai");
    ({ p, close } = await start("adsHadir", "/schedule", { ...W, w: 390, h: 844 })); expect("390: a card per day, nothing sticks out", [await n(p, ".wk__head"), await wide(p), await p.$eval('.c7[data-slot="3-2"]', (e) => e.scrollWidth <= e.clientWidth), await txt(p, '.c7[data-slot="1-1"] .c7__t')], [0, 0, true, "Slot 1 · 06:30"]);
    expect("the load: ten to a page", await n(p, ".ld"), 10); await click(p, ".load .pager button", { hasText: "2" }); expect("the rest on page two", await n(p, ".ld"), 6);
    expect("a postponed week is said to everyone", await txt(p, ".gbanner--warn"), "Praktikum 7 sampai 12 Desember ditunda. Deteksi modul menyala lagi sendiri Senin, 14 Desember."); await close();

    ({ p, close } = await start("adsHadir", "/schedule", { before: (pg) => pg.route("**/api/session/schedule*", (r) => r.fulfill({ status: 500, body: "x" })), wait: ":is(.sv, .errview)" })); expect("it cannot load", [await txt(p, ":is(.sv, .errview) h2"), await all(p, ":is(.sv, .errview) .btn")], ["Jadwal tidak bisa dimuat.", ["Coba Lagi"]]); await close();
    ({ p, close } = await start("praktikanLihat", "/schedule", { wait: ":is(.sv, .errview)" })); expect("not for praktikan", await txt(p, ".errview h1"), "Halaman Ini untuk Asisten"); await close();
    ({ p, close } = await start("adsHadir", "/en/schedule", { ...W, before: (pg) => pg.addInitScript(() => localStorage.setItem("iris-lang", "en")) })); expect("in English", [await txt(p, "h1"), await sel(p, "3-3"), await txt(p, ".wk__fold span")], ["Teaching Schedule", "No practicum", "Thursday, Friday and Saturday have no practicum."]); await close();
  },

  /** An import replaces what the sheet says and nothing else. */
  async data() {
    fresh(); clock("09:16");
    sql("update jadwal set jumlah_kelompok=7, jendela_mulai_menit=20 where id=7");
    sql("insert into izin (nim,jadwal_id,tanggal,dibuat_oleh) values ('999000000023',7,'2026-12-01','999000000023')");
    sql("insert into penugasan_slot (jadwal_id,tanggal,kelompok_nomor,nim,jenis,diminta_oleh) values (7,'2026-12-01',3,'999000000001','pengganti','999000000001')");
    sql("insert into hadir_mengajar (kunci,tanggal,jadwal_id,nim,diharapkan) values ('j:7:2026-11-24','2026-11-24',7,'999000000023',true)");
    const semua = JSON.parse(sql("select json_object_agg(hari||'-'||slot, asisten) from jadwal where status='aktif'"));
    delete semua["3-2"]; // Rabu slot 2 left the sheet
    const teks = lembar({ ...semua, "2-2": ["EAR", "LAD", "GAC", "MAE"], "5-1": ["KAS", "KAR"] });
    const { p, close } = await start("admin", "/schedule");
    const lihat = await post(p, "/api/session/schedule", { semester: "2026-ganjil", teksDefault: teks, teksPengganti: "" });
    expect("the preview names what goes, and writes nothing", [lihat.rencana, sql("select count(*) from jadwal")], [{ ubah: 1, tambah: 1, tutup: [{ hari: 3, slot: 2 }], pasanganDibuang: 0, pjLepas: ["NAS"], lebih: [] }, "11"]);
    const simpan = await post(p, "/api/session/schedule", { semester: "2026-ganjil", teksDefault: teks, teksPengganti: "", simpan: true, dasar: lihat.dasar });
    expect("saved, and the answer says the same", [simpan.ok, simpan.rencana], [true, lihat.rencana]);
    expect("the slot keeps its row, groups and window; the sheet's codes are in", sql("select id,jumlah_kelompok,jendela_mulai_menit,asisten::text,pj is null from jadwal where hari=2 and slot=2"), '7|7|20|["EAR", "LAD", "GAC", "MAE"]|t');
    expect("izin, the cover of this week and the attendance of a past one stay with their slot", [sql("select count(*) from hadir_mengajar where jadwal_id=7 and tanggal='2026-11-24'"), sql("select count(*) from izin where jadwal_id=7"), sql("select count(*) from penugasan_slot where jadwal_id=7")], ["1", "1", "1"]);
    expect("a slot marked Tidak Ada Praktikum stays; a new one comes; the one that left is closed", sql("select string_agg(hari||'-'||slot||status, ' ' order by hari, slot) from jadwal where (hari,slot) in ((1,3),(3,2),(5,1))"), "1-3kosong 3-2kosong 5-1aktif");
    expect("the rows as they were are in the audit", sql("select string_agg(x->>'hari'||'-'||(x->>'slot')||coalesce(x->>'pj',''), ' ' order by x->>'hari') from audit, json_array_elements(detail::json->'lama') x where aksi='jadwal_impor' and pada = (select max(pada) from audit where aksi='jadwal_impor')"), "2-2NAS 3-2MAE");
    await close();
  },
});
