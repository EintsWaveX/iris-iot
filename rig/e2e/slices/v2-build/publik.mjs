// Page 09, the public pages: Masuk in every state, Privasi, Ketentuan and the missing page.
// Usage (from rig/e2e, own instance): RIG_INSTANCE=N node slices/v2-build/publik.mjs [scenario ...]
import { all, click, clock, expect, fresh, n, rig, run, sleep, sql, start, txt, until, wide } from "./kit.mjs";
import { BASE } from "../../lib.mjs";
const M = ".login9", K = "dialog.dlg[open]";
const A1 = "999100000061"; // in the session that runs after sesi()
const di = async (p) => { const u = new URL(p.url()); return u.pathname + u.search; };
const fokus = (p) => p.evaluate(() => document.activeElement?.id);
const kirim = (p) => click(p, `${M} button[type=submit]`);
const nim = async (p, x) => { await p.fill("#login-nim", x); await kirim(p); };
const salah = (p) => all(p, `${M} .fld__error`).then((x) => x.filter(Boolean));
const sesi = async () => {
  fresh(); clock("09:16"); rig("session", "2", "2026-12-01"); await sleep(6500);
  const { p, close } = await start("admin", "/privacy"); const k = await p.evaluate(() => fetch("/api/session/current").then((r) => r.json()).then((d) => d.sesi.kodeMasuk)); await close(); return k;
};
// Attempts are stamped by Postgres, whose clock is the real one: shift the default to the rig's, or the lock lasts for days.
const jamCoba = async (p) => { const kini = await p.evaluate(() => fetch("/api/session/now").then((r) => Date.parse(r.headers.get("date")))); sql(`alter table percobaan_masuk alter column pada set default now() - interval '${Math.round((Date.now() - kini) / 1000)} seconds'`); };
const kotak = (p) => p.$$eval(`${K} .kd4 input`, (x) => x.map((e) => e.value).join("|"));
const tempel = (p, sel, isi) => p.$eval(sel, (e, t) => { const d = new DataTransfer(); d.setData("text", t); e.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true })); }, isi);

await run({
    /** A page that is not for the reader says so the same way everywhere: the code, why, and the way on. */
    async tertutup() {
        fresh();
        for (const [siapa, kode, tombol] of [["guest", "401", "Masuk"], ["praktikan", "403", "Ke Dasbor"]]) {
            if (siapa === "praktikan") rig("session", "2", "2026-12-01");
            const { p, close } = await start(siapa, "/schedule", { wait: ".errview" });
            for (const u of ["/schedule", "/servers", "/tot", "/preparation", "/session", "/grading", "/team", "/reports", "/tp", ...(siapa === "guest" ? ["/account"] : [])]) {
                await p.goto(BASE + u);
                await p.waitForSelector(".errview");
                expect(`${siapa} ${u}`, [await n(p, "main h1"), (await txt(p, ".errview")).includes(kode), await p.locator(".errview .btn--primary").innerText()], [1, true, tombol]);
            }
            await close();
        }
    },

  /** A praktikan, no session running. */
  async masuk() {
    fresh(); clock("20:00"); const { p, close } = await start("guest", "/login", { wait: M });
    expect("the page", [await txt(p, "h1"), await all(p, `${M} .seg button`), await txt(p, `${M} .seg [aria-pressed=true]`), await fokus(p), await wide(p)], ["Masuk", ["Praktikan", "Asisten"], "Praktikan", "login-nim", 0]);
    expect("one card in the middle of the page", await p.$eval(M, (e) => { const r = e.getBoundingClientRect(), q = e.parentElement.getBoundingClientRect(); return [Math.abs(r.left - q.left - (q.right - r.right)) < 2, r.width >= 440 && r.width <= 520]; }), [true, true]);
    await kirim(p); expect("an empty NIM says so and gets the cursor", [await salah(p), await fokus(p)], [["Isi NIM dulu."], "login-nim"]);
    await nim(p, "1 2"); expect("spaces go, the server judges the form", [await p.inputValue("#login-nim"), await until(() => salah(p), ["Formatnya belum benar. Periksa kembali isiannya."])], ["12", ["Formatnya belum benar. Periksa kembali isiannya."]]);
    expect("what signing in records, with the notice", [await txt(p, `${M} .login9__note`), await p.getAttribute(`${M} .login9__note a`, "href")], ["Dengan masuk, kehadiran dan pekerjaan praktikummu dicatat untuk penilaian. Baca Kebijakan Privasi.", "/privacy"]);
    await nim(p, A1); expect("signed in: who, and that nothing runs", [await until(() => txt(p, "h1"), "Halo, Aldi Sampel"), (await txt(p, M)).includes("Belum ada sesi berjalan. Kamu tetap bisa melihat nilai dan jurnal yang sudah kamu kerjakan."), await all(p, `${M} .btn`)], ["Halo, Aldi Sampel", true, ["Ke Dasbor"]]);
    await click(p, `${M} .btn--primary`); expect("on to the Dasbor", await until(() => di(p), "/dashboard"), "/dashboard"); await close();
    for (const [next, tombol, ke] of [["/modules/3?step=tp", "Lanjut", "/modules/3?step=tp"], ["/en//evil.example/x", "Ke Dasbor", "/dashboard"], ["/\\evil.example/x", "Ke Dasbor", "/dashboard"]]) {
      const s = await start("guest", `/login?next=${encodeURIComponent(next)}`, { wait: M }); await nim(s.p, A1); await until(() => txt(s.p, "h1"), "Halo, Aldi Sampel");
      const label = await txt(s.p, `${M} .btn--primary`); await click(s.p, `${M} .btn--primary`); await sleep(1500); expect(`next=${next}`, [label, new URL(s.p.url()).host.startsWith("localhost"), await di(s.p)], [tombol, true, ke]); await s.close();
    }
    const en = await start("guest", "/en/login", { wait: M, w: 390, h: 844 }); expect("in English, on a phone", [await txt(en.p, "h1"), await all(en.p, `${M} .seg button`), await wide(en.p), await en.p.$$eval(`${M} .seg button`, (x) => new Set(x.map((e) => Math.round(e.getBoundingClientRect().top))).size)], ["Sign in", ["Student", "Assistant"], 0, 1]); await en.close();
  },

  async asisten() {
    fresh(); clock("20:00"); const { p, close } = await start("guest", "/login?next=/schedule", { wait: M });
    await click(p, `${M} .seg button`, { hasText: "Asisten" }); expect("three boxes, the cursor in the first", [await n(p, `${M} .kd4 input`), await fokus(p), await n(p, "#login-nim")], [3, "login-kode-0", 0]);
    expect("every label stands clear of its field", await p.$$eval(`${M} .fld`, (x) => x.map((f) => { const a = f.children[0].getBoundingClientRect(), b = f.querySelector("input").getBoundingClientRect(); return a.bottom <= b.top + 1; })), [true, true]);
    await p.keyboard.type("r2k"); expect("letters only, upper case, and the cursor runs on", [await p.$$eval(`${M} .kd4 input`, (x) => x.map((e) => e.value).join("|")), await fokus(p)], ["R|K|", "login-kode-2"]);
    await kirim(p); expect("a code not full", await salah(p), ["Isi tiga huruf kode asistenmu dulu."]); await p.locator("#login-kode-2").click(); await p.keyboard.type("O"); await kirim(p); expect("no password", await salah(p), ["Isi kata sandi dulu."]);
    const pw = p.locator(`${M} input[autocomplete=current-password]`); await pw.fill("salah-sekali"); await click(p, `${M} .sandi__mata`); expect("the eye shows it", [await pw.getAttribute("type"), await p.getAttribute(`${M} .sandi__mata`, "aria-label")], ["text", "Sembunyikan kata sandi"]);
    await kirim(p); expect("wrong: which of the two is not said", await until(() => salah(p), ["Kode asisten atau kata sandi tidak cocok."]), ["Kode asisten atau kata sandi tidak cocok."]);
    await pw.fill("999000000001rig"); await pw.press("Enter"); await sleep(1500); if ((await txt(p, "h1")) === "Setel kata sandi asli") await click(p, `${M} .btn`, { hasText: "Nanti saja" });
    expect("in, where they were going", await until(() => di(p), "/schedule"), "/schedule");
    await p.goto(new URL("/login", p.url()).href); expect("signed in already: on without a click", await until(() => di(p), "/session"), "/session");
    await p.goto(new URL("/login?ulang=1", p.url()).href); await sleep(1500); expect("asked to sign in again: the form", [await di(p), await n(p, M)], ["/login?ulang=1", 1]); await close();
  },

  /** A session runs and it is theirs. */
  async sesi() {
    const kode = await sesi(), lain = kode === "1111" ? "2222" : "1111"; let { p, close } = await start("guest", "/login", { wait: M }); await jamCoba(p);
    await nim(p, A1); expect("why they sign in", [await until(() => txt(p, `${K} h2`), "Sesi Sedang Berjalan"), await txt(p, `${K} .dlg__head .small`), await all(p, `${K} .slotrow b`), await all(p, `${K} .slotrow .small`)], ["Sesi Sedang Berjalan", "Mau ikut praktikum, atau cuma lihat-lihat?", ["Ikut Praktikum", "Lihat-lihat Saja"], ["Pakai kode sesi dari layar depan. Kehadiranmu tercatat.", "Ringkasan modul, riwayat jurnal dan nilai. Tidak tercatat hadir."]]);
    await click(p, `${K} .slotrow`, { hasText: "Ikut Praktikum" }); expect("the code", [await until(() => txt(p, `${K} h2`), "Kode Sesi"), await until(() => fokus(p), "kode-sesi-0"), (await txt(p, K)).includes("Sisa 2 kali coba."), await p.isDisabled(`${K} .btn--primary`)], ["Kode Sesi", "kode-sesi-0", true, true]);
    await p.keyboard.type(lain.slice(0, 3)); expect("three digits are not enough", [await kotak(p), await p.isDisabled(`${K} .btn--primary`)], [`${lain[0]}|${lain[1]}|${lain[2]}|`, true]);
    await p.keyboard.press("Backspace"); await p.keyboard.press("Backspace"); expect("Backspace goes back", [await kotak(p), await fokus(p)], [`${lain[0]}|||`, "kode-sesi-1"]);
    await tempel(p, "#kode-sesi-1", ` ${lain} `); expect("a paste fills the row, wherever the cursor was", [await kotak(p), await p.isEnabled(`${K} .btn--primary`)], [[...lain].join("|"), true]);
    await p.keyboard.press("Enter"); expect("one wrong: empty boxes, one try left", [await until(() => txt(p, `${K} [role=alert]`).then((x) => x?.includes("Sisa 1 kali coba.")), true), await until(() => kotak(p), "|||"), await until(() => fokus(p), "kode-sesi-0")], [true, "|||", "kode-sesi-0"]);
    await click(p, `${K} .btn`, { hasText: "Batal" }); await kirim(p); expect("backing out asks the purpose again", await until(() => txt(p, `${K} h2`), "Sesi Sedang Berjalan"), "Sesi Sedang Berjalan");
    await click(p, `${K} .slotrow`, { hasText: "Ikut Praktikum" }); await until(() => fokus(p), "kode-sesi-0"); await p.keyboard.type(lain); await p.keyboard.press("Enter");
    const kunci = await until(async () => { const x = await txt(p, `${K} [role=alert]`); return /^Dua kode salah\. Coba lagi dalam 0:[23]\d\.$/.test(x ?? "") && x; }); await sleep(2200); const lagi = await txt(p, "#kode-sesi-ket");
    expect("two wrong: locked, and the clock runs", [!!kunci, lagi !== kunci && lagi.startsWith("Dua kode salah."), await p.isDisabled("#kode-sesi-0"), (await txt(p, K)).includes("waktu tunggunya jadi dua kali lipat")], [true, true, true, true]);
    await p.screenshot({ path: "../../.rig/shots/audit/v2-build/masuk-terkunci.png" }); await close();
    sql("delete from percobaan_masuk");
    ({ p, close } = await start("guest", "/login?ikut=1", { wait: M, w: 390, h: 844 })); await nim(p, A1); expect("a join button skips the question", [await until(() => txt(p, `${K} h2`), "Kode Sesi"), await wide(p)], ["Kode Sesi", 0]); await until(() => fokus(p), "kode-sesi-0");
    await p.locator("#kode-sesi-0").pressSequentially(kode); await p.keyboard.press("Enter"); expect("in the session: which, whose group, which asisten", [await until(() => txt(p, "h1"), "Halo, Aldi Sampel"), await txt(p, `${M} .badge`), await all(p, `${M} .login9__kotak b`)], ["Halo, Aldi Sampel", "Kamu masuk ke sesi", ["Modul 1", "Kelompok 1 · Vela"]]);
    expect("the asisten", /^Asisten: .+ \([A-Z]{3}\)$/.test((await all(p, `${M} .login9__kotak .small`))[1]), true); await click(p, `${M} .btn--primary`, { hasText: "Masuk ke Praktikum" }); expect("into the module", await until(() => di(p), "/modules/1?step=setup"), "/modules/1?step=setup"); await close();
    ({ p, close } = await start("guest", "/login", { wait: M })); await nim(p, A1); await until(() => txt(p, `${K} h2`), "Sesi Sedang Berjalan"); await click(p, `${K} .slotrow`, { hasText: "Lihat-lihat Saja" });
    expect("only looking: not counted as present", [await until(() => txt(p, "h1"), "Halo, Aldi Sampel"), (await txt(p, M)).includes("jadi tidak tercatat hadir"), await txt(p, `${M} .btn--primary`)], ["Halo, Aldi Sampel", true, "Ke Dasbor"]); await close();
  },

  /** A session runs and it is somebody else's. */
  async tunggu() {
    await sesi(); const LAIN = sql("select r.nim from roster_slot r where (r.hari, r.slot) not in (select a.hari, a.slot from roster_slot a where a.nim='999100000061') order by r.nim limit 1");
    const { p, close } = await start("guest", "/login?ikut=1", { wait: M }); await nim(p, LAIN);
    expect("whose turn it is", [await until(() => salah(p).then((x) => /^Sesi yang berjalan sekarang bukan sesimu\. Kamu bisa masuk mulai .+ pukul \d\d\.\d\d\.$/.test(x[0] ?? "")), true), await p.isDisabled(`${M} button[type=submit]`), await n(p, K)], [true, true, 0]);
    await p.fill("#login-nim", A1); expect("another NIM is free at once", [await p.isDisabled(`${M} button[type=submit]`), await salah(p)], [false, []]); await p.fill("#login-nim", LAIN); expect("this one still waits", await p.isDisabled(`${M} button[type=submit]`), true);
    await click(p, `${M} .btn`, { hasText: "Lihat-lihat Saja" }); expect("looking around needs no wait", await until(() => txt(p, "h1").then((x) => x?.startsWith("Halo, "))), true); await close();
  },

  /** The first real password. */
  async sandi() {
    fresh(); clock("20:00"); sql("update asisten set password_hash=null where kode='LAD'"); const NIM = sql("select nim from asisten where kode='LAD'");
    const { p, close } = await start("guest", "/login", { wait: M }); const masuk = async (pw) => { await click(p, `${M} .seg button`, { hasText: "Asisten" }); await p.locator("#login-kode-0").click(); await p.keyboard.type("LAD"); await p.fill(`${M} input[type=password]`, pw); await kirim(p); };
    await masuk(`${NIM}rig`); expect("the starting password asks for a real one", [await until(() => txt(p, "h1"), "Setel kata sandi asli"), await all(p, `${M} .btn`)], ["Setel kata sandi asli", ["Nanti saja", "Setel kata sandi"]]);
    const [a, b] = [0, 1].map((i) => p.locator(`${M} input[autocomplete=new-password]`).nth(i)); await a.fill("pendek7"); await kirim(p); expect("seven characters", await salah(p), ["Minimal 8 karakter."]);
    await a.fill("Sandi-Baru-2026"); expect("how strong", await txt(p, `${M} .sandi__kuat .small`), "Sangat kuat"); await b.fill("lain-lagi-9"); await kirim(p); expect("two that differ", await salah(p), ["Kedua kata sandi belum sama."]);
    await b.fill("Sandi-Baru-2026"); await kirim(p); expect("set, and in", await until(() => di(p), "/session"), "/session"); await p.waitForLoadState("load"); await p.goto(new URL("/privacy", p.url()).href);
    expect("an open session cannot set it again", await p.evaluate(() => fetch("/api/auth/set-password", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: "punya-orang-lain" }) }).then((r) => r.json())), { ok: false, kode: "sudah_diatur" });
    await p.goto(new URL("/login?ulang=1", p.url()).href); await until(() => n(p, M)); await sleep(800); await masuk(`${NIM}rig`); expect("the starting one is over", await until(() => salah(p).then((x) => x[0]), "Kode asisten atau kata sandi tidak cocok."), "Kode asisten atau kata sandi tidak cocok."); await close();
  },

  async putus() {
    fresh(); clock("20:00"); const { p, close } = await start("guest", "/login", { wait: M }); await p.route("**/api/auth/student", (r) => r.abort()); await nim(p, A1);
    expect("no connection is said, the form stays", [await until(() => salah(p), ["Tidak dapat menghubungi server."]), await p.isEnabled(`${M} button[type=submit]`), await p.inputValue("#login-nim")], [["Tidak dapat menghubungi server."], true, A1]);
    await p.unroute("**/api/auth/student"); await kirim(p); expect("and works again", await until(() => txt(p, "h1"), "Halo, Aldi Sampel"), "Halo, Aldi Sampel"); await close();
    const kode = await sesi(), s = await start("guest", "/login?ikut=1", { wait: M }); await nim(s.p, A1); await until(() => fokus(s.p), "kode-sesi-0"); await s.p.route("**/api/auth/student", (r) => r.abort()); await s.p.keyboard.type(kode); await s.p.keyboard.press("Enter");
    expect("lost while the code was sent: back on the card, which says so", [await until(() => n(s.p, K), 0), await until(() => salah(s.p), ["Tidak dapat menghubungi server."])], [0, ["Tidak dapat menghubungi server."]]);
    await s.p.unroute("**/api/auth/student"); await kirim(s.p); expect("the choice is kept", await until(() => txt(s.p, `${K} h2`), "Kode Sesi"), "Kode Sesi"); await s.close();
    const x = await start("guest", "/login", { wait: M }); await x.p.route("**/api/auth/student", (r) => r.fulfill({ json: { ok: false, kode: "mode_tot" } })); await nim(x.p, A1);
    expect("a practice account while TOT Mode is off: said, and the form stays", [await until(() => salah(x.p).then((y) => y[0]), "Akun latihan ini hanya bisa dipakai saat Mode TOT menyala."), await n(x.p, M)], ["Akun latihan ini hanya bisa dipakai saat Mode TOT menyala.", 1]); await x.close();
    const z = await start("guest", "/login", { wait: M }); let lepas; await z.p.route("**/api/auth/student", async (r) => { await new Promise((ok) => (lepas = ok)); await r.abort(); }); await nim(z.p, A1); expect("the role waits for the answer", await z.p.$$eval(`${M} .seg button`, (y) => y.map((e) => e.disabled)), [true, true]); lepas(); await z.close();
  },

  async legal() {
    fresh(); clock("20:00"); const { p, close } = await start("guest", "/privacy", { wait: ".prose9" });
    const kini = () => txt(p, ".toc9 [aria-current]");
    expect("the notice", [await txt(p, "h1"), await n(p, ".prose9 section"), await n(p, ".toc9 ol a"), await p.isVisible(".toc9__btn"), await wide(p)], ["Kebijakan Privasi", 9, 9, false, 0]);
    expect("the contents mark what is read", await until(kini, "Siapa Pengelolanya"), "Siapa Pengelolanya"); await click(p, ".toc9 a", { hasText: "Untuk Apa" }); expect("and follow a jump", [await until(kini, "Untuk Apa"), new URL(p.url()).hash], ["Untuk Apa", "#bagian-3"]);
    await p.evaluate(() => scrollTo(0, 1e6)); expect("the end is the last one", await until(kini, "Perubahan"), "Perubahan");
    await click(p, ".toc9__other"); expect("the other document", [await until(() => txt(p, "h1"), "Ketentuan Penggunaan"), await until(() => n(p, ".prose9 section"), 8), await until(kini, "Situs Ini untuk Apa")], ["Ketentuan Penggunaan", 8, "Situs Ini untuk Apa"]); await close();
    const hp = await start("guest", "/en/terms", { wait: ".prose9", w: 390, h: 844 }); const buka = () => hp.p.isVisible(".toc9 ol");
    expect("a phone, in English: the contents are folded", [await txt(hp.p, "h1"), await buka(), await wide(hp.p)], ["Terms of Use", false, 0]); await click(hp.p, ".toc9__btn"); expect("open", [await buka(), await hp.p.getAttribute(".toc9__btn", "aria-expanded")], [true, "true"]);
    await click(hp.p, ".toc9 a", { hasText: "Questions" }); expect("a choice folds them again", await until(buka, false), false); await hp.close();
  },

  async hilang() {
    fresh(); clock("20:00"); const K = ".nf9 .btn"; const lihat = async (role, path, want, o) => { const { p, close } = await start(role, path, { wait: ".nf9", ...o }); expect(`${role} ${path}`, [await txt(p, ".nf9 h1"), await until(() => all(p, K), want[1]), await n(p, ".nf9 .btn--primary"), await wide(p)], [...want, 1, 0]); const s = await p.evaluate(() => fetch(location.href).then((r) => r.status)); await close(); return s; };
    expect("the status says so too", await lihat("guest", "/tidak-ada", ["Halaman Tidak Ditemukan", ["Ke Beranda", "Lihat Modul"]]), 404);
    await lihat("praktikanLihat", "/tidak-ada", ["Halaman Tidak Ditemukan", ["Ke Beranda", "Ke Dasbor", "Lihat Modul"]]); await lihat("asisten", "/tidak-ada", ["Halaman Tidak Ditemukan", ["Ke Beranda", "Ke Konsol", "Lihat Modul"]]);
    await lihat("guest", "/recruitment/tidak-ada", ["Halaman Tidak Ditemukan", ["Ke Rekrutmen", "Ke Beranda"]]); await lihat("guest", "/en/nothing", ["Page Not Found", ["Go Home", "Browse Modules"]], { w: 390, h: 844 });
  },
});
