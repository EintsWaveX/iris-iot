// What the hunt's three suites share: a scoreboard of their own (the real server.py on a free port, fictional people), boards whose
// distance the test sets, an asisten on the socket, and phones. HUNT_PORT picks the port, so suites can run side by side.
import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { errors, sleep, until } from "./kit.mjs";
export { all, clean, click, errors, expect, failures, n, run, sleep, txt, until, wide } from "./kit.mjs";

const R = new URL("../../../../", import.meta.url).pathname;
const M4 = `${process.env.MODUL4 ?? `${R}../iris-iot-modul4`}/`;
const PORT = Number(process.env.HUNT_PORT ?? 8795), DIR = `${R}.rig/hunt/uji-${PORT}/`;
export const HTTP = `http://127.0.0.1:${PORT}`;
/** The asisten token that holds now: fixed, or without `tetap` the one the server last printed. */
export let TOKEN = "RIGHUNT";
export const SHOTS = `${R}.rig/shots/audit/v2-build/hunt/`;
const wib = (d = new Date()) => `${d.toTimeString().slice(0, 8)}:${String(d.getMilliseconds()).padStart(3, "0")}`;
/** The NIM of person k (0 to 3) of Kelompok g in session 4. */
export const nim = (g, k = 0) => `9991${String(61 + 4 * (g - 1) + k).padStart(8, "0")}`;

let proses, browser;
process.on("exit", () => proses?.kill("SIGKILL"));

/** Starts the server on an empty folder. `simpan`: on the folder as it stands, for a restart. `tetap: false`: every session gets
    new codes, as on the lab PC. `nama`: the Kelompok names, or what makes one from the session and the place. */
export async function server({ simpan, jaringan = "internet", kelompok = 5, nama, tetap = true } = {}) {
  await matikan();
  TOKEN = "RIGHUNT";
  if (!simpan) {
    rmSync(DIR, { recursive: true, force: true });
    mkdirSync(`${DIR}public`, { recursive: true });
    for (const f of ["server.py", "build.py"]) cpSync(`${M4}${f}`, DIR + f);
    for (const f of ["src", "tools"]) symlinkSync(`${M4}${f}`, DIR + f);
    execFileSync("python3", ["-B", "build.py"], { cwd: DIR, stdio: ["ignore", "ignore", "inherit"] });
    const regu = (s) => Object.fromEntries(Array.from({ length: kelompok }, (_, i) => [i + 1, {
      nama: (typeof nama === "function" ? nama(s, i) : nama?.[i]) ?? ["Vela", "Lyra", "Cygnus", "Orion", "Carina", "Draco", "Pyxis", "Lepus", "Corvus", "Ara"][i], aktif: true,
      anggota: [0, 1, 2, 3].map((k) => ({ nim: s === 4 ? nim(i + 1, k) : `9990${s}${String(i * 4 + k).padStart(7, "0")}`, nama: `${["Ivan", "Jihan", "Kevin", "Lutfi"][k]} Sampel ${i + 1}` })) }]));
    writeFileSync(`${DIR}jadwal-impor.json`, JSON.stringify({ sesi: ["06:30", "09:30", "12:30", "15:30"].map((mulai, i) => ({ id: i + 1, mulai, regu: regu(i + 1) })) }));
  }
  proses = spawn("python3", ["-B", "-u", "server.py", "--host", "127.0.0.1", "--port", String(PORT), "--token", TOKEN, ...(tetap ? ["--tetap"] : []), "--jaringan", jaringan,
    "--sesi-jam", "00:00,00:01,00:02,00:03", "--sesi-durasi", "1440", "--jadwal-impor", `${DIR}jadwal-impor.json`], { cwd: DIR, stdio: ["ignore", tetap ? "ignore" : "pipe", "pipe"] });
  proses.stdout?.on("data", (d) => { for (const [, t] of String(d).matchAll(/TOKEN ASISTEN: ([A-Z0-9 ]+?) *\|/g)) TOKEN = t.replaceAll(" ", ""); });
  proses.stderr.on("data", (d) => String(d).includes("Traceback") && errors.push(`server: ${d}`));
  if (!(await until(() => fetch(HTTP).then((r) => r.ok, () => false), undefined, 10000))) throw new Error("the server did not answer");
}
export async function matikan() {
  if (!proses) return;
  const mati = new Promise((r) => proses.once("exit", r));
  proses.kill("SIGTERM");
  await Promise.race([mati, sleep(3000)]);
  proses = undefined;
}
/** The server stands still with its sockets open, as when the PC hangs; `cairkan` lets it go on. */
export const bekukan = () => proses.kill("SIGSTOP");
export const cairkan = () => proses.kill("SIGCONT");
export const ada = (f) => existsSync(DIR + f);

/** A socket that asks and waits for the answer to that action. */
async function soket(jalur = "/live") {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}${jalur}`), menunggu = [];
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  const s = { ws, bingkai: null, kirim: (isi) => ws.send(JSON.stringify(isi)),
    tunggu: (aksi) => new Promise((ok, no) => { menunggu.push({ aksi, ok }); setTimeout(() => no(new Error(`no answer to ${aksi}`)), 4000); }),
    tanya: (aksi, isi = {}) => { const j = s.tunggu(aksi); s.kirim({ aksi, ...isi }); return j; } };
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if ((m.tipe ?? "bingkai") === "bingkai") { s.bingkai = { ...s.bingkai, ...m }; return; }
    const i = menunggu.findIndex((w) => w.aksi === (m.aksi ?? m.tipe));
    if (i >= 0) menunggu.splice(i, 1)[0].ok(m);
  };
  return s;
}
/** An asisten without a page. */
export async function asisten() {
  const s = await soket();
  await s.tanya("halo", { token: TOKEN });
  return s;
}
/** A member without a page (a pending claim, a ping). */
export async function anggota(g, k = 1) {
  const s = await soket();
  const r = await s.tanya("masuk", { nim: nim(g, k), dev: `ujibot-${g}-${k}-xx`, kode_papan: await kode() });
  if (!r.ok) throw new Error(`bot of ${g} refused: ${r.kode}`);
  return s;
}
const ringkas = () => fetch(`${HTTP}/ringkas.json`).then((r) => r.json());
export const kode = async () => (await ringkas()).kode;

const papan = {};
/** Kelompok g's two boards, `m` metres apart (null: the beacon is silent). They keep reporting until `cabut`. */
export async function jarak(g, m) {
  if (papan[g]) { papan[g].m = m; return; }
  const k = (await ringkas()).kunci[g], p = (papan[g] = { m, seq: 0 });
  const [b, h] = [await soket("/beacon"), await soket("/hunter")];
  const status = (peran) => ({ tipe: "status", grup: g, peran, wifi: -50 - g, jam: "ntp", naik: 60, mem: 158000, putus: 0, k });
  const lapor = () => { b.kirim(status("beacon")); h.kirim(status("hunter")); };
  lapor();
  let i = 0;
  p.jam = setInterval(() => {
    if (++i % 20 === 0) lapor();
    if (p.m === null) return;
    const tx = wib();
    b.kirim({ grup: g, seq: ++p.seq, tx, k });
    h.kirim({ grup: g, seq: p.seq, rssi: Math.round(-40 - 20 * Math.log10(p.m)), snr: 9.5, tx, rx: wib(new Date(Date.now() + 40 + g)), k });
  }, 250);
  p.tutup = () => { clearInterval(p.jam); b.ws.close(); h.ws.close(); };
}
export const cabut = (g) => { for (const i of g ? [g] : Object.keys(papan)) { papan[i]?.tutup(); delete papan[i]; } };

/** A page of the scoreboard. `sebagai` is a NIM that signs in at the form, `token` opens Ruang Kendali. */
export async function buka({ w = 390, h = 844, lang = "id", tema = "dark", sun = false, alamat = "/", sebagai, token, dev = `uji-${sebagai ?? "tamu"}-xxxx`, kode: pakai = true, sentuh = w < 700 } = {}) {
  browser ??= await chromium.launch({ executablePath: "/usr/bin/google-chrome-stable", args: ["--use-fake-device-for-media-stream"] });
  const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: sentuh, isMobile: sentuh, permissions: ["clipboard-read", "clipboard-write"] });
  await c.addInitScript(([ui, d, k, t]) => {
    if (!localStorage.iris_hunt_ui) localStorage.iris_hunt_ui = ui;
    localStorage.iris_hunt_dev = d;
    if (k && !localStorage.iris_hunt_kode) localStorage.iris_hunt_kode = k;
    if (t && !sessionStorage.sudah) { localStorage.iris_hunt_token = t; sessionStorage.sudah = "1"; }
  }, [JSON.stringify({ lang, theme: tema, sun }), dev, pakai ? await kode() : "", token ? TOKEN : ""]);
  const p = await c.newPage();
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(HTTP + alamat);
  await p.waitForFunction(() => window.H?.net.frame);
  if (sebagai) {
    await p.fill("input[aria-label=NIM]", sebagai);
    await p.click("button[type=submit]");
    await p.waitForFunction(() => window.H.net.grup !== null);
  }
  await sleep(300);
  return p;
}
export const tutup = async (p) => p.context().close();
export const foto = (p, nama) => p.screenshot({ path: `${SHOTS}${nama}.png` });
mkdirSync(SHOTS, { recursive: true });
/** Waits for that toast; the answer is it, or everything the toasts say. */
export const roti = (p, want) => until(() => p.$$eval(".toast__msg", (x, w) => { const t = x.map((e) => e.innerText); return t.includes(w) ? w : t.join(" | "); }, want).catch(() => ""), want);
