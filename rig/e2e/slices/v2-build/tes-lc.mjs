// Live Coding as a CaAs works it (phase 3d, Task 5): the draw, the problems, the code kept on the server, the judge's answers, Selesai.
// The rig has no judge: `nilai()` writes its answer. cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/tes-lc.mjs [scenario ...]
import { all, click, expect, kue, n, rig, run, sleep, sql, start, toast, txt, until, wide } from "./kit.mjs";
import { bankC, keUndian, kursi, layarPenuh, malamTes, TES } from "./tes-kit.mjs";
import { BASE } from "../../lib.mjs";

const SOAL = ".lck-soal button", ED = ".cm-content", HASIL = ".lck-hasil";
const mulai = async (x = {}) => {
  const { jalan = true, banyak = 1, siap, ...opt } = x, m = await malamTes(banyak), c = m.caas[0]; bankC(); siap?.(); const s = await kursi(c, opt); keUndian(m.room); await until(() => n(s.p, ".lck-kartu"), undefined, 9000);
  if (jalan) { await m.aksi("start"); await until(() => n(s.p, ED), undefined, 9000); } await layarPenuh(s.p); return { ...m, ...s, c, seat: c.seat };
};
const kode = (p) => p.$$eval(".cm-line", (x) => x.map((e) => e.textContent).join("\n"));
const ketik = async (p, teks) => { await p.locator(ED).click(); await p.keyboard.press("Control+a"); await p.keyboard.insertText(teks); };
/** The code the server holds for the problem with this title. */
const draf = (seat, judul) => sql(`select d.code from rec_c_draft d join rec_c_problem p on p.id=d.problem_id where d.seat_id=${seat} and p.title='${judul}'`);
/** The judge's answer to what waits: a verdict per test, or the compiler's words. */
const nilai = (seat, v, log) => sql(`update rec_c_submission set status='selesai', finished_at=now(), passed=${v.filter((x) => x === "ac").length}, total=${v.length || "null"}, outcome='${JSON.stringify({ compile: { ok: !log, log: log ?? "" }, verdicts: v.map((x) => ({ v: x, ms: 3 })) }).replace(/'/g, "''")}'::jsonb where seat_id=${seat} and status='antre'`);
const judul = async (p, i) => txt(p, `${SOAL} >> nth=${i} >> b`);

await run({
  /** The draw: closed cards, one press, the problems by name only, and it stays open after a reload. */
  async undian() {
    const { p, aksi, close } = await mulai({ jalan: false }); expect("the draw", [await txt(p, ".lck h1"), await n(p, ".lck-kartu"), await n(p, ".lck-kartu[data-up]")], ["Putar 5 Soalmu", 5, 0]);
    expect("no name before the press", [(await txt(p, "main")).includes("Contoh"), await p.locator(".lck-kartu").first().getAttribute("aria-label")], [false, "Kartu belum dibuka"]); expect("the clock says it stands still", (await txt(p, ".tes-waktu")).includes("Waktu belum berjalan"), true); expect("See Your Problems waits", await p.locator(".btn", { hasText: "Lihat Soalmu" }).isDisabled(), true);
    await click(p, ".btn", { hasText: "Putar Undianku" }); expect("all turned", await until(() => n(p, ".lck-kartu[data-up]"), 5, 4000), 5); expect("each with its level", (await all(p, ".lck-kartu .badge")).every((x) => ["Mudah", "Sedang", "Susah"].includes(x)), true);
    await p.reload(); await until(() => n(p, ".lck-kartu"), undefined, 9000); await layarPenuh(p); expect("still open after a reload", await until(() => n(p, ".lck-kartu[data-up]"), 5), 5);
    await click(p, ".btn", { hasText: "Lihat Soalmu" }); expect("the list and how it is scored", [await txt(p, ".lck h1"), await n(p, ".lck-daftar li"), (await txt(p, "main")).includes("Cara menilai"), (await txt(p, "main")).includes("Editor terbuka saat pengawas memulai waktu Live Coding")], ["Soalmu Malam Ini", 5, true, true]); expect("no text of a problem yet", (await p.content()).includes("RAHASIA"), false);
    await click(p, ".btn", { hasText: "Kembali" }); expect("back to the cards", await n(p, ".lck-kartu"), 5); await aksi("start"); expect("the editor opens by itself", await until(() => n(p, ED), 1, 9000), 1); await close();
  },

  /** Writing: every problem keeps its own code, on the server, and a second laptop opens with it. */
  async tulis() {
    const { p, c, seat, close } = await mulai(); const a = await judul(p, 0), b = await judul(p, 1); expect("the first problem", [await txt(p, ".lck-teks h2"), (await txt(p, ".lck-teks")).includes("RAHASIA-SOAL"), await n(p, ".lck-teks pre"), (await kode(p)).includes("int main(void)")], [a, true, 2, true]);
    await ketik(p, "// kode a"); expect("it says so when the server has it", [await until(() => draf(seat, a), "// kode a"), await until(() => txt(p, ".tes-simpan"), "Kode tersimpan")], ["// kode a", "Kode tersimpan"]);
    await p.locator(SOAL).nth(1).click(); expect("the second one starts clean", [await txt(p, ".lck-teks h2"), (await kode(p)).includes("int main(void)")], [b, true]); await ketik(p, "// kode b"); await p.locator(SOAL).nth(0).click(); expect("the first kept its own", await kode(p), "// kode a"); expect("both on the server", [draf(seat, a), await until(() => draf(seat, b), "// kode b")], ["// kode a", "// kode b"]);
    await p.evaluate(() => navigator.clipboard && Object.defineProperty(navigator, "clipboard", { value: { writeText: (t) => ((window.__salin = t), Promise.resolve()) } })); await click(p, ".lck-teks button[aria-label^='Salin']"); expect("Copy takes the sample", [await p.evaluate(() => window.__salin), await n(p, ".lck-teks button[aria-label^='Tersalin']")], ["1 2\n", 1]);
    const dua = await start("guest", TES, { before: async (q) => { await q.context().addCookies(kue(c.cookie)); } }); await until(() => n(dua.p, ED), undefined, 9000); await layarPenuh(dua.p); expect("another laptop: the same code", await kode(dua.p), "// kode a");
    await ketik(dua.p, "// dari laptop dua"); await until(() => draf(seat, a), "// dari laptop dua"); await ketik(p, "// laptop lama"); expect("the older screen gives way and says it", [await until(() => kode(p), "// dari laptop dua"), (await toast(p)).includes("perangkat lain"), draf(seat, a)], ["// dari laptop dua", true, "// dari laptop dua"]);
    await ketik(p, "// lanjut"); expect("and goes on from there", await until(() => draf(seat, a), "// lanjut"), "// lanjut"); await dua.close(); await close();
  },

  /** Mulai dari Awal, with a way back. */
  async ulang() {
    const { p, seat, close } = await mulai(); const a = await judul(p, 0), tombol = p.locator(".btn", { hasText: "Mulai dari Awal" }); expect("nothing to start over yet", await tombol.isDisabled(), true); await ketik(p, "// kode a"); await until(() => draf(seat, a), "// kode a"); await tombol.click(); expect("the template, and a toast", [(await kode(p)).includes("int main(void)"), await toast(p, "Kode dikembalikan ke kerangka awal.")], [true, "Kode dikembalikan ke kerangka awal."]);
    await click(p, ".toast button", { hasText: "Urungkan" }); expect("taken back, on the server too", [await kode(p), await until(() => draf(seat, a), "// kode a")], ["// kode a", "// kode a"]); await close();
  },

  /** The judge: the place in the queue, the samples, a compile error, a Submit that tells no result. */
  async judge() {
    const { p, seat, close } = await mulai(); expect("no judge: said", (await txt(p, "main")).includes("Judge belum siap"), true); await ketik(p, "// coba"); await click(p, ".lck-kode .btn", { hasText: "Run Sample" }); expect("waiting, with its place", await until(async () => (await txt(p, HASIL)).includes("urutan ke-1 dari 1"), true), true); expect("the code went along", sql(`select kind||' '||code from rec_c_submission where seat_id=${seat}`), "run // coba");
    nilai(seat, ["ac", "wa"]); expect("one of two", await until(async () => (await txt(p, HASIL)).includes("1 dari 2 test lolos"), true), true); expect("each sample in words", await all(p, `${HASIL} li`), ["Contoh 1: Lolos", "Contoh 2: Jawaban salah"]);
    await click(p, ".lck-kode .btn", { hasText: "Run Sample" }); await sleep(500); nilai(seat, [], "s.c:3: error: expected ';'"); expect("the compiler's words", await until(async () => (await txt(p, HASIL)).includes("error: expected ';'"), true), true);
    await click(p, ".lck-kode .btn", { hasText: "Submit" }); expect("the row waits for the judge", await until(async () => (await txt(p, `${SOAL} >> nth=0`)).includes("menunggu judge"), true), true); nilai(seat, ["ac", "wa", "wa"]); expect("judged, without a word on how", [await until(async () => (await txt(p, HASIL)).includes("Submit diterima dan dinilai. Hasilnya tidak ditampilkan."), true), await n(p, `${HASIL} li`), (await txt(p, `${SOAL} >> nth=0`)).includes("sudah dikirim")], [true, 0, true]);
    await p.locator(SOAL).nth(1).click(); expect("the other problem has no result of its own", await n(p, HASIL), 0); await close();
  },

  /** A judge that answers: no banner. An empty program is refused in words. */
  async siap() {
    const { p, close } = await mulai({ siap: () => sql(`insert into server (nama, kode, info_sistem, kondisi_pada) values ('PC Contoh','PC1','{"judge":true}','2026-12-03')`) }); expect("no banner", (await txt(p, "main")).includes("Judge belum siap"), false); await ketik(p, " "); await click(p, ".lck-kode .btn", { hasText: "Submit" }); expect("nothing to send", await toast(p, "Kodenya masih kosong."), "Kodenya masih kosong."); await close();
  },

  /** Selesai names what was never sent; the bonus round is asked first when it is earned. */
  async selesai() {
    const { p, seat, close } = await mulai(); await click(p, ".tes-bawah .btn", { hasText: "Selesai" }); await click(p, "dialog[open] .btn", { hasText: "Tidak, Lewati" }); await click(p, "dialog[open] .btn", { hasText: "Tetap Lewati" }); expect("what is not sent yet", [await txt(p, "dialog[open] h2"), (await txt(p, "dialog[open]")).includes("Belum di-Submit: soal 1, 2, 3, 4, 5. Kode yang sudah kamu tulis dikirim otomatis di akhir tes, tanpa potongan nilai.")], ["Selesai Live Coding?", true]); await p.screenshot({ path: "../../.rig/shots/audit/v2-build/lc-selesai.png" }); await click(p, "dialog[open] .btn", { hasText: "Lanjut Mengerjakan" }); expect("back to work", await n(p, "dialog[open]"), 0);
    await ketik(p, "// akhir"); await click(p, ".tes-bawah .btn", { hasText: "Selesai" }); await click(p, "dialog[open] .btn", { hasText: "Ya, Selesai" }); expect("the waiting room", await until(() => n(p, ".tes-lobi"), 1, 9000), 1); expect("the last code went first", sql(`select code from rec_c_draft where seat_id=${seat}`), "// akhir"); await close();
  },
  async bonus() {
    const { p, seat, close } = await mulai(); for (let i = 0; i < 5; i++) { await p.locator(SOAL).nth(i).click(); await click(p, ".lck-kode .btn", { hasText: "Submit" }); } await until(() => sql(`select count(*) from rec_c_submission where seat_id=${seat}`), "5"); nilai(seat, ["ac"]);
    await click(p, ".tes-bawah .btn", { hasText: "Selesai" }); expect("offered", await until(() => txt(p, "dialog[open] h2"), "Mau coba soal bonus?"), "Mau coba soal bonus?"); await until(() => p.locator("dialog[open] .btn--primary").isEnabled(), true); await click(p, "dialog[open] .btn", { hasText: "Ya, Coba Soal Bonus" });
    expect("its own row, the first one open", [await until(async () => (await n(p, SOAL)) > 5, true), await p.locator(SOAL).nth(5).getAttribute("aria-current"), (await txt(p, ".lck-teks")).includes("Soal Bonus: bernilai setengah soal biasa.")], [true, "true", true]); await ketik(p, "// bonus"); expect("its code is kept too", await until(() => sql(`select count(*) from rec_c_draft where seat_id=${seat} and code='// bonus'`), "1"), "1"); await close();
  },

  /** A hold and the last second: what was typed still reaches the server. */
  async tahan() {
    const { p, seat, tahan, close } = await mulai(); const a = await judul(p, 0); await ketik(p, "// sebelum"); await until(() => draf(seat, a), "// sebelum"); await ketik(p, "// saat ditahan"); await tahan(seat, true); await until(() => n(p, ".tes-tutup"), 1); expect("out of reach", await n(p, "[inert] .cm-editor"), 1); await tahan(seat, false); expect("let go: it went out", await until(() => draf(seat, a), "// saat ditahan", 9000), "// saat ditahan"); await close();
  },
  async habis() {
    const { p, seat, close } = await mulai(); const a = await judul(p, 0); const jam = JSON.parse(sql(`select state->'runs'->'livecode' from rec_exam_room order by id desc limit 1`)); rig("clock", new Date(jam.startedAt + jam.durMs - 16000).toISOString()); await p.reload(); await until(() => n(p, ED), undefined, 9000); await layarPenuh(p); await until(async () => /00:00:0[1-3]/.test(await txt(p, ".tes-waktu")), true, 20000); await ketik(p, "// detik terakhir"); expect("the card", await until(() => txt(p, ".tes-tutup h2"), "Waktu bagian ini habis", 9000), "Waktu bagian ini habis"); expect("the last line is kept", await until(() => draf(seat, a), "// detik terakhir"), "// detik terakhir"); expect("then the waiting room", await until(() => n(p, ".tes-lobi, .tes-masuk"), 1, 9000), 1); await close();
  },
  /** The line is down in the last seconds and back inside the grace: the card waits for the code. */
  async habisPutus() {
    const { p, seat, aksi, close } = await mulai(); const a = await judul(p, 0); await sleep(5200); let mati = true; await p.route("**/api/recruitment/lcc-draft*", (r) => (mati ? r.abort() : r.continue())); await ketik(p, "// baris terakhir"); await sleep(1800); await aksi("skip"); await until(() => n(p, ".tes-tutup"), 1, 6000); await sleep(2300); expect("the card is still there", await n(p, ".tes-tutup"), 1); mati = false; expect("the last line arrives", await until(() => draf(seat, a), "// baris terakhir", 5000), "// baris terakhir"); await close();
  },
  /** One bad answer of the server does not take the editor away. */
  async putus() {
    const { p, close } = await mulai(); await ketik(p, "// tetap"); await p.route("**/api/recruitment/lcc", (r) => r.fulfill({ status: 409, contentType: "application/json", body: '{"ok":false,"kode":"belum_dibuka"}' })); await click(p, ".lck-kode .btn", { hasText: "Run Sample" }); await sleep(2500); expect("still here", await kode(p), "// tetap"); await close();
  },

  /** Copy and paste inside the page is no violation, however it was copied; text from elsewhere is. */
  async tempel() {
    const { p, seat, close } = await mulai(); await p.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(BASE).origin }); const tempelan = () => Number(sql(`select count(*) from rec_strike where seat_id=${seat} and 'tempel'=any(kinds)`)), k = p.keyboard;
    await ketik(p, "// "); await click(p, ".lck-teks button[aria-label^='Salin']"); await p.locator(ED).click(); await k.press("Control+End"); await k.press("Control+v"); await sleep(400); expect("a sample by its Copy button", (await kode(p)).startsWith("// 1 2"), true);
    await ketik(p, "int a = 1;"); await k.press("Control+c"); await k.press("Control+v"); await sleep(400); expect("a whole line, nothing selected", (await kode(p)).match(/int a = 1;/g)?.length, 2); await sleep(800); expect("neither is a violation", tempelan(), 0);
    await p.evaluate(() => navigator.clipboard.writeText("dari luar")); await k.press("Control+v"); await sleep(1200); expect("from elsewhere: not in, and counted", [(await kode(p)).includes("dari luar"), tempelan()], [false, 1]); await close();
  },

  /** Every size: the two buttons in sight on a laptop, nothing beside the screen or under the bar. */
  async kecil() {
    const { p, seat, close } = await mulai(); await click(p, ".lck-kode .btn", { hasText: "Run Sample" }); await sleep(400); nilai(seat, ["ac", "wa"]); await until(() => n(p, `${HASIL} li`), 2);
    for (const [w, h] of [[1920, 1080], [1366, 768], [820, 1180], [390, 844]]) {
      await p.setViewportSize({ width: w, height: h }); await sleep(400); const ruang = p.locator(".tes-ruang").first(); await ruang.evaluate((e) => e.scrollTo({ top: 0, behavior: "instant" })); const terlihat = await p.evaluate(() => { const b = document.querySelector(".tes-bawah").getBoundingClientRect(); return [...document.querySelectorAll(".lck-kode .btn")].every((e) => e.getBoundingClientRect().bottom <= b.top); });
      await ruang.evaluate((e) => e.scrollTo({ top: 1e5, behavior: "instant" })); const bawah = await p.evaluate(() => Math.max(...[...document.querySelectorAll(".lck-kiri, .lck-kode")].map((e) => e.getBoundingClientRect().bottom)) <= document.querySelector(".tes-bawah").getBoundingClientRect().top + 1); expect(`${w}x${h}`, [await wide(p), w > 1099 ? terlihat : true, bawah], [0, true, true]);
    } await close();
  },
});
