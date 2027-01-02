// Page 18 Kelola TP (/tp): the question bank, TP's settings and the notices.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/kelolatp.mjs [scenario ...]
import { all, clean, click, clock, dlg, expect, fresh, n, rig, run, sleep, sql, start, toast, txt, until, wide } from "./kit.mjs";

const SHOTS = "../../.rig/shots/audit/v2-build";
const foto = (p, nama, full = true) => p.screenshot({ path: `${SHOTS}/kelolatp-${nama}.png`, fullPage: full });
const siap = { wait: ".ktp18-hal [role=tab]" };
const buka = (tab, x = {}) => start(x.role ?? "admin", `/tp?tab=${tab}${x.q ?? ""}`, { ...siap, ...x });
const isi = (p) => txt(p, "main");
const tekan = (p, t) => click(p, "main .btn", { hasText: t });
const kartu = (p, judul) => p.locator("main section.card", { has: p.locator("h2", { hasText: judul }) }).first();
const isiKartu = (p, j) => kartu(p, j).innerText().then(clean, () => "");
const tabKini = (p) => txt(p, ".ktp18-hal > .tabs [aria-selected=true]");
const dlgTeks = (p) => txt(p, "dialog.dlg[open]");
const kolom = (p, l) => p.getByLabel(l, { exact: true }).first();
const palsu = (p, x, json) => p.route(x, (r) => (json ? r.fulfill({ json }) : r.abort()));
const post = (p, aksi, body) => p.evaluate(([a, b]) => fetch(`/api/tp/${a}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), [aksi, body]);
const get = (p, aksi) => p.evaluate((a) => fetch(`/api/tp/${a}`).then((r) => r.json()), aksi);
const versi = (m) => sql(`select versi from tp_paket where modul=${m}`);
const ALDI = "999100000061";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

await run({
  /** What the server holds: the reset knows its version, the count its people, the reminder its hours. */
  async aturan() {
    fresh(); clock("12:30"); const { p, close } = await buka("pengaturan");
    const a = (await get(p, "paket?modul=1")).paket, simpan = (v, nama) => post(p, "paket", { modul: 1, versi: v, pilih: a.pilih, petunjuk: a.petunjuk, varian: [{ ...a.varian[0], nama }, ...a.varian.slice(1)] });
    const v1 = (await simpan(0, "Satu")).versi, v2 = (await simpan(v1, "Dua")).versi; expect("saved twice", v2 - v1, 1);
    const r = await post(p, "bawaan", { modul: 1, versi: v1 }); expect("K5: a reset from an old page is refused, the newer one shown", [r.kode, r.terbaru?.varian[0].nama, versi(1)], ["versi_berubah", "Dua", String(v2)]);
    expect("from the newest one it goes", [(await post(p, "bawaan", { modul: 1, versi: v2 })).ok, versi(1)], [true, ""]);
    await simpan(0, "Setelah bawaan"); const l = await simpan(v1, "Dari halaman lama"); expect("I1: after a reset the numbers do not start again, so an old page cannot overwrite", [l.kode, sql("select varian->0->>'nama' from tp_paket where modul=1")], ["versi_berubah", "Setelah bawaan"]); sql("delete from tp_paket where modul=1");
    const semula = (await get(p, "pengaturan")).peserta.dihitung; await post(p, "kecuali", { nim: ALDI, alasan: "Mundur" });
    expect("one fewer counted", semula - (await get(p, "pengaturan")).peserta.dihitung, 1);
    sql(`update pengaturan set nilai=jsonb_set(nilai,'{daftar}',nilai->'daftar'||'[{"nim":"999100009999","alasan":"","oleh":"999000000001","pada":"2026-12-01T00:00:00Z"}]') where kunci='tp_kecuali'`);
    const s = (await get(p, "pengaturan")).peserta; expect("K7: somebody no longer registered takes nobody off", [semula - s.dihitung, s.kecuali.length], [1, 2]);
    const cek = async () => (await get(p, "pengaturan")).cek.filter((x) => x.k === "jendela").map((x) => x.modul);
    sql(`update pengaturan set nilai=nilai #- '{modul,4}' where kunci='tp_jendela'`); expect("the next module has no window", await cek(), [4]);
    sql(`insert into pengaturan (kunci,nilai) values ('pasangan_modul','{"2026-ganjil":{"aktif":false,"oleh":null,"pada":"2026-12-01T00:00:00Z","jumlah":3}}') on conflict (kunci) do update set nilai=excluded.nilai`); expect("K7: a semester of three modules asks for no fourth", await cek(), []);
    expect("the reminder's hours are kept", [(await post(p, "kabar-oto", { mepet: true, jam: 6 })).oto, (await post(p, "kabar-oto", { jam: 99 })).oto?.jam], [{ buka: false, mepet: true, jam: 6 }, 3]); await close();
  },

  /** Write, move about, save; nothing typed goes without a question. */
  async soal() {
    fresh(); clock("12:30"); const { p, close } = await start("admin", "/tp#soal", siap);
    expect("the old hash opens it", await tabKini(p), "Buat Soal TP"); expect("four tabs", (await all(p, ".ktp18-hal > .tabs [role=tab]")).length, 4);
    await click(p, ".modpick button", { hasText: "WebSocket" }); await until(async () => (await isi(p)).includes("Soal TP Modul 2"), true);
    expect("the address keeps both", [p.url().includes("modul=2"), await until(() => n(p, ".ktp18__list button"), 10)], [true, 10]);
    expect("each says for whom and how it stands", (await all(p, ".ktp18__list button")).slice(0, 2), ["1 Semua Lengkap", "2 NIM Genap Lengkap"]);
    expect("1920: nothing sticks out", await wide(p), 0); await foto(p, "soal");
    await click(p, ".ktp18__list button", { hasText: "NIM Ganjil" }); expect("the third one opens", await txt(p, ".ktp18__edh h3"), "Soal 3");
    await kolom(p, "Soal").fill("Soal yang baru ditulis"); expect("said: not saved", await until(async () => (await txt(p, ".savebar"))?.includes("belum disimpan"), true), true);
    await tekan(p, "Tambah Bagian"); await p.locator(".ktp18__parts textarea").last().fill("Bagian baru");
    await click(p, ".ktp18__key .seg button", { hasText: "Tulis" }); await kolom(p, "Kunci Jawaban").fill("- satu\n- dua"); await click(p, ".ktp18__key .seg button", { hasText: "Pratinjau" }); expect("the key as it will look", await p.locator(".ktp18__key ul li").count(), 2);
    await click(p, ".ktp18-hal > .tabs [role=tab]", { hasText: "Pengaturan TP" }); expect("K1: another tab asks", await until(async () => /belum disimpan/i.test((await dlgTeks(p)) ?? ""), true), true); await click(p, "dialog.dlg[open] .dlg__left");
    expect("staying keeps it", [await tabKini(p), await kolom(p, "Soal").inputValue()], ["Buat Soal TP", "Soal yang baru ditulis"]);
    await click(p, ".modpick button", { hasText: "MQTT" }); expect("another module asks too", await until(() => n(p, "dialog.dlg[open]"), 1), 1); await click(p, "dialog.dlg[open] .dlg__left");
    await click(p, ".ktp18__sub [role=tab]", { hasText: "Soal Akhir" }); expect("the final set shows the draft, the bar stays", [(await isi(p)).includes("Soal yang baru ditulis"), await n(p, ".savebar")], [true, 1]); await click(p, ".ktp18__sub [role=tab]", { hasText: "Editor" });
    await click(p, ".savebar .btn--primary"); expect("Modul 2's window has been open: asked first", await until(async () => (await dlgTeks(p))?.includes("Jendela TP sudah dibuka"), true), true); await dlg(p, "Batal"); expect("no: nothing saved", versi(2), "");
    await click(p, ".savebar .btn--primary"); await dlg(p, "Tetap Ubah"); expect("saved", [await toast(p, "Soal TP tersimpan."), versi(2) !== "", await until(() => n(p, ".savebar"), 0)], ["Soal TP tersimpan.", true, 0]);
    expect("as written", sql(`select varian->0->'soal'->2->'id'->>'teks' from tp_paket where modul=2`), "Soal yang baru ditulis");
    await click(p, ".ktp18__list button", { hasText: "NIM Genap" }); await kolom(p, "Soal").fill(""); await click(p, ".ktp18__list button", { hasText: "Semua" }); await click(p, ".savebar .btn--primary");
    expect("an empty one: said, and opened", [await toast(p, "Soal nomor 2 (Bahasa Indonesia) masih kosong."), await txt(p, ".ktp18__edh h3")], ["Soal nomor 2 (Bahasa Indonesia) masih kosong.", "Soal 2"]);
    await click(p, ".savebar .btn", { hasText: "Batalkan" }); expect("dropped", await until(() => n(p, ".savebar"), 0), 0);
    await tekan(p, "Kembalikan ke Bawaan"); await dlg(p, "Kembalikan ke Bawaan"); expect("back to the default", [await toast(p, "Soal kembali ke bawaan."), versi(2), await until(async () => (await isi(p)).includes("Masih soal bawaan"), true)], ["Soal kembali ke bawaan.", "", true]); await close();
    const q = await buka("soal", { w: 390, h: 844, theme: "light", q: "&modul=3" }); expect("390", await wide(q.p), 0); await foto(q.p, "soal-hp"); await q.close();
  },

  /** Pictures: kept while I type, numbered as they are, refused when too big. */
  async gambar() {
    fresh(); clock("12:30"); const { p, close } = await buka("soal", { q: "&modul=4" }); await until(() => n(p, ".ktp18__list button"), 10);
    await click(p, ".ktp18__key .seg button", { hasText: "Tulis" }); const kunci = kolom(p, "Kunci Jawaban"); await kunci.fill("Jawaban");
    const pilih = (name) => p.locator(".ktp18__key input[type=file]").setInputFiles({ name, mimeType: "image/png", buffer: PNG });
    await pilih("satu.png"); expect("K2: kept, and placed in the key", [await until(() => p.locator(".ktp18__imgs img").count(), 1), await kunci.inputValue()], [1, "Jawaban\n[[gambar 1]]"]);
    await pilih("dua.png"); await until(() => p.locator(".ktp18__imgs img").count(), 2); await kunci.fill("[[gambar 1]]\nlalu\n[[gambar 2]]");
    await click(p, ".ktp18__imgs button"); expect("K3: the first goes, the second becomes the first", [await until(() => p.locator(".ktp18__imgs img").count(), 1), await kunci.inputValue()], [1, "\nlalu\n[[gambar 1]]"]);
    await p.locator(".ktp18__key input[type=file]").setInputFiles({ name: "besar.png", mimeType: "image/png", buffer: Buffer.alloc(4 * 1024 * 1024 + 9) }); expect("too big: said", await toast(p, "Gambar terlalu besar. Pilih yang di bawah 4 MB."), "Gambar terlalu besar. Pilih yang di bawah 4 MB.");
    await foto(p, "gambar"); await click(p, ".savebar .btn--primary"); await until(() => n(p, "dialog.dlg[open]"), 1, 1500) && (await dlg(p, "Tetap Ubah")); expect("saved with it", [await toast(p, "Soal TP tersimpan."), sql(`select jsonb_array_length(varian->0->'soal'->0->'gambar') from tp_paket where modul=4`)], ["Soal TP tersimpan.", "1"]); await close();
  },

  /** Two people in one bank. */
  async bentrok() {
    fresh(); clock("12:30"); const { p, close } = await buka("soal", { q: "&modul=4" }); await until(() => n(p, ".ktp18__list button"), 10);
    const lain = async (nama) => { const d = (await get(p, "paket?modul=4")).paket; return post(p, "paket", { modul: 4, versi: d.versi, pilih: d.pilih, petunjuk: d.petunjuk, varian: [{ ...d.varian[0], nama }, ...d.varian.slice(1)] }); };
    await kolom(p, "Soal").fill("Punyaku"); const v0 = (await lain("Punya teman")).versi, lebih = () => Number(versi(4)) - v0; const simpan = async () => { await click(p, ".savebar .btn--primary"); if (await until(async () => (await dlgTeks(p))?.includes("Jendela TP sudah dibuka"), true, 1200)) await dlg(p, "Tetap Ubah"); };
    await simpan(); expect("somebody was first: said", await until(async () => (await dlgTeks(p))?.includes("baru diubah orang lain"), true), true); await foto(p, "bentrok", false);
    await dlg(p, "Simpan Punyaku"); expect("mine over theirs", [await toast(p, "Soal TP tersimpan."), lebih()], ["Soal TP tersimpan.", 1]);
    await kolom(p, "Soal").fill("Punyaku lagi"); await lain("Punya teman 2"); await simpan(); await until(() => n(p, "dialog.dlg[open]"), 1); await dlg(p, "Muat Versi Terbaru");
    expect("or theirs", [await until(() => kolom(p, "Nama Varian").inputValue(), "Punya teman 2"), await n(p, ".savebar")], ["Punya teman 2", 0]);
    await tekan(p, "Kembalikan ke Bawaan"); await lain("Punya teman 3"); await sleep(1500); await dlg(p, "Kembalikan ke Bawaan"); expect("K5: the reset does not drop what I have not seen", [await until(async () => (await dlgTeks(p))?.includes("baru diubah orang lain"), true), lebih()], [true, 3]); await close();
  },

  /** The review's findings: slow pictures, heavy pictures, the banner's way past the questions, a reset of a set already read. */
  async ulasan() {
    fresh(); clock("12:30"); const lambat = (p) => p.addInitScript(() => { const asli = window.createImageBitmap; window.createImageBitmap = (...x) => new Promise((r) => setTimeout(r, window.__lambat ?? 0)).then(() => asli(...x)); });
    const { p, close } = await buka("soal", { q: "&modul=4", before: lambat }); await until(() => n(p, ".ktp18__list button"), 10); const simpanMau = async () => { await click(p, ".savebar .btn--primary"); if (await until(async () => (await dlgTeks(p))?.includes("Jendela TP sudah dibuka"), true, 1200)) await dlg(p, "Tetap Ubah"); };
    const berkas = (buffer, mimeType = "image/png") => p.locator(".ktp18__key input[type=file]").setInputFiles({ name: "x", mimeType, buffer });
    await kolom(p, "Soal").fill("Ditulis lalu disimpan"); await p.evaluate(() => { window.__lambat = 4000; }); await berkas(PNG); await simpanMau(); await until(() => n(p, ".savebar"), 0, 2500);
    expect("I2: a picture that lands after the save keeps what was saved", [await until(() => p.locator(".ktp18__imgs img").count(), 1, 8000), await kolom(p, "Soal").inputValue(), await n(p, ".gbanner--warn")], [1, "Ditulis lalu disimpan", 0]);
    await p.evaluate(() => { window.__lambat = 0; }); await click(p, ".ktp18__imgs button");
    const berat = Buffer.from((await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 1200; c.height = 3000; const g = c.getContext("2d"), d = g.createImageData(1200, 3000); for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : (Math.random() * 256) | 0; g.putImageData(d, 0, 0); return c.toDataURL("image/jpeg", 0.6); })).split(",")[1], "base64");
    expect("under the stated 4 MB", berat.length < 4 * 1024 * 1024, true); await berkas(berat, "image/jpeg"); await until(() => p.locator(".ktp18__imgs img").count(), 1, 8000); expect("I4: a heavy picture is made to fit", (await p.locator(".ktp18__imgs img").getAttribute("src")).length < 900_000, true); await simpanMau(); expect("and saves", await toast(p, "Soal TP tersimpan."), "Soal TP tersimpan."); await close();

    const q = await buka("soal", { q: "&modul=2" }); await until(() => n(q.p, ".ktp18__list button"), 10); await kolom(q.p, "Soal").fill("Punyaku"); const d = (await get(q.p, "paket?modul=2")).paket; await post(q.p, "paket", { modul: 2, versi: d.versi, pilih: d.pilih, petunjuk: d.petunjuk, varian: [{ ...d.varian[0], nama: "Teman" }, ...d.varian.slice(1)] });
    const lewatBanner = async () => { await click(q.p, ".gbanner--warn .btn", { hasText: "Muat" }); await dlg(q.p, "Simpan Punyaku"); }; expect("the banner comes by itself", await until(() => n(q.p, ".gbanner--warn"), 1, 70000), 1);
    await lewatBanner(); expect("I3: over theirs from the banner still asks about a set already read", await until(async () => (await dlgTeks(q.p))?.includes("Jendela TP sudah dibuka"), true), true); await dlg(q.p, "Batal");
    await kolom(q.p, "Soal").fill(""); await lewatBanner(); expect("I3: and says which question is empty", await toast(q.p, "Soal nomor 1 (Bahasa Indonesia) masih kosong."), "Soal nomor 1 (Bahasa Indonesia) masih kosong.");
    await click(q.p, ".savebar .btn", { hasText: "Batalkan" }); await tekan(q.p, "Kembalikan ke Bawaan"); expect("I5: the reset says it too", await until(async () => /sudah melihat soal ini/.test((await dlgTeks(q.p)) ?? ""), true), true); await q.close();

    const r = await buka("pengumuman", { q: "&modul=1&tpl=buka" }); const judul = () => kolom(r.p, "Judul (Reguler)"); await until(async () => (await judul().inputValue()).includes("Modul 1"), true); await judul().fill("TP Modul 1 sudah dibuka!"); await kolom(r.p, "Modul").selectOption({ label: "Modul 4" });
    expect("M1: a template with my words does not follow to another module unasked", await until(async () => (await dlgTeks(r.p))?.includes("Ganti tulisanmu"), true), true); await click(r.p, "dialog.dlg[open] .dlg__left"); expect("no: still module 1", [await kolom(r.p, "Modul").inputValue(), await judul().inputValue()], ["1", "TP Modul 1 sudah dibuka!"]);
    await kolom(r.p, "Modul").selectOption({ label: "Modul 4" }); await click(r.p, "dialog.dlg[open] .btn--primary, dialog.dlg[open] .btn--danger"); expect("yes: all of it is module 4's", [await kolom(r.p, "Modul").inputValue(), (await judul().inputValue()).includes("Modul 4")], ["4", true]); await r.close();
  },

  /** The final set: variants, picks, a new draw, the PDFs. */
  async akhir() {
    fresh(); clock("12:30"); const { p, close } = await buka("soal", { q: "&modul=4" }); await until(() => n(p, ".ktp18__list button"), 10); const awal = await n(p, ".ktp18__var [aria-pressed]");
    await tekan(p, "Tambah Varian"); expect("a copy, opened", [(await n(p, ".ktp18__var [aria-pressed]")) - awal, await kolom(p, "Nama Varian").inputValue()], [1, ""]); await kolom(p, "Nama Varian").fill("Uji");
    await kolom(p, "Soal").fill("Hanya di varian baru"); await click(p, ".ktp18__sub [role=tab]", { hasText: "Soal Akhir" });
    const pilihan = () => p.locator(".ktp18__final li").first().locator(".ktp18__pick button"); expect("number 1 may come from each", await pilihan().count(), awal + 1); await pilihan().last().click();
    expect("picked by hand", await until(async () => (await isi(p)).includes("Hanya di varian baru"), true), true); expect("1920: nothing sticks out", await wide(p), 0); await foto(p, "akhir");
    await click(p, ".savebar .btn--primary"); if (await until(async () => (await dlgTeks(p))?.includes("Jendela TP sudah dibuka"), true, 1200)) await dlg(p, "Tetap Ubah"); expect("saved with the pick", [await toast(p, "Soal TP tersimpan."), sql("select pilih->>0 from tp_paket where modul=4")], ["Soal TP tersimpan.", String(awal)]);
    await until(() => n(p, ".savebar"), 0); const vs = Number(versi(4)); await tekan(p, "Acak Ulang"); if (await until(async () => (await dlgTeks(p))?.includes("Jendela TP sudah dibuka"), true, 1200)) await dlg(p, "Tetap Ubah"); expect("drawn again, saved at once", [await toast(p, "Soal akhir diacak ulang."), await until(() => Number(versi(4)) - vs, 1)], ["Soal akhir diacak ulang.", 1]);
    for (const [t, x] of [["Unduh PDF Soal", /soal|TP/i], ["Unduh PDF Kunci", /kunci/i]]) { const [d] = await Promise.all([p.waitForEvent("download", { timeout: 20000 }), tekan(p, t)]); expect(t, x.test(d.suggestedFilename()) && d.suggestedFilename().endsWith(".pdf"), true); }
    await tekan(p, "Pratinjau"); expect("the preview is the file", await until(() => n(p, "dialog.dlg[open] canvas"), undefined, 15000) > 0, true); await foto(p, "pratinjau", false); await p.keyboard.press("Escape");
    await click(p, ".ktp18__sub [role=tab]", { hasText: "Editor" }); await click(p, ".ktp18__var [aria-pressed]", { hasText: "Uji" }); await tekan(p, "Hapus Varian"); await dlg(p, "Hapus"); expect("the variant goes", await until(() => n(p, ".ktp18__var [aria-pressed]"), awal), awal); await close();
  },

  /** Who counts, the default window, the cross-check. */
  async pengaturan() {
    fresh(); clock("12:30"); const { p, close } = await buka("pengaturan");
    expect("what waits, with the way there", [/TP Modul 3 belum dinilai/.test(await isi(p)), await p.locator("main a", { hasText: "Buka Nilai TP" }).first().getAttribute("href")], [true, "/grading?modul=3"]);
    expect("three numbers", (await all(p, ".ktp18-peserta .figs dd")).length, 3); expect("1920: filled, nothing sticks out", await wide(p), 0); await foto(p, "pengaturan");
    await kolom(p, "NIM").fill("999100009999"); await kartu(p, "Peserta TP").getByRole("button", { name: "Kecualikan" }).click(); expect("a stranger: said", await toast(p, "Gagal: NIM itu tidak terdaftar sebagai Praktikan semester ini"), "Gagal: NIM itu tidak terdaftar sebagai Praktikan semester ini");
    await kolom(p, "NIM").fill(ALDI); await kolom(p, "Alasan (opsional)").fill("Mundur"); await kartu(p, "Peserta TP").getByRole("button", { name: "Kecualikan" }).click();
    expect("left out, by whom and why", [await toast(p, "Praktikan dikecualikan dari TP."), await until(async () => /Aldi Sampel.*999100000061.*Mundur.*RKO/.test(await isiKartu(p, "Peserta TP")), true)], ["Praktikan dikecualikan dari TP.", true]);
    await kartu(p, "Peserta TP").getByRole("button", { name: /Ikutkan Lagi/ }).click(); expect("counted again", await toast(p, "Praktikan dihitung lagi di TP."), "Praktikan dihitung lagi di TP.");
    await tekan(p, "Ubah Jendela Bawaan"); await until(() => n(p, "dialog.dlg[open]"), 1); await kolom(p, "Hari buka").selectOption({ label: "Kamis" }); await kolom(p, "Jam tutup").fill("20:30"); await dlg(p, "Simpan");
    expect("the default window", [await toast(p, "Jendela bawaan disimpan."), await until(async () => (await isiKartu(p, "Jendela bawaan")).includes("Kamis 18:00 sampai Sabtu 20:30"), true)], ["Jendela bawaan disimpan.", true]);
    expect("no SeeLabs pull yet: said", (await isiKartu(p, "Silang Data")).includes("Belum ada tarikan KLP dari SeeLabs"), true); await close();
    const q = await buka("pengaturan", { w: 390, h: 844, theme: "light" }); expect("390", await wide(q.p), 0); await foto(q.p, "pengaturan-hp"); await q.close();
  },

  /** Extensions: one, everybody, and those that ended. */
  async panjang() {
    fresh(); clock("12:30"); sql(`delete from tp_perpanjang; insert into tp_perpanjang (semester,modul,nim,sampai,alasan,oleh) values ('2026-ganjil',3,'${ALDI}','2026-12-02T11:00:00Z','Sakit','999000000001'),('2026-ganjil',2,'${ALDI}','2026-11-20T11:00:00Z',null,'999000000001')`);
    const { p, close } = await buka("pengaturan"); const K = "Perpanjangan TP";
    expect("the running one, and one that ended", [/Aldi Sampel.*Sakit.*Modul 3/.test(await isiKartu(p, K)), (await isiKartu(p, K)).includes("Sudah Lewat (1)")], [true, true]);
    await kartu(p, K).getByRole("button", { name: /^Ubah/ }).click(); expect("its own dialog", await until(async () => (await dlgTeks(p))?.includes("Perpanjangan TP untuk Aldi Sampel"), true), true); await p.keyboard.press("Escape");
    await kartu(p, K).getByRole("button", { name: /^Hapus/ }).click(); expect("asked first", await until(async () => (await dlgTeks(p))?.includes("Hapus perpanjangan Aldi Sampel?"), true), true); await dlg(p, "Hapus"); expect("gone", [await toast(p, "Perpanjangan dihapus."), sql("select count(*) from tp_perpanjang")], ["Perpanjangan dihapus.", "1"]);
    await tekan(p, "Buka untuk Semua"); await click(p, "dialog.dlg[open] .seg button", { hasText: "Modul 3" }); await dlg(p, "Simpan"); const semua = Number(sql("select count(*) from tp_perpanjang where modul=3"));
    expect("everybody on the module", [semua > 50, await toast(p, `Perpanjangan diberikan ke ${semua} Praktikan.`)], [true, `Perpanjangan diberikan ke ${semua} Praktikan.`]);
    expect("K9: tomorrow is the lab's tomorrow", sql("select to_char(max(sampai) at time zone 'Asia/Jakarta','YYYY-MM-DD') from tp_perpanjang where modul=3"), "2026-12-02");
    expect("five rows, the rest on request", [await until(() => kartu(p, K).locator(".ktp18__rows").first().locator("li").count(), 5), (await isiKartu(p, K)).includes(`dari ${semua}`)], [5, true]); await foto(p, "panjang"); await close();
  },

  /** A notice: from a template, my own words, now or later, taken back. */
  async kabar() {
    fresh(); clock("12:30"); const { p, close } = await buka("pengumuman", { q: "&modul=4&tpl=ingat" }); const judul = () => kolom(p, "Judul (Reguler)"), isian = () => kolom(p, "Isi, Bahasa Indonesia (Reguler)");
    expect("the link's template", [await until(() => judul().inputValue(), "Jangan lupa TP Modul 4"), await txt(p, "main .seg [aria-pressed=true]")], ["Jangan lupa TP Modul 4", "Ingatkan yang Belum"]);
    await click(p, "main .seg button", { hasText: "Tulis Sendiri" }); await judul().fill("Ruang pindah"); await isian().fill("Praktikum di P314 minggu ini."); await kolom(p, "Modul").selectOption({ label: "Modul 2" });
    expect("K4: a module keeps my words", [await judul().inputValue(), await isian().inputValue()], ["Ruang pindah", "Praktikum di P314 minggu ini."]);
    await click(p, "main .seg button", { hasText: "TP Ditutup" }); expect("K4: a template asks first", await until(async () => (await dlgTeks(p))?.includes("Ganti tulisanmu"), true), true); await click(p, "dialog.dlg[open] .dlg__left"); expect("no: mine stays", await judul().inputValue(), "Ruang pindah");
    expect("both classes see it so", (await all(p, ".ktp18__note")).map((x) => x.includes("Ruang pindah")), [true, true]); expect("1920: nothing sticks out", await wide(p), 0); await foto(p, "kabar");
    await click(p, ".ktp18-hal > .tabs [role=tab]", { hasText: "Pengaturan TP" }); await click(p, ".ktp18-hal > .tabs [role=tab]", { hasText: "Pengumuman" }); expect("K1: another tab and back: still there", await until(() => judul().inputValue(), "Ruang pindah"), "Ruang pindah");
    await click(p, "main .btn--primary", { hasText: "Umumkan" }); expect("up now", [await toast(p, "Pengumuman tampil di IRIS sekarang."), await until(async () => /Ruang pindah.*Modul 2.*RKO/.test(await isiKartu(p, "Sudah Diumumkan")), true), await judul().inputValue()], ["Pengumuman tampil di IRIS sekarang.", true, ""]);
    await click(p, "main .seg button", { hasText: "TP Dibuka" }); await click(p, "main .seg button", { hasText: "Jadwalkan" }); await click(p, "main .btn--primary", { hasText: "Jadwalkan" }); expect("or planned", await until(async () => /Dijadwalkan, tampil mulai/.test(await isiKartu(p, "Sudah Diumumkan")), true), true);
    await kartu(p, "Sudah Diumumkan").getByRole("button", { name: /^Hapus.*Ruang pindah/ }).click(); await dlg(p, "Hapus"); expect("taken back", [await toast(p, "Pengumuman dihapus."), await until(async () => (await isiKartu(p, "Sudah Diumumkan")).includes("Ruang pindah"), false)], ["Pengumuman dihapus.", false]); await close();
    const q = await buka("pengumuman", { w: 390, h: 844, theme: "light" }); expect("390", await wide(q.p), 0); await foto(q.p, "kabar-hp"); await q.close();
  },

  /** The automatic ones, and the reminder where the Praktikan reads it. */
  async oto() {
    fresh(); clock("12:30"); const { p, close } = await buka("pengumuman"); const o = kartu(p, "Otomatis"); expect("both off", await o.locator("input[role=switch]:checked").count(), 0);
    await o.getByRole("switch", { name: /Sebelum ditutup/ }).click(); await toast(p, "Pengumuman otomatis disimpan."); await kolom(p, "Berapa jam sebelumnya").selectOption("6"); expect("six hours", await until(() => sql("select nilai->>'jam' from pengaturan where kunci='tp_kabar_oto'"), "6"), "6"); await close();
    sql(`update pengaturan set nilai=jsonb_set(nilai,'{modul,4}','{"buka":"2026-11-30T18:00:00+07:00","tutup":"2026-12-01T18:00:00+07:00"}') where kunci='tp_jendela'; delete from tp_unggah where modul=4; delete from tp_kiriman where modul=4`);
    const q = await start("praktikanLihat", "/dashboard", {}); const ada = async () => (await get(q.p, "saya")).kabar?.some((k) => k.id === "ingat-4");
    clock("12:30"); expect("five and a half hours ahead: told", await ada(), true); clock("11:30"); expect("six and a half: not yet", await ada(), false); await q.close();
  },

  /** An Asisten without the rights. */
  async baca() {
    fresh(); clock("12:30"); let { p, close } = await buka("soal", { role: "adsHadir" });
    expect("no Buat Soal TP: Pengaturan opens", [await tabKini(p), await n(p, ".ktp18-hal > .tabs [role=tab]")], ["Pengaturan TP", 2]); expect("nothing to press but the ways out", (await all(p, ".ktp18-panel .btn")).filter((x) => !/Buka|Lihat/.test(x)), []); await foto(p, "baca");
    await click(p, ".ktp18-hal > .tabs [role=tab]", { hasText: "Pengumuman" }); expect("who writes them", [await until(async () => (await isi(p)).includes("Pengumuman ditulis oleh pemegang hak TP"), true), await n(p, "main textarea"), await p.locator("main input[role=switch]:enabled").count()], [true, 0, 0]); await close();
  },

  /** A failed load says so and can be tried again (K6). */
  async galat() {
    fresh(); clock("12:30");
    for (const [tab, api] of [["soal", "paket*"], ["pengaturan", "pengaturan"], ["pengumuman", "kabar"]]) {
      const { p, close } = await buka(tab, { before: (p) => palsu(p, `**/api/tp/${api}`, null) }); expect(`${tab}: said`, await until(() => p.locator(".ktp18-panel").getByRole("button", { name: "Coba Lagi" }).count(), 1), 1);
      await p.unrouteAll({ behavior: "ignoreErrors" }); await tekan(p, "Coba Lagi"); expect(`${tab}: there`, await until(() => n(p, ".ktp18-panel .sv"), 0), 0); await close();
    }
  },
});
