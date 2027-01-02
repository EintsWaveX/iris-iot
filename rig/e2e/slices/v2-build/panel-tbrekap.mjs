// The panel's Tubes, its recap (phase 3k): every group with its scores, the gaps to settle, and the way to the Cutting and back.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-tbrekap.mjs [scenario ...]
import { execFileSync } from "node:child_process";
import { all, click, clock, expect, n, rig, run, sleep, sql, start, txt, until, wide } from "./kit.mjs";
import { sebagai } from "./caas-kit.mjs";
import { atur } from "./ajar-kit.mjs";
import { BAR, beres, CAD, isi, mulaiNilai, orang, penuh, RKO, satu, semua, simpan, WAS, ya } from "./tubes-kit.mjs";

const P = ".pan-tbrekap", D = "dialog.dlg[open]", C = ".pan-cut", K = "Kirim ke Cutting", T = "Tarik Kembali";
const rapi = (x) => (x ?? "").replace(/\s+/g, " ").trim();
const buka = async (x = {}, role = "admin", q = "") => { const s = await start(role, `/recruitment/panel?bagian=tubes&tb=rekap${q}`, x); await until(() => n(s.p, P), 1, 9000); await until(() => n(s.p, `${P} .sv--loading`), 0, 9000); await sleep(200); return s; };
const bilang = (p, teks) => until(() => p.$$eval(".toast__msg", (x) => x.map((e) => e.innerText).join(" | ")).then((x) => x.includes(teks)), true);
const kartu = (p, g) => p.locator(`${P} [data-grup="${g}"]`), sel = (p, g, key) => kartu(p, g).locator(`[data-nilai="${key}"]`), isiSel = (p, g, key) => sel(p, g, key).innerText().then(rapi);
const total = (p, g, id) => kartu(p, g).locator(`[data-anggota="${id}"] .total`).innerText().then(rapi);
const tombol = (p, t) => p.locator(`${P} button`, { hasText: t }), oleh = (p, g, nim) => kartu(p, g).locator(`[data-oleh="${nim}"]`);
/** The day after, when the Cutting of Tubes is on. */
const pleno = async () => { rig("clock", "2026-12-19T09:00:00+07:00"); return sebagai("admin"); };
const cutting = async (x = {}) => { const s = await start("admin", "/recruitment/panel?bagian=tubes&tab=cutting", x); await until(() => n(s.p, C), 1, 9000); await until(() => n(s.p, `${C} .sv--loading`), 0, 9000); return s; };

await run({
  /** Each group with its figures and a row per member; what is not there yet says so, and by whom. */
  async rekap() {
    const { was, bar, admin, g, k, ang } = await mulaiNilai(); for (const ke of [was, bar]) await penuh(ke, g[0], isi([90, 45, 80, 80], 0, semua(ang[0], 65, 80))); await penuh(was, g[2], isi([80, 80, 80, 80], 25, semua(ang[2], 80, 80)));
    const { p, close } = await buka(); expect("a card per group", await all(p, `${P} [data-grup] h3`), ["Kelompok 1", "Kelompok 2", "Kelompok 3"]); expect("the group's figures", [await isiSel(p, g[0], "g:kreativitas"), await isiSel(p, g[0], "g:flowchart"), await kartu(p, g[0]).locator("[data-sistem]").innerText(), await isiSel(p, g[0], "b")], ["90", "45", "73,75", "0"]);
    expect("a member's row", [rapi(await kartu(p, g[0]).locator(`[data-anggota="${k[0].id}"]`).innerText()).includes("Ayu Contoh"), await isiSel(p, g[0], `p:${k[0].id}`).then((x) => x.endsWith("65")), await total(p, g[0], k[0].id)], [true, true, "73"]); expect("one sheet is not enough", await total(p, g[2], k[7].id), "Tunggu");
    expect("who sent, who owes", [rapi(await oleh(p, g[0], WAS).innerText()).includes("Terkirim"), rapi(await oleh(p, g[2], BAR).innerText()).includes("Belum mulai")], [true, true]); expect("it cannot go, and why", [await tombol(p, K).isDisabled(), (await txt(p, `${P} .gbanner--warn`)).includes("Kelompok 2"), (await txt(p, `${P} .gbanner--warn`)).includes("Kelompok 1")], [true, true, false]);
    await penuh(bar, g[2], isi([80, 80, 80, 80], 25, semua(ang[2], 80, 80))); expect("live: the second sheet comes in", await until(() => total(p, g[2], k[7].id), "82,5", 6000), "82,5"); expect("not wider than the page", await wide(p), 0); await simpan(admin, g[1], { b: 0 }); await close();
  },
  /** Two examiners too far apart: red, settled in a dialog, changed and taken back; a new level lets it go. */
  async beda() {
    const m = await mulaiNilai(), { was, bar, admin, g, k, ang } = m, id = k[0].id; await penuh(was, g[0], isi([90, 45, 80, 80], 0, { ...semua(ang[0], 65, 80), [id]: [45, 80] })); await penuh(bar, g[0], isi([90, 80, 80, 80], 0, { ...semua(ang[0], 65, 80), [id]: [90, 80] }));
    const { p, close } = await buka(), key = `p:${id}`; expect("who gave what, and no total", [await isiSel(p, g[0], key).then((x) => x.includes("WAS 45, BAR 90") || x.includes("BAR 90, WAS 45")), await n(p, `${P} [data-beda]`), await total(p, g[0], id)], [true, 2, "Tunggu"]);
    await sel(p, g[0], key).locator("button").click(); await sleep(250); const d = await txt(p, D); expect("the dialog names it", [d.includes("Pemahaman Ayu Contoh"), d.includes("WAS"), d.includes("90")], [true, true, true]); await click(p, `${D} .btn--primary`); expect("a value is needed", await n(p, `${D} [role=alert]`), 1);
    await p.locator(`${D} input`).fill("70"); await click(p, `${D} .btn--primary`); await until(() => n(p, D), 0); expect("agreed", [await until(() => isiSel(p, g[0], key).then((x) => x.includes("70")), true), satu(`select sepakat->>'${key}' from rec_team where id=${g[0]}`), await sel(p, g[0], key).locator("[data-beda]").count()], [true, "70", 0]);
    await sel(p, g[0], "g:flowchart").locator("button").click(); await sleep(200); await click(p, `${D} .chipbtn`, { hasText: "62,5" }); await click(p, `${D} .btn--primary`); await until(() => n(p, D), 0); expect("their mean by one press", await until(() => satu(`select sepakat->>'g:flowchart' from rec_team where id=${g[0]}`), "62.5"), "62.5"); expect("and the total is there", await until(() => total(p, g[0], id).then((x) => /^\d/.test(x)), true), true);
    await sel(p, g[0], key).locator("button").click(); await sleep(200); await click(p, `${D} button`, { hasText: "Batalkan Kesepakatan" }); await until(() => n(p, D), 0); expect("taken back: open again", await until(() => n(p, `${P} [data-beda]`), 1), 1);
    await sel(p, g[0], key).locator("button").click(); await sleep(200); await ya(admin, "tubes-sepakat", { team: g[0], key, nilai: 60, dari: null, oleh: { [WAS]: 45, [BAR]: 90 } }); await p.locator(`${D} input`).fill("75"); await click(p, `${D} .btn--primary`); expect("somebody settled it meanwhile: told, theirs stays", [await until(() => n(p, `${D} [role=alert]`), 1), satu(`select sepakat->>'${key}' from rec_team where id=${g[0]}`)], [1, "60"]); await close();
  },
  /** An examiner in a control seat sees no score of a group before the own sheet is sent; a sheet opens from here and leads back. */
  async lembar() {
    const { was, g, ang } = await mulaiNilai(), cad = await orang(CAD); await penuh(cad, g[1], isi([90, 45, 80, 80], 0, semua(ang[1], 65, 80))); await penuh(was, g[0], isi([90, 45, 80, 80], 0, semua(ang[0], 65, 80)));
    const { p, close } = await buka(); expect("blind on the own group", [rapi(await kartu(p, g[1]).innerText()).includes("Kirim penilaianmu dulu"), await kartu(p, g[1]).locator("[data-nilai]").count()], [true, 0]); await oleh(p, g[0], WAS).click(); await until(() => n(p, ".pan-lw > header h2"), 1, 6000);
    expect("another's sheet, read only", [(await txt(p, ".pan-lw header")).includes("Lembar WAS"), await n(p, ".pan-lw .savebar"), new URL(p.url()).searchParams.get("oleh")], [true, 0, WAS]); await click(p, ".pan-lw .pan-ivbalik", { hasText: "Kembali ke Rekap" }); expect("back in the recap", [await until(() => n(p, P), 1), new URL(p.url()).searchParams.get("lembar")], [1, null]);
    await kartu(p, g[1]).locator("button", { hasText: "Nilai Kelompok" }).click(); await until(() => n(p, ".pan-lw .savebar"), 1, 6000); expect("the own sheet, to write", [(await txt(p, ".pan-lw header")).includes("Lembar RKO"), new URL(p.url()).searchParams.get("oleh")], [true, null]); await close();
  },
  /** On to the Cutting and back; once the Cutting is locked it stays there. */
  async kirim() {
    const m = await mulaiNilai(), { k } = m; await beres(m); const { p, close } = await buka(); expect("ready", [await tombol(p, K).isDisabled(), await n(p, `${P} .gbanner--warn`)], [false, 0]); await tombol(p, K).click(); expect("sent, and by whom", [await bilang(p, "Rekap Tubes dikirim ke Cutting."), await until(() => txt(p, `${P} .gbanner`).then((x) => x.startsWith("Rekap dikirim ke Cutting oleh RKO")), true)], [true, true]);
    await tombol(p, T).click(); expect("taken back", [await until(() => tombol(p, K).count(), 1), sql("select count(*) from rec_stage_sent where stage='tubes'")], [1, "0"]); await tombol(p, K).click(); await until(() => tombol(p, T).count(), 1);
    sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked) values (${k[0].id},'tubes','lolos',true)`); await tombol(p, T).click(); expect("locked meanwhile: told, and it stays", [await bilang(p, "Cutting Tubes sudah dikunci."), await until(() => tombol(p, T).count(), 0), sql("select count(*) from rec_stage_sent where stage='tubes'")], [true, 0, "1"]); await close();
  },
  /** Whoever is in Tubes without a group is named, and holds nothing back. */
  async tanpaKelompok() {
    const m = await mulaiNilai(), { k, g } = m; sql(`delete from rec_team_member where candidate_id=${k[9].id}`); m.ang[2] = m.ang[2].slice(0, 2); await beres(m); const { p, close } = await buka(); expect("named, and it can go", [(await txt(p, `${P} .gbanner--warn`)).includes("Joko Contoh"), await tombol(p, K).isDisabled(), await kartu(p, g[2]).locator("[data-anggota]").count()], [true, false, 2]); await close();
  },
  /** What the Cutting shows: nothing before the recap, then a total per member and what it is made of. */
  async cutting() {
    const m = await mulaiNilai(), { k, admin, g } = m; sql(`update rec_team_member set hadir='alpa' where candidate_id=${k[1].id}`); await beres(m); await pleno(); let s = await cutting(); expect("not there yet", [(await txt(s.p, `${C} .gbanner`)).includes("Rekap Tubes belum dikirim"), await n(s.p, `${C} tbody tr`)], [true, 0]); await click(s.p, `${C} .gbanner button`, { hasText: "Buka Rekap" }); expect("the way to the recap", [await until(() => n(s.p, P), 1, 6000), new URL(s.p.url()).searchParams.get("tb")], [1, "rekap"]); await tombol(s.p, K).click(); await until(() => tombol(s.p, "Buka Cutting").count(), 1); await tombol(s.p, "Buka Cutting").click(); await until(() => n(s.p, `${C} tbody tr`).then((x) => x >= 10), true, 6000);
    const baris = (nm) => s.p.locator(`${C} tbody tr`, { hasText: nm }), rinci = async (nm) => { await baris(nm).locator(".row11").click(); await until(() => n(s.p, "dialog[open] .pan-lcut .pan-tbrinci"), 1, 6000); return rapi(await s.p.locator("dialog[open] .pan-lcut").innerText()); };
    expect("each their own total", [rapi(await baris("Ayu").locator(".total").innerText()), rapi(await baris("Bimo").locator(".total").innerText())], ["73", "53,5"]); expect("who was not there", rapi(await baris("Bimo").innerText()).includes("Alpa"), true); expect("nothing of an interview", [await n(s.p, `${C} button >> text=/Keputusan Penguji/`), (await txt(s.p, `${C} thead`)).includes("Penguji")], [0, false]);
    const t = await rinci("Ayu"); expect("what it is made of", ["Pemahaman 65", "Pengerjaan 80", "Sistem IoT 73,75", "Bonus 0", "WAS 73", "BAR 73"].map((x) => t.includes(x)), Array(6).fill(true)); await click(s.p, "dialog[open] .pan-lcut button", { hasText: "Buka Rekap" }); expect("to the group in the recap", [await until(() => n(s.p, P), 1, 6000), await until(() => all(s.p, `${P} [data-grup] h3`), ["Kelompok 1"])], [1, ["Kelompok 1"]]); await s.close(); void admin; void g;
  },
  /** The workbook the committee keeps: a row per member. */
  async unduh() {
    await beres(await mulaiNilai()); const { p, close } = await buka(), [f] = await Promise.all([p.waitForEvent("download", { timeout: 8000 }), tombol(p, "Unduh XLSX").click()]); expect("its name", f.suggestedFilename(), "rekap-tubes.xlsx");
    await p.emulateMedia({ media: "print" }); expect("on paper: the groups, no buttons, no page around them", [await p.locator(`${P} [data-grup]`).first().isVisible(), await tombol(p, "Unduh XLSX").isVisible(), await p.locator(".pan-rel").first().isVisible()], [true, false, false]); await p.emulateMedia({ media: "screen" }); await p.evaluate(() => { window.print = () => { window.dicetak = true; }; }); await tombol(p, "Cetak").click(); expect("the print button", await until(() => p.evaluate(() => window.dicetak === true), true), true); await close();
  },
  /** A file has no gap marks: what is not settled stays empty in it. */
  async unduhBeda() {
    const { was, bar, g, k, ang } = await mulaiNilai(), m = { ...semua(ang[0], 65, 80), [k[0].id]: [45, 80] }; await penuh(was, g[0], isi([90, 45, 80, 80], 0, m)); await penuh(bar, g[0], isi([45, 45, 80, 80], 0, m)); const { p, close } = await buka(), [f] = await Promise.all([p.waitForEvent("download", { timeout: 8000 }), tombol(p, "Unduh XLSX").click()]); const jalan = await f.path(), x = execFileSync("unzip", ["-p", jalan, "xl/worksheets/sheet1.xml"], { encoding: "utf8" }), baris = x.split("<row").slice(2, 3)[0] ?? "";
    expect("settled ones are in, the open one is not", [baris.includes("67.5"), baris.includes("<v>45</v>"), baris.includes("<v>80</v>")], [false, true, true]); await close();
  },
  /** Only for the seats that decide; on a phone nothing is lost. */
  async peran() {
    const m = await mulaiNilai(), { was, bar, g, k, ang } = m; await penuh(was, g[0], isi([90, 45, 80, 80], 0, { ...semua(ang[0], 65, 80), [k[0].id]: [45, 80] })); await penuh(bar, g[0], isi([90, 45, 80, 80], 0, { ...semua(ang[0], 65, 80), [k[0].id]: [90, 80] }));
    let s = await start("asisten", "/recruitment/panel?bagian=tubes&tb=rekap"); await until(() => n(s.p, ".pan-tb"), 1, 9000); await sleep(500); expect("no recap for an examiner", [await n(s.p, P), await n(s.p, "[role=tab] >> text=Rekap")], [0, 0]); await s.close();
    s = await buka({ w: 390, h: 844 }); expect("on a phone: the gap with its button, nothing sideways", [await sel(s.p, g[0], `p:${k[0].id}`).locator("button").isVisible(), await wide(s.p)], [true, 0]); await s.close(); void clock; void RKO; void atur;
  },
});
