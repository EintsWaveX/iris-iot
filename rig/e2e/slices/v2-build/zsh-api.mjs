/** ZSH's endpoint over HTTP: the locks, what each action does, Keluarkan, Lihat Sebagai, Mode Perawatan and the machine job. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { akses, BASE, cek, DB, intip, jalankan, kerjakan, kode, nyalakan, rig, SANDI, segar, sql, N, WEB } from "./zsh-kit.mjs";

const kue = new Map();
const simpan = (r) => { for (const c of r.headers.getSetCookie()) { const [p, ...a] = c.split("; "); const [n, v] = [p.slice(0, p.indexOf("=")), p.slice(p.indexOf("=") + 1)]; if (a.includes("Max-Age=0")) kue.delete(n); else kue.set(n, v); } };
const header = (h) => ({ origin: BASE, "content-type": "application/json", "cf-access-jwt-assertion": akses(), cookie: [...kue].map(([k, v]) => `${k}=${v}`).join("; "), ...h });
const z = async (aksi, isi = {}, h = {}, metode = "POST") => {
  const r = await fetch(`${BASE}/api/zsh/${aksi}`, { method: metode, headers: Object.fromEntries(Object.entries(header(h)).filter(([, v]) => v !== null)), ...(metode === "POST" && { body: JSON.stringify(isi) }) });
  simpan(r); return { s: r.status, ...(await r.json().catch(() => ({}))) };
};
const web = async (jalur, o = {}) => { const r = await fetch(BASE + jalur, { redirect: "manual", ...o, headers: { origin: BASE, ...o.headers } }); return { s: r.status, set: r.headers.getSetCookie(), teks: await r.text() }; };
const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));
const masuk = async () => { return z("masuk", { sandi: SANDI, kode: await kode() }); };
const asisten = async (nim) => (await web("/api/auth/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ nim, password: `${nim}rig` }) })).set[0]?.split(";")[0];

let nim, nama;
/** Their turn at the SeeLabs gate, as if just taken; and how it stands once somebody else has looked. */
const ambil = async () => { sql(`insert into pengaturan (kunci, nilai) values ('seelabs_gerbang', '{"nyala":true}') on conflict (kunci) do update set nilai = excluded.nilai; delete from seelabs_giliran; insert into seelabs_giliran (nim, kunci, mulai, aktif, denyut) values ('${nim}', 'x', now(), now(), now())`); await giliran(); };
const giliran = async () => { const lain = sql(`select nim from asisten where status = 'aktif' and nim <> '${nim}' order by nim limit 1`); await web("/api/session/gerbang", { headers: { cookie: await asisten(lain) } }); return sql("select coalesce(cara, 'berjalan') from seelabs_giliran"); };

if (process.argv.length < 3 || process.argv.includes("kunci")) { rig("restore", "rich"); cek("without its settings ZSH does not exist", (await z("keadaan")).s === 404); }
nyalakan();
[nim, nama] = sql("select nim || '|' || nama from asisten where status = 'aktif' order by nim limit 1").split("|");

await jalankan({
async kunci() {
cek("no Access token", (await z("masuk", { sandi: SANDI, kode: intip() }, { "cf-access-jwt-assertion": null })).kode === "akses");
cek("somebody else's Access token", (await z("masuk", {}, { "cf-access-jwt-assertion": akses({ email: "lain@contoh.test" }) })).kode === "akses");
cek("no Origin", (await z("keadaan", {}, { origin: null })).kode === "asal_lain");
cek("another Origin", (await z("keadaan", {}, { origin: "https://seelabs.irisiotlab.com" })).kode === "asal_lain");
cek("GET", (await z("ringkas", {}, {}, "GET")).kode === "metode_tidak_diizinkan");
for (const a of ["ringkas", "db-tabel", "db-simpan", "akun", "sistem", "terminal", "tidak-ada", "constructor"]) cek(`not signed in: ${a}`, (await z(a, { teks: "help" })).kode === "masuk");
cek("wrong password with a right code", (await z("masuk", { sandi: "salah", kode: intip() })).kode === "salah");
cek("right password with a wrong code", (await z("masuk", { sandi: SANDI, kode: "000000" })).kode === "salah");
cek("strange input", (await z("masuk", { sandi: { a: 1 }, kode: [1] })).kode === "salah");
await z("masuk", {}); await z("masuk", {});
cek("five wrong tries close the door, for a right one too", (await z("masuk", { sandi: SANDI, kode: intip() })).kode === "terlalu_sering");
sql("delete from percobaan_masuk where jenis = 'zsh'");
{ const r = await Promise.all(Array.from({ length: 20 }, () => z("masuk", { sandi: "salah", kode: "000000" }))); cek("twenty tries at one moment: no more than five are looked at", r.filter((x) => x.kode === "salah").length <= 5, r.map((x) => x.kode)); }
sql("delete from percobaan_masuk where jenis = 'zsh'"); const m = await masuk(); cek("signed in", m.ok && kue.has("__Host-zsh"), m);
const token = kue.get("__Host-zsh");
cek("the table holds no token", sql(`select count(*) from zsh_masuk where token_hash = '${token}'`) === "0");
{ const s = await z("keadaan"); cek("state", s.keadaan === "terbuka" && s.diamMs > 890_000 && s.lihat === null, s); }

},
async diam() {
await masuk();
sql("update zsh_masuk set aktif = now() - interval '14 minutes', kode_pada = now() - interval '14 minutes'");
for (const [a, isi] of [["ringkas"], ["db-tabel"], ["db-baris", { tabel: "asisten" }], ["db-baris", { tabel: "tidak_ada" }], ["akun"], ["audit"], ["log"], ["sistem"], ["situs"], ["online"], ["pembaruan"], ["tidak-ada"], ["terminal", { teks: "help" }]]) { await z(a, isi); const s = await z("keadaan"); cek(`a call by itself does not keep it open: ${a} ${isi ? JSON.stringify(isi) : ""}`, s.keadaan === "terbuka" && s.diamMs < 61_000, s); }
cek("only the person does", (await z("aktif")).ok && (await z("keadaan")).diamMs > 890_000);
cek("a write wants a fresh code", (await z("saklar", { nama: "ROBOT_SEELABS", nyala: true })).kode === "perlu_kode");
sql("update zsh_masuk set aktif = now() - interval '15 minutes', kode_pada = now() - interval '15 minutes'");
cek("15 idle minutes: locked", (await z("db-tabel")).kode === "terkunci" && (await z("keadaan")).keadaan === "terkunci");
cek("a wrong code does not open it", (await z("buka", { kode: "000000" })).kode === "salah" && (await z("keadaan")).keadaan === "terkunci" && (await z("db-tabel")).kode === "terkunci");
{ const k = await kode(); cek("the code opens it", (await z("buka", { kode: k })).ok && (await z("db-tabel")).ok); cek("the same code again does not", (await z("buka", { kode: k })).kode === "salah"); }
await z("kunci"); cek("locked by hand", (await z("db-tabel")).kode === "terkunci"); segar();
{ const lama = kue.get("__Host-zsh"); await masuk(); const baru = kue.get("__Host-zsh"); kue.set("__Host-zsh", lama); cek("a newer sign-in ends the older", (await z("keadaan")).kode === "masuk"); kue.set("__Host-zsh", baru); }

},
async data() {
await masuk();
{ const r = await z("db-baris", { tabel: "asisten", saring: `nim = '${nim}'` }); cek("rows", r.baris?.length === 1 && !r.kolom.includes("password_hash") && r.struktur.tersembunyi.includes("password_hash"), r); }
{ const r = await z("db-tanya", { sql: "select password_hash from asisten" }); cek("a hidden column is refused with the reason", r.kode === "basis" && /permission denied/.test(r.pesan), r); }
for (const k of ["argumen from perintah", "salt from rec_exam_config"]) cek(`hidden too: ${k}`, /permission denied/.test((await z("db-tanya", { sql: `select ${k}` })).pesan));
{ const t = (await z("db-tabel")).tabel, a = t.find((x) => x.nama === "asisten")?.kolom, k = t.flatMap((x) => (x.kolom ?? []).filter((c) => c.ke).map((c) => c.ke)); cek("the tree: every table's columns, with the key", a?.some((c) => c.nama === "nim" && c.kunci && c.tipe) && t.every((x) => x.kolom?.length), a?.slice(0, 2)); cek("without the hidden ones", a && !a.some((c) => c.nama === "password_hash")); cek("what points to another table names it", k.length > 20 && k.every((n) => t.some((x) => x.nama === n)), k.slice(0, 5)); }
sql("alter table sesi_putus add column uji_rahasia text"); cek("a new column is not seen until somebody decides", !(await z("db-struktur", { tabel: "sesi_putus" })).struktur?.kolom.some((k) => k.nama === "uji_rahasia") && /permission denied/.test((await z("db-tanya", { sql: "select uji_rahasia from sesi_putus" })).pesan)); sql("alter table sesi_putus drop column uji_rahasia");
{ const b = sql("insert into berkas (id, nama, tipe, ukuran, isi) values ('uji-besar', 'x', 'x', 9, repeat('x', 3000000)::bytea) returning id").split("\n")[0]; const r = await z("db-baris", { tabel: "berkas", saring: `id = '${b}'` }); const i = r.kolom?.indexOf("isi"); cek("a file shows as its size", r.baris?.[0]?.[i] === "3000000 byte", r.baris?.[0]?.[i]?.slice(0, 80) ?? r); const w = await z("db-tinjau", { ubahan: [{ jenis: "ubah", tabel: "berkas", kunci: { id: b }, lama: {}, baru: { isi: "x" } }] }); cek("and is not written over", w.kode === "hanya_baca", w); const h = await z("db-simpan", { ubahan: [{ jenis: "hapus", tabel: "berkas", kunci: { id: b }, lama: { isi: "3000000 byte" }, baru: {} }] }); cek("deleting it works, without an undo that would lose it", h.ok && h.hasil[0].bisaUrung === false, h); }
cek("db-tanya writes nothing", (await z("db-tanya", { sql: "delete from asisten" })).kode === "basis");
const u = { jenis: "ubah", tabel: "asisten", kunci: { nim }, lama: { nama }, baru: { nama: "Nama Uji" } };
{ const r = await z("db-tinjau", { ubahan: [u] }); cek("review", r.hasil?.[0].sql.startsWith('UPDATE "asisten"') && sql(`select nama from asisten where nim = '${nim}'`) === nama, r); }
cek("save", (await z("db-simpan", { ubahan: [u] })).ok && sql(`select nama from asisten where nim = '${nim}'`) === "Nama Uji");
cek("stale", (await z("db-simpan", { ubahan: [u] })).kode === "berubah");
for (const [n, x] of [["not a list", 5], ["no kind", [{ ...u, jenis: "drop" }]], ["a number as a value", [{ ...u, baru: { nama: 5 } }]], ["nothing", []], ["too many", Array(51).fill(u)]]) { const r = await z("db-simpan", { ubahan: x }); cek(`bad change: ${n}`, r.ok === false && r.kode !== "galat_server", r); }
{ const a = (await z("audit", { banyak: 5 })).audit; cek("audit", a[0].isi.startsWith('UPDATE "asisten"') && a[0].bisa === "t" && a[0].ip, a[0]); const r = await z("urung", { id: a[0].id }); cek("undo", r.ok && sql(`select nama from asisten where nim = '${nim}'`) === nama, r); cek("once", (await z("urung", { id: a[0].id })).kode === "sudah_diurungkan"); }
{ const q = "update sesi set catatan = catatan where id = (select min(id) from sesi)"; const r = await z("sql-tinjau", { sql: q }); const kol = r.kode === "basis"; const q2 = kol ? "update pengaturan set diubah_oleh = diubah_oleh where kunci = 'tot'" : q; const nT = sql("select count(*) from audit_zsh"); const s = await z("sql-tinjau", { sql: q2 }); const n0 = sql("select count(*) from audit_zsh"); cek("SQL in Tulis: review", s.hasil?.berubah === 1, s); cek("the review is written down too: sequences keep what it did", n0 === String(+nT + 1) && sql("select isi from audit_zsh order by id desc limit 1").startsWith("Tinjau: update"), [nT, n0]); cek("and run", (await z("sql-jalan", { sql: q2 })).hasil?.berubah === 1 && sql("select count(*) from audit_zsh") === String(+n0 + 1)); const g = await z("sql-jalan", { sql: "update pengaturan set nilai = null where kunci = 'tot'" }); cek("no other login of this Postgres can connect", sql("select count(*) from pg_database d, aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a where d.datname = current_database() and a.grantee = 0") === "0"); cek("a run that failed is written down as failed", !g.ok && sql("select isi from audit_zsh order by id desc limit 1").startsWith("Gagal: update pengaturan"), g); }
for (const q of ["drop table sesi", "truncate sesi", "select 1", "delete from audit_zsh", "insert into audit_zsh (area,sasaran,isi,ip) values ('db','x','palsu','x')", "with a as (insert into audit_zsh (area,sasaran,isi,ip) values ('db','x','palsu','x') returning 1) select * from a", "update asisten set password_hash = 'x'", "update sesi_putus set siapa = 'x'; delete from sesi", "do $$ begin end $$"]) { const r = await z("sql-jalan", { sql: q }); cek(`refused: ${q.slice(0, 60)}`, r.ok === false && r.kode !== "galat_server", r); }
cek("no forged audit row", sql("select count(*) from audit_zsh where isi = 'palsu'") === "0");

},
async akun() {
await masuk();
{ const r = await z("akun", { cari: nim }); cek("find", r.akun?.[0].nim === nim && r.akun[0].jenis === "asisten", r); const s = JSON.stringify(await z("akun", {})); cek("no hash in the list", !/a2id|hash/.test(s)); }
{
  const k = await asisten(nim); const me = () => web("/api/auth/me", { headers: { cookie: k } }); cek("an Asisten is in", JSON.parse((await me()).teks).session?.nim === nim || (await me()).teks.includes(nim), (await me()).teks.slice(0, 200));
  await ambil(); await z("akun-keluar", { jenis: "asisten", nim }); await tunggu(5500); cek("Keluarkan: out within five seconds", !(await me()).teks.includes(nim), (await me()).teks.slice(0, 200)); await tunggu(1100);
  cek("their turn at SeeLabs ended with it", (await giliran()) === "keluar", await giliran());
  const k2 = await asisten(nim); cek("a new sign-in works", (await web("/api/auth/me", { headers: { cookie: k2 } })).teks.includes(nim));
}
{
  const r = await z("lihat", { jenis: "asisten", nim }); cek("Lihat Sebagai starts", r.ok && kue.has("__Host-zsh-lihat"), r);
  const c = { cookie: header({}).cookie, "content-type": "application/json" }; const aktif0 = sql(`select coalesce(terakhir_aktif::text,'-') from asisten where nim='${nim}'`);
  cek("reads as them", (await web("/api/auth/me", { headers: c })).teks.includes(nim)); await web("/api/session/now", { headers: c });
  cek("leaves no trace", sql(`select coalesce(terakhir_aktif::text,'-') from asisten where nim='${nim}'`) === aktif0);
  for (const j of ["/api/session/nilai", "/api/auth/logout", "/api/auth/change-password", "/api/action"]) cek(`writes nothing: ${j}`, JSON.parse((await web(j, { method: "POST", headers: c, body: "{}" })).teks).kode === "lihat_saja");
  cek("ZSH itself still works", (await z("keadaan")).lihat?.nama === nama);
  await z("kunci"); cek("locked: no longer them", !(await web("/api/auth/me", { headers: c })).teks.includes(nim)); cek("and still no writes", (await web("/api/action", { method: "POST", headers: c, body: "{}" })).s === 403); segar();
  await z("lihat-selesai"); cek("ends", !kue.has("__Host-zsh-lihat")); cek("nobody to be", (await z("lihat", { jenis: "asisten", nim: "0" })).kode === "akun_tidak_ada");
}
{
  const r = await z("akun-sandi", { nim }); cek("link", /\/new-password#/.test(r.tautan), r); const token = r.tautan.split("#")[1]; const atur = (password, tk = token) => web("/api/auth/atur-ulang", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: tk, password }) }).then((x) => JSON.parse(x.teks));
  cek("too short", (await atur("abc")).kode === "terlalu_pendek"); cek("a made-up link", (await atur("sandi-baru-1", `${token}x`)).kode === "tautan_habis"); await ambil(); cek("sets it", (await atur("sandi-baru-1")).ok); cek("and their turn at SeeLabs ends", (await giliran()) === "keluar", await giliran()); cek("works once", (await atur("sandi-lain-2")).kode === "tautan_habis");
  cek("the audit has no link", sql(`select count(*) from audit_zsh where isi like '%${token.slice(0, 20)}%'`) === "0"); sql(`update asisten set password_hash = null, password_diatur_pada = null where nim = '${nim}'`);
}

},
async orang() {
await masuk();
const org = (k) => sql(`select ${k} from asisten where nim = '${nim}'`); const awal = sql(`select status || '|' || coalesce(divisi,'') || '|' || badges::text from asisten where nim = '${nim}'`).split("|");
try {
sql(`update jabatan_pemegang set selesai = now() where nim = '${nim}' and selesai is null; update asisten set status = 'aktif', tier = 'asisten', divisi = 'ADS', badges = '[]' where nim = '${nim}'`);
{ const r = await z("akun-orang", { nim }); cek("one Asisten, as they are", r.orang?.status === "aktif" && r.orang.divisi === "ADS" && r.orang.jabatan === "anggota" && r.orang.dev === false, r); cek("nobody there", (await z("akun-orang", { nim: "0" })).kode === "akun_tidak_ada"); }
const n0 = sql("select count(*) from audit_zsh"); const r = await z("akun-ubah", { nim, status: "alumni", divisi: "ARD", dev: true });
cek("status, division and DEV in one save", r.ok && org("status") === "alumni" && org("divisi") === "ARD" && org("badges ? 'dev'") === "t", r); cek("written down in ZSH's audit and in their own trail", sql("select count(*) from audit_zsh") === String(+n0 + 1) && sql("select sasaran from audit_zsh order by id desc limit 1") === nim && sql("select aktor_nim from audit where aksi = 'tim_ubah' order by id desc limit 1") === "ZSH");
cek("an alumnus comes back", (await z("akun-ubah", { nim, status: "aktif" })).ok && org("status") === "aktif"); cek("DEV off again", (await z("akun-ubah", { nim, dev: false })).ok && org("badges ? 'dev'") === "f");
sql(`update asisten set badges = '["pencipta"]' where nim = '${nim}'`); cek("the Pencipta's place too: nobody else can", (await z("akun-ubah", { nim, status: "cuti" })).ok && org("status") === "cuti" && org("badges ? 'pencipta'") === "t"); await z("akun-ubah", { nim, status: "aktif" });
const [kat, pem] = sql("select kategori || '|' || nim from jabatan_pemegang where selesai is null and kategori like 'kepala-%' limit 1").split("|"); const n1 = sql("select count(*) from audit_zsh");
{ const t = await z("akun-ubah", { nim, jabatan: kat }); cek("a head role somebody holds is refused, and nothing is written down", t.kode === "jabatan_dipegang" && t.pemegang === pem && sql("select count(*) from audit_zsh") === n1, t); }
for (const [apa, isi] of [["status", { status: "bos" }], ["division", { divisi: "XYZ" }], ["position", { jabatan: "raja" }], ["DEV", { dev: "ya" }], ["nothing", {}]]) cek(`bad ${apa}`, (await z("akun-ubah", { nim, ...isi })).kode === "format_salah");
sql("update zsh_masuk set kode_pada = now() - interval '11 minutes', aktif = now()"); cek("reading needs no code, changing does", (await z("akun-orang", { nim })).ok && (await z("akun-ubah", { nim, status: "cuti" })).kode === "perlu_kode"); segar();
} finally { sql(`update asisten set status = '${awal[0]}', divisi = nullif('${awal[1]}',''), badges = '${awal[2]}' where nim = '${nim}'`); }

},
async pembaruan() {
const d = `${process.env.ZSH_DIR}/../pembaruan`; const minta = `${d}/request.json`; const sha = "9be0d41aaaaa"; rmSync(d, { recursive: true, force: true });
await masuk(); cek("not set up here", (await z("pembaruan")).enabled === false && (await z("pembaruan-minta", { aksi: "check" })).kode === "belum_terpasang");
mkdirSync(d, { recursive: true }); writeFileSync(`${d}/releases.json`, JSON.stringify([{ sha, at: 2, by: "seed", action: "seed" }]));
{ const r = await z("pembaruan"); cek("what the Server page's card shows", r.ok && r.enabled && r.busy === false && r.rollback?.[0].sha === sha, r); }
for (const aksi of ["check", "rollback"]) { const r = await z("pembaruan-minta", { aksi, ref: sha }); const f = existsSync(minta) ? JSON.parse(readFileSync(minta, "utf8")) : null; cek(`asked: ${aksi}`, r.ok && f?.action === aksi && f.by === "ZSH" && f.id === r.id && sql("select area || sasaran from audit_zsh order by id desc limit 1") === `sistem${aksi}`, [r, f]); cek("one at a time", (await z("pembaruan-minta", { aksi: "check" })).kode === "sedang_jalan"); rmSync(minta, { force: true }); }
const n = sql("select count(*) from audit_zsh"); for (const [aksi, ref] of [["rollback", "cccccccccccc"], ["rollback", undefined], ["format", sha], [5, sha]]) cek(`refused: ${aksi} ${ref}`, (await z("pembaruan-minta", { aksi, ref })).ok === false && !existsSync(minta)); cek("a refusal is not written down as done", sql("select count(*) from audit_zsh") === n);
sql("update zsh_masuk set kode_pada = now() - interval '11 minutes', aktif = now()"); cek("needs a fresh code", (await z("pembaruan")).ok && (await z("pembaruan-minta", { aksi: "deploy" })).kode === "perlu_kode"); segar();

},
async rawat() {
await masuk();
{
  await ambil(); const lain = await asisten(sql(`select nim from asisten where status = 'aktif' and nim <> '${nim}' order by nim limit 1`));
  await z("perawatan", { nyala: true, pesan: "Uji <b>rawat</b>" }); cek("the panel can tell that it is on", (await z("keadaan")).perawatan === true); await tunggu(5500);
  const h = await web("/"); cek("maintenance: a page", h.s === 503 && h.teks.includes("Uji &#60;b&#62;rawat") && !h.teks.includes("<b>rawat"), h.teks.slice(0, 200)); cek("the API", JSON.parse((await web("/api/session/now")).teks).kode === "perawatan"); cek("health", (await web("/api/sehat")).s === 200); const g = (await z("ringkas")).ringkas?.galat; cek("pages turned away are not counted as errors", g && !JSON.stringify(g).includes("GET halaman"), g);
  cek("a write", (await web("/api/action", { method: "POST", body: "{}" })).s === 503); cek("ZSH sees the site", (await web("/", { headers: { cookie: header({}).cookie } })).s === 200);
  await web("/api/session/gerbang", { headers: { cookie: `${lain}; ${header({}).cookie}` } }); cek("whoever was at SeeLabs is out", sql("select coalesce(cara, 'berjalan') from seelabs_giliran") === "mati");
  await z("perawatan", { nyala: false, pesan: "" }); await tunggu(5500); cek("open again", (await web("/")).s === 200);
}

},
async situs() {
await masuk();
const kabar = async (path = "/", cookie = "") => JSON.parse((await web(`/api/site?path=${path}`, { headers: { cookie } })).teks);
const MENIT = 60_000, kini = Date.now();
const isiSitus = () => sql("select coalesce(string_agg(kunci || nilai, ' ' order by kunci), '-') from pengaturan where kunci in ('perawatan', 'pengumuman', 'bagian_tutup')"), catatan = () => +sql("select count(*) from audit_zsh where sasaran in ('perawatan', 'pengumuman', 'bagian_tutup')"); const [isi0, catatan0] = [isiSitus(), catatan()];
// Every refusal first: nothing of it may reach the settings.
for (const [apa, aksi, isi, kode] of [
  ["an end that is over", "perawatan", { nyala: true, pesan: "x", sampai: kini - 1 }, "waktu_salah"],
  ["an end before the start", "perawatan", { nyala: true, pesan: "x", mulai: kini + 9 * MENIT, sampai: kini + 5 * MENIT }, "waktu_salah"],
  ["a year ahead", "perawatan", { nyala: true, pesan: "x", mulai: kini + 365 * 1440 * MENIT }, "waktu_salah"],
  ["a time as text", "perawatan", { nyala: true, pesan: "x", sampai: "besok" }, "waktu_salah"],
  ["an announcement without an end", "pengumuman", { id: "x", nada: "info", untuk: "semua" }, "waktu_salah"],
  ["an unknown role", "pengumuman", { id: "x", nada: "info", untuk: "admin", sampai: kini + MENIT }, "format_salah"],
  ["an unknown tone", "pengumuman", { id: "x", nada: "merah", untuk: "semua", sampai: kini + MENIT }, "format_salah"],
  ["a text too long", "pengumuman", { id: "x".repeat(201), nada: "info", untuk: "semua", sampai: kini + MENIT }, "format_salah"],
  ["a part that does not exist", "bagian", { nama: "zsh", tutup: true }, "format_salah"],
  ["a part by an inherited name", "bagian", { nama: "constructor", tutup: true }, "format_salah"],
]) { const r = await z(aksi, isi); cek(`refused: ${apa}`, r.ok === false && r.kode === kode, r); }
cek("and nothing was written", isiSitus() === isi0 && catatan() === catatan0);
sql("update zsh_masuk set kode_pada = now() - interval '11 minutes', aktif = now()");
for (const a of ["perawatan", "pengumuman", "bagian", "tabel-banding", "tabel-pulihkan", "tugas-batal"]) cek(`needs a fresh code: ${a}`, (await z(a, {})).kode === "perlu_kode");
segar(); await z("kunci"); for (const a of ["situs", "online", "kesehatan", "bagian"]) cek(`locked: ${a}`, (await z(a, {})).kode === "terkunci"); segar();

await z("perawatan", { nyala: true, pesan: "Nanti", mulai: kini + 30 * MENIT, sampai: kini + 60 * MENIT }); await tunggu(5500);
{ const k = await kabar(); cek("planned: told beforehand, still open", k.shut === false && k.planned?.from === kini + 30 * MENIT && (await web("/")).s === 200 && (await z("keadaan")).perawatan === false, k); }
await z("perawatan", { nyala: true, pesan: "Sebentar", sampai: Date.now() + 9000 }); await tunggu(5500);
{ const h = await web("/"); cek("running: the page says until when", h.s === 503 && /Dibuka lagi .*\d\d:\d\d WIB/.test(h.teks), h.s); cek("an open page is told to go", (await kabar()).shut === true); cek("ZSH's own is not", (await kabar("/", header({}).cookie)).shut === false); }
await tunggu(4500); cek("it ended by itself", (await web("/")).s === 200 && (await kabar()).shut === false);

const a = await asisten(nim);
await z("pengumuman", { id: "Lab <b>tutup</b> Jumat", en: "", nada: "warn", untuk: "asisten", sampai: Date.now() + 5 * MENIT }); await tunggu(5500);
{ const k = await kabar("/", a); cek("the announcement reaches an Asisten, as text", k.announcement?.text.id === "Lab <b>tutup</b> Jumat" && k.announcement.tone === "warn", k); cek("and nobody else", (await kabar()).announcement === null); }
await z("pengumuman", {}); await tunggu(5500); cek("ended by hand", (await kabar("/", a)).announcement === null);

await z("bagian", { nama: "tp", tutup: true, sampai: null }); await tunggu(5500);
{ const h = await web("/tp"); cek("a closed part: its page says so, the rest runs", h.s === 503 && h.teks.includes("Pengumpulan TP sedang ditutup") && (await web("/")).s === 200 && (await web("/dashboard")).s === 200, h.s); }
for (const x of ["/%74p", "/tp.html", "/en/tp/index.html", "/_astro/..%2ftp", "/api/tp/%75nggah", "/api/tp//tiket/"]) { const r = await web(x); cek(`closed however it is written: ${x}`, r.s === 503, r.s); }
cek("its call has a code of its own", JSON.parse((await web("/api/tp/unggah", { method: "POST", body: "{}" })).teks).kode === "bagian_tutup"); cek("grading goes on", (await web("/api/tp/kelompok?modul=1", { headers: { cookie: a } })).s === 200); cek("ZSH sees it", (await web("/tp", { headers: { cookie: header({}).cookie } })).s === 200);
await z("bagian", { nama: "tp", tutup: false }); await tunggu(5500); cek("open again", (await web("/tp")).s === 200);
cek("each is in the audit", catatan() - catatan0 === 6, catatan() - catatan0);
},
async online() {
await masuk(); const k = await asisten(nim);
await web("/api/auth/me", { headers: { cookie: k, referer: `${BASE}/en/reports?sesi=9` } });
const saya = async () => (await z("online")).orang?.filter((o) => o.nim === nim);
{ const o = await saya(); cek("who is here: one line, the page without its query", o?.length === 1 && o[0].nama === nama && o[0].halaman === "/en/reports" && o[0].kode, o); }
await z("akun-keluar", { jenis: "asisten", nim }); await tunggu(5500); await web("/api/auth/me", { headers: { cookie: k } }); cek("put out: no longer here", (await saya()).length === 0);
writeFileSync(`${process.env.ZSH_DIR}/health.json`, JSON.stringify([{ t: Date.now(), cpu: 1, ram: 2, p95: 3, errors: 0 }])); cek("the day's health", (await z("kesehatan")).titik?.at(-1).p95 === 3); cek("the processor line follows the PC limit", (await z("kesehatan")).batasCpu === 85);
},
/** One table from a backup, with the real job. */
async tabel() {
await masuk(); await z("cadang"); const nama = kerjakan().status.cadangan;
const minta = async (aksi, isi) => { const r = await z(aksi, isi); return r.ok ? kerjakan().status : r; };
sql("insert into pengaturan (kunci, nilai) values ('uji_baru', '1')"); const [hilang, ubah] = sql("select string_agg(kunci, ',') from (select kunci from pengaturan where kunci not in ('uji_baru', 'jam_lab_terakhir') order by kunci limit 2) x").split(",");
const [n0, v0] = [sql("select count(*) from pengaturan"), sql(`select nilai from pengaturan where kunci = '${ubah}'`)];
sql(`delete from pengaturan where kunci = '${hilang}'; update pengaturan set nilai = '{"uji":1}' where kunci = '${ubah}'`);
cek("not before it was compared", (await z("tabel-pulihkan", { nama, tabel: "pengaturan", ketik: "pengaturan" })).kode === "belum_dibandingkan");
{ const r = await minta("tabel-banding", { nama, tabel: "pengaturan" }); cek("compared: one gone, one different, one newer", r.keadaan === "ok" && JSON.stringify(r.hasil) === '{"hilang":1,"beda":1,"baru":1}', r); cek("and nothing changed", sql("select count(*) from pengaturan") === String(+n0 - 1)); }
cek("the name must be typed", (await z("tabel-pulihkan", { nama, tabel: "pengaturan", ketik: "pengaturan " })).kode === "nama_beda"); cek("another table needs its own comparison", (await z("tabel-pulihkan", { nama, tabel: "sesi", ketik: "sesi" })).kode === "belum_dibandingkan");
{ const r = await minta("tabel-pulihkan", { nama, tabel: "pengaturan", ketik: "pengaturan" }); cek("put back, after a fresh backup; the newer row stays", r.keadaan === "ok" && r.cadangan && sql("select count(*) from pengaturan") === n0 && sql(`select nilai from pengaturan where kunci = '${ubah}'`) === v0 && sql("select count(*) from pengaturan where kunci = 'uji_baru'") === "1", { r, n: [n0, sql("select count(*) from pengaturan")], kunci: sql("select string_agg(kunci, ',') from pengaturan") }); }
for (const tabel of ["asisten", "audit_zsh", "audit", "zsh_masuk", "sesi_putus", "rec_account", "tidak_ada"]) { const r = await minta("tabel-banding", { nama, tabel }); cek(`not this one: ${tabel}`, r.alasan === "terlarang", r); }
for (const [n, t] of [["../x", "sesi"], [nama, "sesi; drop table sesi"], [nama, 5], [nama, undefined]]) cek(`strange: ${t}`, (await z("tabel-banding", { nama: n, tabel: t })).kode === "format_salah");
sql("delete from pengaturan where kunci = 'uji_baru'");
// Nobody on the PC takes the request: said, and it can be taken back.
await z("cadang"); { const t = (await z("sistem")).sistem.tugas; cek("asked and not taken", t.keadaan === "menunggu" && t.aksi === "cadang", t); } cek("taken back", (await z("tugas-batal")).ok && !existsSync(`${process.env.ZSH_DIR}/request.json`)); cek("nothing left to take back", (await z("tugas-batal")).kode === "tugas_diambil");
},
async lama() {
  const hapus = () => execFileSync("npx", ["tsx", "-e", 'import("./api/_lib/shared/retention.ts").then((m) => (m.hapusSebelum ?? m.default.hapusSebelum)("2000-01-01")).then(() => process.exit(0), (e) => { console.error(e.cause?.message ?? e.message); process.exit(1); })'], { cwd: WEB, env: { ...process.env, DATABASE_URL: `postgresql://iris_rig@127.0.0.1:54329/iris_rig_${N}` }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  sql("delete from audit_zsh where ip = 'lama'; delete from zsh_masuk where ip = 'lama'; insert into audit_zsh (id, pada, area, sasaran, isi, urung_dari, ip) values (900001, now() - interval '13 months', 'db', 'x', 'lama', null, 'lama'), (900002, now() - interval '13 months', 'db', 'x', 'lama diurungkan', 900001, 'lama'), (900003, now() - interval '11 months', 'db', 'x', 'masih', 900002, 'lama'); insert into zsh_masuk (token_hash, mulai, aktif, kode_pada, langkah, selesai, ip) values ('lama', now() - interval '13 months', now(), now(), 0, now(), 'lama')");
  const hitung = () => sql("select (select count(*) from sesi) || ' ' || (select count(*) from audit) || ' ' || (select count(*) from zsh_masuk where ip <> 'lama')"); const awal = hitung();
  hapus(); cek("ZSH's audit and sign-ins go after a year; a younger undo of an old change stays", sql("select string_agg(isi, ',') from audit_zsh where ip = 'lama'") === "masih" && sql("select count(*) from zsh_masuk where ip = 'lama'") === "0"); cek("and nothing else goes", hitung() === awal);
  sql("delete from audit_zsh where ip = 'lama'");
},
async mesin() {
await masuk();
{
  const r = await z("cadang"); cek("backup asked", r.ok && r.id, r); cek("one at a time", (await z("cadang")).kode === "tugas_sibuk"); const j = kerjakan(); cek("backup made", j.status.keadaan === "ok" && j.status.id === r.id, j);
  const s = (await z("sistem")).sistem; cek("listed", s.cadangan.some((c) => c.nama === j.status.cadangan) && s.tugas.keadaan === "ok" && s.pasang, s);
  const ada = "iris-2026-12-02T2005Z.dump"; renameSync(`${process.env.IRIS_BACKUP_DIR}/${j.status.cadangan}`, `${process.env.IRIS_BACKUP_DIR}/${ada}`); sql("insert into pengaturan (kunci, nilai) values ('uji_sesudah', '1'); insert into pengaturan (kunci, nilai) values ('perawatan', '{\"nyala\":true}') on conflict (kunci) do update set nilai = excluded.nilai; insert into sesi_putus values ('sesudah', now())"); const versi = sql("select max(versi) from rec_account"); const audit = sql("select count(*) from audit_zsh");
  const p = await z("pulihkan", { nama: ada }); cek("restore asked", p.ok, p); const q = kerjakan({ IRIS_BACKUP_KEEP: "1" }); cek("restored, though making room removed that very backup", q.status.keadaan === "ok" && !existsSync(`${process.env.IRIS_BACKUP_DIR}/${ada}`) && !readdirSync(process.env.IRIS_BACKUP_DIR).some((n) => n.startsWith(".")), q); cek("what came after is gone", sql("select count(*) from pengaturan where kunci = 'uji_sesudah'") === "0"); cek("whoever was signed out stays out, CaAs sign in again", sql("select count(*) from sesi_putus where siapa = 'sesudah'") === "1" && +sql("select min(versi) from rec_account") > +versi); cek("Mode Perawatan stays on", sql("select nilai ->> 'nyala' from pengaturan where kunci = 'perawatan'") === "true"); sql("delete from pengaturan where kunci = 'perawatan'"); renameSync(`${process.env.IRIS_BACKUP_DIR}/${q.status.cadangan}`, `${process.env.IRIS_BACKUP_DIR}/${ada}`); await tunggu(5500); cek("the audit is not", sql("select count(*) from audit_zsh") === String(+audit + 1), audit);
  cek("the site stops first and starts last", q.sudo.join() === ["stop iris-web", "start iris-backup", "restart iris-web"].map((x) => `/usr/bin/systemctl ${x}`).join(), q.sudo); cek("the rights are back", (await z("db-tabel")).tabel?.length > 120 && (await z("db-tanya", { sql: "select password_hash from asisten" })).kode === "basis");
  // The same backup again, and ZSH's rights cannot be given back: nothing of the old state may open. Between the two, everybody was signed out five times.
  sql("update rec_account set versi = versi + 5; insert into pengaturan (kunci, nilai) values ('perawatan', '{\"nyala\":true,\"uji\":2}') on conflict (kunci) do update set nilai = excluded.nilai"); const v2 = sql("select max(versi) from rec_account"); await z("pulihkan", { nama: ada });
  const palsu = `${process.env.ZSH_DIR}/../bin/psql`, asli = execFileSync("which", ["psql"], { encoding: "utf8" }).trim(); writeFileSync(palsu, `#!/bin/bash\ncase " $* " in *" -1 "*|*" -XAtc "*) exec ${asli} "$@";; esac\necho "no rights" >&2; exit 3\n`, { mode: 0o755 }); const g = kerjakan(); rmSync(palsu);
  cek("the rights fail: said, and the site runs", g.status.alasan === "hak" && g.sudo.at(-1) === "/usr/bin/systemctl restart iris-web", g); cek("no old sign-in is good again, however often one backup is put back", +sql("select min(versi) from rec_account") > +v2, v2); cek("and Mode Perawatan is as it was before, not as in the backup", sql("select nilai ->> 'uji' from pengaturan where kunci = 'perawatan'") === "2");
  sql("delete from pengaturan where kunci = 'perawatan'"); cek("the rights by hand", execFileSync("node", [`${WEB}/deploy/zsh-job.mjs`, "peran"], { encoding: "utf8", env: { ...process.env, DATABASE_URL: `postgresql://iris_rig@${DB}` } }).trim() === "ok"); await tunggu(5500);
  sql("alter table sesi_putus add column uji int"); await z("pulihkan", { nama: ada }); const w = kerjakan(); cek("a backup of other tables is refused", w.status.alasan === "struktur", w); sql("alter table sesi_putus drop column uji");
  for (const nama of ["sshd", "iris-web; id"]) { await z("mulai-ulang", { nama }); cek(`restart ${nama}: the job refuses`, kerjakan().status.alasan === "permintaan"); }
  await z("mulai-ulang", { nama: "cloudflared" }); cek("restart", kerjakan().sudo.join() === "/usr/bin/systemctl restart cloudflared");
}
cek("sign out", (await z("keluar")).ok && !kue.has("__Host-zsh") && (await z("keadaan")).kode === "masuk");
},
});
