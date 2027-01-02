// 15 Kuis, the projector: the whole game with 20 players on real sockets, the holder's buttons, a second Asisten, and that every phase fits.
import { asisten, layar, sambung, semua, sesiEmpat, tutupLayar } from "./kuis-kit.mjs";
import { clean, expect, fresh, n as all, run, sleep, sql, txt, until, wide } from "./kit.mjs";

const muat = (p) => p.evaluate(() => { const d = document.scrollingElement, a = document.querySelector(".kz-act")?.getBoundingClientRect(); return { lebih: Math.max(0, d.scrollHeight - innerHeight), samping: Math.max(0, d.scrollWidth - innerWidth), bilah: !a || a.bottom <= innerHeight + 1 }; });
const PAS = { lebih: 0, samping: 0, bilah: true };
const jawabSemua = (o, f) => o.forEach((x, i) => { const n = f(i); if (n !== null) x.kirim({ t: "jawab", pilih: n }); });
const mulai = async (n = 20) => { await tutupLayar(); fresh(); const kode = await sesiEmpat(); return { kode, orang: await semua(n, kode), kue: await asisten() }; };

await run({
  async lobi() {
    const { kode, orang, kue } = await mulai();
    const p = await layar(kue);
    expect("in the lobby", await p.fase("lobi"), 1);
    expect("everybody, by Kelompok", [await txt(p, ".kz-pls h2"), (await all(p, ".kz-kg")) > 1, await all(p, ".kz-kg li")], ["20 Pemain", true, 20]);
    expect("the code and the address", [clean(await txt(p, ".kz-join__kode")).endsWith(kode), (await txt(p, ".kz-join__t")).includes("games.localhost")], [true, true]);
    await p.foto("host-lobi");
    expect("a short lobby fits the projector", await muat(p), PAS);
    await p.tekan("Atur Kuis");
    const d = p.locator("dialog[open]");
    await d.getByRole("button", { name: "B", exact: true }).click();
    expect("one Tipe holds five", await until(() => txt(p, ".kz-act__sum span"), "5 soal · 20 detik · Tipe B · acak", 3000), "5 soal · 20 detik · Tipe B · acak");
    await p.foto("host-atur");
    await d.getByRole("button", { name: "Semua Tipe" }).click();
    await sleep(300);
    await d.getByRole("group", { name: "Jumlah Soal" }).getByRole("button", { name: "10", exact: true }).click();
    await d.getByRole("switch").click();
    expect("set", await until(() => txt(p, ".kz-act__sum span"), "10 soal · 20 detik · Semua Tipe", 3000), "10 soal · 20 detik · Semua Tipe");
    await d.getByRole("button", { name: "Selesai", exact: true }).click();
    const nama = clean(await p.locator(".kz-kg li > span:nth-child(2)").first().textContent());
    await p.locator(".kz-kg li").first().hover();
    await p.getByRole("button", { name: `Keluarkan ${nama}` }).click();
    expect("somebody taken out", await until(() => all(p, ".kz-kg li"), 19, 3000), 19);
    expect("their phone was told", (await until(() => orang.find((o) => o.tutup), undefined, 3000))?.tutup.kode, 4003);
    await p.foto("host-keluarkan");
    const [toast, bar] = await Promise.all([p.locator(".toast").boundingBox(), p.locator(".kz-act").boundingBox()]);
    expect("the message is clear of the buttons", toast.y + toast.height <= bar.y, true);
    await p.locator(".toast").getByRole("button", { name: "Urungkan" }).click();
    expect("put back", await until(() => all(p, ".kz-kg li"), 20, 3000), 20);
    expect("no page errors", p.salah, []);
    orang.forEach((o) => o.putus());
  },
  async main() {
    const { orang, kue } = await mulai();
    const p = await layar(kue, { diam: false });
    await p.fase("lobi");
    await p.tekan("Atur Kuis");
    await p.locator("dialog[open]").getByRole("button", { name: "5", exact: true }).click();
    await p.locator("dialog[open]").getByRole("switch").click();
    await p.locator("dialog[open]").getByRole("button", { name: "Selesai", exact: true }).click();
    await p.tekan(/^Mulai/);
    expect("3, 2, 1", await p.fase("hitung"), 1);
    await sleep(500); await p.foto("host-hitung");
    expect("no phone has the question yet", orang.every((o) => o.lihat.soal === null), true);
    expect("it goes on by itself", await p.fase("soal"), 1);
    jawabSemua(orang.slice(0, 11), (i) => (i % 3 === 0 ? 0 : 1));
    expect("how many answered", await until(() => txt(p, ".kz-got span"), "11 dari 20 sudah jawab", 4000), "11 dari 20 sudah jawab");
    expect("no score moves before the answer shows", orang.every((o) => o.lihat.saya.skor === 0), true);
    await sleep(700); await p.foto("host-soal");
    await p.tekan("Jeda");
    expect("paused", await until(() => txt(p, ".kz-got span"), "Dijeda", 3000), "Dijeda");
    const detik = await txt(p, ".kz-ring b"); await sleep(1500);
    expect("the clock stands still", await txt(p, ".kz-ring b"), detik);
    await p.tekan("Lanjutkan"); await sleep(300);
    await p.tekan("Lewati");
    expect("the reveal", await p.fase("buka"), 1);
    await sleep(500); await p.foto("host-buka");
    expect("the spread and the right one", [await all(p, ".kz-op.is-right"), await txt(p, ".kz-why .small"), (await txt(p, ".kz-op.is-right .kz-op__n")).startsWith("7")], [1, "11 dari 20 menjawab · 7 benar · 9 tidak menjawab", true]);
    await p.tekan("Lanjut"); await p.fase("papan");
    await sleep(1500); await p.foto("host-papan");
    expect("eight places and the rest", [await all(p, ".kz-rk"), await txt(p, ".kz-sc .card > p")], [8, "12 pemain lain di bawahnya"]);
    // A double click goes one screen on, not two.
    await p.locator(".kz-act").getByRole("button", { name: "Lanjut" }).dblclick(); await sleep(500);
    expect("one screen on", await all(p, '.kz-main[data-fase="hitung"], .kz-main[data-fase="soal"]'), 1);
    expect("question 2", orang[0].lihat.nomor, 2);
    await p.tekan("Selesaikan Kuis");
    await p.tekan("Selesaikan Kuis?");
    expect("ended early", await p.fase("podium"), 1);
    await sleep(2200); await p.foto("host-podium");
    expect("three and five", [await all(p, ".kz-pd"), await all(p, ".kz-end .kz-rk")], [3, 5]);
    await p.tekan("Lihat Nilai TA"); await sleep(1500); await p.foto("host-ta");
    expect("everyone's TA over the one question played", [await all(p, ".kz-ta tbody tr"), (await txt(p, ".kz-ta p")).includes("dibagi 1 soal"), await txt(p, ".kz-ta tbody tr:last-child .total")], [20, true, "0"]);
    await p.tekan("Main Lagi");
    expect("asks first", await txt(p, "dialog[open] h2"), "Main Lagi Tanpa Menyimpan TA?");
    await p.locator("dialog[open]").getByRole("button", { name: "Batal" }).click();
    await p.tekan("Masukkan ke Nilai");
    expect("in Nilai", await until(() => txt(p, ".kz-act__ket"), "20 nilai TA masuk ke Nilai", 4000), "20 nilai TA masuk ke Nilai");
    expect("in the database", sql("select count(*) from nilai where komponen='TA' and sesi_id=(select id from sesi where status='berjalan')"), "20");
    await p.foto("host-ta-masuk");
    await p.tekan("Main Lagi");
    expect("the lobby, same players", [await p.fase("lobi"), await until(() => txt(p, ".kz-pls h2"), "20 Pemain", 3000)], [1, "20 Pemain"]);
    expect("no page errors", p.salah, []);
    orang.forEach((o) => o.putus());
  },
  async spasi() {
    const { orang, kue } = await mulai(3);
    const p = await layar(kue); await p.fase("lobi");
    await sleep(550); await p.keyboard.press("Space");
    expect("Space starts", await p.fase("hitung"), 1);
    await p.tekan("Lewati"); await p.fase("soal"); await p.tekan("Lewati"); await p.fase("buka");
    await sleep(550); await p.keyboard.press("Space"); expect("and moves on", await p.fase("papan"), 1);
    await p.tekan("Selesaikan Kuis"); await p.tekan("Selesaikan Kuis?"); await p.fase("podium");
    await p.locator("body").click({ position: { x: 5, y: 300 } });
    await sleep(550); await p.keyboard.press("Space"); expect("to the TA", await until(() => all(p, ".kz-ta"), 1, 3000), 1);
    await p.locator("body").click({ position: { x: 5, y: 300 } });
    await sleep(550); await p.keyboard.press("Space"); await sleep(500);
    expect("but never clears the scores", [await all(p, ".kz-ta"), orang[0].lihat.fase], [1, "podium"]);
    orang.forEach((o) => o.putus());
  },
  /** Two presses a third of a second apart do one thing. */
  async dobel() {
    const { orang, kue } = await mulai(3);
    const p = await layar(kue); await p.fase("lobi");
    const f = () => p.locator(".kz-main").getAttribute("data-fase");
    await p.tekan(/^Mulai/); await p.fase("hitung");
    await p.dobel("Lewati"); await sleep(400); expect("3, 2, 1 to the question, not past it", await f(), "soal");
    await p.dobel("Lewati"); await sleep(400); expect("the question to the reveal", await f(), "buka");
    await p.dobel("Lanjut"); await sleep(400); expect("the reveal to the scores", await f(), "papan");
    await p.dobel("Selesaikan Kuis", 200); await sleep(400); expect("one double click does not end the game", await f(), "papan");
    await sleep(3000); await p.tekan("Selesaikan Kuis"); await p.tekan("Selesaikan Kuis?"); await p.fase("podium");
    await p.tekan("Lihat Nilai TA");
    await p.dobel("Masukkan ke Nilai"); await sleep(500);
    expect("stored, and the scores are still there", [await f(), await txt(p, ".kz-act__ket")], ["podium", "3 nilai TA masuk ke Nilai"]);
    orang.forEach((o) => o.putus());
  },
  /** Somebody who only came for the podium, and one who left in the lobby, get no 0. */
  async telat() {
    const { orang, kue, kode } = await mulai(3);
    const p = await layar(kue); await p.fase("lobi");
    orang[2].putus();
    await p.tekan(/^Mulai/); await p.fase("hitung"); await p.tekan("Jeda");
    expect("paused during 3, 2, 1, and it says so", await until(() => txt(p, ".kz-cd__s"), "Dijeda", 3000), "Dijeda");
    await p.tekan("Lanjutkan"); await p.fase("soal");
    orang.slice(0, 2).forEach((o) => o.kirim({ t: "jawab", pilih: 1 })); await p.fase("buka");
    await p.tekan("Selesaikan Kuis"); await p.tekan("Selesaikan Kuis?"); await p.fase("podium");
    const q = await layar(orang[2].cookie, { w: 390, h: 844, hp: true }); await q.fase("podium");
    expect("the phone says why there is no TA", await txt(q, ".kz-end__saya"), /Kamu tidak ikut main, jadi tidak ada nilai TA/); await q.foto("hp-tidak-ikut");
    await p.tekan("Lihat Nilai TA"); await sleep(500); await p.foto("host-ta-telat");
    expect("the table too, last", await txt(p, ".kz-ta tbody tr:last-child .total"), "Tidak ikut");
    const sesi = sql("select id from sesi where status='berjalan'");
    sql(`insert into nilai(sesi_id,nim,komponen,skor,diubah_oleh) values(${sesi},'${orang[1].nim}','TA',55,'999000000027')`);
    await p.tekan("Masukkan ke Nilai");
    expect("only who played", await until(() => txt(p, ".kz-act__ket"), "1 nilai TA masuk ke Nilai · 1 sudah terisi, dibiarkan", 4000), "1 nilai TA masuk ke Nilai · 1 sudah terisi, dibiarkan");
    expect("no 0 for the one who did not", sql(`select count(*) from nilai where sesi_id=${sesi} and komponen='TA' and nim='${orang[2].nim}'`), "0");
    expect("each phone about itself", [orang[0].lihat.taMasuk, orang[1].lihat.taMasuk], [true, false]);
    orang.forEach((o) => o.putus());
  },
  async penonton() {
    const { orang, kue } = await mulai(4);
    const h = await sambung(kue, "999000000001");
    const p = await layar(await asisten("999000000027")); await p.fase("lobi");
    expect("only watching", [(await txt(p, ".kz-act__info")).startsWith("Kamu cuma menonton."), await all(p, ".kz-act button"), await all(p, ".kz-kg button")], [true, 1, 0]);
    expect("and what is about to be played", await txt(p, ".kz-act__sum"), "15 soal · 20 detik · Semua Tipe · acak");
    await p.foto("host-menonton");
    h.putus();
    expect("the holder is gone, and it says so", await until(async () => (await txt(p, ".kz-act__info")).includes("sedang terputus"), true, 4000), true);
    await p.foto("host-hilang");
    await p.tekan("Ambil Alih");
    expect("theirs now", await until(() => p.locator(".kz-act").getByRole("button", { name: /^Mulai/ }).count(), 1, 3000), 1);
    expect("said once", await txt(p, ".toast__msg"), "Kamu yang memegang kuis ini sekarang.");
    orang.forEach((o) => o.putus());
  },
  /** Every phase of every question at the sizes a projector has. */
  async muat() {
    const { orang, kue } = await mulai();
    const p = await layar(kue, { w: 1280, h: 720 }); await p.fase("lobi");
    await p.tekan("Atur Kuis");
    const d = p.locator("dialog[open]");
    await d.getByRole("button", { name: "25" }).click(); await d.getByRole("switch").click(); await d.getByRole("button", { name: "Selesai", exact: true }).click();
    await p.tekan(/^Mulai/);
    const buruk = [];
    const ukur = async (nama) => { for (const [w, h] of [[1920, 1080], [1440, 900], [1280, 800], [1280, 720]]) { await p.setViewportSize({ width: w, height: h }); const x = await muat(p); if (JSON.stringify(x) !== JSON.stringify(PAS)) { buruk.push(`${nama} ${w}x${h} ${JSON.stringify(x)}`); if (buruk.length < 4) await p.foto(`muat-${nama}-${w}`); } } };
    for (let i = 1; i <= 25; i++) {
      await p.fase("hitung"); if (i === 1) await ukur("hitung");
      await p.tekan("Lewati"); await p.fase("soal"); await ukur(`soal-${i}`);
      jawabSemua(orang, (n) => n % 2); await p.fase("buka"); await ukur(`buka-${i}`);
      await p.tekan("Lanjut");
      if (i < 25) { await p.fase("papan"); if (i % 8 === 1) await ukur(`papan-${i}`); await p.tekan("Lanjut"); }
    }
    await p.fase("podium"); await ukur("podium");
    expect("nothing needs scrolling", buruk, []);
    orang.forEach((o) => o.putus());
  },
  async selesai() {
    const { orang, kue } = await mulai(2);
    const p = await layar(kue); await p.fase("lobi");
    sql("update sesi set status='selesai', selesai_pada=now() where status='berjalan'");
    expect("the session is over", await until(() => txt(p, ".kz-inf h1"), "Sesinya sudah selesai", 25000), "Sesinya sudah selesai");
    await p.foto("host-selesai");
    expect("and the way back is the main site", await p.locator(".kz-inf a").getAttribute("href"), /\/\/localhost:\d+\/session$/);
    const q = await layar(kue);
    expect("nothing to play", await until(() => txt(q, ".kz-inf h1"), "Belum Ada Sesi Modul 4", 6000), "Belum Ada Sesi Modul 4");
    await q.foto("belum");
    orang.forEach((o) => o.putus());
  },
  async terang() {
    const { orang, kue } = await mulai(12);
    const p = await layar(kue, { tema: "light" }); await p.fase("lobi"); await p.foto("terang-lobi");
    await p.tekan(/^Mulai/); await p.fase("hitung"); await p.tekan("Lewati"); await p.fase("soal"); await sleep(400); await p.foto("terang-soal");
    jawabSemua(orang, (n) => n % 2); await p.fase("buka"); await sleep(400); await p.foto("terang-buka");
    expect("no page errors", p.salah, []);
    orang.forEach((o) => o.putus());
  },
});
process.exit(0);
