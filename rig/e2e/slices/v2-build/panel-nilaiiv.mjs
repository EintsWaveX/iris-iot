// The scores of Wawancara (phase 3k C): the table, one CaAs's drawer, and an examiner's own sheets.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-nilaiiv.mjs [scenario ...]
import { all, click, expect, n, run, sleep, sql, start, txt, until, wide } from "./kit.mjs";
import { BAR, IV, PARAM, WAS, lembar, malam, orang, pasang } from "./iv-kit.mjs";

const N = ".pan-nil", W = "dialog.drawer[open]";
const buka = async (role = "admin", lain = "", x = {}) => { const s = await start(role, `/recruitment/panel?bagian=wawancara&iv=nilai${lain}`, x); await until(() => n(s.p, `${N} tbody tr, ${N} .sv`).then((a) => a > 0), true, 9000); return s; };
const nama = (p) => all(p, `${N} tbody td.who b`), angka = async (p) => (await all(p, `${N} .figs dd`)).map((x) => x.replace(/\s/g, "")), baris = (p, siapa) => p.locator(`${N} tbody tr`, { hasText: siapa }), saring = (p, t) => click(p, `${N} .fbar11 .seg button`, { hasText: t });
const param = (p, k) => new URL(p.url()).searchParams.get(k);
/** Ayu 100 and 60, Bimo one sheet of 60, Citra 80 twice with a verdict, Dewi absent, for a reason. */
const empat = async () => {
  const m = await malam(4), { admin, k, slot } = m; for (const c of k) await pasang(admin, slot, c, [WAS, BAR]);
  lembar(k[0], BAR, PARAM, 5); lembar(k[0], WAS, PARAM, 3); lembar(k[1], BAR, PARAM, 3); lembar(k[2], BAR, PARAM, 4); lembar(k[2], WAS, PARAM, 4);
  sql(`insert into rec_sheet_shared (candidate_id,stage,verdict,ba,concl) values (${k[2].id},'${IV}','lolos','Tidak membawa nametag.','{"attitude":"Tenang dan sopan."}')`);
  await admin("iv-case", { stage: IV, id: k[3].id, kind: "absen", why: "sehat" }); return m;
};

await run({
  /** The figures, the rows and what each column says. */
  async tabel() {
    await empat(); const { p, close } = await buka();
    expect("the figures", await angka(p), ["5/6", "1", "1", "1"]);
    expect("the highest first, equals side by side, the absent last", await nama(p), ["Ayu Contoh", "Citra Contoh", "Bimo Contoh", "Dewi Contoh"]);
    const a = (await baris(p, "Ayu").innerText()).replace(/\s+/g, " "); expect("a wide gap is named", ["BAR 100", "WAS 60", "80,0", "40"].filter((x) => !a.includes(x)), []);
    expect("where and when", await baris(p, "Ayu").locator("td").nth(2).innerText(), "R1 · Selasa, 1 Des, 18:30");
    expect("a sheet still to come is told", (await baris(p, "Bimo").innerText()).replace(/\s+/g, " ").includes("WAS belum"), true); expect("the verdict", await baris(p, "Citra").locator("td.status .badge").allInnerTexts(), ["Fix Lolos"]); expect("a case instead of one", await baris(p, "Dewi").locator("td.status .badge").allInnerTexts(), ["Susulan"]);
    expect("nothing sideways", await wide(p), 0); await close();
  },
  /** One filter at a time, the search, the sort, and both kept over a visit to a sheet. */
  async saring() {
    await empat(); const { p, close } = await buka(), lihat = async (t) => { await saring(p, t); return nama(p); };
    expect("each filter", [await lihat("Belum lengkap"), await lihat("Selisih besar"), await lihat("Tidak hadir"), await lihat("Ragu-ragu")], [["Bimo Contoh"], ["Ayu Contoh"], ["Dewi Contoh"], []]); expect("none: said", await n(p, `${N} .sv`), 1);
    await saring(p, "Semua"); await p.fill(`${N} input[type=search]`, "cit"); expect("the search", await until(() => nama(p), ["Citra Contoh"]), ["Citra Contoh"]); await p.fill(`${N} input[type=search]`, "");
    await click(p, `${N} th button`, { hasText: "Selisih" }); expect("by gap", (await nama(p)).slice(0, 2), ["Ayu Contoh", "Citra Contoh"]); expect("said on the head", await p.locator(`${N} th`, { hasText: "Selisih" }).getAttribute("aria-sort"), "descending"); await click(p, `${N} th button`, { hasText: "CaAs" }); expect("by name", await nama(p), ["Ayu Contoh", "Bimo Contoh", "Citra Contoh", "Dewi Contoh"]);
    await saring(p, "Selisih besar"); await baris(p, "Ayu").locator("button.row11").click(); await click(p, `${W} .btn`, { hasText: "Buka Lembar" }); expect("the sheet, to read", [await until(() => txt(p, ".pan-lw h2"), "Ayu Contoh"), param(p, "lihat")], ["Ayu Contoh", "1"]);
    await click(p, ".pan-lw .pan-ivbalik"); expect("back on the same row", [await until(() => txt(p, `${W} h2`), "Ayu Contoh"), await nama(p)], ["Ayu Contoh", ["Ayu Contoh"]]); await p.keyboard.press("Escape"); expect("closed", [await until(() => n(p, W), 0), param(p, "rinci")], [0, null]); await close();
  },
  /** The drawer: levels, conclusions, notes, the recording, the paper. */
  async laci() {
    const { k } = await empat(); let s = await buka(); let { p } = s; await baris(p, "Ayu").locator("button.row11").click();
    const par = p.locator(`${W} .pan-nilpar li`); expect("every parameter with each level", [await par.count(), (await par.first().innerText()).replace(/\s+/g, " ")], [5, "Attitude BAR 5 WAS 3 selisih 2"]); expect("each sheet's score", (await all(p, `${W} .pan-nillbr li`)).map((x) => x.replace(/\s+/g, " ").replace(/, .*/, "")), ["BAR 100 dikirim Selasa", "WAS 60 dikirim Selasa"]);
    expect("the notes are there", await until(() => n(p, `${W} .pan-ck input[type=checkbox]`), 12), 12); expect("no recording: said", (await txt(p, `${W} .pan-rekaman`)).includes("Belum ada rekaman"), true); await p.keyboard.press("Escape"); await until(() => n(p, W), 0);
    await baris(p, "Citra").locator("button.row11").click(); expect("the shared words", [(await par.first().innerText()).includes("Tenang dan sopan."), (await txt(p, W)).includes("Tidak membawa nametag.")], [true, true]);
    const turun = p.waitForEvent("download", { timeout: 15000 }); await click(p, `${W} .btn`, { hasText: "Unduh PDF" }); expect("the paper", (await turun).suggestedFilename().endsWith(".pdf"), true);
    await p.locator(`${W} .pan-ck textarea`).first().fill("Cocok untuk riset"); await p.keyboard.press("Escape"); expect("typed notes go along when it closes", await until(() => sql(`select coalesce(catatan::text,'') like '%Cocok untuk riset%' from rec_sheet_shared where candidate_id=${k[2].id}`), "t"), "t"); await s.close();
    s = await buka("admin", `&rinci=${k[3].id}`); p = s.p; expect("somebody without a sheet: said, no paper", [await until(() => txt(p, `${W} h2`), "Dewi Contoh"), await p.locator(`${W} .btn`, { hasText: "Unduh PDF" }).count(), (await txt(p, W)).includes("Belum ada lembar")], ["Dewi Contoh", 0, true]); await s.close();
  },
  /** A sheet on an older form is read by that form, moved or not. */
  async lama() {
    const { admin, k: [a], slot } = await malam(1); await pasang(admin, slot, a, [BAR]); const T = (await admin("settings")).settings.find((x) => x.key === IV).value, form = { params: T.params.slice(0, 2), levels: T.levels, groups: T.groups, questions: [], floor: T.floor, flag: null };
    lembar(a, BAR, PARAM.slice(0, 2), 4); sql(`insert into rec_sheet_shared (candidate_id,stage,form) values (${a.id},'${IV}','${JSON.stringify(form).replace(/'/g, "''")}')`); sql(`delete from rec_slot_assignment where candidate_id=${a.id}`);
    const { p, close } = await buka(); expect("still scored, without a place", [await nama(p), await baris(p, "Ayu").locator("td").nth(2).innerText(), (await baris(p, "Ayu").innerText()).includes("80,0")], [["Ayu Contoh"], "Tidak punya jadwal", true]); await baris(p, "Ayu").locator("button.row11").click(); expect("the two parameters of then", await until(() => n(p, `${W} .pan-nilpar li`), 2), 2); await close();
  },
  /** Averages per examiner, the spreadsheet, and a sheet that arrives while it is open. */
  async ikut() {
    const { k } = await empat(); const { p, close } = await buka("admin", "");
    expect("each examiner against all", (await all(p, `${N} .pan-nilper li`)).map((x) => x.replace(/\s+/g, " ")), ["BAR 3 lembar 80,0 +4,0", "WAS 2 lembar 70,0 −6,0"]);
    const turun = p.waitForEvent("download", { timeout: 15000 }); await click(p, `${N} .btn`, { hasText: "Unduh XLSX" }); expect("the spreadsheet", (await turun).suggestedFilename(), "penilaian-wawancara.xlsx");
    const was = await orang(WAS), penuh = Object.fromEntries(PARAM.map((x) => [x, 3])); await was("iv-sheet-save", { stage: IV, id: k[1].id, shared: { concl: Object.fromEntries(PARAM.map((x) => [x, "Cukup."])), verdict: "ragu" }, levels: penuh }); await was("iv-sheet-send", { stage: IV, id: k[1].id });
    expect("a sheet arrives by itself", [await until(async () => (await angka(p))[0], "6/6", 9000), await baris(p, "Bimo").locator("td.status .badge").allInnerTexts()], ["6/6", ["Ragu-ragu"]]); await close();
  },
  /** Without the right: one's own sheets, and nothing of anybody else. */
  async lembarku() {
    const { k } = await empat(); let s = await buka("asisten"); const { p } = s; expect("only mine", [await nama(p), await n(p, `${N} .figs`)], [["Ayu Contoh", "Citra Contoh"], 0]); const teks = await txt(p, N); expect("my score, not the partner's", [teks.includes("60"), teks.includes("100"), teks.includes("BAR sudah mengirim")], [true, false, true]);
    await baris(p, "Ayu").locator("button.row11").click(); expect("opens my sheet", await until(() => txt(p, ".pan-lw h2"), "Ayu Contoh"), "Ayu Contoh"); await s.close(); s = await buka("asisten", `&rinci=${k[1].id}`); expect("the address of somebody else opens nothing", [await n(s.p, W), (await txt(s.p, N)).includes("Bimo")], [0, false]); await s.close();
    sql(`delete from rec_sheet where grader_nim='${WAS}'`); s = await buka("asisten"); expect("none sent yet", await n(s.p, `${N} .sv`), 1); await s.close();
  },
  /** Before anybody sits, and on a phone. */
  async kecil() {
    await empat(); let s = await buka("admin", "", { w: 390, h: 844 }); const { p } = s; expect("a phone: name, mean, verdict", [await wide(p), (await baris(p, "Ayu").innerText()).includes("80,0")], [0, true]); await baris(p, "Ayu").locator("button.row11").click(); await until(() => n(p, `${W} .pan-nilpar li`), 5); await sleep(300); expect("the drawer fills it", [await wide(p), await p.locator(W).evaluate((e) => Math.round(e.getBoundingClientRect().width) >= document.documentElement.clientWidth - 10)], [0, true]); await s.close();
    sql(`delete from rec_slot where stage='${IV}' and edition_id=1`); sql(`delete from rec_sheet where stage='${IV}'`); sql(`delete from rec_sheet_shared where stage='${IV}'`); s = await buka(); expect("nobody yet: said", await n(s.p, `${N} .sv`), 1); await s.close();
  },

  /** Somebody took a place after its sheet was sent: theirs is still to come, however many there are. */
  async berganti() {
    const { admin, k: [a], slot } = await malam(1); await pasang(admin, slot, a, [WAS, BAR]); lembar(a, BAR, PARAM, 4); lembar(a, WAS, PARAM, 4); await pasang(admin, slot, a, [WAS, "999000000022"]); const { p, close } = await buka(); await saring(p, "Belum lengkap"); expect("still waited for", await nama(p), ["Ayu Contoh"]);
    const slotku = (await (await orang(WAS))(`iv-mine?stage=${IV}`)).slots[0].booths[0]; expect("in the examiner's hours too", [slotku.sent, slotku.need], [1, 2]); await close();
  },
});
