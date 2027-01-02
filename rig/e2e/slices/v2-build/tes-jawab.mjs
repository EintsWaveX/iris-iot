// No answer of the written test is lost without a word (phase 3d, Task 1; research faults F1 to F6).
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/tes-jawab.mjs [scenario ...]
import { click, expect, n, run, sleep, sql, toast, txt, until } from "./kit.mjs";
import { BASE } from "../../lib.mjs";
import { jawaban, kursi, layarPenuh, malamTes, pilih } from "./tes-kit.mjs";

const isi = async (p, s) => ((await txt(p, "body")) ?? "").includes(s);
/** The evening running with one seat on question 1; `putus` cuts only what `pola` names. */
const mulai = async (x = {}) => { const m = await malamTes(1); const s = await kursi(m.caas[0], x); await m.aksi("start"); await s.p.waitForSelector(".soal-opsi button", { timeout: 9000 }); await layarPenuh(s.p); return { ...m, ...s, c: m.caas[0], seat: m.caas[0].seat }; };
const putus = async (p, pola) => { let mati = true; await p.route(`**/api/recruitment/${pola}*`, (r) => (mati ? r.abort() : r.continue())); return () => (mati = false); };

await run({
  /** F1: the Master's hold lands between a pick and its send. */
  async tahan() {
    const { p, seat, close } = await mulai(); sql(`update rec_exam_seat set held_at=now() where id=${seat}`); const i = await pilih(p, "B"); await sleep(1500);
    expect("held: not stored, still here", [jawaban(seat, i), await p.evaluate((k) => localStorage.getItem(k) !== null, `iris-rec-ans:${seat}:logika`)], [null, true]); expect("the page covers and stops the questions", [await until(() => isi(p, "Pengawas menahan kursimu"), true, 14000), await until(() => p.$$eval("[inert] .soal-opsi button", (x) => x.length > 0), true)], [true, true]);
    sql(`update rec_exam_seat set held_at=null where id=${seat}`); expect("let go: it arrives by itself", await until(async () => jawaban(seat, i), "b", 16000), "b"); await close();
  },

  /** F2: the sign-in ends in the middle of the part. */
  async sesi() {
    const { p, c, seat, close } = await mulai(); const kuki = await p.context().cookies(); await p.context().clearCookies(); const i = await pilih(p, "C"); expect("signed out: said at once, not after five minutes", await until(() => isi(p, "Masuk Dulu"), true, 6000), true); expect("nothing stored yet", jawaban(seat, i), null);
    await p.context().addCookies(kuki); await p.goto(`${BASE}/recruitment/test`); expect("signed in again: the answer goes out", await until(async () => jawaban(seat, i), "c", 9000), "c"); void c; await close();
  },

  /** F4: the first laptop was offline; the second one answered after it. */
  async lama() {
    const { p, c, seat, close } = await mulai(); const i = await pilih(p, "A"); await until(async () => jawaban(seat, i), "a"); const nyala = await putus(p, "test-answer"); await pilih(p, "B"); await sleep(700);
    const b = await kursi(c, { cek: false }); await layarPenuh(b.p); await pilih(b.p, "D"); expect("the second laptop's answer", await until(async () => jawaban(seat, i), "d"), "d"); await b.close();
    nyala(); expect("the first one comes back: told, and it shows the newer answer", [(await toast(p, "x")).includes("perangkat lain") || (await until(() => isi(p, "perangkat lain"), true, 16000)), jawaban(seat, i)], [true, "d"]); await sleep(1500); expect("and it stays", jawaban(seat, i), "d"); await close();
  },

  /** F5: the part ends while an answer is still on its way. */
  async habis() {
    const { p, aksi, seat, close } = await mulai(); const nyala = await putus(p, "test-answer"); const i = await pilih(p, "B"); await sleep(700); await aksi("skip"); expect("the card counts what has not arrived", await until(() => isi(p, "1 jawaban terakhir masih dikirim"), true, 4000), true);
    nyala(); expect("inside the grace it still arrives", await until(async () => jawaban(seat, i), "b", 5000), "b"); await close();
  },
  async hilang() {
    const { p, aksi, close } = await mulai(); await putus(p, "test-answer"); await pilih(p, "B"); await sleep(700); await aksi("skip"); expect("it never arrives: said, never 'saved'", [await until(() => isi(p, "tidak sampai ke server"), true, 12000), await isi(p, "Jawabanmu sudah tersimpan")], [true, false]); await close();
  },

  /** The whole line is down when the Master ends the part, and comes back after the grace: the page never saw the end. */
  async lewat() {
    const { p, aksi, close } = await mulai(); await p.context().setOffline(true); await pilih(p, "B"); await sleep(900); await aksi("skip"); await sleep(8000); await p.context().setOffline(false);
    expect("in the waiting room", await until(() => n(p, ".tes-lobi"), 1, 20000), 1); expect("what was lost is said there", await until(() => txt(p, ".tes-hilang"), "1 jawaban terakhir tidak sampai ke server. Panggil Asisten sekarang.", 6000), "1 jawaban terakhir tidak sampai ke server. Panggil Asisten sekarang."); await sleep(7000); expect("and stays", await n(p, ".tes-hilang"), 1);
    await aksi("start"); await until(() => n(p, ".tes-kepala"), 1, 12000); await layarPenuh(p); expect("the next part starts without it", await n(p, ".tes-hilang"), 0); await sleep(5200); await aksi("skip"); await until(() => n(p, ".tes-lobi"), 1, 12000); expect("nothing lost in that one: nothing said", await n(p, ".tes-hilang"), 0); await close();
  },
  /** F3: Kumpulkan with an answer that could not go out asks for no bonus count, so nothing is locked. */
  async kumpul() {
    let tanya = 0; const { p, seat, close } = await mulai(); await p.route("**/api/recruitment/test-bonus*", (r) => (tanya++, r.continue())); const nyala = await putus(p, "test-answer"); const i = await pilih(p, "B"); await click(p, "button", { hasText: "Kumpulkan" }); await click(p, "dialog[open] .btn--primary, [role=dialog] .btn--primary"); await sleep(1500);
    expect("not handed in, not counted", [tanya, sql(`select done::text from rec_exam_seat where id=${seat}`), sql(`select draw->'logika' ? 'lockedAt' from rec_exam_seat where id=${seat}`)], [0, "{}", "f"]); nyala(); expect("and the answer still counts", await until(async () => jawaban(seat, i), "b", 16000), "b"); await close();
  },
});
