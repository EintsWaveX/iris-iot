// An evening of Tes Tulis on the rig: a bank of made-up questions, one room, its Master and its CaAs, all through the API.
import { clock, fresh, kue, sql, start } from "./kit.mjs";
import { caasBaru, duduk, sebagai, slotBaru } from "./caas-kit.mjs";

export const TES = "/recruitment/test", MASTER = "999000000001";
const kutip = (x) => `'${JSON.stringify(x).replace(/'/g, "''")}'::jsonb`;
/** Question i of a part: which number is i? The right option is `a`. */
const satu = (part, i) => ({ body: { prompt: `Contoh ${part} ${i}: pilih angka ${i}.`, shuffle: false, options: ["a", "b", "c", "d"].map((id, j) => ({ id, text: `Angka ${i + j}` })) }, answer: { correct: "a" }, format: "single" });
export const bank = (buat = satu, n = 20) => sql(`insert into rec_question (edition_id,part,lang,format,title,body,answer,status,created_by,updated_by) values ${["logika", "fitb", "kodingan"].flatMap((part) => Array.from({ length: n }, (_, i) => { const q = buat(part, i + 1); return `(1,'${part}','${part === "logika" ? "text" : "c"}','${q.format}','${part} ${i + 1}',${kutip(q.body)},${kutip(q.answer)},'ready','${MASTER}','${MASTER}')`; })).join(",")}`);
/** 1 December 20.05: the room is open, `n` CaAs may sit down. { admin, room, caas, aksi(act, more), mulai() }. */
export const malamTes = async (n = 1, buat, soal) => {
  fresh(); clock("20:05"); const admin = await sebagai("admin"); bank(buat, soal); const slot = slotBaru("tes_tulis", 0, "null", 10), caas = [];
  for (let i = 0; i < n; i++) { const c = await caasBaru(admin, `10101230${String(300 + i).padStart(4, "0")}`, { nama: ["Rani Contoh", "Tono Contoh", "Sari Contoh"][i] }); duduk(c.id, slot, "tes_tulis"); caas.push(c); }
  const wajib = async (aksi, body) => { const r = await admin(aksi, body); if (r.s !== 200) throw new Error(`${aksi} ${JSON.stringify(body)}: ${JSON.stringify(r)}`); return r; };
  const room = (await wajib("room-setup", { slotId: slot, pengawas: [MASTER] })).id ?? Number(sql(`select id from rec_exam_room where slot_id=${slot}`));
  await wajib("room-master", { id: room, act: "claim" });
  const aksi = async (act, x = {}) => wajib("room-act", { id: room, act, seq: Number(sql(`select state->>'seq' from rec_exam_room where id=${room}`)), ...x });
  await aksi("open");
  return { admin, room, caas, aksi, tahan: (seatId, hold) => wajib("room-hold", { id: room, seatId, hold }) };
};
/** The page of this CaAs, already checked in unless `cek: false`. */
export const kursi = async (c, { cek = true, tab = "tab-kit00", path = TES, ...x } = {}) => {
  if (cek) await masukKursi(c, tab);
  return start("guest", path, { ...x, before: async (p) => { await p.context().addCookies(kue(c.cookie)); await x.before?.(p); } });
};
/** What the server holds for a seat: { question id: picked option }. */
export const tersimpan = (seat) => JSON.parse(sql(`select coalesce(json_object_agg(question_id, value->>'pick'),'{}') from rec_answer where seat_id=${seat}`));
/** Past the covers a new page shows, in whatever order they come: a warning, full screen. Two seconds without one ends it. */
export const layarPenuh = async (p) => {
  for (let tenang = 0, i = 0; tenang < 5 && i < 30; i++) {
    const b = p.locator("button", { hasText: /^(Mengerti.*|Kembali ke Layar Penuh)$/ }).filter({ visible: true }).last();
    if (await b.count()) { tenang = 0; await b.click({ timeout: 1000 }).catch(() => {}); } else tenang++;
    await p.waitForTimeout(400);
  }
};
/** Picks option A to D of the open question; the question's number in the bank. */
export const pilih = async (p, huruf) => { await p.locator(".soal-opsi button", { hasText: new RegExp(`^${huruf}`) }).filter({ visible: true }).first().click({ timeout: 3000 }); return Number((await p.locator("main, body").first().innerText()).match(/pilih angka (\d+)/)[1]); };
/** The stored option of bank question `i` of a part for a seat, or null. */
export const jawaban = (seat, i, part = "logika") => sql(`select value->>'pick' from rec_answer a join rec_question q on q.id=a.question_id where a.seat_id=${seat} and q.title='${part} ${i}'`) || null;
/** Made-up Live Coding problems, `n` per tier, ready and checked; the statement holds the word RAHASIA-SOAL. */
export const bankC = (n = 12) => sql(`insert into rec_c_problem (edition_id,title,tier,body,samples,tests,reference,check_ok,status) values ${["easy", "medium", "hard"].flatMap((tier) => Array.from({ length: n }, (_, i) => `(1,'Contoh ${tier} ${i + 1}','${tier}',${kutip({ statement: `RAHASIA-SOAL ${tier} ${i + 1}: cetak jumlah dua bilangan.`, input: "Dua bilangan.", output: "Satu bilangan.", starter: "#include <stdio.h>\nint main(void) {\n  return 0;\n}\n" })},${kutip([{ input: "1 2\n", output: "3\n" }])},${kutip([{ input: "4 5\n", output: "9\n" }])},'int main(void){return 0;}',true,'ready')`)).join(",")}`);
/** Straight to the draw of Live Coding, past the written parts (each would cost five seconds of grace). */
export const keUndian = (room) => sql(`update rec_exam_room set state = state || '{"stage":"spin","cur":"livecode"}' where id=${room}`);
/** Checks a CaAs in without a page. */
export const masukKursi = async (c, tab = "tab-kit00") => { for (const step of ["fullscreen", "connection", "name"]) { const r = await c.ke("test-checkin", { step, tab, info: { rttMs: 1, offsetMs: 0, chromium: true } }); if (r.s !== 200) throw new Error(`checkin ${step}: ${JSON.stringify(r)}`); c.seat = r.seat.id; } return c.seat; };
