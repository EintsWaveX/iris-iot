// The SeeLabs gate as people meet it (DECISIONS 54): the card, both ways in, signing in, saving, sending a file, the turn's end.
// cd rig/e2e && RIG_INSTANCE=1 RIG_DIST=… node slices/v2-build/gerbang.mjs [scenario ...]
import { expect, n, run, sleep, sql, txt, until, wide } from "./kit.mjs";
import { api, buka, GERBANG, giliran, IRIS, mulaiUlang, ORANG, pelanggaran, SEELABS, SET, SHOTS, siap, tutupChrome } from "./gerbang-kit.mjs";

const KARTU = ".gate", tekan = (p, nama) => p.locator(KARTU).getByRole("button", { name: nama, exact: true }).click();
const masukTab = async (p) => { const [q] = await Promise.all([p.context().waitForEvent("page"), tekan(p, "Buka di Tab Baru")]); await q.waitForSelector("#seelabs:not([hidden])"); return q; };
const dalam = (q) => q.frameLocator("#seelabs");
const login = async (q, sandi = SEELABS.sandi) => { const d = dalam(q); await d.locator("#nim").fill(SEELABS.nim); await d.locator("#sandi").fill(sandi); await d.getByRole("button", { name: "Masuk" }).click(); };
mulaiUlang();

await run({
  /** Its own tab: sign in, save through Livewire, send a file, finish. Nothing readable passes on the way. */
  async tab() {
    siap(); const { p, close } = await buka("asisten"), lewat = [];
    p.context().on("request", (r) => r.url().startsWith(GERBANG) && lewat.push(`${r.url()} ${r.postData() ?? ""}`));
    expect("free", [await txt(p, `${KARTU} .badge`), await n(p, `${KARTU} iframe`)], ["Kosong", 0]);
    const q = await masukTab(p); expect("the ticket is gone from the address", q.url(), `${GERBANG}/_iris/?l=id`);
    expect("the bar says whose turn", await txt(q, "#siapa"), /^Dipakai WAS sejak \d\d:\d\d$/); await dalam(q).locator("#sandi").waitFor(); await q.screenshot({ path: `${SHOTS}/gerbang-masuk-1920.png` });
    await login(q, "salah"); expect("a wrong password", await until(() => dalam(q).locator("#kabar").innerText()), "SeeLabs menolak NIM atau sandinya.");
    await login(q); expect("in, without reloading", await until(() => dalam(q).locator("h1").innerText().then((t) => t.startsWith("Selamat")), true), true); await q.screenshot({ path: `${SHOTS}/gerbang-dalam-1920.png` });
    await dalam(q).getByText("Input Nilai").click(); await dalam(q).locator("#nilai").fill("87,5"); await dalam(q).locator("#simpan").click(); expect("a score saves", await until(() => dalam(q).locator("#kabar").innerText()), "Tersimpan");
    await dalam(q).locator("#berkas").setInputFiles({ name: "nilai.bin", mimeType: "application/octet-stream", buffer: Buffer.alloc(300_000, 7) }); expect("a file goes through", await until(() => dalam(q).locator("#kabar").innerText().then((t) => t !== "Tersimpan" && t)), "Terunggah");
    expect("no password, no SeeLabs session in anything sent", lewat.filter((x) => x.includes(SEELABS.sandi) || /laravel_session|sandi-/.test(x)), []); expect("no ticket in an address", lewat.filter((x) => /[?#].*t=/.test(x.split(" ")[0])), []);
    const kue = await p.context().cookies(GERBANG); expect("cookies: ours only, strict, hidden from scripts", kue.every((c) => /^__Host-(gerbang|sl\d+-)/.test(c.name) && c.httpOnly && c.secure && c.sameSite === "Strict"), true); expect("no script sees one", await q.evaluate(() => document.cookie), "");
    expect("IRIS's own cookie does not go there", (await p.context().cookies(GERBANG)).some((c) => c.name.startsWith("iris")), false);
    await q.getByRole("button", { name: "Selesai" }).click(); expect("over: SeeLabs is off the screen", [await until(() => txt(q, "#judul")), await n(q, "#seelabs")], ["Giliran sudah berakhir", 0]); await q.screenshot({ path: `${SHOTS}/gerbang-akhir-1920.png` });
    expect("written down", giliran(), `${ORANG.asisten} selesai`); expect("the card is free again by itself", await until(() => txt(p, `${KARTU} .badge`), "Kosong"), "Kosong");
    await q.goto(`${GERBANG}/asisten`); expect("going back in without a turn", await until(() => txt(q, "#judul")), "Giliran sudah berakhir"); await close();
  },
  /** Inside IRIS: the frame, and leaving the page frees the turn after its grace time. */
  async bingkai() {
    siap(); const { p, close } = await buka("asisten"); await tekan(p, "Buka di Sini"); const luar = p.frameLocator(`${KARTU} iframe`), seelabs = luar.frameLocator("#seelabs");
    await seelabs.locator("#sandi").waitFor(); await seelabs.locator("#nim").fill(SEELABS.nim); await seelabs.locator("#sandi").fill(SEELABS.sandi); await seelabs.getByRole("button", { name: "Masuk" }).click();
    expect("signed in inside IRIS", await until(() => seelabs.locator("h1").innerText().then((t) => t.startsWith("Selamat")), true), true); await p.locator(KARTU).scrollIntoViewIfNeeded(); await p.screenshot({ path: `${SHOTS}/gerbang-bingkai-1920.png` });
    const f = await p.$eval(`${KARTU} iframe`, (e) => ({ h: e.getBoundingClientRect().height / innerHeight, box: e.sandbox.value })); expect("nearly the whole screen, and it cannot replace IRIS", [f.h > 0.75, /top-navigation/.test(f.box)], [true, false]);
    const b = await until(() => txt(p, `${KARTU} .badge`), "Giliranmu"); expect("the card says it is mine", b, "Giliranmu"); await p.goto(`${IRIS}/account`); expect("still open at first", giliran(), `${ORANG.asisten} buka`);
    await sleep(15_500); await api(p); expect("and freed after the grace time", giliran(), `${ORANG.asisten} tutup`); await close();
  },
  /** Somebody else: who, since when, no way in; an Admin releases it. */
  async lain() {
    siap(); const a = await buka("asisten"), b = await buka("dua"), c = await buka("admin"); const q = await masukTab(a.p);
    expect("the others see it by themselves", await until(() => txt(b.p, `${KARTU} .badge`), "Dipakai WAS"), "Dipakai WAS"); expect("no button in, none to release", await b.p.locator(KARTU).getByRole("button").count(), 0); await b.p.screenshot({ path: `${SHOTS}/gerbang-dipakai-1920.png` });
    expect("asked for anyway: refused", (await api(b.p, { aksi: "masuk" })).kode, "dipakai"); await tekan(c.p, "Lepas"); await c.p.screenshot({ path: `${SHOTS}/gerbang-lepas-1920.png` }); await c.p.locator("dialog[open], [role=alertdialog]").getByRole("button", { name: "Lepas" }).click();
    expect("released", await until(giliran, `${ORANG.asisten} dilepas`), `${ORANG.asisten} dilepas`); expect("the page of the one who had it says so", await until(() => txt(q, "#judul"), "Giliran sudah berakhir", 25_000), "Giliran sudah berakhir");
    expect("and the next one may enter", await until(() => b.p.locator(KARTU).getByRole("button", { name: "Buka di Tab Baru" }).count(), 1), 1); for (const x of [a, b, c]) await x.close();
  },
  /** The warning, Masih Dipakai, and an end nobody pressed. The row is aged instead of the clock. */
  async diam() {
    siap(); const { p, close } = await buka("asisten"), q = await masukTab(p), tua = (m) => sql(`update seelabs_giliran set aktif=aktif - interval '${m} minutes' where selesai is null`); await dalam(q).locator("#sandi").waitFor();
    await sleep(20_500); tua(14); expect("the warning, with the time left", await until(() => txt(q, "#kabar").then((t) => /^Giliran berakhir dalam [01]:\d\d$/.test(t ?? "")), true, 25_000), true); await q.screenshot({ path: `${SHOTS}/gerbang-ingat-1920.png` });
    await q.getByRole("button", { name: "Masih Dipakai" }).click(); expect("it goes away", await until(() => txt(q, "#kabar"), "", 4000), "");
    await dalam(q).locator("#nim").press("1"); await sleep(20_500); expect("typing in SeeLabs counts", sql("select aktif > now() - interval '45 seconds' from seelabs_giliran where selesai is null"), "t");
    tua(20); expect("then it ends", await until(() => txt(q, "#judul"), "Giliran sudah berakhir", 25_000), "Giliran sudah berakhir"); expect("and says why", giliran(), `${ORANG.asisten} diam`); await close();
  },
  /** Off, the starting password, the settings. */
  async atur() {
    siap({ ...SET, nyala: false }); const a = await buka("asisten"), c = await buka("admin"); expect("off", [await txt(a.p, `${KARTU} .badge`), await a.p.locator(KARTU).getByRole("button").count()], ["Mati", 0]);
    expect("on campus still works", await a.p.$eval(`${KARTU} a.btn`, (e) => [e.href, e.target, e.rel.includes("noopener")]), ["https://seelabs.telkomuniversity.ac.id/", "_blank", true]); expect("an ordinary Asisten sees the card and nothing of the robot", await n(a.p, ".robot"), 0);
    await tekan(c.p, "Atur"); await c.p.locator("dialog[open] [role=switch]").click(); await c.p.locator("dialog[open]").getByRole("button", { name: "Tambah" }).first().click(); await c.p.screenshot({ path: `${SHOTS}/gerbang-atur-1920.png` }); await c.p.locator("dialog[open]").getByRole("button", { name: "Simpan" }).click();
    expect("saved", await until(() => sql("select nilai->>'nyala', nilai->>'diamMenit' from pengaturan where kunci='seelabs_gerbang'"), "true|20"), "true|20"); expect("everybody sees it is on", await until(() => txt(a.p, `${KARTU} .badge`), "Kosong"), "Kosong");
    sql(`update asisten set password_hash=null where nim='${ORANG.asisten}'`); await a.p.reload(); expect("the starting password", await until(() => a.p.locator(KARTU).getByText("sandi awal").count(), 1), 1); await tekan(c.p, "Riwayat"); await sleep(400); await c.p.screenshot({ path: `${SHOTS}/gerbang-riwayat-1920.png` }); await a.close(); await c.close();
  },
  /** Phone and laptop, light and dark, the three languages. */
  async ukuran() {
    for (const [w, h, theme, awal, sebut] of [[390, 844, "dark", "", "id"], [390, 844, "light", "/zh", "id"], [1366, 768, "light", "/en", "en"], [1920, 1080, "light", "", "id"]]) {
      siap(); const { p, close } = await buka("asisten", `${awal}/grading#seelabs`, { w, h, theme }); await p.locator(KARTU).waitFor(); expect(`${w} ${sebut}: nothing sideways`, await wide(p), 0); await p.screenshot({ path: `${SHOTS}/gerbang-kartu-${w}-${sebut}-${theme}.png` });
      const [q] = await Promise.all([p.context().waitForEvent("page"), p.locator(`${KARTU} button`).last().click()]); await q.waitForSelector("#seelabs:not([hidden])"); await dalam(q).locator("#sandi").waitFor(); expect(`${w} ${sebut}: the bar too, in the language of the page`, [await wide(q), await q.$eval("html", (e) => e.lang)], [0, await p.$eval("html", (e) => e.lang)]);
      sql("update seelabs_giliran set aktif=aktif - interval '14 minutes' where selesai is null"); await q.reload(); await q.screenshot({ path: `${SHOTS}/gerbang-bilah-${w}-${sebut}.png` }); await close();
    }
  },
  /** What a bad script on a SeeLabs page can reach. */
  async jahat() {
    siap(); const { p, close } = await buka("asisten"), q = await masukTab(p); await login(q); await until(() => dalam(q).locator("h1").innerText().then((t) => t.startsWith("Selamat")), true); const f = q.frames().find((x) => x.url() === `${GERBANG}/asisten`); pelanggaran.length = 0;
    const coba = await f.evaluate(async (iris) => { const r = {}; r.api = await fetch(`${iris}/api/session/gerbang`, { method: "POST", mode: "no-cors", credentials: "include", body: '{"aksi":"selesai"}' }).then(() => "sent", () => "blocked"); r.sw = await navigator.serviceWorker.register("/build/app.css").then(() => "in", () => "refused"); r.kue = document.cookie; const m = document.createElement("form"); m.action = `${iris}/api/auth/logout`; m.method = "POST"; document.body.append(m); m.submit(); return r; }, IRIS);
    await sleep(600); expect("no request to IRIS, no worker, no cookie", coba, { api: "blocked", sw: "refused", kue: "" }); expect("the browser named the policy", pelanggaran.length >= 2, true); await p.reload(); expect("still signed in to IRIS, the turn still open", [(await api(p)).s, giliran()], [200, `${ORANG.asisten} buka`]);
    const l = await q.context().newPage(); await l.goto("https://contoh.test/").catch(() => {}); await l.setContent(`<iframe src="${GERBANG}/asisten"></iframe>`); await sleep(800); expect("another site cannot frame it", await l.frames().at(-1).evaluate(() => document.body?.innerText ?? "").then((t) => t.includes("Selamat"), () => false), false); await close();
  },
}).finally(tutupChrome);
process.exit(0);
