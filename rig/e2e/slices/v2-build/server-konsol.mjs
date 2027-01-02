// Page 10, the Konsol tab of one PC Server: every state, with the real API. The rig's relay stub carries no console, so `Relay` below stands in
// for it and for the PC's side in the browser's WebSocket: rooms, control, a shell that answers, a VNC and a Guacamole screen in one colour.
// Usage (from rig/e2e, own instance): RIG_INSTANCE=N node slices/v2-build/server-konsol.mjs [scenario ...]
import { scryptSync } from "node:crypto";
import { all, clean, click, clock, dlg, errors, expect, fresh, n, rig, run, sleep, sql, start, toast, txt, until, wide } from "./kit.mjs";
import { bersih, denyut, pasang } from "./pc.mjs";
const D = "../../.rig/shots/audit/v2-build/server-konsol-", K = "dialog.dlg[open]", K0 = "\0relay:";
const NIM = { admin: "999000000001", asisten: "999000000027", pencipta: "999000000030", adsHadir: "999000000023" };
let pc;
const foto = async (p, nama, full = true) => { await sleep(500); await p.screenshot({ path: `${D}${nama}.png`, fullPage: full }); };

/** The relay and the PC behind it, for every page of a scenario. */
class Relay {
  orang = []; minta = []; pegang = null; masuk = []; pc = true; jenis = "terminal"; kode = null; no = 0;
  pasang = (role) => (p) => p.routeWebSocket(/\/web\//, (ws) => {
    const o = { id: ++this.no, nim: NIM[role], nama: role, pemilik: !this.orang.length, ws }; this.orang.push(o); this.pegang ??= o.id;
    ws.onMessage((m) => this.terima(o, m)); ws.onClose(() => this.pergi(o)); this.kabar(); if (this.pc) this.siap(o);
  });
  pergi(o) { this.orang = this.orang.filter((x) => x !== o); if (this.pegang === o.id) this.pegang = this.orang[0]?.id ?? null; this.kabar(); }
  kabar() { for (const o of this.orang) o.ws.send(`${K0}ruang:${JSON.stringify({ aku: o.id, pengendali: this.pegang, minta: this.minta, orang: this.orang.map(({ ws, ...x }) => x), pc: this.pc })}`); }
  siap(o) {
    if (this.kode) return o.ws.send(JSON.stringify({ t: "galat", kode: this.kode }));
    const layar = this.jenis !== "terminal"; o.tahap = 0;
    o.ws.send(JSON.stringify({ t: "siap", ...(layar && { protokol: this.jenis, sandi: "fiksi", kendali: this.pegang === o.id }) }));
    if (this.jenis === "terminal") this.kirim(o, "rko@pc-p313:~$ ");
    if (this.jenis === "rfb") this.kirim(o, "RFB 003.008\n");
    if (this.jenis === "guac") this.kirim(o, ["size,0,1280,800", "rect,0,0,0,1280,800", "cfill,14,0,40,90,160,255", "sync,1"].map((x) => x.split(",").map((e) => `${e.length}.${e}`).join(",") + ";").join(""));
  }
  kirim(o, d) { o.ws.send(Buffer.from(d)); }
  terima(o, m) {
    if (typeof m === "string" && m.startsWith(K0)) {
      const [aksi, id] = m.slice(K0.length).split(":"), ke = Number(id);
      if (aksi === "minta") this.minta.push(o.id); else this.minta = this.minta.filter((x) => x !== (ke || o.id));
      if (aksi === "tolak") this.orang.find((x) => x.id === ke)?.ws.send(`${K0}ditolak`);
      if (aksi === "beri") { this.pegang = ke; if (this.jenis !== "terminal") this.orang.forEach((x) => this.siap(x)); }
      return this.kabar();
    }
    if (typeof m === "string") return this.masuk.push(m);
    this.masuk.push(Buffer.from(m));
    if (this.jenis === "terminal") for (const x of this.orang) this.kirim(x, m.toString() === "\r" ? "\r\nrko@pc-p313:~$ " : m);
    if (this.jenis === "rfb") this.rfb(o, m);
  }
  /** Just enough RFB: no password, 1280x800, one blue rectangle for each request. */
  rfb(o, m) {
    const t = o.tahap++;
    if (t === 0) return this.kirim(o, [1, 1]);
    if (t === 1) return this.kirim(o, [0, 0, 0, 0]);
    if (t === 2) { const b = Buffer.alloc(28); b.writeUInt16BE(1280, 0); b.writeUInt16BE(800, 2); b.set([32, 24, 0, 1, 0, 255, 0, 255, 0, 255, 0, 8, 16], 4); b.writeUInt32BE(4, 20); b.write("P313", 24); this.kirim(o, b); }
    if (t !== 3) return;
    const b = Buffer.alloc(24); b.writeUInt16BE(1, 2); b.writeUInt16BE(1280, 8); b.writeUInt16BE(800, 10); b.writeUInt32BE(2, 12); b.set([40, 90, 160, 0], 20); this.kirim(o, b); // RRE, no subrectangles: one fill
  }
  putus(kode, reason = "") { for (const o of [...this.orang]) o.ws.close({ code: kode, reason }); }
  ketikan() { return Buffer.concat(this.masuk.filter((x) => typeof x !== "string")).toString(); }
}

/** The console refuses the starting password: the same words, but set by the person. */
const sandi = () => { for (const nim of Object.values(NIM)) sql(`update asisten set password_hash='s2$16384$ab$${scryptSync(`${nim}rig`, "ab", 64, { N: 16384, r: 8, p: 1 }).toString("hex")}' where nim='${nim}'`); };
const hari = async () => { bersih(); sandi(); pc = await pasang("iris-pc-01", "PC Server P313"); await denyut(pc); };
/** The Konsol tab as somebody. */
const buka = async (role, relay, opt = {}) => { const { before, tab = "konsol", lang = "", ...o } = opt; return start(role, `${lang}/servers?id=${pc.serverId}#${tab}`, { wait: tab === "konsol" ? ".kpc" : "main h1", ...o, before: async (p) => { await relay?.pasang(role)(p); await before?.(p); } }); };
const isi = async (p, role, alasan = "modul4 tidak mau jalan") => { if (alasan) await p.fill(".kpc-form textarea, .kpc-form input:not([type=password])", alasan); await p.fill(".kpc-form input[type=password]", `${NIM[role]}rig`); };
const kirim = (p) => click(p, ".kpc-form .btn--primary");
const langkah = (p) => txt(p, ".kpc-steps [aria-current=step]");
const judul = (p) => txt(p, ".kpc-main h2");
const layar = (p) => p.$eval(".xterm-rows", (e) => e.textContent).then(clean, () => "");
/** Changes the console's data on its way to the page. */
const ubah = (f) => (p) => p.route("**/api/server/*?aksi=konsol", async (r) => { const x = await r.fetch(), d = await x.json(); f(d); await r.fulfill({ response: x, json: d }); });
const terbuka = async (role, relay, opt) => { const s = await buka(role, relay, opt); await isi(s.p, role); if (opt?.target) await click(s.p, ".kpc-what button", { hasText: opt.target }); await kirim(s.p); await until(() => n(s.p, ".pkpane"), 1); return s; };

await run({
  /** The Koordinator opens at once, types, ends it, and reads the summary. */
  async buka() {
    await hari(); const r = new Relay(), { p, close } = await buka("admin", r);
    expect("the steps, and where we are", [await all(p, ".kpc-steps li"), await langkah(p), await judul(p)], [["1 Ajukan", "2 Yang lain dikabari", "3 Terbuka", "4 Selesai"], "1 Ajukan", "Buka Konsol PC Server"]);
    expect("who I am decides that it opens at once", (await txt(p, ".kpc-rules")).includes("Kamu Inti: langsung terbuka."), true);
    expect("who is told, without me", [(await all(p, ".kpc-told li")).length, (await txt(p, ".kpc-told")).includes("Koordinator"), (await txt(p, ".kpc-told")).includes("(")], [8, false, false]);
    expect("no console yet", (await txt(p, ".kpc-side")).includes("Belum ada konsol yang ditutup."), true);
    expect("the card fills the page, nothing sticks out", await p.evaluate(() => { const k = document.querySelector(".kpc").getBoundingClientRect(), a = document.querySelector(".kpc-side").getBoundingClientRect(); return [k.width > 1450, Math.abs(k.right - a.right) < 2, document.documentElement.scrollWidth <= innerWidth]; }), [true, true, true]);
    await foto(p, "ajukan");
    await kirim(p); expect("an empty form says what is missing", await all(p, ".kpc-form .fld__error"), ["Tulis alasannya dulu (paling tidak 5 huruf).", "Ketik kata sandimu dulu."]); await foto(p, "ajukan-kosong");
    await isi(p, "admin"); await p.fill(".kpc-form input[type=password]", "bukan-ini"); await kirim(p); expect("a wrong password, and the reason stays", [await until(() => all(p, ".fld__error"), ["Kata sandinya salah."]), await p.inputValue(".kpc-form input[type=password]"), await p.inputValue(".kpc-form textarea")], [["Kata sandinya salah."], "", "modul4 tidak mau jalan"]);
    await p.fill(".kpc-form input[type=password]", `${NIM.admin}rig`); await p.keyboard.press("Enter"); expect("Enter in the password opens it", [await until(() => n(p, ".pkpane"), 1), await langkah(p)], [1, "3 Terbuka"]);
    expect("the head: what, where, who, how long", await txt(p, ".kpc-head"), /^Terminal · PC Server P313 Terbuka \d\d:\d\d oleh .+ · Sisa 60 menit Akhiri$/);
    expect("the shell shows", await until(() => layar(p).then((x) => x.includes("rko@pc-p313") && x), undefined, 9000).then(Boolean), true);
    expect("the PC's command waits, with its ticket", sql(`select aksi, argumen ? 'tiket' from perintah where server_id=${pc.serverId} order by id desc limit 1`), "konsol.buka|t");
    await p.click(".term__xterm"); await p.keyboard.type("uptime"); await p.keyboard.press("Enter"); expect("typing reaches the PC, its answer the screen", [await until(() => r.ketikan(), "uptime\r"), await until(() => layar(p).then((x) => x.includes("$ uptime")), true)], ["uptime\r", true]);
    expect("the PC is told the size", r.masuk.some((x) => typeof x === "string" && /"t":"r"/.test(x)), true); expect("I am alone and in control", await txt(p, ".kpc-room"), /^Di konsol ini admin \(kamu\) · Pembuka · Memegang Kendali$/); await foto(p, "terminal");
    const h = async () => Number(await p.$eval(".xterm-rows", (e) => parseFloat(getComputedStyle(e).fontSize))), h0 = await h(); await click(p, ".term__tools [aria-label='Huruf lebih besar']"); expect("bigger letters", await h() > h0, true);
    await click(p, ".term__tools [aria-label='Layar penuh']"); expect("full screen, and out by the same button", [await p.evaluate(() => document.fullscreenElement?.className.includes("pkpane")), await n(p, "[aria-label='Keluar dari layar penuh']")], [true, 1]); await foto(p, "terminal-penuh", false); await click(p, "[aria-label='Keluar dari layar penuh']");
    await click(p, ".kpc-head .btn", { hasText: "Akhiri" }); expect("it asks before it ends", [await txt(p, `${K} h2`), await n(p, "[role=dialog]:not(dialog)")], ["Akhiri konsol ini?", 0]); await foto(p, "akhiri", false); await dlg(p, "Batalkan"); expect("not yet", [await n(p, K), await n(p, ".pkpane")], [0, 1]);
    await click(p, ".kpc-head .btn", { hasText: "Akhiri" }); await dlg(p, "Akhiri"); expect("closed: the summary", [await until(() => judul(p), "Konsol ditutup"), await langkah(p), await all(p, ".kpc-main .figs dt"), (await txt(p, ".kpc-facts")).includes("Ditutup karena Ditutup sendiri"), (await all(p, ".kpc-main .figs dd"))[3]], ["Konsol ditutup", "4 Selesai", ["Dibuka", "Ditutup", "Lama", "Data"], true, "Menunggu PC Server"]);
    const kanal = sql("select kanal from konsol_pc order by id desc limit 1"); await denyut(pc, { konsol: [{ kanal, status: "selesai", bytes: 2_621_440, transkrip: "x", alasan: "diakhiri" }] }); await p.reload(); await p.waitForSelector(".kpc-main .figs"); expect("the PC's record arrived", (await until(() => all(p, ".kpc-main .figs dd").then((x) => x[3]), "2,5 MB")), "2,5 MB");
    expect("it leads the last consoles, with number, person and reason", (await all(p, ".kpc-last li"))[0], /^Terminal · 1 menit PK-0001 .+ · Hari ini .+ modul4 tidak mau jalan$/); expect("Audit is one click away", await n(p, ".kpc a[href*='audit=konsol']"), 2); await foto(p, "selesai");
    await click(p, ".kpc-main .btn", { hasText: "Ajukan Lagi" }); expect("again: a new form, the password asked again", [await judul(p), await p.inputValue(".kpc-form input[type=password]")], ["Buka Konsol PC Server", ""]); await close();
  },

  /** A plain asisten asks; the Koordinator answers. */
  async setuju() {
    await hari(); const r = new Relay(), a = await buka("asisten", r); expect("others wait for approval", [await all(a.p, ".kpc-steps li"), (await txt(a.p, ".kpc-rules")).includes("Perlu disetujui"), await txt(a.p, ".kpc-form .btn--primary")], [["1 Ajukan", "2 Disetujui", "3 Terbuka", "4 Selesai"], true, "Ajukan"]);
    await isi(a.p, "asisten"); await kirim(a.p); expect("waiting", [await until(() => judul(a.p), "Menunggu persetujuan"), await langkah(a.p), await n(a.p, ".pkpane")], ["Menunggu persetujuan", "2 Disetujui", 0]); await foto(a.p, "menunggu");
    const b = await buka("admin", r); expect("the request stands on top", await txt(b.p, ".kpc-req"), /^Permintaan Konsol PC Server Perlu jawabanmu Siapa .+ Yang dibuka Terminal · PC Server P313 Alasan modul4 tidak mau jalan Diajukan .+ Catatan \(boleh kosong\) Tolak Setujui$/); await foto(b.p, "permintaan"); expect("and nobody else can open one", await judul(b.p), "PC Server ini sedang dipakai");
    await b.p.fill(".kpc-req input", "besok saja ya"); await click(b.p, ".kpc-req .btn", { hasText: "Tolak" }); expect("declined, with the reason, and no figures of a console that never opened", [await until(() => judul(a.p), "Konsol tidak jadi dibuka", 9000), /Ditolak oleh .+: besok saja ya/.test(await txt(a.p, ".kpc-facts")), await n(a.p, ".kpc-main .figs")], ["Konsol tidak jadi dibuka", true, 0]); await foto(a.p, "ditolak");
    await click(a.p, ".kpc-main .btn", { hasText: "Ajukan Lagi" }); await isi(a.p, "asisten"); await kirim(a.p); await until(() => judul(a.p), "Menunggu persetujuan"); await click(a.p, ".kpc-main .btn", { hasText: "Batalkan" }); expect("taken back", await until(() => txt(a.p, ".kpc-facts").then((x) => !!x?.includes("Dibatalkan")), true), true);
    await click(a.p, ".kpc-main .btn", { hasText: "Ajukan Lagi" }); await isi(a.p, "asisten"); await kirim(a.p); await until(() => n(b.p, ".kpc-req"), 1, 9000); await click(b.p, ".kpc-req .btn", { hasText: "Setujui" }); expect("approved: it opens by itself", [await until(() => n(a.p, ".pkpane"), 1, 9000), await until(() => n(b.p, ".kpc-req"), 0)], [1, 0]);
    expect("the approver can join", await until(() => judul(b.p), "Konsol PC Server Sedang Terbuka"), "Konsol PC Server Sedang Terbuka"); await foto(b.p, "gabung"); await a.close(); await b.close();
  },

  /** A console opened without approval: Oke, Tanya, Tolak. */
  async kabar() {
    await hari(); const r = new Relay(), a = await terbuka("admin", r), b = await buka("pencipta", r); expect("the notice", [await txt(b.p, ".kpc-req h2"), await all(b.p, ".kpc-req .btn")], ["Konsol PC Server Dibuka Tanpa Persetujuan", ["Tolak", "Tanya", "Oke"]]); await foto(b.p, "kabar");
    await click(b.p, ".kpc-req .btn", { hasText: "Tanya" }); expect("a question needs words", [await txt(b.p, `${K} h2`), await b.p.locator(`${K} .btn--primary`).isDisabled()], ["Tanya ke yang Membuka", true]); await b.p.fill(`${K} textarea`, "Sampai jam berapa?"); await foto(b.p, "tanya", false); await dlg(b.p, "Kirim"); expect("sent, and the notice leaves", [await toast(b.p, "Pertanyaan terkirim."), await until(() => n(b.p, ".kpc-req"), 0)], ["Pertanyaan terkirim.", 0]);
    expect("the opener reads it over the terminal, which stays", [/bertanya: Sampai jam berapa\?/.test(await until(() => txt(a.p, ".kpc-notes"), undefined, 9000)), r.no], [true, 1]); await foto(a.p, "catatan");
    sql("delete from konsol_keberatan"); await b.p.reload(); await b.p.waitForSelector(".kpc-req"); await click(b.p, ".kpc-req .btn", { hasText: "Tolak" }); await b.p.fill(`${K} textarea`, "Jangan sekarang"); await dlg(b.p, "Tolak dan Putuskan"); expect("rejecting cuts it off, and the opener sees by whom and why", await until(() => txt(a.p, ".kpc-facts").then((x) => /Diputus oleh .+: Jangan sekarang/.test(x ?? "")), true, 9000), true);
    await a.close(); await b.close();
  },

  /** Two people in one room, one in control. */
  async ruang() {
    await hari(); const r = new Relay(), a = await terbuka("admin", r), b = await buka("asisten", r); expect("someone else's console: join with a reason", [await judul(b.p), await txt(b.p, ".kpc-form .btn--primary"), await n(b.p, ".kpc-steps")], ["Konsol PC Server Sedang Terbuka", "Minta Gabung", 0]);
    await kirim(b.p); expect("both are needed", (await all(b.p, ".fld__error")).length, 2); await isi(b.p, "asisten", "mau bantu cek log"); await kirim(b.p); expect("waiting to be let in", await until(() => judul(b.p), "Menunggu Izin Gabung"), "Menunggu Izin Gabung"); await foto(b.p, "tunggu-gabung");
    expect("the owner is asked", await until(() => txt(a.p, ".kpc-req h2"), "Minta Gabung ke Konsol", 9000), "Minta Gabung ke Konsol"); await foto(a.p, "minta-gabung"); await click(a.p, ".kpc-req .btn", { hasText: "Tolak" }); expect("no", await until(() => txt(b.p, ".kpc-form .note--warn"), "Permintaan gabungmu ditolak. Kamu bisa minta lagi.", 9000), "Permintaan gabungmu ditolak. Kamu bisa minta lagi.");
    await isi(b.p, "asisten", "mau bantu cek log"); await kirim(b.p); await until(() => n(a.p, ".kpc-req"), 1, 9000); await click(a.p, ".kpc-req .btn", { hasText: "Setujui" }); expect("yes: the same shell", [await until(() => n(b.p, ".pkpane"), 1, 9000), await until(() => layar(b.p).then((x) => x.includes("pc-p313")), true, 9000), r.orang.length], [1, true, 2]);
    expect("only watching", [await until(() => txt(b.p, ".kpc-room").then((x) => x?.includes("Minta Kendali")), true), await n(b.p, ".kpc-head .btn--danger")], [true, 0]); const n0 = r.ketikan().length; await b.p.click(".term__xterm"); await b.p.keyboard.type("rm"); await sleep(300); expect("a watcher's keys go nowhere", r.ketikan().length, n0); await foto(b.p, "menonton");
    await click(b.p, ".kpc-room .btn", { hasText: "Minta Kendali" }); expect("the controller is asked inside the pane", await until(() => txt(a.p, ".pkctl b"), "asisten minta kendali"), "asisten minta kendali"); await foto(a.p, "minta-kendali"); await click(a.p, ".pkctl .btn", { hasText: "Tolak" }); expect("kept", await until(() => txt(b.p, ".pkkabar"), "Permintaan kendalimu ditolak."), "Permintaan kendalimu ditolak.");
    await click(b.p, ".kpc-room .btn", { hasText: "Minta Kendali" }); await click(a.p, ".pkctl .btn", { hasText: "Beri Kendali" }); expect("given", [await until(() => txt(b.p, ".pkkabar"), "Kamu sekarang memegang kendali."), await until(() => txt(b.p, ".kpc-room").then((x) => x.includes("asisten (kamu) · Memegang Kendali")), true)], ["Kamu sekarang memegang kendali.", true]);
    await b.p.click(".term__xterm"); await b.p.keyboard.type("ls"); expect("now they type", (await until(() => r.ketikan().endsWith("ls") && "ls")), "ls"); expect("Audit has the hand over", sql("select count(*) from audit where aksi='konsol_kendali'"), "1");
    await click(b.p, ".kpc-head .btn", { hasText: "Keluar" }); expect("leaving gives control back", [await until(() => judul(b.p), "Konsol PC Server Sedang Terbuka"), await until(() => r.orang.length, 1), await n(a.p, ".pkpane")], ["Konsol PC Server Sedang Terbuka", 1, 1]); await a.close(); await b.close();
  },

  /** A slow laptop: the first picture comes in the same moment as the connection, and must not be lost. */
  async gambarPertama() {
    await hari(); const r = new Relay(); r.jenis = "guac"; const { p, close } = await terbuka("admin", r, { target: "Layar PC Server" });
    await (await p.context().newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: 6 }); let hilang = 0;
    for (let i = 0; i < 8; i++) { await p.reload(); await p.waitForSelector(".vnc__screen--guac canvas", { state: "attached", timeout: 20000 }); if (await until(() => n(p, ".vnc__wait"), 0, 3000)) hilang++; }
    expect("opened eight times on a slow laptop: pictures lost", hilang, 0); await close();
  },

  /** The PC's screen: noVNC, its tools, a watcher on a phone. */
  async layar() {
    await hari(); const r = new Relay(); r.jenis = "rfb"; const { p, close } = await terbuka("admin", r, { target: "Layar PC Server" }); expect("a picture", [await until(() => n(p, ".vnc__screen canvas"), 1, 9000), await until(() => n(p, ".vnc__wait"), 0, 9000), await txt(p, ".vnc__bar")], [1, 0, "Layar asli PC Server, yang tampil di monitor HDMI. Yang kamu lihat sama dengan yang di PC Server."]);
    expect("the whole screen fits the window", await p.$eval(".vnc__frame", (e) => e.getBoundingClientRect().height < innerHeight * 0.8), true); await foto(p, "layar");
    await click(p, "[aria-label='Kirim tombol ke PC Server']"); expect("the keys a browser would keep", (await all(p, ".vnc__key")).length, 6); await foto(p, "layar-tombol", false); const k0 = r.masuk.length; await click(p, ".vnc__key", { hasText: "Ctrl+Alt+Del" }); expect("sent: three down, three up, and the list closes", [r.masuk.slice(k0).filter((x) => x[0] === 4).length, await n(p, ".vnc__key"), await txt(p, ".pkkabar")], [6, 0, "Ctrl+Alt+Del terkirim ke PC Server."]);
    await click(p, "[aria-label='Kirim tombol ke PC Server']"); await p.keyboard.press("Escape"); expect("Esc closes it", await n(p, ".vnc__key"), 0);
    await click(p, "[aria-label='Papan klip PC Server']"); await p.fill(`${K} textarea`, "halo"); await foto(p, "papan-klip", false); await dlg(p, "Kirim ke PC Server"); expect("the clipboard goes over", [r.masuk.some((x) => x[0] === 6 && x.toString().endsWith("halo")), await n(p, K)], [true, 0]);
    await click(p, "[aria-label='Layar penuh']"); await click(p, "[aria-label='Papan klip PC Server']"); expect("a dialog opens inside full screen", await p.$eval(K, (e) => { const b = e.getBoundingClientRect(); return !!document.fullscreenElement?.contains(e) && document.elementFromPoint(b.x + b.width / 2, b.y + 30)?.closest("dialog") === e; }), true); await foto(p, "layar-penuh", false); await dlg(p, "Batalkan"); await click(p, "[aria-label='Keluar dari layar penuh']"); await close();
    const g = new Relay(); g.jenis = "guac"; await hari(); const s = await terbuka("admin", g, { target: "Layar PC Server" }); expect("KDE's screen through Guacamole", [await until(() => n(s.p, ".vnc__screen--guac canvas").then((x) => x > 0), true, 9000), await until(() => n(s.p, ".vnc__wait"), 0, 9000)], [true, 0]); await foto(s.p, "layar-kde");
    const hp = await buka("pencipta", g, { w: 390, h: 844 }); await isi(hp.p, "pencipta", ""); await kirim(hp.p); expect("a phone only watches", [await until(() => txt(hp.p, ".vnc__bar").then((x) => x?.includes("Hanya Melihat")), true, 9000), await wide(hp.p)], [true, 0]); await foto(hp.p, "layar-hp"); await hp.close(); await s.close();
  },

  /** Keys held on the PC when the page goes away: guacd never lets them go by itself (user.c, leave handler), so the page must. */
  async tombolTersangkut() {
    await hari(); const r = new Relay(); r.jenis = "guac"; const { p, close } = await terbuka("admin", r, { target: "Layar PC Server" }); const kunci = () => [...r.ketikan().matchAll(/3\.key,\d+\.(\d+),1\.([01]);/g)].map((m) => `${m[1]}${m[2] === "1" ? "+" : "-"}`), CTRL = "65507";
    const siap = async () => { await p.waitForSelector(".vnc__screen--guac canvas", { state: "attached", timeout: 20000 }); await until(() => n(p, ".vnc__wait"), 0, 5000); await p.focus(".vnc__screen--guac"); r.masuk = []; };
    await siap(); await p.keyboard.press("a"); await until(() => kunci().at(-1), "97-", 3000); const awal = kunci(); expect("the first key: every modifier is let go before it", [["65505", "65507", "65513", "65515", "65506", "65508", "65514", "65516"].every((k) => awal.indexOf(`${k}-`) > awal.indexOf(`${k}+`) && awal.includes(`${k}+`)), awal.slice(-2)], [true, ["97+", "97-"]]);
    r.masuk = []; await p.keyboard.press("b"); expect("only once for each connection", await until(() => kunci().join(), "98+,98-", 3000), "98+,98-");
    r.masuk = []; await p.keyboard.down("Control"); await p.evaluate(() => window.dispatchEvent(new Event("blur"))); expect("another window: Ctrl is let go", await until(() => kunci().join(), `${CTRL}+,${CTRL}-`, 3000), `${CTRL}+,${CTRL}-`);
    await p.keyboard.up("Control"); r.masuk = []; await p.keyboard.down("Control"); await p.evaluate(() => window.dispatchEvent(new Event("pagehide"))); expect("the page goes: the same", await until(() => kunci().join(), `${CTRL}+,${CTRL}-`, 3000), `${CTRL}+,${CTRL}-`); await p.keyboard.up("Control");
    await p.reload(); await siap(); await p.mouse.click(700, 600); expect("after a refresh a click also lets them go first", await until(() => kunci().includes(`${CTRL}-`), true, 3000), true); await close();
  },

  /** No PC, a dropped line, an error of the PC, another tab, idle, and the relay closing it. */
  async putus() {
    await hari(); const r = new Relay(); r.pc = false; const { p, close } = await terbuka("admin", r, { before: (q) => q.clock.install() }); const st = () => txt(p, ".pkstatus"); expect("waiting for the PC", [await until(st, "Menunggu PC Server menyambung ke relay. Biasanya di bawah 30 detik."), (await txt(p, ".kpc-room")).includes("Menunggu PC Server")], ["Menunggu PC Server menyambung ke relay. Biasanya di bawah 30 detik.", true]); await foto(p, "menyambung");
    await p.clock.fastForward(50_000); expect("too slow: call it again", (await until(() => st().then((x) => x?.endsWith("Panggil PC Server Lagi")), true)), true); r.pc = true; await click(p, ".pkstatus .btn"); expect("it answers", [await until(() => n(p, ".pkstatus"), 0, 9000), sql("select count(*) from perintah where aksi='konsol.buka'")], [0, "2"]);
    r.putus(4002); expect("the line drops", await until(st, "Sambungan ke PC Server terputus. Sambung Lagi"), "Sambungan ke PC Server terputus. Sambung Lagi"); await foto(p, "terputus"); expect("the toolbar stays free of the layer", await p.evaluate(() => document.querySelector(".pkpane__over").getBoundingClientRect().top >= document.querySelector(".term__bar").getBoundingClientRect().bottom - 1), true);
    r.kode = "port_dipakai"; await click(p, ".pkstatus .btn"); expect("the PC's own error", await until(st, "Port layar di PC Server dipakai program lain. Sambung Lagi"), "Port layar di PC Server dipakai program lain. Sambung Lagi"); r.kode = null; await click(p, ".pkstatus .btn"); await until(() => n(p, ".pkstatus"), 0);
    r.putus(4000); expect("opened in another tab", await until(st, "Kamu membuka konsol ini di tab lain. Sambung Lagi"), "Kamu membuka konsol ini di tab lain. Sambung Lagi"); await click(p, ".pkstatus .btn"); await until(() => n(p, ".pkstatus"), 0);
    await p.clock.fastForward(9 * 60_000 + 5000); expect("nine idle minutes: a warning that counts", await until(() => txt(p, ".kpc-idle").then((x) => /^Tidak ada ketikan 9 menit\. Konsol putus dalam \d+ detik\. Masih di Sini$/.test(x ?? "")), true), true); await foto(p, "diam"); await click(p, ".kpc-idle .btn"); expect("still here", [await until(() => n(p, ".kpc-idle"), 0), r.masuk.includes('{"t":"hidup"}')], [0, true]);
    r.putus(4003, "diam"); expect("closed by the relay: the summary says why", await until(() => txt(p, ".kpc-facts").then((x) => !!x?.includes("Ditutup karena Diam 10 menit")), true, 9000), true); await close();
  },

  /** During a session: only with a reason. */
  async paksa() {
    fresh(); clock("09:16"); sandi(); pc = await pasang("iris-pc-01", "PC Server P313"); const aw = await buka("admin", new Relay()); await aw.p.fill(".kpc-form textarea", "cek layanan mosquitto"); rig("session", "2", "2026-12-01"); await sleep(1500); await aw.p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    expect("a session starts while a reason is being typed", await until(() => judul(aw.p), "Ada sesi berjalan", 20000), "Ada sesi berjalan"); await aw.p.fill(".kpc-main input", "hotspot mati"); await click(aw.p, ".kpc-main .btn--danger"); expect("the typed reason is still there", await aw.p.locator(".kpc-form textarea").inputValue(), "cek layanan mosquitto"); await aw.close(); const r = new Relay(), { p, close } = await buka("admin", r);
    expect("a session blocks it", [await judul(p), (await txt(p, ".kpc-main")).includes("sedang berjalan. Konsol bisa mengganggu praktikan."), await p.locator(".kpc-form textarea").isVisible()], ["Ada sesi berjalan", true, false]); await foto(p, "sesi"); await click(p, ".kpc-main .btn", { hasText: "Tunggu Sesi Selesai" }); expect("waiting leads to the overview", await until(() => n(p, ".kpc-main"), 0), 0); await click(p, "[role=tab]", { hasText: "Konsol" }); await until(() => n(p, ".kpc-main"), 1); const tetap = p.locator(".kpc-main .btn--danger"); await p.fill(".kpc-main input", "wifi"); expect("four letters are not a reason", await tetap.isDisabled(), true); await p.fill(".kpc-main input", "hotspot mati"); await click(p, ".kpc-main .btn--danger");
    expect("the form, with that reason on top", [await judul(p), await txt(p, ".kpc-form .note--warn")], ["Buka Konsol PC Server", "Dibuka saat sesi berjalan, alasannya: hotspot mati"]); await foto(p, "paksa"); await isi(p, "admin"); await kirim(p); expect("open, and written down", [await until(() => n(p, ".pkpane"), 1), sql("select override_alasan from konsol_pc")], [1, "hotspot mati"]); await close();
  },

  /** The banner on every tab, for everyone else. */
  async spanduk() {
    await hari(); const r = new Relay(), a = await terbuka("admin", r), b = await buka("pencipta", r, { tab: "ringkasan" }), B = ".gbanner--warn"; expect("who, how long, and the two ways", [await until(() => txt(b.p, B).then((x) => /^Konsol PC Server dibuka oleh .+ · sisa (59|60) menit Lihat atau Gabung Putuskan$/.test(x ?? "")), true, 9000)], [true]); await foto(b.p, "spanduk");
    await click(b.p, `${B} .btn`, { hasText: "Putuskan" }); expect("cutting off needs a reason", [await txt(b.p, `${K} h2`), await b.p.locator(`${K} .btn--danger`).isDisabled(), (await txt(b.p, K)).includes("Paling tidak 5 huruf.")], ["Putuskan Konsol PC Server?", true, true]); await foto(b.p, "putuskan", false); await b.p.keyboard.press("Escape"); await sleep(300);
    await click(b.p, `${B} .btn`, { hasText: "Lihat atau Gabung" }); expect("join leads to the tab, no reason asked of the Pencipta", [await until(() => judul(b.p), "Konsol PC Server Sedang Terbuka"), await n(b.p, ".kpc-form input:not([type=password])")], ["Konsol PC Server Sedang Terbuka", 0]);
    const c = await buka("asisten", null, { tab: "ringkasan" }); expect("a plain asisten may look, not cut", await until(() => all(c.p, `${B} .btn`), ["Lihat atau Gabung"]), ["Lihat atau Gabung"]); await c.close();
    await click(b.p, `${B} .btn`, { hasText: "Putuskan" }); await b.p.fill(`${K} textarea`, "PC mau dimatikan"); await dlg(b.p, "Putuskan"); expect("cut, and the opener reads why", [await toast(b.p, "Konsol diputus. Tercatat di Audit."), await until(() => txt(a.p, ".kpc-facts").then((x) => /Diputus oleh .+: PC mau dimatikan/.test(x ?? "")), true, 9000), await until(() => n(b.p, B), 0)], ["Konsol diputus. Tercatat di Audit.", true, 0]); await a.close(); await b.close();
  },

  /** What the site or the PC cannot do, other languages, small and light screens. */
  async keadaan() {
    await hari(); const x = await buka("admin", null, { before: ubah((d) => { d.siap = false; d.layar = "layar_tidak_ada"; d.pemeriksa = []; }) }); expect("no relay: said, and nothing to press", [(await txt(x.p, ".kpc-main .note--warn")).startsWith("Relay Konsol belum diatur"), await x.p.locator(".kpc-form .btn--primary").isDisabled(), await x.p.locator(".kpc-what button").nth(1).isDisabled(), (await txt(x.p, ".kpc-what")).includes("Tidak ada desktop di HDMI"), (await txt(x.p, ".kpc-side")).includes("Belum ada yang perlu dikabari.")], [true, true, true, true, true]); await foto(x.p, "belum-diatur");
    await click(x.p, ".kpc-safe summary"); expect("how it is guarded, on request", (await all(x.p, ".kpc-safe li")).length, 5); await foto(x.p, "dijaga"); await x.close();
    sql(`update asisten set password_hash=null where nim='${NIM.admin}'`); const y = await buka("admin", null); await isi(y.p, "admin"); await kirim(y.p); expect("the starting password is refused", await until(() => txt(y.p, ".kpc-form .fld__error"), "Ganti kata sandi awalmu dulu di halaman Akun."), "Ganti kata sandi awalmu dulu di halaman Akun."); await y.close(); sandi();
    for (const [lang, h2, no] of [["/en", "Open the PC Server Console", /\bmin\b|[–—]/]]) { const e = await buka("admin", null, { lang }); expect(`in ${lang}`, [await judul(e.p), no.test(await txt(e.p, ".kpc"))], [h2, false]); await e.close(); }
    for (const [w, h, theme] of [[1920, 1080, "light"], [1440, 900, "dark"], [390, 844, "dark"], [390, 844, "light"]]) { const e = await buka("admin", null, { w, h, theme }); expect(`${w} ${theme}: no sideways scroll, every button whole`, [await wide(e.p), await e.p.$$eval(".kpc button, .kpc input, .kpc textarea", (y) => y.filter((b) => b.getClientRects().length && (b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > innerWidth)).length)], [0, 0]); await foto(e.p, `ajukan-${w}-${theme}`); await e.close(); }
    const r = new Relay(), t = await terbuka("admin", r, { w: 390, h: 844, theme: "light" }); expect("the terminal on a phone", [await until(() => layar(t.p).then((y) => y.includes("pc-p313")), true, 9000), await wide(t.p)], [true, 0]); await foto(t.p, "terminal-390-light"); await t.close();
    const q = await buka("admin", r, { theme: "light", w: 1440, h: 900 }); await until(() => layar(q.p).then((y) => y.includes("pc-p313")), true, 9000); await foto(q.p, "terminal-1440-light"); await click(q.p, "[aria-label='Layar penuh']"); await foto(q.p, "terminal-penuh-light", false); await q.close();
  },

  /** The page hides the tab instead of removing it: the shell keeps running and fits again. */
  async sembunyi() {
    await hari(); const r = new Relay(), { p, close } = await terbuka("admin", r); await until(() => layar(p).then((x) => x.includes("pc-p313")), true, 9000); const kolom = () => JSON.parse(r.masuk.filter((x) => typeof x === "string" && x.includes('"r"')).at(-1)).c, k0 = kolom(), kali = r.masuk.length;
    const sembunyi = (x) => p.evaluate((x) => { document.querySelector(".kpc").parentElement.hidden = x; }, x); await sembunyi(true); await sleep(400); expect("hidden: no size is sent, the line stays", [r.masuk.length, r.orang.length, errors.length], [kali, 1, 0]); r.kirim(r.orang[0], "selagi tersembunyi ");
    await p.setViewportSize({ width: 1100, height: 900 }); await sembunyi(false); expect("shown narrower: it fits again, with what came meanwhile", [await until(() => kolom() < k0, true), await until(() => layar(p).then((x) => x.includes("selagi tersembunyi")), true), r.no, await wide(p)], [true, true, 1, 0]); await close();
  },
});
