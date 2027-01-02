// Dasbor and the module list (page 08a). Every scenario restores the rig itself.
//   RIG_INSTANCE=3 node slices/v2-build/dasbor.mjs [sesi ikut proyektor tp luar nilai kalender ringkasan umpan daftar]
import { BASE } from "../../lib.mjs";
import { all, click, clock, dlg, expect, fresh, n, rig, run, sleep, sql, start, toast, txt, until, wide } from "./kit.mjs";

const D = { wait: ".das h1" }, TOP = "dialog.dlg[open]";
/** Selasa slot 2 runs, Module 1. */
const mulai = () => { fresh(); rig("session", "2", "2026-12-01"); };
/** Signed in to look only, before the page opens. */
const lihat = (nim) => (p) => p.context().request.post(`${BASE}/api/auth/student`, { headers: { origin: BASE, "content-type": "application/json" }, data: { nim, tujuan: "lihat" } });
const sesiKini = () => sql("select max(id) from sesi where status='berjalan'");
const lebar = (p) => p.$eval(".das", (e) => { const s = getComputedStyle(e); return e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); });

/** Changes one API's answers on their way to the page; `null` makes it fail. */
const palsu = (jalur, ubah) => (p) => p.route(`**${jalur}*`, async (r) => { if (!ubah) return r.fulfill({ status: 500, json: { ok: false } }); const res = await r.fetch(), d = await res.json(); await r.fulfill({ response: res, json: ubah(d) ?? d }); });
const semua = (...f) => async (p) => { for (const x of f) await x(p); };

run({
  /** In a session: the next step leads. */
  async sesi() {
    mulai(); let p, close; ({ p, close } = await start("praktikan", "/dashboard", D));
    const nama = sql("select nama from praktikan where nim='999100000061'"), g = Number(sql(`select kelompok_nomor from sesi_anggota where nim='999100000061' and sesi_id=${sesiKini()}`));
    expect("the head", [await txt(p, ".das h1"), (await txt(p, ".das .ph .eyebrow")).startsWith("Kelompok ")], [`Halo, ${nama.split(" ")[0]}`, true]);
    expect("three tabs, Hari Ini open", [await all(p, ".das [role=tab]"), await txt(p, ".das [aria-selected=true]")], [["Hari Ini", "Nilaiku", "Kalender"], "Hari Ini"]);
    expect("the trail marks today's module", await txt(p, '.trail li[data-st="now"]'), "MODUL 1 Sedang berjalan");
    expect("the next step", [await txt(p, ".das-next .eyebrow"), await txt(p, ".das-next h2")], ["LANGKAH BERIKUTNYA", "Persiapan alat: cek alat, rangkai sesuai skema, lalu centang daftarnya."]);
    const alat = Number((await txt(p, ".das-prog div:first-child dd b")).split("/")[1]), blank = (await txt(p, ".das-prog div:nth-child(2) dd b"));
    expect("three meters", [await all(p, ".das-prog dt"), alat > 3, /^0\/\d+$/.test(blank), await txt(p, ".das-prog div:nth-child(3) dd b")], [["Persiapan alat", "Blank kode", "Tangkapan jurnal"], true, true, "0/1"]);
    expect("how long it runs", /^T\+0:\d\d:\d\d$/.test(await txt(p, ".das-next [role=timer]")), true);
    expect("Lanjutkan goes to that step", await p.getAttribute(".das-next .btn--primary", "href"), "/modules/1?step=setup");
    await p.evaluate((x) => { localStorage.setItem("iris-setup-m1", JSON.stringify(Array.from({ length: x }, (_, i) => i))); document.dispatchEvent(new Event("visibilitychange")); }, alat);
    expect("the checklist done elsewhere moves it on", await until(() => p.getAttribute(".das-next .btn--primary", "href"), "/modules/1?step=code"), "/modules/1?step=code");
    expect("no board: the figures say they are simulated", [await txt(p, ".das-live .badge"), await n(p, ".das-live .figs > div")], ["Simulasi", 2]);
    sql(`insert into telemetri_log (sesi_id,modul,kelompok_nomor,seq,tx,rx,delay_ms) select ${sesiKini()},1,${g},s,'09:21:0'||s||':000','09:21:0'||s||':040',40 from generate_series(1,5) s`);
    await p.reload({ waitUntil: "domcontentloaded" }); expect("a board sent: Langsung", await until(() => txt(p, ".das-live .badge"), "Langsung"), "Langsung");
    expect("Buka Live, and the materials", [await p.getAttribute(".das-live .btn", "href"), await all(p, ".das-links b"), await p.$$eval(".das-links a", (x) => x.map((e) => e.getAttribute("href")))], ["/modules/1?step=live", ["Presentasi", "Modul", "Skema Rangkaian"], ["/modules/1", "/modules/1?step=setup"]]);
    await click(p, ".das-grp .btn"); expect("Lihat Nama", [(await all(p, ".das-grp li")).filter((x) => x.includes("Kamu")).length, await txt(p, ".das-grp .btn")], [1, "Tutup Daftar"]);
    expect("the log, newest first", (await all(p, ".das-log li")).at(-1)?.includes("Sesi"), true);
    expect("1920: the width is used, nothing sticks out", [await wide(p), (await lebar(p)) > 1700], [0, true]);
    await close();
    clock("11:35"); ({ p, close } = await start("praktikan", "/dashboard", D)); expect("under half an hour left", await txt(p, ".das .gbanner--warn p"), "15 menit lagi. Simpan tangkapan jurnalmu sebelum sesi berakhir."); await close();
    ({ p, close } = await start("praktikan", "/dashboard", { ...D, w: 390, h: 844 })); expect("390: the next step first, nothing sticks out", [await wide(p), await p.evaluate(() => document.querySelector(".das-next").getBoundingClientRect().top < document.querySelector(".das-live").getBoundingClientRect().top)], [0, true]); await close();
  },

  /** The session runs, but they came in to look only. */
  async ikut() {
    mulai(); const { p, close } = await start("guest", "/dashboard", { ...D, before: lihat("999100000061") });
    expect("their session runs without them", [await txt(p, ".das :is(.sv, .errview) h2"), await txt(p, ".das :is(.sv, .errview) .btn"), await n(p, ".das-next")], ["Sesimu Sedang Berjalan", "Ikut Praktikum", 0]);
    await click(p, ".das :is(.sv, .errview) .btn"); expect("Ikut Praktikum asks for the code", await until(() => /\/login\?.*ikut=1/.test(p.url()), true), true); await close();
  },

  /** The projector: the group's Dasbor, nothing personal. */
  async proyektor() {
    mulai(); const { p, close } = await start("admin", "/dashboard?proyektor=1", D);
    expect("the group, no tabs, no scores", [await n(p, ".das-next"), await n(p, ".das [role=tab]"), /\d/.test((await all(p, ".trail .small")).join(" "))], [1, 0, false]);
    await p.goto(`${new URL(p.url()).origin}/dashboard?view=summary&session=1`, { waitUntil: "domcontentloaded" }); await until(() => n(p, ".das-next")); expect("a summary address stays shut", [await n(p, ".das-next"), await n(p, ".das-sum")], [1, 0]); await close();
  },

  /** The TP window leads outside a session; in one it is a row. */
  async tp() {
    fresh(); clock("09:20"); let p, close; const buka = async (role = "praktikanLihat") => ({ p, close } = await start(role, "/dashboard", D));
    await buka(); expect("opens tomorrow", [await txt(p, ".das-tp h2"), (await all(p, ".das-tp .figs dt")).map((x) => x.toLowerCase()), (await all(p, ".das-tp .figs dd"))[0]], ["Dibuka Rabu pukul 18:00", ["hari", "jam", "menit", "detik"], "1"]);
    expect("Buka TP, and the semester with scores that were sent", [await p.getAttribute(".das-tp .btn", "href"), await all(p, ".das-tpsem li")], ["/modules/4?step=tp", ["Modul 1 63", "Modul 2 0", "Modul 3 95", "Modul 4 Rabu pukul 18:00"]]); await close();
    clock("18:01", "02"); await buka(); expect("open, not sent", [await txt(p, ".das-tp h2"), await txt(p, ".das-tp .badge"), (await all(p, ".das-tp .figs dd"))[0]], ["Kumpulkan sebelum Sabtu pukul 18:00", "Belum Kumpul", "2"]);
    sql("insert into tp_kiriman (semester,modul,nim,berkas,dikirim_pada,diambil_pada,sinkron_pada,sumber) select semester,4,nim,berkas,'2026-12-02 18:00:30+07','2026-12-02 18:00:30+07','2026-12-02 18:00:30+07',sumber from tp_kiriman where nim='999100000001' and modul=3");
    await p.reload(); await p.waitForSelector(".das-tp"); expect("sent: the receipt", [await txt(p, ".das-tp h2"), (await txt(p, ".das-tp .das-resi")).startsWith("Diterima Rabu, 2 Desember 2026 · 18:00")], ["Berkasmu sudah diterima", true]); await close();
    clock("12:00", "06"); await buka(); expect("closed yesterday: no countdown", [await txt(p, ".das-tp h2"), await n(p, ".das-tp .figs")], ["Pengumpulan sudah ditutup", 0]); await close();
    sql("delete from pengaturan where kunci='tp_jendela'"); clock("12:01", "06"); await buka(); expect("no window: no card", await n(p, ".das-tp"), 0); await close();
    mulai(); await buka("praktikan"); expect("in a session one row, the semester folded", [await n(p, ".das-tp"), await txt(p, ".das-tprow b"), await p.getAttribute(".das-tprow .btn", "href"), await n(p, ".das-tprow details[open]")], [0, "Dibuka Rabu pukul 18:00", "/modules/4?step=tp", 0]);
    await click(p, ".das-tprow summary"); expect("unfolded", [await n(p, ".das-tprow details[open]"), await n(p, ".das-tpsem li")], [1, 4]); await close();
  },

  /** Outside a session: what comes next, what just ended, or a wait. */
  async luar() {
    fresh(); clock("09:20"); let p, close; ({ p, close } = await start("praktikanLihat", "/dashboard", D));
    expect("the next practicum: module, day, hour, no room", [await txt(p, ".das-nanti h2"), await all(p, ".das-nanti dd"), /P313/.test(await txt(p, ".das"))], ["Modul 4 · LoRa", ["Senin, 7 Desember 2026", "06:30"], false]); await close();
    ({ p, close } = await start("guest", "/dashboard", { ...D, before: lihat("999100000061") }));
    rig("session", "2", "2026-12-01"); expect("their session starts: the page changes by itself", await until(() => txt(p, ".das :is(.sv, .errview) h2"), "Sesimu Sedang Berjalan", 75_000), "Sesimu Sedang Berjalan"); await close();
    ({ p, close } = await start("praktikan", "/dashboard", D)); sql(`update sesi set status='selesai', selesai_pada='2026-12-01 09:25+07' where id=${sesiKini()}`); clock("09:30");
    await p.goto(`${BASE}/dashboard`); await p.waitForSelector(".das-usai", { timeout: 9000 }).catch(() => {});
    expect("ended today", [await txt(p, ".das-usai h2"), await all(p, ".das-usai .btn"), await n(p, ".das-usai .figs > div")], ["Modul 1 Tercatat di Jejakmu", ["Beri Umpan Balik", "Lihat Ringkasan Sesi"], 4]);
    expect("not scored yet", (await all(p, ".das-usai dd")).at(-1), "Menunggu"); await close();
    sql("delete from sesi_anggota where nim='999100000001'; delete from pengaturan where kunci='tp_jendela'"); clock("09:31");
    ({ p, close } = await start("praktikanLihat", "/dashboard", { ...D, before: palsu("/api/session/mine", (d) => { d.praktikum = []; }) })); expect("nothing yet", [await txt(p, ".das :is(.sv, .errview) h2"), await txt(p, ".das :is(.sv, .errview) .btn"), await wide(p)], ["Menunggu Asisten", "Baca Modul Dulu", 0]); await close();
  },

  /** Every module, every attended session, and only scores that were sent. */
  async nilai() {
    fresh(); clock("09:20"); let p, close; const buka = async (opt) => ({ p, close } = await start("praktikanLihat", "/dashboard?tab=nilai", { wait: ".ntbl", ...opt }));
    await buka(); const baris = async (i) => (await all(p, ".ntbl tbody tr"))[i];
    expect("ten columns and the way on", (await p.$$eval(".ntbl thead th", (x) => x.map((e) => e.textContent))), ["Modul", "Tugas Pendahuluan", "Tugas Awal", "Aktivitas 1", "Aktivitas 2", "Aktivitas 3", "Aktivitas 4", "Jurnal", "Laporan", "Rata rata", "Umpan balik"]);
    expect("a sent module: eight scores and the average", await p.$$eval(".ntbl tbody tr:first-child td", (x) => x.slice(0, 9).map((e) => e.innerText.trim())), sql("select string_agg(skor::text, ',' order by array_position(array['TP','TA','D1','D2','D3','D4','L1','L2'], komponen::text)) from nilai where nim='999100000001' and sesi_id=1").split(",").concat("77"));
    expect("one not attended", /^Modul 4 LoRa Belum diikuti$/.test(await baris(3)), true);
    expect("feedback asked on the newest only, sent ones say so", [await all(p, ".ntbl .btn"), (await baris(2)).includes("Beri Umpan Balik"), (await baris(1)).includes("Terkirim")], [["Beri Umpan Balik"], true, true]);
    expect("over all modules", await txt(p, ".das-rata"), "Rata rata semua modul sejauh ini 77.");
    await click(p, ".ntbl tbody tr:first-child .das-tpb"); expect("the TP by question, in a dialog", [await txt(p, `${TOP} h2`), await n(p, `${TOP} .das-soal li`) >= 5, /\/\d+$/.test((await all(p, `${TOP} .das-soal li b`))[0])], ["Nilai TP Modul 1", true, true]); await p.keyboard.press("Escape");
    await click(p, ".ntbl tbody tr:first-child .das-mod"); expect("a row opens its summary", new URL(p.url()).search.includes("view=summary&session=1"), true); await close();
    sql("delete from nilai_kirim where sesi_id=13 and kelompok_nomor=1; update sesi set modul=1 where id=7"); await sleep(1000); await buka();
    expect("not sent: no number anywhere", [(await baris(3)).includes("Menunggu nilai"), /\b81\b/.test(await txt(p, ".das")), await txt(p, ".trail li:nth-child(3) .small")], [true, false, "Menunggu nilai"]);
    expect("a module attended twice: both rows, oldest first", [(await baris(0)).includes("2 November 2026"), (await baris(1)).includes("16 November 2026"), /^Modul 2 WebSocket Belum diikuti$/.test(await baris(2))], [true, true, true]); await close();
    await buka({ w: 390, h: 844 }); expect("390: a card per row, nothing sticks out", [await wide(p), await p.$eval(".ntbl tbody tr", (e) => getComputedStyle(e).display), await n(p, ".ntbl thead th")], [0, "grid", 0]); await close();
  },

  /** Their own calendar. */
  async kalender() {
    fresh(); sql("insert into tp_perpanjang (semester,modul,nim,sampai,oleh) values ('2026-ganjil',4,'999100000001','2026-12-06 20:00+07','999000000001'); update jadwal set libur_tanggal='2026-12-07' where hari=1 and slot=1"); clock("09:20");
    const { p, close } = await start("praktikanLihat", "/dashboard?tab=kal", { wait: ".kd" }); const hari = (x) => click(p, `.kd[aria-label^="${x}"]`), rinci = () => all(p, ".kal__side > div:first-child li");
    expect("their own practicum is in the legend", [await all(p, ".kal__leg span"), await txt(p, ".das .prsub")], [["Minggu modul", "Jendela TP", "Praktikummu"], "Jendela TP, minggu modul, dan hari praktikummu."]);
    await hari("Senin, 7 Desember"); expect("the day, the hour, and the slot being off", (await rinci()).find((x) => x.startsWith("Praktikum Modul 4")), "Praktikum Modul 4 Senin, 7 Desember 2026 · 06:30 (slotmu libur hari itu, tunggu kabar dari Asisten)");
    await hari("Minggu, 6 Desember"); expect("the extension moved the close", (await rinci()).find((x) => x.startsWith("TP Modul 4")), /ditutup Minggu, 6 Desember 2026 · 20:00 \(diperpanjang untukmu\)$/);
    expect("no stick out", await wide(p), 0); await close();
  },

  /** A session's summary: from the trail, a row or its address, and by itself when it ends. */
  async ringkasan() {
    fresh(); clock("09:20"); let p, close; ({ p, close } = await start("praktikanLihat", "/dashboard", D));
    await click(p, ".trail li:nth-child(1) button"); await until(() => n(p, ".das-sum")); expect("from the trail", [new URL(p.url()).search, await txt(p, ".das h1"), await n(p, ".das-skor > div"), await txt(p, ".das-rata10 b")], ["?view=summary&session=1", "Modul 1 · Bluetooth Low Energy", 8, "77"]);
    expect("figures, log and captures", [(await all(p, ".das-sum .das-figs dt")).length, await n(p, ".das-sum .das-log"), await n(p, ".das-data")], [3, 1, 1]);
    expect("the sketch: a button, or when it comes", (await all(p, ".das .ph .btn")).includes("Unduh Sketsa") !== (await n(p, ".das-nanti-unduh")) > 0, true);
    await click(p, ".das .btn", { hasText: "Kembali ke Dasbor" }); expect("and back", [new URL(p.url()).search, await n(p, ".das [role=tab]")], ["", 3]);
    await p.goto(`${BASE}/dashboard?view=summary&session=2`); expect("not theirs", await until(() => txt(p, ".das :is(.sv, .errview) h2")), "Praktikum ini tidak ditemukan di riwayatmu."); await close();
    sql("delete from nilai_kirim where sesi_id=13 and kelompok_nomor=1"); await sleep(1000); ({ p, close } = await start("praktikanLihat", "/dashboard?view=summary&session=13", { wait: ".das-sum" }));
    expect("not scored yet", [await n(p, ".das-skor"), (await txt(p, ".das-sum")).includes("Nilai muncul setelah asisten selesai menilai.")], [0, true]); await close();
    mulai(); ({ p, close } = await start("praktikan", "/dashboard?tab=nilai", { wait: ".ntbl" })); const id = sesiKini();
    const a = await start("admin", "/session"); await a.p.evaluate(async (sesiId) => { const r = await fetch("/api/session", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ sesiId, aksi: "akhiri" }) }); return r.status; }, Number(id));
    if (sql(`select status from sesi where id=${id}`) !== "selesai") sql(`update sesi set status='selesai', selesai_pada='2026-12-01 09:25+07' where id=${id}`);
    expect("ended by the asisten: it opens by itself, from another tab too", [await until(() => txt(p, ".das .gbanner b"), "Sesi Sudah Diakhiri", 75_000), new URL(p.url()).searchParams.get("session")], ["Sesi Sudah Diakhiri", id]); await a.close(); await close();
  },

  /** Feedback in a dialog over the page. */
  async umpan() {
    fresh(); clock("09:20"); let p, close; ({ p, close } = await start("praktikanLihat", "/dashboard?tab=nilai", { wait: ".ntbl" }));
    await click(p, ".ntbl .btn", { hasText: "Beri Umpan Balik" }); await until(() => n(p, `${TOP} .fb-muka`)); expect("the dialog, its address, the group's asisten chosen", [await txt(p, `${TOP} h2`), new URL(p.url()).search.includes("view=feedback&session=13"), await n(p, `${TOP} .fb-siapa input:checked`)], ["Bagaimana Praktikumnya?", true, 1]);
    const kirim = `${TOP} .dlg__acts .btn--primary`; expect("what is missing stands on the button", [await txt(p, kirim), await p.isDisabled(kirim)], ["Pilih Penilaian Asisten Dulu", true]);
    await click(p, `${TOP} .fb-muka[data-b=asisten] label:nth-of-type(2)`); expect("then the lab", await txt(p, kirim), "Pilih Penilaian Lab Dulu"); await click(p, `${TOP} .fb-muka[data-b=lab] label:nth-of-type(5)`);
    await click(p, kirim); expect("a low rating needs a reason", await txt(p, `${TOP} [role=alert]`), "Nilai rendah perlu alasan: pilih salah satu pilihan cepat atau tulis komentar singkat.");
    await p.keyboard.press("Escape"); await sleep(300); expect("Esc with something filled in asks first", await txt(p, "dialog.dlg[open]:last-of-type h2") !== null && (await all(p, "dialog.dlg[open] h2")).includes("Buang umpan balik ini?"), true); await click(p, "dialog.dlg[open] .btn", { hasText: "Lanjut Mengisi" });
    await click(p, `${TOP} .chip`);
    await click(p, kirim); expect("sent: thanks", await until(() => txt(p, `${TOP} h2`), "Terima Kasih"), "Terima Kasih"); expect("stored once, for the asisten chosen", sql("select count(*) from umpan_balik where sesi_id=13 and nim='999100000001' and rating_asisten=2 and rating_lab=5"), "1");
    await dlg(p, "Tutup"); expect("the row changed, the address is clean", [await until(() => n(p, ".ntbl .btn"), 0), new URL(p.url()).search], [0, "?tab=nilai"]);
    await p.goto(`${BASE}/dashboard?view=feedback&session=13`); expect("sent already", await until(() => txt(p, `${TOP} .fb-kabar`)), "Kamu sudah mengirim umpan balik untuk praktikum ini."); await close();
    mulai(); ({ p, close } = await start("praktikan", `/dashboard?view=feedback&session=${sesiKini()}`, D)); expect("not over yet", await until(() => txt(p, `${TOP} .fb-kabar`)), "Umpan balik terbuka setelah sesi selesai."); expect("390 fits", await wide(p), 0); await close();
  },

  /** /modules for a guest, a praktikan in a session and an asisten. */
  async daftar() {
    mulai(); const M = { wait: ".mcard" }; let p, close; ({ p, close } = await start("guest", "/modules", M));
    expect("guest: the thesis, four cards, the lab without groups", [await txt(p, ".das h1"), await all(p, ".mcard h3"), await until(() => n(p, ".langit .figs > div"), 4), await n(p, ".bintang li"), await all(p, ".alur3 h3"), await wide(p)], ["Empat Modul. Satu Papan.", ["Bluetooth Low Energy", "WebSocket", "MQTT", "LoRa"], 4, 0, ["Sebelum Sesi", "Saat Sesi", "Sesudah Sesi"], 0]);
    await p.click(".mcard >> nth=1", { position: { x: 40, y: 60 } }); await until(() => /\/modules\/2$/.test(p.url()), true); expect("the whole card opens it", new URL(p.url()).pathname, "/modules/2"); await close();
    ({ p, close } = await start("praktikan", "/modules", M)); await until(() => n(p, ".bintang li")); const g = Number(sql(`select kelompok_nomor from sesi_anggota where nim='999100000061' and sesi_id=${sesiKini()}`));
    expect("in a session: stars, mine marked, all four still there", [await n(p, ".bintang li") >= 4, await all(p, ".bintang li[data-me] b"), /0\/12 benar$/.test((await all(p, ".bintang li"))[0]), await n(p, ".mcard")], [true, [`Kelompok ${g}`], true, 4]);
    expect("today's module, and the done ones", [(await all(p, ".mcard .badge")).slice(0, 2), await n(p, ".mcard .switch")], [["Sedang Berjalan", "Selesai"], 0]); await close();
    const palsu = (ubah) => async (p) => { await p.route("**/api/session/now*", async (r) => { const res = await r.fetch(), d = await res.json(); if (ubah === 2 && d.sesi) { d.sesi.kelompokDari = 5; } await r.fulfill({ response: res, json: d }); }); await p.route("**/api/session/lab*", async (r) => { const res = await r.fetch(), d = await res.json(); d.sesi.dari = ubah === 2 ? 5 : 0; d.sesi.bintang = Array.from({ length: ubah === 2 ? 5 : 10 }, (_, i) => ({ nomor: i + (ubah === 2 ? 6 : 1), terisi: 12, benar: i })); await r.fulfill({ response: res, json: d }); }); };
    ({ p, close } = await start("praktikan", "/modules", { ...M, before: palsu(1) })); await until(() => n(p, ".bintang li"), 10); expect("ten groups in two rows", [await n(p, ".bintang li"), await p.$$eval(".bintang li", (x) => new Set(x.map((e) => Math.round(e.getBoundingClientRect().top))).size), await wide(p)], [10, 2, 0]); await close();
    ({ p, close } = await start("praktikan", "/modules", { ...M, before: palsu(2) })); expect("the second of two parallel sessions counts from 1", await until(() => all(p, ".bintang b"), [1, 2, 3, 4, 5].map((x) => `Kelompok ${x}`)), [1, 2, 3, 4, 5].map((x) => `Kelompok ${x}`)); await close();
    ({ p, close } = await start("praktikan", "/modules", { ...M, w: 390, h: 844 })); await until(() => n(p, ".mcard .badge")); expect("390: today's module first, nothing sticks out", [await txt(p, ".mcard .badge"), await wide(p)], ["Sedang Berjalan", 0]); await close();
    ({ p, close } = await start("asisten", "/modules", M)); await until(() => n(p, ".mcard .badge")); expect("an asisten without the right: only the state", [await txt(p, ".das h1"), await n(p, ".switch"), await n(p, ".langit"), (await all(p, ".mcard .badge")).every((x) => ["Terbuka", "Terkunci", "Sedang Berjalan"].includes(x))], ["Empat Modul Praktikum", 0, 0, true]); await close();
    ({ p, close } = await start("admin", "/modules", M)); await until(() => n(p, ".switch"), 4); const satu = ".mgrid > li:nth-child(4) .switch input", awal = await p.isChecked(satu);
    await click(p, satu); expect("with it: the switch saves, and can be undone", [await toast(p, awal ? "Modul 4 ditutup." : "Modul 4 dibuka untuk praktikan."), await p.isChecked(satu)], [awal ? "Modul 4 ditutup." : "Modul 4 dibuka untuk praktikan.", !awal]);
    await click(p, ".toast button", { hasText: "Urungkan" }); expect("undone", await until(() => p.isChecked(satu), awal), awal); await close();
  },

  /** The first-visit coach marks: what they point at, and that they show once. */
  async pandu() {
    mulai(); const { p, close } = await start("praktikan", "/dashboard", { wait: ".das h1" }); const T = ".coach [role=dialog], .coach__card, [role=dialog]";
    await until(() => n(p, T)); expect("step 1 names the next-step card", (await txt(p, T))?.includes("Langkah Berikutnya"), true);
    await click(p, `:is(${T}) button`, { hasText: "Lanjut" }); expect("step 2 is another one", (await until(() => txt(p, T)))?.includes("2/2"), true);
    await click(p, `:is(${T}) button`, { hasNotText: "Lewati" }); await until(async () => !(await n(p, T)), true); await p.reload(); await p.waitForSelector(".das-next"); await sleep(1500);
    expect("seen once, never again", await n(p, T), 0); await click(p, ".tabs [role=tab]", { hasText: "Nilaiku" }); expect("nothing covers the page", await until(() => n(p, ".ntbl"), 1), 1); await close();
  },

  /** The final review's states, outside a session (answers changed on the way). */
  async tinjau() {
    fresh(); clock("09:20"); let p, close; const buka = async (path, before, o = {}) => ({ p, close } = await start("praktikanLihat", path, { ...D, before, ...o }));
    await buka("/dashboard?tab=nilai", palsu("/api/session/mine", (d) => { d.praktikum.find((x) => x.sesiId === 13).status = "berjalan"; })); await until(() => n(p, ".ntbl"));
    expect("scores sent while the session runs show", (await all(p, ".ntbl tbody tr:nth-child(3) td")).slice(0, 2), ["95", "65"]); await close();
    await buka("/dashboard?tab=nilai", palsu("/api/session/mine", null)); expect("a failed history says so, never 'not attended'", [await until(() => txt(p, ".das-panel :is(.sv, .errview) h2")), await n(p, ".ntbl"), await n(p, ".trail"), await txt(p, ".das-panel :is(.sv, .errview) .btn")], ["Dasbor gagal dimuat", 0, 0, "Coba Lagi"]); await close();
    await buka("/dashboard", semua(palsu("/api/tp/kalender", (d) => ({ ...d, acara: [] })), palsu("/api/tp/saya", (d) => ({ ...d, modul: d.modul.map((m) => ({ ...m, jendela: null, keadaan: null })) })), palsu("/api/session/results", (d) => { d.sesi.tanggal = "2026-11-30"; }))); expect("after the last practicum: the scores, not 'waiting'", [await until(() => n(p, ".ntbl"), 1), await n(p, ".das-panel .sv")], [1, 0]); await close();
    const usai = (d) => { d.sesi.tanggal = "2026-12-01"; d.sesi.modul = 1; };
    await buka("/dashboard", semua(palsu("/api/session/results", usai), palsu("/api/tp/kalender", (d) => ({ ...d, acara: [{ jenis: "praktikum", modul: 2, dari: "2026-12-01", sampai: "2026-12-01", jam: "15:30" }, ...d.acara] })))); await until(() => n(p, ".das-nanti")); expect("a makeup in the morning keeps today's own practicum", [await n(p, ".das-usai"), await txt(p, ".das-nanti h2")], [1, "Modul 2 · WebSocket"]); await close();
    const klp = (d) => { d.sesi.kelompokDari = 5; d.kelompok.nomor = 7; };
    await buka("/dashboard?view=summary&session=1", semua(palsu("/api/session/results", klp))); await until(() => n(p, ".das-sum")); expect("an ended parallel session keeps its own group numbers", (await txt(p, ".das .ph .eyebrow")).includes("Kelompok 2"), true); await click(p, ".das .btn", { hasText: "Kembali ke Dasbor" }); expect("in the head too", await until(() => txt(p, ".das .ph .eyebrow")), "Kelompok 2 · Lyra");
    expect("the server says where the numbers start", (await (await p.context().request.get(`${BASE}/api/session/results?sesiId=1`)).json()).sesi.kelompokDari, 0); await close();
    await buka("/dashboard?view=summary&session=1", semua(palsu("/api/session/results", (d) => { d.linimasa.push({ pada: d.linimasa[0].pada, jenis: "tangkap" }); d.tangkapan = 1; }), palsu("/api/session/jurnal", (d) => ({ ...d, jurnal: [] })))); expect("captures that exist but are shut say when they open", await until(async () => /terbuka lagi/.test((await txt(p, ".das-data")) ?? ""), true), true); await close();
    await buka("/dashboard?view=summary&session=1", palsu("/api/session/results?sesiId", null), { wait: ".das :is(.sv, .errview)" }); expect("a summary that fails has a way back", await all(p, ".das :is(.sv, .errview) .btn"), ["Kembali ke Dasbor", "Coba Lagi"]); await close();
    await buka("/dashboard?tab=nilai", null, { w: 390, h: 844 }); await until(() => n(p, ".ntbl")); expect("390: Terkirim says what was sent", await p.$eval(".ntbl tbody tr:nth-child(2) td:last-child", (e) => getComputedStyle(e, "::before").content), '"Umpan balik"'); await close();
  },

  /** And around a session: the projector, typed feedback and Back. */
  async tinjau2() {
    fresh(); clock("09:20"); let p, close;
    ({ p, close } = await start("admin", "/dashboard?proyektor=1", { ...D, before: palsu("/api/session/results", () => ({ ok: true, sesi: { id: 1, modul: 1, status: "selesai", kelas: "reguler", tanggal: "2026-12-01", selesaiPada: null }, kelompok: { nomor: 1, anggota: [] }, sudahUmpanBalik: false })) })); await sleep(700);
    expect("the projector offers nothing personal after a session", [await n(p, ".das-usai"), (await all(p, ".das .btn")).includes("Beri Umpan Balik")], [0, false]);
    await p.goto(`${BASE}/modules?proyektor=1`); await until(() => n(p, ".mcard")); await sleep(900); expect("nor a Selesai the class never earned", (await all(p, ".mcard .badge")).includes("Selesai"), false); await close();
    ({ p, close } = await start("asisten", "/modules", { wait: ".mcard" })); expect("an asisten's cards are headings under the title", await n(p, ".mcard h2"), 4); await close();
    ({ p, close } = await start("praktikanLihat", "/dashboard?tab=nilai", { wait: ".ntbl" })); p.on("dialog", (x) => void x.dismiss().catch(() => {}));
    await click(p, ".ntbl .btn", { hasText: "Beri Umpan Balik" }); await until(() => n(p, `${TOP} .fb-muka`)); await p.fill(`${TOP} textarea >> nth=0`, "sudah diketik"); await p.evaluate(() => history.back()); await sleep(1200);
    expect("Back keeps what was typed", await p.inputValue("dialog.dlg[open] textarea >> nth=0").catch(() => null), "sudah diketik"); await close();
    mulai(); ({ p, close } = await start("praktikan", "/modules", { wait: ".bintang li", before: palsu("/api/session/now", (d) => { if (d.sesi) d.sesi.modul = 3; }) })); expect("today's module comes first, for the keyboard too", await until(() => txt(p, ".mcard .eyebrow"), "MODUL 3"), "MODUL 3"); await close();
    clock("11:38"); ({ p, close } = await start("praktikan", "/dashboard", D)); expect("the warning counts down", await until(() => txt(p, ".das .gbanner--warn b")), "12 menit lagi."); await close();
    ({ p, close } = await start("guest", "/dashboard", { ...D, before: lihat("999100000061") })); expect("not joined yet: the TP is still there", await until(() => n(p, ".das-tprow"), 1), 1); await close();
  },
});
