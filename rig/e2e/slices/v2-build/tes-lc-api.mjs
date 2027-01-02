// Live Coding's server side: the seat's own time, a pause, a hold, the draw and the code kept on the server (phase 3d, Task 2).
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/tes-lc-api.mjs [scenario ...]
import { expect, rig, run, sleep, sql } from "./kit.mjs";
import { bankC, keUndian, malamTes, masukKursi } from "./tes-kit.mjs";

const KODE = "int main(void) {\n  return 1;\n}\n";
const siap = async (n = 1, jalan = true) => { const m = await malamTes(n); bankC(); for (const c of m.caas) await masukKursi(c); keUndian(m.room); if (jalan) await m.aksi("start"); return m; };
const kirim = (c, problemId, kind = "submit") => c.ke("lcc-send", { problemId, kind, code: KODE });
const jawab = (r) => [r.s, r.kode ?? "ok"];

await run({
  /** F10: before the clock runs only the names of the problems leave the server. */
  async undian() {
    const { caas: [c], aksi } = await siap(1, false); const a = await c.ke("lcc"); expect("the draw: five problems, no text, samples or starter", [a.fase, a.hand?.length, JSON.stringify(a).includes("RAHASIA"), a.hand?.every((p) => p.samples.length === 0 && p.starter === "")], ["spin", 5, false, true]);
    await aksi("start"); const b = await c.ke("lcc"); expect("the same five, now with their text", [b.fase, b.hand.map((p) => p.id).join() === a.hand.map((p) => p.id).join(), b.hand.every((p) => p.text.statement.includes("RAHASIA") && p.starter.includes("main"))], ["kerja", true, true]);
  },

  /** F7: a pause closes nothing, one seat's extra time is real, and the last second counts. */
  async waktu() {
    const { caas: [a, b], aksi } = await siap(2); const pa = (await a.ke("lcc")).hand[0].id, pb = (await b.ke("lcc")).hand[0].id;
    await aksi("pause"); expect("a pause: the page still loads", jawab(await a.ke("lcc")), [200, "ok"]); await aksi("resume");
    await aksi("seat-time", { seatId: a.seat, deltaMs: 5 * 60_000 }); rig("clock", new Date("2026-12-01T21:07:00+07:00").toISOString());
    expect("the room's hour is over: the seat with extra time goes on, the other is closed", [jawab(await a.ke("lcc")), jawab(await kirim(a, pa)), jawab(await b.ke("lcc")), jawab(await kirim(b, pb))], [[200, "ok"], [200, "ok"], [409, "ruang_selesai"], [409, "ruang_selesai"]]);
  },
  async tenggang() {
    const { caas: [a], aksi } = await siap(); const p = (await a.ke("lcc")).hand[0].id; await aksi("skip"); expect("a Submit already on its way when time ended", jawab(await kirim(a, p)), [200, "ok"]); await sleep(5600); expect("but not later", jawab(await kirim(a, p)), [409, "ruang_selesai"]);
  },

  /** F21: a held seat cannot finish. */
  async tahan() {
    const { caas: [a], tahan } = await siap(); await a.ke("lcc"); await tahan(a.seat, true); expect("held", jawab(await a.ke("lcc-done", {})), [409, "bagian_ditahan"]); await tahan(a.seat, false); expect("let go", jawab(await a.ke("lcc-done", {})), [200, "ok"]);
  },

  /** F9: the code lives on the server, the newer device's code stays, and only the seat's own problems take it. */
  async draf() {
    const { caas: [a, b] } = await siap(2); const [p, q] = (await a.ke("lcc")).hand.map((x) => x.id); const simpan = (c, x) => c.ke("lcc-draft", { problemId: p, code: KODE, rev: 0, tab: "tab-aaaa", ...x });
    expect("kept", [jawab(await simpan(a)), (await a.ke("lcc")).drafts], [[200, "ok"], { [p]: { code: KODE, rev: 1 } }]);
    expect("a second device on the newest rev", (await simpan(a, { code: "baru", rev: 1, tab: "tab-bbbb" })).rev, 2); const lama = await simpan(a, { code: "lama", rev: 1 }); expect("the first one, behind: refused with the newer code", [jawab(lama), lama.value, lama.rev], [[409, "basi"], { code: "baru" }, 2]);
    expect("nothing typed is a draft too", jawab(await simpan(a, { problemId: q, code: "" })), [200, "ok"]);
    const asing = Number(sql(`select id from rec_c_problem where id not in (${(await b.ke("lcc")).hand.map((x) => x.id).join()}) limit 1`)); expect("not my problem, too long, no code", [jawab(await simpan(b, { problemId: asing })), jawab(await simpan(a, { code: "x".repeat(33000), rev: 2 })), jawab(await simpan(a, { code: 5 }))], [[403, "soal_bukan_milikmu"], [413, "kode_terlalu_besar"], [400, "data_salah"]]);
    expect("nobody else reads it", (await b.ke("lcc")).drafts, {}); sql(`delete from rec_exam_seat where id=${a.seat}`); expect("gone with its seat", sql(`select count(*) from rec_c_draft where seat_id=${a.seat}`), "0");
  },

  /** DECISIONS 55, point 8: what was typed and never sent goes to the judge when the room is finished, once, and can only add points. */
  async serahkan() {
    const { admin, caas: [a, b, c], aksi, room } = await siap(3); const tangan = async (x) => (await x.ke("lcc")).hand; const [p, q, r] = (await tangan(a)).map((x) => x.id), awal = (await tangan(a))[2].starter;
    const tulis = (x, problemId, code) => x.ke("lcc-draft", { problemId, code, rev: 0, tab: "tab-aaaa" }), kiriman = (x) => sql(`select problem_id||':'||kind||':'||status||':'||otomatis||':'||(code='${KODE.replace(/'/g, "''")}') from rec_c_submission where seat_id=${x.seat} order by id`).split("\n").filter(Boolean);
    // a: one sent as it stands, one typed on after its Submit, one never touched. b: finished by hand with code left. c: nothing.
    await tulis(a, p, KODE); await kirim(a, p); await kirim(a, q); await tulis(a, q, "int main(void) { return 2; }"); await tulis(a, r, awal); const pb = (await tangan(b))[0].id; await tulis(b, pb, KODE); await b.ke("lcc-done", {}); await tangan(c);
    expect("told before: it goes by itself", (await a.ke("lcc")).autoSubmit, true); await aksi("skip"); await sleep(5600); await aksi("finish");
    const mauA = [`${p}:submit:antre:false:true`, `${q}:submit:antre:false:true`, `${q}:submit:antre:true:false`]; expect("only what no Submit carries, marked", [kiriman(a), kiriman(b), kiriman(c)], [mauA, [`${pb}:submit:antre:true:true`], []]);
    expect("nothing left unsent on the Judge card", (await admin(`lcc-room?id=${room}`)).seats.map((x) => x.draf), [0, 0, 0]);
    sql(`update rec_c_submission set status='selesai', passed=case when otomatis then 0 else 1 end, total=2, finished_at=now() where seat_id=${a.seat}`); const n = (await admin(`lcc-room?id=${room}`)).seats.find((x) => x.seatId === a.seat).problems.find((x) => x.problemId === q); expect("a worse one costs nothing", [n.passed, n.fails], [1, 1]);
  },
  async serahkanMati() {
    const { caas: [a], aksi } = await siap(1); const p = (await a.ke("lcc")).hand[0].id; await a.ke("lcc-draft", { problemId: p, code: KODE, rev: 0, tab: "tab-aaaa" }); sql(`update rec_exam_config set config = jsonb_set(config, '{livecode,autoSubmit}', 'false') where edition_id=1`);
    expect("switched off: told so", (await a.ke("lcc")).autoSubmit, false); await aksi("skip"); await sleep(5600); await aksi("finish"); expect("and nothing is sent", sql(`select count(*) from rec_c_submission where seat_id=${a.seat}`), "0");
  },

  /** F11: the Judge table shows each CaAs's own seat number. */
  async nomor() {
    const { admin, caas, room } = await siap(3); for (const c of caas) await c.ke("lcc"); const r = await admin(`lcc-room?id=${room}`); expect("numbers by NIM, as the console prints them", caas.map((c) => r.seats?.find((x) => x.seatId === c.seat)?.no), [1, 2, 3]);
  },
});
