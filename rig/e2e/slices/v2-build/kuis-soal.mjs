// Kelola TP › Soal Kuis: the quiz's questions edited in the web (DECISIONS 55, point 11). Always on a made-up bank, never the lab's own questions.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/kuis-soal.mjs [scenario ...]
import { BASE } from "../../lib.mjs";
import { asisten, layar, pemain, roster, sambung, sesiEmpat, tutupLayar } from "./kuis-kit.mjs";
import { clean, dlg, expect, fresh, n, run, sql, start, toast, txt, until, wide } from "./kit.mjs";

const FOTO = "../../.rig/shots/audit/v2-build/kuis/soal";
const soal = (tipe, no, x = {}) => ({ id: `uji-${tipe.toLowerCase()}${no}`, tipe, nomor: no, benar: 0, teks: { id: `Soal karangan ${tipe}${no} untuk uji di rig?`, en: `Made-up question ${tipe}${no} for the rig?` }, pilihan: { id: ["Merah", "Kuning", "Hijau", "Biru"], en: ["Red", "Yellow", "Green", "Blue"] }, penjelasan: { id: `Sebab karangan ${tipe}${no}.`, en: `Made-up reason ${tipe}${no}.` }, ...x });
const BANK = [soal("A", 1), soal("A", 2), soal("A", 3), soal("B", 1, { pilihan: { id: ["Benar", "Salah"], en: ["True", "False"] } })];
const isi = (bank = BANK) => { fresh(); sql(`insert into pengaturan (kunci, nilai) values ('kuis_soal', '${JSON.stringify(bank)}'::jsonb)`); };
const simpanan = () => JSON.parse(sql("select nilai from pengaturan where kunci='kuis_soal'"));
const api = async (cookie, body) => { const r = await fetch(`${BASE}/api/tp/kuis-soal`, { method: body ? "POST" : "GET", headers: { origin: BASE, "content-type": "application/json", cookie }, body: body && JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
const buka = (peran = "admin", o = {}) => start(peran, "/tp?tab=kuis", { wait: ".ktp18__list button", ...o });
const kolom = (p, l) => p.getByLabel(l, { exact: true }).first();
const tekan = (p, nama) => p.locator("main").getByRole("button", { name: nama, exact: true }).first().click();
const simpan = (p) => p.locator(".savebar .btn--primary").click();
const daftar = async (p) => (await p.locator(".ktp18__list button").allInnerTexts()).map(clean);

await run({
  /** The answers go to nobody but who may edit them, and a bank a game cannot be played with is refused. */
  async hak() {
    fresh();
    const admin = await asisten("999000000001", BASE), biasa = await asisten("999000000028", BASE);
    const awal = await api(admin); expect("the built-in bank until somebody saves", [awal.ok, awal.soal.length, awal.pada], [true, 25, null]);
    const tolak = await api(biasa); expect("without the right: no questions, no save", [tolak.status, "soal" in tolak, (await api(biasa, { soal: BANK, pada: null })).status], [403, false, 403]);
    expect("nor without a sign-in", (await api("")).status, 401);
    expect("refused: nothing in it, one id twice, no time read", [(await api(admin, { soal: [], pada: null })).kode, (await api(admin, { soal: [BANK[0], BANK[0]], pada: null })).kode, (await api(admin, { soal: BANK })).kode], ["format_salah", "format_salah", "format_salah"]);
    const dua = await Promise.all([api(admin, { soal: BANK, pada: null }), api(admin, { soal: BANK.slice(0, 2), pada: null })]); expect("two saves at once: one goes in, the other gets the newer bank", [dua.filter((r) => r.ok).length, dua.find((r) => !r.ok)?.kode, dua.find((r) => !r.ok)?.terbaru.soal.length], [1, "versi_berubah", simpanan().length]);
    const jejak = sql("select detail::text from audit where aksi='kuis_soal' order by id desc limit 1"); expect("the audit names the questions and holds no text of them", [/"A1"/.test(jejak), /karangan|Merah/.test(jejak)], [true, false]);
  },

  async ubah() {
    isi(); const { p, close } = await buka();
    expect("the types with how many they hold", clean(await p.getByRole("group", { name: "Tipe soal" }).innerText()), "Tipe A 3 Tipe B 1 Tipe C 0 Tipe D 0 Tipe E 0"); expect("nothing to save yet", await n(p, ".savebar"), 0); await p.screenshot({ path: `${FOTO}.png`, fullPage: true }); expect("never wider than the page", await wide(p), 0);
    await kolom(p, "Soal").fill("Soal yang diperbaiki?"); await p.getByRole("radio", { name: "Pilihan 3 yang benar" }).check(); await tekan(p, "English"); expect("the other language keeps its own words", await kolom(p, "Soal").inputValue(), "Made-up question A1 for the rig?"); await kolom(p, "Pilihan 1").fill("Crimson");
    await simpan(p); expect("saved", await toast(p, "Soal TP tersimpan."), "Soal TP tersimpan."); const s = simpanan()[0]; expect("both languages and the right answer", [s.teks.id, s.teks.en, s.benar, s.pilihan.en[0], s.pilihan.id[0]], ["Soal yang diperbaiki?", "Made-up question A1 for the rig?", 2, "Crimson", "Merah"]); expect("and the bar is gone", await until(() => n(p, ".savebar"), 0), 0);
    await kolom(p, "Soal").fill("x"); await kolom(p, "Soal").fill("Made-up question A1 for the rig?"); expect("back to what it was: nothing to save", await until(() => n(p, ".savebar"), 0), 0); await close();
  },

  /** Adding, the two kinds, removing, and what is missing. */
  async tambah() {
    isi(); const { p, close } = await buka(); await tekan(p, "Tambah Soal"); expect("a fourth one, open", [(await daftar(p)).length, clean(await p.locator(".ktp18__edh h3").innerText())], [4, "Tipe A · Soal 4"]);
    await kolom(p, "Soal").fill("Langit siang yang cerah berwarna biru."); await tekan(p, "Benar atau Salah"); await kolom(p, "Penjelasan").fill("Karena hamburan cahaya."); await simpan(p); expect("the English half is missing: said, and opened", [await toast(p, "Soal A4 belum lengkap dalam English."), await p.getByRole("button", { name: "English", exact: true }).getAttribute("aria-pressed")], ["Soal A4 belum lengkap dalam English.", "true"]);
    await p.waitForTimeout(400); await p.screenshot({ path: `${FOTO}-kurang.png` }); await kolom(p, "Soal").fill("The clear daytime sky is blue."); await kolom(p, "Penjelasan").fill("Because of scattered light."); await simpan(p); await until(() => n(p, ".savebar"), 0); expect("stored as true or false", simpanan().filter((x) => x.tipe === "A").map((x) => [x.nomor, x.pilihan.en.length]).at(-1), [4, 2]);
    await p.locator(".ktp18__list button").nth(0).click(); await tekan(p, "Benar atau Salah"); await tekan(p, "Empat Pilihan"); expect("a slip of the finger costs no choices", [await kolom(p, "Pilihan 2").inputValue(), await n(p, ".savebar")], ["Yellow", 0]);
    await kolom(p, "Pilihan 2").fill("Red"); await simpan(p); expect("the same choice twice", await toast(p, "Soal A1 punya dua pilihan yang sama."), "Soal A1 punya dua pilihan yang sama."); await tekan(p, "Batalkan");
    await tekan(p, "Hapus Soal"); expect("removed from the list, not yet saved", [(await daftar(p)).length, simpanan().length], [3, 5]); await simpan(p); await until(() => n(p, ".savebar"), 0); expect("numbered again from 1", simpanan().filter((x) => x.tipe === "A").map((x) => [x.id === "uji-a1", x.nomor]), [[false, 1], [false, 2], [false, 3]]);
    await p.getByRole("button", { name: /^Tipe C/ }).click(); expect("a type without questions says so", /Belum ada soal Tipe C/.test(await txt(p, "main")), true); await close();
    isi([BANK[0]]); const s = await buka(); expect("the last one stays", await s.p.getByRole("button", { name: "Hapus Soal" }).isDisabled(), true); await s.close();
  },

  async bentrok() {
    isi(); const { p, close } = await buka(), admin = await asisten("999000000001", BASE); const lain = async (teks) => { const b = await api(admin); return api(admin, { pada: b.pada, soal: b.soal.map((s, i) => (i === 1 ? { ...s, teks: { ...s.teks, id: teks } } : s)) }); };
    await kolom(p, "Soal").fill("Punyaku"); await lain("Punya teman"); await simpan(p); expect("somebody was first: said", await until(async () => (await txt(p, "dialog.dlg[open]"))?.includes("baru diubah orang lain"), true), true); await dlg(p, "Simpan Punyaku"); await until(() => n(p, ".savebar"), 0); expect("mine over theirs", simpanan().slice(0, 2).map((s) => s.teks.id), ["Punyaku", "Soal karangan A2 untuk uji di rig?"]);
    await kolom(p, "Soal").fill("Punyaku lagi"); await lain("Punya teman 2"); await simpan(p); await until(() => n(p, "dialog.dlg[open]"), 1); await dlg(p, "Muat Versi Terbaru"); expect("or theirs", [await until(async () => (await daftar(p))[1], "2 Punya teman 2"), await n(p, ".savebar")], ["2 Punya teman 2", 0]);
    await kolom(p, "Soal").fill("Belum disimpan"); await p.getByRole("tab", { name: "Pengaturan TP" }).click(); expect("leaving with a change is asked", await until(async () => (await txt(p, "dialog.dlg[open]"))?.includes("Soal Kuis belum disimpan."), true), true); await close();
  },

  /** A room that is open already plays the bank as it is when the game starts, and the counts of Pengaturan and the lobby are the bank's. */
  async main() {
    isi(); const kode = await sesiEmpat(), h = await sambung(await asisten(), "999000000001"), [a] = roster(1), m = await pemain(a, kode), admin = await asisten("999000000001", BASE);
    expect("the lobby counts the bank", h.lihat.bank, { semua: 4, A: 3, B: 1, C: 0, D: 0, E: 0 }); h.kirim({ t: "atur", acak: false, sumber: "A" }); await until(() => h.lihat.pengaturan.sumber, "A");
    const b = await api(admin); await api(admin, { pada: b.pada, soal: b.soal.slice(0, 2).map((s, i) => (i ? s : { ...s, teks: { ...s.teks, id: "Diperbaiki sebelum mulai?" } })) });
    h.kirim({ t: "mulai" }); expect("two questions now, with the corrected words", [await until(() => h.lihat.soal?.teks, "Diperbaiki sebelum mulai?", 8000), h.lihat.total, m.lihat.soal?.teks], ["Diperbaiki sebelum mulai?", 2, "Diperbaiki sebelum mulai?"]); expect("the player's phone never got the answer", m.pesan.some((x) => /"benar":\d|penjelasan/.test(JSON.stringify(x.d ?? {}))), false);
    const kini = await api(admin); await api(admin, { pada: kini.pada, soal: [soal("E", 1)] }); expect("a change now does not touch the game", [h.lihat.soal.teks, h.lihat.total], ["Diperbaiki sebelum mulai?", 2]); h.putus(); m.putus();
  },

  /** The longest question that can be saved still fits a small projector. */
  async panjang() {
    const pjg = (k) => (k + " kata yang cukup panjang untuk papan ").repeat(9), P = { id: [1, 2, 3, 4].map((i) => pjg(i).slice(0, 119)), en: [1, 2, 3, 4].map((i) => pjg(i).slice(0, 119)) }; isi([soal("A", 1, { teks: { id: pjg("Soal").slice(0, 159), en: pjg("Soal").slice(0, 159) }, pilihan: P, penjelasan: { id: pjg("Sebab").repeat(2).slice(0, 319), en: pjg("Sebab").repeat(2).slice(0, 319) } })]);
    const kode = await sesiEmpat(), c = await asisten(), l = await layar(c, { w: 1280, h: 800 }), [a] = roster(1), m = await pemain(a, kode), p = l.p ?? l, h = await sambung(c, "999000000001"); h.kirim({ t: "mulai" }); await until(() => h.lihat.fase, "soal", 8000); await p.waitForTimeout(500);
    const muat = () => p.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll(".kz-op")].map((e) => e.scrollHeight - e.clientHeight)].map((x) => Math.max(0, x))); await p.screenshot({ path: `${FOTO}-panjang.png` }); expect("the question fits 1280x800", await muat(), [0, 0, 0, 0, 0, 0]);
    h.kirim({ t: "lanjut" }); await until(() => h.lihat.fase, "buka", 5000); await p.waitForTimeout(500); await p.screenshot({ path: `${FOTO}-panjang-buka.png` }); expect("and so does the answer", await muat(), [0, 0, 0, 0, 0, 0]); h.putus(); m.putus(); await tutupLayar();
  },

  async kecil() {
    isi(); for (const [w, hh, nama] of [[390, 844, "hp"], [820, 1180, "tablet"], [1366, 768, "laptop"]]) { const { p, close } = await buka("admin", { w, h: hh }); expect(`${nama}: never wider than the page`, await wide(p), 0); await p.screenshot({ path: `${FOTO}-${nama}.png`, fullPage: true }); await close(); }
    const t = await buka("admin", { theme: "light" }); await t.p.screenshot({ path: `${FOTO}-terang.png`, fullPage: true }); await t.close();
  },
});
process.exit(0); // the game's own browser is still open
