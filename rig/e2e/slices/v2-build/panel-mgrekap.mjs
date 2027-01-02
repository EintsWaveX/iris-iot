// The panel's Mengajar, its recap (phase 3k): every sheet in one list, sending it to the Cutting and taking it back, and what the Cutting then shows.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-mgrekap.mjs [scenario ...]
import { all, click, expect, n, rig, run, sleep, sql, start, txt, until, wide } from "./kit.mjs";
import { hasil, sebagai } from "./caas-kit.mjs";
import { atur, BAR, buka as lembarnya, kasus, lembar, M, malam, orang, pasang, WAS } from "./ajar-kit.mjs";

const P = ".pan-mgrekap", D = "dialog[open]", C = ".pan-cut";
const buka = async (x = {}, role = "admin") => { const s = await start(role, "/recruitment/panel?bagian=mengajar&iv=rekap", x); await until(() => n(s.p, P), 1, 9000); await until(() => n(s.p, `${P} .sv--loading`), 0, 9000); return s; };
const bilang = (p, teks) => until(() => p.$$eval(".toast__msg", (x) => x.map((e) => e.innerText).join(" | ")).then((x) => x.includes(teks)), true);
const nama = (p, di = P) => all(p, `${di} tbody .row11 b`), baris = (p, nm, di = P) => p.locator(`${di} tbody tr`, { hasText: nm }), isi = (l) => l.innerText().then((x) => x.replace(/\s+/g, " ").trim());
const angka = (p) => p.$$eval(`${P} .figs > div`, (x) => x.map((e) => e.innerText.replace(/\s+/g, " ").trim()));
/** Ayu Lolos, Bimo Cut, Citra Ragu-ragu, Dewi out for coming late; Eka's sheet is open unless `semua`. */
const isian = async (semua = false) => {
  const { admin, k, s } = await malam(5), [a, b, c, d, e] = k; for (const x of k) await pasang(admin, s, x, [WAS, BAR]); const was = await orang(WAS);
  await lembar(was, a, "lolos", { answers: { "_s:n1": "4", "_s:n2": "2", "_n:x": JSON.stringify({ t: "03:10", row: "", text: "Bertanya balik ke praktikan" }) }, concl: { n1: "Runtut dan jelas" }, ba: "Datang paling awal" }); await lembar(was, b, "cut"); await lembar(was, c, "ragu"); await kasus(was, d, { kind: "telat", minutes: 9 }); if (semua) await lembar(was, e, "lolos");
  return { admin, was, k, s };
};
/** 4 January 2027: the Cutting of Mengajar, everybody through Tubes. */
const pleno = async (kirim = true) => {
  const x = await isian(true), id = x.k.map((c) => c.id); sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked,reveal_at) select u,'tubes','lolos',true,'2026-12-20T12:00+07' from unnest(array[${id}]) u on conflict do nothing`);
  if (kirim) await x.admin("stage-send", { stage: M, on: true }); rig("clock", "2027-01-04T09:00:00+07:00"); return { ...x, admin: await sebagai("admin") };
};
const cutting = async (x = {}) => { const s = await start("admin", "/recruitment/panel?bagian=mengajar&tab=cutting", x); await until(() => n(s.p, C), 1, 9000); await until(() => n(s.p, `${C} .sv--loading`), 0, 9000); return s; };

await run({
  /** How far it is: who is still out keeps it from going, and every row says what it stands at. */
  async rekap() {
    const { was, k } = await isian(), { p, close } = await buka(); expect("the numbers", await angka(p), ["Lembar masuk 3/4", "Lolos 1", "Ragu-ragu 1", "Cut 1", "Tidak dinilai 1"]);
    expect("who is still out", (await txt(p, `${P} .gbanner`)).includes("Eka Contoh"), true); const kirim = p.locator(`${P} button`, { hasText: "Kirim ke Cutting" }); expect("it cannot go yet", await kirim.isDisabled(), true);
    expect("a row that is in", await isi(baris(p, "Ayu")).then((x) => [x.includes("P313"), x.includes("WAS BAR"), x.includes("Lolos"), x.endsWith("2 dari 11")]), [true, true, true, true]); expect("one that is out, with why", await isi(baris(p, "Dewi")).then((x) => [x.includes("Gugur"), x.endsWith("Terlambat 9 menit")]), [true, true]); expect("one that is not in", (await isi(baris(p, "Eka"))).includes("Belum dikirim"), true);
    await lembar(was, k[4], "lolos"); expect("live: the last one is in, it can go", [await until(() => kirim.isDisabled(), false, 6000), (await angka(p))[0], await n(p, `${P} .gbanner--warn`)], [false, "Lembar masuk 4/4", 0]); await close();
  },
  /** A CaAs who is at Mengajar without a session has no row, so the page names them. */
  async tanpaSesi() {
    const { k: [a] } = await malam(2); sql(`delete from rec_slot_assignment where candidate_id=${a.id} and stage='${M}'`); sql(`delete from rec_stage_result where candidate_id=${a.id}`); for (const t of ["berkas", "tes_tulis", "wawancara", "tubes"]) hasil(a.id, t, "lolos", true);
    const { p, close } = await buka(); expect("said above the table", (await all(p, `${P} .gbanner`)).filter((x) => x.includes("1 CaAs belum punya sesi")).length, 1); expect("the other one has a row", await n(p, `${P} tbody tr`), 1); await close();
  },
  async saring() {
    await isian(); const { p, close } = await buka(), f = async (x) => { await click(p, `${P} .seg button`, { hasText: x }); await sleep(150); return nama(p); };
    expect("the filters", await all(p, `${P} .fbar11 .seg button`), ["Semua", "Lolos", "Ragu-ragu", "Cut", "Belum dikirim", "Tidak dinilai"]); expect("each its own", [await f("Lolos"), await f("Ragu-ragu"), await f("Cut"), await f("Belum dikirim"), await f("Tidak dinilai")], [["Ayu Contoh"], ["Citra Contoh"], ["Bimo Contoh"], ["Eka Contoh"], ["Dewi Contoh"]]);
    await f("Semua"); await p.locator(`${P} input[type=search]`).fill("citra"); expect("by name", await until(() => nama(p), ["Citra Contoh"]), ["Citra Contoh"]); await p.locator(`${P} input[type=search]`).fill("zzz"); expect("nothing matches", await until(() => n(p, `${P} .sv--empty`), 1), 1); await close();
  },
  /** One CaAs: what the pair wrote, and the sheet itself with the way back to the recap. */
  async laci() {
    await isian(); const { p, close } = await buka(); await baris(p, "Ayu").locator(".row11").click(); await sleep(400); const t = await txt(p, D); expect("what the pair wrote", ["Ayu Contoh", "Penjelasannya runtut.", "Datang paling awal", "03:10", "Bertanya balik ke praktikan", "Runtut dan jelas"].map((x) => t.includes(x)), Array(6).fill(true)); expect("eleven rows, two with a score", await all(p, `${D} .pan-mgbaris li > b:last-child`).then((x) => [x.length, x.slice(0, 3)]), [11, ["4", "2", "–"]]); expect("in the address", new URL(p.url()).searchParams.has("rinci"), true);
    const turun = p.waitForEvent("download", { timeout: 15000 }); await click(p, `${D} .btn`, { hasText: "Unduh PDF" }); expect("the paper of the sheet", /^Lembar_Mengajar_\d+_Ayu-Contoh\.pdf$/.test((await turun).suggestedFilename()), true);
    await click(p, `${D} .btn`, { hasText: "Buka Lembar" }); await until(() => n(p, ".pan-lw"), 1, 6000); expect("the sheet, read only", [await txt(p, ".pan-lw h2"), new URL(p.url()).searchParams.get("lihat")], ["Ayu Contoh", "1"]); await click(p, ".pan-lw .pan-ivbalik, .pan-lw button", { hasText: "Kembali ke Mengajar" }); expect("back in the recap", await until(() => n(p, P), 1), 1);
    await until(() => n(p, D), 1); await p.keyboard.press("Escape"); await until(() => n(p, D), 0); await baris(p, "Dewi").locator(".row11").click(); await sleep(300); expect("who is out has no sheet, but a reason", (await txt(p, D)).includes("Terlambat 9 menit"), true); await close();
  },
  /** To the Cutting and back again; once the Cutting is locked it stays there. */
  async kirim() {
    const { admin, was, k } = await isian(true), { p, close } = await buka(); await click(p, `${P} button`, { hasText: "Kirim ke Cutting" }); expect("sent, and it says by whom", [await bilang(p, "Rekap Mengajar dikirim ke Cutting."), await until(() => txt(p, `${P} .gbanner`).then((x) => x.startsWith("Rekap dikirim ke Cutting oleh RKO")), true), (await lembarnya(was, k[0])).tahap], [true, true, true]);
    await click(p, `${P} button`, { hasText: "Tarik Kembali" }); expect("taken back", [await until(() => n(p, `${P} button >> text=Kirim ke Cutting`), 1), sql(`select count(*) from rec_stage_sent where stage='${M}'`)], [1, "0"]);
    await admin("iv-sheet-reopen", { stage: M, id: k[0].id }); await until(() => p.locator(`${P} button`, { hasText: "Kirim ke Cutting" }).isDisabled(), true, 6000); await was("iv-sheet-send", { stage: M, id: k[0].id }); await until(() => p.locator(`${P} button`, { hasText: "Kirim ke Cutting" }).isDisabled(), false, 6000); await click(p, `${P} button`, { hasText: "Kirim ke Cutting" }); await until(() => n(p, `${P} button >> text=Tarik Kembali`), 1);
    sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked) values (${k[0].id},'${M}','lolos',true)`); await click(p, `${P} button`, { hasText: "Tarik Kembali" }); expect("locked meanwhile: told, and it stays", [await bilang(p, "Cutting Mengajar sudah dikunci."), await until(() => n(p, `${P} button >> text=Tarik Kembali`), 0), sql(`select count(*) from rec_stage_sent where stage='${M}'`)], [true, 0, "1"]); await close();
  },
  /** The file: a row per CaAs, a column per row of the form. */
  async unduh() {
    await isian(); const { p, close } = await buka(), [f] = await Promise.all([p.waitForEvent("download", { timeout: 8000 }), click(p, `${P} button`, { hasText: "Unduh XLSX" })]); expect("its name", f.suggestedFilename(), "rekap-mengajar.xlsx"); await close();
  },
  /** An examiner without a control seat has no recap; the names of the results come from the form. */
  async hak() {
    const { admin } = await isian(); await atur(admin, (v) => { v.ajar.hasil[0] = { id: "Diterima", en: "In" }; }); const { p, close } = await buka(); expect("as the form calls it", [(await angka(p))[1], await isi(baris(p, "Ayu").locator(".badge"))], ["Diterima 1", "Diterima"]); await close();
    const w = await start("asisten", "/recruitment/panel?bagian=mengajar&iv=rekap"); await until(() => n(w.p, ".pan-plot [role=tab]").then((x) => x > 0), true, 9000); expect("no recap for an examiner", [await n(w.p, P), (await all(w.p, ".pan-plot [role=tab]")).some((x) => x.startsWith("Rekap"))], [0, false]); await w.close();
  },
  /** The Cutting before the recap: it says so and leads there. */
  async belum() {
    await pleno(false); const { p, close } = await cutting(); expect("told", (await txt(p, `${C} .gbanner`)).includes("Rekap Mengajar belum dikirim"), true); expect("nothing to press or lock, no list of blanks", [await n(p, `${C} .pan-hasil`), await n(p, `${C} button >> text=Kunci Usulan`), await n(p, `${C} table`)], [0, 0, 0]); await click(p, `${C} .gbanner button`); expect("to the recap", await until(() => n(p, P), 1, 6000), 1); await close();
  },
  /** By the verdict, then the interview; no line and no score out of a hundred. */
  async cutting() {
    const { k } = await pleno(), { p, close } = await cutting(); expect("Lolos, Ragu-ragu, Cut, out", await nama(p, C), ["Ayu Contoh", "Eka Contoh", "Citra Contoh", "Bimo Contoh", "Dewi Contoh"]); expect("the verdict once a row, as the form calls it", [await isi(baris(p, "Ayu", C)).then((x) => x.includes("Fix")), await isi(baris(p, "Citra", C)).then((x) => x.split("Ragu-ragu").length - 1), await isi(baris(p, "Dewi", C)).then((x) => x.split("Gugur").length - 1)], [false, 1, 1]); expect("no line", [await n(p, `${C} .pan-potong`), await n(p, `${C} .pan-batang`), (await txt(p, `${C} .pan-garis h3`))], [0, 0, "Keputusan penguji"]); expect("the interview is named for what it is", (await all(p, `${C} thead th`)).includes("Nilai Wawancara"), true); expect("no sheet is said to be missing", (await txt(p, `${C} tbody`)).includes("belum masuk"), false);
    await click(p, `${C} button`, { hasText: "Usulkan dari Keputusan Penguji" }); const usul = (c) => sql(`select proposal from rec_stage_result where stage='${M}' and candidate_id=${c.id}`); expect("each by its verdict, out is out", [await until(() => usul(k[0]), "lolos"), usul(k[1]), usul(k[2]), usul(k[3]), usul(k[4])], ["lolos", "gagal", "tahan", "gagal", "lolos"]);
    await baris(p, "Ayu", C).locator(".row11").click(); await sleep(700); const t = await txt(p, D); expect("the drawer: what the pair wrote", ["Penjelasannya runtut.", "Runtut dan jelas", "Bertanya balik ke praktikan"].map((x) => t.includes(x)), [true, true, true]); expect("and why they stand here", (await all(p, `${D} .pan-kenapa li`))[0], "Kelolosan dari penguji: Lolos."); expect("no score out of a hundred", /dari 100|Rata-rata/.test(t), false); await click(p, `${D} .btn`, { hasText: "Buka Lembar" }); await until(() => n(p, ".pan-lw"), 1, 6000); await p.locator("button", { hasText: "Kembali ke Cutting" }).first().click(); expect("and back to the Cutting", await until(() => n(p, C), 1, 6000), 1); await close();
  },
  async ponsel() {
    await isian(); const { p, close } = await buka({ w: 390, h: 844 }); expect("fits", await wide(p), 0); expect("the row says it all", await isi(baris(p, "Ayu")).then((x) => [x.includes("Ayu Contoh"), x.includes("Lolos")]), [true, true]); await baris(p, "Ayu").locator(".row11").click(); await sleep(400); expect("the drawer fits", await wide(p), 0); await close();
  },
});
