// The hunt's projector (?stage=1, mockup 16 proyektor): what the room sees from the back row.
//   cd rig/e2e && RIG_INSTANCE=1 HUNT_PORT=8795 node slices/v2-build/hunt-layar.mjs [muat tukar momen akhir]
import { all, asisten, buka, cabut, expect, foto, jarak, n, run, server, sleep, tutup, txt, until, wide } from "./hunt-kit.mjs";

const BARIS = ".hn-stage .hn-race li", SEPULUH = ["Kelompok dengan nama yang sangat panjang", "Lyra", "Cygnus", "Orion", "Carina", "Draco", "Pyxis", "Lepus", "Corvus", "Ara"];
const layar = (o = {}) => buka({ w: 1920, h: 1080, alamat: "/?stage=1", sentuh: false, token: true, ...o });
const mulai = async (opsi) => {
  cabut();
  await server(opsi);
  const a = await asisten();
  await a.tanya("sesi_mulai", { sesi: 4 });
  return a;
};
const nama = (p) => p.$$eval(BARIS, (x) => x.map((e) => e.querySelector(".hn-race__n b").innerText));

await run({
  async muat() {
    const a = await mulai({ kelompok: 10, nama: SEPULUH });
    const p = await layar();
    expect("before anybody reports it says so", await txt(p, "main"), /Belum ada hunter yang mengirim data/);
    for (let g = 1; g <= 10; g++) await jarak(g, 20 * g);
    await a.tanya("pengumuman", { teks: "Foto beacon dengan jelas saat mengklaim. Yang sudah ketemu kembali ke lab lewat tangga utara, jangan lewat lobi." });
    await until(() => n(p, BARIS), 10);
    await tutup(p);
    for (const [w, h] of [[1280, 720], [1366, 768], [1920, 1080]]) for (const tema of ["dark", "light"]) {
      const s = await layar({ w, h, tema });
      await until(() => n(s, BARIS), 10);
      await sleep(300);
      expect(`${w}x${h} ${tema}: ten Kelompok without scrolling`, await s.evaluate(() => document.documentElement.scrollHeight - innerHeight), 0);
      const cut = await s.$$eval(`${BARIS} b, ${BARIS} .badge, .hn-stage .figs dd, .hn-stage .hn-ann span`, (x) => x.filter((e) => (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 4) && getComputedStyle(e).display !== "inline").map((e) => e.innerText));
      expect(`${w}x${h} ${tema}: nothing cut`, [cut, await wide(s)], [[], 0]);
      expect(`${w}x${h} ${tema}: a name reads from the back`, await s.$eval(`${BARIS}:nth-child(2) .hn-race__n b`, (e) => parseFloat(getComputedStyle(e).fontSize)) >= 20, true);
      expect(`${w}x${h} ${tema}: every row holds what it says`, await s.$$eval(BARIS, (x) => x.flatMap((li) => [...li.querySelectorAll("b, .small, .badge, .mono")].filter((e) => { const a = li.getBoundingClientRect(), b = e.getBoundingClientRect(); return b.top < a.top - 1 || b.bottom > a.bottom + 1 || b.right > a.right; }).map((e) => e.innerText))), []);
      const tumpuk = await s.$$eval(BARIS, (x) => x.some((e, i) => i && e.getBoundingClientRect().top < x[i - 1].getBoundingClientRect().bottom - 1));
      expect(`${w}x${h} ${tema}: rows apart`, tumpuk, false);
      await foto(s, `layar-10-${w}-${tema}`);
      await tutup(s);
    }
    const s = await layar({ w: 390, h: 844 });
    await until(() => n(s, BARIS), 10);
    expect("a narrow window: nothing sideways, the page scrolls", [await wide(s), await s.evaluate(() => document.documentElement.scrollHeight > innerHeight)], [0, true]);
    await foto(s, "layar-390");
    await tutup(s);
  },

  async tukar() {
    const a = await mulai();
    await jarak(1, 100);
    await jarak(2, 100);
    const p = await layar();
    await until(() => n(p, BARIS), 2);
    expect("one h1, for who listens", await n(p, "h1"), 1);
    expect("the figures", await txt(p, ".hn-stage .figs"), /Sisa waktu \d\d:\d\d:\d\d Sudah ketemu 0 dari 5 Memimpin/);
    await sleep(11500); // progress counts from the first ten seconds
    await jarak(2, 20);
    await until(() => nama(p), ["Lyra", "Vela"], 12000);
    expect("the one ahead stands first", await nama(p), ["Lyra", "Vela"]);
    const banding = Math.floor(a.bingkai.berjalan / 20); // the server compares the order every 20 seconds
    await until(() => Math.floor(a.bingkai.berjalan / 20) > banding, true, 22000);
    await jarak(1, 4);
    expect("overtaking: the order turns", await until(() => nama(p), ["Vela", "Lyra"], 15000), ["Vela", "Lyra"]);
    expect("the overtaking is told", await until(async () => /Vela menyalip Lyra!/.test(await txt(p, "main")), true, 45000), true);
    expect("the row that moved lights up", await until(() => all(p, `${BARIS}[data-flash]`).then((x) => x.length), 1), 1);
    await foto(p, "layar-salip-1920");
    expect("and the figures come back", await until(async () => /Sisa waktu/.test(await txt(p, "main")), true, 8000), true);
    expect("the leader by name", await txt(p, ".hn-stage .figs"), /Memimpin Vela/);
    await a.tanya("konfirmasi", { grup: 1, paksa: true });
    expect("a find is told with its time", await until(async () => /Vela menemukan beaconnya! .*\d+:\d\d/.test(await txt(p, "main")), true), true);
    await tutup(p);
  },

  async akhir() {
    const a = await mulai({ kelompok: 3 });
    for (const g of [1, 2, 3]) await jarak(g, 3);
    const p = await layar();
    await until(() => a.bingkai.grup.length, 3);
    await a.tanya("aba_aba");
    expect("the countdown takes the screen", await until(async () => /Perburuan dimulai dalam/.test(await txt(p, "main"))), true);
    await foto(p, "layar-hitung-1920");
    expect("it ends with Mulai! and gives the screen back", [await until(async () => /Mulai!/.test(await txt(p, "main")), true, 12000), await until(() => n(p, BARIS), 3)], [true, 3]);
    for (const g of [2, 3, 1]) { await a.tanya("konfirmasi", { grup: g, paksa: true }); await sleep(300); }
    expect("all found: the podium", await until(async () => /Selamat!/.test(await txt(p, "h1")), true, 9000), true);
    expect("in the order they found it", (await all(p, ".hn-pod li")).map((x) => x.split(" ").slice(0, 2).join(" ")), ["1 Lyra", "2 Cygnus", "3 Vela"]);
    expect("Selamat! reads from the back", await p.$eval("h1", (e) => parseFloat(getComputedStyle(e).fontSize)) > 80, true);
    await foto(p, "layar-akhir-1920");
    await tutup(p);
  },
});
process.exit(0);
