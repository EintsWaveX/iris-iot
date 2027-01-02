// Perburuan LoRa on a Praktikan's phone (mockup 16): signing in, hunting, the claim, the team, the results, a lost connection.
//   cd rig/e2e && RIG_INSTANCE=1 HUNT_PORT=8795 node slices/v2-build/hunt-ponsel.mjs [masuk buru klaim tim hasil putus tampilan kecil]
import { all, anggota, asisten, bekukan, buka, cabut, cairkan, click, expect, foto, HTTP, jarak, kode, matikan, n, nim, roti, run, server, sleep, tutup, txt, until, wide } from "./hunt-kit.mjs";

const JUDUL = "h1", KAB = ".hn-nav button", DLG = "dialog.dlg[open]";
const kabar = (p) => txt(p, ".hn-main");
/** A second hand on the screen: hold the button for `ms`. */
const tahan = async (p, ms) => {
  const b = await p.locator(".hn-hold").boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await p.mouse.down();
  await sleep(ms);
  await p.mouse.up();
};
const JPG = { name: "beacon.jpg", mimeType: "image/jpeg", buffer: Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z", "base64") };

/** A fresh server with session 4 running. */
const mulai = async (opsi) => {
  cabut();
  await server(opsi);
  const a = await asisten();
  await a.tanya("sesi_mulai", { sesi: 4 });
  return a;
};
let siap; // the scenarios that only look share one server
const biasa = async () => (siap ??= await mulai());

await run({
  async masuk() {
    cabut();
    await server();
    const a = (siap = await asisten());
    await a.tanya("sesi_akhiri"); // the bench's clock opens one by itself
    const p = await buka();
    expect("no session: says so", await txt(p, JUDUL), "Belum ada perburuan");
    expect("the page waits by itself", await kabar(p), /terbuka sendiri/);
    await foto(p, "belum-390");
    await a.tanya("sesi_mulai", { sesi: 4 });
    await until(() => txt(p, JUDUL), "Masuk dengan NIM");
    expect("the sign-in form", await txt(p, JUDUL), "Masuk dengan NIM");
    expect("no tabs before signing in", await n(p, KAB), 0);
    await foto(p, "masuk-390");
    await p.fill("input[aria-label=NIM]", "123");
    expect("three digits: the button waits", await p.isDisabled("button[type=submit]"), true);
    await p.fill("input[aria-label=NIM]", "99 88-77");
    expect("only digits and letters stay", await p.inputValue("input[aria-label=NIM]"), "998877");
    await click(p, "button[type=submit]");
    await until(() => txt(p, ".fld__error"));
    expect("an unknown NIM: the reason", await txt(p, ".fld__error"), /tidak ada di daftar/);
    await p.fill("input[aria-label=NIM]", nim(3));
    await click(p, "button[type=submit]");
    await until(() => txt(p, JUDUL), "Cygnus");
    expect("the reveal names the Kelompok", await txt(p, JUDUL), "Cygnus");
    expect("the reveal: who else, sync word", await kabar(p), /Kelompok 3.*0xF3.*Ivan Sampel 3.*Lutfi Sampel 3/);
    await foto(p, "ketemu-tim-390");
    await click(p, ".btn", { hasText: "Mulai Berburu" });
    expect("three tabs", await all(p, KAB), ["Buru", "Tim", "Hasil"]);
    await p.reload();
    await p.waitForFunction(() => window.H?.net.grup === 3);
    expect("a reload keeps the sign-in, without the reveal", await txt(p, JUDUL), /^(?!Cygnus$)/);

    const q = await buka({ sebagai: undefined, dev: "uji-hp-kedua" });
    await q.fill("input[aria-label=NIM]", nim(3));
    await click(q, "button[type=submit]");
    await until(() => txt(q, ".fld__error"));
    expect("the NIM is open on another phone", await txt(q, ".fld__error"), /ponsel lain/);
    await tutup(q);

    // a link with somebody else's NIM asks first
    await p.goto(`${HTTP}/?nim=${nim(4)}`);
    await p.waitForSelector(DLG);
    expect("another NIM on the link: a question", await txt(p, `${DLG} h2`), "Ganti Akun?");
    await click(p, `${DLG} .btn`, { hasText: "Tetap di Sini" });
    expect("staying keeps Cygnus", await p.evaluate(() => window.H.net.grup), 3);
    await p.goto(`${HTTP}/?nim=${nim(4)}`);
    await click(p, `${DLG} .btn`, { hasText: "Keluar dan Ganti" });
    await until(() => p.evaluate(() => window.H.net.grup), 4);
    expect("switching signs in as the other", await txt(p, JUDUL), "Orion");
    await click(p, ".btn", { hasText: "Mulai Berburu" });
    await click(p, "[aria-label=Menu]");
    expect("the menu says who", await txt(p, ".hn-menu"), /Ivan Sampel 4.*Orion/);
    await click(p, ".hn-menu .menu11__i", { hasText: "Keluar" });
    expect("signing out asks", await txt(p, `${DLG} h2`), "Keluar?");
    await click(p, `${DLG} .btn--danger`);
    await until(() => txt(p, JUDUL), "Masuk dengan NIM");
    expect("back at the form, the NIM forgotten", await p.evaluate(() => localStorage.iris_hunt_nim ?? null), null);
    await tutup(p);

    const s = await buka({ kode: false, dev: "uji-tanpa-kode" });
    await s.fill("input[aria-label=NIM]", nim(5));
    await click(s, "button[type=submit]");
    await until(() => txt(s, ".fld__error"));
    expect("without the board code: where to find the link", await txt(s, ".fld__error"), /langkah Perburuan/);
    await s.goto(`${HTTP}/?nim=${nim(5)}#k=${await kode()}`);
    await s.waitForFunction(() => window.H?.net.grup === 5);
    expect("the web's link signs in by itself", await txt(s, JUDUL), "Carina");
    await tutup(s);
  },

  async buru() {
    const a = await mulai();
    siap = a;
    const p = await buka({ sebagai: nim(3) });
    await click(p, ".btn", { hasText: "Mulai Berburu" });
    expect("nothing heard: what to check", await txt(p, JUDUL), "Menunggu hunter kelompokmu");
    expect("on phones' own hotspots, never IRIS_IOT", await kabar(p), /hotspot kelompokmu: pita 2,4 GHz/);
    await foto(p, "menunggu-390");
    await jarak(3, null);
    await until(() => txt(p, JUDUL), "Hunter kelompokmu online, belum mendengar beacon");
    expect("the hunter reports, no beacon", await txt(p, JUDUL), "Hunter kelompokmu online, belum mendengar beacon");
    await jarak(3, 120);
    await jarak(1, 200);
    const berangkat = Date.now();
    await until(() => txt(p, ".hn-heat__lv"), "Sejuk");
    expect("120 m of 300: Sejuk", await txt(p, ".hn-heat__lv"), "Sejuk");
    expect("a range, not one number", await txt(p, ".hn-heat__m"), /^\d+ sampai \d+ m$/);
    expect("the ladder's five steps, from the server", await all(p, ".hn-ladder li"), ["Dingin > 180 m", "Sejuk < 180 m", "Hangat < 75 m", "Panas < 24 m", "Membara < 6 m"]);
    expect("the step we stand on", await txt(p, ".hn-ladder [aria-current]"), /^Sejuk/);
    expect("the claim is shut and says when it opens", await txt(p, ".hn-claim"), /Belum terbuka.*Membara, di bawah 6 m/);
    expect("the hold button cannot be pressed", await p.isDisabled(".hn-hold"), true);
    await until(async () => (await n(p, ".hn-race li")) === 2);
    expect("the race: both, us marked", [await n(p, ".hn-race li"), await txt(p, ".hn-race .is-me b")], [2, "Cygnus"]);
    await foto(p, "buru-390");
    await a.tanya("aturan", { isi: { tangga: [5, 10, 20, 40] } });
    await until(() => txt(p, ".hn-ladder li:last-child"), "Membara < 5 m");
    expect("an asisten's ladder reaches the phone", await txt(p, ".hn-heat__lv"), "Dingin");
    await a.tanya("aturan", { isi: { tangga: null } });

    await click(p, ".btn", { hasText: "Detail" });
    expect("the detail's figures", await all(p, `${DLG} .hn-figs .lbl`), ["RSSI halus", "SNR", "Perkiraan jarak", "Delay satu arah", "Jitter", "Paket hilang"]);
    await sleep(2500);
    expect("one chart, of the first figure", [await n(p, `${DLG} .hn-chart`), await txt(p, `${DLG} .hn-chart b`)], [1, "RSSI halus"]);
    await click(p, `${DLG} .hn-figs button`, { hasText: "SNR" });
    expect("a press on another figure changes it", await txt(p, `${DLG} .hn-chart b`), "SNR");
    expect("radio settings from the server", await txt(p, `${DLG} .hn-kv`), /920.*10 dBm.*0xF3.*-40 dBm, n 2,0/);
    expect("the packet table fills", (await n(p, `${DLG} .hn-packets tbody tr`)) > 3, true);
    const [unduh] = await Promise.all([p.waitForEvent("download"), click(p, `${DLG} .btn`, { hasText: "Unduh CSV" })]);
    expect("the packets as CSV", unduh.suggestedFilename(), "paket-kelompok-3.csv");
    await foto(p, "detail-390");
    await p.keyboard.press("Escape");
    expect("Esc closes it", await n(p, DLG), 0);

    await a.tanya("aturan", { isi: { sapuan_detik: 2, sapuan_min: 3 } });
    await click(p, ".btn", { hasText: "Sapuan 8 Arah" });
    expect("the sweep explains itself with the asisten's seconds", await txt(p, DLG), /diam 2 detik.*Paling sedikit 3 arah/);
    for (let i = 0; i < 3; i++) {
      expect(`facing ${i + 1}: not sendable yet`, await p.isDisabled(`${DLG} .btn--primary`), true);
      await jarak(3, [120, 60, 120][i]);
      await click(p, `${DLG} .btn`, { hasText: "Rekam" });
      await until(async () => (await n(p, `${DLG} .hn-dial .is-done, ${DLG} .hn-dial .is-best`)) === i + 1, undefined, 9000);
    }
    await foto(p, "sapuan-390");
    await click(p, `${DLG} .btn--primary`);
    expect("sent, with the strongest facing", await roti(p, "Sapuan terkirim. Terkuat di arah jam 1,5."), "Sapuan terkirim. Terkuat di arah jam 1,5.");
    await until(() => n(p, ".hn-dir path"));
    expect("the direction stands in the heat card", await txt(p, ".hn-dir"), /arah terkuat jam 1,5/);
    await jarak(3, null);
    await until(() => txt(p, ".hn-heat__lv"), "Hilang", 9000);
    expect("no packets: Hilang", await txt(p, ".hn-heat__lv"), "Hilang");
    expect("where to go back to", await txt(p, ".hn-heat"), /tempat terakhir sinyalnya kuat/);
    await jarak(3, 120);
    await sleep(Math.max(0, berangkat + 11500 - Date.now())); // progress counts from where the first 10 seconds were
    await jarak(1, 12);
    await until(async () => /di depan/.test(await txt(p, ".hn-race .card__head")), true);
    expect("the race's sentence", await txt(p, ".hn-race .card__head"), /#2 dari 2 · Vela di depan \d+%/);
    await tutup(p);
  },

  async klaim() {
    const a = await mulai();
    siap = a;
    await jarak(3, 3);
    await jarak(1, 90);
    const p = await buka({ sebagai: nim(3) });
    await click(p, ".btn", { hasText: "Mulai Berburu" });
    await until(() => txt(p, ".hn-heat__lv"), "Membara");
    expect("Membara: the claim opens", await txt(p, ".hn-claim"), /Terbuka.*Tahan 1 detik/);
    const urut = await p.$$eval(".hn-claim, .hn-heat", (x) => x.sort((m, k) => m.getBoundingClientRect().top - k.getBoundingClientRect().top).map((e) => e.className.includes("claim")));
    expect("on a phone the open claim comes first", urut[0], true);
    await foto(p, "membara-390");
    await tahan(p, 300);
    expect("let go early: it says how", await roti(p, "Tahan terus sampai garisnya penuh."), "Tahan terus sampai garisnya penuh.");
    expect("nothing opened", await n(p, DLG), 0);
    await tahan(p, 1300);
    await p.waitForSelector(DLG);
    expect("held: the photo", await txt(p, `${DLG} h2`), "Foto Beacon di Tempatnya");
    expect("a claim waits for its photo", await p.isDisabled(`${DLG} .btn--primary`), true);
    await p.setInputFiles(`${DLG} input[type=file]`, JPG);
    await p.waitForSelector(`${DLG} .hn-photo img`);
    await foto(p, "klaim-390");
    await click(p, `${DLG} .btn--primary`);
    expect("sent", await roti(p, "Klaim dikirim. Tetap di dekat beacon."), "Klaim dikirim. Tetap di dekat beacon.");
    await until(() => txt(p, ".hn-claim h2"), "Klaim Dikirim");
    expect("waiting for the asisten", await txt(p, ".hn-claim"), /Dicek.*Tetap di dekat beacon/);
    expect("the photo reached the queue", (await until(() => a.bingkai.antrian?.[0]))?.foto_url, /^\/?foto\//);
    await a.tanya("tolak", { grup: 3, alasan: "Foto buram" });
    await until(() => txt(p, ".hn-claim h2"), "Klaim Ditolak");
    expect("turned down, with the reason", await txt(p, ".hn-claim"), /Foto buram/);
    await foto(p, "ditolak-390");
    await click(p, ".btn", { hasText: "Klaim Lagi" });
    await p.waitForSelector(".hn-hold:not([disabled])");
    await a.tanya("aturan", { isi: { tahan: 0.5 } });
    await until(() => txt(p, ".hn-claim"), undefined);
    await sleep(500);
    // from the keyboard, holding on well past the full bar
    for (const tombol of ["Enter", " "]) {
      await p.focus(".hn-hold");
      for (let i = 0; i < 14; i++) { await p.keyboard.down(tombol); await sleep(50); } // a held key repeats
      await p.keyboard.up(tombol);
      await sleep(300);
      expect(`held with "${tombol}": the photo stays open`, await n(p, DLG), 1);
      await p.keyboard.press("Escape");
    }
    await p.focus(".hn-hold");
    await p.keyboard.press("Enter");
    expect("a short press of the key claims nothing", await n(p, DLG), 0);
    await tahan(p, 700);
    await p.waitForSelector(DLG);
    // a teammate is first, while this phone's dialog is open
    const teman = await anggota(3, 2);
    await teman.tanya("klaim", { grup: 3 });
    await click(p, `${DLG} .btn`, { hasText: "Kirim Tanpa Foto" });
    expect("second in the team: it says so", await roti(p, "Klaim belum bisa dikirim. Klaim kelompok ini sedang dicek asisten."), "Klaim belum bisa dikirim. Klaim kelompok ini sedang dicek asisten.");
    await a.tanya("tolak", { grup: 3, alasan: "Foto buram" });
    await until(() => a.bingkai.grup.find((r) => r.grup === 3).status, "ditolak");
    await click(p, `${DLG} .btn`, { hasText: "Kirim Tanpa Foto" });
    await until(() => txt(p, ".hn-claim h2"), "Klaim Dikirim");
    expect("the shorter hold of the rules, and no photo", (await until(() => a.bingkai.antrian?.[0]))?.foto_url ?? null, null);
    await a.tanya("konfirmasi", { grup: 3 });
    await until(() => txt(p, ".hn-claim h2"), "Beacon Ketemu!");
    expect("found: time and place", await txt(p, ".hn-claim"), /Waktu ketemu.*Urutan.*#1/i);
    await foto(p, "menang-390");
    await click(p, ".btn", { hasText: "Lihat Hasil" });
    await until(() => txt(p, JUDUL), "Hasil Perburuan");
    expect("on to the results", await txt(p, ".hn-nav [aria-current]"), "Hasil");
    await tutup(p);
  },

  async tim() {
    const a = await biasa();
    await jarak(4, 40);
    const p = await buka({ sebagai: nim(4), alamat: "/" });
    await click(p, ".btn", { hasText: "Mulai Berburu" });
    await click(p, KAB, { hasText: "Tim" });
    expect("the four signals", await all(p, ".hn-sig .btn"), ["Ke Sini", "Sinyal Naik", "Tunggu", "Cek Klaim"]);
    await click(p, ".hn-sig .btn", { hasText: "Sinyal Naik" });
    expect("sent: when the next one may", await roti(p, "Sinyal terkirim. Tunggu 3 detik sebelum sinyal berikutnya."), "Sinyal terkirim. Tunggu 3 detik sebelum sinyal berikutnya.");
    expect("the buttons rest", await p.isDisabled(".hn-sig .btn"), true);
    await until(() => txt(p, ".hn-log li"), undefined);
    expect("it stands in the log", await txt(p, ".hn-log li"), /Ivan sinyal naik/);
    await until(() => p.isDisabled(".hn-sig .btn"), false);
    const bot = await anggota(4, 1);
    await bot.tanya("ping", { kode: "ke_sini" });
    await until(async () => (await txt(p, ".hn-log li"))?.includes("Jihan"));
    expect("a teammate's signal arrives first in the list", await txt(p, ".hn-log li"), /Jihan ke sini/);
    expect("four people, two online", [await n(p, ".hn-people li"), await until(() => n(p, ".hn-people [data-on]"), 2)], [4, 2]);
    await click(p, ".hn-role button", { hasText: "Pemandu" });
    await until(async () => (await txt(p, ".hn-people li"))?.includes("Pemandu"));
    expect("a role says what it does", await txt(p, ".hn-role + p"), "Memegang papan hunter, membaca sonar, memimpin sapuan.");
    await click(p, ".hn-role button", { hasText: "Pemandu" });
    await until(async () => !(await txt(p, ".hn-people li"))?.includes("Pemandu"));
    expect("a second press takes it back", await p.evaluate(() => window.H.net.peranTim), null);
    await click(p, ".btn", { hasText: "Panggil Asisten" });
    await until(() => txt(p, ".hn-help .badge"));
    expect("calling", [await txt(p, ".hn-help .badge"), await n(p, ".hn-help .btn")], ["Memanggil", 1]);
    expect("the asisten sees it", Object.keys(a.bingkai.panggil), ["4"]);
    await foto(p, "tim-390");
    await click(p, ".btn", { hasText: "Batalkan Panggilan" });
    await until(async () => (await n(p, ".hn-help .badge")) === 0);
    await a.tanya("pengumuman", { teks: "Sepuluh menit lagi, kumpul di lobi" });
    await until(() => txt(p, ".hn-ann"));
    expect("an announcement stands on every tab and in the log", [await txt(p, ".hn-ann"), (await all(p, ".hn-log li")).some((x) => x.includes("Sepuluh menit"))], ["Asisten: Sepuluh menit lagi, kumpul di lobi", true]);
    await a.tanya("pengumuman", { teks: "" });
    bot.ws.close();
    await tutup(p);
  },

  async hasil() {
    const a = await mulai();
    siap = a;
    for (const [g, m] of [[1, 3], [2, 3], [3, 80]]) await jarak(g, m);
    const p = await buka({ sebagai: nim(1), alamat: "/#hasil" });
    expect("the reveal comes first, whatever tab the address names", await txt(p, JUDUL), "Vela");
    await click(p, ".btn", { hasText: "Mulai Berburu" });
    await click(p, KAB, { hasText: "Hasil" });
    await until(() => txt(p, ".hn-pod"));
    expect("nobody yet: three open places", await all(p, ".hn-pod li"), ["1 Belum ada", "2 Belum ada", "3 Belum ada"]);
    expect("awards say what they need, from the rules", await txt(p, ".hn-awards"), /butuh 200 paket/);
    await a.tanya("konfirmasi", { grup: 2, paksa: true });
    await sleep(1200);
    await a.tanya("konfirmasi", { grup: 1, paksa: true });
    await until(async () => (await all(p, ".hn-pod li"))[1]?.includes("Vela"));
    expect("the podium in order", (await all(p, ".hn-pod li")).map((x) => x.split(" ").slice(0, 2).join(" ")), ["1 Lyra", "2 Vela", "3 Belum"]);
    expect("key moments", (await all(p, ".hn-moments li")).some((x) => /Lyra menemukan beaconnya/.test(x)), true);
    const [unduh] = await Promise.all([p.waitForEvent("download"), click(p, "a.btn", { hasText: "Unduh Jejak CSV" })]);
    expect("the track", unduh.suggestedFilename(), /\.csv$/);
    await foto(p, "hasil-390");
    await click(p, KAB, { hasText: "Buru" });
    await a.tanya("konfirmasi", { grup: 3, paksa: true });
    for (const g of [4, 5]) { await jarak(g, 3); }
    await until(() => a.bingkai.grup.length === 5);
    for (const g of [4, 5]) await a.tanya("konfirmasi", { grup: g, paksa: true });
    await until(() => txt(p, JUDUL), "Ronde selesai");
    expect("the round is over: one screen, once", await txt(p, JUDUL), "Ronde selesai");
    await foto(p, "selesai-390");
    await click(p, ".btn", { hasText: "Lihat Hasil" });
    await click(p, KAB, { hasText: "Buru" });
    await until(() => txt(p, ".hn-claim h2"), "Beacon Ketemu!");
    expect("then the phone browses again", await txt(p, ".hn-claim h2"), "Beacon Ketemu!");
    await tutup(p);
  },

  async putus() {
    const a = await mulai();
    siap = undefined;
    await jarak(3, 3);
    // a PC that hangs: its last number is no direction
    await a.tanya("aturan", { isi: { sapuan_detik: 2 } });
    const s = await buka({ sebagai: nim(3, 1) });
    await click(s, ".btn", { hasText: "Mulai Berburu" });
    await until(() => txt(s, ".hn-heat__lv"), "Membara");
    await click(s, ".btn", { hasText: "Sapuan 8 Arah" });
    bekukan();
    await sleep(500);
    await click(s, `${DLG} .btn`, { hasText: "Rekam" });
    expect("nothing heard: record it again", await roti(s, "Tidak ada paket selama 2 detik. Ulangi arah ini."), "Tidak ada paket selama 2 detik. Ulangi arah ini.");
    expect("no direction from a dead line", await n(s, `${DLG} .hn-dial .is-done, ${DLG} .hn-dial .is-best`), 0);
    cairkan();
    await tutup(s);
    const p = await buka({ sebagai: nim(3) });
    await click(p, ".btn", { hasText: "Mulai Berburu" });
    await until(() => txt(p, ".hn-heat__lv"), "Membara");
    const b = await p.locator(".hn-hold").boundingBox();
    await p.mouse.move(b.x + 40, b.y + 20);
    await p.mouse.down();
    cabut();
    await matikan();
    await p.mouse.up();
    expect("a short drop keeps the screen", await txt(p, ".hn-heat__lv"), "Membara");
    expect("the bar says it is reconnecting", await until(() => txt(p, ".hn-net"), "Menyambung ulang", 1000), "Menyambung ulang");
    await until(async () => /dimulai ulang|Tidak Tersambung/.test(await txt(p, JUDUL)), undefined, 9000);
    expect("then the page says why, and that nothing is lost", await kabar(p), /(dimulai ulang.*aman|Tidak Tersambung)/);
    await foto(p, "putus-390");
    await server({ simpan: true });
    await jarak(3, 3);
    await until(() => txt(p, ".hn-heat__lv"), "Membara", 15000);
    expect("back by itself, signed in, the claim open", [await p.evaluate(() => window.H.net.grup), await n(p, ".hn-hold:not([disabled])")], [3, 1]);
    const a2 = await asisten();
    await a2.tanya("lepas_nim", { nim: nim(3) });
    await until(() => txt(p, JUDUL), "Masuk dengan NIM");
    expect("released by the asisten: the reason", await txt(p, ".fld__error"), /melepas NIM-mu/);
    await p.fill("input[aria-label=NIM]", nim(3));
    await click(p, "button[type=submit]");
    await until(() => p.evaluate(() => window.H.net.grup), 3);
    await a2.tanya("sesi_akhiri");
    await until(() => txt(p, JUDUL), "Sesi sudah berganti");
    expect("the session ended", await txt(p, JUDUL), "Sesi sudah berganti");
    await tutup(p);
    a.ws.close();
  },

  async tampilan() {
    await biasa();
    await jarak(3, 30);
    const p = await buka({ sebagai: nim(3) });
    await click(p, ".btn", { hasText: "Mulai Berburu" });
    await until(() => n(p, ".hn-heat"));
    const latar = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const gelap = await latar();
    await click(p, "[aria-label=Menu]");
    await click(p, ".hn-menu .seg button", { hasText: "Terang" });
    expect("Terang changes the page", (await latar()) !== gelap, true);
    await foto(p, "menu-terang-390");
    await click(p, ".hn-menu .seg button", { hasText: "Terik" });
    const besar = await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".hn-heat__m")).fontSize));
    expect("Terik: white, and the distance bigger", [await latar(), besar > 36], ["rgb(255, 255, 255)", true]);
    await click(p, ".hn-menu .switch", { hasText: "Suara Geiger" });
    expect("the Geiger counter is on, the bar's button too", await p.getAttribute("[aria-label=Suara]", "aria-pressed"), "true");
    await click(p, ".hn-menu .switch", { hasText: "Getar" });
    await click(p, ".hn-menu .seg button", { hasText: "EN" });
    expect("English", await all(p, KAB), ["Hunt", "Team", "Results"]);
    await p.keyboard.press("Escape");
    expect("Esc closes the menu and returns the focus", [await n(p, ".hn-menu"), await p.evaluate(() => document.activeElement.getAttribute("aria-label"))], [0, "Menu"]);
    await foto(p, "buru-terik-390");
    await p.reload();
    await p.waitForSelector(".hn-heat");
    expect("all of it is remembered", await p.evaluate(() => { const { lang, sun, sound, vib } = window.H.state; return [lang, sun, sound, vib]; }), ["en", true, true, false]);
    await click(p, "[aria-label=Menu]");
    await tutup(p);
  },

  async kecil() {
    const a = await mulai({ nama: ["Kelompokdengannamayangsangatpanjangsekal", "Lyra", "Cygnus", "Orion", "Carina"] });
    siap = undefined;
    for (const [g, m] of [[1, 3], [2, 30], [3, 200]]) await jarak(g, m);
    for (const [w, h] of [[360, 640], [390, 844], [768, 1024], [1366, 768], [1920, 1080]]) {
      const p = await buka({ w, h, sebagai: nim(1), dev: "uji-kecil-sama" });
      await click(p, ".btn", { hasText: "Mulai Berburu" });
      await p.waitForSelector(".hn-hold:not([disabled])");
      for (const t of ["Buru", "Tim", "Hasil"]) {
        await click(p, KAB, { hasText: t });
        await sleep(200);
        expect(`${w} ${t}: nothing sideways`, await wide(p), 0);
        const kecil = w < 700 ? await p.$$eval("button, a.btn, input", (x) => x.filter((e) => e.getClientRects().length && e.type !== "checkbox").map((e) => [e.innerText || e.ariaLabel, Math.round(e.getBoundingClientRect().height)]).filter(([, t]) => t < 44)) : [];
        expect(`${w} ${t}: taps are big enough`, kecil, []);
        await foto(p, `${t.toLowerCase()}-${w}`);
      }
      if (w === 360) {
        await click(p, KAB, { hasText: "Buru" });
        await p.evaluate(() => window.scrollTo(0, 0));
        const hold = await p.locator(".hn-hold").boundingBox();
        expect("360x640: the open claim is on the first screen", hold.y + hold.height < 640 - 64, true);
      }
      await a.tanya("lepas_nim", { nim: nim(1) });
      await tutup(p);
    }
  },
});
process.exit(0);
