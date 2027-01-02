// Page 09, Beranda: the lab's page for a guest, and the top each signed-in viewer gets.
// Usage (from rig/e2e, own instance): RIG_INSTANCE=N node slices/v2-build/beranda.mjs [scenario ...]
import { all, click, clock, expect, fresh, n, rig, run, sleep, sql, start, txt, until, wide } from "./kit.mjs";
const K = "dialog.dlg[open]", TOP = "dialog.dlg--foto[open]", SIAP = { wait: ".divs9" };
const di = async (p) => { const u = new URL(p.url()); return u.pathname + u.search; };
const kepala = (p) => all(p, "main h2");
const buka = (p, path = "/") => p.goto(new URL(path, p.url()).href).then(() => p.waitForSelector(".divs9")).then(() => sleep(800));
const sesi = async () => { fresh(); clock("09:16"); rig("session", "2", "2026-12-01"); await sleep(6500); };
const juara = (k) => sql(`insert into profil_acara (jenis,judul,tempat,ringkasan,tanggal) select 'prestasi', jsonb_build_object('id','Lomba '||i,'en','Contest '||i), '{"id":"Bandung","en":"Bandung"}', '{"id":"Juara","en":"Won"}', date '2026-01-01'+i from generate_series(1,${k}) i`);
/** Changes an answer on its way to the page, or holds it back `tunda` ms. */
const ubahIsi = (q, url, f, tunda = 0) => q.route(url, async (r) => { const x = await r.fetch(), d = await x.json(); f(d); if (tunda) await sleep(tunda); await r.fulfill({ response: x, json: d }); });
const aku = ".band9:not(.band9--end)";
const BLOK = ["IoT Runtime and Integration System", "Empat Modul Praktikum", "Setiap Garis Punya Makna", "Enam Divisi, Satu Lab", "Foto Bersama", "Acara IRIS"];

await run({
  async tamu() {
    fresh(); clock("20:00"); const { p, close } = await start("guest", "/", SIAP);
    expect("the hero", [await txt(p, "h1"), await all(p, ".hero9 .btn"), await all(p, ".hero9 dt"), await until(() => all(p, ".hero9 dd"), ["20", "6", "4", "3"]), await wide(p)], ["Laboratorium IRIS", ["Praktikum", "Lihat Modul"], ["Asisten Aktif", "Divisi", "Modul Praktikum", "Acara Terlaksana"], ["20", "6", "4", "3"], 0]);
    expect("words left, logo right, both in the first screen", await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const t = r(".hero9 h1"), g = r(".hero9 img"); return [t.left < g.left, g.top > 0 && g.bottom < innerHeight, r(".hero9 dl").bottom < innerHeight]; }), [true, true, true]);
    expect("the sections, in the drawn order", await kepala(p), [...BLOK, "Mulai praktikum"]);
    expect("the page fills the wide column", await p.evaluate(() => { const w = document.querySelector(".v2 > .wrap"), s = getComputedStyle(w), r = document.querySelector(".divs9").getBoundingClientRect(); return Math.abs(r.width - (w.clientWidth - parseFloat(s.paddingLeft) * 2)) < 2 && r.width > 1450; }), true);
    expect("four modules, each its own link", await p.$$eval(".mcard a", (x) => x.map((e) => e.getAttribute("href"))), ["/modules/1", "/modules/2", "/modules/3", "/modules/4"]);
    const nyala = () => p.$$eval(".logo9__pin", (x) => x.map((e) => e.hasAttribute("data-on")));
    expect("the logo's parts", [await all(p, ".logo9__parts b"), await nyala()], [["Awan", "Wi-Fi", "Warna", "Huruf IRIS"], [true, false, false, false]]); await click(p, ".logo9__parts button", { hasText: "Huruf IRIS" }); expect("picking one lights its pin", [await nyala(), await txt(p, ".logo9__parts [aria-pressed=true] b")], [[false, false, false, true], "Huruf IRIS"]);
    expect("the Inti and six divisions", [await n(p, ".div9"), await all(p, ".div9__code"), (await txt(p, ".div9")).includes("4 Asisten")], [7, ["Inti", "ASO", "ARD", "ADS", "ADC", "AER", "ARM"], true]);
    expect("no way in for editors, no empty blocks", [await n(p, "main a[href*='lab-profile']"), (await txt(p, "main")).includes("Prestasi IRIS")], [0, false]);
    expect("nothing of the lab's session is shown to a guest", await n(p, ".langit"), 0);
    expect("the last band", [await txt(p, ".band9--end p"), await all(p, ".band9--end .btn")], ["Masuk buat ikut sesi praktikum, atau lihat dulu modul-modulnya.", ["Lihat Modul", "Praktikum"]]);
    await p.screenshot({ path: "../../.rig/shots/audit/v2-build/beranda-tamu.png", fullPage: true });
    await click(p, ".hero9 .btn", { hasText: "Praktikum" }); expect("Praktikum signs in", (await until(() => di(p).then((x) => x.startsWith("/login") && x))) !== false, true); await close();
    sql(`insert into profil_acara (jenis,judul,tempat,ringkasan,tanggal) values ('workshop','{"id":"Workshop LoRa","en":"LoRa Workshop"}','{"id":"P313","en":"P313"}','{"id":"x","en":"x"}','2027-01-16')`);
    const en = await start("guest", "/en/", { ...SIAP, w: 390, h: 844 }); expect("in English on a phone, and the event that is coming", [await txt(en.p, "h1"), await wide(en.p), await txt(en.p, ".band9--end p"), (await all(en.p, ".hero9 dd"))[3]], ["The IRIS Laboratory", 0, "Next event: LoRa Workshop, Saturday, 16 January 2027.", "3"]); await en.close();
  },

  async profil() {
    fresh(); clock("20:00"); juara(5); const { p, close } = await start("guest", "/", SIAP);
    await click(p, ".div9", { hasText: "Academic Standard Operations" }); expect("a division: what it does and who is in it", [await txt(p, `${K} h2`), (await txt(p, K)).includes(sql("select deskripsi->>'id' from profil_divisi where divisi='ASO'")), (await n(p, `${K} .ppl9 li`)) >= 4], ["Academic Standard Operations", true, true]);
    const orang = p.locator(`${K} .ppl9 button`).first(), nama = await orang.locator("b").innerText(); await orang.click(); await sleep(500);
    expect("a person's photo, large", [await n(p, K), await until(() => txt(p, `${TOP} figcaption b`), nama), await p.$eval(`${TOP} figure img`, (e) => e.getBoundingClientRect().height > 500)], [2, nama, true]);
    const ke = await txt(p, `${TOP} .foto9__n`); await p.keyboard.press("ArrowRight"); expect("the arrows turn it", (await until(() => txt(p, `${TOP} .foto9__n`).then((x) => x !== ke && x))) !== false, true);
    await p.keyboard.press("Escape"); await sleep(500); expect("Esc closes the photo only, back on the person", [await n(p, K), await p.evaluate(() => document.activeElement?.querySelector("b")?.innerText)], [1, nama]); await p.keyboard.press("Escape"); await sleep(400); expect("then the division", [await n(p, K), await p.evaluate(() => document.activeElement?.classList.contains("div9"))], [0, true]);
    expect("the years of the lab", [await all(p, ".bersama9 .seg button"), await txt(p, ".bersama9 .seg [aria-pressed=true]")], [["2025/2026", "2024/2025", "2023/2024", "2022/2023"], "2025/2026"]); await click(p, ".bersama9 .seg button", { hasText: "2023/2024" }); await click(p, ".bersama9__foto"); expect("its photo, large", await until(() => txt(p, `${TOP} figcaption`).then((x) => x?.includes("2023/2024")), true), true); await p.keyboard.press("Escape"); await sleep(400);
    const lomba = "section[aria-labelledby=ber-prestasi]"; expect("the newest three first", await all(p, `${lomba} .pr9 b`), ["Lomba 5", "Lomba 4", "Lomba 3"]); await click(p, `${lomba} .pager button`, { hasText: "2" }); expect("the rest on page two", await all(p, `${lomba} .pr9 b`), ["Lomba 2", "Lomba 1"]);
    const acara = "section[aria-labelledby=ber-acara]"; expect("the events, newest first, each with its kind", [await all(p, `${acara} .pr9 b`), await all(p, `${acara} .pr9 .badge`)], [["Open Recruitment Asisten", "Workshop BLE untuk Pemula", "Training of Trainers Asisten Baru"], ["Rekruitasi", "Workshop", "Training of Trainers"]]);
    await click(p, `${acara} .pr9`, { hasText: "Workshop BLE" }); expect("an event: when, where, its photos", [await txt(p, `${TOP} h2`), (await txt(p, `${TOP} .dlg__head .small`)).includes("Sabtu, 12 September 2026"), await n(p, `${TOP} .foto9__strip button`), await txt(p, `${TOP} .foto9__n`)], ["Workshop BLE untuk Pemula", true, 4, "1 dari 4"]);
    await click(p, `${TOP} .foto9__strip button:nth-child(3)`); expect("a thumbnail picks", [await txt(p, `${TOP} .foto9__n`), await n(p, `${TOP} [aria-current=true]`)], ["3 dari 4", 1]); await p.screenshot({ path: "../../.rig/shots/audit/v2-build/beranda-album.png" }); await close();
    const hp = await start("guest", "/", { ...SIAP, w: 390, h: 844 }); await click(hp.p, ".div9", { hasText: "Pengurus Inti" }); await click(hp.p, `${K} .ppl9 button`); await sleep(400); expect("the photo fits a phone", await hp.p.$eval(TOP, (e) => { const r = e.getBoundingClientRect(), g = e.querySelector("figure img").getBoundingClientRect(); return [r.width <= innerWidth, g.left >= 0 && g.right <= innerWidth, e.scrollWidth <= e.clientWidth]; }), [true, true, true]); await hp.close();
  },

  /** The profile does not answer. */
  async gagal() {
    fresh(); clock("20:00"); let putus = true; const { p, close } = await start("guest", "/", { wait: ".hero9", before: (q) => q.route("**/api/profil/baca*", (r) => (putus ? r.abort() : r.continue())) });
    expect("what needs no answer stands, the rest says so", [await kepala(p), await n(p, ".mcard"), await until(() => txt(p, ":is(.sv, .errview) .btn"), "Coba Lagi"), await all(p, ".hero9 dt")], [[...BLOK.slice(0, 3), "Profil Lab Belum Bisa Dimuat", "Mulai praktikum"], 4, "Coba Lagi", ["Divisi", "Modul Praktikum"]]);
    putus = false; await click(p, ":is(.sv, .errview) .btn"); expect("a retry brings it", await until(() => n(p, ".div9"), 7), 7); await close();
    fresh(); sql("delete from profil_acara"); sql("delete from profil_foto_bersama"); const k = await start("guest", "/", SIAP); expect("empty parts are left out for a guest", [await kepala(k.p), await n(k.p, ".hero9 dt")], [[...BLOK.slice(0, 4), "Mulai praktikum"], 3]); await k.close();
    const e = await start("admin", "/", SIAP); const ubah = () => e.p.$$eval("main a[href*='lab-profile']", (x) => x.map((a) => `${a.innerText.trim()} ${a.getAttribute("href")}`));
    expect("an editor sees where to add", await ubah(), ["Ubah /lab-profile?tab=divisi", "Tambah Foto /lab-profile?tab=bersama", "Tambah Edisi /lab-profile?tab=acara", "Tambah Prestasi /lab-profile?tab=acara&jenis=prestasi"]);
    sql(`insert into profil_foto_bersama (tahun,foto_url,foto_kecil_url,keterangan) values ('2026/2027','/profil/tentang-jaket.webp','/profil/tentang-jaket-640.webp','{"id":"Baru","en":"New"}')`); juara(1); await buka(e.p, `/?v=${Date.now()}`); await e.p.evaluate(() => fetch(`/api/profil/baca?v=${Date.now()}`)); expect("and where to change", (await ubah()).filter((x) => x.startsWith("Ubah")).length >= 1, true); await e.close();
  },

  /** What an editor finds on the page as it is. */
  async editor() {
    fresh(); clock("20:00"); const { p, close } = await start("admin", "/", SIAP);
    expect("a new edition of each kind", await p.$$eval("section[aria-labelledby=ber-acara] a", (x) => x.map((a) => `${a.innerText.trim()} ${a.getAttribute("href")}`)), ["Ubah /lab-profile?tab=acara", "Workshop /lab-profile?tab=acara&jenis=workshop", "Training of Trainers /lab-profile?tab=acara&jenis=tot", "Rekruitasi /lab-profile?tab=acara&jenis=rekrutasi"]);
    expect("each event says how many photos it has", (await all(p, "section[aria-labelledby=ber-acara] .pr9 .small")).every((x) => /\d+ foto$/.test(x)), true); expect("the page still fits", await wide(p), 0); await close();
  },

  /** No session runs. */
  async praktikan() {
    fresh(); clock("20:00"); const { p, close } = await start("praktikanLihat", "/", SIAP);
    expect("the hero leads on, the band greets", [await all(p, ".hero9 .btn"), await until(() => txt(p, "#ber-aku"), "Halo, Aldi"), (await txt(p, ".band9 p")).startsWith("Sesimu belum berjalan."), (await until(() => txt(p, ".band9 p.small"))).startsWith("Kelompok ")], [["Ke Dasbor", "Lihat Modul"], "Halo, Aldi", true, true]);
    expect("the four modules as a trail", [await until(() => n(p, ".band9 .trail li"), 4), await wide(p)], [4, 0]); expect("the lab is quiet", (await txt(p, ".langit")).includes("Sepi"), true); expect("both ways on at the end", await all(p, ".band9--end .btn"), ["Lihat Modul", "Ke Dasbor"]);
    await p.screenshot({ path: "../../.rig/shots/audit/v2-build/beranda-praktikan.png" }); await click(p, ".trail [data-st=done] button"); expect("a done one opens its module", (await until(() => di(p).then((x) => /^\/modules\/\d/.test(x) && x))) !== false, true); await close();
    const hp = await start("praktikanLihat", "/", { ...SIAP, w: 390, h: 844 }); expect("390: nothing sticks out", await wide(hp.p), 0); await hp.close();
    const pelan = await start("praktikanLihat", "/", { ...SIAP, before: (q) => ubahIsi(q, "**/api/session/now*", () => {}, 4000) }); expect("not yet known: no sentence about a session", [await n(pelan.p, ".band9--tunggu"), (await txt(pelan.p, "main")).includes("Sesimu belum berjalan")], [1, false]); expect("then it is known", (await until(() => txt(pelan.p, `${aku} p`).then((x) => x?.startsWith("Sesimu belum berjalan")))) || (await sleep(3000), (await txt(pelan.p, `${aku} p`)).startsWith("Sesimu belum berjalan")), true); await pelan.close();
    const putus = await start("praktikanLihat", "/", { ...SIAP, before: (q) => q.route("**/api/session/now*", (r) => r.abort()) }); expect("never known: the greeting and the modules, no claim", [await until(() => txt(putus.p, "#ber-aku"), "Halo, Aldi"), (await txt(putus.p, "main")).includes("Sesimu belum berjalan"), await until(() => n(putus.p, ".band9 .trail li"), 4)], ["Halo, Aldi", false, 4]); await putus.close();
  },

  async sesi() {
    await sesi(); const { p, close } = await start("praktikan", "/", SIAP); const kalimat = () => all(p, ".band9:not(.band9--end) p");
    expect("which session, whose group, which asisten", /^Modul 1 · Bluetooth Low Energy sedang berjalan untuk Kelompok 1 · Vela\. Asisten: .+ \([A-Z]{3}\)\.$/.test(await until(() => kalimat().then((x) => x[0]?.includes("Asisten:") && x[0]))), true); expect("how far they are", /^\d+\/\d+ blank kode benar\.$/.test((await kalimat())[1]), true);
    expect("two ways in", await p.$$eval(".band9:not(.band9--end) .btn", (x) => x.map((e) => [e.innerText, e.getAttribute("href")])), [["Masuk ke Praktikum", "/modules/1"], ["Ke Dasbor", "/dashboard"]]); expect("their star", await until(() => all(p, ".bintang li[data-me] b"), ["Kelompok 1"]), ["Kelompok 1"]);
    await p.screenshot({ path: "../../.rig/shots/audit/v2-build/beranda-sesi.png" }); await close();
    const jauh = await start("praktikan", "/", { ...SIAP, before: async (q) => { await ubahIsi(q, "**/api/session/now*", (d) => { d.sesi.kelompokDari = 10; }); await ubahIsi(q, "**/api/session/results*", (d) => { d.kelompok = { ...d.kelompok, nomor: 11 }; }); } });
    expect("group 11 of a parallel session is Kelompok 1", [await until(() => all(jauh.p, ".band9:not(.band9--end) p").then((x) => x[0]?.includes("untuk Kelompok 1 · Vela.")), true), await jauh.p.$eval(".band9:not(.band9--end)", (e) => e.style.getPropertyValue("--g"))], [true, "var(--group-1)"]); await jauh.close();
    const langit = (d) => { d.sesi.dari = 10; d.sesi.bintang.forEach((g) => { g.nomor += 10; }); if (d.pegang) d.pegang = [11]; };
    const bintang = (q) => q.$$eval(".bintang li:first-child", (x) => x.map((e) => [e.querySelector("b").innerText, e.querySelector(".small").innerText, e.style.getPropertyValue("--g")])[0]);
    for (const url of ["/", "/modules"]) { const l = await start("praktikan", url, { wait: ".langit", before: async (q) => { await ubahIsi(q, "**/api/session/now*", (d) => { d.sesi.kelompokDari = 10; }, url === "/" ? 5000 : 0); await ubahIsi(q, "**/api/session/lab*", langit); } }); expect(`the sky counts from 1 before the session is known (${url})`, await until(() => bintang(l.p).then((x) => x?.slice(0, 1)), ["Kelompok 1"]).then(() => bintang(l.p)), ["Kelompok 1", "Vela", "var(--group-1)"]); await l.close(); }
    const luar = (q) => ubahIsi(q, "**/api/session/now*", (d) => { d.sesi.milikSaya = false; d.sesi.bisaIkut = true; });
    const lain = await start("praktikan", "/", { ...SIAP, before: luar }); expect("their session runs, not joined yet: the way in, no star of theirs", [await until(() => txt(lain.p, `${aku} h2`), "Sesimu Sedang Berjalan"), await all(lain.p, `${aku} .btn`), await n(lain.p, ".bintang li"), await n(lain.p, ".bintang li[data-me]")], ["Sesimu Sedang Berjalan", ["Ikut Praktikum"], 5, 0]); await lain.close();
    const lm = await start("praktikan", "/modules", { wait: ".bintang", before: luar }); expect("nor on the module list", await n(lm.p, ".bintang li[data-me]"), 0); await lm.close();
    const pro = await start("admin", "/?proyektor=1", SIAP); expect("the projector greets the group, and nothing of the asisten shows", [await until(() => txt(pro.p, "#ber-aku"), "Halo, Vela"), await n(pro.p, ".kday"), await n(pro.p, "main a[href*='lab-profile']"), await n(pro.p, ".trail"), await until(() => txt(pro.p, "main .band9").then((x) => /blank kode/.test(x ?? "")), true), (await txt(pro.p, "main .band9")).includes("Asisten:")], ["Halo, Vela", 0, 0, 0, true, false]); await pro.close();
    const as = await start("adsHadir", "/", SIAP); expect("an asisten: the session and what they hold", [await until(() => txt(as.p, "#ber-aku"), "Modul 1 · Bluetooth Low Energy"), /^Kamu (memegang Kelompok|tidak memegang)/.test((await all(as.p, ".band9 p"))[1]), await all(as.p, ".ph .btn--primary"), await txt(as.p, ".kslot[data-slot='2'] .badge")], ["Modul 1 · Bluetooth Low Energy", true, ["Buka Papan"], "Berjalan"]); expect("and how long it still runs", (await all(as.p, `${aku} .tag`)).some((x) => /^sisa \d+ menit$/.test(x)), true); await as.p.screenshot({ path: "../../.rig/shots/audit/v2-build/beranda-asisten-sesi.png" }); await as.close();
    const par = await start("adsHadir", "/", { wait: ".bintang", before: (q) => ubahIsi(q, "**/api/session/lab*", langit) }); expect("what they hold in a parallel session, from 1", await until(() => all(par.p, `${aku} p`).then((x) => x.some((y) => y.startsWith("Kamu memegang Kelompok 1."))), true), true); await par.close();
    fresh(); rig("session", "1", "2026-12-01"); await sleep(6500); const nanti = await start("adsHadir", "/", { wait: ".kday" }); expect("while a session runs: my slot after it, today", (await until(() => all(nanti.p, `${aku} p`).then((x) => x.find((y) => y.includes("Slotmu berikutnya")))))?.endsWith("Slotmu berikutnya: Selasa · 09:30."), true); await nanti.close();
  },

  async asisten() {
    fresh(); clock("08:00"); let { p, close } = await start("adsHadir", "/", { wait: ".kday" });
    expect("the day first: a greeting, four slots, no hero", [(await txt(p, "h1")).startsWith("Halo, "), await n(p, ".kslot"), await n(p, ".hero9"), await n(p, ".band9--end"), await wide(p)], [true, 4, 0, 0, 0]);
    expect("the next slot of theirs, with its groups", [(await txt(p, ".band9 .eyebrow")).toLowerCase(), await txt(p, "#ber-aku"), await txt(p, ".band9 .badge"), (await all(p, ".band9 .tag")).some((x) => x.startsWith("Kelompok"))], ["slotmu berikutnya", "Selasa · 09:30", "Hari ini", true]); expect("ways on", (await all(p, ".ph .btn")).slice(-2), ["Jadwal", "Buka Konsol"]);
    expect("the lab's sections follow", (await kepala(p)).slice(-6), BLOK); await p.screenshot({ path: "../../.rig/shots/audit/v2-build/beranda-asisten.png", fullPage: true }); await click(p, ".kslot"); expect("a slot opens the Konsol", await until(() => di(p), "/session"), "/session"); await close();
    clock("09:20"); ({ p, close } = await start("adsHadir", "/", { wait: ".kday" })); expect("their start window", [await until(() => txt(p, ".band9 .badge"), "Jendela Buka"), await txt(p, "#ber-aku"), /^Kesiapan \d\/\d\. Mulai dari Konsol\.$/.test((await all(p, ".band9 p")).at(-1))], ["Jendela Buka", "Slotmu bisa dimulai sekarang", true]); expect("until when", (await all(p, `${aku} .tag`)).some((x) => /^terbuka sampai \d\d:\d\d$/.test(x)), true); await close();
    ({ p, close } = await start("adsHadir", "/", { wait: ".kday", before: (q) => ubahIsi(q, "**/api/session/lab*", () => {}, 5000) })); await until(() => n(p, ".kslot"), 4); expect("the lab not known yet: no card that flips", [await n(p, "#ber-aku"), await n(p, ".band9--tunggu")], [0, 1]); await close();
    clock("20:00"); ({ p, close } = await start("adsHadir", "/", { wait: ".kday" })); expect("the evening: another day's", ["Selasa · 09:30", null].includes(await txt(p, "#ber-aku")), false); await close();
    ({ p, close } = await start("adsHadir", "/", { wait: ".kday", before: (q) => q.route("**/api/session/beranda*", async (r) => { const x = await r.fetch(), d = await x.json(); d.mingguSaya = []; d.hariIni.forEach((s) => { s.asisten = []; s.bantu = []; }); d.belumKirim = [{ sesiId: 1, modul: 1, tanggal: "2026-11-24", slot: 1, kelompok: [{ nomor: 1, id: 1 }] }]; d.perluNilai = d.belumSimpan = d.lupa = d.pjBelum = []; await r.fulfill({ response: x, json: d }); }) }));
    expect("no slot at all, and what waits", [await txt(p, "#ber-aku"), /^\d+ menunggumu$/.test(await txt(p, ".ber9__antre")), await p.getAttribute(".ber9__antre", "href")], ["Belum ada slot mengajar untukmu minggu ini.", true, "/session"]); await close();
    let putus = true; ({ p, close } = await start("adsHadir", "/", { wait: ":is(.sv, .errview)", before: (q) => q.route("**/api/session/beranda*", (r) => (putus ? r.abort() : r.continue())) })); expect("a day that does not load says so", [await txt(p, ":is(.sv, .errview) h2"), (await txt(p, "main")).includes("Belum ada slot")], ["Jadwalmu hari ini belum bisa dimuat.", false]); putus = false; await click(p, ":is(.sv, .errview) .btn"); expect("and comes back", await until(() => n(p, ".kslot"), 4), 4); await close();
    const hp = await start("adsHadir", "/", { wait: ".kday", w: 390, h: 844 }); expect("390: nothing sticks out", await wide(hp.p), 0); await hp.close();
  },

  /** Oprec shown: one door, with the viewer's own news. */
  async oprec() {
    fresh(); clock("20:00"); const kabar = (d) => (q) => q.route("**/api/recruitment/banner*", (r) => r.fulfill({ json: { ok: true, title: "Open Recruitment Asisten IRIS 2026", ...d } }));
    const lihat = async (peran, d) => { const s = await start(peran, "/", { ...SIAP, before: kabar(d) }); const x = [await until(() => txt(s.p, ".portal p").then((y) => y?.includes("·") && y)), await s.p.getAttribute(".portal .btn", "href"), await n(s.p, ".rec-bn"), await n(s.p, ".portal")]; await s.close(); return x; };
    expect("a visitor", await lihat("guest", { kind: "visitor", opens: "2026-12-01", closes: "2026-12-06", daftarOpen: true }), ["Open Recruitment Asisten IRIS 2026 · Pendaftaran tutup Minggu, 6 Desember 2026.", "/recruitment", 0, 1]);
    expect("a candidate", await lihat("praktikanLihat", { kind: "candidate", status: "revision", stage: "berkas", phase: "", next: null, envelope: false }), ["Open Recruitment Asisten IRIS 2026 · Admin meminta perbaikan berkasmu", "/recruitment?berkas=1", 0, 1]);
    expect("the Panitia", await lihat("admin", { kind: "panitia", seat: "Acara", today: [] }), ["Open Recruitment Asisten IRIS 2026 · Hari ini tidak ada acara rekrutmen.", "/recruitment/panel?bagian=ringkasan", 0, 1]);
    const s = await start("guest", "/", SIAP); expect("none while it is hidden", await n(s.p, ".portal"), 0); await s.close();
  },
});
