// Ruang Kendali of the hunt (mockup 16, kendali): the token, the lanes, the claim queue, announcing, the session, the rules.
//   cd rig/e2e && RIG_INSTANCE=1 HUNT_PORT=8795 node slices/v2-build/hunt-kendali.mjs [token jalur antrean umum sesi berganti aturan ponsel]
import { all, anggota, asisten, buka, cabut, click, expect, foto, HTTP, jarak, kode, n, nim, roti, run, server, sleep, TOKEN, tutup, txt, until, wide } from "./hunt-kit.mjs";

const JUDUL = "h1", KAB = ".hn-nav button", DLG = "dialog.dlg[open]", BAGIAN = "[role=tab]", ALAMAT = "/#asisten";
const judul = (p, want) => until(() => txt(p, JUDUL), want);
const pesan = async (p, want) => expect(`says "${want}"`, await roti(p, want), want);
const menu = async (p, tombol, isi) => { await click(p, "button[aria-haspopup]", { hasText: tombol }); if (isi) await click(p, ".hn-menu .menu11__i", { hasText: isi }); };
const menuG = async (p, g, isi) => { await click(p, `[aria-label="Menu ${g}"]`); if (isi) await click(p, ".hn-menu .menu11__i", { hasText: isi }); };
const di = (p, teks) => click(p, `${DLG} .btn`, { hasText: teks });
const jalur = (p, g) => txt(p, `.hn-lane li:has([aria-label="Menu ${g}"])`);

let a;
const mulai = async (opsi) => {
  cabut();
  await server(opsi);
  a = await asisten();
  await a.tanya("sesi_mulai", { sesi: 4 });
};
const masuk = (o = {}) => buka({ w: 1920, h: 1080, token: true, alamat: ALAMAT, ...o });

await run({
  async token() {
    await mulai();
    const p = await buka({ w: 1920, h: 1080, alamat: ALAMAT });
    expect("without the token: the gate", await txt(p, JUDUL), "Masukkan Token");
    expect("the control tab is not shown", await n(p, KAB), 0);
    await foto(p, "token-1920");
    await p.fill("input[aria-label='Token asisten']", "sal-ah1");
    expect("only letters and digits, in capitals", await p.inputValue("input[aria-label='Token asisten']"), "SALAH1");
    await click(p, "button[type=submit]");
    await until(() => txt(p, ".fld__error"));
    expect("a wrong token: how many tries are left", await txt(p, ".fld__error"), /Token salah.*: 4\./);
    await p.fill("input[aria-label='Token asisten']", TOKEN.toLowerCase());
    await p.keyboard.press("Enter");
    await judul(p, "Perburuan Berjalan");
    expect("the right one opens it", await txt(p, JUDUL), "Perburuan Berjalan");
    await p.reload();
    await judul(p, "Perburuan Berjalan");
    expect("a reload keeps it open", await txt(p, JUDUL), "Perburuan Berjalan");
    await menu(p, "Lainnya", "Kunci Ruang Kendali");
    await judul(p, "Masukkan Token");
    expect("locked again", await txt(p, JUDUL), "Masukkan Token");
    await click(p, ".btn", { hasText: "Kembali" });
    expect("back to signing in", await txt(p, JUDUL), "Masuk dengan NIM");
    await tutup(p);
  },

  async jalur() {
    await mulai();
    await jarak(1, 30);
    await jarak(3, 3);
    const p = await masuk();
    await until(async () => /Membara/.test(await jalur(p, "Cygnus")));
    expect("five lanes", await n(p, ".hn-lane li"), 5);
    expect("a lane: name, number, step", await jalur(p, "Cygnus"), /Cygnus Kelompok 3 .*\d+% Membara/);
    expect("a Kelompok without a hunter", await jalur(p, "Lyra"), /Tidak ada sinyal|Hilang|Belum/);
    const b4 = await anggota(4, 1);
    await b4.tanya("panggil_asisten", { batal: false });
    await until(async () => /Memanggil/.test(await jalur(p, "Orion")));
    expect("a call stands in its lane", await jalur(p, "Orion"), /Memanggil/);
    expect("and counts on the tab", await txt(p, `${KAB} .n`), "1");
    await foto(p, "kendali-1920");
    await menuG(p, "Orion", "Tutup Panggilan");
    await pesan(p, "Panggilan ditutup.");
    expect("the call is closed for everybody", await until(() => "4" in a.bingkai.panggil, false), false);
    expect("figures: found, connected", await txt(p, ".hn-kd__h .figs"), /Jam \d\d:\d\d:\d\d Sisa \d\d:\d\d:\d\d Sudah ketemu 0 dari 5 Praktikan tersambung 1 dari 20/);
    expect("the boards say what is wrong", await txt(p, ".hn-boards"), /Vela .*-51 dBm.*Lyra .*belum melapor/);
    await b4.tanya("ping", { kode: "naik" });
    await until(async () => /Orion/.test(await txt(p, ".hn-log")));
    expect("team signals arrive here", await txt(p, ".hn-log"), /Orion · Jihan: sinyal naik/);

    await menuG(p, "Cygnus", "Paksa Konfirmasi");
    expect("forcing asks first", await txt(p, `${DLG} p`), /Cygnus dicatat menemukan beaconnya sekarang.*Tidak bisa dibatalkan/);
    await di(p, "Batal");
    expect("Batal leaves it", await until(() => a.bingkai.grup.find((r) => r.grup === 3).status, "berburu"), /^(?!menang)/);
    await menuG(p, "Cygnus", "Paksa Konfirmasi");
    await di(p, "Paksa Konfirmasi");
    await pesan(p, "Cygnus menang.");
    await until(async () => /Ketemu/.test(await jalur(p, "Cygnus")));
    expect("the lane shows it", await jalur(p, "Cygnus"), /Ketemu/);

    await menu(p, "Lainnya", "Lepas NIM");
    await p.fill(`${DLG} input`, nim(4, 1));
    await di(p, "Lepas");
    await pesan(p, "NIM dilepas. Ponselnya kembali ke layar masuk.");
    expect("nobody of Orion is in now", await until(() => a.bingkai.tim["4"].hadir, "0000"), "0000");

    await menuG(p, "Vela", "Lihat di Layar Buru");
    await until(() => txt(p, ".hn-heat .eyebrow"), "Kelompok 1 · Vela");
    expect("an asisten looks at a Kelompok's screen", await txt(p, ".hn-heat .eyebrow"), "Kelompok 1 · Vela");
    expect("without being able to claim", await n(p, ".hn-hold"), 0);
    await foto(p, "asisten-buru-1920");
    await tutup(p);
  },

  async antrean() {
    await mulai();
    for (const g of [2, 3]) await jarak(g, 3);
    const p = await masuk(), q = await masuk({ dev: "asisten-dua-xxxx" });
    expect("nothing waiting", await txt(p, ".hn-queue"), /Belum ada klaim yang menunggu/);
    await until(() => a.bingkai.grup.filter((r) => r.heat === "membara").length, 2);
    const [b2, b3] = [await anggota(2), await anggota(3)];
    await b3.tanya("klaim", { grup: 3, foto: null });
    await until(() => n(p, ".hn-queue li"), 1);
    expect("the claim: who, how far, how long ago", await txt(p, ".hn-queue li"), /Kelompok 3 · Cygnus .*m saat klaim · \d+ detik lalu · klaim ke-1/);
    expect("without a photo it says so", await txt(p, ".hn-queue li"), /Tanpa foto/);
    await foto(p, "antrean-1920");
    await click(p, ".hn-queue .btn", { hasText: "Tolak" });
    await click(p, `${DLG} button`, { hasText: "Lainnya" });
    await p.fill(`${DLG} input`, "Beaconnya masih di dalam tas");
    await di(p, "Tolak");
    await pesan(p, "Klaim ditolak. Kelompok melihat alasannya.");
    expect("the reason reaches the Kelompok", a.bingkai.grup.find((r) => r.grup === 3).alasan_tolak ?? JSON.stringify(a.bingkai.grup.find((r) => r.grup === 3)), /Beaconnya masih di dalam tas/);
    const gambar = await p.screenshot({ type: "jpeg", quality: 40, clip: { x: 0, y: 0, width: 160, height: 120 } });
    await b2.tanya("foto_mulai", { grup: 2, ukuran: gambar.length, mime: "image/jpeg" });
    const kirim = b2.tunggu("foto"); b2.ws.send(gambar); const { berkas } = await kirim;
    await b2.tanya("klaim", { grup: 2, foto: berkas });
    await until(() => n(p, ".hn-queue .hn-thumb img"), 1); await until(() => p.$eval(".hn-queue .hn-thumb img", (e) => e.naturalWidth), 160);
    expect("the claim's photo shows to an asisten", await p.$eval(".hn-queue .hn-thumb img", (e) => e.naturalWidth), 160);
    expect("and to nobody without the board code", (await fetch(`${HTTP}/foto/${berkas}`)).status, 403);
    await until(() => n(q, ".hn-queue li"), 1);
    await until(() => n(p, ".hn-queue li"), 1);
    // two asisten on one claim: one opens the refusal, the other confirms
    await click(q, ".hn-queue .btn", { hasText: "Tolak" });
    await click(p, ".hn-queue .btn", { hasText: "Konfirmasi" });
    await pesan(p, "Lyra menang.");
    await until(() => n(q, ".hn-queue li"), 0);
    expect("the other sees that it was decided", await txt(q, DLG), /sudah diputuskan/);
    expect("and cannot turn it down any more", await q.locator(`${DLG} .btn--danger`).isDisabled(), true);
    expect("the win stands", a.bingkai.grup.find((r) => r.grup === 2).status, "menang");
    await tutup(p); await tutup(q);
  },

  async umum() {
    await mulai();
    const p = await masuk(), layar = await buka({ w: 1280, h: 720, alamat: "/?stage=1" });
    const kirim = p.locator(".hn-say .btn", { hasText: "Kirim" });
    expect("nothing typed: Kirim waits", await kirim.isDisabled(), true);
    await p.fill(".hn-say input", "10 menit lagi, kumpul di lobi");
    await p.keyboard.press("Enter");
    await pesan(p, "Pengumuman terkirim.");
    expect("the box is empty again", await p.inputValue(".hn-say input"), "");
    await until(() => a.bingkai.pengumuman?.teks, "10 menit lagi, kumpul di lobi"); await until(() => n(p, ".hn-ann"), 1);
    expect("it stands on every screen", await txt(p, ".hn-ann"), "Asisten: 10 menit lagi, kumpul di lobi");
    await click(p, ".hn-say .btn", { hasText: "Hapus Pengumuman" });
    await pesan(p, "Pengumuman dihapus.");
    expect("gone", await until(() => a.bingkai.pengumuman, null), null);
    await click(p, ".hn-say .btn", { hasText: "Hitung Mundur 10 Detik" });
    await pesan(p, "Hitung mundur tampil di proyektor.");
    expect("the projector counts", await until(async () => /\b(10|9|8|7)\b/.test(await txt(layar, "main"))), true);
    await menu(p, "Lainnya", "Salin Tautan Masuk");
    await pesan(p, "Tautan disalin.");
    expect("the link carries the join code", await p.evaluate(() => navigator.clipboard.readText()), `${HTTP}/#k=${await kode()}`);
    await menu(p, "Lainnya");
    expect("the projector and the track open from the menu", await p.$$eval(".hn-menu a", (x) => x.map((e) => e.getAttribute("href"))), ["?stage=1", `jejak.csv?k=${await kode()}`]);
    await tutup(p); await tutup(layar);
  },

  async sesi() {
    await mulai();
    await jarak(2, 3);
    const p = await masuk();
    await until(() => a.bingkai.grup.length, 1);
    await a.tanya("konfirmasi", { grup: 2, paksa: true });
    const ronde = a.bingkai.ronde, epoch = a.bingkai.kunci_epoch;
    await sleep(1100);
    await menu(p, "Lainnya", "Ronde Baru");
    expect("a new round says what goes and what stays", await txt(p, `${DLG} p`), /kemajuan, klaim, foto dan jejak.*dihapus.*kalibrasi tetap/);
    await di(p, "Ronde Baru");
    await pesan(p, "Ronde baru dimulai.");
    expect("the round is new", await until(() => a.bingkai.ronde !== ronde, true), true);
    await menu(p, "Lainnya", "Kunci Papan Baru");
    expect("new keys: every board uploads again", await txt(p, `${DLG} p`), /harus mengunggah ulang/);
    await di(p, "Putar Kunci");
    await pesan(p, "Kunci papan baru sudah dipakai.");
    expect("the keys turned", await until(() => a.bingkai.kunci_epoch, epoch + 1), epoch + 1);
    cabut();
    await menu(p, "Lainnya", "Akhiri Sesi");
    await di(p, "Akhiri Sesi");
    await pesan(p, "Sesi diakhiri.");
    await judul(p, "Belum Ada Sesi");
    expect("no session", await txt(p, JUDUL), "Belum Ada Sesi");
    await foto(p, "tanpa-sesi-1920");
    await click(p, ".hn-kd__h .btn--primary", { hasText: "Mulai Sesi" });
    expect("the four sessions with the server's own hours", await all(p, `${DLG} .hn-sesi .btn`), ["Sesi 1 · 00:00", "Sesi 2 · 00:01", "Sesi 3 · 00:02", "Sesi 4 · 00:03"]);
    await di(p, "Sesi 2");
    await pesan(p, "Sesi 2 dimulai.");
    expect("session 2 runs", await until(() => a.bingkai.sesi, 2), 2);
    await tutup(p);
  },

  // the codes turn when a session ends, as on the lab PC (every other scenario runs with fixed codes)
  async berganti() {
    cabut();
    await server({ tetap: false, nama: (s, i) => `${s === 3 ? "Pagi" : "Siang"} ${i + 1}` });
    a = await asisten();
    await a.tanya("sesi_mulai", { sesi: 3 });
    await jarak(1, 60);
    const p = await masuk(), layar = await buka({ w: 1280, h: 720, alamat: "/?stage=1", token: true });
    await until(async () => /Pagi 1/.test(await txt(layar, "body")), true, 6000);
    expect("session 3: its own Kelompok", [await txt(p, ".hn-lane"), await txt(layar, "body")].map((t) => /Pagi 1/.test(t)), [true, true]);
    cabut();
    await a.tanya("sesi_akhiri");
    await a.tanya("sesi_mulai", { sesi: 4 });
    await jarak(1, 60);
    const nama4 = async (x, sel) => { const t = await txt(x, sel); return [/Siang 1/.test(t), /Pagi/.test(t)]; };
    await until(async () => String(await nama4(p, ".hn-lane")), "true,false", 6000);
    expect("session 4 in the control room: nobody of the class before", await nama4(p, ".hn-lane"), [true, false]);
    await until(async () => String(await nama4(layar, "body")), "true,false", 6000);
    expect("and on the projector", await nama4(layar, "body"), [true, false]);
    await click(p, "button[aria-haspopup]", { hasText: "Lainnya" });
    expect("the join link is the new session's", await txt(p, ".hn-menu"), new RegExp(await kode()));
    // a page that only holds the old code forgets the old names
    const lama = await buka({ w: 1280, h: 720, alamat: "/?stage=1" });
    await until(async () => /Siang 1/.test(await txt(lama, "body")), true, 6000);
    cabut();
    await a.tanya("sesi_akhiri");
    await a.tanya("sesi_mulai", { sesi: 3 });
    await jarak(1, 60);
    await until(async () => /Siang/.test(await txt(lama, "body")), false, 6000);
    expect("an old join code shows no names at all", /Siang|Pagi/.test(await txt(lama, "body")), false);
    for (const x of [p, layar, lama]) await tutup(x);
  },
  async aturan() {
    await mulai();
    await jarak(1, 1);
    const p = await masuk(), q = await masuk({ dev: "asisten-dua-xxxx" });
    for (const x of [p, q]) await click(x, BAGIAN, { hasText: "Aturan" });
    const baris = (x, k) => x.locator(`[data-rule=${k}]`);
    const nilai = async (x, k) => (await baris(x, k).locator(".stepper b").innerText()).replace(/\s+/g, " ");
    const tambah = (x, k) => baris(x, k).getByRole("button", { name: "Tambah" }).click();
    expect("the rules as they are", [await nilai(p, "arena_m"), await nilai(p, "n"), await nilai(p, "hening"), await nilai(p, "paket_min"), await nilai(p, "sapuan_min"), await nilai(p, "tahan")], ["300 m", "2,0", "3 detik", "200", "4 arah", "1,0 detik"]);
    expect("nothing changed: no save bar", await n(p, ".savebar"), 0);
    await foto(p, "aturan-1920");
    await tambah(p, "hening");
    await tambah(p, "hening");
    expect("a change waits in the bar", await txt(p, ".savebar"), /1 aturan diubah/);
    expect("the line keeps saying what holds now", await baris(p, "hening").innerText(), /sekarang 3 detik/);
    expect("nothing sent yet", a.bingkai.model.aturan.hening, 3);
    // a colleague changes two other rules, one of them saved while mine wait
    await tambah(q, "jeda_sinyal");
    await click(q, ".savebar .btn--primary", { hasText: "Simpan" });
    await until(() => nilai(p, "jeda_sinyal"), "4 detik");
    expect("a colleague's rule arrives", await nilai(p, "jeda_sinyal"), "4 detik");
    expect("my draft stays", await nilai(p, "hening"), "5 detik");
    await click(p, BAGIAN, { hasText: "Perburuan" });
    await click(p, BAGIAN, { hasText: "Aturan" });
    expect("the draft survives the other tab", await nilai(p, "hening"), "5 detik");
    await foto(p, "aturan-draf-1920");
    await click(p, ".savebar .btn--primary", { hasText: "Simpan" });
    await pesan(p, "Aturan tersimpan.");
    await until(() => a.bingkai.model.aturan.hening, 5);
    expect("only mine was sent", [a.bingkai.model.aturan.hening, a.bingkai.model.aturan.jeda_sinyal], [5, 4]);
    // changed and changed back is no change: a colleague's rule is not undone by it
    await tambah(p, "jeda_sinyal");
    await baris(p, "jeda_sinyal").getByRole("button", { name: "Kurangi" }).click();
    expect("changed back: nothing waits", await n(p, ".savebar"), 0);
    await tambah(q, "jeda_sinyal");
    await click(q, ".savebar .btn--primary", { hasText: "Simpan" });
    await until(() => nilai(p, "jeda_sinyal"), "5 detik");
    expect("the colleague's value stands on my page too", [await nilai(p, "jeda_sinyal"), await n(p, ".savebar")], ["5 detik", 0]);
    expect("the session's length says what else ends it", await baris(p, "durasi_menit").innerText(), /30 menit sebelum sesi berikutnya/);
    // the ladder: computed from the arena, or set by hand
    expect("the ladder follows the arena", await baris(p, "tangga").innerText(), /6 m.*24 m.*75 m.*180 m/s);
    await baris(p, "tangga").locator(".switch").click();
    await p.fill('[data-rule=tangga] input[aria-label="Membara"]', "30");
    expect("the steps must grow", await txt(p, "[data-rule=tangga] .fld__error"), /harus lebih besar/);
    expect("and until then nothing is saved", await p.locator(".savebar .btn--primary").isDisabled(), true);
    await p.fill('[data-rule=tangga] input[aria-label="Membara"]', "8");
    await click(p, ".savebar .btn--primary", { hasText: "Simpan" });
    await until(() => a.bingkai.model.tangga[0], 8);
    expect("the ladder by hand", a.bingkai.model.tangga, [8, 24, 75, 180]);
    // back to the defaults
    await click(p, ".btn", { hasText: "Kembalikan Bawaan" });
    expect("the form is filled, not yet stored", [await nilai(p, "hening"), a.bingkai.model.aturan.hening], ["3 detik", 5]);
    await click(p, ".savebar .btn--primary", { hasText: "Simpan" });
    await until(() => a.bingkai.model.aturan.hening, 3);
    expect("the defaults hold", a.bingkai.model.aturan, a.bingkai.model.bawaan);
    // calibration
    expect("not measured yet", await baris(p, "rssi_1m").innerText(), /belum diukur.*-40,0 dBm/is);
    await baris(p, "rssi_1m").locator(".btn", { hasText: "Ukur Ulang di 1 m" }).click();
    expect("measuring says how", await txt(p, `${DLG} p`), /1 m dari beacon/);
    await di(p, "Ukur");
    await pesan(p, "Kalibrasi tersimpan.");
    await until(() => a.bingkai.model.diukur !== null);
    expect("measured", await until(async () => /diukur/.test(await baris(p, "rssi_1m").innerText()) && !/belum/.test(await baris(p, "rssi_1m").innerText())), true);
    await baris(p, "rssi_1m").locator(".btn", { hasText: "Lupakan" }).click();
    expect("forgotten", await until(() => a.bingkai.model.diukur, null), null);
    await jarak(1, null);
    await until(() => a.bingkai.grup[0].panas, "hilang", 9000);
    await baris(p, "rssi_1m").locator(".btn", { hasText: "Ukur Ulang di 1 m" }).click();
    await di(p, "Ukur");
    await pesan(p, "Gagal. Hunter kelompok itu tidak sedang mengirim data.");
    await p.keyboard.press("Escape");
    // the longest and the shortest
    for (let i = 0; i < 12; i++) if (await baris(p, "hening").getByRole("button", { name: "Tambah" }).isEnabled()) await tambah(p, "hening");
    expect("it stops at the limit", [await nilai(p, "hening"), await baris(p, "hening").getByRole("button", { name: "Tambah" }).isDisabled()], ["15 detik", true]);
    await click(p, ".savebar .btn", { hasText: "Urungkan" });
    expect("Urungkan empties the draft", [await nilai(p, "hening"), await n(p, ".savebar")], ["3 detik", 0]);
    await tutup(p); await tutup(q);
  },

  async ponsel() {
    await mulai({ kelompok: 10, nama: ["Kelompok dengan nama yang sangat panjang", "Lyra", "Cygnus", "Orion", "Carina", "Draco", "Pyxis", "Lepus", "Corvus", "Ara"] });
    for (const [g, m] of [[1, 3], [2, 30], [3, 200]]) await jarak(g, m);
    await until(() => a.bingkai.grup.some((r) => r.heat === "membara"));
    const b = await anggota(1);
    await b.tanya("klaim", { grup: 1, foto: null });
    for (const [w, h] of [[390, 844], [768, 1024], [1366, 768], [1920, 1080]]) {
      const p = await masuk({ w, h });
      await until(() => n(p, ".hn-queue li"), 1);
      for (const t of ["Perburuan", "Aturan"]) {
        await click(p, BAGIAN, { hasText: t });
        expect(`${w} ${t}: nothing sideways`, await wide(p), 0);
        if (w < 700) expect(`${w} ${t}: taps are big enough`, await p.$$eval("button, a.btn, input", (x) => x.filter((e) => e.getClientRects().length && e.type !== "checkbox").map((e) => [e.innerText || e.ariaLabel, Math.round(e.getBoundingClientRect().height)]).filter(([, t]) => t < 44)), []);
        await foto(p, `kendali-${t.toLowerCase()}-${w}`);
      }
      if (w === 390) {
        await click(p, BAGIAN, { hasText: "Perburuan" });
        await p.evaluate(() => window.scrollTo(0, 0));
        const ok = await p.locator(".hn-queue .btn--primary").boundingBox();
        expect("on a phone the waiting claim comes first", ok.y + ok.height < 844 - 64, true);
      }
      await tutup(p);
    }
  },
});
process.exit(0);
