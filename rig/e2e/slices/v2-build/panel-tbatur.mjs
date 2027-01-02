// The panel's Tubes, its questions and rules (phase 3k): each part saves by itself and is seen where it is used.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-tbatur.mjs [scenario ...]
import { all, click, expect, n, run, sleep, start, txt, until, wide } from "./kit.mjs";
import { atur } from "./ajar-kit.mjs";
import { BAR, mulaiNilai, papan, simpan, WAS, ya } from "./tubes-kit.mjs";

const D = "dialog.dlg[open]", KEY = "tubesNilai";
const rapi = (x) => (x ?? "").replace(/\s+/g, " ").trim();
const buka = async (tb, x = {}, role = "admin") => { const s = await start(role, `/recruitment/panel?bagian=tubes&tb=${tb}`, x), P = tb === "pertanyaan" ? ".pan-tny" : ".pan-atr"; await until(() => n(s.p, P), 1, 9000); await sleep(200); return s; };
const nilai = async (admin, key = KEY) => (await admin("settings")).settings.find((x) => x.key === key).value;
const ubah = async (p, nama) => { await click(p, `.pan-atr button[aria-label="Ubah: ${nama}"]`); await until(() => n(p, D), 1); await sleep(150); };
const baris = (p, nama) => p.locator(".pan-atr .pan-baris li", { hasText: nama }).innerText().then(rapi);
const simpanlah = async (p) => { await click(p, `${D} .btn--primary`); return until(() => n(p, D), 0); };
const stepper = (p, nama, tanda) => p.locator(`${D} [role=group][aria-label="${nama}"] button[aria-label^="${tanda}"]`).first();
const kali = async (l, x) => { for (let i = 0; i < x; i++) await l.click(); };

await run({
  /** The weights: 100 together, the Bonus on top. */
  async bobot() {
    const { admin } = await mulaiNilai(), { p, close } = await buka("aturan"); expect("as it is", (await baris(p, "Bobot")).includes("30% Pemahaman, 30% Pengerjaan, 40% Sistem IoT, ditambah 10% Bonus"), true); await ubah(p, "Bobot"); const naik = stepper(p, "Pemahaman", "Tambah"); await naik.click(); await click(p, `${D} .btn--primary`); expect("not 100: refused, with the sum", (await txt(p, `${D} [role=alert]`)).includes("100"), true);
    await stepper(p, "Sistem IoT", "Kurangi").click(); expect("saved", await simpanlah(p), 0); const b = (await nilai(admin)).bobot; expect("stored", [b.p + b.k + b.s, b.p > 30, b.b], [100, true, 10]); expect("and on the page", await until(() => baris(p, "Bobot").then((x) => x.includes(`${b.p}% Pemahaman`)), true), true); await close();
  },
  /** Levels: another number, one more with the texts of the one below, one less. */
  async tingkat() {
    const { admin, was, g } = await mulaiNilai(), { p, close } = await buka("aturan"); await ubah(p, "Tingkat nilai"); const isian = p.locator(`${D} [data-tingkat] input`); expect("the levels", await isian.evaluateAll((x) => x.map((e) => e.value)), ["0", "45", "65", "80", "90"]);
    await click(p, `${D} button`, { hasText: "Tambah Tingkat" }); await isian.nth(5).fill("90"); await click(p, `${D} .btn--primary`); expect("two the same: refused", await n(p, `${D} [role=alert]`), 1); await isian.nth(5).fill("100"); expect("saved", await simpanlah(p), 0);
    const v = await nilai(admin); expect("a text for the new one everywhere", [v.tingkat, v.rubrik.pemahaman.length, v.kriteria.map((k) => k.ciri.length), v.rubrik.pemahaman[5].id === v.rubrik.pemahaman[4].id], [[0, 45, 65, 80, 90, 100], 6, [6, 6, 6, 6], true]); expect("on the next sheet", (await was(`tubes-lembar?team=${g[0]}`)).form.tingkat.length, 6);
    await ubah(p, "Tingkat nilai"); await p.locator(`${D} [data-tingkat] button[aria-label^="Hapus"]`).nth(1).click(); expect("one less", await simpanlah(p), 0); const w = await nilai(admin); expect("its texts went along", [w.tingkat, w.rubrik.pengerjaan.length, w.rubrik.pemahaman[1].id === v.rubrik.pemahaman[2].id], [[0, 65, 80, 90, 100], 5, true]); await close();
  },
  /** What the group is scored on: a new one, its texts, its place, and gone again. */
  async kriteria() {
    const { admin } = await mulaiNilai(), { p, close } = await buka("aturan"); await click(p, ".pan-atr button", { hasText: "Tambah Kriteria" }); await until(() => n(p, D), 1); await click(p, `${D} .btn--primary`); expect("both languages", await n(p, `${D} [role=alert]`), 1);
    const kotak = p.locator(`${D} :is(input, textarea)`), banyak = await kotak.count(); expect("a name and a text per level, twice", banyak, 12); for (let i = 0; i < banyak; i++) await kotak.nth(i).fill(i < 2 ? "Kerapian" : `Arti ${i}`); expect("saved", await simpanlah(p), 0); let v = await nilai(admin); expect("stored last", [v.kriteria.length, v.kriteria[4].label.id, v.kriteria[4].ciri[0].id], [5, "Kerapian", "Arti 2"]);
    await click(p, '.pan-atr button[aria-label="Naikkan: Kerapian"]'); expect("one up", await until(async () => (await nilai(admin)).kriteria.findIndex((x) => x.label.id === "Kerapian"), 3), 3); await ubah(p, "Kerapian"); await click(p, `${D} button`, { hasText: "Hapus Kriteria" }); await click(p, "dialog.dlg[open] button", { hasText: /^Hapus$/ }); expect("gone", await until(async () => (await nilai(admin)).kriteria.length, 4), 4);
    await until(() => n(p, D), 0); await ubah(p, "Pemahaman"); await p.locator(`${D} textarea`).first().fill("Tidak hadir atau tidak menjawab."); expect("a text of Pemahaman", await simpanlah(p), 0); expect("stored", (await nilai(admin)).rubrik.pemahaman[0].id, "Tidak hadir atau tidak menjawab."); await close();
  },
  /** Minutes, examiners, the gap and how many questions: seen in the plotting and on the sheet. */
  async angka() {
    const { admin, was, g } = await mulaiNilai(), { p, close } = await buka("aturan"); await ubah(p, "Waktu giliran"); await stepper(p, "Lama giliran", "Tambah").click(); expect("saved", await simpanlah(p), 0); const v = await nilai(admin); expect("a longer turn, never stopped before it ends", [v.minutes > 20, v.henti >= v.minutes], [true, true]); const t = (await papan(admin)).teams.find((x) => x.id === g[0]); expect("the plotting's hours follow", (Date.parse(t.giliran[1]) - Date.parse(t.giliran[0])) / 60000, v.minutes);
    await ubah(p, "Penguji dan selisih"); await stepper(p, "Penguji tiap kelompok", "Kurangi").click(); await kali(stepper(p, "Selisih yang harus disepakati", "Tambah"), 2); expect("saved", await simpanlah(p), 0); const w = await nilai(admin); expect("stored", [w.penguji, w.selisih > 20], [1, true]); await ubah(p, "Pertanyaan yang diajukan"); await stepper(p, "A Umum", "Tambah").click(); expect("saved", await simpanlah(p), 0); expect("on the sheet", (await was(`tubes-lembar?team=${g[0]}`)).form.ambil.a, 3);
    await ubah(p, "Susunan giliran"); await p.locator(`${D} .pan-dwi input`).first().fill("Pembukaan"); expect("saved", await simpanlah(p), 0); expect("the plan", (await nilai(admin)).rencana[0].label.id, "Pembukaan"); await close();
  },
  /** The size of a group is a rule of its own, and every page follows it. */
  async ukuran() {
    const { admin } = await mulaiNilai(), { p, close } = await buka("aturan"); expect("as it is", (await baris(p, "Ukuran kelompok")).includes("3 sampai 4 orang"), true); await ubah(p, "Ukuran kelompok"); await stepper(p, "Paling banyak", "Tambah").click(); expect("saved", await simpanlah(p), 0); const v = await nilai(admin, "tim"); expect("only that changed", [v.teamMin, v.teamMax, v.parts.length], [3, 5, 3]); expect("on the board", (await papan(admin)).setting.teamMax, 5); await close();
  },
  /** The bank: a question more, changed, moved, deleted and brought back. */
  async bank() {
    const { admin } = await mulaiNilai(), awal = (await nilai(admin)).bank, { p, close } = await buka("pertanyaan"), soal = (x = "a") => all(p, `[data-bank="${x}"] .pan-tny__s b`); expect("both parts beside each other", [(await soal()).length, (await soal("b")).length], [awal.a.length, awal.b.length]); await click(p, '[data-bank="a"] button', { hasText: "Tambah Pertanyaan" }); await until(() => n(p, D), 1); await click(p, `${D} .btn--primary`); expect("both languages", await n(p, `${D} [role=alert]`), 1);
    const k = p.locator(`${D} textarea`); await k.nth(0).fill("Kenapa memilih sensor itu?"); await k.nth(1).fill("Why that sensor?"); expect("without a hint is fine", await simpanlah(p), 0); expect("last in the list", await until(async () => (await soal()).at(-1), "Kenapa memilih sensor itu?"), "Kenapa memilih sensor itu?");
    await click(p, '.pan-tny button[aria-label="Naikkan: Kenapa memilih sensor itu?"]'); expect("moved", await until(async () => (await nilai(admin)).bank.a.findIndex((q) => q.text.en === "Why that sensor?"), awal.a.length - 1), awal.a.length - 1); await p.locator(".pan-tny__s .row11", { hasText: "Kenapa memilih" }).click(); await until(() => n(p, D), 1); await click(p, `${D} button`, { hasText: "Hapus Pertanyaan" }); await until(() => n(p, D), 0); expect("deleted", (await nilai(admin)).bank.a.length, awal.a.length); await click(p, ".toast button", { hasText: "Urungkan" }); expect("brought back to its place", await until(async () => (await nilai(admin)).bank.a.findIndex((q) => q.text.en === "Why that sensor?"), awal.a.length - 1), awal.a.length - 1);
    await click(p, '[data-bank="b"] button', { hasText: "Tambah Pertanyaan" }); await until(() => n(p, D), 1); await p.locator(`${D} textarea`).nth(0).fill("Bagian kodemu yang mana?"); await p.locator(`${D} textarea`).nth(1).fill("Which part of the code is yours?"); expect("for each member", [await simpanlah(p), (await nilai(admin)).bank.b.at(-1).text.id, (await nilai(admin)).bank.a.length], [0, "Bagian kodemu yang mana?", awal.a.length + 1]); await close();
  },
  /** A colleague changed the same rule: refused, the typed stays; another rule never stands in the way. */
  async basi() {
    const { admin } = await mulaiNilai(), { p, close } = await buka("aturan"); await ubah(p, "Penguji dan selisih"); await stepper(p, "Penguji tiap kelompok", "Tambah").click(); await atur(admin, (v) => { v.jeda = 5; }, KEY); expect("another rule: saved, both stay", await simpanlah(p), 0); let v = await nilai(admin); expect("both", [v.penguji, v.jeda], [3, 5]);
    await until(() => baris(p, "Penguji dan selisih").then((x) => x.includes("3 penguji")), true); await ubah(p, "Penguji dan selisih"); await stepper(p, "Penguji tiap kelompok", "Tambah").click(); await atur(admin, (x) => { x.selisih = 10; }, KEY); await click(p, `${D} .btn--primary`); expect("the same rule: told, open", [await until(() => n(p, `${D} [role=alert]`), 1), (await txt(p, `${D} [role=alert]`)).includes("diubah orang lain")], [1, true]); v = await nilai(admin); expect("the colleague's stays", [v.penguji, v.selisih], [3, 10]); await close();
  },
  /** Everything back to what was built in. A group that began keeps its own levels. */
  async bawaan() {
    const { admin, was, g } = await mulaiNilai(); await atur(admin, (v) => { v.kriteria = v.kriteria.slice(0, 2); }, KEY); await simpan(was, g[0], { b: 25 }); const { p, close } = await buka("aturan"); expect("said on the page", (await txt(p, ".pan-atr")).includes("sudah mulai dinilai"), true); await click(p, ".pan-atr button", { hasText: "Kembalikan Bawaan" }); await sleep(200); await click(p, `${D} button`, { hasText: /^Kembalikan$/ }); expect("back", await until(async () => (await nilai(admin)).kriteria.length, 4), 4); expect("the group that began", (await was(`tubes-lembar?team=${g[0]}`)).form.kriteria.length, 2); await close(); void BAR; void WAS; void ya;
  },
  /** Not for an examiner, and usable on a phone. */
  async peran() {
    await mulaiNilai(); let s = await start("asisten", "/recruitment/panel?bagian=tubes&tb=aturan"); await until(() => n(s.p, ".pan-tb"), 1, 9000); await sleep(400); expect("nothing of it", [await n(s.p, ".pan-atr"), await n(s.p, "[role=tab] >> text=Aturan")], [0, 0]); await s.close();
    s = await buka("aturan", { w: 390, h: 844 }); expect("nothing sideways", await wide(s.p), 0); await s.close(); s = await buka("pertanyaan", { w: 390, h: 844 }); expect("nor in the questions", await wide(s.p), 0); await s.close();
  },
});
