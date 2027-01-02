// 15 Kuis, the Praktikan's phone: a whole game, a lost connection, being taken out, the other language, and the smallest phone.
import { asisten, layar, pemain, roster, sambung, semua, sesiEmpat, tutupLayar } from "./kuis-kit.mjs";
import { expect, fresh, n, rig, run, sleep, sql, txt, until } from "./kit.mjs";

const samping = (p) => p.evaluate(() => Math.max(0, document.scrollingElement.scrollWidth - innerWidth));
/** `n` players of whom the first plays in a browser, and a holder without a screen. */
const mulai = async (jumlah, atur = {}, o = {}) => {
  await tutupLayar(); fresh();
  const kode = await sesiEmpat(), h = await sambung(await asisten(), "999000000001"), orang = await semua(jumlah, kode);
  orang[0].putus();
  const p = await layar(orang[0].cookie, { w: 390, h: 844, hp: true, ...o });
  h.maju = async (t, fase) => { h.kirim({ t, di: h.lihat.posisi }); await until(() => h.lihat.fase === fase, true, 5000); await p.fase(fase); };
  h.kirim({ t: "atur", acak: false, ...atur, di: h.lihat.posisi });
  await p.fase("lobi"); await until(() => h.lihat.jumlahOnline, jumlah, 4000);
  return { h, p, kode, lain: orang.slice(1), semua: orang };
};
const selesai = ({ h, lain }) => { h.putus(); lain.forEach((x) => x.putus()); };

await run({
  async main() {
    const g = await mulai(6, { jumlah: 3 }), { h, p, lain } = g;
    expect("in the lobby", [await txt(p, ".kz-pl h1"), await txt(p, ".kz-pl .badge")], ["Kamu sudah masuk!", "6 Pemain"]);
    await p.foto("hp-lobi");
    await h.maju("mulai", "hitung"); await p.foto("hp-hitung");
    await h.maju("lanjut", "soal"); await sleep(300); await p.foto("hp-soal");
    expect("the answers fill the screen, nothing scrolls", await p.evaluate(() => [document.scrollingElement.scrollHeight <= innerHeight, [...document.querySelectorAll(".kz-op")].every((x) => x.getBoundingClientRect().height >= 56)]), [true, true]);
    await p.locator(".kz-op").nth(1).click();
    expect("locked in", await txt(p, ".kz-pl h1"), "Jawabanmu Terkunci");
    await p.foto("hp-terkunci");
    expect("the score does not move yet", await txt(p, ".kz-me .mono"), "0 poin");
    lain.forEach((x, i) => x.kirim({ t: "jawab", pilih: i % 2 }));
    await p.fase("buka"); await sleep(400);
    expect("right, with the points and the place", [await txt(p, ".kz-res h1"), /^\+\d/.test(await txt(p, ".kz-res__p")), await n(p, ".kz-why")], ["Benar!", true, 1]);
    await p.foto("hp-benar");
    await h.maju("lanjut", "papan"); await sleep(400);
    expect("where they stand", /^#\d$/.test(await txt(p, ".kz-besar")), true); expect("the gap in words", await txt(p, ".kz-pl > p:nth-of-type(2)"), /poin/);
    await p.foto("hp-papan");
    await h.maju("lanjut", "hitung"); await h.maju("lanjut", "soal");
    const benar = await p.locator(".kz-op").count();
    await p.locator(".kz-op").nth(benar - 1).click(); await sleep(200);
    await h.maju("lanjut", "buka"); await sleep(300); await p.foto("hp-dua");
    expect("the answer is told either way", [await n(p, ".kz-why__b"), /^(Benar!|Belum Tepat|Salah)/i.test(await txt(p, ".kz-res h1"))], [1, true]);
    await h.maju("lanjut", "papan"); await h.maju("lanjut", "hitung"); await h.maju("lanjut", "soal"); await h.maju("lanjut", "buka"); await sleep(300);
    expect("no answer", await n(p, ".kz-res__h--habis"), 1); await p.foto("hp-habis");
    await h.maju("lanjut", "podium"); await sleep(400);
    expect("the place and the TA", await txt(p, ".kz-end__saya"), /^Kamu (Juara|peringkat) \d\. .*TA/);
    h.kirim({ t: "isi-ta", di: h.lihat.posisi });
    expect("stored", await until(() => n(p, ".kz-end__saya p"), 3, 4000), 3);
    await p.foto("hp-podium");
    expect("nothing sideways, no page errors", [await samping(p), p.salah], [0, []]);
    sql("update sesi set status='selesai', selesai_pada=now() where status='berjalan'");
    expect("over", await until(() => txt(p, ".kz-inf h1"), "Sesinya sudah selesai", 25000), "Sesinya sudah selesai");
    expect("and the TA is safe", [await txt(p, ".kz-inf p"), await p.locator(".kz-inf a").getAttribute("href")].join(" "), /Nilai.*\/\/localhost:\d+\/dashboard$/);
    await p.foto("hp-selesai"); selesai(g);
  },
  /** Without a mouse and without eyes: the focus is never lost, and each step is said. */
  async pembaca() {
    const g = await mulai(2, { jumlah: 2, detik: 60 }), { h, p } = g;
    const di = () => p.evaluate(() => document.activeElement?.className || document.activeElement?.tagName), kabar = () => txt(p, ".kz-kabar");
    expect("the lobby", await kabar(), "Kamu sudah masuk! Lihat layar depan, kuis segera mulai.");
    await h.maju("mulai", "hitung"); await h.maju("lanjut", "soal"); await sleep(400);
    expect("the question is said", await kabar(), `Soal 1 dari 2. ${await txt(p, ".kz-qh h1")}`);
    const b = p.locator(".kz-op").nth(1), teks = await b.locator(".kz-op__t").evaluate((e) => e.lastChild.textContent);
    await b.focus(); await p.keyboard.press("Enter"); await sleep(400);
    expect("locked is said, and Tab goes on from here", [await kabar(), await di()], [`Jawabanmu Terkunci ${teks}`, "kz-main"]);
    await h.maju("lanjut", "buka"); await sleep(400);
    expect("right or wrong is said", await kabar(), /^(Benar!|Salah) Jawaban yang benar: .+/);
    await h.maju("lanjut", "papan"); await sleep(400);
    expect("the place", await kabar(), /^Peringkat \d dari 2/);
    expect("no line around the page", await p.evaluate(() => getComputedStyle(document.querySelector(".kz-main")).outlineStyle), "none");
    selesai(g);
  },
  async putus() {
    const g = await mulai(3, { detik: 60 }), { h, p } = g;
    await h.maju("mulai", "hitung"); await h.maju("lanjut", "soal");
    await p.evaluate(() => { window.__mati = true; });
    await p.context().setOffline(true);
    rig("down"); // the server is gone, so the socket really drops
    expect("says so and keeps the question", [await until(() => n(p, ".kz-putus"), 1, 8000), await n(p, ".kz-op")], [1, 4]);
    await p.foto("hp-putus");
    await p.locator(".kz-op").first().click(); await sleep(300);
    expect("an answer is not pretended", await n(p, ".kz-op"), 4);
    rig("up"); rig("clock", "2026-12-01T09:32:00+07:00"); await p.context().setOffline(false);
    expect("back by itself, same question", [await until(() => n(p, ".kz-putus"), 0, 20000), await n(p, ".kz-op")], [0, 4]);
    await p.locator(".kz-op").first().click();
    expect("and can answer", await until(() => txt(p, ".kz-pl h1"), "Jawabanmu Terkunci", 4000), "Jawabanmu Terkunci");
    selesai(g);
  },
  async keluar() {
    const g = await mulai(3), { h, p } = g, nim = roster(1)[0];
    h.kirim({ t: "tendang", nim });
    expect("taken out", await until(() => n(p, ".kz-inf"), 1, 4000), 1); await p.foto("hp-keluar");
    const judul = await txt(p, ".kz-inf h1");
    await p.getByRole("button", { name: "Coba Lagi" }).click(); await sleep(1500);
    expect("still out", await txt(p, ".kz-inf h1"), judul);
    h.kirim({ t: "kembalikan", nim }); await until(() => h.lihat.dikeluarkan.length, 0, 3000);
    await p.getByRole("button", { name: "Coba Lagi" }).click();
    expect("let back in", await until(() => txt(p, ".kz-pl h1"), "Kamu sudah masuk!", 5000), "Kamu sudah masuk!");
    selesai(g);
  },
  async bahasa() {
    const g = await mulai(2, { detik: 60 }), { h, p } = g;
    await h.maju("mulai", "hitung"); await h.maju("lanjut", "soal");
    const lama = await txt(p, ".kz-qh h1");
    await p.locator(".kz-op").nth(2).click(); await until(() => n(p, ".kz-pilih"), 1, 3000);
    await p.getByRole("button", { name: "EN", exact: true }).click();
    expect("the answer stays, in English", await until(() => txt(p, ".kz-pl h1"), "Your answer is locked", 5000), /lock/i);
    await h.maju("lanjut", "buka"); await sleep(600);
    expect("the question's own text too", [(await txt(p, ".kz-res h1")).match(/[a-z]/i) !== null, await p.evaluate(() => document.documentElement.lang)], [true, "en"]);
    await p.foto("hp-en"); await h.maju("lanjut", "papan"); await h.maju("lanjut", "hitung"); await h.maju("lanjut", "soal");
    expect("another question, in English", (await txt(p, ".kz-qh h1")) !== lama, true);
    await p.getByRole("button", { name: /display|appearance|view/i }).click(); await sleep(300); await p.foto("hp-tampilan");
    selesai(g);
  },
  /** Every question on the smallest phone: each answer readable and reachable. */
  async kecil() {
    const g = await mulai(3, { jumlah: 25, detik: 60 }, { w: 360, h: 640 }), { h, p } = g, buruk = [];
    const ukur = async (nama) => {
      const x = await p.evaluate(() => ({ samping: Math.max(0, document.scrollingElement.scrollWidth - innerWidth), lebih: Math.max(0, document.scrollingElement.scrollHeight - innerHeight), potong: [...document.querySelectorAll(".kz-op")].filter((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).length }));
      if (x.samping || x.potong || (nama.startsWith("soal") && x.lebih > 0)) { buruk.push(`${nama} ${JSON.stringify(x)}`); if (buruk.length < 4) await p.foto(`kecil-${nama}`); }
    };
    await h.maju("mulai", "hitung");
    for (let i = 1; i <= 25; i++) {
      await h.maju("lanjut", "soal"); await ukur(`soal-${i}`);
      await h.maju("lanjut", "buka"); await ukur(`buka-${i}`);
      if (i === 25) break;
      await h.maju("lanjut", "papan"); if (i === 1) await ukur("papan");
      await h.maju("lanjut", "hitung");
    }
    await h.maju("lanjut", "podium"); await ukur("podium"); await p.foto("kecil-podium");
    expect("everything fits 360 x 640", buruk, []);
    selesai(g);
  },
});
process.exit(0);
