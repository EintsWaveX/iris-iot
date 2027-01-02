// A full room: 40 CaAs start, answer and hand in at the same moments. Speed is measured at the server, without the lab's Wi-Fi.
import { expect, run, sql } from "./kit.mjs";
import { malamTes, masukKursi, tersimpan } from "./tes-kit.mjs";

const ORANG = 40, BATAS_MS = 1000;
/** Everybody does `f` at once; prints how long it took them and returns the answers. */
const serentak = async (nama, caas, f) => {
  const ms = [], r = await Promise.all(caas.map(async (c, i) => { const t = performance.now(), x = await f(c, i); ms.push(performance.now() - t); return x; }));
  return { r, ms, nama };
};
const ringkas = (nama, ms) => { const s = ms.sort((a, b) => a - b), di = (q) => Math.round(s[Math.min(s.length - 1, Math.floor(s.length * q))]); console.log(`     ${nama}: ${s.length} requests, median ${di(0.5)} ms, 95% under ${di(0.95)} ms, slowest ${di(1)} ms`); return di(1); };

await run({
  async ramai() {
    const m = await malamTes(ORANG), { caas } = m, semua200 = (r) => r.filter((x) => x.s !== 200).map((x) => `${x.s} ${x.kode}`);
    const masuk = await serentak("check-in", caas, (c, i) => masukKursi(c, `tab-ramai${i}`)); ringkas("check-in, three steps", masuk.ms);
    await m.aksi("start");
    const buka = await serentak("open", caas, (c) => c.ke("test"));
    expect("all get their questions", [semua200(buka.r), new Set(buka.r.map((x) => x.part.items.map((i) => i.q).join())).size > ORANG / 2], [[], true]);
    expect(`questions within ${BATAS_MS} ms`, ringkas("the part starts", buka.ms) < BATAS_MS, true);

    // Every question is answered by the whole room in the same instant, and changed once: 1,200 answers.
    const ms = [], gagal = [], pilihan = (i, k, putaran) => "abcd"[(i + k + putaran) % 4];
    for (const putaran of [0, 1]) for (let k = 0; k < buka.r[0].part.items.length; k++) {
      const x = await serentak("answer", caas, (c, i) => c.ke("test-answer", { part: "logika", q: buka.r[i].part.items[k].q, value: { pick: pilihan(i, k, putaran) }, rev: putaran, tab: `tab-ramai${i}` }));
      ms.push(...x.ms); gagal.push(...semua200(x.r));
    }
    expect("no answer refused", gagal, []);
    expect(`answers within ${BATAS_MS} ms`, ringkas("answers", ms) < BATAS_MS, true);
    expect("the server holds everybody's last choice", caas.filter((c, i) => { const s = tersimpan(c.seat); return buka.r[i].part.items.some((x, k) => s[x.q] !== pilihan(i, k, 1)); }).length, 0);

    const kumpul = await serentak("submit", caas, (c) => c.ke("test-submit", { part: "logika" }));
    expect("all hand in", [semua200(kumpul.r), ringkas("handing in", kumpul.ms) < BATAS_MS], [[], true]);
    expect("handed in, in the database", Number(sql(`select count(*) from rec_exam_seat where room_id=${m.room} and done ? 'logika'`)), ORANG);
  },
});
