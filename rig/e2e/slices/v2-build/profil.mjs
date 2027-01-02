// Phase 2, page 12b: Profil Lab (/lab-profile), docs/superpowers/plans/2026-12-23-v2-phase2-profil.md.
//   cd rig/e2e && RIG_INSTANCE=1 RIG_DIST=… node slices/v2-build/profil.mjs [scenario…]
import { all, click, clock, dlg, expect, fresh, n, run, sleep, sql, start, toast, txt, until, wide } from "./kit.mjs";

const SHOT = "../../.rig/shots/audit/v2-build/";
const foto = (p, nama, fullPage = true) => p.screenshot({ path: `${SHOT}profil-${nama}.png`, fullPage });
const kirim = (p, aksi, body) => p.evaluate(([a, b]) => fetch(`/api/profil/${a}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ http: r.status, ...(await r.json()) })), [aksi, body]);
const baca = (p) => p.evaluate(() => fetch(`/api/profil/baca?v=${Date.now()}`).then((r) => r.json()));
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const png = (name) => ({ name, mimeType: "image/png", buffer: PNG });
/** Two addresses the server accepts, without uploading (22 id characters). */
const alamat = (x) => ({ besar: `/f/${x.padEnd(22, "A")}/x.webp`, kecil: `/f/${x.padEnd(22, "B")}/x.webp` });
const T3 = (x) => ({ id: x, en: `${x} en` });
const div = (k, kolom) => sql(`select ${kolom} from profil_divisi where divisi='${k}'`);
const buka = (tab, o = {}) => start("admin", `/lab-profile?tab=${tab}`, { wait: ".prof-form", ...o });
const kolom = (p, label) => p.getByLabel(label, { exact: true });
const bahasa = (p, label, b) => p.locator(".prof-tri", { hasText: label }).locator(".seg button", { hasText: b }).click();
const isi3 = async (p, label, x) => { for (const [b, v] of [["ID", x], ["EN", `${x} en`]]) { await bahasa(p, label, b); await kolom(p, label).fill(v); } };
const simpan = (p) => click(p, ".savebar .btn--primary");
const bar = (p, mau) => until(() => n(p, ".savebar"), mau);
const daftar = (p) => all(p, ".prof-daftar button b");
const petak = (p) => p.$$eval(".prof-foto img", (x) => x.map((e) => e.getAttribute("src")));

await run({
  /** The server's own rules. */
  async aturan() {
    fresh(); clock("12:30"); const { p, close } = await start("admin", "/privacy");
    const a = (await baca(p)).acara[0]; const f = ({ id, besar, kecil, alt }) => ({ id, besar, kecil, alt });
    const isi = { id: a.id, jenis: a.jenis, judul: a.judul, tempat: a.tempat, ringkasan: a.ringkasan, tanggal: a.tanggal, sampul: 0 };
    const kenal = a.foto.map((x) => x.id);
    // a colleague adds a photo; my save, which never saw it, must not delete it
    await kirim(p, "acara-simpan", { ...isi, foto: [...a.foto.map(f), { ...alamat("rekan"), alt: null }] });
    expect("saved without the first photo", (await kirim(p, "acara-simpan", { ...isi, kenal, foto: a.foto.slice(1).map(f) })).ok, true);
    const kini = (await baca(p)).acara.find((x) => x.id === a.id);
    expect("mine is gone, the colleague's stays, last", [kini.foto.length, kini.foto.some((x) => x.id === a.foto[0].id), kini.foto.at(-1).besar], [a.foto.length, false, alamat("rekan").besar]);
    expect("without the list, as before: what is left out is removed", [(await kirim(p, "acara-simpan", { ...isi, foto: a.foto.slice(1).map(f) })).ok, (await baca(p)).acara.find((x) => x.id === a.id).foto.length], [true, a.foto.length - 1]);
    expect("a list that is no list is refused", (await kirim(p, "acara-simpan", { ...isi, kenal: "1", foto: a.foto.slice(1).map(f) })).kode, "format_salah");
    // a former Inti member has no division
    sql("update asisten set status='alumni', divisi=null, tampil_profil=false where kode='SSK'"); sql("update jabatan_pemegang set selesai=now() where kategori='sekretaris'");
    expect("hidden until chosen", (await baca(p)).inti.some((o) => o.kode === "SSK"), false);
    await kirim(p, "tampil-asisten", { kode: "SSK", tampil: true });
    const s = (await baca(p)).inti.find((o) => o.kode === "SSK"); expect("then shown with the Inti", [s?.nama, s?.nonaktif, s?.peran], ["Salsa Sekretaris", true, "anggota"]);
    await close();
  },

  /** Divisi: the texts in three languages, the photo, the members. */
  async divisi() {
    fresh(); clock("12:30"); const { p, close } = await buka("divisi"); await wide(p, "profil divisi"); await foto(p, "divisi");
    expect("the Inti and six divisions", await daftar(p), ["Inti", "ASO", "ARD", "ADS", "ADC", "AER", "ARM"]);
    expect("nothing to save", await n(p, ".savebar"), 0);
    await bahasa(p, "Satu Baris", "EN"); await kolom(p, "Satu Baris").fill(""); expect("the empty language is marked", await all(p, ".prof-tri [data-kosong]"), ["EN kosong"]);
    await bahasa(p, "Satu Baris", "ID"); await kolom(p, "Satu Baris").fill("  Mengajar dan menguji  "); await simpan(p); await sleep(200);
    expect("refused, named, and its tab opens", [await txt(p, ".fld__error"), await txt(p, ".prof-tri [aria-pressed=true]"), await p.evaluate(() => document.activeElement?.getAttribute("aria-invalid"))], ["Isi Satu Baris versi EN dulu sebelum menyimpan.", "EN kosong", "true"]);
    await kolom(p, "Satu Baris").fill("Teaching and testing"); await foto(p, "divisi-ubah"); await simpan(p);
    expect("saved, trimmed, the bar goes", [await bar(p, 0), div("ASO", "(baris->>'id')||'|'||(baris->>'en')")], [0, "Mengajar dan menguji|Teaching and testing"]);
    // leaving with typed text asks
    await bahasa(p, "Deskripsi", "ID"); await kolom(p, "Deskripsi").fill("Teks baru"); await click(p, ".prof-daftar button", { hasText: "ARD" }); expect("another division asks", await until(() => n(p, "dialog[open]"), 1), 1);
    await dlg(p, "Tetap di Sini"); expect("and stays", [await kolom(p, "Deskripsi").inputValue(), await txt(p, ".prof-daftar [aria-pressed=true] b")], ["Teks baru", "ASO"]);
    await click(p, "[role=tab]", { hasText: "Acara" }); await until(() => n(p, "dialog[open]"), 1); await dlg(p, "Tetap di Sini"); expect("another tab asks too", await txt(p, "[role=tab][aria-selected=true]"), "Divisi");
    await click(p, ".prof-daftar button", { hasText: "ARD" }); await dlg(p, "Simpan dan Pindah");
    expect("saved, then there", [await until(() => txt(p, ".prof-daftar [aria-pressed=true] b"), "ARD"), div("ASO", "deskripsi->>'id'")], ["ARD", "Teks baru"]);
    // the photo is a draft like the texts
    const lama = div("ARD", "foto_url"); await p.locator(".prof-gambar input[type=file]").setInputFiles(png("baru.png")); expect("a new photo waits for Simpan", [await bar(p, 1), div("ARD", "foto_url")], [1, lama]);
    await simpan(p); await bar(p, 0); expect("then it is the division's", [div("ARD", "foto_url") !== lama, div("ARD", "foto_url").startsWith("/f/")], [true, true]);
    await p.locator(".prof-gambar input[type=file]").setInputFiles({ name: "catatan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1") }); expect("a wrong file is named", await toast(p, "catatan.pdf: Pilih berkas PNG, JPG atau WebP."), "catatan.pdf: Pilih berkas PNG, JPG atau WebP.");
    // members: at once, and a deletion asks
    const kar = '.prof-orang li[data-kode="KAR"]'; await p.locator(`${kar} input[type=file]`).setInputFiles(png("kar.png"));
    expect("a member's photo saves at once", [await toast(p, "Foto Raka Kepala ARD tersimpan."), sql("select foto_url like '/f/%' from asisten where kode='KAR'")], ["Foto Raka Kepala ARD tersimpan.", "t"]);
    await click(p, `${kar} .icon-btn`); expect("deleting asks", await until(() => n(p, "dialog[open]"), 1), 1); await dlg(p, "Batal"); expect("no: it stays", sql("select foto_url is null from asisten where kode='KAR'"), "f");
    await click(p, `${kar} .icon-btn`); await dlg(p, "Hapus Foto"); expect("yes: gone", [await toast(p, "Foto Raka Kepala ARD dihapus."), sql("select foto_url is null from asisten where kode='KAR'")], ["Foto Raka Kepala ARD dihapus.", "t"]);
    await close();
    // inactive people, a former Inti among them
    sql("update asisten set status='alumni', divisi=null, tampil_profil=false where kode='SSK'"); sql("update jabatan_pemegang set selesai=now() where kategori='sekretaris'"); sql("update asisten set status='nonaktif' where kode='EAR'");
    const b = await buka("divisi"); await click(b.p, ".prof-daftar button", { hasText: "ARD" }); expect("ARD's inactive", await until(async () => (await all(b.p, ".prof-nonaktif li b")).join(), "Eko Anggota ARD"), "Eko Anggota ARD");
    await click(b.p, ".prof-daftar button", { hasText: "Inti" }); expect("the former Inti under Inti", await until(async () => (await all(b.p, ".prof-nonaktif li b")).join(), "Salsa Sekretaris"), "Salsa Sekretaris");
    await click(b.p, ".prof-nonaktif .switch"); expect("shown, and among the people above", [await toast(b.p, "Salsa Sekretaris tampil di Profil Lab"), await until(() => n(b.p, '.prof-orang li[data-kode="SSK"]'), 1)], ["Salsa Sekretaris tampil di Profil Lab", 1]);
    await foto(b.p, "nonaktif"); await b.close();
  },

  /** A colleague saves the same division while I type: both are kept. */
  async rekan() {
    fresh(); clock("12:30"); const { p, close } = await buka("divisi");
    const d = (await baca(p)).divisi.find((x) => x.kode === "ASO"); await kolom(p, "Satu Baris").fill("Punyaku");
    await kirim(p, "divisi-simpan", { divisi: "ASO", baris: d.baris, deskripsi: { ...d.deskripsi, id: "Punya rekan" } });
    expect("their text arrives, mine stays", [await until(() => kolom(p, "Deskripsi").inputValue(), "Punya rekan"), await kolom(p, "Satu Baris").inputValue()], ["Punya rekan", "Punyaku"]);
    await simpan(p); await bar(p, 0); expect("both saved", div("ASO", "(baris->>'id')||'|'||(deskripsi->>'id')"), "Punyaku|Punya rekan"); await close();
  },

  async bersama() {
    fresh(); clock("12:30"); const { p, close } = await buka("bersama"); await wide(p, "profil bersama"); await foto(p, "bersama");
    const awal = await daftar(p); expect("newest first", awal, [...awal].sort().reverse());
    await click(p, ".prof-tambah"); const usul = `${Number(awal[0].slice(0, 4)) + 1}/${Number(awal[0].slice(0, 4)) + 2}`; expect("the next year is offered", await kolom(p, "Kepengurusan").inputValue(), usul);
    await isi3(p, "Keterangan Foto", "Foto baru"); await simpan(p); expect("a photo is needed", await txt(p, ".fld__error"), "Pilih fotonya dulu.");
    await p.locator(".prof-gambar input[type=file]").setInputFiles(png("tim.png")); await until(() => n(p, ".prof-gambar img"), 1);
    await kolom(p, "Kepengurusan").fill("2026/2028"); await simpan(p); expect("two years in a row", await txt(p, ".fld__error"), "Tulis kepengurusan seperti 2026/2027.");
    await kolom(p, "Kepengurusan").fill(awal[0]); await simpan(p); expect("a year only once", await until(() => txt(p, ".fld__error"), "Kepengurusan itu sudah ada."), "Kepengurusan itu sudah ada."); await foto(p, "bersama-galat");
    await kolom(p, "Kepengurusan").fill(usul); await simpan(p); expect("saved, first in the list and open", [await until(async () => (await daftar(p))[0], usul), await until(() => txt(p, ".prof-daftar [aria-pressed=true] b"), usul), await bar(p, 0)], [usul, usul, 0]);
    await click(p, ".prof-hapus"); expect("deleting asks by name", await until(() => txt(p, "dialog[open] h2"), `Hapus foto bersama ${usul}?`), `Hapus foto bersama ${usul}?`); await dlg(p, "Hapus"); expect("gone", await until(async () => (await daftar(p)).join(), awal.join()), awal.join());
    await close();
  },

  async acara() {
    fresh(); clock("12:30"); const { p, close } = await buka("acara"); await wide(p, "profil acara"); await foto(p, "acara");
    const awal = await petak(p); expect("its photos, one cover", [awal.length > 2, await n(p, ".prof-foto [aria-pressed=true]")], [true, 1]);
    const kiri = (i) => p.locator(".prof-foto li").nth(i).getByRole("button", { name: "Geser ke kiri" }), kanan = (i) => p.locator(".prof-foto li").nth(i).getByRole("button", { name: "Geser ke kanan" });
    const sampul = () => p.$eval(".prof-foto li:has([aria-pressed=true]) img", (e) => e.getAttribute("src"));
    await kanan(0).click(); expect("one to the right, the cover goes along, the focus stays", [(await petak(p)).slice(0, 2), await sampul(), await p.evaluate(() => document.activeElement?.getAttribute("aria-label"))], [[awal[1], awal[0]], awal[0], "Geser ke kanan"]);
    await kiri(1).click(); expect("and back: nothing to save", [await petak(p), await bar(p, 0)], [awal, 0]);
    await p.locator(".prof-foto li").nth(2).dragTo(p.locator(".prof-foto li").nth(0)); expect("dragged to the front", (await petak(p))[0], awal[2]);
    await p.locator(".prof-foto li", { has: p.locator("[aria-pressed=true]") }).getByRole("button", { name: "Hapus Foto" }).click(); expect("the cover removed: the first takes over", await sampul(), awal[2]);
    await p.locator(".prof-album input[type=file]").setInputFiles([png("a.png"), { name: "b.heic", mimeType: "image/heic", buffer: Buffer.from("x") }, png("c.png")]);
    expect("two of three, the bad one named", [await toast(p, "b.heic: Pilih berkas PNG, JPG atau WebP."), await until(async () => (await petak(p)).length, awal.length + 1)], ["b.heic: Pilih berkas PNG, JPG atau WebP.", awal.length + 1]);
    await foto(p, "acara-ubah"); await simpan(p); await bar(p, 0); const a = (await baca(p)).acara.filter((x) => x.jenis === "workshop").at(-1);
    expect("saved in that order, with that cover", [a.foto.map((f) => f.kecil), a.foto.find((f) => f.id === a.sampulId).kecil], [await petak(p), awal[2]]);
    // another kind asks when something is typed; a new edition
    await bahasa(p, "Judul", "ID"); await kolom(p, "Judul").fill("Judul lain"); await click(p, ".prof-jenis button", { hasText: "ToT" }); await until(() => n(p, "dialog[open]"), 1); await dlg(p, "Buang Perubahan"); expect("discarded, there", [await until(() => txt(p, ".prof-jenis [aria-pressed=true]"), "ToT"), new URL(p.url()).search], ["ToT", "?tab=acara&jenis=tot"]);
    await click(p, ".prof-tambah"); await isi3(p, "Judul", "ToT Contoh"); await isi3(p, "Tempat", "P313"); await isi3(p, "Cerita Singkat", "Cerita"); await simpan(p); expect("the date is needed", await txt(p, ".fld__error"), "Pilih tanggalnya dulu.");
    await kolom(p, "Tanggal").fill("2026-11-20"); await simpan(p); expect("new edition saved and open", [await bar(p, 0), await until(() => txt(p, ".prof-daftar [aria-pressed=true] b"), "ToT Contoh"), sql("select tanggal from profil_acara where judul->>'en'='ToT Contoh en'")], [0, "ToT Contoh", "2026-11-20"]);
    await click(p, ".prof-hapus"); await dlg(p, "Hapus Edisi"); expect("deleted", await until(() => sql("select count(*) from profil_acara where judul->>'en'='ToT Contoh en'"), "0"), "0");
    sql("delete from profil_acara where jenis='prestasi'"); const k = await start("admin", "/lab-profile?tab=acara&jenis=prestasi", { wait: ":is(.sv, .errview)" }); expect("an empty kind says so", await txt(k.p, ":is(.sv, .errview) h2"), "Belum ada prestasi. Tambah yang pertama."); await k.p.locator(":is(.sv, .errview) .btn").click(); expect("and opens the form", await until(() => n(k.p, ".prof-form"), 1), 1); await k.close();
    await close();
  },

  /** A colleague deletes the edition I am typing in. */
  async hilang() {
    fresh(); clock("12:30"); const { p, close } = await buka("acara"); const id = (await baca(p)).acara.filter((x) => x.jenis === "workshop").at(-1).id;
    await kolom(p, "Judul").fill("Jangan hilang"); await kirim(p, "acara-hapus", { id }); expect("told, and my text stays", [await until(() => n(p, ".prof-form .gbanner"), 1), await kolom(p, "Judul").inputValue()], [1, "Jangan hilang"]);
    await simpan(p); expect("saved as a new edition", await until(() => sql("select count(*) from profil_acara where judul->>'id'='Jangan hilang'"), "1"), "1"); await bar(p, 0); await close();
  },

  /** The final review's timing cases (I1 to I4). */
  async unggah() {
    fresh(); clock("12:30"); const { p, close } = await buka("acara"); const awal = (await petak(p)).length;
    await p.route("**/api/profil/unggah*", async (r) => { await sleep(700); await r.continue(); });
    const naik = (...x) => p.locator(".prof-album input[type=file]").setInputFiles(x.map(png));
    await naik("a.png", "b.png", "c.png"); await click(p, ".prof-jenis button", { hasText: "ToT" });
    expect("leaving while photos upload asks (I1)", await until(() => n(p, "dialog[open]"), 1), 1);
    await dlg(p, "Simpan dan Pindah"); expect("half of them is never saved: told to wait, still here", [await toast(p, "Tunggu sampai fotonya selesai terunggah."), await txt(p, ".prof-jenis [aria-pressed=true]")], ["Tunggu sampai fotonya selesai terunggah.", "Workshop"]);
    expect("all three arrive", await until(async () => (await petak(p)).length, awal + 3, 9000), awal + 3);
    await simpan(p); await bar(p, 0); expect("and are saved", (await baca(p)).acara.filter((x) => x.jenis === "workshop").at(-1).foto.length, awal + 3); await close();
  },
  async lanjut() {
    fresh(); clock("12:30"); const { p, close } = await buka("acara"); await click(p, ".prof-tambah");
    await isi3(p, "Judul", "Edisi Cepat"); await isi3(p, "Tempat", "P313"); await isi3(p, "Cerita Singkat", "Cerita"); await kolom(p, "Tanggal").fill("2026-11-20");
    await p.locator(".prof-album input[type=file]").setInputFiles(png("a.png")); await until(async () => (await petak(p)).length, 1);
    await p.route("**/api/profil/baca*", async (r) => { await sleep(1800); await r.continue(); });
    await simpan(p); await until(() => sql("select count(*) from profil_acara where judul->>'en'='Edisi Cepat en'"), "1"); await sleep(300);
    await bahasa(p, "Tempat", "ID"); await kolom(p, "Tempat").fill("P313 lantai 3"); await simpan(p);
    await until(() => txt(p, ".prof-daftar [aria-pressed=true] b"), "Edisi Cepat", 9000); await sleep(2500);
    expect("typed on after the first save: kept, one edition, one photo (I2)", [await kolom(p, "Tempat").inputValue(), sql("select count(*), max(tempat->>'id') from profil_acara where judul->>'en'='Edisi Cepat en'"), sql("select count(*) from profil_acara_foto where acara_id=(select max(id) from profil_acara where judul->>'en'='Edisi Cepat en')")], ["P313 lantai 3", "1|P313 lantai 3", "1"]);
    await close();
  },
  async cepat() {
    fresh(); clock("12:30"); const { p, close } = await buka("divisi"); await p.route("**/api/profil/divisi-simpan", async (r) => { await sleep(1200); await r.continue(); });
    const buka2 = (i) => click(p, `.prof-daftar li:nth-child(${i}) button`), di = () => p.$$eval(".prof-daftar button", (x) => x.findIndex((e) => e.getAttribute("aria-pressed") === "true") + 1);
    let kali = 0; p.on("request", (r) => (kali += r.url().endsWith("/divisi-simpan") ? 1 : 0));
    await buka2(3); await bahasa(p, "Satu Baris", "ID"); await kolom(p, "Satu Baris").fill("Baris cepat"); await simpan(p); await buka2(4); await until(() => n(p, "dialog[open]"), 1);
    await dlg(p, "Simpan dan Pindah"); expect("the running save is waited for, not sent twice, then there (I3)", [await until(di, 4), kali, await n(p, "dialog[open]")], [4, 1, 0]);
    await bahasa(p, "Satu Baris", "ID"); await kolom(p, "Satu Baris").fill("Baris lain"); await simpan(p); await buka2(5); await until(() => n(p, "dialog[open]"), 1);
    expect("unanswered, the save lands: there, no question left", [await until(di, 5), await until(() => n(p, "dialog[open]"), 0)], [5, 0]);
    await bahasa(p, "Satu Baris", "ID"); await kolom(p, "Satu Baris").fill("Ketik lagi"); await sleep(1500); expect("and none comes back over the next typing", await n(p, "dialog[open]"), 0); await close();
  },
  async berkas() {
    fresh(); clock("12:30"); const { p, close } = await start("admin", "/privacy"); const a = (await baca(p)).acara[0];
    const isi = { jenis: a.jenis, judul: T3("Kembar"), tempat: a.tempat, ringkasan: a.ringkasan, tanggal: a.tanggal, sampul: 0 };
    const url = await p.evaluate(async () => { const c = document.createElement("canvas"); c.width = c.height = 4; const b = await new Promise((k) => c.toBlob(k, "image/png")); const r = await fetch("/api/profil/unggah?nama=uji-kembar.png", { method: "POST", headers: { "content-type": "image/png" }, body: b }); return r.json(); });
    const besar = url.url ?? url.besar; expect("a photo went up", typeof besar, "string"); const foto = [{ id: null, besar, kecil: besar, alt: null }];
    const satu = await kirim(p, "acara-simpan", { ...isi, foto }), dua = await kirim(p, "acara-simpan", { ...isi, foto });
    await kirim(p, "acara-simpan", { ...isi, id: satu.id, kenal: [], foto }); expect("sent again without its id: still one photo", sql(`select count(*) from profil_acara_foto where acara_id=${satu.id}`), "1");
    await kirim(p, "acara-hapus", { id: dua.id }); expect("the twin deleted: the photo of the one kept is still there (I4)", await p.evaluate((u) => fetch(u, { cache: "no-store" }).then((r) => r.status), besar), 200);
    await kirim(p, "acara-hapus", { id: satu.id }); expect("the last one takes it along", await p.evaluate((u) => fetch(u, { cache: "no-store" }).then((r) => r.status), besar), 404); await close();
  },

  /** Who may, what others see, a failed load, the phone and the light theme. */
  async hak() {
    fresh(); clock("12:30");
    const a = await start("asisten", "/lab-profile", { wait: ":is(.sv, .errview)" }); expect("no right: who to ask", [await txt(a.p, ":is(.sv, .errview) h2"), /Fajar Kepala ADC \(KAC\)/.test(await txt(a.p, ":is(.sv, .errview) p")), await n(a.p, ".prof-form")], ["Profil Lab diatur divisi ADC, Admin dan DEV.", true, 0]); await foto(a.p, "tanpa-hak", false); await a.close();
    const g = await start("admin", "/lab-profile", { before: (x) => x.route("**/api/profil/baca**", (r) => r.fulfill({ status: 500, body: "{}" })) }); await g.p.waitForSelector(":is(.sv--error, .errview)"); expect("a failed load can be tried again", await n(g.p, ":is(.sv, .errview) .btn"), 1); await g.p.unroute("**/api/profil/baca**"); await click(g.p, ":is(.sv, .errview) .btn"); expect("and opens", await until(() => n(g.p, ".prof-form"), 1), 1); await g.close();
    for (const tab of ["divisi", "bersama", "acara"]) { const h = await buka(tab, { w: 390, h: 844 }); await wide(h.p, `profil ${tab} 390`); await foto(h.p, `${tab}-hp`); await h.close(); }
    const l = await buka("acara", { theme: "light" }); await foto(l.p, "acara-terang"); await l.close();
  },
});
