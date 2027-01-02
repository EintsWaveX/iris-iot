// "Saya CaAs" on the sign-in page, the CaAs in the recruitment header, and the code in the Panitia's hands (phase 3a).
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/caas-masuk.mjs [scenario ...]
import { all, click, clock, expect, fresh, n, run, sql, start, toast, txt, until, wide } from "./kit.mjs";
import { api, caasBaru, sebagai } from "./caas-kit.mjs";

const M = ".login9", D = "[role=dialog]";
const salah = (p) => all(p, `${M} [role=alert]`), isi = (p) => p.$$eval(`${M} .kd4 input`, (x) => x.map((e) => e.value).join("")), alamat = (p) => { const u = new URL(p.url()); return u.pathname + u.search; };
const kirim = (p) => click(p, `${M} button[type=submit]`), nyala = (p) => click(p, `${M} .switch input`);
const kode = async (p, k) => { await p.click("#login-caas-0"); await p.keyboard.type(k); };
const mulai = async (nim = "101012300121") => { fresh(); clock("20:00"); const admin = await sebagai("admin"); return { admin, nim, c: await caasBaru(admin, nim, { nama: "Calon Masuk", prodi: "tt" }) }; };

await run({
  async masuk() {
    const { nim, c } = await mulai(); const { p, close } = await start("guest", "/login", { wait: `${M} .switch` });
    expect("off, as drawn", [await txt(p, `${M} .switch`), await p.isChecked(`${M} .switch input`), await n(p, "#login-caas-0")], ["Saya CaAs Peserta Open Recruitment masuk dengan Kode CaAs dari Panitia.", false, 0]); await nyala(p);
    expect("on: a letter and two digits", [await p.$$eval(`${M} .kd4 input`, (x) => x.map((e) => `${e.getAttribute("aria-label")} ${e.inputMode}`)), await txt(p, "#login-caas-ket"), await wide(p)], [["Huruf jurusan ", "Angka ke-1 numeric", "Angka ke-2 numeric"], "Huruf jurusan lalu dua angka: E Elektro, T Telekomunikasi, B Biomedis. Contoh T07.", 0]);
    await kirim(p); expect("the NIM first", await salah(p), ["Isi NIM dulu."]); await p.fill("#login-nim", nim); await kode(p, "t4"); await kirim(p); expect("a code that is not whole", await salah(p), ["Kode CaAs berisi huruf jurusan (E, T atau B) lalu dua angka."]); expect("the boxes say so too", await n(p, `${M} .kd4 input[aria-invalid=true]`), 3);
    const lain = c.kode === "T00" ? "T01" : "T00"; await kode(p, lain); expect("typed over", await isi(p), lain); await kirim(p); await until(() => salah(p), ["NIM atau Kode CaAs tidak cocok."]); expect("a wrong code", await salah(p), ["NIM atau Kode CaAs tidak cocok."]); await kirim(p); await p.waitForTimeout(300); await kirim(p);
    await until(async () => /Coba lagi dalam \d+ detik\.$/.test((await salah(p))[0]), true); expect("the wait is told", (await salah(p))[0].replace(/\d+/, "N"), "Terlalu banyak kode salah. Coba lagi dalam N detik."); await nyala(p); expect("off again: a praktikan's page", [await salah(p), await n(p, "#login-caas-0")], [[], 0]); await close();
    sql("delete from percobaan_masuk"); const g = await start("guest", "/login?next=/modules/2", { wait: `${M} .switch` }); await nyala(g.p); await g.p.fill("#login-nim", nim); await kode(g.p, c.kode.toLowerCase()); await g.p.keyboard.press("Enter");
    await until(() => alamat(g.p), "/recruitment"); expect("Enter signs in, to the recruitment side", alamat(g.p), "/recruitment"); await g.p.waitForSelector("header .avatar"); await g.close();
  },

  /** ?caas=1: from a recruitment page, and with a practicum sign-in in the same browser. */
  async kembali() {
    const { nim, c } = await mulai(); const ke = "/recruitment/hadir?contoh=1"; const { p, close } = await start("praktikanLihat", `/login?caas=1&next=${encodeURIComponent(ke)}`, { wait: "#login-caas-0" });
    expect("a praktikan signed in here can still sign in as a CaAs", [new URL(p.url()).pathname, await p.isChecked(`${M} .switch input`)], ["/login", true]); await p.fill("#login-nim", nim); await kode(p, c.kode); await kirim(p); await until(() => alamat(p), ke); expect("and is back where they were", alamat(p), ke);
    await p.goto(new URL("/login?caas=1", p.url()).href); await until(() => alamat(p), "/recruitment"); expect("already a CaAs: straight on", alamat(p), "/recruitment"); await p.goto(new URL("/dashboard", p.url()).href); expect("the practicum sign-in is untouched", new URL(p.url()).pathname, "/dashboard"); await close();
    const g = await start("guest", "/recruitment", { wait: "header .btn--primary" }); await click(g.p, "header .btn--primary"); await g.p.waitForSelector("#login-caas-0"); expect("Masuk in the recruitment header", alamat(g.p), "/login?next=%2Frecruitment&caas=1"); await g.close();
    const en = await start("guest", "/en/login?caas=1", { wait: "#login-caas-0", w: 390, h: 844 }); expect("in English, on a phone", [await txt(en.p, `${M} .switch b`), await txt(en.p, "#login-caas-ket"), await wide(en.p)], ["I am a CaAs", "Your programme's letter, then two digits: E Elektro, T Telekomunikasi, B Biomedis. For example T07.", 0]); await en.close();
  },

  /** No edition for this visitor, a changed setting, a locked account. */
  async lain() {
    // a jurusan somebody has cannot be taken out, so all three stay and Elektro gets another letter
    const jurusan = (te) => [{ prodi: "te", huruf: te, nama: "Teknik Elektro" }, { prodi: "tt", huruf: "T", nama: "Teknik Telekomunikasi" }, { prodi: "bm", huruf: "B", nama: "Teknik Biomedis" }];
    const { admin, nim, c } = await mulai(); await admin("setting-save", { key: "kodeCaas", value: { digit: 3, jurusan: jurusan("L") } }); const { p, close } = await start("guest", "/login?caas=1", { wait: "#login-caas-0" });
    expect("the setting decides the boxes and the words", [await n(p, `${M} .kd4 input`), await txt(p, "#login-caas-ket")], [4, "Huruf jurusan lalu tiga angka: L Elektro, T Telekomunikasi, B Biomedis. Contoh T007."]); await admin("setting-save", { key: "kodeCaas", value: { digit: 2, jurusan: jurusan("E") } });
    for (let i = 0; i < 10; i++) sql(`insert into percobaan_masuk (nim,ip,jenis,berhasil,pada) values ('${nim}','x','oprec',false,'2026-12-01T19:00:00+07')`); await p.fill("#login-nim", nim); await kode(p, c.kode); expect("a code of before the change fits", await isi(p), c.kode); await kirim(p); await until(() => salah(p), ["Akunmu terkunci karena kodenya terlalu sering salah. Minta Panitia membukanya."]); expect("locked", (await salah(p)).length, 1);
    const jejaring = "Terlalu banyak kode salah dari jaringan ini, bukan hanya darimu. Coba lagi dalam 10 menit, pakai jaringan lain, atau minta Panitia membuka kuncimu."; await p.route("**/account-signin", (r) => r.fulfill({ status: 429, json: { ok: false, kode: "terlalu_sering", detik: 600, jaringan: true } })); await kirim(p); await until(() => salah(p), [jejaring]); expect("others on the same network did it: nobody is blamed", await salah(p), [jejaring]); await p.unroute("**/account-signin");
    await admin("visibility", { hidden: true }); await p.goto(new URL("/login?caas=1", p.url()).href); await until(() => salah(p), ["Open Recruitment sedang tidak dibuka."]); expect("hidden: said, and nothing to switch", [(await salah(p)).length, await n(p, `${M} .switch`)], [1, 0]); await p.goto(new URL("/login", p.url()).href); await p.waitForTimeout(700); expect("without asking: not a word about it", [await n(p, `${M} .switch`), await salah(p)], [0, []]); await close();
  },

  /** The header of a CaAs, and out again. */
  async kepala() {
    const { nim, c } = await mulai(); const { p, close } = await start("guest", "/login?caas=1", { wait: "#login-caas-0" }); await p.fill("#login-nim", nim); await kode(p, c.kode); await kirim(p); await until(() => alamat(p), "/recruitment"); await p.waitForSelector("header .avatar"); await click(p, "header .avatar");
    expect("who, with the code", await txt(p, ".menu__who"), `Calon Masuk CaAs · ${nim} · ${c.kode}`); expect("no password to change", (await all(p, ".menu__link")).some((x) => /Sandi/i.test(x)), false); await click(p, ".menu__link", { hasText: "Keluar" }); await until(() => alamat(p), "/"); expect("out, and on the front page", [alamat(p), (await p.evaluate(() => fetch("/api/recruitment/account").then((r) => r.json()))).account], ["/", null]); await close();
  },

  /** An Asisten whose sign-in ended on a recruitment page. */
  async habis() {
    const G = "dialog.dlg[open]"; fresh(); clock("20:00"); const { p, close } = await start("admin", "/recruitment/panel", { wait: "header" }); await p.context().clearCookies(); await p.evaluate(() => window.dispatchEvent(new Event("iris:sesi-habis"))); await p.waitForSelector(G);
    expect("said at once", (await txt(p, G)).startsWith("Kamu sudah keluar"), true); await click(p, `${G} .btn--primary`); await p.waitForSelector("#login-nim"); expect("to the sign-in, and back after", alamat(p), "/login?next=%2Frecruitment%2Fpanel&ulang=1"); await close();
  },
});
