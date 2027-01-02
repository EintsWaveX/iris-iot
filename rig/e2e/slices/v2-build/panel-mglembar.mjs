// The Mengajar sheet of one CaAs (phase 3k): written together by its pair, sent once, taken back by a control seat only.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-mglembar.mjs [scenario ...]
import { all, click, dlg, expect, n, run, sleep, sql, start, txt, until, wide } from "./kit.mjs";
import { atur, BAR, buka as baca, huruf, jam, kasus, lembar, M, malam, orang, pasang, sesi, taruh, tulis, WAS } from "./ajar-kit.mjs";

const L = ".pan-lw", D = "dialog.dlg[open]";
const buka = async (c, role = "asisten", lain = "", x = {}) => { const s = await start(role, `/recruitment/panel?bagian=mengajar&lembar=${c.id}${lain}`, x); await until(() => n(s.p, `${L} h2, ${L}__gagal :is(.sv, .errview) h2`).then((a) => a > 0), true, 9000); return s; };
const isi = (c, k = "answers") => JSON.parse(sql(`select coalesce((select to_json(${k})::text from rec_sheet_shared where candidate_id=${c.id} and stage='${M}'),'null')`));
const tab = (p, t) => click(p, `${L} [role=tab]`, { hasText: t });
const status = (p) => txt(p, `${L} .savebar [role=status]`), tersimpan = (p) => until(() => status(p).then((x) => /tersimpan/.test(x)), true, 6000);
const skor = (p, k, v) => p.locator(`${L} [data-key="${k}"] .seg button`, { hasText: String(v) }), kirimBtn = (p) => p.locator(`${L} .savebar .btn--primary, ${L} .savebar .btn--hold`);
const tahan = async (p) => { const b = p.locator(`${L} .savebar .btn--hold`); await b.focus(); await p.keyboard.down("Enter"); await sleep(1500); await p.keyboard.up("Enter"); };
const param = (p, k) => new URL(p.url()).searchParams.get(k), rapi = (x) => (x ?? "").replace(/\s+/g, " ").trim();
const siap = async (n_ = 1, t) => { const m = await malam(n_, t); await pasang(m.admin, m.s, m.k[0], [WAS, BAR]); return m; };
/** Every group of Tahap Kedua asked, so nothing is open. */
const tanyaSemua = async (admin) => { const t = (await admin("settings")).settings.find((x) => x.key === M).value; return Object.fromEntries(t.questions.map((q) => [`_t:${q.id}`, "1"])); };

await run({
  /** From my sessions into the sheet: scores, an explanation, the free text; all of it stored by itself and still there after a reload. */
  async tulis() {
    const { admin, k: [a] } = await siap(); await atur(admin, (v) => { v.isi.A = "Kanal contoh A"; }, "varian"); sql(`update rec_slot_assignment set varian='A' where candidate_id=${a.id} and stage='${M}'`);
    const { p, close } = await start("asisten", "/recruitment/panel?bagian=mengajar&iv=mine"); await click(p, ".pan-ivslot .btn", { hasText: "Buka Lembar" }); await until(() => n(p, `${L} .pan-lmskor`).then((x) => x > 0), true, 9000);
    expect("who, where and when", [await txt(p, `${L} h2`), rapi(await txt(p, `${L}__siapa`)).includes("P313 · Selasa, 22 Desember 2026, 18:30 sampai 19:45"), param(p, "lembar")], ["Ayu Contoh", true, String(a.id)]);
    const T = (await admin("settings")).settings.find((x) => x.key === M).value; expect("a row for each of the form, no score out of 100", [await n(p, `${L} .pan-lmskor`), (await txt(p, L)).includes("/100")], [T.params.length, false]);
    expect("the variant and its configuration, beside the questions of the first module", [await txt(p, `${L} .pan-mghuruf`), rapi(await txt(p, `${L} .pan-lmacuan`)).includes("Kanal contoh A"), await n(p, `${L} .pan-lmtanya li`)], ["A", true, T.ajar.modul[0].isi.filter((x) => x.tanya).length]);
    await click(p, `${L} .pan-lmacuan .seg button`, { hasText: "2" }); expect("another module", await n(p, `${L} .pan-lmtanya li`), T.ajar.modul[1].isi.filter((x) => x.tanya).length);
    await skor(p, "n1", 4).click(); await skor(p, "n2", 2).click(); await skor(p, "n2", 2).click(); await p.locator(`${L} [data-key="n1"] summary`).click(); await p.locator(`${L} [data-key="n1"] textarea`).fill("Papan dipakai baik."); await p.locator(`${L} [data-key="_info"] textarea`).fill("Suaranya pelan."); await tersimpan(p);
    await until(() => isi(a)._info, "Suaranya pelan."); expect("stored; a second press takes a score back", [isi(a)["_s:n1"], isi(a)["_s:n2"] || "", isi(a, "concl").n1, isi(a)._info], ["4", "", "Papan dipakai baik.", "Suaranya pelan."]);
    await p.reload(); await until(() => n(p, `${L} .pan-lmskor`).then((x) => x > 0), true, 9000); expect("there after a reload, the explanation open", [await skor(p, "n1", 4).getAttribute("aria-pressed"), await p.locator(`${L} [data-key="n1"] textarea`).isVisible(), await p.locator(`${L} [data-key="n2"] textarea`).isVisible()], ["true", true, false]);
    await click(p, ".pan-ivbalik"); expect("back to my sessions", [await until(() => n(p, ".pan-ivslot").then((x) => x > 0), true), param(p, "lembar")], [true, null]); await close();
  },
  /** One clock for both screens: it counts down from the minutes of the form, Jeda stops it for everybody. */
  async jam() {
    const { k: [a] } = await siap(), bar = await orang(BAR); const { p, close } = await buka(a, "asisten", ""), kini = () => txt(p, `${L} [role=timer] b`);
    expect("not started", [await n(p, `${L} [role=timer]`), await n(p, `${L} .pan-lmrencana li`)], [0, 3]); await click(p, `${L} .btn`, { hasText: "Mulai Mengajar" }); expect("it runs", await until(async () => /^59:5\d$/.test(await kini()), true, 6000), true); expect("the first part of the plan is on", rapi(await txt(p, `${L} .pan-lmrencana [aria-current]`)).startsWith("Presentasi dan jurnal"), true);
    await click(p, `${L} .btn`, { hasText: "Jeda" }); await until(() => /\|\d+$/.test(isi(a)?._jeda ?? ""), true, 5000); const henti = await kini(); await sleep(2200); expect("paused, and it stays put", [await kini(), await n(p, `${L} .btn >> text=Lanjut`)], [henti, 1]);
    const j = isi(a)._jeda, [lalu, sejak] = j.split("|").map(Number); await tulis(bar, a, { answers: { _jeda: `${lalu + 2000}|` } }); expect("my partner lets it run again", await until(async () => (await n(p, `${L} .btn >> text=Jeda`)) === 1, true, 6000), true); expect("a pause was on record", sejak > 0, true);
    sql(`update rec_sheet_shared set started_at = started_at - interval '61 minutes' where candidate_id=${a.id} and stage='${M}'`); await p.reload(); expect("past the time it counts up, in red", [await until(async () => /^\+\d+:\d\d$/.test((await kini()) ?? ""), true, 9000), await p.getAttribute(`${L} [role=timer]`, "data-nada")], [true, "danger"]); await close();
  },
  /** Notes with the time of the clock; theirs come in, a wrong one goes. */
  async catatan() {
    const { k: [a] } = await siap(), bar = await orang(BAR); await tulis(bar, a, { start: true }); const { p, close } = await buka(a, "asisten", ""); await p.fill(`${L} .pan-lmcatat input`, "Menegur dengan sopan"); await p.keyboard.press("Enter"); expect("noted with its time", [/^\d\d:\d\d Menegur dengan sopan/.test(await until(async () => rapi(await txt(p, `${L} .pan-lmnotes li`)).includes("Menegur") && rapi(await txt(p, `${L} .pan-lmnotes li`)), undefined, 1500).then(() => txt(p, `${L} .pan-lmnotes li`)).then(rapi)), await p.inputValue(`${L} .pan-lmcatat input`)], [true, ""]);
    await tersimpan(p); await tulis(bar, a, { answers: { "_n:zz": JSON.stringify({ t: "59:59", row: "", text: "Dari BAR" }) } }); expect("theirs comes in", await until(() => n(p, `${L} .pan-lmnotes li`), 2, 6000), 2); await p.locator(`${L} .pan-lmnotes li`).first().locator("button").click(); expect("mine is taken away, theirs stays", [await until(() => n(p, `${L} .pan-lmnotes li`), 1), rapi(await txt(p, `${L} .pan-lmnotes`)).includes("Dari BAR")], [1, true]); await until(() => Object.entries(isi(a)).filter(([k, v]) => k.startsWith("_n:") && v).length, 1, 5000); expect("on the server too", Object.entries(isi(a)).filter(([k, v]) => k.startsWith("_n:") && v).length, 1); await close();
  },
  /** A note still being typed: kept over the parts of the sheet, and to be read when the other sends meanwhile. */
  async setengah() {
    const { k: [a] } = await siap(), bar = await orang(BAR); await tulis(bar, a, { start: true }); const { p, close } = await buka(a, "asisten", ""), kotak = `${L} .pan-lmcatat input`; await p.fill(kotak, "Belum selesai diketik"); await p.locator(`${L} [role=tab]`).nth(1).click(); await p.locator(`${L} [role=tab]`).nth(0).click(); expect("still in the box", await p.inputValue(kotak), "Belum selesai diketik");
    await tulis(bar, a, { verdict: "lolos" }); await bar("iv-sheet-send", { stage: M, id: a.id }); expect("the other sent it", await until(() => n(p, `${L} .pan-lmterkirim`), 1, 8000), 1); expect("the text is still there to copy, not to add", [await p.inputValue(kotak).catch(() => null), await p.locator(kotak).getAttribute("readonly").catch(() => null) !== null, await n(p, `${L} .pan-lmcatat button`)], ["Belum selesai diketik", true, 0]); await close();
  },
  /** The second part: what each group asks for, what was asked, one answer per group; the group for Angkatan 24 only for them. */
  async kedua() {
    const { admin, s, k: [a, b] } = await siap(2); await pasang(admin, s, b, [WAS, BAR]); sql(`update rec_candidate set biodata = biodata || '{"angkatan":2024,"mkIot":true}' where id=${b.id}`); const { p, close } = await buka(a, "asisten", "&langkah=kedua"); const g = (k) => p.locator(`${L} .pan-lmgrup[data-key="${k}"]`);
    expect("the rule of a group", [rapi(await g("hardware").locator(".badge").first().innerText()), rapi(await g("tubes").locator(".badge").first().innerText())], ["0 dari 2 pertanyaan", "0 dari 5 pertanyaan"]); await g("hardware").locator("input").nth(0).check(); await g("hardware").locator("input").nth(1).check(); await g("hardware").locator("textarea").fill("Menjawab runtut."); await tersimpan(p);
    expect("enough asked", [rapi(await g("hardware").locator(".badge").first().innerText()), await n(p, `${L} .pan-lmgrup .badge--ok`)], ["2 dari 2 pertanyaan", 1]); await until(() => isi(a)["_j:hardware"], "Menjawab runtut."); expect("stored", [isi(a)["_t:hw1"], isi(a)["_t:hw2"], isi(a)["_j:hardware"]], ["1", "1", "Menjawab runtut."]); expect("the tab counts the groups still open", [await txt(p, `${L} [role=tab][aria-selected=true] .n`), await g("a24").count()], [String((await n(p, `${L} .pan-lmgrup`)) - 1), 0]); await close(); const x = await buka(b, "asisten", "&langkah=kedua"); expect("Angkatan 24 with the IoT course: one group more", await n(x.p, `${L} .pan-lmgrup[data-key="a24"]`), 1); await x.close();
  },
  /** Sending: no Kelolosan leads to it, open groups are listed once, then it goes; both examiners read it from then on. */
  async kirim() {
    const { k: [a] } = await siap(); const { p, close } = await buka(a, "asisten", "&langkah=hasil"); await kirimBtn(p).click(); expect("no Kelolosan: said, and the choice has the focus", [rapi(await txt(p, `${L} [role=alert]`)).includes("Pilih Kelolosan"), await until(() => p.evaluate(() => !!document.activeElement?.closest('[data-key="verdict"]')), true, 2000)], [true, true]);
    await click(p, `${L} [data-key="verdict"] button`, { hasText: "Lolos" }); await p.locator(`${L} [data-key="other"] textarea`).fill("Mengajar jelas."); await tersimpan(p); await kirimBtn(p).click(); expect("what is still open, by group", [(await n(p, `${L} .pan-lmkurang li`)) >= 5, rapi(await txt(p, `${L} .pan-lmkurang`)).includes("Hardware")], [true, true]); expect("nothing sent yet", sql(`select sent_at is null from rec_sheet_shared where candidate_id=${a.id} and stage='${M}'`), "t");
    await click(p, `${L} .savebar .btn`, { hasText: "Kirim dengan Catatan Ini" }); expect("sent, by whom", await until(async () => /Dikirim WAS/.test(rapi(await txt(p, `${L} .pan-lmterkirim`))), true, 6000), true); expect("only to read now, and not mine to open", [await n(p, `${L} textarea:not([readonly])`), await n(p, `${L} .btn >> text=Buka Lagi`), await kirimBtn(p).count()], [0, 0, 0]); await close();
    const k = await buka(a, "admin", "&langkah=hasil"); await click(k.p, `${L} .btn`, { hasText: "Buka Lagi" }); expect("a control seat opens it again", await until(() => n(k.p, `${L} .pan-lmterkirim`), 0, 6000), 0); expect("in the database too", sql(`select sent_at is null from rec_sheet_shared where candidate_id=${a.id} and stage='${M}'`), "t"); await k.close();
  },
  /** With everything asked, it is a hold and one step. Scores that are required lead to the first empty row. */
  async lengkap() {
    const { admin, k: [a] } = await siap(), was = await orang(WAS); await tulis(was, a, { answers: await tanyaSemua(admin), verdict: "ragu" }); await atur(admin, (v) => { v.ajar.wajibNilai = false; }); const { p, close } = await buka(a, "asisten", "&langkah=hasil"); expect("nothing open: a hold", [await n(p, `${L} .savebar .btn--hold`), await n(p, `${L} .pan-lmkurang`)], [1, 0]); await tahan(p); expect("sent", await until(() => n(p, `${L} .pan-lmterkirim`), 1, 6000), 1); await close();
  },
  /** Two people in one sheet, and one of them sends while the other still types. */
  async berdua() {
    const { k: [a] } = await siap(), bar = await orang(BAR); const { p, close } = await buka(a, "asisten", "&langkah=hasil"), kotak = p.locator(`${L} [data-key="other"] textarea`); await kotak.pressSequentially("Dari WAS ", { delay: 20 }); await tulis(bar, a, { ba: "Dari BAR", answers: { "_s:n3": "5" } }); expect("theirs came in, mine is untouched", [await until(() => p.locator(`${L} [data-key="ba"] textarea`).inputValue(), "Dari BAR", 6000), await kotak.inputValue()], ["Dari BAR", "Dari WAS "]); await tab(p, "Mengajar"); expect("their score too", await skor(p, "n3", 5).getAttribute("aria-pressed"), "true"); await tab(p, "Hasil"); await tersimpan(p);
    // Theirs goes in while my last words are on the way.
    let tahanDulu = true; await p.route("**/api/recruitment/iv-sheet-save", async (r) => { while (tahanDulu) await sleep(50); await r.continue(); }); await kotak.press("Control+End"); await kotak.pressSequentially("lagi"); await sleep(400); await lembar(bar, a, "lolos", { other: undefined }); tahanDulu = false; expect("said, and my words are there to copy", [await until(async () => rapi(await txt(p, `${L} .pan-catat[role=alert]`)).includes("baru saja dikirim"), true, 6000), await kotak.inputValue()], [true, "Dari WAS lagi"]); expect("by whom", await until(async () => /Dikirim BAR/.test(rapi(await txt(p, `${L} .pan-lmterkirim`))), true, 6000), true); await close();
  },
  /** Out, or on to the Susulan: a state of its own instead of the sheet, and the way back; on the Susulan day the sheet is open again. */
  async gugur() {
    const { admin, k: [a, b] } = await siap(2, "12-22T18:37"); await kasus(admin, a, { kind: "telat", minutes: 7 }); await kasus(admin, b, { kind: "absen", why: "sehat" }); const { p, close } = await buka(a, "admin"); expect("said, nothing to fill in", [rapi(await txt(p, `${L} .pan-lmkasus`)).includes("Gugur"), await n(p, `${L} [role=tab]`), await n(p, `${L} textarea`)], [true, 0, 0]); await click(p, `${L} .btn`, { hasText: "Buka Lembar Lagi" }); expect("the sheet is back", await until(() => n(p, `${L} .pan-lmskor`).then((x) => x > 0), true, 6000), true); await close();
    const i = await buka(b, "admin"); expect("excused: the makeup", [rapi(await txt(i.p, `${L} .pan-lmkasus`)).includes("Susulan"), await n(i.p, `${L} .btn >> text=Atur Susulan`)], [true, 1]); await i.close(); sql(`delete from rec_slot_assignment where candidate_id=${b.id} and stage='${M}'`); const s = sesi("12-26", "09:00", "10:15", 6, "P313"); taruh(b, s, "panitia", M); jam("12-26T09:05"); const u = await buka(b, "admin", "&lihat=1"); expect("on the Susulan day it is a sheet", await until(() => n(u.p, `${L} .pan-lmskor`).then((x) => x > 0), true, 6000), true); await u.close();
  },
  /** No connection: said, kept, sent when it is back; leaving meanwhile asks. */
  async putus() {
    const { k: [a] } = await siap(); const { p, close } = await buka(a, "asisten", "&langkah=hasil"), kotak = p.locator(`${L} [data-key="other"] textarea`); await kotak.pressSequentially("Awal."); await tersimpan(p); await p.route("**/api/recruitment/**", (r) => (r.request().method() === "POST" ? r.abort() : r.continue())); await kotak.pressSequentially(" Saat putus."); expect("said", await until(() => status(p), "Belum tersimpan, mencoba lagi", 6000), "Belum tersimpan, mencoba lagi"); await click(p, ".pan-ivbalik"); expect("leaving asks", await until(() => txt(p, `${D} h2`), "Belum tersimpan"), "Belum tersimpan"); await dlg(p, "Tetap di Sini"); await p.unroute("**/api/recruitment/**"); expect("sent by itself", await until(() => isi(a, "other"), "Awal. Saat putus.", 9000), "Awal. Saat putus."); await close();
  },
  /** The sign-in ran out while writing: nothing typed is lost, and it is stored once they are back. */
  async habis() {
    const { k: [a] } = await siap(); const { p, close } = await buka(a, "asisten", "&langkah=hasil"), kotak = p.locator(`${L} [data-key="other"] textarea`), kue = await p.context().cookies(); await kotak.pressSequentially("Awal."); await tersimpan(p); await p.context().clearCookies(); await kotak.pressSequentially(" Sesudah habis."); await sleep(3500);
    expect("the words stay, and it does not claim to have them", [await kotak.inputValue(), /tersimpan \d|Semua tersimpan/i.test(await status(p)), isi(a, "other")], ["Awal. Sesudah habis.", false, "Awal."]); await p.context().addCookies(kue); expect("signed in again: stored by itself", await until(() => isi(a, "other"), "Awal. Sesudah habis.", 12000), "Awal. Sesudah habis."); await close();
  },
  /** On a low screen: what is still open is not hidden behind the bar, and an open explanation does not push the scores aside. */
  async terlihat() {
    const { k: [a] } = await siap(); const { p, close } = await buka(a, "asisten", "", { w: 1366, h: 700 }), kiri = (k) => skor(p, k, 1).boundingBox().then((b) => Math.round(b.x)); await p.locator(`${L} [data-key="n1"] summary`).click(); await sleep(200); expect("the scores stand in one line", await kiri("n1"), await kiri("n2"));
    await tab(p, "Hasil"); await p.locator(`${L} [data-v="lolos"]`).click(); await tersimpan(p); await p.evaluate(() => scrollTo(0, 0)); await kirimBtn(p).click(); await sleep(900); const kotak = await p.locator(`${L} .pan-lmkurang`).boundingBox(), bar = await p.locator(`${L} .savebar`).boundingBox(); expect("the list is above the bar", kotak.y >= 60 && kotak.y + kotak.height <= bar.y + 1, true); await close();
  },
  /** To read only, for a control seat; and a sheet that is not mine says so. */
  async baca() {
    const { k: [a, b] } = await siap(2); await tulis(await orang(WAS), a, { answers: { "_s:n1": "3" }, other: "Isi." }); const { p, close } = await buka(a, "admin", "&lihat=1"); expect("their score, nothing to press", [await skor(p, "n1", 3).getAttribute("aria-pressed"), await skor(p, "n1", 3).isDisabled(), await n(p, `${L} textarea:not([readonly])`), await status(p)], ["true", true, 0, "Hanya dilihat"]); await click(p, `${L} .btn`, { hasText: "Ubah Lembar" }); expect("to change it, asked for", await until(() => skor(p, "n1", 3).isEnabled(), true), true); await close(); const x = await buka(b); expect("not mine", await until(() => txt(x.p, `${L}__gagal h2`), "Lembar ini bukan bagianmu", 6000), "Lembar ini bukan bagianmu"); await x.close();
  },
  /** On a phone the questions of the modules are a part of their own, and nothing is wider than the screen. */
  async ponsel() {
    const { k: [a] } = await siap(); const { p, close } = await buka(a, "asisten", "", { w: 390, h: 844 }); expect("four parts", (await all(p, `${L} [role=tab]`)).map((x) => rapi(x).replace(/ \d+$/, "")), ["Mengajar", "Tahap Kedua", "Hasil", "Acuan"]); for (const t of ["Mengajar", "Tahap Kedua", "Hasil", "Acuan"]) { await tab(p, t); await sleep(200); expect(`${t}: not wider than the screen`, await wide(p), 0); } expect("the questions are there", (await n(p, `${L} .pan-lmtanya li`)) > 0, true); await close();
  },
});
