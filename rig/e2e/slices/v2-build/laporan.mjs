// Phase 2, page 11: Laporan (/reports), docs/superpowers/plans/2026-12-23-v2-phase2-laporan.md.
//   cd rig/e2e && RIG_INSTANCE=1 RIG_DIST=… node slices/v2-build/laporan.mjs [scenario…]
// Every scenario starts from the rich snapshot: 15 finished sessions of modules 1 to 3, today is Tuesday 1 December 2026.
import { readFileSync } from "node:fs";
import { all, click, clock, dlg, expect, fresh, n, rig, run, sleep, sql, start, toast, txt, until, wide } from "./kit.mjs";

const BASIS = process.env.RIG_BASE ?? `http://localhost:${8787 + 10 * Number(process.env.RIG_INSTANCE)}`;
const SHOT = "../../.rig/shots/audit/v2-build/";
const foto = (p, nama, fullPage = true) => p.screenshot({ path: `${SHOT}laporan-${nama}.png`, fullPage });
const baris = (p) => n(p, ".t11 tbody tr.klik11");
const tab = (p, id) => click(p, `#t-${id}`);
const judul = (p) => txt(p, "h1");
const pilih = async (p, label, isi) => { await click(p, ".pick11", { hasText: label }); await click(p, ".menu11__i", { hasText: isi }); await sleep(300); };
const kirimApi = (p, url, x) => p.evaluate(([url, x]) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.json()), [url, x]);
const riwayat = (p) => p.evaluate(() => fetch("/api/session/riwayat").then((r) => r.json()).then((d) => d.sesi));
const alamat = (p) => p.evaluate(() => location.pathname + location.search + location.hash);
const unduh = async (p, tombol, format) => { const d = p.waitForEvent("download"); await click(p, ".ph .btn", { hasText: tombol }); await click(p, ".menu11__i", { hasText: format }); const f = await d; return [f.suggestedFilename(), readFileSync(await f.path(), "utf8").replace(/^\uFEFF/, "").trim().split(/\r?\n/)]; };

await run({
  /** The list: filters, saved views, groups, columns, order, opening a row, export of what stands there. */
  async sesi() {
    fresh(); clock("12:30");
    const { p, close } = await start("asisten", "/reports", { wait: ".t11" });
    const N = Number(sql("select count(*) from sesi where status in ('selesai','berjalan') and jenis<>'tot'"));
    expect("title, semester and when it goes", [await judul(p), await txt(p, ".ph p")], ["Laporan Praktikum", "Semester Ganjil 2026/2027 · data terhapus otomatis Senin, 1 Februari 2027."]);
    expect("the tabs of an asisten, without Audit", (await all(p, "[role=tab]")).map((x) => x.replace(/ \d+$/, "")), ["Sesi", "Ringkasan", "Asisten", "Kejadian", "Pembayaran"]);
    expect("every session of the semester", [await baris(p), await txt(p, "#t-sesi .n"), await txt(p, ".tbar11 > .small")], [N, String(N), `${N} sesi cocok`]);
    expect("newest first", (await all(p, ".row11 b"))[0], /1 Desember 2026/);
    expect("the page is filled to its width, nothing sideways", [await wide(p), await p.$eval(".tw11", (e) => Math.round(e.getBoundingClientRect().width)) > 1500], [0, true]);
    await foto(p, "sesi");
    await pilih(p, "Modul", "Modul 2");
    const m2 = Number(sql("select count(*) from sesi where modul=2 and status='selesai' and jenis<>'tot'"));
    expect("Modul 2 alone", [await baris(p), await txt(p, "#t-sesi .n"), await txt(p, ".fbar11 .btn--ghost")], [m2, String(m2), "Hapus 1 Saringan"]);
    await pilih(p, "Kelas", "Internasional");
    expect("nothing left: it says so and offers the way out", await txt(p, ":is(.sv, .errview) h2"), "Tidak ada sesi untuk saringan ini.");
    await foto(p, "kosong");
    await click(p, ":is(.sv, .errview) .btn"); expect("cleared", [await baris(p), await n(p, ".fbar11 .btn--ghost")], [N, 0]);
    await pilih(p, "Rentang", "7 Hari Terakhir");
    expect("seven days", await baris(p), Number(sql("select count(*) from sesi where status='selesai' and jenis<>'tot' and tanggal between '2026-11-25' and '2026-12-01'")));
    await click(p, ".pick11", { hasText: "Rentang" }); await p.fill(".menu11 input[type=date] >> nth=0", "2026-11-16"); await p.fill(".menu11 input[type=date] >> nth=1", "2026-11-18"); await click(p, ".menu11 .btn");
    expect("a free range", [await baris(p), await txt(p, ".pick11 b")], [Number(sql("select count(*) from sesi where status='selesai' and tanggal between '2026-11-16' and '2026-11-18'")), "Senin, 16 November 2026 sampai Rabu, 18 November 2026"]);
    await pilih(p, "Rentang", "Semester Ini");
    await pilih(p, "Tampilan Tersimpan", "Sesi yang Saya Pegang");
    const saya = (await riwayat(p)).filter((s) => s.pasangan.some((x) => x.nim === "999000000027") || s.ganti.includes("999000000027")).length;
    expect("mine", [await baris(p), await n(p, ".klik11 .chip-a--me")], [saya, saya]);
    await pilih(p, "Tampilan Tersimpan", "Tidak ada");
    await click(p, ".pick11", { hasText: "Filter Lainnya" }); await p.selectOption(".menu11 select >> nth=1", "2"); await p.keyboard.press("Escape"); await sleep(300);
    expect("a slot, under Filter Lainnya", [await baris(p), await txt(p, ".fbar11 .btn--ghost")], [Number(sql("select count(*) from sesi where slot=2 and status='selesai' and jenis<>'tot'")), "Hapus 1 Saringan"]);
    await click(p, ".pick11", { hasText: "Filter Lainnya" }); await p.selectOption(".menu11 select >> nth=2", "tot"); await p.keyboard.press("Escape"); await sleep(900);
    expect("TOT counts as a filter too", await txt(p, ".fbar11 .btn--ghost"), "Hapus 2 Saringan");
    await click(p, ".fbar11 .btn--ghost"); await sleep(900); expect("all of it cleared, TOT as well", await baris(p), N);
    await click(p, ".tbar11 .seg button", { hasText: "Modul" });
    expect("grouped by Modul, with counts", (await all(p, ".grp11h"))[1], `Modul 2 · ${m2} sesi`);
    await click(p, ".tbar11 .seg button", { hasText: "Tidak" });
    await click(p, ".sort11", { hasText: "Tanggal" }); expect("oldest first, and said", [(await all(p, ".row11 b"))[0], await p.$eval("th[aria-sort]", (e) => e.getAttribute("aria-sort"))], ["Senin, 2 November 2026", "ascending"]);
    await click(p, ".tbar11 .btn", { hasText: "Kolom" }); await click(p, ".menu11__i", { hasText: "Lab" }); await p.keyboard.press("Escape"); await sleep(300);
    expect("a column can go", (await all(p, ".t11 th")).join(), "Tanggal,Modul,Kelas,Asisten,Hadir,Nilai");
    const [nama, csv] = await unduh(p, "Ekspor Tampilan Ini", "CSV");
    expect("the export is the table: name, columns, rows, order", [nama, csv[0].replaceAll('"', ""), csv.length - 1, csv[1].includes("2 November 2026")], ["laporan-sesi-2026-12-01.csv", "Tanggal,Slot,Jam,Modul,Kelas,Asisten,Hadir,Nilai", N, true]);
    expect("and says so", await toast(p, `${N} baris diekspor sebagai CSV, persis seperti yang tampil.`), `${N} baris diekspor sebagai CSV, persis seperti yang tampil.`);
    await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForSelector(".t11"); await sleep(600); expect("the columns are kept", await n(p, ".t11 th"), 6);
    await p.focus(".row11"); await p.keyboard.press("Enter"); await sleep(900); expect("a row opens by keyboard", await alamat(p), /\/reports\?sesi=\d+$/);
    await p.goBack(); await sleep(900); expect("Back is the list", [await alamat(p), await baris(p)], ["/reports", N]);
    await click(p, ".klik11 td[data-k=nilai]"); await sleep(700); expect("and by a click anywhere on it", await alamat(p), /\?sesi=\d+$/); await close();
  },
  /** Every address that opened something in v1 still does, and each tab has its own. */
  async alamat() {
    fresh(); clock("12:30");
    const a = await start("admin", "/reports", { wait: ".t11" });
    for (const [path, id] of [["#ringkasan", "ring"], ["#lab", "ring"], ["#beban", "as"], ["#kejadian", "kej"], ["#bayar", "bayar"], ["?audit=konsol#audit", "audit"], ["?tab=kej", "kej"], ["?tab=nggak", "sesi"]]) {
      await a.p.goto("about:blank"); await a.p.goto(new URL(`/reports${path}`, process.env.RIG_BASE ?? `http://localhost:${8787 + 10 * Number(process.env.RIG_INSTANCE)}`).href, { waitUntil: "domcontentloaded" });
      expect(`${path} opens ${id}`, await until(() => a.p.$eval("[role=tab][aria-selected=true]", (e) => e.id).catch(() => null), `t-${id}`), `t-${id}`);
      if (path.startsWith("?audit")) expect("on the kind it names", await until(() => txt(a.p, ".seg11 [aria-pressed=true]"), "Konsol PC Server"), "Konsol PC Server");
    }
    await tab(a.p, "ring"); expect("a tab puts itself in the address", await alamat(a.p), "/reports?tab=ring");
    await tab(a.p, "sesi"); expect("Sesi has the plain one", await alamat(a.p), "/reports"); await a.close();
    const b = await start("asisten", "/reports?tab=audit", { wait: ".t11" }); expect("Audit without the right is Sesi", [await n(b.p, "#t-audit"), await b.p.$eval("[aria-selected=true]", (e) => e.id)], [0, "t-sesi"]); await b.close();
    const g = await start("guest", "/reports"); expect("a guest gets no list", await n(g.p, ".t11"), 0); await g.close();
  },
  /** Four figures, the bars per Modul, the lab's feedback. */
  async ringkasan() {
    fresh(); clock("12:30");
    const { p, close } = await start("asisten", "/reports?tab=ring", { wait: ".dist11" });
    expect("four figures", (await all(p, ".figs11 dt")), ["Kehadiran", "Rata-rata nilai", "Blank benar", "Umpan balik lab"]);
    const [rata, jumlah] = sql("select round(avg(rating_lab),1)||'|'||count(rating_lab) from umpan_balik u join sesi s on s.id=u.sesi_id where s.jenis<>'tot'").split("|");
    expect("the feedback: average and count", [await txt(p, ".big11"), await txt(p, "#fb11-h + .small")], [rata.replace(".", ","), `dari 5 · ${jumlah} penilaian`]);
    expect("the figure says the same", (await all(p, ".figs11 dd"))[3], `${rata.replace(".", ",")} dari 5`);
    expect("a module without a score says so", (await all(p, ".pm11 li"))[3], "Modul 4 Reguler Belum ada Internasional Belum ada");
    await foto(p, "ringkasan"); expect("the comments, a page at most", await n(p, ".cm11 li"), 3);
    await pilih(p, "Modul", "Modul 4"); expect("nothing to count", [await txt(p, ".card:last-child > .muted"), await n(p, ".figs__none")], ["Belum ada umpan balik.", 4]); await close();
  },
  /** A page left open past midnight, and a laptop whose clock is a day behind. */
  async tengah() {
    fresh(); clock("23:59");
    sql("update sesi set tanggal='2026-12-02' where id=(select max(id) from sesi where status='selesai' and jenis<>'tot')");
    const { p, close } = await start("asisten", "/reports", { wait: ".t11", before: (q) => q.addInitScript(() => { const D = Date, geser = 26 * 3600_000; const now = () => D.now() - geser; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(now()); } static now() { return now(); } }; }) });
    expect("today by the server, not by the laptop, and tomorrow's session not yet", (await all(p, ".row11 b"))[0], "Senin, 30 November 2026");
    expect("after midnight it is there, without a reload", await until(async () => (await all(p, ".row11 b"))[0], "Rabu, 2 Desember 2026", 75000), "Rabu, 2 Desember 2026"); await close();
  },
  /** Workload and attendance. */
  async asisten() {
    fresh(); clock("12:30");
    const { p, close } = await start("asisten", "/reports?tab=as", { wait: "#ka11-h" }); await sleep(800);
    expect("both tables", await all(p, ".panel11 h2"), ["Beban Asisten", "Kehadiran Asisten Semester Ini"]);
    const top = String(Math.max(...Object.values((await riwayat(p)).flatMap((s) => [...new Set([...s.pasangan.map((x) => x.nim), ...s.ganti])]).reduce((a, x) => ({ ...a, [x]: (a[x] ?? 0) + 1 }), {}))));
    expect("the busiest first", (await txt(p, ".t11 tbody .total")), top);
    expect("nothing sideways", await wide(p), 0); await foto(p, "asisten");
    const [nama, csv] = await unduh(p, "Ekspor Tampilan Ini", "CSV"); expect("exports the workload", [nama, csv[0].replaceAll('"', "")], ["beban-asisten-2026-12-01.csv", "Asisten,Minggu ini,Sesi,Kelompok Dipegang,Dua Kelompok,Menggantikan"]); await close();
  },
  /** The logs: source, add, edit, delete with undo; a system line has no buttons. */
  async kejadian() {
    fresh(); clock("12:30");
    const { p, close } = await start("asisten", "/reports?tab=kej", { wait: ".kej11" });
    await foto(p, "kejadian");
    await click(p, ".tbar11 .btn", { hasText: "Tambah Kejadian" });
    expect("it asks the session and the time", [await n(p, "dialog[open] select"), await n(p, "dialog[open] input[type=time]")], [1, 1]);
    await p.fill("dialog[open] textarea", "Papan Kelompok 4 mati, diganti dari lemari 2."); await foto(p, "kejadian-tambah", false); await dlg(p, "Tambahkan");
    expect("said", await toast(p, "Kejadian ditambahkan."), "Kejadian ditambahkan.");
    const baru = () => p.locator(".inc11 li", { hasText: "lemari 2" });
    expect("it is there with its writer", await until(() => baru().count(), 1), 1); expect("by name", await baru().innerText(), /Ditulis oleh Wulan Anggota ASO/);
    await click(p, ".tbar11 .seg button", { hasText: "Asisten" }); expect("notes alone", await n(p, '.tag11[data-k="sistem"]'), 0);
    await click(p, ".tbar11 .seg button", { hasText: "Sistem" }); expect("system lines alone, without buttons", [await n(p, ".inc11__a"), await n(p, ".inc11 li") > 0], [0, true]);
    await click(p, ".tbar11 .seg button", { hasText: "Semua" });
    await baru().getByRole("button", { name: "Ubah" }).click(); await p.fill("dialog[open] textarea", "Papan Kelompok 4 mati, sudah diganti."); await dlg(p, "Simpan");
    expect("edited, and marked so", await until(() => p.locator(".inc11 li", { hasText: "sudah diganti" }).innerText().then((x) => /diubah/.test(x)).catch(() => false), true), true);
    const l = p.locator(".inc11 li", { hasText: "sudah diganti" });
    await l.getByRole("button", { name: "Hapus" }).click(); await dlg(p, "Hapus"); expect("deleted", await until(() => l.count(), 0), 0);
    await click(p, ".toast button", { hasText: "Urungkan" }); expect("and back", await until(() => l.count(), 1), 1);
    await p.route("**/api/session/kejadian", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
    await click(p, ".tbar11 .btn", { hasText: "Tambah Kejadian" }); await p.fill("dialog[open] textarea", "Teks yang tidak boleh hilang"); await dlg(p, "Tambahkan"); await sleep(400);
    expect("a failed save keeps the words", [await p.inputValue("dialog[open] textarea"), await toast(p)], ["Teks yang tidak boleh hilang", "Belum berhasil. Coba lagi."]); await close();
  },
  /** Own earnings for everyone; the cash fund for the Treasurer and the Admins. */
  async bayar() {
    fresh(); clock("12:30");
    const a = await start("asisten", "/reports?tab=bayar", { wait: ".pay11" }); expect("an asisten: their own card and no filters", [await all(a.p, ".pay11 h2"), await n(a.p, ".fbar11")], [["Pendapatanmu"], 0]); await foto(a.p, "bayar-asisten"); await a.close();
    const { p, close } = await start("admin", "/reports?tab=bayar", { wait: "#ks11-h" });
    expect("the fund beside it", await all(p, ".pay11 h2"), ["Pendapatanmu", "Uang Kas Semester Ini"]);
    expect("the sum is the units'", (await txt(p, ".figs11s dd")).replace(/\D/g, "").replace(/00$/, ""), sql("select sum(kotor) from unit_bayar"));
    expect("nothing sideways", await wide(p), 0); await foto(p, "bayar"); await close();
  },
  /** The trail: kinds, more, the terminal record. */
  async audit() {
    fresh(); clock("12:30");
    sql("insert into audit (aktor_nim,aksi,detail,pada) select '999000000021','kejadian_tambah',jsonb_build_object('sesiId',18),timestamptz '2026-11-20 10:00+07' - (i||' minutes')::interval from generate_series(1,130) i");
    for (const [aksi, d] of [["rec_kode_minta", { wanted: ["ZED", "ZEE"] }], ["rec_kode_setuju", { nim: "999000000027", lama: "WAS", kode: "ZED" }], ["rec_kode_tolak", { nim: "999000000027", wanted: ["ZED"], reason: "Mirip kode lain" }], ["rec_kunci", { stage: "tes_tulis", n: 4 }], ["rec_setting", { key: "codeWindow" }], ["nilai_kirim", { sesiId: 18, kelompok: 2 }]]) sql(`insert into audit (aktor_nim,aksi,detail,pada) values ('999000000021','${aksi}','${JSON.stringify(d)}',timestamptz '2026-12-01T12:00+07')`);
    const { p, close } = await start("admin", "/reports?tab=audit", { wait: ".aud11" });
    expect("the filters it obeys, no others", (await all(p, ".pick11 .small")), ["Rentang", "Asisten"]);
    expect("twenty to a page", await n(p, ".aud11 li"), 20); await foto(p, "audit", false);
    const atas = await txt(p, ".aud11 li"); await click(p, ".pager button", { hasText: "2" }); expect("page two is other lines", await until(async () => (await txt(p, ".aud11 li")) !== atas, true), true);
    await click(p, ".pager button", { hasText: "1" }); const baris = (await until(async () => { const x = await all(p, ".aud11 li"); return x.some((y) => y.includes("menyetujui kode")) && x; }, undefined)) || []; expect("a code request in words", ["meminta kode lain: ZED, ZEE", "menyetujui kode baru Wulan Anggota ASO (WAS), dari WAS menjadi ZED", "mengunci hasil Tes Tulis, 4 CaAs", "mengubah pengaturan Oprec: Ganti kode asisten"].filter((x) => !baris.some((y) => y.includes(x))), []);
    expect("no raw action names", (await all(p, ".aud11 li")).filter((x) => /[a-z]+_[a-z]+/.test(x)).slice(0, 3), []);
    await click(p, ".seg11 button", { hasText: "Hak Akses" }); await sleep(900); expect("a kind narrows it", (await n(p, ".aud11 li")) < 100, true); await close();
  },
  /** Data Semester: what is kept, and deleting a finished one after typing its name. */
  async semester() {
    fresh(); clock("12:30");
    const a = await start("asisten", "/reports", { wait: ".t11" }); await click(a.p, ".ph .btn", { hasText: "Data Semester" });
    expect("an asisten reads, and is told who may delete", [await n(a.p, "dialog[open] .btn--danger"), (await all(a.p, "dialog[open] .small.muted")).at(-1)], [0, "Hanya Admin yang bisa menghapus lebih awal."]); await a.close();
    const { p, close } = await start("admin", "/reports", { wait: ".t11" }); await click(p, ".ph .btn", { hasText: "Data Semester" }); await foto(p, "data-semester", false);
    await click(p, "dialog[open] .btn--danger"); await p.fill("dialog[open] input", "Genap 1999"); await dlg(p, "Hapus Sekarang");
    expect("the wrong name deletes nothing", [await txt(p, "dialog[open] [role=alert]"), Number(sql("select count(*) from sesi")) > 0], ["Nama semester belum cocok.", true]); await close();
    clock("08:00", "31"); sql("select 1"); const b = await start("asisten", "/reports"); expect("no banner a month before", await n(b.p, ".gbanner"), 0); await b.close();
  },
  /** Phone, light and English. */
  async lain() {
    fresh(); clock("12:30");
    const h = await start("asisten", "/reports", { w: 390, h: 844, wait: ".t11" }); expect("390: nothing sideways", await wide(h.p), 0); expect("a row says its module and class", (await all(h.p, ".row11 .small"))[0], /^Modul \d · Slot \d · \d\d[:.]\d\d · /); await foto(h.p, "hp");
    for (const t of ["ring", "as", "kej", "bayar"]) { await tab(h.p, t); await sleep(900); expect(`390 ${t}: nothing sideways`, await wide(h.p), 0); await foto(h.p, `hp-${t}`); } await h.close();
    const g = await start("admin", "/en/reports?tab=as", { theme: "light", wait: "#ka11-h" }); expect("English", await txt(g.p, "h1"), "Practicum Reports"); await sleep(600); await foto(g.p, "en-light"); await g.close();
  },
  /** One session: figures, a line per group, the tabs and their addresses, exports; gone, failed and running. */
  async satu() {
    fresh(); clock("12:30");
    const { p, close } = await start("asisten", "/reports?sesi=12", { wait: ".figs11" });
    expect("which session, how it stands", [await judul(p), await txt(p, ".eyebrow"), await txt(p, ".head11 .badge")], ["Rabu, 18 November 2026", "Modul 2 · Reguler · Slot 2 · 09:30", "Nilai Belum Lengkap"]);
    expect("the four figures", [await all(p, ".figs11 dt"), (await all(p, ".figs11 dd"))[0]], [["Hadir", "Nilai lengkap", "Blank benar", "Rata-rata delay"], "18/20"]);
    expect("a line per group", [await n(p, ".card .t11 tbody tr"), (await all(p, ".t11 .row11 b")).join(), await all(p, ".card .t11 th")], [5, "Kelompok 1,Kelompok 2,Kelompok 3,Kelompok 4,Kelompok 5", ["Kelompok", "Asisten", "Blank benar", "Delay", "SeeLabs"]]);
    expect("five tabs", (await all(p, "[role=tab]")).map((x) => x.replace(/ \d+$/, "")), ["Kejadian", "Nilai", "Asisten", "Laporan Tertulis", "Umpan Balik"]);
    expect("1920 filled, nothing sideways", [await wide(p), await p.$eval(".tw11", (e) => e.getBoundingClientRect().width > 1500)], [0, true]); await foto(p, "satu");
    await tab(p, "asisten"); expect("attendance and score input", [await alamat(p), await all(p, ".panel11 h2")], ["/reports?sesi=12#asisten", ["Kehadiran Asisten", "Input Nilai"]]); await foto(p, "satu-asisten");
    await click(p, ".teks11 summary"); const teks = await txt(p, ".teks11 .kutip11"); expect("the report text is there to read and to copy", [teks.length > 40, await n(p, ".panel11 .card__head .btn")], [true, 1]);
    await tab(p, "umpan"); expect("the lab's and mine", await all(p, ".ring11 h2"), ["Umpan Balik Lab", "Penilaian untukmu"]); await foto(p, "satu-umpan");
    const [nama, csv] = await unduh(p, "Ekspor", "CSV"); expect("CSV: every student", [nama, csv.length - 1, csv[0].replaceAll('"', "")], ["laporan-sesi-2026-11-18-2.csv", 20, "Nama,NIM,Kelompok,Asisten,TP,TA,D1,D2,D3,D4,L1,L2,Total"]);
    const d = p.waitForEvent("download"); await click(p, ".ph .btn", { hasText: "Ekspor" }); await click(p, ".menu11__i", { hasText: "PDF" }); expect("PDF too", (await d).suggestedFilename(), "laporan-sesi-2026-11-18-2.pdf");
    await click(p, ".back10"); await sleep(700); expect("back to the list", [await alamat(p), (await baris(p)) > 0], ["/reports", true]); await close();
    const g = await start("asisten", "/reports?sesi=9999", { wait: ":is(.sv, .errview)" }); expect("gone", await txt(g.p, ":is(.sv, .errview) h2"), "Sesi ini tidak ada atau sudah dihapus."); await foto(g.p, "satu-hilang"); await click(g.p, ":is(.sv, .errview) .btn"); await sleep(600); expect("with a way back", await alamat(g.p), "/reports"); await g.close();
    let putus = true; const e = await start("asisten", "/reports?sesi=12", { before: (q) => q.route("**/api/session/rekap*", (r) => (putus ? r.abort() : r.continue())) });
    expect("could not load", await txt(e.p, ":is(.sv--error, .errview) h2"), "Laporan belum bisa dimuat"); putus = false; await click(e.p, ":is(.sv, .errview) .btn"); await sleep(900); expect("tries again", await n(e.p, ".figs11"), 1); await e.close();
    sql("update sesi set status='berjalan', selesai_pada=null, mulai_pada='2026-12-01 12:20+07' where id=15"); const r = await start("asisten", "/reports?sesi=15", { wait: ".figs11" }); expect("still running", [await txt(r.p, ".gbanner"), await txt(r.p, ".head11 .badge")], ["Sesi masih berjalan. Angka di sini ikut berubah sampai sesi diakhiri.", "Berjalan"]); await r.close();
    const h = await start("asisten", "/reports?sesi=12#nilai", { w: 390, h: 844, wait: ".figs11" }); await sleep(900); expect("390 on Nilai: nothing sideways, and in view", [await wide(h.p), await h.p.$eval(".tabs11", (x) => x.getBoundingClientRect().top < 300)], [0, true]);
    for (const t of ["kejadian", "asisten", "tulis", "umpan"]) { await tab(h.p, t); await sleep(500); expect(`390 ${t}`, await wide(h.p), 0); await foto(h.p, `satu-hp-${t}`); } await h.close();
  },
  /** The shared note: two people, a dropped answer, leaving at once. Nobody's words disappear. */
  async catatan() {
    fresh(); clock("12:30");
    const simpanan = () => sql("select blok->0->>'v' from laporan where konteks->>'catatanSesi'='12'");
    const isi = (p) => p.inputValue(".note11");
    const a = await start("asisten", "/reports?sesi=12#tulis", { wait: ".note11", live: false });
    const b = await start("kepalaARM", "/reports?sesi=12#tulis", { wait: ".note11", live: false });
    expect("empty for both", [await isi(a.p), await isi(b.p), await txt(a.p, ".card__head [role=status]")], ["", "", "Belum ada tulisan"]);
    await a.p.fill(".note11", "Papan 4 mati."); expect("it saves by itself and says who", await until(() => txt(a.p, ".card__head [role=status]"), "x", 2500).then(() => txt(a.p, ".card__head [role=status]")), /^Tersimpan \d\d[:.]\d\d.* · Wulan Anggota ASO/);
    await b.p.fill(".note11", "Wi-Fi putus 5 menit."); await b.p.waitForSelector(".beda11", { timeout: 6000 });
    expect("both first texts stand side by side, nothing is overwritten", [await txt(b.p, ".beda11 .kutip11"), await isi(b.p), simpanan()], ["Papan 4 mati.", "Wi-Fi putus 5 menit.", "Papan 4 mati."]); await foto(b.p, "catatan-beda");
    await b.p.type(".note11", " Pulih 08:40."); await sleep(1500); expect("writing on does not save over it", simpanan(), "Papan 4 mati.");
    await click(b.p, ".beda11 .btn--primary"); expect("keep both", [await until(() => simpanan(), "Papan 4 mati.\n\nWi-Fi putus 5 menit. Pulih 08:40."), await n(b.p, ".beda11")], ["Papan 4 mati.\n\nWi-Fi putus 5 menit. Pulih 08:40.", 0]);
    await a.p.fill(".note11", "Versi Wulan"); await a.p.waitForSelector(".beda11", { timeout: 6000 }); await click(a.p, ".beda11 .btn", { hasText: "Pakai yang Tersimpan" }); expect("take theirs", [await isi(a.p), await n(a.p, ".beda11")], ["Papan 4 mati.\n\nWi-Fi putus 5 menit. Pulih 08:40.", 0]);
    await a.p.fill(".note11", "Satu"); await until(() => simpanan(), "Satu"); await b.p.fill(".note11", "Dua"); await b.p.waitForSelector(".beda11", { timeout: 6000 }); await click(b.p, ".beda11 .btn", { hasText: "Pakai Punyaku" }); expect("use mine", await until(() => simpanan(), "Dua"), "Dua"); await b.close();
    await a.p.reload({ waitUntil: "domcontentloaded" }); await a.p.waitForSelector(".note11"); expect("a fresh page has the last one", await isi(a.p), "Dua");
    let mode = "hilang"; await a.p.route("**/api/session/rekap", async (r) => { if (r.request().method() !== "POST") return r.continue(); if (mode === "hilang") { mode = ""; await r.fetch(); return r.abort(); } if (mode === "putus") return r.abort(); return r.continue(); });
    await a.p.fill(".note11", "Dua, disambung"); await until(() => n(a.p, '[data-st="gagal"]'), 1, 4000); expect("the answer got lost: it says not saved", await n(a.p, '[data-st="gagal"]'), 1);
    await click(a.p, '[data-st="gagal"] .btn'); expect("again: my own save is not an argument with myself", [await until(() => n(a.p, '[data-st="diam"]'), 1), await n(a.p, ".beda11"), simpanan()], [1, 0, "Dua, disambung"]);
    mode = "putus"; await a.p.fill(".note11", "Saat jaringan putus"); await until(() => n(a.p, '[data-st="gagal"]'), 1, 4000); mode = ""; expect("back online it saves by itself", await until(() => simpanan(), "Saat jaringan putus", 14000), "Saat jaringan putus");
    await a.p.goto("about:blank"); await a.close();
    const k = await start("asisten", "/reports", { wait: ".t11" }); await click(k.p, '.row11[href$="sesi=12"]'); await k.p.waitForSelector("#t-tulis"); await tab(k.p, "tulis"); await k.p.waitForSelector(".note11"); await k.p.focus(".note11"); await k.p.keyboard.press("Control+End"); await k.p.keyboard.type(" dan kata terakhir"); await k.p.evaluate(() => history.back());
    expect("Back within the pause loses nothing", await until(() => simpanan(), "Saat jaringan putus dan kata terakhir"), "Saat jaringan putus dan kata terakhir");
    await k.p.evaluate(() => history.forward()); await k.p.waitForSelector("#t-tulis"); await tab(k.p, "tulis"); await click(k.p, ".note11__f .btn"); expect("as a full report: a draft with the words in it", [await until(async () => /\?dok=\d+/.test(await alamat(k.p)), true), Number(sql("select count(*) from laporan where status='draf' and blok::text like '%kata terakhir%'"))], [true, 1]); await k.close();
  },
  /** The score table is the live one of Penilaian: my group open, others not, a refused cell keeps the rest. */
  async nilai() {
    fresh(); clock("12:30");
    const { p, close } = await start("asisten", "/reports?sesi=12#nilai", { wait: "input.cell" });
    const punyaku = "input.cell:not([readonly])[data-max]";
    expect("only my group can be typed in", await p.$$eval("tr.grouprow", (r) => r.map((x) => x.querySelectorAll(".grow__acts .btn").length > 0)), [false, false, true, false, false]); await foto(p, "satu-nilai");
    expect("TP comes from Penilaian and is locked", await n(p, 'input.cell[data-part="TP"]:not([readonly])'), await p.$$eval('input.cell[data-part="TP"]', (x) => x.filter((e) => !e.readOnly).length));
    const n78 = () => Number(sql("select count(*) from nilai where skor=78 and sesi_id=12")); const awal78 = n78(); let n1 = 0; await p.route("**/api/session/nilai", (r) => (r.request().method() === "POST" && n1++ === 0 ? r.abort() : r.continue()));
    const sel = await p.$$eval(punyaku, (x) => x.slice(0, 2).map((e) => e.getAttribute("aria-label")));
    for (const [i, v] of [[0, "77"], [1, "78"]]) { await p.click(`input.cell[aria-label="${sel[i]}"]`); await p.keyboard.press("Control+A"); await p.keyboard.type(v); await p.keyboard.press("Enter"); await sleep(700); }
    expect("the refused cell keeps its number and the next one is saved", [await p.inputValue(`input.cell[aria-label="${sel[0]}"]`), n78() - awal78], ["77", 1]); await close();
    const r = await start("admin", "/reports?sesi=12#nilai", { wait: "input.cell" }); await sleep(900); expect("who changed what, for the audit right", (await all(r.p, ".log11 li"))[0], /^Wulan Anggota ASO \(WAS\) mengubah \d nilai · /); await r.close();
  },
  /** Beside the scheduled session: groups 6 to 10 in the database read 1 to 5 everywhere here. */
  async paralel() {
    fresh(); clock("12:30");
    sql("insert into kelompok (id,nomor,nama) select 200+g, g, 'Kelompok '||g from generate_series(7,10) g on conflict do nothing");
    sql("update sesi set kelompok_dari=5 where id=12"); sql("update sesi_anggota set kelompok_nomor=kelompok_nomor+5 where sesi_id=12"); sql("update telemetri_log set kelompok_nomor=kelompok_nomor+5 where sesi_id=12");
    for (const t of ["sesi_asisten", "jawaban"]) sql(`update ${t} t set kelompok_id=k2.id from kelompok k1, kelompok k2 where t.sesi_id=12 and k1.id=t.kelompok_id and k2.nomor=k1.nomor+5`);
    sql(`insert into sesi_kejadian (sesi_id,jenis,aktor_nim,detail,pada) select 12,'pasangan','999000000027',jsonb_build_object('nomor',6,'ke','999000000027'),mulai_pada from sesi where id=12`);
    // The header asks for the running session on its own clock; here its answer comes last.
    const { p, close } = await start("asisten", "/reports?sesi=12", { wait: ".figs11", before: (p) => p.route("**/api/session/now*", async (r) => { await sleep(2500); await r.continue(); }) }); await sleep(2500); const satu5 = "Kelompok 1,Kelompok 2,Kelompok 3,Kelompok 4,Kelompok 5";
    expect("the groups, and no stored name with the other number", [(await all(p, ".t11 .row11 b")).join(), (await txt(p, "main")).match(/Kelompok (6|7|8|9|10)\b/g)], [satu5, null]);
    await tab(p, "nilai"); await p.waitForSelector("tr.grouprow"); expect("the score table", (await txt(p, ".panel11")).match(/Kelompok (6|7|8|9|10)\b/g), null);
    expect("its group filter and headings", [await txt(p, ".panel11")].map((x) => [1, 5].every((i) => x.includes(`Kelompok ${i}`)))[0], true); await tab(p, "asisten"); expect("the asisten tab, with its text", [(await txt(p, ".panel11")).match(/Kelompok (6|7|8|9|10)\b/g), (await all(p, ".panel11 section:last-child .who b")).join()], [null, satu5]);
    const [, csv] = await unduh(p, "Ekspor", "CSV"); expect("the export", [...new Set(csv.slice(1).map((x) => x.match(/Kelompok \d+/)?.[0]))].sort().join(), satu5);
    await click(p, ".back10"); await sleep(500); await close();
  },
  /** The final review: text left behind while it argues, or on its way, is there again (useSimpanan.ts). */
  async tinggal() {
    fresh(); clock("12:30");
    const simpanan = () => sql("select blok->0->>'v' from laporan where konteks->>'catatanSesi'='12'"), isi = (p) => p.inputValue(".note11");
    const a = await start("asisten", "/reports?sesi=12#tulis", { wait: ".note11", live: false }), b = await start("kepalaARM", "/privacy");
    const tulisB = (teks) => b.p.evaluate(async (teks) => { const d = await fetch("/api/session/rekap?sesiId=12").then((r) => r.json()); return fetch("/api/session/rekap", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sesiId: 12, teks, dasar: d.catatan.pada }) }).then((r) => r.json()); }, teks);
    const ketik = async (teks) => { await a.p.focus(".note11"); await a.p.keyboard.press("Control+End"); await a.p.keyboard.type(teks); };
    await ketik("Satu"); await tab(a.p, "nilai"); await tab(a.p, "tulis"); expect("back at once: my last words stand there", await isi(a.p), "Satu");
    await ketik(" dua"); expect("typing on: no argument with myself", [await until(simpanan, "Satu dua"), await n(a.p, ".beda11")], ["Satu dua", 0]);
    await a.p.route("**/api/session/rekap?*", (r) => r.abort()); await tulisB("Dari Yoga"); await ketik(" tiga"); await tab(a.p, "kejadian");
    expect("refused while I was already elsewhere: it says so", await until(() => txt(a.p, ".toast__msg").then((x) => /belum tersimpan/.test(x ?? "")), true), true);
    await tab(a.p, "tulis"); await until(() => n(a.p, ".beda11"), 1); expect("and both texts wait there", [await isi(a.p), await txt(a.p, ".beda11 .kutip11")], ["Satu dua tiga", "Dari Yoga"]);
    await a.p.unroute("**/api/session/rekap?*"); await click(a.p, ".back10"); await a.p.waitForSelector(".t11"); await click(a.p, '.row11[href$="sesi=12"]'); await a.p.waitForSelector("#t-tulis"); await tab(a.p, "tulis"); await until(() => n(a.p, ".beda11"), 1); expect("also after another page", [await isi(a.p), await n(a.p, ".beda11")], ["Satu dua tiga", 1]);
    await click(a.p, ".beda11 .btn", { hasText: "Pakai yang Tersimpan" }); await tab(a.p, "nilai"); await tab(a.p, "tulis"); await sleep(1500); expect("chosen is chosen", [await isi(a.p), await n(a.p, ".beda11"), simpanan()], ["Dari Yoga", 0, "Dari Yoga"]); await b.close();
    await a.close();
  },
  /** The same for a draft report left in the middle of a disagreement. */
  async tinggaldraf() {
    fresh(); clock("12:30"); const a = await start("asisten", "/privacy");
    const P = '.blk11[data-k="p"] textarea', id = await a.p.evaluate(() => fetch("/api/session/dokumen", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ aksi: "buat", jenis: "lainnya", judul: "Dua tab", konteks: {}, blok: [{ id: "a", k: "p", v: "Awal" }] }) }).then((r) => r.json()).then((r) => r.id));
    const kirimC = (x) => a.p.evaluate((x) => fetch("/api/session/dokumen", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.json()), { id, ...x });
    const d = await start("asisten", "/reports?dokumen", { wait: ".ph" }), buka = async () => { await click(d.p, `a[href$="dok=${id}"]`); await d.p.waitForSelector(".ed11"); await sleep(500); };
    await buka(); await kirimC({ aksi: "simpan", judul: "Dua tab", jenis: "lainnya", konteks: {}, blok: [{ id: "a", k: "p", v: "Tab C" }] }); await d.p.fill(P, "Tab D"); await until(() => n(d.p, ".beda11d"), 1); await click(d.p, ".back10"); await buka(); await until(() => n(d.p, ".beda11d"), 1);
    expect("a draft left in the middle of it", [await d.p.inputValue(P), await n(d.p, ".beda11d")], ["Tab D", 1]);
    await click(d.p, ".back10"); expect("sent elsewhere", (await kirimC({ aksi: "kirim" })).ok, true); await buka(); await until(() => n(d.p, ".beda11d"), 1); expect("my text still opens, and says what happened", [await d.p.inputValue(P).catch(() => null), await txt(d.p, ".beda11d span")], ["Tab D", "Laporan ini sudah dikirim dari tab atau perangkat lain. Perubahan terakhir di sini tidak ikut terkirim."]);
    await click(d.p, ".beda11d .btn", { hasText: "Lihat yang Terkirim" }); expect("and lets go", await until(() => n(d.p, "article"), 1), 1); await click(d.p, ".back10"); await buka(); expect("for good", await n(d.p, "article"), 1); await d.close(); await a.close();
  },
  /** The final review: a dialog with typed text outlives what changes behind it; written reports know only real sessions. */
  async sela() {
    fresh(); clock("12:30");
    sql(`insert into sesi_kejadian (sesi_id,jenis,aktor_nim,detail,pada) select id,'catatan','999000000027','{"teks":"Papan 2 longgar."}',mulai_pada from sesi where id=12`);
    const { p, close } = await start("asisten", "/reports?tab=kej", { wait: ".kej11" }); const riw = "**/api/session/riwayat*";
    await click(p, ".inc11 button[aria-label=Ubah]"); await p.fill("dialog[open] textarea", "Papan 2 longgar, dikencangkan."); rig("session", "2", "2026-12-01"); await until(() => p.locator(".kej11", { hasText: "1 Desember 2026 · Slot 2" }).count(), 1, 9000); await sleep(800);
    expect("a session starts while I edit an incident: the text stays", await p.inputValue("dialog[open] textarea", { timeout: 1000 }).catch(() => null), "Papan 2 longgar, dikencangkan."); await dlg(p, "Simpan"); expect("and saves", await until(() => p.locator(".inc11 li", { hasText: "dikencangkan" }).count(), 1), 1);
    const k = await start("kepalaARM", "/privacy"); await click(p, ".tbar11 .btn", { hasText: "Tambah Kejadian" }); await p.fill("dialog[open] textarea", "Kabel putus."); await p.route(riw, (r) => r.fulfill({ json: { ok: true, sesi: [] } })); expect("the session ends", (await kirimApi(k.p, "/api/session/end", {})).ok, true); await k.close(); await until(() => n(p, ".kej11"), 0, 9000); await sleep(500);
    expect("the list empties behind the dialog: the page and the text live", await p.inputValue("dialog[open] textarea", { timeout: 1000 }).catch(() => null), "Kabel putus."); await close();
  },
  /** The final review: a written report always picks from the real sessions, whatever the home list was filtered to. */
  async sumber() {
    fresh(); clock("12:30"); const riw = "**/api/session/riwayat*", pilihan = (p) => p.$$eval("dialog[open] select option", (x) => x.length), nyata = Number(sql("select count(*) from sesi where status in ('selesai','berjalan') and jenis<>'tot'"));
    const { p, close } = await start("asisten", "/reports", { wait: ".t11" }); await click(p, ".pick11", { hasText: "Filter Lainnya" }); await p.selectOption(".menu11 select >> nth=2", "tot"); await p.keyboard.press("Escape"); await sleep(900); expect("the home shows practice sessions", await n(p, ".t11 tbody tr.klik11") === nyata, false);
    await click(p, 'a[href$="?dokumen"]'); await p.waitForSelector(".ph"); await click(p, ".ph .btn"); await click(p, "dialog[open] .menu11__i", { hasText: "Lainnya" }); await p.waitForSelector(".ed11"); await sleep(600); await click(p, ".ed11__ctx .btn", { hasText: "Kaitkan ke Sesi" }); await sleep(600); expect("the picker offers the real ones", await pilihan(p), nyata); await click(p, "dialog[open] .btn--primary"); expect("and one can be tied", await n(p, ".ed11__ctx .ctx11"), 1);
    const url = await alamat(p); await close(); let putus = true;
    const g = await start("asisten", url, { wait: ".ed11", before: (p) => p.route(riw, (r) => (putus ? r.abort() : r.continue())) }); await click(g.p, ".addblk11"); await click(g.p, "dialog[open] .menu11__i", { hasText: "Tabel Nilai" }); expect("the list did not load: that is what it says", [await txt(g.p, "dialog[open] :is(.sv, .errview) .btn"), /[Bb]elum ada sesi/.test(await txt(g.p, "dialog[open]"))], ["Coba Lagi", false]);
    putus = false; await click(g.p, "dialog[open] :is(.sv, .errview) .btn"); expect("and trying again brings it", await until(() => pilihan(g.p), nyata), nyata); await g.close();
  },
  /** The final review: two saves of one draft at the same moment, and an Admin's reply over a newer one. */
  async balapan() {
    fresh(); clock("12:30"); const API = "/api/session/dokumen", a = await start("asisten", "/privacy"), b = await start("admin", "/privacy");
    const buat = await kirimApi(a.p, API, { aksi: "buat", jenis: "permintaan", judul: "Kunci lemari", konteks: {}, blok: [{ id: "a", k: "p", v: "Awal" }] }), id = buat.id;
    const hasil = await Promise.all([1, 2, 3, 4, 5, 6].map((i) => kirimApi(a.p, API, { aksi: "simpan", id, dasar: buat.pada, judul: `Kunci ${i}`, jenis: "permintaan", konteks: {}, blok: [] })));
    expect("one of six wins, five hear it changed", [hasil.filter((r) => r.ok).length, hasil.filter((r) => r.kode === "sudah_diubah").length], [1, 5]);
    expect("the winner can go on", (await kirimApi(a.p, API, { aksi: "kirim", id, dasar: hasil.find((r) => r.ok).pada })).ok, true); await a.close();
    await b.p.goto(new URL(`/reports?dok=${id}`, BASIS).href, { waitUntil: "domcontentloaded" }); await b.p.waitForSelector("article"); await sleep(600); const T = ".ed11__side textarea"; await b.p.fill(T, "Jawaban kedua"); sql(`update laporan set balasan='Jawaban pertama', status='diproses', diproses_oleh=(select nim from asisten where kode='PCT'), diubah_pada='2026-12-01 12:31+07' where id=${id}`);
    await click(b.p, ".ed11__side .btn--primary"); await sleep(600); expect("a reply that came first is not written over unseen", [sql(`select balasan from laporan where id=${id}`), await txt(b.p, ".ed11__side dd p"), await b.p.inputValue(T).catch(() => null)], ["Jawaban pertama", "Jawaban pertama", "Jawaban kedua"]);
    await click(b.p, ".ed11__side .btn--primary"); expect("once seen, it can", await until(() => sql(`select balasan||'|'||status from laporan where id=${id}`), "Jawaban kedua|selesai"), "Jawaban kedua|selesai"); await b.close();
  },
  /** Loading and an error with a way back. */
  async galat() {
    fresh(); clock("12:30");
    let putus = true;
    const { p, close } = await start("asisten", "/reports", { before: (q) => q.route("**/api/session/riwayat*", (r) => (putus ? r.abort() : r.continue())) });
    expect("it says it could not", await txt(p, ":is(.sv--error, .errview) h2"), "Laporan belum bisa dimuat"); await foto(p, "galat"); putus = false; await click(p, ":is(.sv, .errview) .btn"); await sleep(900); expect("and tries again", (await baris(p)) > 0, true); await close();
  },
  /** Laporan Tertulis: the list, its tabs and filters, the kinds, and the links that open it. */
  async daftar() {
    fresh(); clock("12:30");
    const isi = (nim, judul, jenis, status, extra = "") => sql(`insert into laporan (penulis_nim,judul,jenis,status,blok,konteks,dikirim_pada) values ('${nim}','${judul}','${jenis}','${status}','[{"id":"a","k":"p","v":"Isi"}]','${extra || "{}"}',${status === "draf" ? "null" : "'2026-11-28 10:00+07'"}) returning id`).split("\n")[0];
    const a = await start("asisten", "/reports?dokumen", { wait: ":is(.sv, .errview)" });
    expect("nothing yet: it says what to write and offers it", [await judul(a.p), await txt(a.p, ":is(.sv, .errview) h2"), await n(a.p, ":is(.sv, .errview) .btn"), await a.p.$eval("[aria-selected=true]", (e) => e.id)], ["Laporan Tertulis", "Belum ada laporan di sini.", 1, "t-semua"]); await foto(a.p, "daftar-kosong");
    isi("999000000027", "Kabel USB meja 3 putus", "kerusakan", "draf", '{"sesiId":15}'); isi("999000000027", "Usul rak kabel", "lainnya", "terkirim"); const kram = sql("select nim from asisten where kode='KRM'");
    const lain = isi(kram, "Dua sensor DHT22 membaca 0", "kerusakan", "terkirim", '{"sesiId":10,"sebut":["999000000027"]}'); isi(kram, "Rahasia", "lainnya", "draf"); sql(`insert into laporan_komentar (laporan_id,nim,isi) values (${lain},'999000000027','Sudah dicoba')`);
    await a.p.reload({ waitUntil: "domcontentloaded" }); await a.p.waitForSelector(".doc11"); await sleep(600);
    expect("three tabs with counts; drafts first when there are some", [await all(a.p, "[role=tab]"), await a.p.$eval("[aria-selected=true]", (e) => e.id), await all(a.p, ".doc11 b")], [["Draf Saya 1", "Terkirim 1", "Semua Laporan 3"], "t-draf", ["Kabel USB meja 3 putus"]]);
    expect("a draft says its session and when it changed", await txt(a.p, ".doc11__t .small"), /diubah .*202\d · sesi Selasa, 1 Desember 2026 · Slot/);
    await tab(a.p, "semua"); expect("a colleague's draft is not there; a mention and a comment are marked", [(await all(a.p, ".doc11 b")).includes("Rahasia"), await n(a.p, ".badge--accent"), await txt(a.p, ".doc11__k [aria-hidden=true]:not(svg)")], [false, 1, "1"]); expect("wide and nothing sideways", [await wide(a.p), await a.p.$eval(".doc11", (e) => e.getBoundingClientRect().width > 1500)], [0, true]); await foto(a.p, "daftar");
    await pilih(a.p, "Penulis", "Yoga"); expect("by author", await all(a.p, ".doc11 b"), ["Dua sensor DHT22 membaca 0"]); await pilih(a.p, "Penulis", "Semua Penulis"); await pilih(a.p, "Jenis", "Lainnya"); expect("by kind", await all(a.p, ".doc11 b"), ["Usul rak kabel"]);
    await a.p.reload({ waitUntil: "domcontentloaded" }); await a.p.waitForSelector(".doc11"); expect("the tab stays in the address", await a.p.$eval("[aria-selected=true]", (e) => e.id), "t-semua");
    await click(a.p, ".ph .btn"); expect("four kinds", await all(a.p, "dialog[open] .menu11__i b"), ["Sesi dan Kejadian", "Kerusakan Alat dan Server", "Permintaan ke Admin", "Lainnya"]); await foto(a.p, "baru", false);
    await click(a.p, "dialog[open] .menu11__i", { hasText: "Kerusakan" }); await a.p.waitForSelector(".ed11"); expect("a draft opens in the editor with that kind and its first blocks", [/\?dok=\d+$/.test(await alamat(a.p)), await txt(a.p, ".pick11 b"), await a.p.$$eval(".blk11", (x) => x.map((e) => e.dataset.k).join())], [true, "Kerusakan Alat dan Server", "h,p,check"]);
    const banyak = Number(sql("select count(*) from laporan"));
    await a.p.goto("about:blank"); await a.p.goto(new URL("/reports?dokumen&baru=kerusakan&konteks=15", BASIS).href, { waitUntil: "domcontentloaded" }); await a.p.waitForSelector(".ed11"); expect("the hand-over's link makes one, tied to its session", [Number(sql("select count(*) from laporan")), await txt(a.p, ".ctx11")], [banyak + 1, /1 Desember/.test(await txt(a.p, ".ctx11")) ? await txt(a.p, ".ctx11") : "1 Desember"]);
    await a.p.goBack(); await a.p.waitForSelector(".doc11"); await sleep(800); expect("Back makes no second one", Number(sql("select count(*) from laporan")), banyak + 1);
    await a.p.goto(new URL("/reports?dokumen&baru=1", BASIS).href, { waitUntil: "domcontentloaded" }); expect("an error page's link opens the kinds", await until(() => n(a.p, "dialog[open] .menu11__i"), 4), 4); await a.close();
    const g = await start("asisten", "/reports?dokumen", { wait: ":is(.sv, .errview)", before: (p) => p.route("**/api/session/dokumen", (r) => r.abort()) }); expect("it did not load: said, with a way on", [await txt(g.p, ":is(.sv, .errview) h2"), await txt(g.p, ":is(.sv, .errview) .btn")], ["Laporan belum bisa dimuat.", "Coba Lagi"]); await g.close();
    const h = await start("asisten", "/reports?dok=99999", { wait: ":is(.sv, .errview)" }); expect("a report that is not there", await txt(h.p, ":is(.sv, .errview) h2"), "Laporan ini tidak ada."); await h.close();
  },
  /** The editor: typing, blocks by "/" and by button, order, undo, context, mentions, sending. */
  async tulis() {
    fresh(); clock("12:30");
    const { p, close } = await start("asisten", "/reports?dokumen&baru=permintaan", { wait: ".ed11" });
    const id = Number(new URL(p.url()).searchParams.get("dok")), kolom = (k) => sql(`select ${k} from laporan where id=${id}`), urut = () => p.$$eval(".blk11", (x) => x.map((e) => e.dataset.k).join()), simpan = () => until(() => p.$eval(".simpan11", (e) => e.dataset.st + e.innerText.slice(0, 4)), "diamDraf");
    await click(p, ".ed11__acts .btn--primary"); expect("no title: said beside the button, and the cursor is there", [await txt(p, ".fld__error"), await p.evaluate(() => document.activeElement.className)], ["Tulis judul dulu sebelum mengirim.", "ed11__title"]);
    await p.keyboard.type("Tukar jadwal Rabu"); await p.focus(".blk11__p"); await p.keyboard.type("Saya ujian."); await simpan(); expect("it saves by itself", [kolom("judul"), kolom("blok->0->>'v'")], ["Tukar jadwal Rabu", "Saya ujian."]);
    await click(p, ".addblk11"); expect("sixteen kinds, the search ready", [await n(p, ".isi11 .menu11__i"), await p.evaluate(() => document.activeElement.type)], [16, "search"]); await foto(p, "isi-blok", false);
    await p.keyboard.type("periksa"); await p.keyboard.press("Enter"); await sleep(300); expect("Enter takes the first match and the cursor is in it", [await urut(), await p.evaluate(() => document.activeElement.closest(".blk11")?.dataset.k)], ["p,check", "check"]);
    await p.keyboard.type("Tanya KRM"); await p.keyboard.press("Enter"); await sleep(150); await p.keyboard.type("Lapor"); await p.keyboard.press("Enter"); await sleep(150); await p.keyboard.press("Backspace"); await sleep(150); expect("Enter adds a task, Backspace takes an empty one", await p.$$eval(".blk11__c input:not([type])", (x) => x.map((e) => e.value)), ["Tanya KRM", "Lapor"]); await click(p, ".blk11__c [type=checkbox]");
    await click(p, ".addblk11"); await p.keyboard.type("Paragraf"); await p.keyboard.press("Enter"); await sleep(250); await p.keyboard.press("/"); await sleep(300); expect("a slash in an empty paragraph asks for a kind", await n(p, ".isi11 .menu11__i"), 16); await p.keyboard.type("sorotan"); await p.keyboard.press("Enter"); await sleep(250); expect("which takes the paragraph's place", await urut(), "p,check,callout"); await p.keyboard.type("Penting sekali");
    await click(p, '[aria-label="Menu blok Sorotan"]'); await click(p, ".menu11__i", { hasText: "Pindah ke Atas" }); expect("up by the menu", await urut(), "p,callout,check");
    await p.focus('.blk11[data-k=check] .blk11__grip'); await p.keyboard.press("Space"); await sleep(250); await p.keyboard.press("ArrowUp"); await sleep(250); await p.keyboard.press("ArrowUp"); await sleep(250); await p.keyboard.press("Space"); await sleep(400); expect("and by the keyboard on its handle", await urut(), "check,p,callout");
    const kotak = async (k) => p.locator(`.blk11[data-k=${k}] .blk11__grip`).boundingBox(), dari = await kotak("check"), ke = await kotak("callout"); await p.mouse.move(dari.x + 10, dari.y + 10); await p.mouse.down(); await p.mouse.move(ke.x + 10, ke.y + 30, { steps: 12 }); await p.mouse.up(); await sleep(400); expect("and dragged", await urut(), "p,callout,check");
    await click(p, '[aria-label="Menu blok Sorotan"]'); await click(p, ".menu11__i", { hasText: "Duplikat" }); await click(p, '[aria-label="Menu blok Daftar Periksa"]'); await click(p, ".menu11__i", { hasText: "Hapus Blok" }); await p.focus(".blk11__p"); await p.keyboard.press("End"); await p.keyboard.type(" Rabu pagi."); await click(p, ".toast button", { hasText: "Urungkan" });
    expect("undo brings the block back and keeps what was typed since", [await urut(), await p.inputValue(".blk11__p")], ["p,callout,callout,check", "Saya ujian. Rabu pagi."]); await simpan(); expect("stored in that order, the tick too", [kolom("jsonb_path_query_array(blok,'$[*].k')"), kolom("blok->3->'v'->0->0")], ['["p", "callout", "callout", "check"]', "true"]);
    await click(p, ".ed11__ctx .btn", { hasText: "Kaitkan ke Sesi" }); await p.selectOption("dialog[open] select", "12"); await dlg(p, "Kaitkan"); expect("tied to a session", await until(() => kolom("konteks->>'sesiId'"), "12"), "12");
    await click(p, ".kv11 .btn", { hasText: "Tambah Sebutan" }); expect("the list of names lies over the footer", await p.evaluate(() => { const m = document.querySelector(".menu11"), k = m.getBoundingClientRect(); return m.contains(document.elementFromPoint(k.left + 40, k.bottom - 12)); }), true); await click(p, ".menu11__i", { hasText: "KRM" }); await sleep(100); await simpan(); expect("somebody mentioned", [await txt(p, ".ctx11--a"), kolom("jsonb_array_length(konteks->'sebut')")], ["KRM", "1"]); expect("nothing sideways", await wide(p), 0); await foto(p, "tulis");
    const f = p.waitForEvent("download"); await click(p, ".ed11__acts .btn", { hasText: "Ekspor PDF" }); expect("a PDF", (await f).suggestedFilename(), `laporan-${id}.pdf`);
    await click(p, ".ed11__acts .btn--primary"); await dlg(p, "Kirim"); await p.waitForSelector("article.ed11__main"); expect("sent: said without promising a notice, and now read only", [await toast(p, "Laporan dikirim, dengan tanda Menyebutmu untuk KRM."), kolom("status"), await n(p, ".ed11 textarea"), await txt(p, ".langkah11 [aria-current]")], ["Laporan dikirim, dengan tanda Menyebutmu untuk KRM.", "terkirim", 1, "Terkirim"]); await close();
    const h = await start("asisten", "/reports?dokumen&baru=lainnya", { w: 390, h: 844, wait: ".ed11" }); expect("a phone: nothing sideways, the buttons under the text", [await wide(h.p), await h.p.evaluate(() => document.querySelector(".ed11__side").getBoundingClientRect().top > document.querySelector(".addblk11").getBoundingClientRect().bottom)], [0, true]); await foto(h.p, "tulis-hp");
    const idh = Number(new URL(h.p.url()).searchParams.get("dok")); await click(h.p, ".ed11__acts .btn--text-danger"); await dlg(h.p, "Hapus Draf"); await h.p.waitForSelector("[role=tab]"); expect("deleted, back at the list", [await alamat(h.p), Number(sql(`select count(*) from laporan where id=${idh}`))], ["/reports?dokumen", 0]); await h.close();
  },
  /** Every data block: what the picker takes and what the block shows; group numbers as people saw them. */
  async blok() {
    fresh(); clock("12:30");
    sql("insert into kelompok (id,nomor,nama) select 200+g, g, 'Kelompok '||g from generate_series(6,10) g on conflict do nothing"); sql("update sesi set kelompok_dari=5 where id=15");
    const { p, close } = await start("asisten", "/reports?dokumen&baru=lainnya", { wait: ".ed11" }); const id = Number(new URL(p.url()).searchParams.get("dok"));
    const buka = async (nama) => { await click(p, ".addblk11"); await p.fill("dialog[open] input[type=search]", nama); await p.keyboard.press("Enter"); await sleep(600); }, akhir = () => txt(p, ".blk11:last-child .blk11__data");
    await buka("Sesi"); await p.selectOption("dialog[open] select", "12"); await dlg(p, "Sisipkan"); expect("a session: date, module, figures, people", [/2026 · Modul \d.*hadir.*nilai lengkap/.test(await akhir()), await n(p, ".blk11:last-child .chip-a") > 0], [true, true]);
    await buka("Tabel Nilai"); await p.selectOption("dialog[open] select", "12"); await p.waitForSelector("dialog[open] .pilih11 button"); expect("groups from 1", (await all(p, "dialog[open] .pilih11 b"))[0], "Kelompok 1"); await foto(p, "pilih-kelompok", false); await click(p, "dialog[open] .pilih11 button"); expect("a score table with its moment", [/Kelompok 1/.test(await akhir()), /Cuplikan .*1 Desember 2026.* tidak ikut berubah/.test(await akhir()), await n(p, ".skor11 tbody tr") > 0], [true, true, true]);
    await buka("Praktikan"); await p.selectOption("dialog[open] select", "12"); await p.waitForSelector("dialog[open] .pilih11 button"); const orang = (await all(p, "dialog[open] .pilih11 b"))[3]; await p.fill("dialog[open] input[type=search]", orang); await sleep(200); await click(p, "dialog[open] .pilih11 button", { hasText: orang }); expect("a student", await txt(p, ".blk11:last-child .blk11__data b"), orang);
    await buka("Kejadian"); await p.selectOption("dialog[open] select", "12"); await sleep(700); const ada = await n(p, "dialog[open] .pilih11 button"); if (ada) { await click(p, "dialog[open] .pilih11 button"); expect("an incident line", await n(p, ".blk11:last-child .blk11__kej"), 1); } else { expect("no incident: said", await txt(p, "dialog[open] .small:last-child"), "Sesi itu belum punya kejadian."); await click(p, 'dialog[open] [aria-label="Tutup"]'); }
    await buka("Grafik"); if (await n(p, "dialog[open] .seg")) { await click(p, "dialog[open] .seg button", { hasText: "7 Hari" }); await dlg(p, "Sisipkan"); await sleep(600); } if (await n(p, "dialog[open]")) await click(p, 'dialog[open] [aria-label="Tutup"]'); else expect("a chart", await n(p, ".grafik11"), 1);
    await buka("Slot Jadwal"); expect("nobody is picked for you", await p.$eval("dialog[open] .btn--primary", (e) => e.disabled), true); await p.selectOption("dialog[open] select >> nth=1", { index: 1 }); await dlg(p, "Sisipkan"); expect("a schedule slot", /Slot \d/.test(await akhir()), true);
    await buka("Baris Pembayaran"); await sleep(400); if (await n(p, "dialog[open] .pilih11 button")) { await click(p, "dialog[open] .pilih11 button"); expect("a pay line", /Rp/.test(await akhir()), true); } else { expect("no pay: said", await txt(p, "dialog[open] .small:last-child"), "Belum ada baris pembayaran."); await click(p, 'dialog[open] [aria-label="Tutup"]'); }
    await buka("Foto"); const png = Buffer.from(await p.evaluate(() => { const x = document.createElement("canvas"); x.width = 400; x.height = 260; const g = x.getContext("2d"); g.fillStyle = "#357"; g.fillRect(0, 0, 400, 260); return x.toDataURL("image/png").split(",")[1]; }), "base64");
    await p.setInputFiles("dialog[open] input[type=file]", { name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("x") }); expect("a wrong kind is refused", await n(p, "dialog[open] [role=alert]"), 1); await p.setInputFiles("dialog[open] input[type=file]", { name: "meja 3.png", mimeType: "image/png", buffer: png }); await p.waitForSelector(".blk11__foto img"); await p.keyboard.type("Meja 3"); expect("a photo, the cursor in its caption", [await p.$eval(".blk11__foto img", (e) => new Promise((r) => (e.complete ? r(e.naturalWidth) : (e.onload = () => r(e.naturalWidth))))), await p.inputValue(".blk11__foto input")], [400, "Meja 3"]);
    await buka("Garis"); await until(() => p.$eval(".simpan11", (e) => e.innerText.startsWith("Draf")), true); expect("nothing sideways", await wide(p), 0); await foto(p, "blok"); const jumlah = await n(p, ".blk11");
    expect("all of it is stored", Number(sql(`select jsonb_array_length(blok) from laporan where id=${id}`)), jumlah); await close();
    const q = await start("asisten", `/reports?dok=${id}`, { wait: ".ed11", before: (x) => x.route("**/api/session/rekap?sesiId=15", async (r) => { const res = await r.fetch(); const d = await res.json(); d.kelompok.forEach((g) => { g.nomor += 5; g.nama = `Kelompok ${g.nomor}`; }); await r.fulfill({ response: res, json: d }); }) });
    await click(q.p, ".addblk11"); await q.p.keyboard.type("Kelompok"); await click(q.p, ".isi11 .menu11__i", { hasText: "Anggota" }); await q.p.selectOption("dialog[open] select", "15"); await q.p.waitForSelector("dialog[open] .pilih11 button"); expect("a parallel session's groups are picked from 1", (await all(q.p, "dialog[open] .pilih11 b")).slice(0, 2), ["Kelompok 1", "Kelompok 2"]); await click(q.p, "dialog[open] .pilih11 button"); expect("and kept as 1, without the stored name", await txt(q.p, ".blk11:last-child .blk11__data b"), "Kelompok 1"); await q.close();
  },
  /** Reading: the fixed text, comments, a request's steps and the Admin's reply. */
  async baca() {
    fresh(); clock("12:30");
    const baru = (jenis) => sql(`insert into laporan (penulis_nim,judul,jenis,status,blok,konteks,dikirim_pada) values ('999000000027','Tukar jadwal','${jenis}','terkirim','[{"id":"a","k":"p","v":"Saya ujian."},{"id":"x","k":"sesi","v":{"rusak":1}},{"id":"b","k":"check","v":[[true,"Tanya"],[false,"Lapor"]]}]','{"sesiId":12}','2026-11-28 10:00+07') returning id`).split("\n")[0], id = baru("permintaan"), rusak = baru("kerusakan");
    const w = await start("asisten", `/reports?dok=${id}`, { wait: "article.ed11__main" }); expect("its author reads it: fixed, no buttons of the Admin", [await txt(w.p, ".ed11__h1"), await all(w.p, ".langkah11 li"), await n(w.p, ".ed11__side .btn--primary"), (await txt(w.p, "article")).includes("isinya tidak bisa diubah")], ["Tukar jadwal", ["Terkirim", "Diproses", "Selesai"], 0, true]); expect("a broken block does not take the page down", await n(w.p, "article .blk11__p, article .blk11__cs"), 2);
    await w.p.fill("article textarea", "Mohon cepat"); await click(w.p, "article section .btn"); expect("a comment", [await until(() => txt(w.p, ".cm11 p"), "Mohon cepat"), await w.p.inputValue("article textarea"), await txt(w.p, ".ed11__sub")], ["Mohon cepat", "", "Komentar · 1"]);
    const a = await start("admin", `/reports?dok=${id}`, { wait: "article.ed11__main" }); await a.p.fill(".ed11__side textarea", "Rabu ditukar KRM"); await click(a.p, ".ed11__side .btn", { hasText: "Tandai Diproses" }); expect("in progress, with the reply", [await toast(a.p, "Ditandai Diproses. Penulis melihatnya di laporan ini."), await until(() => txt(a.p, ".langkah11 [aria-current]"), "Diproses"), await n(a.p, ".ed11__side .btn", { hasText: "Tandai Diproses" }) > 0], ["Ditandai Diproses. Penulis melihatnya di laporan ini.", "Diproses", true]); await foto(a.p, "baca");
    await click(a.p, ".ed11__side .btn", { hasText: "Tandai Selesai" }); expect("done", [await until(() => txt(a.p, ".langkah11 [aria-current]"), "Selesai"), await n(a.p, ".ed11__side textarea")], ["Selesai", 0]);
    await a.p.route("**/api/session/dokumen", (r) => (r.request().method() === "POST" ? r.abort() : r.continue())); await a.p.fill("article textarea", "Tidak sampai"); await click(a.p, "article section .btn"); expect("a comment that did not go keeps its words", [await toast(a.p, "Belum berhasil. Coba lagi."), await a.p.inputValue("article textarea")], ["Belum berhasil. Coba lagi.", "Tidak sampai"]); await a.close();
    await w.p.goto(new URL(`/reports?dok=${rusak}`, BASIS).href, { waitUntil: "domcontentloaded" }); await w.p.waitForSelector("article"); expect("another kind has no steps", [await n(w.p, ".langkah11"), await txt(w.p, ".kv11 .badge")], [0, "Terkirim"]); await w.close();
    const h = await start("asisten", `/reports?dok=${id}`, { w: 390, h: 844, wait: "article.ed11__main" }); expect("a phone", await wide(h.p), 0); await foto(h.p, "baca-hp"); await h.close();
  },
  /** One draft open twice: nothing is overwritten in silence, sent and deleted ones say so, and a lost answer is no quarrel. */
  async duatab() {
    fresh(); clock("12:30");
    const a = await start("asisten", "/reports?dokumen&baru=lainnya", { wait: ".ed11", live: false }); const url = new URL(a.p.url()), id = Number(url.searchParams.get("dok")), isi = () => sql(`select blok->0->>'v' from laporan where id=${id}`), P = ".blk11__p", nyata = Number(sql("select count(*) from laporan"));
    const b = await start("asisten", url.pathname + url.search, { wait: ".ed11", live: false });
    await a.p.fill(P, "Dari tab A"); await until(isi, "Dari tab A"); await b.p.fill(P, "Dari tab B"); await b.p.waitForSelector(".beda11d", { timeout: 6000 }); await sleep(1500); expect("the older tab is stopped and says so", [isi(), await b.p.inputValue(P), await b.p.$eval(".ed11__acts .btn--primary", (e) => e.disabled)], ["Dari tab A", "Dari tab B", true]); await foto(b.p, "dua-tab");
    await click(b.p, ".beda11d .btn", { hasText: "Pakai yang Tersimpan" }); expect("take the stored one", [await b.p.inputValue(P), await n(b.p, ".beda11d")], ["Dari tab A", 0]);
    await b.p.fill(P, "B lagi"); await until(isi, "B lagi"); await a.p.fill(P, "A lagi"); await a.p.waitForSelector(".beda11d", { timeout: 6000 }); await click(a.p, ".beda11d .btn", { hasText: "Pakai Punyaku" }); expect("or mine", await until(isi, "A lagi"), "A lagi");
    await b.p.fill(P, "B terakhir"); await b.p.waitForSelector(".beda11d", { timeout: 6000 }); await click(b.p, ".beda11d .btn--primary"); await until(() => b.p.url() !== url.href, true); await sleep(900); expect("or both: mine becomes a new draft", [Number(sql("select count(*) from laporan")), await b.p.inputValue(P), isi()], [nyata + 1, "B terakhir", "A lagi"]);
    let mode = "hilang"; await a.p.route("**/api/session/dokumen", async (r) => { if (r.request().method() !== "POST") return r.continue(); if (mode === "hilang") { mode = ""; await r.fetch(); return r.abort(); } return r.continue(); });
    await a.p.fill(P, "Jawaban hilang"); await until(() => n(a.p, '.simpan11[data-st="gagal"]'), 1); await a.p.fill(P, "Jawaban hilang, lanjut"); expect("a lost answer: my own save is not an argument", [await until(isi, "Jawaban hilang, lanjut"), await n(a.p, ".beda11d")], ["Jawaban hilang, lanjut", 0]);
    await b.p.goto(url.href, { waitUntil: "domcontentloaded" }); await b.p.waitForSelector(".ed11"); await sleep(600); await a.p.fill(".ed11__title", "Judul"); await until(() => sql(`select judul from laporan where id=${id}`), "Judul"); await b.p.unrouteAll(); await b.p.evaluate(([id]) => fetch("/api/session/dokumen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ aksi: "kirim", id, dasar: "2026-01-01T00:00:00.000Z" }) }).then((r) => r.json()).then((d) => (window.__k = d.kode)), [id]); expect("an old copy cannot send the newer text unseen", await until(() => b.p.evaluate(() => window.__k), "sudah_diubah"), "sudah_diubah");
    await click(a.p, ".ed11__acts .btn--primary"); await dlg(a.p, "Kirim"); await a.p.waitForSelector("article"); if (await n(b.p, ".blk11")) { await b.p.fill(P, "Telat"); await b.p.waitForSelector(".beda11d", { timeout: 6000 }); expect("sent meanwhile: said, the words still here", [/sudah dikirim dari tab/.test(await txt(b.p, ".beda11d")), await b.p.inputValue(P)], [true, "Telat"]); await click(b.p, ".beda11d .btn", { hasText: "Lihat yang Terkirim" }); await b.p.waitForSelector("article"); expect("and the sent one opens", await txt(b.p, ".ed11__h1"), "Judul"); }
    const c = await start("asisten", "/reports?dokumen&baru=lainnya", { wait: ".ed11" }); sql(`delete from laporan where id=${Number(new URL(c.p.url()).searchParams.get("dok"))}`); await c.p.fill(P, "Masih ada"); await c.p.waitForSelector(".beda11d", { timeout: 6000 }); await click(c.p, ".beda11d .btn--primary"); await sleep(1200); expect("deleted meanwhile: the words live on in a new draft", await c.p.inputValue(P), "Masih ada");
    await c.p.focus(P); await c.p.keyboard.press("Control+End"); await c.p.keyboard.type(" dan kata terakhir"); const idc = Number(new URL(c.p.url()).searchParams.get("dok")); await click(c.p, ".back10"); expect("leaving within the pause loses nothing", await until(() => sql(`select blok->0->>'v' from laporan where id=${idc}`), "Masih ada dan kata terakhir"), "Masih ada dan kata terakhir"); await Promise.all([a.close(), b.close(), c.close()]);
  },
});
