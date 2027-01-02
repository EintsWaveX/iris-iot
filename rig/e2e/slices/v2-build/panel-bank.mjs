// Bank Soal: the lists, import and export, and the exam's settings (phase 3j, part A).
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-bank.mjs [scenario ...]
import { all, click, clock, dlg, expect, fresh, n, run, sleep, sql, start, toast, txt, until, wide } from "./kit.mjs";
import { sebagai } from "./caas-kit.mjs";
import { bank, bankC, malamTes } from "./tes-kit.mjs";

const P = ".pan-bank", D = "dialog.dlg[open]", BAR = `${P} .savebar`, URL0 = "/recruitment/panel?bagian=bank", BARIS = `${P} tbody tr`;
const param = (p, k) => new URL(p.url()).searchParams.get(k);
const bilang = async (p, t) => (await toast(p, t)) === t;
const tab = (p, x) => click(p, `${P} [role=tab]`, { hasText: x });
const judul = (p) => all(p, `${BARIS} td.who b`);
const config = (jalur) => sql(`select config#>>'{${jalur}}' from rec_exam_config where edition_id=1`);
const kunci = (v) => sql(`update rec_exam_config set locked_at=${v ? "now()" : "null"} where edition_id=1`);
/** The stepper that a screen reader hears under this name. */
const angka = (p, nama) => p.locator(`${P} [role=group][aria-label="${nama}"]`);
const tekan = (p, nama, mana = "Tambah") => angka(p, nama).locator(`button[aria-label="${mana}"]`).click();
const nilai = async (p, nama) => (await angka(p, nama).locator("b").innerText()).trim();
/** An open edition with 20 written questions a part and 12 problems a difficulty; `isi: false`: an empty bank. */
const siap = async ({ isi = true, tambah = "", role = "admin", ...x } = {}) => {
  fresh(); clock("09:00"); const admin = await sebagai("admin"); sql("delete from rec_question where edition_id=1; delete from rec_c_problem where edition_id=1"); if (isi) { bank(); bankC(); } await admin("exam-config"); kunci(false);
  return { admin, buka: (y = {}, t = tambah) => start(role, URL0 + t, { wait: P, ...x, ...y }) };
};
const berkas = (soal) => ({ name: "soal.md", mimeType: "text/markdown", buffer: Buffer.from(soal.map(([judul, benar = true]) => `---\npart: logika\nlang: text\nformat: single\ntitle: ${judul}\nstatus: draft\n---\nPilih angka satu.\n\n- [${benar ? "x" : " "}] 1\n- [ ] 2\n- [ ] 3\n`).join("\n")) });

await run({
  /** The tab, the question, the search and the filter are in the address; Back and a reload keep them. */
  async alamat() {
    const m = await siap(); const { p, close } = await m.buka(); expect("five tabs with their counts", (await all(p, `${P} [role=tab]`)).map((x) => x.replace(/\s+/g, " ").trim()), ["PU dan Dasar IoT 20", "FITB 20", "Code Tracing 20", "Live Coding 36", "Pengaturan"]);
    await tab(p, "FITB"); expect("in the address", param(p, "bank"), "fitb"); await p.fill(`${P} input[type=search]`, "fitb 1"); const cocok = await n(p, BARIS); expect("searched: 1 and 10 to 19", cocok, 11); await click(p, `${BARIS} .row11`, { hasText: "fitb 12" }); expect("the question opens", [await until(() => n(p, ".pan-tulis"), 1), Number(param(p, "soal")) > 0], [1, true]);
    await p.goBack(); expect("Back: the list with its search", [await until(() => n(p, BARIS), 11), await p.inputValue(`${P} input[type=search]`)], [11, "fitb 1"]); await p.reload(); expect("a reload keeps it", await until(() => n(p, BARIS), 11), 11); await tab(p, "Code Tracing"); expect("another tab starts without it", [param(p, "bq"), await until(() => n(p, BARIS), 20)], [null, 20]); await p.goBack(); expect("Back to FITB", await until(() => p.locator(`${P} [role=tab][aria-selected=true]`).innerText().then((x) => /FITB/.test(x)), true), true);
    await click(p, `${P} button`, { hasText: "Tambah Soal" }); expect("a new question in this part", [param(p, "bank"), param(p, "soal"), await until(() => n(p, ".pan-tulis"), 1)], ["fitb", "baru", 1]); await close();
  },
  /** A part: how far it is, what a row says, the format filter. */
  async daftar() {
    const m = await siap(); sql("update rec_question set status='draft' where edition_id=1 and title in ('logika 1','logika 2'); update rec_question set voided_at=now(), void_note='contoh' where edition_id=1 and title='logika 3'; update rec_question set sample=true where edition_id=1 and title in ('logika 4','logika 5'); update rec_question set format='multi', answer='{\"correct\":[\"a\"]}' where edition_id=1 and title='logika 6'");
    const { p, close } = await m.buka(), S = `${P} .pan-siapan`; const s = await txt(p, S); expect("ready, drafts, built-in, voided, a seat's need", [/17 dari 40 siap/.test(s), /2 draf, 2 bawaan, 1 dibatalkan/.test(s), /15 tampil per kursi/.test(s), /Cukup untuk mulai/.test(s)], [true, true, true, true]); expect("built-in keys are open in Latihan: said", /2 soal bawaan siap diundi\. Kuncinya bisa dibaca setiap Asisten di Latihan\./.test(s), true);
    const b = async (x) => (await p.locator(BARIS, { has: p.locator(`td.who b:text-is("${x}")`) }).innerText()).replace(/\s+/g, " "); expect("a row", [/Pilihan Tunggal · Umum · v1/.test(await b("logika 4")), /Bawaan belum tampil Siap/.test(await b("logika 4")), /Draf/.test(await b("logika 1")), /Dibatalkan/.test(await b("logika 3"))], [true, true, true, true]);
    await click(p, `${P} .pick11`); await click(p, ".menu11 button", { hasText: "Kotak Centang" }); expect("one format", [await until(() => judul(p), ["logika 6"]), param(p, "bf")], [["logika 6"], "multi"]); await p.fill(`${P} input[type=search]`, "zzz"); expect("nothing matches", /Tidak ada soal yang cocok/.test(await txt(p, P)), true);
    sql("update rec_question set status='draft' where edition_id=1 and part='logika'"); await p.reload(); expect("too few to start", await until(async () => /Kurang 15 soal siap untuk mulai/.test(await txt(p, S)), true), true); await close();
  },
  /** Live Coding: the difficulty, the key, the lock, and a shortage per difficulty although the total is enough. */
  async livecode() {
    const m = await siap(); sql("update rec_c_problem set check_ok=false where edition_id=1 and title='Contoh easy 1'; update rec_c_problem set check_ok=null, status='draft' where edition_id=1 and title='Contoh easy 2'; update rec_c_problem set sample=true where edition_id=1 and title='Contoh easy 3'");
    const { p, close } = await m.buka({}, "&bank=livecode"), S = `${P} .pan-siapan`; expect("counted once checked", /34 dari 24 siap/.test(await txt(p, S)), true); const b = async (x) => (await p.locator(BARIS, { has: p.locator(`td.who b:text-is("${x}")`) }).innerText()).replace(/\s+/g, " "); expect("rows", [/1 test · kunci gagal/.test(await b("Contoh easy 1")), /kunci belum dicek/.test(await b("Contoh easy 2")), /kunci terverifikasi.*Mudah Bawaan/.test(await b("Contoh easy 3"))], [true, true, true]);
    await click(p, `${P} .pick11`); await click(p, ".menu11 button", { hasText: "Susah" }); expect("one difficulty", await until(() => n(p, BARIS), 12), 12); sql("update rec_c_problem set status='draft' where edition_id=1 and tier='hard'"); await p.reload(); expect("22 ready, yet no hard one", await until(async () => /22 dari 24 siap/.test(await txt(p, S)) && /Kurang 1 soal Susah/.test(await txt(p, S)), true), true);
    await click(p, `${BARIS} .row11`); expect("the problem's editor", await until(() => n(p, ".pan-tulis"), 1), 1); await close();
  },
  /** An empty bank offers what fills it; the built-in questions come with one press. */
  async kosong() {
    const m = await siap({ isi: false }); const { p, close } = await m.buka(); expect("said", /Bagian ini belum punya soal/.test(await txt(p, P)), true); await click(p, `${P} .sv button`, { hasText: "Pasang Soal Bawaan" }); expect("installed", await until(() => sql("select count(*) from rec_question where edition_id=1"), "120", 20_000), "120"); expect("the list fills by itself", await until(() => n(p, BARIS), 20), 20); expect("and Live Coding", await until(async () => /24/.test(await p.locator(`${P} [role=tab]`, { hasText: "Live Coding" }).innerText()), true), true); await close();
  },
  /** Chosen, checked by itself, what is wrong named by line, then only the clean ones saved. */
  async impor() {
    const m = await siap({ isi: false }); const { p, close } = await m.buka(), ada = () => sql("select string_agg(title, ',' order by id) from rec_question where edition_id=1"); await click(p, `${P} button[aria-label="Impor dan Ekspor"]`); await click(p, ".menu11 button", { hasText: "Impor Soal" }); expect("nothing to save yet", await p.locator(`${D} button`, { hasText: /^Impor$/ }).isDisabled(), true);
    await p.setInputFiles(`${D} input[type=file]`, berkas([["Contoh satu"], ["Contoh rusak", false], ["Contoh dua"]])); expect("checked without a press", await until(async () => /2 baru, 1 ditolak/.test(await txt(p, D)), true), true); expect("nothing stored", ada(), ""); expect("the wrong one, by line", [/Contoh rusak/.test(await txt(p, `${D} section`)), /baris \d+:/.test(await txt(p, `${D} section`))], [true, true]);
    await click(p, `${D} button`, { hasText: "Impor 2 Soal" }); expect("said", await bilang(p, "2 soal diimpor. 1 dilewati karena bermasalah."), true); expect("stored", ada(), "Contoh satu,Contoh dua"); expect("in the list", await until(() => n(p, BARIS), 2), 2);
    await click(p, `${P} button[aria-label="Impor dan Ekspor"]`); await click(p, ".menu11 button", { hasText: "Impor Soal" }); await p.setInputFiles(`${D} input[type=file]`, { name: "kosong.md", mimeType: "text/markdown", buffer: Buffer.from("bukan soal") }); expect("a file without questions", await until(async () => (await n(p, `${D} [role=alert], ${D} section`)) > 0, true), true); await close();
  },
  /** Export is a file for the open part. */
  async ekspor() {
    const m = await siap(); const { p, close } = await m.buka({}, "&bank=fitb"); await click(p, `${P} button[aria-label="Impor dan Ekspor"]`); const [f] = await Promise.all([p.waitForEvent("download"), click(p, ".menu11 a", { hasText: "Ekspor" })]); expect("its name", f.suggestedFilename(), "bank-soal-fitb.md"); await close();
  },
  /** The settings: three views, one save, and the numbers that belong together. */
  async atur() {
    const m = await siap(); const { p, close } = await m.buka({}, "&bank=config"); await tekan(p, "FITB: Menit"); await tekan(p, "Waktu berubah kuning"); expect("unsaved", /belum disimpan/.test(await txt(p, BAR)), true); await click(p, `${P} [data-lihat] button`, { hasText: "Skor" }); expect("another view keeps it", [param(p, "atur"), await n(p, BAR)], ["skor", 1]);
    await tekan(p, "Mudah: Poin tiap soal"); expect("the hand no longer fits its share", [/berjumlah 2\.500 poin, padahal jatah Live Coding 2\.400/.test(await txt(p, P)), await p.locator(`${BAR} button`, { hasText: "Simpan Pengaturan" }).isDisabled()], [true, true]); await tekan(p, "Mudah: Poin tiap soal", "Kurangi"); await tekan(p, "Nilai satu soal bonus", "Kurangi"); await tekan(p, "FITB: Jatah"); expect("shares make 100", [await nilai(p, "PU dan Dasar IoT: Jatah"), await nilai(p, "FITB: Jatah"), await nilai(p, "Code Tracing: Jatah")], ["37%", "45%", "18%"]);
    const O = p.locator(`${P} label.switch`, { hasText: "Kirim kode yang belum di-Submit" }).locator("input"); expect("unsent code goes by itself", await O.isChecked(), true); await O.scrollIntoViewIfNeeded(); await p.screenshot({ path: "../../.rig/shots/audit/v2-build/bank-submit.png" }); await O.uncheck();
    await click(p, `${P} [data-lihat] button`, { hasText: "Pelanggaran" }); await p.locator(`${P} label.switch`, { hasText: "Pindah tab" }).locator("input").uncheck(); await tekan(p, "Peringatan pertama"); await tekan(p, "Peringatan pertama"); expect("a warning pushes the next ones", [await nilai(p, "Peringatan pertama"), await nilai(p, "Peringatan kuat")], ["di poin 3", "di poin 4"]);
    await click(p, `${BAR} button`, { hasText: "Simpan Pengaturan" }); expect("said", await bilang(p, "Pengaturan disimpan."), true); expect("all of it stored", [config("parts,fitb,minutes"), config("jam,emasDetik"), config("bonus,nilaiPersen"), config("shares,fitb"), config("violations,kinds,tab,counts"), config("violations,warnAt,0"), config("livecode,autoSubmit")], ["16", "150", "45", "45", "false", "3", "false"]); expect("nothing left to save", await until(() => n(p, BAR), 0), 0); await close();
  },
  /** DECISIONS 55, point 11: another total. The points of Live Coding follow, and so does the line of the Cutting. */
  async aturTotal() {
    const m = await siap(); await m.admin("setting-save", { key: "cutting", value: { tes_tulis: { top: 60, minScore: 1800, targetMin: 60, targetMax: 80, near: 5 } } }); const { p, close } = await m.buka({}, "&bank=config&atur=skor"), T = "Nilai penuh Tes Tulis"; expect("4,000 to begin with", await nilai(p, T), "4.000");
    for (let i = 0; i < 6; i++) await tekan(p, T, "Kurangi"); expect("1,000: the points follow and still fit", [await nilai(p, T), await nilai(p, "Mudah: Poin tiap soal"), await nilai(p, "Susah: Poin tiap soal"), /berjumlah 600 poin, pas dengan jatah/.test(await txt(p, P))], ["1.000", "75", "200", true]); await p.screenshot({ path: "../../.rig/shots/audit/v2-build/bank-total.png" });
    await click(p, `${BAR} button`, { hasText: "Simpan Pengaturan" }); expect("said", await bilang(p, "Pengaturan disimpan."), true); const c = (await m.admin("settings")).settings.find((x) => x.key === "cutting").value.tes_tulis; expect("stored, and the line is still the same share", [config("total"), config("livecode,points,medium"), c.minScore, c.top], ["1000", "125", 450, 60]); expect("the board is out of 1,000", (await m.admin("results?stage=tes_tulis")).skala, 1000); await close();
  },
  /** F16: somebody else saves while the form is open. Untouched it follows; touched it says so and keeps the numbers. */
  async aturBersamaan() {
    const m = await siap(); const { p, close } = await m.buka({}, "&bank=config"), lain = async (x) => { const { config: c } = await m.admin("exam-config"); await m.admin("exam-config-save", { config: { ...c, ...x }, dari: c }); };
    await lain({ budgetMin: 130 }); expect("untouched: the new number", await until(() => nilai(p, "Anggaran waktu ruang"), "130 menit"), "130 menit"); await tekan(p, "FITB: Menit"); await lain({ budgetMin: 140 }); expect("touched: said, with nothing to overwrite", [await until(async () => /baru saja diubah orang lain/.test(await txt(p, BAR)), true), await p.locator(`${BAR} button`, { hasText: "Simpan Pengaturan" }).count(), await nilai(p, "FITB: Menit")], [true, 0, "16"]);
    await click(p, `${BAR} button`, { hasText: "Muat yang Baru" }); expect("loaded", [await until(() => nilai(p, "Anggaran waktu ruang"), "140 menit"), await nilai(p, "FITB: Menit"), await n(p, BAR), config("budgetMin")], ["140 menit", "15", 0, "140"]); await close();
    // The page has not heard of the change yet: the server refuses, and nothing of the other's is lost.
    const b = await m.buka({ live: false }, "&bank=config"); await tekan(b.p, "FITB: Menit"); await lain({ budgetMin: 150 }); if (await b.p.locator(`${BAR} button`, { hasText: "Simpan Pengaturan" }).count()) await click(b.p, `${BAR} button`, { hasText: "Simpan Pengaturan" }); expect("refused in words about settings", [await until(async () => /Pengaturan ini baru saja diubah orang lain/.test(await txt(b.p, BAR)), true), config("budgetMin"), config("parts,fitb,minutes")], [true, "150", "15"]); await b.close();
  },
  /** After the first real Start: the budget and the judges, the rest is text. */
  async aturKunci() {
    const m = await siap(); kunci(true); const { p, close } = await m.buka({}, "&bank=config"); expect("said, one number to change", [/Terkunci sejak ruang asli pertama mulai/.test(await txt(p, P)), await n(p, `${P} .stepper`)], [true, 1]); await tekan(p, "Anggaran waktu ruang"); await click(p, `${P} [data-lihat] button`, { hasText: "Skor" }); expect("the judges", await n(p, `${P} .stepper`), 1); await tekan(p, "Judge berjalan bersamaan"); await click(p, `${BAR} button`, { hasText: "Simpan Pengaturan" }); expect("both saved", [await until(() => config("livecode,workers"), "5"), config("budgetMin")], ["5", "125"]);
    await click(p, `${P} [data-lihat] button`, { hasText: "Pelanggaran" }); expect("no switch answers", [await n(p, `${P} .stepper`), await n(p, `${P} .switch input:not(:disabled)`)], [0, 0]); await close();
  },
  /** F23: unsaved numbers are asked about on another tab, another part of the panel, Back and a closed page. */
  async aturPergi() {
    const m = await siap(); const { p, close } = await m.buka({}, "&bank=fitb"); await tab(p, "Pengaturan"); await tekan(p, "FITB: Menit"); await tab(p, "Live Coding"); expect("asked", /Perubahan Belum Disimpan/.test(await txt(p, D)), true); await click(p, `${D} button`, { hasText: "Tetap di Sini" }); expect("stays, with the number", [param(p, "bank"), await nilai(p, "FITB: Menit")], ["config", "16"]);
    await click(p, ".pan-rel a", { hasText: "Kandidat" }); expect("another part asks too", await until(() => n(p, D), 1), 1); await click(p, `${D} button`, { hasText: "Tetap di Sini" }); await p.goBack(); expect("Back is held", [await bilang(p, "Ada yang belum tersimpan. Simpan atau tutup dulu sebelum pindah."), param(p, "bank"), await nilai(p, "FITB: Menit")], [true, "config", "16"]);
    await click(p, ".pan-rel a", { hasText: "Kandidat" }); await click(p, `${D} button`, { hasText: "Buang Perubahan" }); expect("dropped and gone there", [await until(() => param(p, "bagian"), "kandidat"), config("parts,fitb,minutes")], ["kandidat", "15"]); await close();
  },
  /** Akademik and the Ketua only; the practice edition does not warn about keys that are open there anyway. */
  async hak() {
    const m = await siap(); sql("insert into rec_committee (edition_id,asisten_nim,division,is_koor,seated_by) values (1,'999000000027','logistik',false,'999000000001') on conflict do nothing"); const a = await start("asisten", URL0, { wait: ".pan-rel" }); await sleep(800); expect("Logistik has no bank", [await n(a.p, P), (await all(a.p, ".pan-rel a")).some((x) => /Bank Soal/.test(x))], [0, false]); await a.close();
    const l = await start("latihanPanel", URL0, { wait: P }); expect("practice: 40 built-in, no warning", [/40 bawaan/.test(await txt(l.p, P)), /Kuncinya bisa dibaca/.test(await txt(l.p, P))], [true, false]); await l.close();
  },
  /** 400 questions and long titles, on every width. */
  async banyak() {
    const m = await siap(); sql("insert into rec_question (edition_id,part,lang,format,title,body,answer,status,created_by,updated_by) select edition_id,part,lang,format,title||' '||i,body,answer,status,created_by,updated_by from rec_question, generate_series(1,9) i where edition_id=1; update rec_question set title=title||' '||repeat('judul yang panjang ',10) where edition_id=1 and title like '%7'");
    for (const w of [1920, 1366, 1100, 700, 390]) { const { p, close } = await m.buka({ w, h: 900 }); for (const x of ["logika", "livecode", "config"]) { await tab(p, { logika: "PU dan", livecode: "Live Coding", config: "Pengaturan" }[x]); for (const y of x === "config" ? ["Waktu", "Skor", "Pelanggaran"] : [""]) { if (y) await click(p, `${P} [data-lihat] button`, { hasText: y }); await sleep(250); expect(`${w} ${x} ${y}: nothing sticks out`, await wide(p), 0); } } await close(); }
  },
});
