// A whole evening with two CaAs (phase 3d, Task 6): everything that interrupts a test happens, and in the end the server holds exactly what they chose.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/tes-malam.mjs
import { click, expect, n, run, sleep, sql, txt, until } from "./kit.mjs";
import { bankC, kursi, layarPenuh, malamTes, pilih } from "./tes-kit.mjs";

const NOMOR = ".tes-nomor button", ED = ".cm-content";
const tertulis = (seat) => JSON.parse(sql(`select coalesce(json_object_agg(q.title, a.value->>'pick'),'{}') from rec_answer a join rec_question q on q.id=a.question_id where a.seat_id=${seat}`));
const urut = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
const tutup = (p, h) => until(() => txt(p, ".tes-tutup h2"), h, 12000);

await run({
  /** Held when the part's time runs out: still told so until the Master lets go (DEBT 3d). */
  async tahan() {
    const m = await malamTes(1), [c] = m.caas, s = await kursi(c); await m.aksi("start"); await s.p.waitForSelector(".soal", { timeout: 12000 }); await layarPenuh(s.p); await m.tahan(c.seat, true); await tutup(s.p, "Kursimu ditahan");
    await m.aksi("skip"); await sleep(1500); expect("the time is up", await txt(s.p, ".tes-tutup h2"), "Kursimu ditahan pengawas"); await sleep(5000); expect("and in the waiting room", await txt(s.p, ".tes-tutup h2"), "Kursimu ditahan pengawas"); await m.tahan(c.seat, false); expect("let go", await until(() => n(s.p, ".tes-tutup"), 0, 14000), 0); await s.close();
  },
  async malam() {
    const m = await malamTes(2), [ca, cb] = m.caas; bankC(); const [a, b] = await Promise.all([kursi(ca), kursi(cb)]), catatan = { a: {}, b: {} };
    /** Question k of the part on this page gets this option, and is written down. */
    const jawab = async (siapa, p, part, k, huruf) => { await p.locator(NOMOR).nth(k).click(); const i = await pilih(p, huruf); catatan[siapa][`${part} ${i}`] = huruf.toLowerCase(); };
    const siap = async (part) => { await m.aksi("start"); await Promise.all([a, b].map((s) => s.p.waitForSelector(part, { timeout: 12000 }))); await Promise.all([a, b].map((s) => layarPenuh(s.p))); };
    const H = "ABCD";

    await siap(".soal"); await Promise.all([(async () => { for (let k = 0; k < 6; k++) await jawab("a", a.p, "logika", k, H[k % 4]); })(), (async () => { for (let k = 0; k < 4; k++) await jawab("b", b.p, "logika", k, H[(k + 1) % 4]); })()]);
    await m.aksi("pause"); expect("paused, both", await Promise.all([a, b].map((s) => tutup(s.p, "Dijeda"))), ["Dijeda", "Dijeda"]); await m.aksi("resume"); await Promise.all([a, b].map((s) => until(() => n(s.p, ".tes-tutup"), 0, 12000)));
    let mati = true; await a.p.route("**/api/recruitment/test-answer*", (r) => (mati ? r.abort() : r.continue())); await jawab("a", a.p, "logika", 6, "C"); await jawab("a", a.p, "logika", 0, "D"); await m.tahan(cb.seat, true); await tutup(b.p, "Kursimu ditahan"); expect("the other one goes on while one is held", await n(a.p, ".tes-tutup"), 0);
    expect("the line of a is down: it says so", await until(() => a.p.getAttribute(".tes-simpan", "data-s"), "wait", 9000), "wait"); mati = false; await m.tahan(cb.seat, false); await until(() => n(b.p, ".tes-tutup"), 0, 14000); await jawab("b", b.p, "logika", 4, "A");
    expect("back on the line", await until(() => a.p.getAttribute(".tes-simpan", "data-s"), "ok", 16000), "ok"); await a.close(); const a2 = await kursi(ca, { cek: false }); await a2.p.waitForSelector(".soal"); await layarPenuh(a2.p); await jawab("a", a2.p, "logika", 7, "B"); await jawab("a", a2.p, "logika", 1, "A"); Object.assign(a, a2);
    await until(() => Object.keys(tertulis(ca.seat)).length, 8); await click(a.p, ".tes-soal .btn", { hasText: "Kumpulkan" }); await click(a.p, "dialog[open] .btn--primary"); if ((await txt(a.p, "dialog[open] h2"))?.includes("bonus")) { await click(a.p, "dialog[open] .btn", { hasText: "Tidak, Lewati" }); await click(a.p, "dialog[open] .btn", { hasText: "Tetap Lewati" }); await click(a.p, "dialog[open] .btn--primary"); }
    expect("a hands in early and waits", await until(() => n(a.p, ".tes-lobi"), 1, 9000), 1); await jawab("b", b.p, "logika", 5, "C"); await m.aksi("skip"); expect("b's last answer went out with the end", await tutup(b.p, "Waktu bagian ini habis"), "Waktu bagian ini habis"); await sleep(5400);

    await siap(".soal"); await m.aksi("seat-time", { seatId: cb.seat, deltaMs: 5 * 60_000 }); await Promise.all([jawab("a", a.p, "fitb", 2, "B"), jawab("b", b.p, "fitb", 3, "D")]); expect("more time for one seat only", await until(async () => { const [x, y] = await Promise.all([a, b].map(async (s) => { const [h, i, d] = (await txt(s.p, ".tes-waktu b")).split(":").map(Number); return h * 3600 + i * 60 + d; })); return Math.round((y - x) / 60); }, 5, 9000), 5);
    await sleep(900); await m.aksi("skip"); await sleep(5400); await siap(".soal"); await m.aksi("skip"); await sleep(5400); expect("a part nobody answered", sql(`select count(*) from rec_answer a join rec_question q on q.id=a.question_id where q.part='kodingan' and a.seat_id in (${ca.seat},${cb.seat})`), "0");

    await m.aksi("start"); await Promise.all([a, b].map((s) => until(() => n(s.p, ".lck-kartu, .cm-content"), undefined, 12000))); if (await n(a.p, ".lck-kartu")) await m.aksi("start"); await Promise.all([a, b].map((s) => s.p.waitForSelector(ED, { timeout: 12000 }))); await Promise.all([a, b].map((s) => layarPenuh(s.p)));
    const ketik = async (p, teks) => { await p.locator(ED).click(); await p.keyboard.press("Control+a"); await p.keyboard.insertText(teks); }; await ketik(a.p, "// kode a"); await ketik(b.p, "// kode b"); await click(a.p, ".lck-kode .btn", { hasText: "Submit" }); await sleep(2200); await m.aksi("skip"); await tutup(b.p, "Waktu bagian ini habis"); await sleep(5400); await m.aksi("finish", {}).catch(() => m.aksi("finish", { early: true, reason: "contoh" }));
    expect("the end, both", await Promise.all([a, b].map((s) => until(async () => (await txt(s.p, "h1"))?.includes("Selesai") ?? false, true, 12000))), [true, true]);

    expect("a: every answer as chosen, and nothing else", urut(tertulis(ca.seat)), urut(catatan.a)); expect("b: the same", urut(tertulis(cb.seat)), urut(catatan.b));
    expect("the code of both: one sent, one handed in when the room was finished", [sql(`select string_agg(code, '|' order by code) from rec_c_draft where seat_id in (${ca.seat},${cb.seat})`), sql(`select string_agg(code||' '||otomatis, '|' order by code) from rec_c_submission where seat_id in (${ca.seat},${cb.seat})`)], ["// kode a|// kode b", "// kode a false|// kode b true"]); await a.close(); await b.close();
  },
});
