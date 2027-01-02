/** ZSH's panel at every size it can have: each tab looked at, and whatever is cut off named. RIG_INSTANCE=1 node slices/v2-build/zsh-lihat.mjs [size ...] */
import { mkdirSync } from "node:fs";
import { open } from "../../lib.mjs";
import { AKAR, akses, BASE, cek, jalankan, kode, nyalakan, SANDI, segar } from "./zsh-kit.mjs";

const FOTO = `${AKAR}.rig/shots/audit/zsh-lihat`; mkdirSync(FOTO, { recursive: true });
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const L = (mode, o = {}) => ({ mode, bagian: 0.5, x: 20, y: 10, w: 1100, h: 700, ...o });
const UKURAN = {
  penuh: [1920, 1080, L("penuh")], jendela: [1920, 1080, L("bebas")], sempit: [1920, 1080, L("bebas", { w: 720, h: 620 })], kecil: [1920, 1080, L("bebas", { w: 420, h: 420 })],
  kanan: [1920, 1080, L("kanan")], kiri: [1920, 1080, L("kiri", { bagian: 0.25 })], bawah: [1920, 1080, L("bawah", { bagian: 0.4 })], laptop: [1366, 768, L("kanan")], hp: [390, 844, L("penuh")], hp320: [320, 640, L("penuh")],
};
const TAB = { ringkas: [], situs: [], db: ["#t-z-struktur", "#t-z-diagram", '.zsh [aria-label="Isi diagram"] button:nth-child(2)', "#t-z-sql"], akun: ['.zsh [aria-label="Daftar"] button:nth-child(2)'], log: [], kesehatan: [], sistem: [] };
const DIALOG = [["tampilan", "ringkas", '.zsh [aria-label="Tampilan dan akun"]'], ["ubah", "akun", '.zsh__acts .btn:has-text("Ubah")'], ["sandi", "akun", '.zsh__acts .btn:has-text("Atur Ulang Sandi")'], ["rawat", "situs", '.zsh .btn:has-text("Nyalakan Sekarang")'], ["tutup", "situs", '.zsh .btn:text-is("Tutup")'], ["gerbang", "sistem", '.zsh__list > li:has-text("GERBANG_SEELABS") .switch'], ["pulih", "sistem", '.zsh .btn:text-is("Pulihkan")'], ["pulihtabel", "sistem", '.zsh .btn:has-text("Satu Tabel")'], ["ulang", "sistem", '.zsh .btn:has-text("Mulai Ulang")']];
/** What the eye would miss: a box that hides part of its content, or something that stands outside the panel. */
const ukur = (di) => {
  const p = document.querySelector(di), P = p.getBoundingClientRect(), temu = new Set();
  const nama = (e) => `${e.tagName.toLowerCase()}.${String(e.getAttribute("class") ?? "").split(" ").slice(0, 3).join(".")} "${(e.getAttribute("aria-label") || e.textContent || e.placeholder || "").trim().replace(/\s+/g, " ").slice(0, 30)}"`;
  for (const e of p.querySelectorAll("*")) {
    const s = getComputedStyle(e), r = e.getBoundingClientRect(); if (!r.width || !r.height || e.closest(".sr, .sr-only, svg") || r.width <= 2) continue;
    if (e.closest("table, .zsh__diagram") && !e.matches(".btn")) { /* a table scrolls in its own box, which is looked at below */ } else if (r.right > P.right + 1 || r.left < P.left - 1) temu.add(`outside ${nama(e)}`);
    if (s.overflowX !== "visible" && e.scrollWidth > e.clientWidth + 1 && !(e.matches("input") && e.value) && !e.matches("select, textarea, pre, .tw11:has(.zsh__cell), .tw11:has(.zsh__hasil), .tw11, .truncate, .zsh__diagram, .sr-only")) temu.add(`cut ${nama(e)} ${e.clientWidth}<${e.scrollWidth}`);
    if (e.matches("input[placeholder]") && !e.value) { const k = document.createElement("canvas").getContext("2d"); k.font = s.font; if (k.measureText(e.placeholder).width > e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) + 1) temu.add(`placeholder cut ${nama(e)}`); }
    if (e.matches("button, a.btn, input, select") && !e.closest("table, .zsh__tree") && (r.height < 24 || r.width < 24)) temu.add(`small ${nama(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  // Neighbours in the bar and in rows of buttons must not lie on each other.
  for (const b of p.querySelectorAll(".zsh__bar, .acts, .fb, .card__head")) { const k = [...b.children].filter((x) => x.offsetWidth).map((x) => [x, x.getBoundingClientRect()]); for (const [i, [x, a]] of k.entries()) for (const [y, c] of k.slice(i + 1)) if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 2 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 2) temu.add(`overlap ${nama(x)} / ${nama(y)}`); }
  const m = p.querySelector(".zsh__main"); return { temu: [...temu], ruang: m && `${m.clientWidth}x${m.clientHeight}` };
};
nyalakan();
let kue;
await jalankan(Object.fromEntries(Object.entries(UKURAN).map(([nama, [w, h, letak]]) => [nama, async () => {
  const s = await open("asisten", { w, h }), p = s.page; p.setDefaultTimeout(5000); await p.context().setExtraHTTPHeaders({ "cf-access-jwt-assertion": akses() });
  if (!kue) { const r = await p.request.post(`${BASE}/api/zsh/masuk`, { headers: { origin: BASE }, data: { sandi: SANDI, kode: await kode() } }); kue = /__Host-zsh=([^;]+)/.exec(r.headers()["set-cookie"])[1]; }
  segar(); await p.context().addCookies([{ name: "__Host-zsh", value: kue, url: BASE.replace("http:", "https:"), httpOnly: true, secure: true, sameSite: "Strict" }]);
  await p.addInitScript((l) => { localStorage.setItem("zsh", "1"); localStorage.setItem("iris-zsh-letak", l); }, JSON.stringify(letak));
  await p.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" }); await p.waitForSelector(".zsh-fab", { state: "attached", timeout: 9000 }); await tidur(500); await p.click(".zsh-fab"); await p.waitForSelector(".zsh__body");
  for (const [tab, lagi] of Object.entries(TAB)) { await p.click(`#t-z-${tab}`); for (const [i, k] of ["", ...lagi].entries()) { if (k) try { await p.click(k); } catch { cek(`${nama} ${tab}: ${k} can be pressed`, false); continue; } await tidur(700); const u = await p.evaluate(ukur, ".zsh"); cek(`${nama} ${tab}${i || ""} (${u.ruang})`, !u.temu.length, u.temu.join(" | ")); await p.locator(".zsh").screenshot({ path: `${FOTO}/${nama}-${tab}${i || ""}.png` }); } }
  // What opens over the panel: inside the window, nothing cut, its buttons in reach.
  for (const [nama2, tab, k] of DIALOG) {
    await p.click(`#t-z-${tab}`); await tidur(500); const t = p.locator(k).first(); if (!(await t.count())) { console.log(`-- ${nama2}: not here`); continue; }
    try { await t.click(); await p.waitForSelector(".zsh dialog[open]"); } catch { cek(`${nama} opens ${nama2}`, false); continue; }
    await tidur(400); const u = await p.evaluate(ukur, ".zsh dialog[open]"); const luar = await p.evaluate(() => { const r = document.querySelector(".zsh dialog[open]").getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; });
    cek(`${nama} dialog ${nama2}`, !u.temu.length && !luar, `${luar ? "outside the window | " : ""}${u.temu.join(" | ")}`); await p.screenshot({ path: `${FOTO}/${nama}-d-${nama2}.png` }); await p.keyboard.press("Escape"); await tidur(300);
  }
  await s.close();
}])));
