// Penilaian of Tes Tulis: scores, Finalkan, question statistics, distributions and its rules (phase 3i, part C).
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-nilai.mjs [scenario ...]
import { all, click, dlg, expect, n, run, sleep, sql, start, toast, txt, until, wide } from "./kit.mjs";
import { malamNilai } from "./nilai-kit.mjs";
import { MASTER } from "./tes-kit.mjs";

const P = ".pan-nilai", K = ".pan-nilai__kepala", D = "dialog.dlg[open]", WAS = "999000000027", BARIS = `${P} tbody tr`;
const buka = (x = {}, role = "admin", tambah = "") => start(role, `/recruitment/panel?bagian=tes&tab=nilai${tambah}`, { wait: P, ...x });
const nama = async (p) => (await all(p, `${BARIS} td.who b`)).map((t) => t.trim().split(" ")[0]);
const baris = (p, x) => p.locator(BARIS, { hasText: x }).first();
const lihat = (p, x) => click(p, `${P} [data-lihat] button`, { hasText: x });
const param = (p, k) => new URL(p.url()).searchParams.get(k);
const total = async (p, x) => Number((await baris(p, x).locator("td.total b").innerText()).replace(/\D/g, ""));
const bilang = async (p, t) => (await toast(p, t)) === t;
/** Nothing stops Finalkan any more: other evenings are gone, the cut is decided, the judge has answered. */
const bersih = (m) => sql(`delete from rec_slot_assignment where stage='tes_tulis' and slot_id not in (${m.slot.join(",")}); insert into rec_seat_penalty (seat_id,part,state,pct,by_nim) values (${m.orang[3].seat},'logika','waived',0,'${MASTER}'); update rec_c_submission set status='selesai', passed=5, total=10, finished_at=now() where status='antre' and seat_id is not null`);
const beku = () => sql("select count(*) from rec_score_freeze where superseded_at is null and edition_id=1");
const anggota = (divisi = "logistik") => sql(`insert into rec_committee (edition_id,asisten_nim,division,is_koor,seated_by) values (1,'${WAS}','${divisi}',false,'${MASTER}')`);

await run({
  /** Its own tab of Tes Tulis: reload, Back, the view and the room in the address; a finished room leads here. */
  async alamat() {
    const m = await malamNilai(8); const { p, close } = await start("admin", "/recruitment/panel?bagian=tes", { wait: ".pan-uji" }); expect("three sides", await all(p, ".pan-tahap [role=tab]"), ["Pelaksanaan", "Penilaian", "Cutting"]); await click(p, ".pan-tahap [role=tab]", { hasText: "Penilaian" }); expect("opened", [await until(() => n(p, P), 1), param(p, "tab")], [1, "nilai"]);
    await lihat(p, "Sebaran"); expect("the view is in the address", param(p, "lihat"), "sebaran"); await p.reload(); expect("and survives a reload", await until(() => n(p, `${P} .pan-sebar`), 5), 5); await p.goBack(); expect("Back", await until(() => n(p, ".pan-uji"), 1), 1);
    await p.goto(p.url().replace(/\?.*/, `?bagian=tes&ruang=${m.rooms[1]}&b=konsol`)); await click(p, ".pan-usai button", { hasText: "Buka Penilaian" }); expect("from a finished room: that room is chosen", [await until(() => n(p, BARIS), 4), /P32|Ruang/.test(await txt(p, `${P} .pick11`))], [4, true]);
    await p.fill(`${P} input[type=search]`, "zzz"); await lihat(p, "Sebaran"); await click(p, ".pan-tahap [role=tab]", { hasText: "Pelaksanaan" }); await p.evaluate((r) => { const u = new URL(location.href); u.searchParams.set("ruang", r); u.searchParams.set("b", "konsol"); history.pushState(history.state, "", u); dispatchEvent(new PopStateEvent("popstate", { state: history.state })); }, String(m.rooms[1])); await click(p, ".pan-usai button", { hasText: "Buka Penilaian" }); expect("an older view and search do not come along", [await until(() => n(p, BARIS), 4), param(p, "lihat"), param(p, "nq")], [4, null, null]); await close();
    sql(`delete from rec_slot_examiner where asisten_nim='${WAS}'`); anggota("pdd"); const c = await start("asisten", "/recruitment/panel?bagian=tes", { wait: ".pan-tahap" }); expect("a division that watches no room still reads the scores", [await until(() => n(c.p, P), 1), (await all(c.p, ".pan-tahap [role=tab]")).includes("Pelaksanaan")], [1, false]); await c.close();
    sql("delete from rec_exam_seat; delete from rec_exam_room"); const b = await start("admin", "/recruitment/panel?bagian=tes&tab=nilai", { wait: ".pan-tahap" }); expect("without a room there is nothing to score", (await all(b.p, ".pan-tahap [role=tab]")).includes("Penilaian"), false); await b.close();
  },
  /** The scores: sorted, searched, by room, and what still needs somebody. */
  async tabel() {
    const m = await malamNilai(14); const { p, close } = await buka(); await until(() => n(p, BARIS), 14); expect("the best first", [(await nama(p))[0], (await nama(p)).at(-1)], ["Nina", "Rani"]);
    await click(p, `${P} th button`, { hasText: "Peserta" }); expect("by name", (await nama(p)).slice(0, 3), ["Dewi", "Eka", "Fajar"]); await click(p, `${P} th button`, { hasText: "Peserta" }); expect("the other way", [(await nama(p))[0], await p.locator(`${P} th[aria-sort=descending]`).innerText()], ["Tono", "Peserta"]);
    for (const k of ["PU & IoT", "FITB", "Code Tracing", "Live Coding", "Tahap 1", "Total"]) { await click(p, `${P} th button`, { hasText: k }); expect(`by ${k}`, (await nama(p))[0], "Nina"); }
    await p.fill(`${P} input[type=search]`, "dewi"); expect("searched", await until(() => nama(p), ["Dewi"]), ["Dewi"]); await p.fill(`${P} input[type=search]`, "zzz"); expect("nobody", [await until(() => n(p, BARIS), 0), /cocok/i.test(await txt(p, P))], [0, true]); await p.fill(`${P} input[type=search]`, "");
    await click(p, `${P} .pick11`); await click(p, ".menu11__i", { hasText: "P32" }); expect("one room", await until(() => n(p, BARIS), 7), 7); await click(p, `${P} .pick11`); await click(p, ".menu11__i", { hasText: "Semua Ruang" });
    expect("a cut, from what", [/−10%/.test(await baris(p, "Eka").innerText()), await baris(p, "Eka").locator("td.num [title*='dipotong 10%']").count()], [true, 1]); expect("a part that was never opened", (await baris(p, "Rani").innerText()).match(/tidak dibuka/g)?.length, 3); expect("the judge still owes one", /menunggu judge/.test(await baris(p, "Sari").innerText()), true);
    await click(p, `${P} .chipbtn`, { hasText: "Perlu Dicek" }); expect("only what needs somebody", (await nama(p)).sort(), ["Dewi", "Sari"]); await baris(p, "Dewi").locator("button").click(); expect("the undecided cut leads to its console", [await until(() => n(p, ".pan-konsol"), 1), param(p, "ruang")], [1, String(m.orang[3].room)]);
    await p.goBack(); await until(() => n(p, P), 1); await m.admin("room-penalty", { id: m.orang[3].room, seatId: m.orang[3].seat, part: "logika", state: "waived", pct: 0 }); expect("decided elsewhere: gone here by itself", await until(() => baris(p, "Dewi").locator("td.status button").count(), 0, 9000), 0); await close();
  },
  /** Somebody of the committee without the bank right: reads the scores and the distributions. */
  async baca() {
    await malamNilai(4); anggota(); const { p, close } = await buka({}, "asisten"); await until(() => n(p, BARIS), 4); expect("no decision, no statistics, no rules", [await p.locator(`${K} button`).count(), await all(p, `${P} [data-lihat] button`)], [0, ["Nilai", "Sebaran"]]); expect("but how it stands", /Sementara/.test(await txt(p, K)), true); expect("an undecided cut is said, not offered", [await p.locator(`${BARIS} button`).count(), /belum diputuskan/.test(await baris(p, "Dewi").innerText())], [0, true]); await close();
  },
  /** The session ends while a reason is being written: page, question and text stay. */
  async sesi() {
    await malamNilai(6); const { p, close } = await buka(); await click(p, `${K} button`, { hasText: "Paksa Finalkan" }); await p.fill(`${D} textarea`, "Alasan panjang"); await p.context().clearCookies(); await dlg(p, "Paksa Finalkan"); await sleep(2500); expect("still there, under the word that I am signed out", [await p.locator(D, { hasText: "Kamu sudah keluar" }).count(), await p.inputValue(`${D} textarea`).catch(() => null), await p.locator(BARIS).count(), beku()], [1, "Alasan panjang", 6, "0"]); await close();
  },
  /** What stops Finalkan is a list; when it is empty the button is there, and everything can be reopened. */
  async final() {
    const m = await malamNilai(6); const { p, close } = await buka(); expect("what stops it", [/1 peserta punya potongan/.test(await txt(p, K)), /1 peserta masih menunggu judge.*bagian Judge/s.test(await txt(p, K)), await p.locator(`${K} button`, { hasText: "Finalkan Nilai" }).count()], [true, true, 0]);
    bersih(m); await p.reload(); await click(p, `${K} button`, { hasText: "Finalkan Nilai" }); await p.fill(`${D} textarea`, "Rapat 5 Desember"); await dlg(p, "Finalkan"); expect("final, by whom and why", [await until(() => beku(), "1"), await until(async () => /Difinalkan .*Rapat 5 Desember/s.test(await txt(p, K)), true)], ["1", true]);
    await click(p, `${K} button`, { hasText: "Buka Beku" }); await dlg(p, "Buka Beku"); expect("reopening needs a reason", [/Tulis catatannya dulu/.test(await txt(p, D)), beku()], [true, "1"]); await p.fill(`${D} textarea`, "Kunci soal keliru"); await dlg(p, "Buka Beku"); expect("open again", [await until(beku, "0"), await until(async () => /Sementara/.test(await txt(p, K)), true)], ["0", true]); await close();
  },
  /** Forced on purpose, with a reason; without a single seat there is nothing to force. */
  async paksa() {
    await malamNilai(6); const { p, close } = await buka(); await click(p, `${K} button`, { hasText: "Paksa Finalkan" }); expect("the same list in the question", /1 peserta punya potongan/.test(await txt(p, D)), true); await dlg(p, "Paksa Finalkan"); expect("not without a reason", [/Tulis catatannya dulu/.test(await txt(p, D)), beku()], [true, "0"]); await p.fill(`${D} textarea`, "Diputuskan Ketua"); await dlg(p, "Paksa Finalkan"); expect("forced", await until(beku, "1"), "1"); await until(async () => /Difinalkan/.test(await txt(p, K)), true); expect("frozen: the undecided cut can no longer be decided", [await p.locator(`${BARIS} button`).count(), await p.locator(`${P} .chipbtn`).count()], [0, 0]); await close();
    sql("delete from rec_score_freeze; delete from rec_exam_seat"); const b = await buka(); expect("nobody sat: nothing to force", [await b.p.locator(`${K} button`, { hasText: "Finalkan" }).count(), /Belum ada peserta/.test(await txt(b.p, P))], [0, true]); await b.close();
  },
  /** Two people decide in the same minute: the second keeps the text and reads what happened. */
  async bersamaan() {
    const m = await malamNilai(6); bersih(m); const { p, close } = await buka(); await click(p, `${K} button`, { hasText: "Finalkan Nilai" }); await p.fill(`${D} textarea`, "Catatan saya"); await m.admin("score-finalize", { note: "Lebih dulu" }); await sleep(1200); await dlg(p, "Finalkan"); expect("told, and the note is still there", [await until(async () => /sudah difinalkan/i.test(await txt(p, D)), true), await p.inputValue(`${D} textarea`)], [true, "Catatan saya"]); await close();
    const { p: q, close: tutup } = await buka(); await click(q, `${K} button`, { hasText: "Buka Beku" }); await q.fill(`${D} textarea`, "Alasan saya"); await m.admin("score-unfreeze", { id: Number(sql("select max(id) from rec_score_freeze where edition_id=1")), note: "a" }); await m.admin("score-finalize", { note: "Versi kedua" }); await sleep(1200); await dlg(q, "Buka Beku"); expect("a newer freeze is not opened by an older question", [await until(async () => /difinalkan lagi/i.test(await txt(q, D)), true), beku(), await q.inputValue(`${D} textarea`)], [true, "1", "Alasan saya"]); await tutup();
  },
  /** Two people take the same question out: the second reads that it is done. */
  async soalSama() {
    const m = await malamNilai(6), { p, close } = await buka({}, "admin", "&lihat=soal"); const b = p.locator(`${BARIS}`).first(); await b.locator("button").click(); const judul = (await txt(p, `${D} b`)); const id = Number(sql(`select id from rec_question where edition_id=1 and title='${judul.replace(/'/g, "''")}' limit 1`)); await p.fill(`${D} textarea`, "Punyaku"); await m.admin("question-void", { id, note: "Lebih dulu" }); await dlg(p, "Batalkan Soal"); expect("said, with the text kept", [await until(async () => /sudah dibatalkan/i.test(await txt(p, D)), true), await p.inputValue(`${D} textarea`)], [true, "Punyaku"]); await close();
  },
  /** The statistics do not come: said, with a way to try again. */
  async statGagal() {
    await malamNilai(4); const { p, close } = await buka({ before: (q) => q.route("**/score-stats*", (r) => r.abort()) }, "admin", "&lihat=soal"); expect("an error with a button", await until(() => p.locator(`${P} button`, { hasText: "Coba Lagi" }).count(), 1, 25000), 1); await p.unroute("**/score-stats*"); await click(p, `${P} button`, { hasText: "Coba Lagi" }); expect("and it works", await until(async () => (await n(p, BARIS)) > 0, true), true); await close();
  },
  /** One question out and back in; a frozen list has no buttons; the check mark follows the rules. */
  async statistik() {
    const m = await malamNilai(12); const { p, close } = await buka(); const dulu = await total(p, "Lala"); await lihat(p, "Statistik Soal"); await until(() => n(p, `${P} tbody tr`), 20); expect("the hardest first, with what was picked", [/Salah/.test(await txt(p, `${P} thead`)), /peserta/.test(await baris(p, "logika").innerText())], [true, true]); expect("a format by its name", [/Pilihan Tunggal/.test(await txt(p, `${P} tbody`)), /\bsingle\b/.test(await txt(p, `${P} tbody`))], [true, false]);
    await click(p, `${P} .chipbtn`, { hasText: "FITB" }); expect("one part", (await all(p, `${BARIS} td.who`)).every((t) => /FITB/.test(t)), true); await baris(p, "fitb").locator("button").click(); await dlg(p, "Batalkan Soal"); expect("needs a note", /Tulis catatannya dulu/.test(await txt(p, D)), true); await p.fill(`${D} textarea`, "Kunci keliru"); await dlg(p, "Batalkan Soal"); expect("out", [await until(() => sql("select count(*) from rec_question where voided_at is not null"), "1"), await until(() => p.locator(`${BARIS} .badge`, { hasText: "Dibatalkan" }).count(), 1)], ["1", 1]);
    await lihat(p, "Nilai"); expect("the totals moved", await until(async () => (await total(p, "Lala")) !== dulu, true, 9000), true); await lihat(p, "Statistik Soal"); await click(p, `${BARIS} button`, { hasText: "Pulihkan" }); await p.fill(`${D} textarea`, "Ternyata benar"); await dlg(p, "Pulihkan"); expect("back in", await until(() => sql("select count(*) from rec_question where voided_at is not null"), "0"), "0");
    const cek = async () => Number((await p.locator(`${P} .chipbtn`, { hasText: "Cek Kunci" }).innerText().catch(() => "0")).replace(/\D/g, "")); const a = await cek(); await m.admin("setting-save", { key: "penilaian", value: { cekPersen: 50, cekOrang: 1, judgeDiam: 120, judgeTutup: 15 } }); await p.reload(); await until(() => n(p, `${P} tbody tr`), 20); expect("more questions to check by wider rules", (await until(cek)) > a, true); await click(p, `${P} .chipbtn`, { hasText: "Cek Kunci" }); expect("only those", await until(async () => (await n(p, BARIS)) > 0 && (await p.locator(BARIS).count()) === (await p.locator(BARIS, { hasText: "Cek kunci" }).count()), true), true);
    bersih(m); await m.admin("score-finalize", { note: "x" }); await p.reload(); await until(() => n(p, BARIS).then((x) => x > 0), true); expect("frozen: nothing to press", await p.locator(`${BARIS} button`).count(), 0); await close();
  },
  /** Ten bars a chart, the count on each; what is not scored yet is left out, not counted as 0. */
  async sebaran() {
    await malamNilai(14); const { p, close } = await buka({}, "admin", "&lihat=sebaran"); await until(() => n(p, ".pan-sebar"), 5); const isi = await p.$$eval(".pan-sebar", (x) => x.map((f) => [f.querySelector("h4").innerText, f.querySelectorAll(".pan-sebar__b").length, [...f.querySelectorAll(".pan-sebar__b b")].reduce((a, b) => a + Number(b.textContent || 0), 0)]));
    expect("five charts, ten bars, everybody once", isi, [["PU & IoT", 10, 13], ["FITB", 10, 13], ["Code Tracing", 10, 13], ["Live Coding", 10, 11], ["Total", 10, 13]]); expect("the middle and the average", /Median \d.*Rata-rata \d/s.test(await txt(p, ".pan-sebar")), true); await close();
    sql(`insert into rec_exam_config (edition_id, config, salt) values (1, '{}', 'rig') on conflict do nothing; update rec_exam_config set config = jsonb_set(config, '{shares}', '{"logika":60,"fitb":40,"kodingan":0}') where edition_id=1`); const b = await buka({ wait: ".pan-tahap" }, "admin", "&lihat=sebaran"); expect("a part that weighs nothing has no chart", [await until(() => n(b.p, ".pan-sebar"), 4), /Code Tracing/.test(await txt(b.p, ".pan-sebars") ?? "")], [4, false]); await b.close();
  },
  /** Its rules: four numbers, each checked by the server's own bounds. */
  async atur() {
    await malamNilai(2); const { p, close } = await buka(); await click(p, `${K} button[aria-label="Aturan Penilaian"]`); expect("what is built in", await p.$$eval(`${D} .stepper`, (x) => x.length), 4); await p.locator(`${D} .stepper button`).nth(1).click(); await dlg(p, "Simpan"); expect("saved", [await until(() => n(p, D), 0), sql("select nilai->>'cekPersen' from pengaturan where kunci like '%penilaian'")], [0, "25"]); await close();
  },
  /** Sixty long names on three screens. */
  async banyak() {
    await malamNilai(60, { panjang: true }); for (const [w, h] of [[1920, 1080], [1366, 768], [390, 844]]) { const { p, close } = await buka({ w, h }); expect(`${w}: a page of twenty, no sideways scroll`, [await until(() => n(p, BARIS), 20), await wide(p)], [20, 0]); if (w === 390) expect("a phone still shows the parts", /FITB.*Live Coding/s.test(await p.locator(`${BARIS} td.who`).first().innerText()), true); for (const v of ["Statistik Soal", "Sebaran"]) { await lihat(p, v); await sleep(500); expect(`${w} ${v}: the phone's line only on a phone`, (await n(p, `${P} .pan-nilai__hp`)) > 0, w === 390 && v === "Statistik Soal"); expect(`${w} ${v}`, await wide(p), 0); if (w === 390 && v === "Statistik Soal") expect("a phone still says how many had it and got it right", /N \d+ · M \d+/.test(await p.locator(`${BARIS} td.who`).first().innerText()), true); } await close(); }
  },
});
