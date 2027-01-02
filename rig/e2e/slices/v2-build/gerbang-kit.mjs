// A real Chrome at https://irisiotlab.com and https://seelabs.irisiotlab.com, every name mapped to this computer: a TLS door
// of this process in front of the rig, and a fake SeeLabs behind the gate. Nothing leaves the machine.
import { execFileSync, spawn } from "node:child_process";
import net from "node:net";
import tls from "node:tls";
import { chromium } from "playwright-core";
import { INSTANCE } from "../../lib.mjs";
import { errors, rig, sleep, sql } from "./kit.mjs";

const WEB = new URL("../../../../apps/web", import.meta.url).pathname;
export const SHOTS = new URL("../../../../.rig/shots/audit/v2-build", import.meta.url).pathname;
export const IRIS = "https://irisiotlab.com", GERBANG = "https://seelabs.irisiotlab.com";
export const ORANG = { admin: "999000000001", asisten: "999000000027", dua: "999000000023" };
export const SEELABS = { nim: "102022400001", sandi: "sandi-Satu#1" };
const PALSU = 9797 + INSTANCE, PINTU = 9443 + INSTANCE;
process.env.IRIS_GERBANG_HULU = `http://127.0.0.1:${PALSU}`; // read by the server at each restart

// PALSU_ROBOT: the robot's own stand-in, recorded from the real site, instead of ours.
const anak = process.env.PALSU_ROBOT
  ? spawn("python3", ["../iris-iot-server/agent/tools/fake_seelabs.py", String(PALSU)], { cwd: new URL("../../../..", import.meta.url).pathname, stdio: "ignore", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } })
  : spawn("node", ["--import", "tsx", "server/gerbang/__tests__/seelabs-palsu.ts", String(PALSU)], { cwd: WEB, stdio: "ignore" });
process.on("exit", () => anak.kill());
const pem = execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-keyout", "-", "-out", "-", "-subj", "/CN=irisiotlab.com"], { stdio: ["ignore", "pipe", "ignore"] });
const pintu = tls.createServer({ key: pem, cert: pem }, (s) => {
  const d = net.connect(8787 + 10 * INSTANCE, "127.0.0.1");
  s.on("error", () => d.destroy()); d.on("error", () => s.destroy()); s.pipe(d).pipe(s);
}).listen(PINTU, "127.0.0.1");
pintu.unref();

let chrome;
/** Signed in to IRIS as `siapa`, on a page of their own browser. */
export async function buka(siapa, path = "/grading#seelabs", { w = 1920, h = 1080, theme = "dark", lang = "id-ID" } = {}) {
  chrome ??= await chromium.launch({ executablePath: "/usr/bin/google-chrome-stable", headless: true, args: [`--host-resolver-rules=MAP * 127.0.0.1:${PINTU}`] });
  const context = await chrome.newContext({ viewport: { width: w, height: h }, ignoreHTTPSErrors: true, reducedMotion: "reduce", locale: lang });
  await context.addInitScript((t) => { try { localStorage.setItem("iris-theme", t); } catch { /* not on a blank page */ } }, theme);
  const p = await context.newPage(); p.setDefaultTimeout(7000);
  context.on("page", (q) => { q.setDefaultTimeout(7000); catat(q); }); catat(p);
  if (siapa) {
    const nim = ORANG[siapa]; sql(`update asisten set password_hash=null, status='aktif' where nim='${nim}'`);
    await p.goto(`${IRIS}/404-tidak-ada`);
    const ok = await p.evaluate(({ nim }) => fetch("/api/auth/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ nim, password: `${nim}rig` }) }).then((r) => r.json()), { nim });
    if (!ok.ok) throw new Error(`sign-in ${siapa}: ${JSON.stringify(ok)}`);
    sql(`update asisten set password_hash='milik-sendiri' where nim='${nim}'`);
    await p.goto(`${IRIS}${path}`); await sleep(900);
  }
  return { p, context, close: () => context.close() };
}
export const pelanggaran = [];
function catat(p) {
  p.on("pageerror", (e) => e.message.startsWith("Transition was skipped") || errors.push(e.message));
  p.on("console", (m) => /Content Security Policy|Refused to/i.test(m.text()) && pelanggaran.push(m.text().slice(0, 220)));
}
/** IRIS's own API from a signed-in page. */
export const api = (p, isi) => p.evaluate((isi) => fetch("/api/session/gerbang", isi ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(isi) } : {}).then(async (r) => ({ s: r.status, ...(await r.json()) })), isi);
export const SET = { nyala: true, diamMenit: 15, ingatMenit: 2, tutupDetik: 15, hilangMenit: 5 };
/** A clean start: nobody in, the gate on. */
export const siap = (set = SET) => { sql("delete from seelabs_giliran"); sql(`insert into pengaturan (kunci,nilai) values ('seelabs_gerbang','${JSON.stringify(set)}') on conflict (kunci) do update set nilai=excluded.nilai`); };
export const giliran = () => sql("select nim||' '||coalesce(cara,'buka') from seelabs_giliran order by id desc limit 1");
export const mulaiUlang = () => { rig("down"); rig("up"); };
/** Also puts the accounts and the setting back as the other suites expect them. */
export const tutupChrome = async () => { await chrome?.close(); pintu.close(); sql(`update asisten set password_hash=null where nim in ('${Object.values(ORANG).join("','")}')`); sql("delete from seelabs_giliran"); sql("delete from pengaturan where kunci='seelabs_gerbang'"); };
