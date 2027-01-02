// One module's page (page 08b). Every scenario restores the rig itself.
//   RIG_INSTANCE=3 node slices/v2-build/modul.mjs [bingkai urut peran baca riwayat alat kode kode2 kunci lambat tpbelum tpbuka tptutup tpunggah tpasisten strip hunt]
import { BASE } from "../../lib.mjs";
import { all, click, clock, dlg, expect, fresh, n, rig, run, sleep, sql, start, toast, txt, until, wide } from "./kit.mjs";

const D = { wait: ".stp" }, KINI = '.stp [aria-selected="true"]';
/** Selasa slot 2 runs, Module 1. */
const mulai = () => { fresh(); rig("session", "2", "2026-12-01"); };
const sesiKini = () => sql("select max(id) from sesi where status='berjalan'");
const kartu = (p) => all(p, ".stp [role=tab] b");
const kata = (p, s) => txt(p, `#step-${s} .small`);
const st = (p, s) => p.getAttribute(`#step-${s}`, "data-st");
const kini = (p) => p.$eval(KINI, (e) => e.id.slice(5));
const q = (p, k) => new URL(p.url()).searchParams.get(k);
const buka = async (p, path) => { await p.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" }); await p.waitForSelector(".stp", { timeout: 9000 }).catch(() => {}); await sleep(900); };
/** How many items the checklist and the blanks have, and every item ticked in this browser. */
const centang = (p, m, x) => p.evaluate(([m, x]) => { localStorage.setItem(`iris-setup-m${m}`, JSON.stringify(Array.from({ length: x }, (_, i) => i))); window.dispatchEvent(new CustomEvent("iris:setup")); }, [m, x]);

/** Kode, open: the checklist ticked before the page loads. */
const siap = (p) => p.addInitScript(() => localStorage.setItem("iris-setup-m1", "[0,1,2,3]"));
const TAMPAK = ".kode7__file:not([hidden])";
const KODE = { ...D, before: siap };
const JAWAB = { central: ["BLEScan.h", "digitalRead", "INPUT", "SERVICE_UUID", "notifyCallback", "state"], peripheral: ["BLEServer.h", "notify", "state", "PROPERTY_NOTIFY", "MyCharacteristicCallbacks", "LED_PIN"] };
const isian = (p, k) => p.locator(`[data-blank="${k}"] input`).filter({ visible: true });
const isi = async (p, k, v) => { await isian(p, k).fill(v); await isian(p, k).press("Enter"); await sleep(500); };
const baris = async (p, k) => (await all(p, ".gaps button")).find((x) => x.startsWith(`(${k})`))?.replace(/^\(\d+\) Baris \d+ /, "");
const berkas = (p, nama) => click(p, ".kpick .seg button", { hasText: nama });

/** One address that fails at first: the step says so and Coba Lagi brings it back. */
const gagal = async (alamat, role, path, kataGagal) => {
  let rusak = true; const { p, close } = await start(role, path, { before: (p) => p.route(`**${alamat}`, (r) => (rusak ? r.fulfill({ status: 500, json: { ok: false } }) : r.continue())) });
  expect("it says it failed", await until(async () => (await txt(p, "#modsteps-panel :is(.sv, .errview) h2, #modsteps-panel .sv b")) ?? "", kataGagal, 15000), kataGagal);
  rusak = false; await click(p, "#modsteps-panel :is(.sv, .errview) .btn"); expect("Coba Lagi loads it", await until(() => n(p, ".mtp-jen"), 1), 1); await close();
};

/** Module 4 runs, and the hunt server's answers for it (the rig has no hunt server). */
const mulai4 = () => { mulai(); sql(`update sesi set modul=4 where id=${sesiKini()}`); };
const BURU = { ok: true, aktif: true, keadaan: "buka", pcTerhubung: true, terdaftar: true, url: "https://hunt.irisiotlab.com/m/abc", jaringan: "internet", hotspot: { ssid: "IRIS-G1", sandi: "vela-4821" }, wifi: null, kunciPapan: "a1b2c3d4", kunciEpoch: 1, kunciDiputar: 1780000000, kunciLama: false, berjalan: 0, jumlahKelompok: 5, kelompok: { nomor: 1, status: "main", heat: "panas", rank: 2, durasi: null, klaimKe: 1, anggota: [{ nama: "Aldi", aku: true, peran: "pemandu", hadir: true }, { nama: "Bella", aku: false, peran: "pengintai", hadir: true }, { nama: "Cahya", aku: false, peran: null, hadir: false }, { nama: "Dewi", aku: false, peran: null, hadir: false }] }, penghargaan: [], peristiwa: [] };
const palsu = async (p, isi) => { await p.route("**/api/session/perburuan*", (r) => r.fulfill({ json: isi() })); await p.route("**/api/_gema", (r) => r.fulfill({ headers: { "x-siaran": "buru" }, json: {} })); };
const gema = async (p) => { await p.evaluate(() => fetch("/api/_gema")); await sleep(900); };

run({
  /** The frame, as a guest: head, neighbours, three cards, the address. */
  async bingkai() {
    fresh(); const { p, close } = await start("guest", "/modules/3", D);
    expect("the head", [await txt(p, ".modv h1"), await txt(p, ".modv .ph .eyebrow"), await p.getAttribute(".modv__back", "href")], ["MQTT", "Modul 3", "/modules"]);
    expect("both neighbours are links", await p.$$eval(".modv .ph .acts a", (x) => x.map((e) => [e.innerText.trim(), e.getAttribute("href")])), [["Modul 2", "/modules/2"], ["Modul 4", "/modules/4"]]);
    expect("a guest's steps", [await kartu(p), await kini(p)], [["Modul", "Ringkasan", "Praktikum"], "modul"]);
    expect("one tab stop, and the panel is its own", [await n(p, '.stp [tabindex="0"]'), await p.getAttribute("#modsteps-panel", "role"), await p.getAttribute("#modsteps-panel", "aria-labelledby")], [1, "tabpanel", "step-modul"]);
    await p.focus("#step-modul"); await p.keyboard.press("ArrowRight"); await sleep(400);
    expect("the arrow opens and takes the focus along", [await kini(p), await p.evaluate(() => document.activeElement.id), q(p, "step")], ["brief", "step-brief", "brief"]);
    await p.keyboard.press("End"); await sleep(300); const akhir = await kini(p); await p.keyboard.press("Home"); await sleep(300); expect("End and Home", [akhir, await kini(p)], ["praktikum", "modul"]);
    await click(p, "#step-brief"); await click(p, "#step-praktikum"); await p.goBack(); await sleep(400); expect("Back goes to the step before", [await kini(p), q(p, "step")], ["brief", "brief"]);
    expect("1920: wide, nothing sticks out", [await wide(p), await p.$eval(".stp", (e) => e.getBoundingClientRect().width > 1500)], [0, true]);
    for (const [w, h] of [[1440, 900], [390, 844]]) { await p.setViewportSize({ width: w, height: h }); await sleep(300); expect(`${w}: nothing sticks out`, await wide(p), 0); }
    await buka(p, "/modules/3?step=code"); expect("a step a guest does not have: the first one", await kini(p), "modul");
    await buka(p, "/en/modules/3"); expect("in English", [await kartu(p), await txt(p, ".modnext .btn--next")], [["Module", "Brief", "Hands-on Practicum"], "Next: Brief"]); await close();
  },

  /** A praktikan in the session: the steps in order, what each says, the end of the session. */
  async urut() {
    mulai(); let p, close; ({ p, close } = await start("praktikan", "/modules/1", D));
    expect("a new session starts at Modul", [await kini(p), await st(p, "code"), await kata(p, "code"), await kata(p, "modul")], ["modul", "lock", "terkunci", "dibaca"]);
    await p.$eval("#step-code", (e) => e.click()); await sleep(300); expect("a locked step says why and stays shut", [await kini(p), await txt(p, ".stp__msg")], ["modul", "Selesaikan Persiapan Alat dulu untuk membuka langkah ini. Centang semua daftar persiapan dulu."]);
    await click(p, ".modnext .btn--next"); expect("Berikutnya ends the step", [await kini(p), await st(p, "modul"), await txt(p, ".stp__msg")], ["brief", "ok", ""]);
    await p.goBack(); await sleep(400); expect("the first Back undoes the first move", await kini(p), "modul");
    await click(p, "#step-setup"); expect("further on: what was read is done", [await kini(p), await st(p, "brief"), /^0 dari \d+$/.test(await kata(p, "setup"))], ["setup", "ok", true]);
    const alat = Number((await kata(p, "setup")).split(" ").at(-1));
    await centang(p, 1, alat - 1); expect("the card counts the list", await until(() => kata(p, "setup"), `${alat - 1} dari ${alat}`), `${alat - 1} dari ${alat}`);
    expect("Berikutnya waits, and says for what", [await p.getAttribute(".modnext .btn--next", "aria-disabled"), await txt(p, ".modnext .small")], ["true", "Centang semua daftar persiapan dulu."]);
    await p.$eval("#step-code", (e) => e.click()); expect("the reason is said while it holds", (await txt(p, ".stp__msg")) !== "", true);
    await centang(p, 1, alat); expect("and goes once the step opens", await until(() => txt(p, ".stp__msg"), ""), ""); expect("full: done, Kode opens", [await until(() => st(p, "setup"), "ok"), await st(p, "code") !== "lock"], ["ok", true]);
    await centang(p, 1, 2); await sleep(300); expect("unticked again: Kode stays open", [await st(p, "code") !== "lock", await kata(p, "setup")], [true, `2 dari ${alat}`]);
    await click(p, "#step-code"); expect("Kode counts its blanks, Live waits", [await kini(p), /^0 dari \d+$/.test(await kata(p, "code")), await st(p, "live")], ["code", true, "lock"]);
    await buka(p, "/modules/1?step=live"); expect("an address to a locked step: the first one to do", await kini(p), "code");
    let galat = 0; await p.route("**/api/session/now*", (r) => { galat++; return r.fulfill({ status: 500, json: { ok: false } }); }); await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await until(() => galat > 0, true); await sleep(1200);
    expect("a failed poll is not the end", [galat > 0, new URL(p.url()).pathname], [true, "/modules/1"]); await p.unroute("**/api/session/now*");
    const id = sesiKini(); sql(`update sesi set status='selesai', selesai_pada=now() where id=${id}`);
    expect("the session ends: its summary", await until(async () => new URL(p.url()).pathname + new URL(p.url()).search, `/dashboard?view=summary&session=${id}&ended=1`, 75_000), `/dashboard?view=summary&session=${id}&ended=1`); await close();
    mulai(); ({ p, close } = await start("praktikan", "/modules/1", { ...D, w: 390, h: 844 }));
    await click(p, "#step-setup"); const r = await p.$eval(KINI, (e) => { const b = e.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; }); expect("390: the open card is in view", [r, await wide(p)], [true, 0]); await close();
  },

  /** Asisten, wakil, projector, another module's session, history. */
  async peran() {
    mulai(); let p, close; ({ p, close } = await start("admin", "/modules/3", D));
    expect("an asisten: every step open, no order", [await kartu(p), await n(p, '.stp [data-st="lock"]')], [["Modul", "Ringkasan", "Tugas Pendahuluan", "Persiapan Alat", "Kode", "Live"], 0]);
    const terbuka = () => p.context().request.get(`${BASE}/api/session/akses?meta=1`).then((r) => r.json()).then((d) => d.terbuka.includes(3)), awal = await terbuka();
    await click(p, ".modbar .switch"); expect("the access switch saves", [await until(terbuka, !awal), await p.isChecked(".modbar input"), await toast(p, awal ? "Modul 3 ditutup." : "Modul 3 dibuka untuk praktikan.")], [!awal, !awal, awal ? "Modul 3 ditutup." : "Modul 3 dibuka untuk praktikan."]);
    await click(p, ".modbar .switch"); expect("and back", await until(terbuka, awal), awal);
    await buka(p, "/modules/1?lihat=1&step=code"); expect("as a group: whose page, no locks, the step kept", [/^Dilihat sebagai Kelompok 1/.test(await txt(p, ".modv .gbanner b")), await p.getAttribute(".modv .gbanner a", "href"), await kini(p), await n(p, ".modbar"), await n(p, "#step-tp")], [true, "/session", "code", 0, 0]);
    await buka(p, "/modules/1?lihat=99"); expect("a group that is not there", await txt(p, ".modv .gbanner--warn"), "Lihat Sebagai Praktikan hanya untuk modul yang sesinya sedang berjalan."); await close();
    ({ p, close } = await start("asisten", "/modules/3", D)); expect("without the right: the state, no switch", [await n(p, ".modbar"), await n(p, ".modbar .switch")], [1, 0]); await close();
    ({ p, close } = await start("admin", "/dashboard?proyektor=1", { wait: ".das h1" })); await buka(p, "/modules/1"); expect("the projector: the group's page, no tools, no TP", [await n(p, ".modbar"), await n(p, "#step-tp"), await n(p, "#step-code")], [0, 0, 1]); await close();
    ({ p, close } = await start("praktikan", "/modules/3?step=praktikum", D)); expect("another module's session runs", [await txt(p, ".modv :is(.sv, .errview) h2"), await p.getAttribute(".modv .sv a", "href"), await kata(p, "praktikum")], ["Kamu sedang di sesi Modul 1", "/modules/1?step=code", "terkunci"]); await close();
    fresh(); ({ p, close } = await start("praktikanLihat", "/modules/1", D)); expect("history: said, every step done", [/^Riwayat Selesai .* Semua tampil, tidak bisa diubah\.$/.test(await txt(p, ".modv .gbanner")), await kartu(p), await n(p, '.stp [data-st="ok"]')], [true, ["Modul", "Ringkasan", "Tugas Pendahuluan", "Persiapan Alat", "Kode", "Tangkapan dan Nilai"], 6]);
    await close();
    ({ p, close } = await start("praktikanLihat", "/modules/2?step=praktikum", { ...D, before: (p) => p.route("**/api/session/jurnal*", async (r) => { const res = await r.fetch(), d = await res.json(); await r.fulfill({ response: res, json: { ...d, jurnal: d.jurnal.filter((x) => x !== 2), diikuti: [1, 2, 3] } }); }) }));
    expect("done, not open yet", await txt(p, ".modv :is(.sv, .errview) h2"), "Riwayat Modul 2 belum terbuka"); await close();
    ({ p, close } = await start("guest", "/modules/2?step=praktikum", D)); expect("a guest is told how it opens", [await txt(p, ".modv :is(.sv, .errview) h2"), await txt(p, ".modv :is(.sv, .errview) .btn")], ["Jurnal Modul 2 belum terbuka untukmu", "Masuk"]); await close();
  },

  /** Modul and Ringkasan: the handbook, the asisten's text and who may change it. */
  async baca() {
    fresh(); let p, close; ({ p, close } = await start("guest", "/modules/3", D));
    expect("the handbook is painted", await until(() => p.$eval("#modsteps-panel canvas", (c) => c.width > 300).catch(() => false), true, 15_000), true);
    await click(p, "#step-brief"); const buku = JSON.parse(sql("select isi from modul_brief where modul=3 and bahasa='id'"));
    expect("the asisten's text, its steps numbered", [await until(() => txt(p, ".modlede")), await all(p, ".modtodo li"), await n(p, ".modbrief .btn")], [buku.ringkasan, buku.langkah, 0]);
    expect("what the module holds, as facts", (await all(p, ".modfakta .badge")).length > 1, true);
    sql("delete from modul_brief where modul=3"); await buka(p, "/modules/3?step=brief&segar=1"); const teks = await until(() => txt(p, ".modbrief .card p"));
    expect("no text of their own, or an older copy: never empty", (teks ?? "").length > 40, true); await close();
    fresh(); ({ p, close } = await start("admin", "/modules/3?step=brief", D)); await until(() => n(p, ".modbrief .btn"));
    expect("an asisten: who changed it, and the way to change it", [/^Ringkasan ini ditulis asisten\. Terakhir diubah oleh .+ · .+\.$/.test(await txt(p, ".modbrief .endrow .small")), await p.getAttribute(".modbrief .endrow a", "href")], [true, "/preparation?modul=3#brief"]); await click(p, ".modbrief .endrow a"); await p.waitForSelector(".prep", { timeout: 9000 }).catch(() => {}); expect("and it opens this module's text", await until(() => p.$$eval("main textarea", (x) => x.map((e) => e.value).join("\n").length > 0), true) && await p.$$eval("main textarea", (x, t) => x.some((e) => e.value.includes(t)), JSON.parse(sql("select isi from modul_brief where modul=3 and bahasa='id'")).ringkasan), true); await buka(p, "/modules/3?step=brief");
    await click(p, ".modbrief .card__head .btn"); expect("Lihat Presentasi opens the slides", await until(() => n(p, "dialog[open], [role=dialog]").then((x) => x > 0), true), true); await p.keyboard.press("Escape");
    const isi = { modul: 3, bahasa: "id", ringkasan: "Teks baru dari asisten.", langkah: ["Satu", "Dua"] }; const r = await p.context().request.post(`${BASE}/api/session/brief`, { headers: { origin: BASE }, data: isi });
    expect("a change arrives by itself", [r.ok(), await until(() => txt(p, ".modlede"), isi.ringkasan, 15_000), await all(p, ".modtodo li")], [true, isi.ringkasan, isi.langkah]);
    expect("nothing sticks out", await wide(p), 0); await close();
  },

  /** A module they did: scores, feedback, sketches, captures. */
  async riwayat() {
    fresh(); let p, close; ({ p, close } = await start("praktikanLihat", "/modules/1?step=live", D));
    expect("the average and its eight parts", [await until(() => txt(p, ".modnilai .das-rata10 b")), await n(p, ".modnilai .das-skor > div"), await kata(p, "live")], ["77", 8, "rata rata 77"]);
    const unduh = p.waitForEvent("download", { timeout: 8000 }).then((d) => d.suggestedFilename(), () => null); await click(p, ".modnilai .btn", { hasText: "Unduh Sketsa" }); expect("the sketches download", /\.(ino|py)$/.test(await unduh), true);
    expect("feedback goes by the newest session only", await n(p, ".modnilai .btn--primary"), 0);
    expect("their captures", [await txt(p, ".modcap h2"), await wide(p)], ["Tangkapan untuk Jurnal", 0]); await close();
    ({ p, close } = await start("praktikanLihat", "/modules/3?step=live", { ...D, before: (p) => p.route("**/api/session/jurnal*", async (r) => { const res = await r.fetch(), d = await res.json(); await r.fulfill({ response: res, json: { ...d, jurnal: [1, 2, 3] } }); }) }));
    expect("the newest one asks for it", await p.getAttribute(".modnilai .btn--primary", "href"), "/dashboard?view=feedback&session=13"); await close();
    ({ p, close } = await start("praktikanLihat", "/modules/1?step=live", { ...D, before: (p) => p.route("**/api/session/mine*", async (r) => { const res = await r.fetch(), d = await res.json(); await r.fulfill({ response: res, json: { ...d, praktikum: d.praktikum.map((x) => ({ ...x, rataRata: null, skor: null, terkirim: false })) } }); }) }));
    expect("not sent yet: said, no number", [await kata(p, "live"), await n(p, ".modnilai .das-rata10, .modnilai .das-skor"), await txt(p, ".modnilai > p")], ["menunggu nilai", 0, "Nilai muncul setelah asisten selesai menilai."]); await close();
  },

  /** Persiapan Alat: needs, pins with the board and the diagram, the schematic, the checklist. */
  async alat() {
    mulai(); let p, close; ({ p, close } = await start("praktikan", "/modules/1?step=setup", D));
    expect("what they need, with amounts, and the software once", [(await all(p, ".modbutuh li")).length > 5, /2x$/.test((await all(p, ".modbutuh li"))[0]), await all(p, ".modlunak b")], [true, true, ["Arduino IDE"]]);
    expect("the pin table, two boards side by side at 1920", [await n(p, ".pintable tbody tr"), await n(p, "svg.jumper"), await p.$$eval("svg.jumper", (x) => Math.abs(x[0].getBoundingClientRect().top - x[1].getBoundingClientRect().top) < 4)], [2, 2, true]);
    await p.hover(".pintable tbody tr:first-child"); await sleep(250); expect("a row and its wire light together", await n(p, ".wiring__wire[data-on]") > 0, true);
    await click(p, ".pinkit .btn", { hasText: "Pasang Sesuai Tabel" }); expect("every wire on its table pin", [await toast(p, "Semua kabel terpasang di pin tabel."), await until(() => p.$$eval(".jumper__plug[data-parked]", (x) => x.length), 0)], ["Semua kabel terpasang di pin tabel.", 0]);
    const pin = () => txt(p, ".pintable tbody tr:nth-child(2) td:nth-child(2)"), awal = await pin();
    await p.locator('.jumper__plug[data-kind="sig"]').first().focus(); await p.keyboard.press("Enter"); await sleep(300); await p.locator(".jumper__target").nth(3).focus(); await p.keyboard.press("Enter");
    const baru = await until(async () => { const x = await pin(); return x !== awal && x; }); expect("a wire moved by keyboard: the table follows, marked as theirs", [awal, /^GPIO\d+$/.test(baru), await txt(p, ".pinkit .badge--warn")], ["GPIO17", true, "Pin Kelompokmu"]);
    await click(p, ".pinkit .seg button", { hasText: "Diagram" }); expect("the diagram, kept after a reload", [await n(p, "svg.wiring"), await n(p, "svg.jumper")], [2, 0]);
    await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForSelector(".pinkit"); expect("still the diagram, still their pin", [await until(() => n(p, "svg.wiring"), 2), await until(pin, baru)], [2, baru]);
    await click(p, ".pinkit .seg button", { hasText: "Papan" }); await click(p, ".schem-thumb"); expect("the schematic, large", await until(() => n(p, ".schem-view, [role=dialog]").then((x) => x > 0), true), true); await p.keyboard.press("Escape"); await sleep(300);
    const x = await n(p, ".cek input"); for (let i = 0; i < x; i++) { expect(`item ${i + 1} is a checkbox`, await p.getAttribute(`.cek li:nth-child(${i + 1}) input`, "type"), "checkbox"); await click(p, `.cek li:nth-child(${i + 1}) label`); }
    expect("all ticked: said, and the way on", [await txt(p, ".modcek .card__head .mono"), await txt(p, ".modcek__beres"), await st(p, "setup"), (await txt(p, ".modv")).includes("berbagi daftar")], [`${x}/${x}`, "Persiapan lengkap. Saatnya menulis kode. Lanjut ke Kode", "ok", false]);
    await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForSelector(".cek"); expect("the ticks stay", await p.$$eval(".cek input:checked", (e) => e.length), x);
    await click(p, ".modcek__beres .btn"); const g = baru.replace("GPIO", ""); expect("Kode, wired as their group did", [await kini(p), await until(() => p.$eval("#modsteps-panel", (e, g) => new RegExp(`PB_PIN\\D*${g}\\b`, "i").test(e.textContent), g), true)], ["code", true]);
    await click(p, "#step-setup"); await click(p, ".pinkit .btn", { hasText: "Kosongkan Papan" }); expect("Kosongkan Papan: the module's pins again", [await toast(p, "Papan kosong lagi. Kode memakai pin modul."), await until(pin, awal)], ["Papan kosong lagi. Kode memakai pin modul.", awal]);
    expect("1920 fits", await wide(p), 0); await p.setViewportSize({ width: 390, height: 844 }); await sleep(400); expect("390 fits", await wide(p), 0); await close();
    ({ p, close } = await start("admin", "/modules/3?step=setup", D)); expect("no upload: the handbook's own schematic loads", await until(() => p.$eval(".schem-thumb img", (i) => i.naturalWidth > 100).catch(() => false), true), true);
    await click(p, ".pinkit .btn", { hasText: "Atur Pin" }); expect("an asisten sets the module's pins here", await until(() => n(p, "dialog[open], [role=dialog]").then((v) => v > 0), true), true); await close();
  },

  /** Kode, one praktikan: the list, the tries, the hints, the network gone, the download. */
  async kode() {
    mulai(); let p, close; ({ p, close } = await start("praktikan", "/modules/1?step=code", KODE)); await until(() => n(p, ".gaps button"), 6);
    expect("both files with their count, the whole step's under them", [await all(p, ".kpick .seg button"), await txt(p, ".kprog b"), await n(p, ".codev")], [["Central 0/6", "Peripheral 0/6"], "0 dari 12 blank benar", 1]);
    const no = await p.$eval('.codev [data-blank="5"]', (e) => e.closest(".kline").dataset.n); expect("a row per blank, with its line", [(await all(p, ".gaps button")).find((x) => x.startsWith("(5)")), await n(p, ".gaps button")], [`(5) Baris ${no} Kosong`, 6]);
    await click(p, ".gaps button", { hasText: "(5)" }); await sleep(700); const lihat = await p.$eval('.codev [data-blank="5"]', (e) => { const r = e.getBoundingClientRect(), b = e.closest(".codev").getBoundingClientRect(); return [r.top >= b.top && r.bottom <= b.bottom && r.bottom <= innerHeight, document.activeElement === e.querySelector("input")]; }); expect("a row brings its line into view and takes the cursor", lihat, [true, true]);
    await isi(p, 1, "satu.h"); expect("wrong once: counted, hint 1 beside and under the line", [await until(() => baris(p, 1), "Salah 1x"), /Petunjuk 1/.test(await txt(p, ".bdet")), /Petunjuk 1/.test(await txt(p, ".kcat"))], ["Salah 1x", true, true]);
    await isi(p, 1, "dua.h"); await isi(p, 1, "tiga.h"); expect("the third opens the answer", [await until(() => baris(p, 1), "Salah 3x"), (await txt(p, ".bdet")).includes("Jawabannya: BLEScan.h")], ["Salah 3x", true]);
    await isi(p, 1, JAWAB.central[0]); expect("right: said, explained, counted everywhere", [await until(() => baris(p, 1), "Benar"), /Penjelasan/.test(await txt(p, ".bdet")), await txt(p, ".kprog b"), await kata(p, "code"), (await all(p, ".kpick .seg button"))[0]], ["Benar", true, "1 dari 12 blank benar", "1 dari 12", "Central 1/6"]);
    await isian(p, 2).fill(JAWAB.central[1]); await isian(p, 3).focus(); expect("leaving a blank checks it", await until(() => baris(p, 2), "Benar"), "Benar");
    await isian(p, 3).fill("INP"); await berkas(p, "Peripheral"); await sleep(400); expect("the other file", [await txt(p, `${TAMPAK} .kmain__bar b`), (await all(p, ".gaps button"))[0]?.endsWith("Kosong")], ["modul1_ble_peripheral.ino", true]); await berkas(p, "Central"); expect("back: the typing is still there", await isian(p, 3).inputValue(), "INP");
    await p.context().setOffline(true); await isi(p, 3, JAWAB.central[2]); expect("no network: not judged", (await baris(p, 3)) !== "Benar", true); let kirim = 0; await p.route("**/api/modul/cek", (r) => (++kirim === 1 ? r.abort() : r.continue())); await p.context().setOffline(false); expect("back online: sent by itself, and again when the first try is lost", [await until(() => baris(p, 3), "Benar", 9000), kirim], ["Benar", 2]); await p.unroute("**/api/modul/cek");
    await p.$eval(".kkaki .btn", (e) => e.click()); expect("the download waits for its file", [await txt(p, ".kkaki .small"), await p.getAttribute(".kkaki .btn", "aria-disabled"), await toast(p, "Isi semua blank dengan benar dulu, lalu unduh.")], ["Unduh terbuka setelah semua blank benar", "true", "Isi semua blank dengan benar dulu, lalu unduh."]);
    for (const k of [4, 5, 6]) await isi(p, k, JAWAB.central[k - 1]); expect("the file is done", [await txt(p, ".kprog b"), await txt(p, ".kkaki .small")], ["6 dari 12 blank benar", "Semua blank benar."]);
    const unduh = p.waitForEvent("download", { timeout: 6000 }).then((d) => d.suggestedFilename(), () => null); await click(p, ".kkaki .btn", { hasText: "Unduh Berkas" }); expect("and downloads", /central.*\.ino$/.test(await unduh), true);
    await click(p, ".kkaki .btn", { hasText: "Pin dan Skema" }); expect("Pin dan Skema beside the code", await until(() => n(p, "dialog[open] .pinkit"), 1), 1); await p.keyboard.press("Escape"); await sleep(400);
    const lebar = () => p.$$eval(".codev", (x) => Math.round(x.find((e) => e.offsetWidth).offsetWidth)); const w = await lebar(); await click(p, ".kmain__bar .icon-btn"); const w2 = await lebar(); await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForSelector(".gaps button"); await sleep(600); expect("wider, and it stays", [w2 > w + 200, await lebar()], [true, w2]);
    await click(p, ".kmain__bar .icon-btn"); await buka(p, "/modules/1?step=code&blank=modul1_ble_peripheral.4"); await until(() => n(p, ".gaps button"), 6); expect("an address opens on its blank", [await txt(p, `${TAMPAK} .kmain__bar b`), (await txt(p, `${TAMPAK} .gaps button[aria-current="true"]`))?.slice(0, 3)], ["modul1_ble_peripheral.ino", "(4)"]);
    expect("1920 fits", await wide(p), 0); await p.setViewportSize({ width: 390, height: 844 }); await sleep(500); expect("390 fits, the files before the code, the detail after it", [await wide(p), await p.evaluate(() => { const y = (q) => [...document.querySelectorAll(q)].find((e) => e.offsetWidth).getBoundingClientRect().top; return y(".kpick") < y(".codev") && y(".codev") < y(".bdet"); })], [0, true]); await close();
  },

  /** Kode, two of one group, and a sign-in that is no longer this session's. */
  async kode2() {
    mulai(); const a = await start("praktikan", "/modules/1?step=code", KODE), b = await start("praktikanTeman", "/modules/1?step=code", KODE);
    await until(() => n(b.p, ".gaps button"), 6); await isian(b.p, 2).fill("digi"); await isi(a.p, 1, JAWAB.central[0]); await isi(a.p, 2, "salah");
    expect("a groupmate's right answer: there, theirs, read only", [await until(() => baris(b.p, 1), "Benar", 9000), await isian(b.p, 1).inputValue(), await isian(b.p, 1).evaluate((e) => e.readOnly), await txt(b.p, ".kmain__kaki")], ["Benar", "BLEScan.h", true, "Diisi anggota lain Aldi Sampel mengisi blank (1)"]);
    expect("a blank being typed in is left alone", await isian(b.p, 2).inputValue(), "digi");
    await b.p.route("**/api/modul/cek", (r) => r.fulfill({ status: 401, json: { ok: false, kode: "sesi_berganti" } })); await isi(b.p, 3, "INPUT"); expect("no longer their session: said, with the way back in", [await until(() => txt(b.p, ".kode7__file:not([hidden]) .gbanner--warn p")), await txt(b.p, ".kode7__file:not([hidden]) .gbanner--warn .btn"), await isian(b.p, 4).evaluate((e) => e.readOnly)], ["Sesimu sedang berjalan. Masuk dengan kode sesi supaya jawabanmu tercatat.", "Masuk", true]);
    await click(b.p, ".kode7__file:not([hidden]) .gbanner--warn .btn"); expect("Masuk goes to the sign-in and comes back here", await until(() => { const u = new URL(b.p.url()); return [u.pathname, u.searchParams.get("ikut"), u.searchParams.get("next")?.startsWith("/modules/1")]; }, ["/login", "1", true]), ["/login", "1", true]); await a.close(); await b.close();
  },

  /** The asisten's view: no answers until asked, every group, and a group someone else holds. */
  async kunci() {
    mulai(); let p, close; ({ p, close } = await start("admin", "/modules/1?step=code", D)); await until(() => n(p, ".gaps button"), 6); const nilai = () => p.$$eval(".codev [data-blank] input", (x) => x.filter((e) => e.offsetWidth).sort((a, b) => a.closest("[data-blank]").dataset.blank - b.closest("[data-blank]").dataset.blank).map((e) => e.value));
    expect("no answer in sight before the switch", [await nilai(), (await p.content()).includes("BLEScan.h")], [Array(6).fill(""), false]);
    await click(p, ".kkunci .switch"); expect("Tampilkan Jawaban fills every blank", [await until(nilai, JAWAB.central), await baris(p, 1), /Petunjuk 1/.test(await txt(p, ".bdet"))], [JAWAB.central, "Kunci", true]);
    const j = Number(sql("select jumlah_kelompok from sesi order by id desc limit 1")); expect("every group of the session", await all(p, ".kkunci .seg button"), Array.from({ length: j }, (_, i) => String(i + 1)));
    const id = () => p.$eval(".codev", (e) => /GROUP_ID\D+(\d+)/.exec(e.textContent)?.[1]); await click(p, ".kkunci .seg button", { hasText: String(j) }); expect("the file follows the group", await until(id, String(j)), String(j));
    const kunci = async (k) => (await (await p.context().request.get(`${BASE}/api/modul/kunci?modul=2&berkas=modul2_websocket_esp32&kelompok=${k}&lang=id`)).json()).kunci; expect("a parallel session's groups are stored past 10: their own key", JSON.stringify(await kunci(11)) !== JSON.stringify(await kunci(1)), true);
    await buka(p, "/modules/2?step=code"); expect("no session of this module: the usual five", await until(() => all(p, ".kkunci .seg button").then((x) => x.length), 5), 5); await close();
    ({ p, close } = await start("adsHadir", "/modules/1?lihat=2&step=code", KODE)); await until(() => n(p, ".gaps button"), 6); expect("as a group a colleague holds: read only, and why", [await until(() => txt(p, ".kode7 .gbanner p")), await isian(p, 1).evaluate((e) => e.readOnly)], ["Hanya melihat. Kelompok ini dipegang asisten lain, jadi isian dimatikan.", true]); await close();
  },

  /** What a slow or failed answer may not do, and a parallel session whose groups start at 6. */
  async lambat() {
    mulai(); let p, close; ({ p, close } = await start("praktikan", "/modules/1?step=setup", { ...D, h: 700, before: (p) => p.route("**/api/session/now*", async (r) => { await sleep(2000); await r.continue(); }) }));
    await until(() => n(p, "#step-setup"), 1, 9000); await click(p, "#step-setup"); const c = p.locator("#modsteps-panel .cek input"); for (let i = 0; i < await c.count(); i++) await c.nth(i).check(); await click(p, "#modsteps-panel .modcek__beres .btn, #modsteps-panel .modcek .btn"); expect("a late session: Lanjut ke Kode still goes on", await until(() => kini(p), "code"), "code");
    await click(p, "#step-brief"); await p.evaluate(() => window.scrollTo(0, 9999)); await click(p, ".modnext .linkbtn"); await sleep(700); expect("the way on keeps the cards below the header", await p.evaluate(() => document.querySelector(".stp").getBoundingClientRect().top >= document.querySelector("header").getBoundingClientRect().bottom), true); await close();
    sql(`update sesi set kelompok_dari=5 where id=${sesiKini()}`); await sleep(6500);
    ({ p, close } = await start("admin", "/modules/1?step=code", { ...D, before: (p) => p.route("**/api/modul/kunci*", async (r) => { const lama = r.request().url().includes("kelompok=6&"); const res = await r.fetch(), d = await res.json(); if (lama) { await sleep(2500); d.kunci = Object.fromEntries(Object.keys(d.kunci).map((k) => [k, "LAMA"])); } await r.fulfill({ response: res, json: d }).catch(() => {}); }) }));
    const j = Number(sql("select jumlah_kelompok from sesi order by id desc limit 1")); expect("groups stored from 6 are shown from 1", await until(() => all(p, ".kkunci .seg button").then((x) => x.join()), Array.from({ length: j }, (_, i) => i + 1).join()), Array.from({ length: j }, (_, i) => i + 1).join());
    await click(p, ".kkunci .switch"); await click(p, ".kkunci .seg button", { hasText: "2" }); expect("the file carries the stored number", await until(() => p.$eval(".codev", (e) => /GROUP_ID\D+(\d+)/.exec(e.textContent)?.[1]), "7"), "7");
    await sleep(3200); expect("the answer for the group before does not land here", await p.$$eval(".codev [data-blank] input", (x) => x.some((e) => e.value === "LAMA")), false);
    await buka(p, "/modules/1?lihat=6"); expect("seen as the group stored as 6", /^Dilihat sebagai Kelompok 1\b/.test((await txt(p, ".modv .gbanner b")) ?? ""), true); await close();
    fresh(); ({ p, close } = await start("praktikanLihat", "/modules/1?step=live", { ...D, before: (p) => p.route("**/api/session/mine*", (r) => r.fulfill({ status: 500, json: { ok: false } })) })); await sleep(1200);
    expect("scores that did not load are not called missing", [(await kata(p, "live")) !== "menunggu nilai", (await txt(p, ".modnilai")).includes("Nilai muncul setelah asisten selesai menilai.")], [true, false]); await close();
    mulai(); ({ p, close } = await start("praktikan", "/modules/1", D)); await p.evaluate(() => { document.documentElement.dataset.tpUnggah = "yes"; }); sql(`update sesi set status='selesai', selesai_pada=now() where id=${sesiKini()}`); await sleep(6500); await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await sleep(3000);
    expect("a session ending does not take a TP being sent along", new URL(p.url()).pathname, "/modules/1"); await close();
  },

  /** The TP step before its window, and without one. */
  async tpbelum() {
    fresh(); clock("17:00", "02");
    let { p, close } = await start("praktikanLihat", "/modules/4?step=tp", { wait: ".mtp-jen" });
    expect("only the window's card", [await n(p, ".mtp .card"), await txt(p, ".mtp-jen h2"), await txt(p, ".mtp-jen .badge"), await n(p, ".mtp-soal"), await n(p, ".tpup")], [1, "Dibuka Rabu pukul 18:00", "Belum Dibuka", 0, 0]);
    expect("the countdown", [(await all(p, ".mtp-jen .figs dt")).map((x) => x.toLowerCase()), (await all(p, ".mtp-jen .figs dd")).slice(0, 2)], [["hari", "jam", "menit", "detik"], ["0", "00"]]);
    expect("from when to when", await txt(p, ".mtp-jen__kapan"), "Rabu, 2 Desember 2026 · 18:00 sampai Sabtu, 5 Desember 2026 · 18:00"); expect("fits", await wide(p), 0); await close();
    // The step in the address wins, also when the TP's own answer is there before the session's.
    const pelan = (p) => p.route("**/api/session/now", async (r) => { await sleep(1500); await r.continue(); });
    ({ p, close } = await start("praktikanLihat", "/modules/4?step=tp", { wait: ".mtp-jen", before: pelan }));
    expect("a slow session answer changes nothing", await txt(p, ".mtp-jen h2"), "Dibuka Rabu pukul 18:00"); await close();
    sql("delete from pengaturan where kunci='tp_jendela'");
    ({ p, close } = await start("praktikanLihat", "/modules/4?step=tp", { wait: ".mtp-jen" }));
    expect("no window: who sets it, and no clock", [await txt(p, ".mtp-jen h2"), await n(p, ".mtp-jen .figs"), await txt(p, ".mtp-jen__kapan"), await n(p, ".mtp-soal")], ["Jendela TP belum dijadwalkan", 0, "Soal TP modul ini muncul saat jendelanya dibuka. Asistenmu yang mengatur jadwalnya.", 0]); await close();
  },

  /** Open: the questions by NIM, the file to download, what to do. */
  async tpbuka() {
    fresh(); clock("18:01", "02");
    let { p, close } = await start("praktikanLihat", "/modules/4?step=tp", { wait: ".mtp-soal" });
    expect("the window", [await txt(p, ".mtp-jen h2"), await txt(p, ".mtp-jen .badge"), (await all(p, ".mtp-jen .figs dd"))[0]], ["Kumpulkan sebelum Sabtu pukul 18:00", "Dibuka", "2"]);
    expect("my six questions", [await txt(p, '.mtp-soal .seg [aria-pressed="true"]'), await n(p, ".mtp-daftar > li"), await txt(p, ".mtp-nim")], ["Soalku (6)", 6, "NIM-mu berakhiran 1, jadi kamu mengerjakan nomor ganjil 3, 5, 7 dan 9, ditambah nomor 1 dan 10. Totalnya 6 soal."]);
    await click(p, ".mtp-soal .seg button", { hasText: "Semua" }); expect("all ten, four not mine", [await n(p, ".mtp-daftar > li"), (await all(p, ".mtp-daftar > li")).filter((x) => x.includes("Bukan untukmu")).length], [10, 4]);
    const [d] = await Promise.all([p.waitForEvent("download", { timeout: 15000 }).catch(() => null), click(p, ".mtp-soal .btn", { hasText: "Unduh Soal (PDF)" })]); expect("the question file", /\.pdf$/.test(d?.suggestedFilename() ?? ""), true);
    expect("nothing sent yet, and where to send", [await txt(p, ".mtp-ku h2"), await txt(p, ".mtp-ku .badge"), await n(p, ".mtp-cara .tpup")], ["Belum ada berkasmu", "Belum Kumpul", 1]); expect("fits", await wide(p), 0); await close();
    ({ p, close } = await start("praktikanLihat", "/modules/4?step=tp", { w: 390, h: 844, wait: ".mtp-soal" }));
    const y = await p.evaluate(() => ["jen", "ku", "cara", "soal"].map((x) => Math.round(document.querySelector(`.mtp-${x}`).getBoundingClientRect().top)));
    expect("a phone: window, mine, how, questions", [y.every((v, i) => !i || v > y[i - 1]), await wide(p)], [true, 0]); await close();
  },

  /** Closed: marked, never sent, late, and sent back open by an extension. */
  async tptutup() {
    fresh(); let { p, close } = await start("praktikanLihat", "/modules/3?step=tp", { wait: ".mtp-soal" });
    expect("closed and marked", [await txt(p, ".mtp-jen h2"), await n(p, ".mtp-jen .figs"), await txt(p, ".mtp-ku h2"), await txt(p, ".mtp-ku .badge"), await txt(p, ".mtp-total b")], ["Pengumpulan sudah ditutup", 0, "Nilai TP-mu", "Dinilai", "95"]);
    expect("a mark for each question", [await n(p, ".mtp-skor li"), await txt(p, ".mtp-skor li:first-child"), /^Dinilai [A-Z]{3} · masuk ke kolom TP di Nilaiku\.$/.test(await txt(p, ".mtp-ku__oleh"))], [6, "1 Tanpa catatan 9.5/10", true]);
    expect("the file and its receipt", [await txt(p, ".mtp-file b"), /2 halaman.*Diterima Jumat, 27 November 2026 · 07:59.*Kode 51C12D86/.test(await txt(p, ".mtp-file"))], ["TP_Modul_3_999100000001.pdf", true]);
    await click(p, ".mtp-file .btn"); expect("Lihat opens the PDF beside the page", await until(() => n(p, "dialog.drawer[open] .pdfv"), 1), 1); await click(p, "dialog.drawer[open] .drawer__head .icon-btn");
    expect("the history is folded", [await txt(p, ".mtp-riw summary"), await n(p, ".mtp-riw[open]")], ["Riwayat Pengumpulanmu (1)", 0]); await click(p, ".mtp-riw summary"); expect("unfolded", await n(p, ".mtp-riw li"), 1);
    expect("too late to send, and whom to ask", [await n(p, ".tpup"), (await txt(p, ".mtp-cara")).includes("Minta perpanjangan ke asisten kelompokmu.")], [0, true]); expect("fits", await wide(p), 0); await close();
    const hapus = "delete from tp_nilai where nim='999100000001' and modul=3;"; sql(hapus + "update tp_kiriman set dikirim_pada='2026-11-28 19:30+07' where nim='999100000001' and modul=3");
    ({ p, close } = await start("praktikanLihat", "/modules/3?step=tp", { wait: ".mtp-ku" })); expect("late: by how much, and who decides", [await txt(p, ".mtp-ku h2"), await txt(p, ".mtp-ku .badge"), (await txt(p, ".mtp-ku")).includes("Asistenmu yang memutuskan apakah diterima.")], ["Terkumpul setelah tutup", "Terlambat · 1 jam 30 menit", true]); await close();
    sql("delete from tp_kiriman where nim='999100000001' and modul=3"); ({ p, close } = await start("praktikanLihat", "/modules/3?step=tp", { wait: ".mtp-ku" })); expect("never sent", [await txt(p, ".mtp-ku h2"), await txt(p, ".mtp-ku .badge"), await n(p, ".tpup")], ["Kamu tidak mengumpulkan TP ini", "Tidak Mengumpulkan", 0]); await close();
    sql("insert into tp_perpanjang (semester,modul,nim,sampai,oleh) values ('2026-ganjil',3,'999100000001','2026-12-03 20:00+07','999000000001')");
    ({ p, close } = await start("praktikanLihat", "/modules/3?step=tp", { wait: ".mtp-ku" })); expect("an extension opens it again", [await txt(p, ".mtp-jen .badge"), await n(p, ".tpup"), (await txt(p, ".mtp-cara")).includes("Kamu diberi perpanjangan sampai Kamis, 3 Desember 2026 · 20:00.")], ["Dibuka", 1, true]); await close();
    await gagal("/api/tp/saya*", "praktikanLihat", "/modules/3?step=tp", "TP belum bisa dimuat.");
  },

  /** Two photos become one PDF: ordered, turned, checked, sent, replaced; and the window closing meanwhile. */
  async tpunggah() {
    // Today's date: the upload relay checks its tickets against the real clock.
    fresh(); const pada = (jam) => new Date(Date.now() + jam * 3_600_000).toISOString(); rig("clock", pada(0)); sql(`update pengaturan set nilai=jsonb_set(nilai::jsonb,'{modul,4}','{"buka":"${pada(-24)}","tutup":"${pada(48)}"}') where kunci='tp_jendela'`); await sleep(6500); let tutup = false;
    const jawab = (p) => p.route("**/api/tp/saya*", async (r) => { const res = await r.fetch(); const d = await res.json(); if (tutup) Object.assign(d.modul[0], { keadaan: "tutup", bolehUnggah: false }); await r.fulfill({ response: res, json: d }); });
    let { p, close } = await start("praktikanLihat", "/modules/4?step=tp", { wait: ".tpup", before: jawab });
    const foto = (warna) => p.evaluate((w) => { const c = document.createElement("canvas"); c.width = 600; c.height = 800; const g = c.getContext("2d"); g.fillStyle = w; g.fillRect(0, 0, 600, 800); return c.toDataURL("image/png").split(",")[1]; }, warna);
    const pilih = async (nama, isi, mimeType = "image/png") => { await p.setInputFiles(".tpup input[type=file]:not([capture])", { name: nama, mimeType, buffer: Buffer.from(isi, "base64") }); await sleep(500); };
    const urutan = () => all(p, ".tpup__item .tpup__txt");
    await pilih("catatan.txt", "aGFs", "text/plain"); expect("a wrong kind says so", [await n(p, '.tpup [role="alert"]'), await n(p, ".tpup__item")], [1, 0]);
    await pilih("a.png", await foto("#fff")); await pilih("b.png", await foto("#cde")); expect("two pages, in order", await urutan(), ["Halaman 1 a.png", "Halaman 2 b.png"]);
    expect("leaving would lose them", await p.evaluate(() => document.documentElement.dataset.tpUnggah), "yes");
    await click(p, '[aria-label="Turunkan: Halaman 1"]'); expect("the arrow swaps them", await urutan(), ["Halaman 1 b.png", "Halaman 2 a.png"]);
    await click(p, '[aria-label="Putar halaman 1"]'); expect("turned", await p.$eval(".tpup__item img", (e) => e.style.transform), "rotate(90deg)");
    await click(p, '[aria-label="Hapus halaman 2"]'); await pilih("c.png", await foto("#edc")); expect("one out, one in", await urutan(), ["Halaman 1 b.png", "Halaman 2 c.png"]);
    await click(p, ".tpup .btn", { hasText: "Periksa PDF" }); expect("the check: two pages", /^2 halaman · /.test((await until(() => txt(p, ".tpup__cek p"))) ?? ""), true); expect("and the PDF itself", await until(() => n(p, ".tpup .pdfv canvas").then((x) => x > 0), true, 9000), true);
    await click(p, ".tpup .btn", { hasText: "Kembali Ubah" }); expect("back keeps the pages", (await urutan()).length, 2);
    tutup = true; await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await p.evaluate(() => window.dispatchEvent(new Event("online"))); sql("select pg_notify('siaran','x')");
    expect("closed while pages wait: they stay, and it says closed", [await until(() => n(p, ".mtp-tutup"), 1), (await urutan()).length], [1, 2]);
    await click(p, ".tpup .btn", { hasText: "Periksa PDF" }); await until(() => txt(p, ".tpup__cek p"));
    await click(p, ".tpup .btn", { hasText: "Kirim TP" }); expect("received, with its code", await until(async () => /^Tanda Terima Diterima .* 2 halaman · .* · Kode [0-9A-F]{8}$/.test((await txt(p, ".tpup__terima")) ?? ""), true, 15000), true);
    expect("closed meanwhile: the receipt stays, and it says closed", [await until(() => n(p, ".mtp-tutup"), 1), await n(p, ".tpup__terima")], [1, 1]); await close(); tutup = false;
    ({ p, close } = await start("praktikanLihat", "/modules/4?step=tp", { wait: ".tpup" })); expect("mine: it is in", [await txt(p, ".mtp-ku h2"), await txt(p, ".mtp-ku .badge")], ["Berkasmu sudah diterima", "Terkumpul"]);
    await pilih("d.png", await foto("#dec")); await click(p, ".tpup .btn", { hasText: "Periksa PDF" }); await until(() => txt(p, ".tpup__cek p")); await click(p, ".tpup .btn", { hasText: "Kirim TP" });
    expect("a second file asks first", await txt(p, "dialog.dlg[open] h2"), "Ganti berkas TP-mu?"); await dlg(p, "Batal"); expect("no sends nothing", [await n(p, ".tpup__cek"), sql("select count(*) from tp_jejak where nim='999100000001' and modul=4")], [1, "1"]);
    await click(p, ".tpup .btn", { hasText: "Kirim TP" }); await dlg(p, "Ganti Berkas"); expect("yes replaces it", await until(async () => sql("select count(*) from tp_jejak where nim='999100000001' and modul=4"), "2", 15000), "2"); expect("fits", await wide(p), 0); await close();
    ({ p, close } = await start("praktikanLihat", "/modules/4?step=tp", { w: 390, h: 844, wait: ".tpup", before: (p) => p.addInitScript(() => { const asli = window.matchMedia.bind(window); window.matchMedia = (q) => (q === "(pointer: coarse)" ? { ...asli(q), matches: true, addEventListener() {}, removeEventListener() {} } : asli(q)); }) }));
    expect("a phone has the camera first", await txt(p, ".tpup .btn"), "Foto Halaman"); await pilih("e.png", await foto("#fed")); await click(p, ".tpup .btn", { hasText: "Periksa PDF" }); await click(p, ".tpup .btn", { hasText: "Pratinjau" }); expect("the PDF opens over the page", [await until(() => n(p, "dialog.drawer[open] .pdfv"), 1), await wide(p)], [1, 0]); await close();
  },

  /** The asisten's side: questions, keys, counts, the window. */
  async tpasisten() {
    fresh(); let { p, close } = await start("admin", "/modules/3?step=tp", { wait: ".mtp-daftar" });
    expect("ten questions with their points", [await txt(p, ".mtp-soal h2"), await n(p, ".mtp-daftar > li"), (await txt(p, ".mtp-daftar > li:nth-child(2) .small")).toLowerCase()], ["Soal TP Modul 3", 10, "nim genap · 10 poin"]);
    const id = await txt(p, ".mtp-daftar > li:nth-child(3)"); await click(p, ".mtp-soal .seg button", { hasText: "Internasional" }); expect("the other class's language", (await txt(p, ".mtp-daftar > li:nth-child(3)")) !== id, true); await click(p, ".mtp-soal .seg button", { hasText: "Reguler" });
    expect("no keys at first", await n(p, ".mtp-kunci"), 0); await click(p, ".mtp-soal .switch"); expect("ten keys and a warning", [await n(p, ".mtp-kunci"), await txt(p, ".mtp-soal .gbanner--warn")], [10, "Kunci tampil di layar ini. Matikan sebelum menyalakan proyektor."]);
    const [d] = await Promise.all([p.waitForEvent("download", { timeout: 15000 }).catch(() => null), click(p, ".mtp-soal .btn", { hasText: "Unduh PDF" })]); expect("the PDF", /\.pdf$/.test(d?.suggestedFilename() ?? ""), true);
    expect("the figures", [await txt(p, ".mtp-jen h2"), (await all(p, ".mtp-angka div")).map((x) => x.toLowerCase())], ["Pengumpulan sudah ditutup", ["terkumpul 111 / 120", "dinilai 64 / 111"]]);
    expect("the ways on", await p.$$eval(".mtp a", (x) => x.map((e) => e.getAttribute("href"))), ["/grading?modul=3", "/tp?modul=3#soal", "/tp#pengaturan"]);
    expect("each class", (await all(p, ".mtp-kelas li")).map((x) => x.toLowerCase()), ["reguler 111/120", "int 0/0"]); expect("the copies", [(await txt(p, ".mtp-salin")).includes("Diunggah di IRIS 111"), (await txt(p, ".mtp-salin")).includes("Server PC belum melaporkan salinannya.")], [true, true]); expect("fits", await wide(p), 0);
    await click(p, ".mtp-jen .btn", { hasText: "Ubah Jendela" }); const isian = "dialog.dlg[open] input"; expect("the window as it is", await p.$$eval(isian, (x) => x.map((e) => e.value)), ["2026-11-25T18:00", "2026-11-28T18:00"]);
    await p.locator(isian).nth(1).fill("2026-11-24T18:00"); await dlg(p, "Simpan"); expect("an end before the start is refused", await toast(p, "Waktu tutup harus setelah waktu buka."), "Waktu tutup harus setelah waktu buka.");
    await p.locator(isian).nth(1).fill("2026-12-04T20:00"); await dlg(p, "Simpan"); expect("saved, and open again", [await toast(p, "Jendela disimpan. Praktikan melihat waktu barunya."), await until(() => txt(p, ".mtp-jen .badge"), "Dibuka")], ["Jendela disimpan. Praktikan melihat waktu barunya.", "Dibuka"]);
    await click(p, ".mtp-jen .btn", { hasText: "Ubah Jendela" }); await dlg(p, "Hapus Jendela"); expect("removed: back to the pattern", await until(() => txt(p, ".mtp-jen .badge").then((x) => x !== "Dibuka"), true), true); await close();
    ({ p, close } = await start("asisten", "/modules/3?step=tp", { wait: ".mtp-daftar", w: 390, h: 844 })); expect("without the right: no window button; a phone fits", [(await all(p, ".mtp-jen .btn")), await wide(p)], [["Nilai TP"], 0]); await close();
  },

  /** Module 4's strip: the quiz and where the hunt stands. */
  async strip() {
    mulai4(); const buru = { ...BURU, keadaan: "belum" }; let { p, close } = await start("praktikan", "/modules/4?step=brief", { ...D, before: (p) => palsu(p, () => buru) });
    const baris = () => all(p, ".hari4 > div p");
    expect("the quiz, and the hunt waiting", [await until(async () => (await baris()).length, 2), await baris()], [2, ["Kuis Modul 4 Gabung saat asistenmu membukanya, dengan NIM dan kode sesi.", "Perburuan Menunggu asisten memulai. Hotspot bisa disiapkan sekarang."]]);
    expect("Buka Kuis is a link of its own", [await p.getAttribute(".hari4 a", "target"), /kuis|games/.test(await p.getAttribute(".hari4 a", "href"))], ["_blank", true]);
    buru.keadaan = "buka"; await gema(p); expect("open", await until(() => baris().then((x) => x[1]), "Perburuan Sudah dibuka. Ambil HP, lalu masuk."), "Perburuan Sudah dibuka. Ambil HP, lalu masuk.");
    buru.keadaan = "main"; await gema(p); expect("running", await until(() => baris().then((x) => x[1]), "Perburuan Sedang berjalan. Permainannya di HP."), "Perburuan Sedang berjalan. Permainannya di HP.");
    buru.keadaan = "selesai"; await gema(p); expect("over", await until(() => baris().then((x) => x[1]), "Perburuan Sudah selesai. Hasil kelompokmu ada di langkah Perburuan."), "Perburuan Sudah selesai. Hasil kelompokmu ada di langkah Perburuan.");
    await click(p, ".hari4 .btn", { hasText: "Ke Perburuan" }); expect("the button goes there, and is not needed there", [await kini(p), await n(p, ".hari4 button"), await wide(p)], ["hunt", 0, 0]); await close();
    ({ p, close } = await start("admin", "/modules/4?step=brief", { ...D, before: (p) => palsu(p, () => buru) })); expect("an asisten has no strip of a group", await n(p, ".hari4"), 0); await close();
  },

  /** Perburuan, from waiting to the result, changing in place. */
  // The review of page 08c: a phone's upload rows, the last hours, a crew member without a role, a warning while the hunt runs
  async tinjau() {
    fresh(); const pada = (jam) => new Date(Date.now() + jam * 3_600_000).toISOString(); rig("clock", pada(0)); sql(`update pengaturan set nilai=jsonb_set(nilai::jsonb,'{modul,4}','{"buka":"${pada(-24)}","tutup":"${pada(2)}"}') where kunci='tp_jendela'`); await sleep(6500);
    let { p, close } = await start("praktikanLihat", "/modules/4?step=tp", { w: 390, h: 844, wait: ".tpup" });
    const png = await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 60; c.height = 80; return c.toDataURL("image/png").split(",")[1]; });
    await p.setInputFiles(".tpup input[type=file]:not([capture])", { name: "catatan-tugas-pendahuluan.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") }); await sleep(500);
    const baris = await p.$eval(".tpup__item", (li) => { const r = document.createRange(), kotak = li.getBoundingClientRect(); r.selectNodeContents(li.querySelector(".tpup__txt b")); const b = r.getBoundingClientRect(); const tombol = [...li.querySelectorAll(".tpup__act button")].map((x) => x.getBoundingClientRect()); return { tombol: tombol.length, tertimpa: tombol.filter((x) => x.left < b.right && x.right > b.left && x.top < b.bottom && x.bottom > b.top).length, keluar: tombol.filter((x) => x.right > kotak.right + 1 || x.bottom > kotak.bottom + 1).length, nama: li.querySelector(".tpup__name").clientWidth >= 120 }; });
    expect("a phone's page row: four buttons, none over the name, the file name readable", baris, { tombol: 4, tertimpa: 0, keluar: 0, nama: true });
    expect("under three hours: the countdown warns", await p.$eval('.mtp-jen [role="timer"]', (e) => { const i = document.createElement("i"); i.style.color = "var(--warn)"; e.append(i); const w = getComputedStyle(i).color; i.remove(); return getComputedStyle(e.querySelector("dd")).color === w; }), true); await close();
    mulai4(); const buru = { ...BURU, keadaan: "main", terdaftar: false, kelompok: { ...BURU.kelompok, anggota: [{ nama: "Aldi", aku: true, peran: null, hadir: true }, { nama: "Bella", aku: false, peran: "pengintai", hadir: false }, { nama: "Cahya", aku: false, peran: null, hadir: false }] } };
    ({ p, close } = await start("praktikan", "/modules/4?step=hunt", { ...D, wait: ".buru-kru", before: (p) => palsu(p, () => buru) }));
    expect("in without a role, gone with one, never in", await all(p, ".buru-kru li"), ["Aldi (kamu) Masuk", "Bella Pengintai · Belum masuk", "Cahya Belum masuk"]);
    expect("not on the list: said while the hunt runs", await p.locator("#modsteps-panel .gbanner--warn").filter({ visible: true }).count(), 1); await close();
  },
  async hunt() {
    mulai4(); const buru = { ...BURU, keadaan: "belum" }; let { p, close } = await start("praktikan", "/modules/4?step=hunt", { ...D, before: (p) => palsu(p, () => buru) }); const h2 = () => all(p, "#modsteps-panel h2");
    expect("waiting: said, with the hotspot to prepare", [await until(async () => (await h2()).join("|"), "Perburuan belum dimulai|Siapkan hotspot sekarang"), await txt(p, "#modsteps-panel .badge"), await n(p, ".buru-tips li")], ["Perburuan belum dimulai|Siapkan hotspot sekarang", "Menunggu asisten", 3]);
    const android = await txt(p, ".buru-tips"); await click(p, ".buru-hp .seg button", { hasText: "iPhone" }); expect("iPhone has its own three", [(await txt(p, ".buru-tips")) !== android, (await txt(p, ".buru-tips")).includes("Maksimalkan Kompatibilitas")], [true, true]);
    Object.assign(buru, { keadaan: "tunggu", pcTerhubung: false }); await gema(p); expect("the PC is silent", await until(async () => ((await txt(p, "#modsteps-panel")) ?? "").includes("Server perburuan di PC Server belum melapor. Tanyakan ke asistenmu."), true), true);
    await click(p, "#modsteps-panel .btn", { hasText: "Cek Hunter di Live" }); await sleep(300); expect("Live is still to come: said, not opened", [await kini(p), (await txt(p, ".stp__msg")) !== ""], ["hunt", true]);
    Object.assign(buru, { keadaan: "buka", pcTerhubung: true, terdaftar: false, kunciLama: true }); await gema(p);
    expect("open: two steps and the crew", await until(async () => (await h2()).join("|"), "Nyalakan hotspot di satu HP|Buka perburuan di HP|Kelompokmu"), "Nyalakan hotspot di satu HP|Buka perburuan di HP|Kelompokmu");
    expect("name, password and board key", await all(p, ".buru-salin b"), ["IRIS-G1", "vela-4821", "a1b2c3d4", "hunt.irisiotlab.com/m/abc"]);
    await p.context().grantPermissions(["clipboard-read", "clipboard-write"]); await click(p, '[aria-label="Salin sandi"]'); expect("copied, by its name", [await toast(p, "Sandi disalin."), await p.evaluate(() => navigator.clipboard.readText())], ["Sandi disalin.", "vela-4821"]);
    expect("both warnings", await all(p, "#modsteps-panel .gbanner--warn p"), ["NIM-mu belum ada di daftar perburuan. Minta asisten memperbarui roster di Persiapan.", "PC menolak kunci yang dikirim papanmu. Tempel kunci di atas ke HUNT_KEY, lalu unggah ulang Hunter dan Beacon."]);
    expect("a QR and the link", [await p.getAttribute(".buru-qr", "aria-label"), await p.getAttribute("#modsteps-panel a", "href")], ["QR halaman perburuan", "https://hunt.irisiotlab.com/m/abc"]);
    expect("who is in", [await txt(p, ".buru-kru .badge"), await all(p, ".buru-kru li")], ["2 dari 4 masuk", ["Aldi (kamu) Pemandu", "Bella Pengintai", "Cahya Belum masuk", "Dewi Belum masuk"]]);
    Object.assign(buru, { hotspot: null, wifi: { ssid: "IRIS_IOT", sandi: "lab-2026", qr: "WIFI:S:IRIS_IOT;;" }, terdaftar: true, kunciLama: false }); await gema(p); expect("the lab's own Wi-Fi instead: a QR to join it", await until(() => n(p, ".buru-qr"), 2), 2);
    Object.assign(buru, { hotspot: BURU.hotspot, wifi: null, keadaan: "main", berjalan: 845 }); await gema(p);
    expect("running: the ladder stands on Panas", [await until(() => txt(p, '.buru-panas [aria-current="step"]'), "Panas"), await n(p, ".buru-panas li"), (await all(p, "#modsteps-panel .figs dd"))], ["Panas", 5, ["14:05", "2 / 5", "1"]]);
    expect("the way in stays, folded", [await n(p, ".buru-masuk"), await n(p, ".buru-masuk[open]")], [1, 0]); await click(p, ".buru-masuk > summary"); expect("and unfolds", await p.locator(".buru-masuk .buru-qr").isVisible(), true); expect("1920 fits", await wide(p), 0);
    Object.assign(buru, { keadaan: "selesai", kelompok: { ...BURU.kelompok, status: "menang", durasi: 1080 }, penghargaan: [{ kunci: "podium", posisi: 1 }, { kunci: "pendekat_tercepat" }], peristiwa: [{ kind: "zona", heat: "sejuk", at: "10:12:03", t: 183, grup: 1 }, { kind: "ditemukan", at: "10:27:00", t: 1080, grup: 1 }] }); await gema(p);
    expect("found: figures, awards, history by time since the start", [await until(() => txt(p, "#modsteps-panel h2"), "Beacon ditemukan"), await all(p, "#modsteps-panel .figs dd"), await all(p, ".buru-hadiah .badge"), await all(p, ".buru-riwayat li")], ["Beacon ditemukan", ["18:00", "2 / 5", "1"], ["Podium 1", "Pendekat Tercepat"], ["3:03 Masuk zona Sejuk", "18:00 Beacon ditemukan"]]);
    Object.assign(buru, { kelompok: { ...BURU.kelompok, status: "main", rank: null, durasi: null, klaimKe: null }, penghargaan: [], peristiwa: [] }); await gema(p); expect("not found", [await until(() => txt(p, "#modsteps-panel h2"), "Belum ketemu"), (await txt(p, "#modsteps-panel")).includes("Belum ada penghargaan untuk kelompokmu."), (await txt(p, "#modsteps-panel")).includes("Belum ada peristiwa.")], ["Belum ketemu", true, true]);
    await close(); buru.keadaan = "buka"; ({ p, close } = await start("praktikan", "/modules/4?step=hunt", { ...D, w: 390, h: 844, before: (p) => palsu(p, () => buru) })); await until(() => n(p, ".buru-qr"), 1); expect("a phone fits", await wide(p), 0); await close();
    let rusak = true; ({ p, close } = await start("praktikan", "/modules/4?step=hunt", { ...D, before: (p) => p.route("**/api/session/perburuan*", (r) => (rusak ? r.fulfill({ status: 500, json: { ok: false } }) : r.fulfill({ json: buru }))) })); expect("failing says so", await until(() => n(p, "#modsteps-panel :is(.sv--error, .errview)"), 1, 9000), 1); rusak = false; await click(p, "#modsteps-panel :is(.sv, .errview) .btn"); expect("and comes back", await until(() => n(p, ".buru-qr"), 1), 1); await close();
  },
});
