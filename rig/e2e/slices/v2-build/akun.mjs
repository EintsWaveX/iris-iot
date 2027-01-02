// Phase 2, page 12c: Akun (/account), docs/superpowers/plans/2026-12-23-v2-phase2-akun.md.
//   cd rig/e2e && RIG_INSTANCE=1 RIG_DIST=… node slices/v2-build/akun.mjs [scenario…]
import { createHash, generateKeyPairSync } from "node:crypto";
import { all, click, clock, dlg, expect, fresh, n, rig, run, sql, start, toast, txt, until, wide } from "./kit.mjs";

const SHOT = "../../.rig/shots/audit/v2-build/";
const foto = (p, nama, fullPage = true) => p.screenshot({ path: `${SHOT}akun-${nama}.png`, fullPage });
const WAS = "999000000027", ALDI = "999100000061";
const siap = { wait: ".akun [role=tab]" };
/** Every answer of one API replaced; `null` makes it fail. */
const palsu = (p, jalur, isi) => p.route(jalur, (r) => (isi === null ? r.fulfill({ status: 500, json: { ok: false } }) : r.fulfill({ json: isi })));
const kartu = (p, judul) => p.locator(".akun .card, .prk .card", { has: p.locator("h2", { hasText: judul }) });
const isiKartu = (p, judul) => kartu(p, judul).first().innerText().then((x) => x.replace(/\s+/g, " "), () => null);
const satuKode = () => sql(`select wanted from code_request where nim='${WAS}'`);
const tabKini = (p) => txt(p, ".akun [aria-selected=true]");
const kolom = (p, label) => p.getByLabel(label, { exact: true });
const dlgTeks = (p, x) => txt(p, "dialog.dlg[open]").then((t) => !!t?.includes(x));
const lebar = (p) => p.evaluate(() => { const k = [...document.querySelectorAll(".akun .gpanel .card")].map((e) => e.getBoundingClientRect()); return Math.max(...k.map((r) => r.right)) - Math.min(...k.map((r) => r.left)); });

/** Approves a throwaway PC key, as an Admin does in Sumber SeeLabs; `salah` names another fingerprint. */
const kunciPc = (salah) => {
  const spki = generateKeyPairSync("rsa", { modulusLength: 3072 }).publicKey.export({ type: "spki", format: "der" });
  const sidik = createHash("sha256").update(spki).digest("hex").slice(0, 32).toUpperCase().match(/.{4}/g).join(":");
  sql(`insert into pengaturan (kunci,nilai) values ('seelabs_kunci','${JSON.stringify({ serverId: 1, spki: spki.toString("base64"), sidik: salah ? sidik.replace(/^..../, "0000") : sidik })}') on conflict (kunci) do update set nilai=excluded.nilai`);
};

await run({
  /** Four cards: pay, attendance, my week, what the students said. */
  async ringkasan() {
    fresh(); clock("12:30"); sql(`delete from transfer where nim='${WAS}' and periode='2026-11' and jenis='balik'`);
    let { p, close } = await start("asisten", "/account", siap);
    expect("who", [await txt(p, ".akun h1"), await txt(p, ".akun-av"), (await txt(p, ".akun .ph")).includes(`NIM ${WAS}`)], ["Wulan Anggota ASO", "WAS", true]);
    expect("four tabs", [await all(p, ".akun [role=tab]"), await tabKini(p)], [["Ringkasan", "Hak Saya", "Keamanan", "SeeLabs"], "Ringkasan"]);
    await until(() => n(p, ".akun .card"), 4);
    expect("four cards", await all(p, ".akun .card h2"), ["Pendapatan", "Kehadiranku", "Minggu Ini", "Umpan Balik Untukmu"]);
    const uang = await until(() => isiKartu(p, "Pendapatan"), undefined);
    expect("the semester", [uang.includes("Rp117.000,00"), uang.includes("Rp130.000,00")], [true, true]);
    expect("the cash fund still owed for November (B15)", /Transfer balik ke Kas IRIS · uang kas 10% · November 2026 Belum Rp13\.000,00/.test(uang), true);
    expect("attendance", (await isiKartu(p, "Kehadiranku")).includes("Tidak ada potongan"), true);
    expect("my week", /Rabu 06\.?:?30/.test(await isiKartu(p, "Minggu")), true);
    const fb = await isiKartu(p, "Umpan Balik"); expect("feedback with its words", [fb.includes("/5"), fb.includes("Cepat membantu")], [true, true]);
    expect("1920: filled, nothing sticks out", [await wide(p), (await lebar(p)) > 1700], [0, true]); await foto(p, "ringkasan");
    await click(p, ".akun .ph .btn", { hasText: "Tampilan" }); expect("Tampilan opens the panel", await until(() => n(p, ".menu").then((x) => x > 0), true), true);
    await close();
    ({ p, close } = await start("asisten", "/account", { ...siap, w: 390, h: 844, theme: "light" })); expect("390: nothing sticks out", await wide(p), 0); await foto(p, "ringkasan-hp"); await close();
  },

  /** What I may do, from where, and what was changed. */
  async hak() {
    fresh(); clock("12:30"); const { p, close } = await start("asisten", "/account?tab=hak", siap);
    expect("the address opens the tab", await tabKini(p), "Hak Saya");
    const baris = () => all(p, ".akun-hak li");
    expect("eleven rights", (await baris()).length, 11);
    const satu = async (x) => (await baris()).find((b) => b.startsWith(x));
    expect("my slot, from my division, no", [/Slotmu/i.test(await satu("Pasangan")), (await satu("Kelola TP")).includes("dari Divisi ASO"), /Tidak/i.test(await satu("Kendali Server"))], [true, true, true]);
    expect("nothing changed yet", (await isiKartu(p, "Riwayat Hak")).includes("Hakmu belum pernah diubah Admin."), true);
    sql(`update asisten set hak_override='{"server":true}' where nim='${WAS}'`);
    sql(`insert into audit (aktor_nim,aksi,detail) values ('999000000001','tim_ubah','{"nim":"${WAS}","hakOverride":{"server":true}}')`);
    await p.reload({ waitUntil: "domcontentloaded" }); await until(() => n(p, ".akun-hak li"), 11);
    expect("an Admin gave one: who, there and in the trail", [await until(async () => /diberi .*\(RKO\)/.test(await satu("Kendali Server")), true), /Kendali Server diberi oleh .*\(RKO\)/.test(await isiKartu(p, "Riwayat Hak"))], [true, true]);
    expect("1920: filled", [await wide(p), (await lebar(p)) > 1700], [0, true]); await foto(p, "hak"); await close();
  },

  /** A failed load says so and can be tried again (B14). */
  async gagal() {
    fresh(); clock("12:30"); let { p, close } = await start("asisten", "/account", { ...siap, before: async (p) => { for (const x of ["**/api/session/beranda*", "**/api/session/feedback*", "**/api/session/hadirrekap*", "**/api/session/bayar*"]) await palsu(p, x, null); } });
    await until(() => n(p, ".akun .linkbtn, .akun .card .btn--small"), 4);
    for (const x of ["Pendapatan", "Kehadiranku", "Minggu", "Umpan Balik"]) expect(`${x} says it failed`, /belum bisa dimuat|gagal|belum termuat/i.test(await isiKartu(p, x)), true);
    await p.unrouteAll({ behavior: "ignoreErrors" }); await kartu(p, "Pendapatan").getByRole("button", { name: "Coba Lagi" }).click(); expect("tried again: the pay is there", await until(async () => (await isiKartu(p, "Pendapatan")).includes("Rp117.000,00"), true), true);
    await kartu(p, "Kehadiranku").getByRole("button", { name: "Coba Lagi" }).click(); expect("and the attendance", await until(async () => (await isiKartu(p, "Kehadiranku")).includes("Tidak ada potongan"), true), true); await close();
    ({ p, close } = await start("asisten", "/account?tab=hak", { ...siap, before: (p) => palsu(p, "**/api/session/tim?nim=*", null) }));
    expect("the trail failed, not empty", [await until(() => kartu(p, "Riwayat Hak").getByRole("button", { name: "Coba Lagi" }).count(), 1), (await isiKartu(p, "Riwayat Hak")).includes("belum pernah")], [1, false]); await close();
    ({ p, close } = await start("asisten", "/account?tab=seelabs", { ...siap, before: async (p) => { await palsu(p, "**/api/session/robot*", null); await palsu(p, "**/api/session/tim", null); } }));
    expect("SeeLabs: both cards say so", await until(() => p.getByRole("button", { name: "Coba Lagi" }).count(), 2), 2); await close();
  },

  /** An Inti member who teaches nothing: every card reads as normal. */
  async inti() {
    fresh(); clock("12:30"); const { p, close } = await start("admin", "/account", { ...siap, before: async (p) => {
      await p.route("**/api/session/beranda*", async (r) => { const res = await r.fetch(), d = await res.json(); await r.fulfill({ response: res, json: { ...d, mingguSaya: [] } }); });
      await palsu(p, "**/api/session/feedback*", { ok: true, ringkasan: { jumlah: 0, rataRata: null, sebaran: [0, 0, 0, 0, 0], chips: [], komentar: [], sejakBulanLalu: 0 } });
      await p.route("**/api/session/bayar*", async (r) => { const res = await r.fetch(), d = await res.json(); await r.fulfill({ response: res, json: { ...d, units: [], potongan: [], sisa: [], transfer: [] } }); });
    } });
    await until(() => n(p, ".akun .card"), 4);
    expect("said in words", [(await isiKartu(p, "Pendapatan")).includes("Belum ada kelompok yang kamu nilai"), (await isiKartu(p, "Minggu")).includes("tidak punya slot tetap"), (await isiKartu(p, "Umpan Balik")).includes("Belum ada umpan balik")], [true, true, true]);
    await foto(p, "inti"); await close();
  },

  /** The password: the address, the fields, every refusal, the lockout. */
  async sandi() {
    fresh(); clock("12:30"); const { p, close } = await start("asisten", "/account#sandi", siap);
    expect("#sandi opens Keamanan, the cursor in its first field", [await tabKini(p).then((x) => x.startsWith("Keamanan")), await until(() => p.evaluate(() => document.activeElement?.getAttribute("autocomplete")), "current-password")], [true, "current-password"]);
    expect("still the starting password", (await isiKartu(p, "Ganti Kata Sandi")).includes("Kamu masih memakai sandi awal."), true);
    expect("the shared lockout is said before", /masuk/.test(await isiKartu(p, "Ganti Kata Sandi")), true); await foto(p, "sandi");
    const isi = async (a, b, c) => { await kolom(p, "Sandi sekarang").fill(a); await kolom(p, "Sandi baru").fill(b); await kolom(p, "Ulangi sandi baru").fill(c); await click(p, ".akun .btn--primary", { hasText: "Simpan Sandi" }); };
    const galat = () => txt(p, ".akun .fld__error");
    await isi("salah-ini", "pendek", "pendek"); expect("too short", await until(galat, "Sandi baru minimal 8 karakter."), "Sandi baru minimal 8 karakter.");
    await isi("salah-ini", "Fiktif-2026", "Fiktif-2027"); expect("not the same", await until(galat, "Kedua sandi baru tidak sama."), "Kedua sandi baru tidak sama.");
    await isi("salah-ini", "Fiktif-2026", "Fiktif-2026"); expect("the old one is wrong", (await until(galat, "Sandi sekarang salah."))?.startsWith("Sandi sekarang salah."), true);
    expect("and what more of them costs", (await galat())?.includes("mengunci akunmu 15 menit"), true);
    expect("what I typed stays", await kolom(p, "Sandi baru").inputValue(), "Fiktif-2026");
    await isi(`${WAS}rig`, "Fiktif-2026", "Fiktif-2026"); expect("saved, the fields empty, the note gone", [await toast(p, "Kata sandi diganti."), await kolom(p, "Sandi sekarang").inputValue(), await until(async () => (await isiKartu(p, "Ganti Kata Sandi")).includes("sandi awal."), false)], ["Kata sandi diganti.", "", false]);
    for (let i = 0; i < 12; i++) { await isi("salah-ini", "Fiktif-2028", "Fiktif-2028"); if (/Terlalu banyak/.test((await until(galat, undefined, 1500)) ?? "")) break; await until(() => p.locator(".akun .btn--primary[aria-busy]").count(), 0); }
    expect("locked: sign-in too, and for how long", /Terlalu banyak percobaan.*15 menit.*masuk/i.test(await galat()), true);
    await click(p, ".akun [role=tab]", { hasText: "Ringkasan" }); expect("another tab leaves the hash", p.url().endsWith("/account"), true); await close();
  },

  /** My account name. */
  async seelabs() {
    fresh(); clock("12:30"); const { p, close } = await start("asisten", "/account?tab=seelabs", siap);
    const nama = kolom(p, "Nama akun SeeLabs"); await until(() => nama.isEnabled(), true);
    await nama.fill("  wulan.sampel "); await kartu(p, "Akun SeeLabs").getByRole("button", { name: "Simpan" }).click();
    expect("saved", [await toast(p, "Akun SeeLabs disimpan."), sql(`select seelabs_akun from asisten where nim='${WAS}'`)], ["Akun SeeLabs disimpan.", "wulan.sampel"]);
    expect("the guide", await kartu(p, "Akun SeeLabs").getByRole("link", { name: "Cara Pakai" }).getAttribute("href"), "/session#seelabs");
    expect("1920: filled", [await wide(p), (await lebar(p)) > 1700], [0, true]); await foto(p, "seelabs");
    await nama.fill("belum.disimpan"); await click(p, ".akun [role=tab]", { hasText: "Ringkasan" });
    expect("leaving asks", await until(() => n(p, "dialog.dlg[open]"), 1), 1); await close();
    // Every way here to repair the SeeLabs password opens the robot's card, not Ringkasan.
    sql(`insert into seelabs_tugas (jenis,akun_nim,oleh,isi,status,galat_kode,jalan_pada,dibuat) values ('jaga','${WAS}','${WAS}','{}','gagal','ditolak','2026-12-01T05:00:00Z','2026-12-01T05:00:00Z')`); sql(`update seelabs_akses set status='ditolak' where nim='${WAS}'`);
    const k = await start("asisten", "/session", { wait: "main" });
    await k.p.locator("main a", { hasText: "Masukkan Ulang" }).first().click(); await k.p.waitForURL("**/account*"); expect("Masukkan Ulang lands on the robot's card", await until(() => n(k.p, ".akun-robot"), 1), 1);
    await k.p.goto(`${new URL(k.p.url()).origin}/session#seelabs`); await k.p.locator("dialog[open] a", { hasText: "Buka Akun" }).click(); await k.p.waitForURL("**/account*"); expect("and so does the guide", await until(() => n(k.p, ".akun-robot"), 1), 1); await k.close();
  },

  /** The robot's card in each state; the connect dialog. */
  async robot() {
    fresh(); clock("12:30"); let { p, close } = await start("asisten", "/account?tab=seelabs", siap);
    const judul = () => txt(p, ".akun-robot h2"), tombol = () => all(p, ".akun-robot .acts .btn");
    await until(judul); expect("connected", [await judul(), await tombol()], ["Robot SeeLabs Terhubung", ["Uji Lagi", "Ganti Kata Sandi", "Putuskan"]]);
    await click(p, ".akun-robot .btn", { hasText: "Uji Lagi" }); expect("tested again", [await toast(p, "Diantre. PC Server mencoba masuk pada denyut berikutnya."), await until(async () => (await tombol())[0], "Sedang Menguji…")], ["Diantre. PC Server mencoba masuk pada denyut berikutnya.", "Sedang Menguji…"]);
    for (const [st, mau, t] of [["ditolak", "SeeLabs Menolak Kata Sandinya", ["Masukkan Ulang", "Putuskan"]], ["kunci_lain", "Kunci PC Server Berganti", ["Masukkan Ulang", "Putuskan"]], ["menunggu_uji", "Menunggu PC Server Menguji", ["Batalkan"]]]) {
      sql(`update seelabs_akses set status='${st}' where nim='${WAS}'`); await p.reload({ waitUntil: "domcontentloaded" }); expect(st, [await until(judul, mau), await tombol()], [mau, t]);
    }
    await click(p, ".akun-robot .btn", { hasText: "Batalkan" }); await dlg(p, "Putuskan"); expect("cut: not connected", [await until(judul, "Biarkan IRIS Menyimpan ke SeeLabs"), sql(`select count(*) from seelabs_akses where nim='${WAS}'`)], ["Biarkan IRIS Menyimpan ke SeeLabs", "0"]); await foto(p, "robot-putus");
    kunciPc(true); await p.reload({ waitUntil: "domcontentloaded" }); await until(() => p.locator(".akun-robot .btn--primary").isEnabled().catch(() => false), true);
    await click(p, ".akun-robot .btn--primary"); expect("a key that is not the approved one: said, nothing sent", [await until(async () => (await txt(p, "dialog.dlg[open]"))?.includes("Kunci PC Server tidak sama"), true), await p.locator("dialog.dlg[open] .btn--primary").isDisabled()], [true, true]); await dlg(p, "Batal");
    kunciPc(); await p.reload({ waitUntil: "domcontentloaded" }); await until(() => p.locator(".akun-robot .btn--primary").isEnabled().catch(() => false), true); await click(p, ".akun-robot .btn--primary"); await until(() => n(p, "dialog.dlg[open]"), 1); const kunci = () => p.locator("dialog.dlg[open] .btn--primary");
    expect("the dialog waits for my consent", await kunci().isDisabled(), true); await until(() => n(p, "dialog.dlg[open] .mono:has(wbr)"), 1); await foto(p, "robot-hubung", false);
    await p.locator("dialog.dlg[open] input[role=switch]").click(); expect("my own password is asked", await until(() => n(p, "dialog.dlg[open] input[type=password]"), 1), 1);
    await p.locator("dialog.dlg[open] input[role=switch]").click(); await p.locator("dialog.dlg[open] input[type=checkbox]:not([role=switch])").check(); expect("then it may go", await until(() => kunci().isEnabled(), true), true);
    const kiriman = []; p.on("request", (q) => q.method() === "POST" && kiriman.push(q.postData() ?? ""));
    await kunci().click(); expect("sealed and waiting", await until(() => sql(`select status from seelabs_akses where nim='${WAS}'`), "menunggu_uji"), "menunggu_uji");
    expect("no request holds the password itself", [kiriman.length > 0, kiriman.some((x) => x.includes(`${WAS}rig`))], [true, false]);
    await until(() => dlgTeks(p, "Biasanya kurang dari semenit"), true); await dlg(p, "Tutup"); expect("the PC goes on without the dialog", await until(judul, "Menunggu PC Server Menguji"), "Menunggu PC Server Menguji"); await close();
    ({ p, close } = await start("asisten", "/account?tab=seelabs", siap)); sql(`delete from seelabs_akses where nim='${WAS}'`); await p.reload({ waitUntil: "domcontentloaded" }); await until(judul, "Biarkan IRIS Menyimpan ke SeeLabs"); await palsu(p, "**/api/session/robot?kunci=1", null); await click(p, ".akun-robot .btn--primary");
    expect("the key did not load: said, can be tried again", await until(() => p.locator("dialog.dlg[open]").getByRole("button", { name: "Coba Lagi" }).count(), 1), 1); await close();
    ({ p, close } = await start("asisten", "/account?tab=seelabs", { ...siap, before: (p) => palsu(p, "**/api/session/robot*", { ok: true, nyala: true, kunci: null, pengguna: WAS, akses: null, tugas: [] }) }));
    expect("no approved key: said, the button waits", [(await until(() => txt(p, ".akun-robot")))?.includes("Robot belum siap"), await p.locator(".akun-robot .btn--primary").isDisabled()], [true, true]); await close();
    ({ p, close } = await start("asisten", "/account?tab=seelabs", { ...siap, before: (p) => palsu(p, "**/api/session/robot*", { ok: true, nyala: false, kunci: { sidik: "x", serverId: 1 }, pengguna: WAS, akses: null, tugas: [] }) }));
    expect("the robot is off: said", (await until(() => txt(p, ".akun-robot")))?.includes("sedang dimatikan oleh Admin"), true); await close();
  },

  /** The Praktikan: a card per module, by the semester's count. */
  async praktikan() {
    fresh(); rig("session", "2", "2026-12-01"); let { p, close } = await start("praktikan", "/account", { wait: ".akun-mod" });
    expect("who, and which group", [await txt(p, ".prk h1"), (await txt(p, ".prk .ph")).includes(`NIM ${ALDI} · Kelompok 1 · Vela`)], ["Aldi Sampel", true]);
    expect("the ways out", await all(p, ".prk .ph .btn"), ["Ke Dasbor", "Tampilan", "Keluar"]);
    const mod = () => all(p, ".akun-mod");
    expect("four modules", [(await mod()).length, /Modul 1.*Sedang berjalan.*Nilai belum dikirim asisten/i.test((await mod())[0]), /Modul 2.*Selesai.*82.*Umpan balik terkirim/i.test((await mod())[1]), /Belum diikuti/i.test((await mod())[2])], [4, true, true, true]);
    expect("a card leads to its summary, or its module", await p.$$eval(".akun-mod h2 a, .akun-mod h3 a", (x) => x.map((e) => e.getAttribute("href").replace(/session=\d+/, "session=N"))), ["/dashboard?view=summary&session=N", "/dashboard?view=summary&session=N", "/modules/3", "/modules/4"]);
    expect("1920: nothing sticks out", await wide(p), 0); await foto(p, "praktikan"); await close();
    for (const k of [3, 6]) {
      sql(`insert into pengaturan (kunci,nilai) values ('pasangan_modul','{"2026-ganjil":{"aktif":false,"oleh":null,"pada":"2026-12-01T00:00:00Z","jumlah":${k}}}') on conflict (kunci) do update set nilai=excluded.nilai`);
      ({ p, close } = await start("praktikan", "/account", { wait: ".akun-mod" })); expect(`${k} modules this semester (B16)`, [(await mod()).length, (await p.$$(".akun-mod a[href*='/modules/5']")).length], [k, 0]); if (k === 6) await foto(p, "praktikan-6"); await close();
    }
    ({ p, close } = await start("praktikan", "/account", { wait: ".akun-mod", w: 390, h: 844, theme: "light" })); expect("390", await wide(p), 0); await foto(p, "praktikan-hp"); await close();
    ({ p, close } = await start("praktikan", "/account", { wait: ".prk h1", before: (p) => palsu(p, "**/api/session/mine*", null) })); expect("a failed load says so", await until(() => p.getByRole("button", { name: "Coba Lagi" }).count(), 1), 1); await close();
    ({ p, close } = await start("praktikan", "/account", { wait: ".akun-mod", before: (p) => palsu(p, "**/api/session/mine*", { ok: true, jumlahModul: 4, praktikum: [] }) })); expect("no session yet: four modules to read", [(await mod()).length, (await mod()).every((x) => /Belum diikuti/i.test(x))], [4, true]);
    await close(); ({ p, close } = await start("praktikan", "/account", { wait: ".akun-mod", before: (p) => p.route("**/api/auth/me*", async (r) => { const res = await r.fetch(), d = await res.json(); await r.fulfill({ response: res, json: { ...d, kelompok: null } }); }) }));
    expect("no group: the header is whole", [(await txt(p, ".prk .ph")).includes(`NIM ${ALDI}`), /null|undefined|Kelompok/.test(await txt(p, ".prk .ph"))], [true, false]);
    await click(p, ".prk .ph .btn", { hasText: "Keluar" }); expect("out", await until(() => new URL(p.url()).pathname, "/"), "/"); await close();
  },

  /** Nobody signed in. */
  async tamu() {
    const { p, close } = await start("guest", "/account", { wait: ":is(.sv, .errview)" });
    expect("asked to sign in", [await txt(p, ".errview h1"), await txt(p, ".errview .btn")], ["Masuk Dulu", "Masuk"]); await close();
  },
  /** My code: nothing to read while it is closed, then asking, putting first, withdrawing, and the answer. */
  async kode() {
    fresh(); clock("12:30"); const set = (x) => sql(`insert into pengaturan (kunci,nilai) values ('rec_cfg_codeWindow','${JSON.stringify({ opens: null, closes: null, oddOnly: false, toldDays: 30, ...x })}') on conflict (kunci) do update set nilai=excluded.nilai`);
    const C = ".akun [data-kode]", D = "dialog[open]"; let { p, close } = await start("asisten", "/account", siap); await until(() => n(p, ".akun .card"), 4); expect("closed without a date: nothing", await n(p, C), 0); await close();
    set({ opens: "2026-12-20T01:00:00.000Z" }); ({ p, close } = await start("asisten", "/account", siap)); expect("when it opens", await until(async () => (await txt(p, C))?.includes("mulai Minggu, 20 Desember 2026, 08:00 WIB"), true), true); expect("nothing to press yet", await n(p, `${C} button`), 0); await foto(p, "kode-nanti"); await close();
    set({ opens: "2026-11-30T01:00:00.000Z", closes: "2026-12-10T10:00:00.000Z" }); ({ p, close } = await start("asisten", "/account", siap)); await until(() => n(p, `${C} button`), 1); await foto(p, "kode-buka"); await click(p, `${C} button:has-text("Minta Kode Lain")`); await p.fill(`${D} input`, "zed, ab"); await click(p, `${D} .btn--primary`); expect("three letters each", await until(() => txt(p, `${D} .fld__error`), undefined), "Isi paling banyak 5 kode, masing-masing tiga huruf."); await p.fill(`${D} input`, "zed, rko"); await click(p, `${D} .btn--primary`); expect("one is taken", await until(() => txt(p, `${D} .fld__error`), "Kode RKO sudah dipakai."), "Kode RKO sudah dipakai."); await p.fill(`${D} input`, "zed, zee, zeg"); await foto(p, "kode-dialog"); await click(p, `${D} .btn--primary`);
    const wishes = () => all(p, `${C} li button`); expect("sent", await until(wishes, ["ZED", "ZEE", "ZEG"]), ["ZED", "ZEE", "ZEG"]); await click(p, `${C} li button`, { hasText: "ZEG" }); expect("the one pressed goes first", await until(wishes, ["ZEG", "ZED", "ZEE"]), ["ZEG", "ZED", "ZEE"]); await foto(p, "kode-menunggu");
    sql("update asisten set kode='ZEG' where kode='RKO'"); await p.reload({ waitUntil: "domcontentloaded" }); await until(() => n(p, `${C} li button`), 3); expect("somebody got it", [await p.isDisabled(`${C} li button:has-text("ZEG")`), (await txt(p, `${C} li`)).includes("sudah dipakai")], [true, true]);
    sql(`update code_request set reason='Mirip kode lain', decided_at=timestamptz '2026-12-01T12:00+07' where nim='${WAS}'`); await p.reload({ waitUntil: "domcontentloaded" }); expect("refused, with the reason", await until(async () => (await txt(p, C))?.includes("Permintaanmu ditolak: Mirip kode lain"), true), true); await foto(p, "kode-ditolak");
    await click(p, `${C} button:has-text("Minta Kode Lain")`); await p.fill(`${D} input`, "zoe"); await click(p, `${D} .btn--primary`); await until(wishes, ["ZOE"]); await click(p, `${C} button:has-text("Tarik Permintaan")`); expect("withdrawn", await until(() => satuKode(), ""), ""); expect("1920 fits", await wide(p), 0); await close();
    sql(`insert into code_request (nim,wanted) values ('${WAS}','ZED,ZEE,ZAP')`); ({ p, close } = await start("asisten", "/account", { ...siap, w: 360, h: 740 })); await until(() => n(p, `${C} li button`), 3); expect("360 fits", await wide(p), 0); await foto(p, "kode-360"); await close();
  },
});
