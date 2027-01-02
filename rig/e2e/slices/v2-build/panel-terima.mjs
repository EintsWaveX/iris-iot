// Penerimaan in the panel: the final list, codes, confirming, accounts, closing the edition (phase 3k).
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-terima.mjs [scenario ...]
import { sebagai } from "./caas-kit.mjs";
import { all, click, expect, n, run, sql, start, toast, txt, until, wide } from "./kit.mjs";
import { aktifkan, asisten, baris, daftar, jan, kunci, mulai, senior, satu, umumkan, windowSet } from "./terima-kit.mjs";

const P = ".pan-pn", D = "dialog[open]", KEB = "[data-tindak]";
const hal = (pn = "", x = {}) => start("admin", `/recruitment/panel?bagian=penerimaan${pn && `&pn=${pn}`}`, { ...x, wait: `${P} [role=tab]` });
const tab = (p) => p.evaluate(() => document.querySelector(".pan-pn [role=tab][aria-selected=true]")?.id.slice(2));
const baca = (p, s) => txt(p, `${P} ${s}`);
const punya = async (p, s, teks) => (await txt(p, `${P} ${s}`)).includes(teks);
const aturan = () => { const { quota, closeDays, keep, keepUnit, autoClose, proposeDays, alumniYear } = JSON.parse(satu("select nilai from pengaturan where kunci='rec_cfg_penerimaan'")); return { quota, closeDays, keep, keepUnit, autoClose, proposeDays, alumniYear }; };
const li = (nama) => `${P} li:has(b:text-is("${nama}"))`, kodeIn = (nama) => `${li(nama)} input`;
const tahan = async (p, s) => { const b = await p.locator(s).boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(1500); await p.mouse.up(); };

await run({
  /** The list as it stands, with every stage; search, filter, sort. */
  async tinjau() {
    const { k } = await mulai(4); sql(`update rec_candidate set berkas_score=88 where id=${k[0].id}; update rec_candidate set berkas_score=95 where id=${k[1].id}; update rec_candidate set status='withdrawn' where id=${k[3].id}`); const { p, close } = await hal();
    expect("opens on the list", [await tab(p), await n(p, `${P} tbody tr`)], ["tinjau", 3]); expect("the counts", await all(p, `${P} .figs dd`), ["3", "0", "24"]); expect("who left is named", await punya(p, ".pan-pnmundur", "Dewi Contoh"), true); await click(p, `${P} thead button:has-text("Berkas")`); expect("best Berkas first", (await all(p, `${P} tbody .row11 b`))[0], "Bimo Contoh");
    await p.fill(`${P} input[type=search]`, "citra"); await until(() => n(p, `${P} tbody tr`), 1); await p.fill(`${P} input[type=search]`, "zzz"); await until(() => n(p, `${P} tbody tr`), 0); expect("nobody: said", await n(p, `${P} .sv`), 1); await p.fill(`${P} input[type=search]`, ""); await click(p, `${P} .seg button:has-text("Tidak Jadi")`); expect("nobody is Tidak Jadi", await n(p, `${P} .sv`), 1); await close();
  },
  /** Tidak Jadi with its reason, taken back from the toast and from the row. */
  async putusan() {
    const { admin, k } = await mulai(3); const { p, close } = await hal("tinjau"); const r = `${P} tr:has-text("Ayu Contoh")`; await click(p, `${r} ${KEB}`); expect("asks why", await txt(p, `${D} h2`), "Ayu Contoh Tidak Jadi?"); await click(p, `${D} label:has-text("Kuota")`); await click(p, `${D} .btn--danger`); await toast(p, "Ayu Contoh tidak jadi diterima."); await until(async () => (await baris(admin, k[0])).decision, "tolak"); expect("the row says why", (await txt(p, `${r} .status`)).includes("Kuota"), true); expect("the counts follow", (await all(p, `${P} .figs dd`)).slice(0, 2), ["2", "1"]);
    await click(p, ".toast button:has-text('Urungkan')"); await until(async () => (await baris(admin, k[0])).decision, "terima"); await admin("pn-decide", { id: k[1].id, decision: "tolak", reason: "Pleno", dari: "terima" }); await p.reload(); await p.waitForSelector(`${P} tbody tr`); await click(p, `${P} tr:has-text("Bimo Contoh") ${KEB}`); await until(async () => (await baris(admin, k[1])).decision, "terima"); await close();
  },
  /** A colleague decided in the meantime: nothing is written over it. */
  async basi() {
    const { admin, k } = await mulai(2); const { p, close } = await hal("tinjau"); await click(p, `${P} tr:has-text("Ayu Contoh") ${KEB}`); await admin("pn-decide", { id: k[0].id, decision: "tolak", reason: "Pleno", dari: "terima" }); await click(p, `${D} label:has-text("Kuota")`); await click(p, `${D} .btn--danger`); await toast(p, "Rekanmu baru saja mengubahnya. Lihat lagi, lalu ulangi bila perlu."); expect("theirs stands", (await baris(admin, k[0])).reason, "Pleno"); await close();
  },
  /** The target is a number to compare with, saved for everybody. */
  async target() {
    await mulai(2); const { p, close } = await hal("tinjau"); await click(p, `${P} button:has-text("Ubah Target")`); await click(p, `${D} .stepper button >> nth=0`); await click(p, `${D} .btn--primary`); await until(async () => (await all(p, `${P} .figs dd`))[2], "23"); expect("the rest of the rules stays", aturan(), { quota: 23, closeDays: 14, keep: 6, keepUnit: "bulan", autoClose: true, proposeDays: 7, alumniYear: 4 }); await close();
  },
  /** Codes typed, checked while typing, swapped, and kept while other tabs are looked at. */
  async kode() {
    const { admin, k } = await mulai(3); await admin("pn-codes", { items: [{ id: k[0].id, code: "AAA", dari: null }, { id: k[1].id, code: "BBB", dari: null }] }); const { p, close } = await hal("kode"); await p.fill(kodeIn("Ayu Contoh"), "bbb"); await until(() => txt(p, `${li("Ayu Contoh")} .fld__error`), "Sama dengan Bimo Contoh."); expect("cannot be saved", await p.locator(`${P} .savebar .btn--primary`).isDisabled(), true); await p.fill(kodeIn("Bimo Contoh"), "aaa"); await until(() => n(p, `${P} .fld__error`), 0); await p.fill(kodeIn("Citra Contoh"), "was"); await until(async () => (await txt(p, `${li("Citra Contoh")} .fld__error`)).startsWith("Sudah dipakai"), true);
    await click(p, `${li("Citra Contoh")} button:has-text("Usulkan")`); await until(() => n(p, `${P} .fld__error`), 0); const c = await p.inputValue(kodeIn("Citra Contoh")); await click(p, "#t-tinjau"); await click(p, "#t-kode"); expect("still typed", [await p.inputValue(kodeIn("Ayu Contoh")), await p.inputValue(kodeIn("Citra Contoh"))], ["BBB", c]); await click(p, `${P} .savebar .btn--primary`); await toast(p, "Kode tersimpan."); expect("swapped", [(await baris(admin, k[0])).code, (await baris(admin, k[1])).code, (await baris(admin, k[2])).code], ["BBB", "AAA", c]); expect("nothing left to save", await n(p, `${P} .savebar`), 0); await close();
  },
  /** A colleague changes the code somebody is typing over. */
  async kodeBasi() {
    const { admin, k } = await mulai(2); await admin("pn-codes", { items: [{ id: k[0].id, code: "AAA", dari: null }] }); const { p, close } = await hal("kode"); await p.fill(kodeIn("Ayu Contoh"), "ZZA"); await admin("pn-codes", { items: [{ id: k[0].id, code: "CCC", dari: "AAA" }] }); await until(async () => (await txt(p, `${li("Ayu Contoh")}`)).includes("Rekanmu mengganti kode ini menjadi CCC."), true, 15000); expect("typed letters stay, saving waits", [await p.inputValue(kodeIn("Ayu Contoh")), await p.locator(`${P} .savebar .btn--primary`).isDisabled()], ["ZZA", true]); await click(p, `${li("Ayu Contoh")} button:has-text("Tetap ZZA")`); await click(p, `${P} .savebar .btn--primary`); await until(async () => (await baris(admin, k[0])).code, "ZZA"); await close();
  },
  /** The CaAs choose their own code: what they asked for, who has chosen, and closing it. */
  async pilih() {
    const { admin, k } = await mulai(3);
    senior(1, "SNA");
    let { p, close } = await hal("kode");
    expect("before the announcement", await txt(p, `${P} [data-pilih]`), "Sesudah pengumuman, CaAs memilih kodenya sendiri selama 7 hari.");
    await click(p, `${li("Ayu Contoh")} button:has-text("Pilihan Lain")`);
    await p.fill(`${D} input`, "zed, ab"); await click(p, `${D} .btn--primary`);
    await until(() => txt(p, `${D} .fld__error`), "Isi paling banyak 5 kode, masing-masing tiga huruf.");
    await p.fill(`${D} input`, "zed, sna"); await click(p, `${D} .btn--primary`); await until(() => n(p, D), 0);
    await until(async () => (await txt(p, li("Ayu Contoh"))).includes("Juga meminta ZED, SNA"), true);
    await p.fill(kodeIn("Bimo Contoh"), "SNA");
    expect("whose code it is, and what becomes of it", (await txt(p, li("Bimo Contoh"))).includes("Kode Senior SNA, yang menjadi alumni begitu akun baru dibuat. Kodenya menjadi SNA-1."), true);
    await p.screenshot({ path: "../../.rig/shots/audit/v2-build/terima-kode-pilih.png" });
    await click(p, `${P} .savebar .btn:not(.btn--primary)`);
    await close();
    const a = await umumkan(admin);
    ({ p, close } = await hal("kode"));
    await k[0].ke("code-choose", { kode: "ZED" });
    await until(async () => (await txt(p, `${P} [data-pilih]`)).includes("1 dari 3 sudah memilih."), true, 15000);
    await p.screenshot({ path: "../../.rig/shots/audit/v2-build/terima-kode-sesudah.png" });
    expect("marked", (await txt(p, li("Ayu Contoh"))).includes("Dipilih sendiri"), true);
    await click(p, `${P} [data-pilih] + .btn`); await p.waitForSelector(`${D} [data-atur=proposeDays]`);
    for (let i = 0; i < 7; i++) await click(p, `${D} .stepper button >> nth=0`);
    await click(p, `${D} .btn--primary`); await until(() => txt(p, `${P} [data-pilih]`), "CaAs tidak bisa memilih kodenya sendiri. Kode di bawah yang dipakai.");
    expect("closed for them too", [(await k[1].ke("code-choose", { kode: "ZEE" })).kode, (await baris(a, k[0])).code], ["usul_ditutup", "ZED"]); await close();
  },
  /** The last question before the accounts: who becomes alumni, who stays, and who is left with Admin. */
  async alumni() {
    const { admin, k } = await mulai(2);
    const [kepala, tetap, pewaris] = [senior(1, "SNA", { tier: "pengelola", role: "kepala-ASO" }), senior(2, "SNB", { tier: "admin" }), senior(3, "SNC")];
    await admin("pn-codes", { items: [{ id: k[0].id, code: "SNC", dari: null }] });
    await umumkan(admin); const { p, close } = await hal("akun"); const baris = (nim) => `${D} [data-alumni="${nim}"]`;
    await click(p, `${P} button:has-text("Aktifkan 2 Akun")`); await p.waitForSelector(baris(kepala));
    expect("three leave, the role becomes empty", [await txt(p, `${D} h3`), (await txt(p, `${D} [role=status]`)).startsWith("Jabatan yang kosong: Kepala Divisi ASO. Admin yang tersisa: ")], ["3 asisten menjadi alumni", true]);
    expect("whose code goes to somebody new cannot stay", [await p.isDisabled(`${baris(pewaris)} input`), (await txt(p, baris(pewaris))).includes("Kodenya untuk Ayu Contoh")], [true, true]);
    await p.screenshot({ path: "../../.rig/shots/audit/v2-build/terima-alumni.png" });
    await click(p, `${baris(tetap)} input`); expect("one stays", [await txt(p, `${D} h3`), (await txt(p, `${D} [role=status]`)).includes("SNB")], ["2 asisten menjadi alumni", true]);
    await click(p, `${D} .btn--primary`); await until(() => n(p, ".pan-ray li"), 2, 8000);
    expect("done", [kepala, tetap, pewaris].map((nim) => satu(`select kode||':'||status from asisten where nim='${nim}'`)), ["SNA:alumni", "SNB:aktif", "SNC-1:alumni"]); await close();
  },
  /** As many as on 6 January: seventeen leave at once, and the buttons stay in reach. */
  async alumniBanyak() {
    const { admin } = await mulai(2); const kode = (i) => `S${String.fromCharCode(65 + i)}X`;
    for (let i = 0; i < 17; i++) senior(i + 1, kode(i));
    await umumkan(admin);
    for (const [w, h] of [[1920, 1080], [390, 844]]) {
      const { p, close } = await hal("akun", { w, h });
      await click(p, `${P} button:has-text("Aktifkan 2 Akun")`); await until(() => n(p, `${D} [data-alumni]`), 17);
      const b = await p.locator(`${D} .btn--primary`).boundingBox();
      expect(`${w}: all listed, the button on the screen, nothing sideways`, [await n(p, `${D} [data-alumni]`), b.y + b.height <= h, await wide(p)], [17, true, 0]);
      await p.screenshot({ path: `../../.rig/shots/audit/v2-build/terima-alumni-17-${w}.png` }); await close();
    }
  },
  /** Confirming: what is missing first, then the question, then who and when. */
  async konfirmasi() {
    const { admin, k } = await mulai(3); await admin("pn-decide", { id: k[2].id, decision: "tolak", reason: "Kuota", dari: "terima" }); const { p, close } = await hal("konfirmasi"); expect("the codes beside it", await n(p, `${P} .pan-pnkode li`), 2); await click(p, `${P} button:has-text("Konfirmasi Daftar")`); expect("says how many and when", [(await txt(p, `${D} .dlg__body, ${D} p`)).includes("2 CaAs diterima, 1 tidak jadi"), (await txt(p, `${D} .dlg__body, ${D} p`)).includes("6 Januari 2027, 12:00")], [true, true]); await click(p, `${D} .btn--primary`); await until(() => baca(p, ".gbanner").then((x) => x.startsWith("Dikonfirmasi")), true); expect("nobody has an account", asisten(k[0]), "");
    await click(p, "#t-tinjau"); expect("decisions stand", await n(p, `${P} ${KEB}`), 0); await click(p, "#t-konfirmasi"); await click(p, `${P} button:has-text("Buka Lagi Daftar")`); await click(p, `${D} .btn--primary`); await until(() => n(p, `${P} button:has-text("Konfirmasi Daftar")`), 1); expect("open again", (await daftar(admin)).terkunci, null); await close();
  },
  /** Not ready: no announcement, a clash, letters not saved yet. */
  async belumSiap() {
    const { admin, k } = await mulai(2); await admin("pn-codes", { items: [{ id: k[0].id, code: "AAA", dari: null }] }); sql("insert into asisten (nim,nama,kode,divisi_id,divisi_en) values ('999000009999','Orang Baru','AAA','Inti','Core')"); sql("delete from rec_event where edition_id=1 and kind='announcement' and stage='penerimaan'"); const { p, close } = await hal("konfirmasi"); expect("held back, with both reasons", [await p.locator(`${P} button:has-text("Konfirmasi Daftar")`).isDisabled(), await n(p, `${P} .pan-pncek .badge--warn`)], [true, 2]); await click(p, `${P} .pan-pncek button:has-text("Kode Asisten")`); expect("leads there", await tab(p), "kode"); await p.fill(kodeIn("Ayu Contoh"), "AYU"); await click(p, "#t-konfirmasi"); expect("typed but not saved", await punya(p, ".pan-pncek", "1 kode belum disimpan"), true); await close();
  },
  /** The accounts, the celebration, and what is left to do. */
  async akun() {
    const { admin, k } = await mulai(3); sql(`insert into asisten (nim,nama,kode,divisi_id,divisi_en,status) values ('${k[2].nim}','Citra Contoh','CIC','Inti','Core','alumni')`); await kunci(admin); let h = await hal("akun"); expect("waits for the announcement", [await n(h.p, `${P} button:has-text("Aktifkan")`), (await baca(h.p, ".sv")).includes("6 Januari 2027, 12:00")], [0, true]); await h.close(); jan("06T12:05"); h = await hal(); const { p, close } = h; expect("opens here now", await tab(p), "akun"); expect("one comes back", (await baca(p, ".pan-pnkode")).includes("aktif lagi"), true); await click(p, `${P} button:has-text("Aktifkan 3 Akun")`); await click(p, `${D} .btn--primary`);
    await until(() => n(p, ".pan-ray li"), 3, 8000); expect("two made, one back", [asisten(k[0]).endsWith(":aktif"), asisten(k[2])], [true, "CIC:aktif"]); await p.keyboard.press("Escape"); await until(() => n(p, ".pan-ray"), 0); expect("what comes next, and what was done", [await n(p, `${P} button:has-text("Aktifkan")`), await n(p, `${P} .pan-riwayat li`), await n(p, `${P} a[href*="/team"]`)], [0, 2, 1]); await click(p, `${P} button:has-text("Rayakan Lagi")`); await until(() => n(p, ".pan-ray li"), 3); await click(p, ".pan-ray .btn"); await until(() => n(p, ".pan-ray"), 0); await close();
  },
  /** After the announcement: one who says no, and undoing it all. */
  async batal() {
    const { admin, k } = await mulai(2); const a = await umumkan(admin); let { p, close } = await hal("tinjau"); await click(p, `${P} tr:has-text("Ayu Contoh") ${KEB}`); expect("only one reason is left", [await n(p, `${D} input[type=radio]`), (await txt(p, `${D} .dlg__body, ${D} p`)).includes("Pengumuman sudah terbuka")], [0, true]); await click(p, `${D} .btn--danger`); await until(async () => (await baris(a, k[0])).reason, "Mundur"); await aktifkan(a); await close(); ({ p, close } = await hal("akun")); expect("one account, not two", await n(p, `${P} .pan-pnkode li`), 1); await click(p, `${P} button:has-text("Batalkan Jadikan Asisten")`); await p.waitForSelector(`${D} input`); expect("opened envelopes are named", await n(p, `${D} input[type=checkbox]`), 1); await click(p, `${D} input[type=checkbox]`); await p.fill(`${D} input:not([type=checkbox])`, "penerimaan"); await click(p, `${D} .btn--danger, ${D} .btn--primary`); await until(async () => (await daftar(a)).terkunci, null); expect("the account is gone", asisten(k[1]), ""); await close();
  },
  /** The rules of closing, each saved into what stands by then. */
  async aturan() {
    await mulai(1); const { p, close } = await hal("tutup"); await click(p, `${P} button:has-text("Ubah Aturan")`); sql(`insert into pengaturan (kunci,nilai) values ('rec_cfg_penerimaan','{"quota":30,"closeDays":14,"retentionMonths":6,"autoClose":true,"proposeDays":7}') on conflict (kunci) do update set nilai=excluded.nilai`); await click(p, `${D} [data-atur=proposeDays] .stepper button >> nth=1`); await click(p, `${D} .switch`); await click(p, `${D} .btn--primary`); await until(() => n(p, D), 0); expect("a colleague's target stays, months stay months", aturan(), { quota: 30, closeDays: 14, keep: 6, keepUnit: "bulan", autoClose: false, proposeDays: 8, alumniYear: 4 }); expect("closes by hand only", await punya(p, ".figs", "Tidak otomatis"), true);
    // The period in days: switching keeps about the same length, then any number of days.
    const L = `${D} [data-atur=keep]`; await click(p, `${P} button:has-text("Ubah Aturan")`); await click(p, `${L} .seg button:has-text("hari")`); expect("six months are 180 days", await p.inputValue(`${L} input`), "180"); await p.screenshot({ path: "../../.rig/shots/audit/v2-build/terima-simpan.png" }); expect("as the notice says: no word", await n(p, `${L} .small`), 0); await p.fill(`${L} input`, "365"); expect("longer than the notice says", await until(() => txt(p, `${L} .small`), "Kebijakan Privasi menjanjikan paling lama 6 bulan. Ubah teksnya dulu kalau mau lebih lama."), "Kebijakan Privasi menjanjikan paling lama 6 bulan. Ubah teksnya dulu kalau mau lebih lama."); await p.screenshot({ path: "../../.rig/shots/audit/v2-build/terima-simpan-lama.png" }); await p.fill(`${L} input`, "0"); await click(p, `${D} .btn--primary`); await until(() => n(p, `${D} .fld__error`), 1); expect("not zero", await txt(p, `${D} .fld__error`), "Lama data disimpan: isi 1 sampai 1825 hari."); await p.fill(`${L} input`, "45"); await click(p, `${D} .btn--primary`); await until(() => n(p, D), 0); expect("kept for 45 days", [aturan().keep, aturan().keepUnit, await punya(p, ".figs", "45 hari sesudah ditutup")], [45, "hari", true]); await close();
  },
  /** Closing by holding, naming who still has no account; opened again. */
  async tutup() {
    const { admin } = await mulai(2); await umumkan(admin); const { p, close } = await hal("tutup"); expect("who is still without an account", await punya(p, ".gbanner", "2 CaAs yang diterima belum punya akun"), true); await tahan(p, `${P} .btn--hold`); await until(() => n(p, `${P} button:has-text("Buka Kembali Edisi")`), 1, 8000); await until(() => n(p, ".pan-rangka__kepala .gbanner"), 1, 15000);  await click(p, "#t-tinjau"); expect("read only", [await n(p, `${P} ${KEB}`), await n(p, `${P} button:has-text("Ubah Target")`)], [0, 0]); await click(p, "#t-akun"); expect("the accounts still can be made", await n(p, `${P} button:has-text("Aktifkan 2 Akun")`), 1); await click(p, "#t-tutup"); await click(p, `${P} button:has-text("Buka Kembali Edisi")`); await click(p, `${D} .btn--primary`); await until(() => n(p, `${P} .btn--hold`), 1, 8000); await close();
  },
  /** The CaAs's data goes only once its time is over, by hand, with the year typed. */
  async hapusData() {
    const { admin } = await mulai(2); const a = await umumkan(admin); await aktifkan(a); await a("pn-close", { confirm: true }); let { p, close } = await hal("tutup"); const K = `${P} [data-hapus]`; await until(() => n(p, K), 1); expect("too early: from when", [(await txt(p, `${K} [data-kapan]`)).startsWith("Bisa dihapus mulai "), await n(p, `${K} .btn`)], [true, 0]); await close();
    sql("update rec_edition set closed_at = now() - interval '7 months' where id=1"); ({ p, close } = await hal("tutup")); await click(p, `${K} .btn`); expect("asks, with how much", [(await txt(p, `${D} h2`)), /^\d+ CaAs/.test(await txt(p, `${D} [data-banyak]`))], ["Hapus data CaAs edisi ini?", true]); expect("not without the year", await p.$eval(`${D} .btn--danger`, (e) => e.disabled), true); await p.fill(`${D} input`, "2026"); await click(p, `${D} .btn--danger`); await until(() => Number(sql("select count(*) from rec_candidate where edition_id=1")), 0, 9000); await until(() => txt(p, `${K} [data-kapan]`), "Data CaAs edisi ini sudah dihapus."); expect("nothing more to press", await n(p, `${K} .btn`), 0); await close();
  },
  /** Final review 5: the edition before this one still holds its CaAs, and this one is open. */
  async edisiLama() {
    const { admin } = await mulai(2); const a = await umumkan(admin); await aktifkan(a); sql("update rec_edition set status='closed', closed_at = now() - interval '7 months' where id=1"); sql("insert into rec_edition (year,title,status) values (2027,'Oprec 2027','live')");
    const { p, close } = await hal("tutup"), K = `${P} [data-hapus="2026"]`; await until(() => n(p, K), 1); expect("only the older one, by its year", [await n(p, `${P} [data-hapus]`), /^Data \d+ CaAs edisi 2026 masih tersimpan$/.test(await txt(p, `${K} h3`)), await wide(p)], [1, true, 0]); await p.screenshot({ path: "../../.rig/shots/audit/v2-build/kelola/edisi-lama.png" });
    await click(p, `${K} .btn`); expect("asks for that year", [await txt(p, `${D} h2`), await p.$eval(`${D} .btn--danger`, (e) => e.disabled)], ["Hapus data CaAs edisi 2026?", true]); await p.fill(`${D} input`, "2026"); await click(p, `${D} .btn--danger`); expect("gone, and the card with it", [await until(() => Number(sql("select count(*) from rec_candidate where edition_id=1")), 0, 9000), await until(() => n(p, `${P} [data-hapus]`), 0)], [0, 0]); await close();
  },
  /** Everybody on the committee reads it; nobody passed yet; a lost connection. */
  async hanyaBaca() {
    const { admin, k } = await mulai(2); sql("insert into rec_committee (edition_id,asisten_nim,division,seated_by) values (1,'999000000027','acara','uji') on conflict do nothing"); let { p, close } = await start("asisten", "/recruitment/panel?bagian=penerimaan", { wait: `${P} [role=tab]` }); expect("reads, no buttons", [await n(p, `${P} tbody tr`), await n(p, `${P} ${KEB}`), await n(p, `${P} button:has-text("Ubah")`)], [2, 0, 0]); await click(p, "#t-kode"); expect("codes as text", [await n(p, `${P} input`), await punya(p, "", (await baris(admin, k[0])).code)], [0, true]); await click(p, "#t-konfirmasi"); expect("not theirs to confirm", await n(p, `${P} button:has-text("Konfirmasi Daftar")`), 0); await click(p, "#t-tutup"); expect("nor to close", await n(p, `${P} .btn--hold`), 0); await close();
    sql("update rec_stage_result set locked=false where stage='mengajar'"); ({ p, close } = await hal()); expect("nobody yet: why", (await baca(p, ".sv")).includes("Belum ada yang lolos Mengajar"), true); await close();
  },
  /** Final review 2: a code never saved is one a colleague can save first; what is typed next does not pass over it. */
  async kodeBaru() {
    const { admin, k } = await mulai(2); const { p, close } = await hal("kode"), beku = () => p.locator(`${P} .savebar .btn--primary`).isDisabled(); await p.fill(kodeIn("Ayu Contoh"), "ZZ"); await admin("pn-codes", { items: [{ id: k[0].id, code: "CCC", dari: null }] }); await until(async () => (await txt(p, li("Ayu Contoh"))).includes("menjadi CCC."), true, 15000); await p.fill(kodeIn("Ayu Contoh"), "ZZB"); expect("still said, still waiting", [(await txt(p, li("Ayu Contoh"))).includes("menjadi CCC."), await beku()], [true, true]); await click(p, `${li("Ayu Contoh")} button:has-text("Pakai CCC")`); expect("theirs", [await p.inputValue(kodeIn("Ayu Contoh")), await n(p, `${P} .savebar`)], ["CCC", 0]); await close();
  },
  /** Final review 4: an old Asisten whose code went to somebody else is shown as wrong, and gets another here. */
  async kodeLama() {
    const { admin, k } = await mulai(2); sql(`insert into asisten (nim,nama,kode,divisi_id,divisi_en,status) values ('${k[0].nim}','Ayu Contoh','AYU','Inti','Core','alumni'),('${k[1].nim}','Bimo Contoh','BIM','Inti','Core','aktif'),('999000009997','Orang Baru','AYU','Inti','Core','aktif'),('999000009996','Orang Lain','BIM','Inti','Core','aktif')`); const { p, close } = await hal("kode"); expect("both said", [(await txt(p, `${li("Ayu Contoh")} .fld__error`)).startsWith("Sudah dipakai"), (await txt(p, `${li("Bimo Contoh")} .fld__error`)).startsWith("Sudah dipakai"), await n(p, `${li("Bimo Contoh")} input`)], [true, true, 0]); await p.fill(kodeIn("Ayu Contoh"), "AYC"); await click(p, `${P} .savebar .btn--primary`); await until(async () => (await baris(admin, k[0])).code, "AYC"); await close();
  },
  /** An alumnus's code may be typed: the field says whose it was, and it is no mistake. */
  async kodeBekas() {
    const { admin, k } = await mulai(2); sql("insert into asisten (nim,nama,kode,divisi_id,divisi_en,status) values ('999000009998','Orang Lama','OLD','Inti','Core','alumni')"); const { p, close } = await hal("kode"); await p.fill(kodeIn("Ayu Contoh"), "old"); await until(async () => (await txt(p, li("Ayu Contoh"))).includes("Kode Orang Lama, yang sudah tidak di lab. Kodenya menjadi OLD-1 dan tidak bisa dipakai masuk lagi."), true); expect("no mistake", await n(p, `${li("Ayu Contoh")} .fld__error`), 0); await p.screenshot({ path: "../../.rig/shots/audit/v2-build/terima-kode-bekas-1920.png" }); expect("the note is under the row, the button stays beside the field", await p.locator(li("Ayu Contoh")).evaluate((x) => { const y = (e) => x.querySelector(e).getBoundingClientRect(); return [Math.abs(y("input").top + y("input").height / 2 - y(".btn").top - y(".btn").height / 2) < 4, y("p.small").top >= y("input").bottom]; }), [true, true]); await click(p, `${P} .savebar .btn--primary`); await until(async () => (await baris(admin, k[0])).code, "OLD"); expect("fits", await wide(p), 0); await close();
  },
  /** Final review 5 and 6: who joined after the confirm is named and confirmed on their own; the list opens again after the announcement too. */
  async susulan() {
    const { admin, k } = await mulai(3); sql(`update rec_candidate set status='withdrawn' where id=${k[2].id}`); const a = await umumkan(admin); sql(`update rec_candidate set status='approved' where id=${k[2].id}`); const { p, close } = await hal("akun"); expect("named", await punya(p, ".gbanner--warn", "Citra Contoh"), true); await click(p, `${P} .gbanner--warn button`); expect("leads there", await tab(p), "konfirmasi"); await click(p, `${P} .gbanner--warn button:has-text("Konfirmasi Susulan")`); await click(p, `${D} .btn--primary`); await until(async () => (await baris(a, k[2])).hasil, "lolos"); await until(() => n(p, `${P} .gbanner--warn`), 0);
    await click(p, "#t-akun"); await click(p, `${P} button:has-text("Buka Lagi Daftar")`); await p.waitForSelector(`${D} input`); await click(p, `${D} input[type=checkbox]`); await p.fill(`${D} input:not([type=checkbox])`, "penerimaan"); await click(p, `${D} .btn--danger, ${D} .btn--primary`); await until(async () => (await daftar(a)).terkunci, null); await close();
  },
  async ponsel() {
    const { admin } = await mulai(3); for (const v of ["tinjau", "kode", "konfirmasi", "tutup"]) { const { p, close } = await hal(v, { w: 390, h: 844 }); expect(`${v} fits`, await wide(p), 0); if (v === "tinjau") { await click(p, `${P} tr:has-text("Ayu Contoh") ${KEB}`); expect("the dialog opens", await n(p, D), 1); } await close(); } await umumkan(admin); const { p, close } = await hal("akun", { w: 390, h: 844 }); expect("akun fits", await wide(p), 0); await close();
  },
  /** English and the practice edition. */
  async lain() {
    await mulai(1); const { p, close } = await start("latihanPanel", "/en/recruitment/panel?bagian=penerimaan", { wait: `${P} [role=tab]` }); expect("in English", await txt(p, "#t-konfirmasi"), "Confirm"); await click(p, "#t-konfirmasi"); await click(p, `${P} button:has-text("Confirm the List")`); await click(p, `${D} .btn--primary`); await until(() => n(p, "#t-akun"), 1); await click(p, "#t-akun"); await until(() => n(p, `${P} .btn--primary`), 1); await click(p, `${P} .btn--primary`); await click(p, `${D} .btn--primary`); await until(() => n(p, ".pan-ray"), 1, 8000); await p.keyboard.press("Escape"); expect("practice says nobody was made", (await txt(p, P)).includes("Practice"), true); await close();
  },
  /** Asisten and CaAs who asked for a code, in one list: give one, refuse, set one for who did not ask, close. */
  async minta() {
    const { admin, k } = await mulai(2); const was = await sebagai("asisten"); const shot = (p, x) => p.screenshot({ path: `../../.rig/shots/audit/v2-build/terima-minta-${x}.png`, fullPage: true });
    const { p, close } = await hal("kode"); const state = () => p.getAttribute(`${P} [data-window]`, "data-window"), req = (x) => `${P} [data-request="${x}"]`;
    await until(state, "closed"); await shot(p, "tutup");
    await click(p, `${P} button:has-text("Atur Waktu")`); await shot(p, "waktu"); await p.fill(`${D} input[type=datetime-local] >> nth=0`, "2027-01-04T08:00"); await p.fill(`${D} input[type=datetime-local] >> nth=1`, "2027-01-03T08:00"); await click(p, `${D} .btn--primary`); await until(() => txt(p, `${D} .fld__error`), "Isi waktu dibuka, dan waktu ditutup sesudahnya."); expect("an end before the start", await txt(p, `${D} .fld__error`), "Isi waktu dibuka, dan waktu ditutup sesudahnya.");
    await p.fill(`${D} input[type=datetime-local] >> nth=1`, "2027-01-20T17:00"); await click(p, `${D} .btn--primary`); expect("not before an odd semester", await until(state, "odd"), "odd"); await click(p, `${P} button:has-text("Atur Waktu")`); await p.locator(`${D} [role=switch]`).uncheck(); await click(p, `${D} .btn--primary`); expect("open", await until(state, "open"), "open"); expect("until when", (await txt(p, `${P} [data-window]`)).includes("sampai Rabu, 20 Januari 2027, 17:00 WIB"), true);
    await admin("code-ask", { wanted: ["ZOO"] }); const me = (await admin("code-list")).people.find((x) => x.mine), own = { nim: me.nim, dari: me.kode, wanted: ["ZOO"] }; await until(() => n(p, req(me.nim)), 1, 15000);
    expect("my own: I see it, and cannot decide it", [await p.isDisabled(`${req(me.nim)} button:has-text("ZOO")`), await n(p, `${req(me.nim)} button:has-text("Tolak")`), (await txt(p, req(me.nim))).includes("Menunggu keputusan Panitia lain")], [true, 0, true]); await shot(p, "sendiri");
    expect("nor past the page", [(await admin("code-decide", { ...own, code: "ZOO" })).kode, (await admin("code-decide", { ...own, reason: "x" })).kode], ["kode_sendiri", "kode_sendiri"]); await admin("code-ask", { wanted: [] }); await until(() => n(p, req(me.nim)), 0, 15000);
    await was("code-ask", { wanted: ["ZED", "ZEE"] }); await admin("pn-wanted", { id: k[0].id, wanted: ["ZED", "ZAK", "WAS"] }); await until(() => n(p, `${P} [data-request]`), 2, 15000); expect("both in one list", await n(p, `${P} [data-request]`), 2); expect("one that is taken cannot be given", await p.isDisabled(`${req(`c${k[0].id}`)} button:has-text("WAS")`), true); await shot(p, "1920");
    await click(p, `${req("999000000027")} button:has-text("ZED")`); await toast(p, "Kode Wulan Anggota ASO sekarang ZED."); expect("given", await until(() => satu("select kode from asisten where nim='999000000027'"), "ZED"), "ZED"); expect("no longer for the other", await until(() => p.isDisabled(`${req(`c${k[0].id}`)} button:has-text("ZED")`), true), true);
    await click(p, `${req(`c${k[0].id}`)} button:has-text("Tolak")`); await click(p, `${D} .btn--primary`); expect("a reason is needed", await n(p, `${D} .fld__error`), 1); await p.fill(`${D} input`, "Mirip kode lain"); await click(p, `${D} .btn--primary`); expect("refused, and said in the list below", [await until(() => n(p, `${P} [data-request]`), 0), (await baris(admin, k[0])).refused, await until(async () => (await txt(p, li("Ayu Contoh"))).includes("ZED, ZAK, WAS ditolak"), true)], [0, "Mirip kode lain", true]);
    await click(p, `${P} button:has-text("Tetapkan Kode")`); await p.selectOption(`${D} select`, "999000000027"); await p.fill(`${D} input`, "rko"); await shot(p, "tetapkan"); await click(p, `${D} .btn--primary`); expect("taken", await until(() => txt(p, `${D} .fld__error`), "Kode itu sudah dipakai."), "Kode itu sudah dipakai."); await p.fill(`${D} input`, "was"); await click(p, `${D} .btn--primary`); expect("set", await until(() => satu("select kode from asisten where nim='999000000027'"), "WAS"), "WAS");
    await click(p, `${P} button:has-text("Tutup Sekarang")`); expect("closed by hand", [await until(state, "closed"), (await was("code-ask", { wanted: ["ZOE"] })).kode], ["closed", "usul_ditutup"]); expect("fits", await wide(p), 0); await close();
  },
  /** The same list on a phone, and the page before anybody passed. */
  async mintaPonsel() {
    const { admin, k } = await mulai(2); await windowSet(admin, { opens: "2027-01-04T01:00:00.000Z", oddOnly: false }); const was = await sebagai("asisten"); await was("code-ask", { wanted: ["ZED", "ZEE", "ZEG"] }); await admin("pn-wanted", { id: k[0].id, wanted: ["ZAK", "ZAP"] }); let { p, close } = await hal("kode", { w: 360, h: 740 }); await until(() => n(p, `${P} [data-request]`), 2); expect("360 fits", await wide(p), 0); await p.screenshot({ path: "../../.rig/shots/audit/v2-build/terima-minta-360.png", fullPage: true }); await close();
    sql("delete from rec_stage_result where stage='mengajar'"); ({ p, close } = await hal("kode")); expect("nobody passed: the requests are there", [await until(() => n(p, `${P} [data-request]`), 1), await n(p, `${P} .sv`)], [1, 0]); await close();
  },
});
