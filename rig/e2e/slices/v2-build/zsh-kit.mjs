/**
 * What ZSH needs on a rig instance: a stand-in for Cloudflare Access (a key of its own on 127.0.0.1), a made-up
 * password and one-time-code secret, the two database logins, and a machine whose `sudo` only writes down what it was asked.
 */
import { createHmac, createSign, generateKeyPairSync, createPrivateKey } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import http from "node:http";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

export const N = process.env.RIG_INSTANCE;
if (!N || N === "0") throw new Error("take an instance of your own: RIG_INSTANCE");
export const AKAR = new URL("../../../../", import.meta.url).pathname;
export const WEB = `${AKAR}apps/web`;
export const BASE = `http://localhost:${8787 + 10 * N}`;
export const DB = `127.0.0.1:54329/iris_rig_${N}`;
const RUANG = `${AKAR}.rig/inst/${N}/zsh`;
export const SANDI = "sandi-uji-zsh-2026";
const TOTP = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
const PORT = 18900 + Number(N);
const [TIM, AUD, EMAIL] = ["iris-uji.cloudflareaccess.com", "a".repeat(64), "pemilik@contoh.test"];

for (const d of ["", "/tugas", "/cadangan", "/bin"]) mkdirSync(RUANG + d, { recursive: true });
const f = `${RUANG}/uji.pem`;
if (!existsSync(f)) writeFileSync(f, generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }));
const kunci = createPrivateKey(readFileSync(f));
const jwk = { ...kunci.export({ format: "jwk" }), kid: `uji-${N}`, alg: "RS256" };
const penerbit = http.createServer((_q, r) => r.setHeader("content-type", "application/json").end(JSON.stringify({ keys: [{ kty: "RSA", n: jwk.n, e: jwk.e, kid: jwk.kid }] }))).listen(PORT, "127.0.0.1");
penerbit.unref();

const b64 = (x) => Buffer.from(JSON.stringify(x)).toString("base64url");
export function akses(isi = {}) {
  const s = Math.floor(Date.now() / 1000);
  const badan = `${b64({ alg: "RS256", kid: jwk.kid })}.${b64({ aud: [AUD], iss: `https://${TIM}`, email: EMAIL, iat: s, nbf: s, exp: s + 3600, ...isi })}`;
  return `${badan}.${createSign("RSA-SHA256").update(badan).sign(kunci, "base64url")}`;
}

const rahasia = Buffer.from("12345678901234567890");
let terpakai = 0;
const kodeLangkah = (l) => {
  const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(l));
  const h = createHmac("sha1", rahasia).update(b).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, "0");
};
/** A code nobody used yet; waits for the next one when this step and its neighbours are gone. */
/** One to look at: for a call that is refused before the code counts, so it is not used up. */
export const intip = () => kodeLangkah(Math.max(Math.floor(Date.now() / 30000), terpakai + 1));
export async function kode() {
  for (;;) {
    const kini = Math.floor(Date.now() / 30000);
    const l = Math.max(kini - 1, terpakai + 1);
    if (l <= kini + 1) { terpakai = l; return kodeLangkah(l); }
    await new Promise((r) => setTimeout(r, 1000));
  }
}
/** The sign-in as if a code had just been given: only the tests of the code itself spend one (each takes 30 seconds to come). */
export const segar = () => sql("update zsh_masuk set kode_pada = now(), aktif = now(), terkunci = false where selesai is null");

export const rig = (...a) => execFileSync(`${AKAR}rig/rig`, ["-i", N, ...a], { cwd: AKAR, encoding: "utf8", env: { ...process.env, RIG_DIST: `${AKAR}.rig/inst/${N}/dist` }, stdio: ["ignore", "pipe", "pipe"] });
export const sql = (q) => rig("psql", "-Atc", q).trim();

export function nyalakan(lebih = {}) {
  const hash = execFileSync("npx", ["tsx", "-e", `import { hashPassword } from "./src/lib/auth.ts"; process.stdout.write(hashPassword("${SANDI}"))`], { cwd: WEB, encoding: "utf8" });
  Object.assign(process.env, {
    ZSH_AKSES_TIM: TIM, ZSH_AKSES_AUD: AUD, ZSH_EMAIL: EMAIL, ZSH_AKSES_KUNCI: `http://127.0.0.1:${PORT}/certs`,
    ZSH_SANDI_HASH: hash, ZSH_TOTP_RAHASIA: TOTP, ZSH_DB_BACA: `postgresql://iris_zsh_baca:x@${DB}`, ZSH_DB_TULIS: `postgresql://iris_zsh_tulis:x@${DB}`,
    ZSH_DIR: `${RUANG}/tugas`, UPGRADE_DIR: `${RUANG}/pembaruan`, IRIS_BACKUP_DIR: `${RUANG}/cadangan`, ...lebih,
  });
  rig("restore", "rich"); // also starts the server again, with these settings
  rig("clock", "reset"); // Access tokens and codes are made with the real time
  // The instances share the two logins: another suite setting them up at the same moment makes one of the two fail.
  const peran = () => spawnSync(`${AKAR}rig/rig`, ["-i", N, "psql", "-q", "-v", "ON_ERROR_STOP=1"], { cwd: AKAR, input: readFileSync(`${WEB}/deploy/zsh-peran.sql`), encoding: "utf8" });
  let r = peran();
  for (let i = 0; i < 5 && r.status; i++) { spawnSync("sleep", ["1"]); r = peran(); }
  if (r.status) throw new Error(`zsh-peran.sql: ${r.stderr}`);
  sql("update zsh_masuk set selesai = now(); update zsh_masuk set langkah = 0; delete from percobaan_masuk where jenis = 'zsh'; delete from sesi_putus; delete from pengaturan where kunci in ('perawatan', 'pengumuman', 'bagian_tutup')");
  rmSync(`${RUANG}/tugas/request.json`, { force: true });
}

/** The job the server's iris-zsh.path would start, with a `sudo` that does the backup and writes the rest down. */
export function kerjakan(lebih = {}) {
  writeFileSync(`${RUANG}/bin/sudo`, `#!/bin/bash\nshift; echo "$*" >> "${RUANG}/sudo.txt"\ncase "$*" in "/usr/bin/systemctl start iris-backup") sleep 1; IRIS_BACKUP_DB="$DATABASE_URL" IRIS_BACKUP_LOCAL_ONLY=1 exec "${WEB}/deploy/backup.sh";; esac\n`);
  chmodSync(`${RUANG}/bin/sudo`, 0o755);
  rmSync(`${RUANG}/sudo.txt`, { force: true });
  const r = spawnSync("node", [`${WEB}/deploy/zsh-job.mjs`], { encoding: "utf8", env: { ...process.env, PATH: `${RUANG}/bin:${process.env.PATH}`, DATABASE_URL: `postgresql://iris_rig@${DB}`, ...lebih } });
  return { galat: r.stderr, sudo: existsSync(`${RUANG}/sudo.txt`) ? readFileSync(`${RUANG}/sudo.txt`, "utf8").trim().split("\n") : [], status: JSON.parse(readFileSync(`${RUANG}/tugas/status.json`, "utf8")) };
}

let gagal = 0, lulus = 0;
export const cek = (nama, benar, info = "") => { if (benar) { lulus++; console.log(`ok ${nama}`); } else { gagal++; console.log(`FAIL ${nama}: ${JSON.stringify(info).slice(0, 900)}`); } };
/** The scenarios named on the command line, or all; each signs in by itself, so they can run on different instances. */
export async function jalankan(semua) {
  const mau = process.argv.slice(2);
  for (const [nama, f] of Object.entries(semua)) if (!mau.length || mau.includes(nama)) { console.log(`-- ${nama}`); await f().catch((e) => cek(`${nama} stopped`, false, e.message)); }
  selesai();
}
export const selesai = () => { console.log(gagal ? `${gagal} FAILED:` : `all ${lulus} ok`); process.exit(gagal ? 1 : 0); };
