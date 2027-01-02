// The frame of the Panitia's panel (phase 3e, Task 3): the rail, its addresses, the practice bar, "Oprec tampil", and the ways it says no.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-rangka.mjs [scenario ...]
import { all, click, clock, dlg, expect, fresh, n, run, sleep, sql, start, txt, until, wide } from "./kit.mjs";
import { caasBaru, sebagai } from "./caas-kit.mjs";
import { BASE } from "../../lib.mjs";

const PANEL = "/recruitment/panel", REL = ".pan-rel a", H1 = "main h1", H2 = ".pan-tahap h2";
const rel = (p) => all(p, `${REL} > span:not(.pan-tanda):not(.small):not(.n)`);
const kini = (p) => txt(p, `${REL}[aria-current] > span:not(.pan-tanda):not(.small):not(.n)`);
const buka = async (role, url = PANEL, x = {}) => { const s = await start(role, url, x); await until(() => n(s.p, REL), undefined, 12000); await until(() => n(s.p, ".pan-rangka .sv--loading"), 0, 12000); return s; };
const baris = (p, nama) => p.locator(REL, { hasText: nama });
const alamat = (p) => new URL(p.url()).search;
const SEMUA = ["Ringkasan", "Kalender", "Kandidat", "Berkas", "First Meet", "Plotting", "Tes Tulis", "Wawancara", "Tubes", "Mengajar", "Penerimaan", "Bank Soal", "Panitia"];
const WAS = "999000000027";
/** WAS sits in this division of the live edition; null takes the seat away. */
const kursi = (d) => { sql(`delete from rec_committee where edition_id=1 and asisten_nim='${WAS}'`); if (d) sql(`insert into rec_committee (edition_id,asisten_nim,division,seated_by) values (1,'${WAS}','${d}','999000000001')`); };

await run({
  /** Who is not let in, a server that does not answer, no edition. */
  async gerbang() {
    fresh(); let s = await start("guest", PANEL); expect("signed out", await until(() => n(s.p, REL), 0), 0); expect("a way to sign in", (await txt(s.p, "main")).length > 20, true); await s.close();
    s = await start("praktikanLihat", PANEL); expect("a praktikan", await n(s.p, REL), 0); await s.close();
    let mati = true; s = await start("admin", PANEL, { before: (p) => p.route("**/api/recruitment/{edition,calendar}*", (r) => (mati ? r.abort() : r.continue())) }); expect("no answer: said", await until(() => txt(s.p, ":is(.sv--error, .errview) h2"), "Panel belum bisa dimuat", 12000), "Panel belum bisa dimuat"); mati = false; await click(s.p, "button", { hasText: "Coba Lagi" }); expect("Coba Lagi", await until(() => kini(s.p), "Ringkasan", 9000), "Ringkasan"); await s.close();
    sql("update rec_edition set status='draft' where id=1"); s = await start("admin", PANEL); expect("no edition", await until(() => txt(s.p, ".sv--empty h2"), "Belum ada Open Recruitment yang berjalan."), "Belum ada Open Recruitment yang berjalan."); await s.close();
  },
  /** Every seat's own rail. */
  async kursi() {
    fresh(); let s = await buka("admin"); expect("full rights", await rel(s.p), SEMUA); expect("the head", [await txt(s.p, H1), await txt(s.p, ".ph .eyebrow")], ["Panel Panitia", "Oprec 2026 · Akses penuh"]); expect("one h1, nothing beside the screen", [await n(s.p, "h1"), await wide(s.p)], [1, 0]); await s.close();
    const punya = { wakil: SEMUA.filter((x) => !["Berkas", "First Meet", "Plotting", "Tes Tulis", "Bank Soal"].includes(x)), akademik: SEMUA.filter((x) => x !== "First Meet"), acara: SEMUA.filter((x) => !["Plotting", "Bank Soal"].includes(x)), logistik: SEMUA.filter((x) => !["First Meet", "Plotting", "Bank Soal"].includes(x)), pdd: SEMUA.filter((x) => !["First Meet", "Plotting", "Bank Soal"].includes(x)) };
    for (const [d, ada] of Object.entries(punya)) { kursi(d); s = await buka("asisten"); expect(d, await rel(s.p), ada); if (d === "wakil") { await baris(s.p, "Wawancara").click(); expect("without the right there is no Cutting tab", await s.p.locator('[role="tab"]', { hasText: "Cutting" }).count(), 0); } await s.close(); }
    kursi(null); s = await buka("asisten"); expect("an Asisten without a seat", [(await rel(s.p)).filter((x) => x !== "Tes Tulis"), await kini(s.p), await txt(s.p, ".ph .eyebrow"), await n(s.p, ".pan-tampil")], [["Kalender", "Wawancara", "Tubes", "Mengajar"], "Kalender", "Oprec 2026 · Asisten", 0]); await s.close();
  },
  /** Every row opens its part; Back walks through them; v1's addresses still land. */
  async alamat() {
    fresh(); const { p, close } = await buka("admin"); const salah = [];
    for (const x of SEMUA) { await baris(p, x).first().click(); await until(() => kini(p), x); await until(() => n(p, ".pan-rangka .sv--loading"), 0, 9000); if ((await kini(p)) !== x || (await p.locator(".pan-rangka__isi").innerText()).trim().length < 20) salah.push(x); } expect("each part opens with something in it", salah, []);
    await baris(p, "Tes Tulis").click(); await click(p, '[role="tab"]', { hasText: "Cutting" }); expect("a stage's Cutting has an address", [alamat(p), await txt(p, H2)], ["?bagian=tes&tab=cutting", "Tes Tulis"]); await p.goBack(); expect("Back: the stage", await until(() => txt(p, '[role="tab"][aria-selected="true"]'), "Pelaksanaan"), "Pelaksanaan"); await p.goBack(); expect("Back: the part before", await until(() => kini(p), "Panitia"), "Panitia");
    expect("the tab's title names the part", await p.title(), /^Panitia · Panel Panitia/); await close();
    for (const [lama, nama, tab] of [["?bagian=cutting&cut=tes_tulis", "Tes Tulis", "Cutting"], ["?bagian=cutting&cut=berkas", "Berkas", undefined], ["?bagian=cutting", "Berkas", undefined], ["?bagian=wawancara", "Wawancara", "Pelaksanaan"], ["?bagian=apa", "Ringkasan", undefined]]) { const s = await buka("admin", PANEL + lama); expect(lama, [await kini(s.p), (await txt(s.p, '.pan-tahap [role="tab"][aria-selected="true"]')) ?? undefined], [nama, tab]); await s.close(); }
  },
  /** The marks and notes follow the calendar and the locks. */
  async tanda() {
    fresh(); clock("10:00"); const admin = await sebagai("admin"), a = await caasBaru(admin, "101012300431"); sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked,reveal_at) values (${a.id},'berkas','lolos',true,'2026-11-11T12:00+07'),(${a.id},'tes_tulis','lolos',true,'2026-12-05T12:00+07')`);
    const { p, close } = await buka("admin"); const st = async (x) => [await baris(p, x).locator(".pan-tanda").getAttribute("aria-label"), (await baris(p, x).locator(".small").count()) ? await baris(p, x).locator(".small").innerText() : null];
    expect("announced", await st("Berkas"), ["Selesai", "1 lolos"]); expect("sealed", await st("Tes Tulis"), ["Berjalan", "Hasil terkunci"]); expect("today", await st("Wawancara"), ["Berjalan", "Wawancara hari ini"]); expect("ahead", await st("Mengajar"), ["Belum mulai", "mulai 22 Des"]); expect("how many candidates", await txt(p, `${REL} .n`), "1");
    await baris(p, "Wawancara").click(); expect("the stage's own dates", await txt(p, ".pan-tahap .small"), /^1 Desember sampai \d+ Desember · Cutting .* · diumumkan 11 Desember/); await close();
  },
  /** Panitia without a test room see its Cutting, with no tab that leads nowhere; the edition may close while the panel is open. */
  async tanpaRuang() {
    fresh(); sql("truncate rec_exam_room cascade"); kursi("pdd"); let s = await buka("asisten", PANEL + "?bagian=tes"); expect("Cutting, no dead tab", [await txt(s.p, H2), await s.p.locator('.pan-tahap [role="tab"]').count(), (await txt(s.p, ".pan-rangka__isi")).length > 20], ["Tes Tulis", 0, true]); await s.close();
    let tutup = false; s = await buka("admin", PANEL, { before: (p) => p.route("**/api/recruitment/edition*", async (r) => { const j = await (await r.fetch()).json(); await r.fulfill({ json: tutup ? { ...j, edition: null, rights: null, seat: null } : j }); }) }); await click(s.p, ".pan-tampil"); tutup = true; await dlg(s.p, "Sembunyikan Oprec"); expect("a closed edition is said, the page does not break", await until(() => txt(s.p, ".sv--empty h2"), "Belum ada Open Recruitment yang berjalan."), "Belum ada Open Recruitment yang berjalan."); await s.close();
  },
  /** A result locked by a colleague shows on the rail without a reload. */
  async kunciLangsung() {
    fresh(); clock("10:00"); const admin = await sebagai("admin"), a = await caasBaru(admin, "101012300432"), b = await caasBaru(admin, "101012300433"); sql(`update rec_candidate set status='approved' where id in (${a.id},${b.id})`); const { p, close } = await buka("admin", PANEL); const st = () => baris(p, "Tes Tulis").locator(".small").innerText(); await sleep(1500); sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked,reveal_at) values (${a.id},'tes_tulis','lolos',true,'2026-12-05T12:00+07')`); expect("a proposal goes through", (await admin("propose", { stage: "berkas", items: [{ id: b.id, proposal: "lolos" }] })).s, 200); expect("the rail follows", await until(st, "Hasil terkunci", 9000), "Hasil terkunci"); await close();
  },
  /** Oprec tampil: hidden and shown again; read only without the right. */
  async tampil() {
    fresh(); let s = await buka("admin"); const { p } = s; expect("shown", await txt(p, ".pan-tampil"), "Oprec tampil"); await click(p, ".pan-tampil"); await dlg(p, "Tutup"); expect("closing changes nothing", await txt(p, ".pan-tampil"), "Oprec tampil");
    await click(p, ".pan-tampil"); await dlg(p, "Sembunyikan Oprec"); expect("hidden", await until(() => txt(p, ".pan-tampil"), "Oprec disembunyikan"), "Oprec disembunyikan"); expect("a visitor sees nothing", (await (await fetch(`${BASE}/api/recruitment/edition`)).json()).edition, null);
    await click(p, ".pan-tampil"); await dlg(p, "Tampilkan Oprec"); expect("shown again", await until(() => txt(p, ".pan-tampil"), "Oprec tampil"), "Oprec tampil"); await s.close();
    kursi("pdd"); s = await buka("asisten"); await click(s.p, ".pan-tampil"); expect("PDD reads it only", [await n(s.p, "dialog[open] .btn"), (await txt(s.p, "dialog[open]")).includes("Hanya Ketua, Akademik dan Admin yang bisa mengubahnya.")], [1, true]); await s.close();
  },
  /** The practice bar: both sides, the menu, and out again. */
  async latihan() {
    fresh(); const { p, close } = await buka("latihanPanel"); expect("the bar", [await txt(p, ".pan-lat .badge"), await all(p, ".pan-lat .seg button")], ["Mode Latihan", ["Panitia", "CaAs"]]);
    const menu = async (x) => { await click(p, ".pan-lat .btn", { hasText: "Latihan" }); if (x) await click(p, ".menu11__i", { hasText: x }); }; await menu(); expect("its menu", await all(p, ".menu11__i"), ["Lompat ke Tahap", "Mulai Ulang", "Samakan dengan Oprec Asli", "Siapkan dari Daftar Asisten", "Keluar Mode Latihan"]); await p.keyboard.press("Escape");
    await menu("Siapkan dari Daftar Asisten"); expect("prepared: said", await until(async () => /\d+ Asisten dari database disiapkan/.test(await p.$$eval(".toast__msg", (x) => x.at(-1)?.innerText ?? "")), true), true);
    await menu("Mulai Ulang"); expect("asked first", await txt(p, "dialog[open] h2"), "Mulai Ulang Latihan?"); await dlg(p, "Batal"); await menu("Lompat ke Tahap"); await p.locator("dialog[open] select").selectOption("wawancara"); await Promise.all([p.waitForNavigation(), dlg(p, "Lompat")]); expect("jumped", await until(() => sql("select count(*) from rec_stage_result r join rec_candidate c on c.id=r.candidate_id where c.edition_id<>1 and r.stage='tes_tulis' and r.locked") !== "0", true), true);
    await until(() => n(p, ".pan-lat"), 1, 9000); await Promise.all([p.waitForNavigation(), click(p, ".pan-lat .seg button", { hasText: "CaAs" })]); expect("the CaAs side", await until(() => p.evaluate(() => location.pathname), "/recruitment"), "/recruitment"); await until(() => n(p, ".pan-lat"), 1, 9000); await Promise.all([p.waitForNavigation(), menu("Keluar Mode Latihan")]); expect("out", await until(() => n(p, ".pan-lat"), 0), 0); await close();
  },
  /** A phone and a small laptop: the strip shows the open part, nothing beside the screen on any part. */
  async kecil() {
    fresh(); { const { p, close } = await buka("latihanPanel"); const kotak = (s) => p.locator(s).first().boundingBox(); const [k, r, i, b] = [await kotak(".pan-kepala"), await kotak(".pan-rel"), await kotak(".pan-rangka__isi"), await kotak(".pan-lat")]; expect("1920: the rail beside the part, the head and the practice bar as wide as both", [Math.round(r.width), r.x + r.width < i.x, Math.abs(r.y - i.y) < 2, Math.abs(k.width - b.width) < 2, Math.abs(i.x + i.width - k.x - k.width) < 2], [240, true, true, true, true]); await close(); }
    const lebar = [];
    for (const [w, h] of [[390, 844], [820, 1180], [1366, 768]]) { const { p, close } = await buka("admin", `${PANEL}?bagian=penerimaan`, { w, h }); if (w >= 1100) { await p.mouse.wheel(0, 200); await p.waitForTimeout(400); } const b = await p.locator(`${REL}[aria-current]`).boundingBox(); expect(`${w}: the open part is in sight`, b.x >= 0 && b.x + b.width <= w && b.y + b.height <= h, true); for (const x of ["Ringkasan", "Kalender", "Kandidat", "Berkas", "Tes Tulis", "Panitia"]) { await baris(p, x).first().click(); await until(() => kini(p), x); await until(() => n(p, ".pan-rangka .sv--loading"), 0, 9000); if (await wide(p)) lebar.push(`${w} ${x} ${await wide(p)}`); } await close(); }
    expect("nothing sticks out", lebar, []);
  },
});
