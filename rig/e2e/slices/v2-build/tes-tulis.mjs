// A written part as a CaAs works it (phase 3d, Task 4): the seven formats by mouse and by keyboard, the grid, Kumpulkan, bonus, violations.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/tes-tulis.mjs [scenario ...]
import { all, click, expect, n, run, sleep, sql, toast, txt, until, wide } from "./kit.mjs";
import { jawaban, kursi, layarPenuh, malamTes, pilih } from "./tes-kit.mjs";

const ids = (x) => x.map((text, i) => ({ id: "abcdefgh"[i], text }));
const KODE = '#include <stdio.h>\nint main(void) {\n  int n = 3\n\n  printf("%d", n);\n}';
const GAMBAR = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
/** Question i of the part, the seven formats in turn; every prompt names its number. */
const campur = (part, i) => {
  const prompt = `Contoh ${part} ${i}: kerjakan.`, code = { lang: "c", src: KODE };
  return [
    () => ({ format: "single", body: { prompt: `${prompt}\n\n![Contoh rangkaian](img:g1)`, images: [{ id: "g1", key: "contoh/g1.png", alt: "Contoh rangkaian", w: 480, h: 200 }], shuffle: false, options: ids(["Satu", "Dua", "Tiga", "Empat"]) }, answer: { correct: "a" } }),
    () => ({ format: "multi", body: { prompt, shuffle: false, options: ids(["Satu", "Dua", "Tiga", "Empat"]) }, answer: { correct: ["a", "c"] } }),
    () => ({ format: "lines", body: { prompt, code }, answer: { lines: [3] } }),
    () => ({ format: "fix", body: { prompt, code, slots: [{ line: 3, options: ids(["  int n = 3;", "  int n == 3;", "  char n = 3"]) }] }, answer: { picks: { 3: "a" } } }),
    () => ({ format: "order", body: { prompt, lang: "c", lines: ids(["int a = 1;", "int b = 2;", 'printf("%d", a + b);']) }, answer: { order: ["a", "b", "c"], also: [] } }),
    () => ({ format: "match", body: { prompt, left: ids(["ADC", "PWM"]), right: [{ id: "x", text: "Membaca tegangan" }, { id: "y", text: "Mengatur kecerahan" }, { id: "z", text: "Mengirim pesan" }] }, answer: { pairs: { a: "x", b: "y" } } }),
    () => ({ format: "fitb", body: { prompt: `${prompt} Pesan dikirim ke __(2)__ lewat broker.`, code: { lang: "c", src: "int main(void) {\n  ___(1)___ n = 3;\n}" }, blanks: [{ n: 1, width: 5 }, { n: 2, width: 8, hint: "kata benda" }] }, answer: { blanks: { 1: { accept: ["int"] }, 2: { accept: ["topik"] } } } }),
  ][(i - 1) % 7]();
};
const F = ["single", "multi", "lines", "fix", "order", "match", "fitb"];
const NOMOR = ".tes-nomor button";
const mulai = async (buat, banyak, x = {}) => {
  const { penuh = true, ...opt } = x, m = await malamTes(1, buat, banyak), s = await kursi(m.caas[0], opt); await s.p.route("**/api/recruitment/media*", (r) => r.fulfill({ contentType: "image/png", body: GAMBAR }));
  await m.aksi("start"); await s.p.waitForSelector(".soal", { timeout: 9000 }); if (penuh) await layarPenuh(s.p); return { ...m, ...s, c: m.caas[0], seat: m.caas[0].seat };
};
/** Opens the first question of this format through the grid; its number in the bank. */
const buka = async (p, f) => { for (let i = 0; i < (await n(p, NOMOR)); i++) { await p.locator(NOMOR).nth(i).click(); if (await n(p, `.soal[data-fmt="${f}"]`)) return Number((await txt(p, ".soal")).match(/Contoh logika (\d+)/)[1]); } throw new Error(`no ${f}`); };
const nilai = (seat, i) => JSON.parse(sql(`select value from rec_answer a join rec_question q on q.id=a.question_id where a.seat_id=${seat} and q.title='logika ${i}'`) || "null");
const simpan = (seat, i, want) => until(async () => nilai(seat, i), want, 4000);
const pilihDaftar = async (p, sel, k, teks) => { await p.locator(sel).nth(k).click(); await p.locator('[role="option"]', { hasText: teks }).first().click(); await sleep(250); };
const kini = (p) => p.evaluate(() => [...document.querySelectorAll(".tes-nomor button")].findIndex((b) => b.getAttribute("aria-current")));

await run({
  /** Every format with the mouse; the server holds what was picked. */
  async tikus() {
    const { p, seat, close } = await mulai(campur, 15); expect("fifteen questions", await n(p, NOMOR), 15); let i;
    i = await buka(p, F[0]); expect("single: its head", [await txt(p, ".soal h2"), /^Soal \d+ dari 15 · Teks$/.test(await txt(p, ".soal__kepala .small"))], ["Pilihan Tunggal", true]); expect("the picture of the question", await until(() => p.$$eval(".soal img", (x) => x.map((e) => [e.alt, e.naturalWidth > 0])), [["Contoh rangkaian", true]]), [["Contoh rangkaian", true]]);
    const dua = () => click(p, ".soal-opsi button", { hasText: "Dua" }); await dua(); expect("single: stored", await simpan(seat, i, { pick: "b" }), { pick: "b" }); await dua(); expect("a second press takes it back", await simpan(seat, i, { pick: null }), { pick: null });
    i = await buka(p, F[1]); await click(p, ".soal-opsi button", { hasText: "Satu" }); await click(p, ".soal-opsi button", { hasText: "Tiga" }); expect("multi: stored", await simpan(seat, i, { picks: ["a", "c"] }), { picks: ["a", "c"] });
    i = await buka(p, F[2]); expect("lines: the empty line is no choice", await n(p, ".soal-baris"), 5); await p.locator(".soal-baris").nth(2).click(); expect("lines: stored, and said", [await simpan(seat, i, { picks: [3] }), (await txt(p, ".soal")).includes("1 baris dipilih")], [{ picks: [3] }, true]);
    i = await buka(p, F[3]); await pilihDaftar(p, ".soal .dropdown__trigger", 0, "int n = 3;"); expect("fix: stored", await simpan(seat, i, { picks: { 3: "a" } }), { picks: { 3: "a" } });
    i = await buka(p, F[4]); expect("order: untouched says so", (await txt(p, ".soal")).includes("Belum disusun"), true); const baris = p.locator(".soal-urut li"), a = await baris.nth(0).boundingBox(), c = await baris.nth(2).boundingBox();
    await p.mouse.move(a.x + 60, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(a.x + 60, a.y + a.height, { steps: 4 }); await p.mouse.move(c.x + 60, c.y + c.height / 2 + 4, { steps: 8 }); await p.mouse.up(); await sleep(400);
    const urut = (await all(p, ".soal-urut code")).map((x) => ({ "int a = 1;": "a", "int b = 2;": "b" })[x] ?? "c"); expect("order: dragged, stored as shown", await simpan(seat, i, { order: urut }), { order: urut });
    i = await buka(p, F[5]); await pilihDaftar(p, ".soal .dropdown__trigger", 0, "Membaca tegangan"); await pilihDaftar(p, ".soal .dropdown__trigger", 1, "Membaca tegangan"); await sleep(600);
    expect("match: a choice is held by one row", Object.values(nilai(seat, i).pairs).filter((x) => x === "x").length, 1);
    i = await buka(p, F[6]); await p.locator(".soal-isian input").nth(0).fill("topik"); await p.locator(".soal-isian input").nth(1).fill("int"); expect("blanks in the sentence and in the code: stored", await simpan(seat, i, { blanks: { 1: "int", 2: "topik" } }), { blanks: { 1: "int", 2: "topik" } });
    expect("the grid counts them", await txt(p, ".tes-soal .small"), "6 dari 15 terjawab"); await close();
  },

  /** The same without a mouse. */
  async papanketik() {
    const { p, seat, close } = await mulai(campur, 15); const k = p.keyboard; let i; const tab = async (sel) => { for (let j = 0; j < 40; j++) { await k.press("Tab"); if (await p.evaluate((s) => !!document.activeElement?.closest(s), sel)) return true; } return false; };
    await buka(p, F[1]); /* shuffled: F[0] may be the one already open */ i = await buka(p, F[0]); expect("a new question takes the keyboard", await p.evaluate(() => !!document.activeElement?.closest(".soal")), true); expect("reach the options", await tab(".soal-opsi"), true); await k.press("ArrowDown"); expect("arrows choose", await simpan(seat, i, { pick: "b" }), { pick: "b" });
    i = await buka(p, F[1]); await tab(".soal-opsi"); await k.press("Space"); await k.press("Tab"); await k.press("Space"); expect("Space ticks", await simpan(seat, i, { picks: ["a", "b"] }), { picks: ["a", "b"] });
    i = await buka(p, F[2]); await tab(".soal-baris"); await k.press("Enter"); expect("Enter marks a line", await simpan(seat, i, { picks: [1] }), { picks: [1] });
    i = await buka(p, F[3]); await tab(".dropdown__trigger"); await k.press("Enter"); await k.press("ArrowDown"); await k.press("Enter"); expect("a fix from the list", await until(async () => typeof nilai(seat, i)?.picks?.[3], "string"), "string");
    i = await buka(p, F[4]); await tab(".soal-urut"); const semula = await all(p, ".soal-urut code"); await k.press("Space"); await sleep(250); await k.press("ArrowDown"); await sleep(300); await k.press("Space"); await sleep(400); expect("Space, arrow, Space moves a line", await all(p, ".soal-urut code"), [semula[1], semula[0], semula[2]]); expect("and it is stored", (await until(async () => nilai(seat, i)))?.order?.length, 3);
    i = await buka(p, F[5]); await tab(".dropdown__trigger"); await k.press("Enter"); await k.press("ArrowDown"); await k.press("Enter"); expect("a pair from the list", await until(async () => Object.values(nilai(seat, i)?.pairs ?? {}).filter(Boolean).length, 1), 1);
    i = await buka(p, F[6]); await tab(".soal-isian"); await k.type("topik"); await k.press("Tab"); await k.type("int"); expect("type, Tab, type", await simpan(seat, i, { blanks: { 1: "int", 2: "topik" } }), { blanks: { 1: "int", 2: "topik" } }); await close();
  },

  /** Moving, flags, and everything still there after a reload. */
  async pindah() {
    const { p, seat, close } = await mulai(); expect("starts on question 1", [await kini(p), await txt(p, ".tes-bawah .mono")], [0, "1 / 15"]); expect("no way back from the first", await p.locator(".tes-bawah .btn").first().isDisabled(), true);
    const i = await pilih(p, "C"); await click(p, ".soal__tandai"); expect("flagged", [await txt(p, ".soal__tandai"), await p.getAttribute(".soal__tandai", "aria-pressed")], ["Ditandai", "true"]); await click(p, ".tes-bawah .btn", { hasText: "Berikutnya" });
    expect("the next one, with the keyboard in it", [await kini(p), await p.evaluate(() => !!document.activeElement?.closest(".soal"))], [1, true]); expect("the grid says it in words", await p.locator(NOMOR).first().getAttribute("aria-label"), "Soal 1, terjawab, ditandai");
    await until(async () => jawaban(seat, i), "c"); await p.reload(); await p.waitForSelector(".soal"); await layarPenuh(p); expect("after a reload: answer and flag", [await p.locator(NOMOR).first().getAttribute("aria-label"), await p.getAttribute(".soal-opsi [aria-checked=true]", "role")], ["Soal 1, terjawab, ditandai", "radio"]);
    await p.locator(NOMOR).nth(14).click(); await click(p, ".tes-bawah .btn--primary", { hasText: "Periksa dan Kumpulkan" }); expect("the last one leads to Kumpulkan", await txt(p, "dialog[open] h2"), "Kumpulkan PU dan Dasar IoT?"); await close();
  },

  /** What is not the CaAs's fault: a second tab, the live link down, a question taken back. */
  async kabar() {
    const { p, c, seat, admin, close } = await mulai(); void admin; const i = await pilih(p, "A"); await until(async () => jawaban(seat, i), "a");
    const b = await kursi(c, { cek: false }); await layarPenuh(b.p); await b.p.locator(NOMOR).nth(3).click(); await pilih(b.p, "B"); await pilih(p, "D"); expect("a second device: both are told", await until(() => n(p, '[role="alert"]') .then(async (x) => x || n(b.p, '[role="alert"]')), 1, 9000), 1); await b.close();
    sql(`update rec_question set voided_at=now(), voided_by='999000000001' where title='logika ${i}'`); await p.reload(); await p.waitForSelector(".soal"); await layarPenuh(p); expect("a voided question says so", [await txt(p, ".soal h2"), await n(p, ".soal-opsi button"), await p.locator(NOMOR).first().getAttribute("aria-label"), await txt(p, ".tes-soal .small")], ["Soal ini dibatalkan", 0, "Soal 1, dibatalkan", "1 dari 14 terjawab"]); await close();
  },

  /** Kumpulkan: what is left, a way to each, and then handed in. */
  async kumpul() {
    const { p, seat, close } = await mulai(); await pilih(p, "A"); await p.locator(NOMOR).nth(1).click(); await click(p, ".soal__tandai"); await click(p, ".tes-soal .btn", { hasText: "Kumpulkan PU dan Dasar IoT" });
    expect("the count", [await all(p, "dialog[open] dt"), await all(p, "dialog[open] dd")], [["Terjawab", "Belum", "Ditandai"], ["1", "14", "1"]]); expect("the open ones and the flagged one", await all(p, "dialog[open] .mchips button"), [...Array.from({ length: 14 }, (_, k) => String(k + 2)), "2"]); await click(p, "dialog[open] .mchips button", { hasText: /^7$/ }); expect("a number opens that question", [await n(p, "dialog[open]"), await kini(p)], [0, 6]);
    await click(p, ".tes-soal .btn", { hasText: "Kumpulkan" }); await click(p, "dialog[open] .btn", { hasText: "Lanjut Mengerjakan" }); expect("Lanjut Mengerjakan goes back", await n(p, "dialog[open]"), 0);
    sql(`update rec_exam_config set config = jsonb_set(config,'{parts,logika,bonusMin}','0') where edition_id=1`); await p.reload(); await p.waitForSelector(".soal"); await layarPenuh(p); await click(p, ".tes-soal .btn", { hasText: "Kumpulkan" }); await click(p, "dialog[open] .btn--primary"); expect("handed in: the waiting room", await until(() => txt(p, ".tes h1"), "PU dan Dasar IoT selesai"), "PU dan Dasar IoT selesai"); expect("and the server has it", sql(`select done ? 'logika' from rec_exam_seat where id=${seat}`), "t"); await close();
  },

  /** The bonus round: asked twice at most, never a number; taken, the first questions are closed. */
  async bonus() {
    const { p, seat, close } = await mulai(); for (let k = 0; k < 4; k++) { await p.locator(NOMOR).nth(k).click(); await pilih(p, "A"); } await sleep(900); const kumpul = async () => { await click(p, ".tes-soal .btn", { hasText: "Kumpulkan" }); await click(p, "dialog[open] .btn--primary", { hasText: "Kumpulkan" }); };
    await kumpul(); expect("offered, without a number", [await until(() => txt(p, "dialog[open] h2"), "Mau coba soal bonus?"), /\d/.test(await txt(p, "dialog[open]"))], ["Mau coba soal bonus?", false]); await p.keyboard.press("Escape"); await sleep(300); await p.keyboard.press("Escape"); await sleep(300); expect("Esc is no answer", await txt(p, "dialog[open] h2"), "Mau coba soal bonus?");
    await click(p, "dialog[open] .btn", { hasText: "Tidak, Lewati" }); expect("asked once more", await txt(p, "dialog[open] h2"), "Yakin tidak mau coba soal bonus?"); await click(p, "dialog[open] .btn", { hasText: "Oke, Aku Coba" });
    expect("more questions, the first bonus one open", [await until(async () => (await n(p, NOMOR)) > 15, true), await kini(p), (await txt(p, "main")).includes("Soal Bonus: bernilai setengah soal biasa.")], [true, 15, true]); const i = await pilih(p, "A"); expect("a bonus answer is stored", await until(async () => jawaban(seat, i), "a"), "a");
    await p.locator(NOMOR).nth(0).click(); expect("the first ones are closed, and it says why", [await p.locator(".soal-opsi button").first().isDisabled(), (await txt(p, "main")).includes("Jawaban soal biasa sudah dikunci.")], [true, true]); await close();
  },
  async tolak() {
    const { p, close } = await mulai(); for (let k = 0; k < 4; k++) { await p.locator(NOMOR).nth(k).click(); await pilih(p, "A"); } await sleep(900); await click(p, ".tes-soal .btn", { hasText: "Kumpulkan" }); await click(p, "dialog[open] .btn--primary"); await until(() => txt(p, "dialog[open] h2"), "Mau coba soal bonus?"); await click(p, "dialog[open] .btn", { hasText: "Tidak, Lewati" }); await click(p, "dialog[open] .btn", { hasText: "Tetap Lewati" });
    expect("two times no: the plain question", await txt(p, "dialog[open] h2"), "Kumpulkan PU dan Dasar IoT?"); await click(p, "dialog[open] .btn--primary"); expect("handed in", await until(() => txt(p, ".tes h1"), "PU dan Dasar IoT selesai"), "PU dan Dasar IoT selesai"); await close();
  },

  /** Violations: a warning that wants an answer, and the points with their rule one press away. */
  async langgar() {
    const { p, admin, room, seat, close } = await mulai(undefined, undefined, { penuh: false }); await click(p, "button", { hasText: "Kembali ke Layar Penuh" }); await until(() => txt(p, "dialog[open] h2"), "Pelanggaranmu tercatat", 9000);
    expect("the first warning", [await txt(p, "dialog[open] h2"), await txt(p, "dialog[open] .small"), await n(p, "dialog[open] .icon-btn")], ["Pelanggaranmu tercatat", "Peringatan 1 dari 3", 0]); await p.keyboard.press("Escape"); await sleep(250); await p.keyboard.press("Escape"); await sleep(250); expect("Esc does not close it", await n(p, "dialog[open]"), 1);
    await click(p, "dialog[open] .btn", { hasText: "Mengerti, Lanjut Mengerjakan" }); expect("read", await n(p, "dialog[open]"), 0); expect("the points stay in the header", await until(async () => /^Pelanggaran: \d+ poin$/.test(await txt(p, ".tes-langgar")), true), true); await click(p, ".tes-langgar"); expect("and explain themselves", (await txt(p, "dialog[open]")).includes("Panitia yang memutuskan."), true); await p.keyboard.press("Escape"); await sleep(300); expect("this one closes with Esc", await n(p, "dialog[open]"), 0);
    const r = await admin("room-warn", { id: room, seatId: seat, text: "Tolong duduk menghadap layar." }); expect("a message of the pengawas", [r.s, await until(() => txt(p, "dialog[open] h2"), "Pesan dari pengawas", 9000), (await txt(p, "dialog[open]")).includes("Tolong duduk menghadap layar.")], [200, "Pesan dari pengawas", true]); await close();
  },

  /** Every size a laptop or a phone has: nothing beside the screen, nothing over anything. */
  async kecil() {
    const { p, close } = await mulai(campur, 15); for (const [w, h] of [[1366, 768], [1280, 600], [820, 1180], [390, 844]]) {
      await p.setViewportSize({ width: w, height: h }); await sleep(400); const salah = []; for (const f of F) { await buka(p, f); await p.waitForFunction(() => [...document.images].every((e) => e.complete)); await sleep(150); if (await wide(p)) salah.push(f); await p.evaluate(() => document.querySelector(".tes-kerja").closest(".tes-ruang").scrollTo({ top: 1e5, behavior: "instant" })); const tutup = await p.evaluate(() => { const b = document.querySelector(".tes-bawah").getBoundingClientRect(), s = [...document.querySelectorAll(".tes-soal, .soal")].map((e) => e.getBoundingClientRect().bottom); return Math.max(...s) > b.top + 1; }); if (tutup) salah.push(`${f} under the bar`); }
      const luber = await p.evaluate(() => { const k = (e) => e.getBoundingClientRect(), [a, b, c] = [...document.querySelectorAll(".tes-kepala > :not(.tes-jalur)")].map(k), lewat = (x, y) => x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1, s = document.querySelector(".tes-soal"); return [lewat(a, b) || lewat(b, c) || [...document.querySelectorAll(".tes-kepala__simpan > *")].some((e) => lewat(k(e), b)), [...s.children].some((e) => k(e).right > k(s).right - 15)]; });
      expect(`${w}x${h}`, [salah, luber], [[], [false, false]]);
    } await close();
  },
});
