#!/usr/bin/env node
/**
 * Fills the states the first UI audit could only judge from code, with FICTIONAL data, through the product's
 * own HTTP API wherever one exists (SQL only where none does; every SQL use says why, search "SQL:").
 *
 *   rig -i 2 reset                       # a fresh instance (golden snapshot), then
 *   rig -i 2 seed-rich [phase ...]       # or: RIG_BASE=http://localhost:8807 RIG_CLOCK_PORT=8811 node rig/e2e/seed-rich.mjs
 *   rig -i 2 snapshot rich
 *
 * Phases (all by default, in this order): practicum, profile, extras, recruitment.
 *   practicum    TP uploads and grading, 3 modules of ended sessions (answers, scores sent, feedback, attendance,
 *                incidents), payments, reports, SeeLabs access rows, Preparation and TOT content
 *   profile      Lab Profile photos, Foto Bersama, Acara, division texts
 *   extras       Team/Kuis/etc. states that are only data
 *   recruitment  the practice edition: running written test, answers, strikes, hold, Penilaian, Live Coding,
 *                Cutting, Plotting, Tubes, Penerimaan, Hasil, Crew
 *
 * Idempotency: each phase writes a marker (pengaturan key `rig_rich`) when it finishes and is skipped on a re-run.
 * A phase that dies half way is NOT resumable: run `rig -i N reset` (restore golden) and start again. The recruitment
 * phase also needs `rig seed-recruitment` data, which this script creates itself if absent.
 * The practicum phase moves the rig's JavaScript clock (allowed on your own instance only) and ends with the clock
 * on a Tuesday evening, 2026-12-01. Local rig only: refuses a base URL that is not http://localhost:PORT.
 */
import { request } from "playwright-core";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";

const BASE = process.env.RIG_BASE ?? `http://localhost:${8787 + 10 * Number(process.env.RIG_INSTANCE ?? 0)}`;
if (!/^http:\/\/localhost:\d+$/.test(BASE)) throw new Error("local rig only");
const PORT = Number(new URL(BASE).port);
const INST = (PORT - 8787) / 10;
if (!Number.isInteger(INST) || INST < 1 || INST > 9) throw new Error("seed-rich runs on rig instances 1 to 9 only (it moves the clock and starts sessions); never on instance 0");
const CLOCK_PORT = process.env.RIG_CLOCK_PORT ?? 8791 + 10 * INST;
const DB_URL = `postgresql://iris_rig@127.0.0.1:${process.env.RIG_DB_PORT ?? 54329}/iris_rig_${INST}`;
const H = { origin: BASE, "content-type": "application/json" };
const log = (...a) => console.log("[seed-rich]", ...a);

/* ---------------------------------------------------------------- plumbing */
let _seed = 20261201;
/** Deterministic PRNG (mulberry32): the same data on every run. */
const rnd = () => {
  _seed = (_seed + 0x6d2b79f5) | 0;
  let t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (a) => a[Math.floor(rnd() * a.length)];
const chance = (p) => rnd() < p;

/** SQL: psql against the instance's own throwaway database (guarded by name above). */
function sql(q) {
  return execFileSync("psql", ["-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", DB_URL, "-c", q], { encoding: "utf8" }).trim();
}
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;

let _now = null;
const setClock = async (iso) => {
  const r = await (await fetch(`http://127.0.0.1:${CLOCK_PORT}/jam`, { method: "POST", body: JSON.stringify(iso === "real" ? { reset: true } : iso ? { iso } : {}) })).json();
  if (!r.ok) throw new Error("clock endpoint refused " + iso);
  // a sign-in token carries server-clock times: after a jump backwards every cached sign-in is stale
  // (and after a long jump forward a token may have expired)
  if (iso && _now && (new Date(r.now) < _now || new Date(r.now) - _now > 3 * 3600e3)) _as.clear();
  if (iso) _now = new Date(r.now);
  return r.now;
};

/**
 * `ck`: the cookie header. The server stamps the cookie's Expires with the RIG clock, so when that clock sits in the
 * past the Playwright cookie jar (real clock) throws the cookie away at once. Keep the raw value and send it ourselves.
 */
function wrap(c, ck = "") {
  const call = async (method, p, d, headers) => {
    const cookie = ck ? { cookie: ck } : {};
    const x = method === "get" ? await c.get(BASE + p, { headers: { origin: BASE, ...cookie } }) : await c.post(BASE + p, { headers: { ...(headers ?? H), ...cookie }, data: d });
    const raw = await x.body();
    let j = null;
    try { j = JSON.parse(raw.toString("utf8")); } catch { /* not JSON */ }
    return { s: x.status(), j, raw };
  };
  /** A binary body (an uploaded file) with this client's cookie. */
  const bin = async (p, type, nama, buf) => {
    const x = await c.post(BASE + p, { headers: { origin: BASE, "content-type": type, "x-nama": nama, ...(ck ? { cookie: ck } : {}) }, data: buf });
    let j = null;
    try { j = JSON.parse((await x.body()).toString("utf8")); } catch { /* ignore */ }
    return { s: x.status(), j };
  };
  return { c, post: (p, d) => call("post", p, d), get: (p) => call("get", p), bin, call, close: () => c.dispose() };
}
const cookieOf = (resp) => resp.headersArray().filter((h) => h.name.toLowerCase() === "set-cookie").map((h) => h.value.split(";")[0]).join("; ");
const _as = new Map();
/** A signed-in Asisten client (cached). `latihan`: also enter Mode Latihan as "asisten" or "caas". */
async function asis(nim, latihan) {
  const key = nim + (latihan ?? "");
  // a sign-in lasts a few hours of rig time: sign in again when the clock has moved on a lot since this one
  const old = _as.get(key);
  if (old && (!_now || !old.at || Math.abs(_now - old.at) < 90 * 60e3)) return old;
  if (old) await old.close();
  const c = await request.newContext();
  const r = await c.post(BASE + "/api/auth/assistant", { headers: H, data: { nim, password: `${nim}rig` } });
  if (!(await r.json()).ok) throw new Error("asisten sign-in failed " + nim);
  let ck = cookieOf(r);
  if (latihan) {
    const l = await c.post(BASE + "/api/recruitment/latihan-masuk", { headers: { ...H, cookie: ck }, data: { as: latihan } });
    ck += "; " + cookieOf(l); // the practice-mode cookie must travel with every request
  }
  const w = wrap(c, ck);
  w.at = _now;
  _as.set(key, w);
  return w;
}
async function praktikanClient(nim, kodeSesi) {
  const c = await request.newContext();
  const resp = await c.post(BASE + "/api/auth/student", { headers: H, data: kodeSesi ? { nim, kodeSesi, tujuan: "praktikum" } : { nim, tujuan: "lihat" } });
  const r = await resp.json();
  if (!r.ok) { await c.dispose(); return null; }
  return { ...wrap(c, cookieOf(resp)), info: r };
}
const ADMIN = "999000000001";
const mustOk = (what, r) => {
  if (!r?.j?.ok) throw new Error(`${what} failed: ${r?.s} ${JSON.stringify(r?.j)?.slice(0, 300)}`);
  return r.j;
};

const wib = (d) => new Date(d.getTime() + 7 * 3600e3).toISOString();
const wibDate = (d) => wib(d).slice(0, 10);
const wibHm = (d) => wib(d).slice(11, 16);
const at = (date, hm) => `${date}T${hm}:00+07:00`;

function marker() {
  try { return JSON.parse(sql("select nilai::text from pengaturan where kunci='rig_rich'") || "{}"); } catch { return {}; }
}
function mark(phase, extra = {}) {
  const m = marker();
  const next = { ...m, [phase]: { at: new Date().toISOString(), ...extra } };
  sql(`insert into pengaturan(kunci,nilai,diubah_oleh) values ('rig_rich', ${lit(JSON.stringify(next))}::jsonb, 'rig-seed-rich') on conflict (kunci) do update set nilai=excluded.nilai`);
}

/* ---------------------------------------------------------------- fake files */
/** A small valid PDF (Helvetica text only): pages is an array of arrays of lines. */
function makePdf(pages) {
  const esc = (s) => s.replace(/[()\\]/g, "\\$&").replace(/[^\x20-\x7e]/g, "?");
  const objs = [];
  const add = (s) => objs.push(s) && objs.length;
  add("<</Type/Catalog/Pages 2 0 R>>");
  add(`<</Type/Pages/Kids[${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}]/Count ${pages.length}>>`);
  add("<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>");
  pages.forEach((lines, i) => {
    add(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5 + i * 2} 0 R>>`);
    const body = `BT /F1 12 Tf 14 TL 50 790 Td ${lines.map((l) => `(${esc(l)}) Tj T*`).join(" ")} ET`;
    add(`<</Length ${body.length}>>stream\n${body}\nendstream`);
  });
  let out = "%PDF-1.4\n";
  const off = [];
  objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}
const sha256 = (b) => crypto.createHash("sha256").update(b).digest("hex");

/** A plain PNG (blueprint grid on a colour wash, no text): w x h pixels. */
function makePng(w, h, [r, g, b], seed = 0) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < w; x++) {
      const grid = x % 40 === 0 || y % 40 === 0;
      const wash = (x / w) * 50 + (y / h) * 40;
      const blob = Math.hypot(x - (w * (0.3 + 0.1 * seed)) % w, y - h / 2) < h / 4 ? 40 : 0;
      const o = row + 1 + x * 3;
      raw[o] = Math.min(255, (grid ? 200 : r) + wash * 0.3 + blob);
      raw[o + 1] = Math.min(255, (grid ? 220 : g) + wash * 0.4 + blob);
      raw[o + 2] = Math.min(255, (grid ? 255 : b) + wash * 0.5);
    }
  }
  const chunk = (t, d) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(d.length);
    const td = Buffer.concat([Buffer.from(t), d]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

/* ================================================================= PRACTICUM */
const MODULES = [1, 2, 3, 4];
// All 120 fake Praktikan; slot k (0..5 = Mon1, Mon2, Tue1, Tue2, Wed1, Wed2) holds praktikan 20k+1 .. 20k+20.
const nimP = (n) => String(999100000000 + n);
const SLOT_NIMS = (k) => Array.from({ length: 20 }, (_, i) => nimP(20 * k + i + 1));
const ALL_P = Array.from({ length: 120 }, (_, i) => nimP(i + 1));
const SLOT_START = { 1: "06:30", 2: "09:30" };
const addMin = (iso, m) => new Date(new Date(iso).getTime() + m * 60000).toISOString();

/** A TP window (WIB date + time strings) for a module. */
const win = (b, c) => ({ buka: { tanggal: b.slice(0, 10), jam: b.slice(11, 16) }, tutup: { tanggal: c.slice(0, 10), jam: c.slice(11, 16) } });
const TP_WINDOWS = {
  1: ["2026-10-28T18:00", "2026-10-31T18:00"],
  2: ["2026-11-11T18:00", "2026-11-14T18:00"],
  3: ["2026-11-25T18:00", "2026-11-28T18:00"],
  4: ["2026-12-02T18:00", "2026-12-05T18:00"],
};
/** Who hands in, per module: deterministic gaps so every state exists (no file, extension, file). */
const NO_TP = (m, n) => (n * 7 + m * 3) % 13 === 0;

const TP_ANS = [
  "Mikrokontroler menjalankan program dari memori flash dan membaca sensor lewat pin ADC.",
  "Perbedaan UART dan SPI: UART asinkron dua jalur, SPI sinkron dengan clock bersama.",
  "BLE memakai advertising dan GATT: Peripheral mengiklankan service, Central memindai.",
  "Nilai ADC 12 bit pada 3.3 V: resolusi sekitar 0.8 mV per langkah.",
  "Debounce dibutuhkan karena kontak tombol memantul beberapa milidetik.",
  "Callback notify dipanggil saat Peripheral mengirim nilai karakteristik baru.",
  "Pull-up internal menjaga pin tetap HIGH ketika tombol tidak ditekan.",
  "Interval advertising yang pendek mempercepat penemuan tetapi memakai lebih banyak daya.",
  "Rumus tegangan: V = ADC / 4095 x 3.3, lalu dikalibrasi terhadap multimeter.",
  "Kesimpulan: pemilihan protokol bergantung pada jarak, daya, dan laju data.",
];

async function tpUpload(nim, modul, soal) {
  const st = await praktikanClient(nim);
  if (!st) return false;
  const lines = [`Tugas Pendahuluan Modul ${modul}`, `NIM ${nim}`, "(fictional rig data)", ""];
  for (const no of soal) lines.push(`${no}. ${TP_ANS[(no - 1) % TP_ANS.length]}`.slice(0, 95));
  const pdf = makePdf([lines, ["Lampiran: tabel pengukuran", ...soal.map((n) => `Soal ${n}: terlampir`)]]);
  const t = (await st.post("/api/tp/tiket", { modul, ukuran: pdf.length, sha256: sha256(pdf), halaman: 2 })).j;
  if (!t?.ok) { log("tiket refused", nim, modul, JSON.stringify(t)); await st.close(); return false; }
  if (!t.sama) {
    const put = await fetch(t.url, { method: "PUT", body: pdf });
    if (put.status !== 201) { log("relay PUT", put.status); await st.close(); return false; }
    const u = (await st.post("/api/tp/unggah", { modul, tiket: t.tiket })).j;
    if (!u?.ok) { log("unggah refused", nim, modul, JSON.stringify(u)); await st.close(); return false; }
  }
  await st.close();
  return true;
}

/** Who may grade `nim`'s TP for `modul`: sign in as the holder the API names, else the Koordinator. */
async function tpGrader(modul, nim) {
  const adm = await asis(ADMIN);
  const r = (await adm.get(`/api/tp/praktikan?modul=${modul}&nim=${nim}`)).j;
  if (!r?.ok) return { adm, r, who: adm };
  return { adm, r, who: r.boleh ? adm : r.pemegang ? await asis(r.pemegang) : adm };
}

/**
 * TP, phase one, at the REAL clock. Why: the upload ticket is signed with an expiry in server time but the
 * relay stub checks it against the real clock, so with the rig clock moved back the PUT is refused. So: open
 * each window around "now", upload through the real flow, then set the true window and move the stored
 * timestamps (SQL, below) into it.
 */
async function tpUploads() {
  await setClock("real");
  const adm = await asis(ADMIN);
  const now = new Date();
  const f = (d) => ({ tanggal: wibDate(d), jam: wibHm(d) });
  const stats = {};
  for (const m of [1, 2, 3]) {
    mustOk("tp window", await adm.post("/api/tp/jendela", { modul: m, buka: f(new Date(now - 3600e3)), tutup: f(new Date(now.getTime() + 3 * 3600e3)) }));
    let n = 0, skip = 0;
    for (let i = 0; i < 120; i++) {
      if (NO_TP(m, i + 1)) { skip++; continue; }
      const nim = ALL_P[i];
      const soal = (await adm.get(`/api/tp/praktikan?modul=${m}&nim=${nim}`)).j?.nomor ?? [1, 2, 3];
      if (await tpUpload(nim, m, soal)) n++;
    }
    stats[m] = { uploaded: n, none: skip };
    log(`TP module ${m}: ${n} uploaded, ${skip} left empty`);
  }
  return stats;
}

/** SQL: move each TP file's stored times into the module's true window (the upload itself happened at the real clock). */
function tpFixTimes() {
  for (const m of [1, 2, 3]) {
    const [b, c] = TP_WINDOWS[m];
    const t0 = new Date(b + ":00+07:00").getTime();
    const t1 = new Date(c + ":00+07:00").getTime() - 40 * 60000;
    const rows = sql(`select nim from tp_unggah where modul=${m} order by nim`).split("\n").filter(Boolean);
    // most hand in on the last evening, as students do
    const stamps = rows.map((nim) => [nim, new Date(t0 + (t1 - t0) * (0.35 + 0.65 * Math.pow(rnd(), 0.6))).toISOString()]);
    const values = stamps.map(([nim, ts]) => `(${lit(nim)}, ${lit(ts)}::timestamptz)`).join(",");
    sql(`create temp table _t(nim text, ts timestamptz); insert into _t values ${values};
      update tp_unggah u set dibuat_pada=_t.ts from _t where u.nim=_t.nim and u.modul=${m};
      update tp_kiriman k set dikirim_pada=_t.ts, diambil_pada=_t.ts, sinkron_pada=_t.ts from _t where k.nim=_t.nim and k.modul=${m};
      update tp_jejak j set dikirim_pada=_t.ts, dicatat_pada=_t.ts from _t where j.nim=_t.nim and j.modul=${m};`);
  }
}

async function tpWindowsFinal() {
  const adm = await asis(ADMIN);
  for (const m of MODULES) mustOk("tp window", await adm.post("/api/tp/jendela", { modul: m, ...win(...TP_WINDOWS[m]) }));
}

/** Marks the praktikan who handed in nothing ("Tidak Mengumpulkan"), grades the rest, for the given nims. */
async function tpGrade(modul, nims, { gradeShare = 1 } = {}) {
  let graded = 0, kosong = 0;
  for (const nim of nims) {
    const { r, who } = await tpGrader(modul, nim);
    if (!r?.ok) continue;
    if (!r.kiriman) {
      const x = await who.post("/api/tp/tanda", { modul, nim, kosong: true });
      if (x.j?.ok) kosong++;
      continue;
    }
    if (!chance(gradeShare)) continue;
    const strong = rnd();
    for (const no of r.nomor) {
      const max = no <= 3 ? 10 : 20;
      const skor = Math.min(max, Math.round(max * (0.55 + 0.45 * Math.pow(strong, 0.7)) * 2) / 2);
      const x = await who.post("/api/tp/nilai", { modul, nim, nomor: no, skor, ...(chance(0.12) ? { catatan: pick(["Jawaban lengkap.", "Perlu rumus.", "Kurang contoh.", "Sudah sesuai kunci."]) } : {}) });
      if (!x.j?.ok) { log("tp nilai refused", nim, no, JSON.stringify(x.j)); break; }
    }
    graded++;
  }
  log(`TP module ${modul}: graded ${graded}, marked empty ${kosong}`);
}

/** Extension for a few praktikan who missed the window, then they hand in inside it. */
async function tpExtensions() {
  const adm = await asis(ADMIN);
  const out = [];
  for (const m of [3]) {
    const [b, c] = TP_WINDOWS[m];
    const nims = ALL_P.filter((n, i) => NO_TP(m, i + 1)).slice(0, 2);
    for (const nim of nims) {
      const sampai = { tanggal: "2026-11-29", jam: "20:00" };
      const x = await adm.post("/api/tp/perpanjang", { modul: m, nim, sampai: at(sampai.tanggal, sampai.jam), alasan: "Sakit, ada surat dokter." });
      out.push([m, nim, x.j?.ok ? "ok" : JSON.stringify(x.j)]);
    }
  }
  log("TP extensions", JSON.stringify(out));
}

/* ----- one practicum session ----- */
const LEVEL = [45, 65, 80, 90];
const lvl = (hi) => (chance(hi) ? pick([80, 90, 90]) : pick(LEVEL));
const KOMENTAR = ["Asisten sabar dan jelas.", "Penjelasan mudah diikuti, waktu terasa cukup.", "Alat sempat error di awal, lalu diganti.", "Bagus, hanya ruangan agak panas.", "Mohon contoh kode lebih banyak."];

async function blankKeys(a, modul) {
  const kode = (await a.get(`/api/modul/kode?modul=${modul}`)).j;
  const out = [];
  for (const b of kode.berkas) {
    const k = (await a.get(`/api/modul/kunci?modul=${modul}&berkas=${b.slug}`)).j;
    for (const [n, ans] of Object.entries(k.kunci ?? {})) out.push({ berkas: b.slug, nomor: Number(n), ans });
  }
  return out;
}

/**
 * Runs one session start to finish and returns its id.
 *  o: { tanggal, slot, modul, k (slot index 0..5), short (stop after scoring prep: leave it running if live) }
 */
async function runSession(o) {
  const start = at(o.tanggal, SLOT_START[o.slot]);
  await setClock(addMin(start, -10));
  const adm = await asis(ADMIN);
  const durasi = o.extend ? 120 : 150;
  const st = mustOk(`start ${o.tanggal} s${o.slot}`, await adm.post("/api/session", { tanggal: o.tanggal, modul: o.modul, slot: o.slot, durasiMenit: durasi, paksa: "rig rich seed" }));
  const sesiId = st.sesi.id;
  const cur = (await adm.get("/api/session/current")).j;
  const kode = cur.sesi.kodeMasuk;
  const roster = SLOT_NIMS(o.k);
  // who is absent this time
  const absent = new Set(roster.filter(() => chance(0.07)));
  if (o.noAbsent) absent.clear();

  // teaching assistants check in: most on time, one late
  await setClock(addMin(start, 2));
  const own = (await adm.get(`/api/session/assignment?sesiId=${sesiId}`)).j;
  const teachers = [...new Set((own.penugasan ?? []).map((p) => p.asistenNim))];
  for (const [i, nim] of teachers.entries()) {
    if (i === teachers.length - 1 && !o.noLate) await setClock(addMin(start, 24));
    const a = await asis(nim);
    await a.post("/api/session/hadirku", { aksi: "masuk" });
  }
  await setClock(addMin(start, 6));
  // students sign in
  const stu = new Map();
  for (const nim of roster) {
    if (absent.has(nim)) continue;
    const c = await praktikanClient(nim, kode);
    if (c) stu.set(nim, c);
  }
  // blanks, per group
  await setClock(addMin(start, 35));
  const a0 = await asis(ADMIN);
  const keys = await blankKeys(a0, o.modul);
  const groupOf = (nim) => Math.floor(roster.indexOf(nim) / 4) + 1;
  const share = { 1: 1, 2: 1, 3: o.weak ? 0.5 : 0.85, 4: o.weak ? 0.25 : 0.7, 5: 1 };
  for (let g = 1; g <= 5; g++) {
    const members = roster.filter((n) => groupOf(n) === g && stu.has(n));
    if (!members.length) continue;
    const who = stu.get(members[0]);
    const todo = keys.filter(() => chance(share[g]));
    for (const kx of todo) {
      if (chance(0.35)) await who.post("/api/modul/cek", { modul: o.modul, berkas: kx.berkas, nomor: kx.nomor, jawaban: pick(["x", "0", "tidak tahu"]) });
      await who.post("/api/modul/cek", { modul: o.modul, berkas: kx.berkas, nomor: kx.nomor, jawaban: kx.ans });
    }
  }
  // incidents: a duration change, a hand-over of one group, a note, a broadcast
  await setClock(addMin(start, 60));
  if (o.extend) mustOk("durasi", await adm.post("/api/session/durasi", { menit: 150 }));
  if (o.takeover) {
    const g1 = (await adm.get("/api/session/current")).j;
    const nilai = (await adm.get(`/api/session/nilai?sesiId=${sesiId}`)).j;
    const gid = nilai.kelompok[2].id;
    await adm.post("/api/session/assignment", { sesiId, kelompokId: gid, asistenNim: "999000000029", alasan: "ubah" });
    void g1;
  }
  if (o.broadcast) await adm.post("/api/session/siarkan", { pesan: "Istirahat 10 menit, lanjut pukul 08:20. Simpan jawaban kalian dulu." });
  if (o.note) {
    const nilai = (await adm.get(`/api/session/nilai?sesiId=${sesiId}`)).j;
    await adm.post("/api/session/catatan", { sesiId, kelompokId: nilai.kelompok[3].id, catatan: "Board BLE perlu direset dua kali.", peran: null });
  }
  // end
  await setClock(addMin(start, 105 + Math.floor(rnd() * 20)));
  mustOk("end", await adm.post("/api/session/end", {}));
  // SQL: the end handler stamps selesai_pada with Postgres now() (the real clock, which the rig cannot move), so a
  // session of last month would "end" weeks later. Put the end where the rig clock says it was.
  const endIso = new Date(await setClock()).toISOString();
  sql(`update sesi set selesai_pada=${lit(endIso)}::timestamptz, durasi_detik=extract(epoch from (${lit(endIso)}::timestamptz - mulai_pada))::int, dibuat_pada=mulai_pada - interval '3 days' where id=${sesiId}`);
  await setClock(addMin(endIso, 25));

  // scoring: each group's holder writes; some groups left incomplete or unsent on the latest sessions
  const nilai = (await adm.get(`/api/session/nilai?sesiId=${sesiId}`)).j;
  const pemilik = nilai.pemilik ?? {};
  const sentGroups = [];
  for (const g of nilai.kelompok) {
    const ownerNim = pemilik[g.id] ?? ADMIN;
    const owner = await asis(ownerNim);
    // SQL: SeeLabs access of the group's holder as "connected" (the real flow needs the PC agent: Konsol/SeeLabs, not in the rig)
    sql(`insert into seelabs_akses(nim, segel, sidik_kunci, status, bawaan, diuji_pada, berhasil_pada) select ${lit(ownerNim)}, 'rig-fake-seal', 'rig-fake-key', 'aktif', true, now(), now() where exists (select 1 from asisten where nim=${lit(ownerNim)}) on conflict (nim) do nothing`);
    const leaveOpen = o.leaveOpen?.includes(g.nomor);
    for (const m of g.anggota) {
      if (absent.has(m.nim)) { await owner.post("/api/session/nilai", { sesiId, nim: m.nim, absen: true }); continue; }
      const comps = { TA: Math.round(55 + rnd() * 45), D1: lvl(0.6), D2: lvl(0.6), D3: lvl(0.55), D4: lvl(0.5), L2: lvl(0.5) };
      const hasTp = m.skor?.TP != null;
      if (!hasTp) comps.TP = chance(0.9) ? Math.round(60 + rnd() * 40) : 0;
      for (const [k, v] of Object.entries(comps)) {
        if (leaveOpen && k === "L2" && chance(0.7)) continue;
        const r = await owner.post("/api/session/nilai", { sesiId, nim: m.nim, komponen: k, skor: v });
        if (!r.j?.ok && r.j?.kode !== "tp_dari_penilaian") log("nilai refused", m.nim, k, JSON.stringify(r.j));
      }
    }
    if (leaveOpen) continue;
    const k = await owner.post("/api/session/nilai", { sesiId, kelompokId: g.id, kirim: true });
    if (k.j?.ok) sentGroups.push(g.nomor);
    else log("kirim refused", sesiId, g.nomor, JSON.stringify(k.j));
  }
  // feedback from most Praktikan who attended (the cookie from the session still names it)
  let fb = 0;
  if (!o.noFeedback) {
    for (const [nim, c] of stu) {
      if (!chance(0.8)) continue;
      const owner = pemilik[nilai.kelompok[groupOf(nim) - 1]?.id] ?? "999000000011";
      const kodeAs = sql(`select kode from asisten where nim=${lit(owner)}`);
      const rl = pick([3, 4, 4, 5, 5, 5, 2]);
      const ra = pick([4, 5, 5, 5, 3, 2]);
      const r = await c.post("/api/session/feedback", {
        sesiId, asistenKode: kodeAs, ratingAsisten: ra, ratingLab: rl,
        chipsAsisten: ra >= 4 ? [pick(["jelas", "sabar", "cepat"])] : [pick(["kurang_jelas", "sulit_ditemui"])],
        chipsLab: rl >= 4 ? [pick(["alat_lengkap", "wifi_stabil"])] : [pick(["alat_rusak", "ruang_panas", "waktu_kurang"])],
        komentarAsisten: chance(0.4) ? pick(KOMENTAR) : null, komentarLab: chance(0.25) ? pick(KOMENTAR) : null,
      });
      if (r.j?.ok) fb++;
      else if (fb === 0 && r.j?.kode !== "sudah_dikirim") { log("feedback refused", JSON.stringify(r.j)); break; }
    }
  }
  for (const c of stu.values()) await c.close();
  log(`session ${sesiId} ${o.tanggal} slot ${o.slot} module ${o.modul}: ${stu.size} present, groups sent ${sentGroups.join(",") || "-"}, feedback ${fb}`);
  return sesiId;
}

async function practicum() {
  await setClock("real");
  const adm = await asis(ADMIN);
  // Modules: 1 to 4 open for students (Preparation does this in the real app; the endpoint is the same).
  mustOk("akses", await adm.post("/api/session/akses", { terbuka: [1, 2, 3, 4] }));
  // 1. TP files (real clock), then the true windows and times
  await tpUploads();
  tpFixTimes();
  await tpWindowsFinal();

  const days = {
    1: { dates: ["2026-11-02", "2026-11-03", "2026-11-04"], grade: "2026-11-01T12:00" },
    2: { dates: ["2026-11-16", "2026-11-17", "2026-11-18"], grade: "2026-11-15T12:00" },
    3: { dates: ["2026-11-30", "2026-12-01"], grade: "2026-11-29T12:00" },
  };
  const ids = [];
  for (const m of [1, 2, 3]) {
    // Module 3: only Monday (both slots) and Tuesday slot 1 ran so far; 61 to 120 stay in the TP queue
    const cohorts = m === 3 ? [0, 1, 2] : [0, 1, 2, 3, 4, 5];
    await setClock(days[m].grade);
    if (m === 3) await tpExtensions();
    const gradeNims = cohorts.flatMap((k) => SLOT_NIMS(k));
    await tpGrade(m, gradeNims);
    if (m === 3) {
      // the rest only get their empty files marked; handed-in files stay ungraded (the queue)
      const rest = ALL_P.filter((n) => !gradeNims.includes(n));
      await tpGrade(m, rest, { gradeShare: 0 });
    }
    let first = true;
    for (const k of cohorts) {
      const day = days[m].dates[Math.floor(k / 2)];
      const slot = (k % 2) + 1;
      const last = m === 3 && k === 2;
      ids.push(await runSession({
        tanggal: day, slot, modul: m, k,
        extend: k === 1 || (m === 2 && k === 4),
        takeover: first || k === 3,
        broadcast: k === 0,
        note: k === 2,
        weak: m === 2 && k === 5,
        leaveOpen: last ? [2, 4] : m === 2 && k === 5 ? [5] : undefined,
        noLate: k % 2 === 1,
      }));
      first = false;
    }
  }
  await practicumExtras(ids);
  mark("practicum", { sessions: ids });
  return ids;
}

/* ----- what sits around the sessions: payments, TOT, Preparation, SeeLabs, make-up session ----- */
const PNG_ALT = [[18, 40, 70], [24, 60, 90], [30, 50, 60]];

async function practicumExtras(sessionIds) {
  await setClock("2026-12-01T10:00:00+07:00");
  const adm = await asis(ADMIN);

  // Payments: the Bendahara marks last month's transfers (some, not all), a new Uang Kas rate and one exception.
  const ben = await asis("999000000004");
  const bayar = (await ben.get("/api/session/bayar?semester=2026-ganjil")).j;
  let marked = 0;
  const nov = (bayar.sisa ?? []).filter((x) => x.periode === "2026-11");
  for (const [i, x] of nov.entries()) {
    if (i % 4 === 3) continue; // a quarter stays outstanding
    const r = await ben.post("/api/session/bayar", { aksi: "tandai", periode: x.periode, jenis: x.jenis, nim: x.nim, jumlah: x.jumlah });
    if (r.j?.ok) marked++;
  }
  await ben.post("/api/session/bayar", { aksi: "kas", persen: 12, berlakuMulai: "2026-12-01", alasan: "Kas naik untuk perangkat baru" });
  await ben.post("/api/session/bayar", { aksi: "pengecualian", nim: "999000000022", persen: 5, alasan: "Mengajar tambahan semester ini" });
  await ben.post("/api/session/bayar", { aksi: "potongan", perMenit: 2000, maks: 10 });
  log(`payments: ${marked} of ${nov.length} November transfers marked, new kas rate, one exception`);

  // A make-up (Susulan) session for module 2 group 5: planned for next week, plus an earlier one that ran.
  const sus1 = await adm.post("/api/session/susulan", { tanggal: "2026-12-03", mulai: "13:00", modul: 3, lanjutanDari: sessionIds[sessionIds.length - 1], kelompok: [2, 4] });
  const sus2 = await adm.post("/api/session/susulan", { tanggal: "2026-12-07", mulai: "09:30", modul: 4 });
  log("susulan drafts", JSON.stringify([sus1.j?.ok, sus2.j?.ok]));

  // Mode TOT: switch on, run one TOT session with some dummies, end, switch off (the history stays on /tot).
  mustOk("tot on", await adm.post("/api/session/tot", { aktif: true }));
  const ts = mustOk("tot session", await adm.post("/api/session", { jenis: "tot", modul: 2, paksa: "rig rich seed" }));
  const kodeTot = (await adm.get("/api/session/current")).j.sesi.kodeMasuk;
  const keys2 = await blankKeys(adm, 2);
  await setClock("2026-12-01T10:20:00+07:00");
  for (const nim of ["100000", "100001", "100002", "200000", "200001", "300000"]) {
    const c = await praktikanClient(nim, kodeTot);
    if (!c) continue;
    for (const kx of keys2.filter(() => chance(0.7))) await c.post("/api/modul/cek", { modul: 2, berkas: kx.berkas, nomor: kx.nomor, jawaban: kx.ans });
    await c.close();
  }
  await setClock("2026-12-01T11:05:00+07:00");
  mustOk("tot end", await adm.post("/api/session/end", {}));
  sql(`update sesi set selesai_pada=mulai_pada + interval '45 minutes', durasi_detik=2700 where id=${ts.sesi.id}`); // SQL: end stamped by Postgres now() (see runSession)
  mustOk("tot off", await adm.post("/api/session/tot", { aktif: false }));

  // Preparation: briefs, slides, schematics
  const brief = [
    [1, "Modul 1 mengenalkan komunikasi BLE antara dua ESP32: satu Peripheral yang mengiklankan layanan, satu Central yang memindai dan membaca nilai tombol.", ["Rangkai tombol dan LED sesuai skema", "Isi celah pada kode Peripheral lalu unggah", "Isi celah pada kode Central lalu unggah", "Tekan tombol dan amati notifikasi pada Central"]],
    [2, "Modul 2 memakai Wi-Fi dan HTTP: board mengirim pembacaan sensor ke server lab dan menampilkannya di halaman.", ["Sambungkan board ke jaringan lab", "Lengkapi permintaan HTTP", "Periksa respons pada monitor serial"]],
    [3, "Modul 3 memakai MQTT lewat broker lab: satu board menerbitkan data, satu lagi berlangganan.", ["Pilih topic kelompok", "Lengkapi publish dan subscribe", "Uji QoS 0 dan 1"]],
    [4, "Modul 4 adalah perburuan: kelompok mengumpulkan beacon di sekitar lab dan melaporkan lewat LoRa.", ["Siapkan board dan antena", "Pindai beacon terdekat", "Kirim laporan ke papan skor"]],
  ];
  for (const [m, ring, langkah] of brief) await adm.post("/api/session/brief", { modul: m, bahasa: "id", ringkasan: ring, langkah });
  await adm.post("/api/session/brief", { modul: 1, bahasa: "en", ringkasan: "Module 1 introduces BLE between two ESP32 boards: a Peripheral that advertises a service and a Central that scans and reads the button value.", langkah: ["Wire the button and LED from the schematic", "Fill the blanks in the Peripheral code and upload", "Fill the blanks in the Central code and upload"] });
  for (const m of [1, 2, 3]) {
    const pdf = makePdf([[`Slide Modul ${m} (fictional rig deck)`, "", "1. Tujuan", "2. Alat dan bahan", "3. Langkah kerja"], ["4. Pembahasan", "5. Tugas akhir"]]);
    const up = await adm.bin("/api/presentasi/slides-unggah", "application/pdf", `Modul${m}-slides.pdf`, pdf);
    if (up.j?.ok) await adm.post("/api/presentasi/slides-save", { url: up.j.url, namaBerkas: up.j.nama, modul: m });
    else log("slides upload refused", m, JSON.stringify(up.j));
  }
  await adm.post("/api/presentasi/slides-link", { url: "https://www.canva.com/design/DAFrigfake01/view", modul: 4, nama: "Slide Modul 4 (Canva)", bahasa: "id" });
  log("preparation: briefs written; slide and schematic uploads below");
  await uploads(adm);

  // SeeLabs: every connection state somewhere (SQL: the connect flow needs the lab PC's key, which the rig has none of)
  const states = [["999000000028", "menunggu_uji"], ["999000000029", "ditolak"], ["999000000027", "kunci_lain"]];
  for (const [nim, st] of states) {
    sql(`insert into seelabs_akses(nim, segel, sidik_kunci, status, bawaan, galat) values (${lit(nim)}, 'rig-fake-seal', 'rig-fake-key', ${lit(st)}, true, ${st === "ditolak" ? "'Kata sandi ditolak SeeLabs (contoh)'" : "null"}) on conflict (nim) do nothing`);
  }
}

async function uploads(adm) {
  const png = (w, h, c, seed) => makePng(w, h, c, seed);
  for (const m of [1, 2]) {
    const img = png(640, 400, PNG_ALT[m % 3], m);
    const r = await adm.bin("/api/presentasi/schematic-unggah", "image/png", `skema-modul${m}.png`, img);
    if (r.j?.ok) await adm.post("/api/presentasi/schematic-save", { url: r.j.url, namaBerkas: r.j.nama, modul: m });
    else log("schematic upload refused", m, JSON.stringify(r.j));
  }
}

/* ================================================================= PROFILE */
const T3 = (s, en = s) => ({ id: s, en });
/** One photo as the browser would upload it: a big and a small image, both through /api/profil/unggah (stored in the database). */
async function foto(adm, nama, color, seed) {
  const big = await adm.bin("/api/profil/unggah", "image/png", `${nama}.png`, makePng(960, 600, color, seed));
  const small = await adm.bin("/api/profil/unggah", "image/png", `${nama}-k.png`, makePng(320, 200, color, seed));
  if (!big.j?.ok || !small.j?.ok) throw new Error("photo upload refused " + JSON.stringify(big.j));
  return { besar: big.j.url, kecil: small.j.url };
}
async function profile() {
  await setClock("real");
  const adm = await asis(ADMIN);
  const DIV = {
    ASO: ["Mengajar, menjaga alat, dan menjalankan sesi praktikum.", "The Operations Assistants teach, look after the kit and run each practicum session."],
    ARD: ["Meneliti dan mengembangkan modul serta perangkat lunak lab.", "Research and Development builds the modules and lab software."],
    ADS: ["Mengurus administrasi, jadwal, dan sekretariat.", "Administration keeps the schedule, records and secretariat."],
    ADC: ["Mendokumentasikan kegiatan dan mengelola komunikasi lab.", "Documentation and Communication records events and runs the lab's channels."],
    AER: ["Menjalin hubungan dengan mitra dan lab lain.", "External Relations works with partners and other labs."],
    ARM: ["Merawat perangkat keras, server, dan jaringan lab.", "Hardware and Management maintains the devices, servers and network."],
    INTI: ["Inti memimpin lab: Koordinator, Wakil, Sekretaris, Bendahara.", "The core team leads the lab: Coordinator, Deputy, Secretary, Treasurer."],
  };
  let i = 0;
  for (const [d, [id, en]] of Object.entries(DIV)) {
    const f = await foto(adm, `divisi-${d}`, [20 + i * 8, 50, 90 - i * 6], i);
    const r = await adm.post("/api/profil/divisi-simpan", { divisi: d, baris: T3(id.split(",")[0], en.split(",")[0]), deskripsi: T3(id, en), foto: f });
    if (!r.j?.ok) log("divisi-simpan", d, JSON.stringify(r.j));
    i++;
  }
  for (const [n, y] of [2022, 2023, 2024, 2025].entries()) {
    const f = await foto(adm, `bersama-${y}`, [30, 60 + n * 10, 80], n);
    const r = await adm.post("/api/profil/bersama-simpan", { tahun: `${y}/${y + 1}`, keterangan: T3(`Foto bersama kepengurusan ${y}/${y + 1}`, `Group photo, ${y}/${y + 1} board`), foto: f });
    if (!r.j?.ok) log("bersama-simpan", y, JSON.stringify(r.j));
  }
  const EV = [
    ["workshop", "Workshop BLE untuk Pemula", "Lab IRIS, Gedung Fakultas", "2026-09-12", 4],
    ["tot", "Training of Trainers Asisten Baru", "Ruang Seminar", "2026-08-20", 3],
    ["rekrutasi", "Open Recruitment Asisten", "Aula Fakultas", "2026-10-25", 5],
  ];
  for (const [n, [jenis, judul, tempat, tanggal, jml]] of EV.entries()) {
    const fotos = [];
    for (let k = 0; k < jml; k++) fotos.push({ ...(await foto(adm, `acara-${n}-${k}`, [40 + k * 12, 40 + n * 20, 100 - k * 8], n + k)), alt: T3(`Foto ${k + 1} dari ${judul}`, `Photo ${k + 1} of ${judul}`) });
    const r = await adm.post("/api/profil/acara-simpan", { jenis, judul: T3(judul), tempat: T3(tempat), ringkasan: T3(`${judul}: kegiatan lab dengan sekitar ${30 + n * 15} peserta (data contoh).`, `${judul}: a lab event with about ${30 + n * 15} people (sample data).`), tanggal, foto: fotos, sampul: 0 });
    if (!r.j?.ok) log("acara-simpan", judul, JSON.stringify(r.j));
  }
  // a few Asisten photos
  for (const [n, kode] of ["RKO", "DWK", "KAS", "NAS", "WAS"].entries()) {
    const r = await adm.post("/api/profil/foto-asisten", { kode, foto: await foto(adm, `orang-${kode}`, [60, 70 + n * 10, 110], n) });
    if (!r.j?.ok && n === 0) log("foto-asisten", JSON.stringify(r.j));
  }
  mark("profile");
}

/* ================================================================= RECRUITMENT */
/** A candidate's value for one question, correct with probability `skill`, using the key the Panitia can read. */
function valueFor(view, key, skill) {
  const ok = chance(skill);
  const ids = (xs) => xs.map((x) => x.id);
  switch (view.format) {
    case "single": return { pick: ok ? key.correct : pick(ids(view.options)) };
    case "multi": return { picks: ok ? key.correct : ids(view.options).filter(() => chance(0.4)) };
    case "lines": return { picks: ok ? key.lines : [Math.max(1, (key.lines[0] % 5) + 1)] };
    case "fix": return { picks: ok ? key.picks : Object.fromEntries(view.slots.map((sl) => [String(sl.line), pick(ids(sl.options))])) };
    case "order": {
      const o = ok ? key.order : [...ids(view.lines)].sort(() => rnd() - 0.5);
      return { order: o };
    }
    case "match": return { pairs: ok ? key.pairs : Object.fromEntries(ids(view.left).map((l, i) => [l, ids(view.right)[(i + 1) % view.right.length]])) };
    case "fitb": return { blanks: Object.fromEntries(view.blanks.map((b) => [String(b.n), ok ? (key.blanks[b.n]?.accept?.[0] ?? "x") : pick(["x", "0", "value"])])) };
  }
  return null;
}

async function candClient(nim) { return asis(nim, "caas"); }
let _tab = 0;
const tabId = (nim) => `tab-${nim.slice(-4)}-${++_tab}`;

async function checkIn(nim) {
  const c = await candClient(nim);
  const tab = tabId(nim);
  for (const step of ["fullscreen", "connection", "name"]) {
    const r = await c.post("/api/recruitment/test-checkin", { step, tab, info: { rtt: 30 + Math.floor(rnd() * 60), offset: Math.floor(rnd() * 8) } });
    if (!r.j?.ok) { log("check-in refused", nim, step, JSON.stringify(r.j)); return null; }
  }
  return tab;
}

/** Every item the seat sees in the running part, answered. `share` of the items, `skill` chance of a right one. */
async function answerPart(adm, nim, tab, { share = 1, skill = 0.7, submit = false, keyCache }) {
  const c = await candClient(nim);
  const t = (await c.get("/api/recruitment/test")).j;
  if (!t?.part) return 0;
  let n = 0;
  for (const it of t.part.items) {
    if (!chance(share)) continue;
    let key = keyCache.get(it.q);
    if (!key) {
      key = (await adm.get(`/api/recruitment/question?id=${it.q}`)).j?.question?.answer ?? {};
      keyCache.set(it.q, key);
    }
    const v = valueFor(it.view, key, skill);
    const r = await c.post("/api/recruitment/test-answer", { part: t.part.key, q: it.q, value: v, rev: 1, tab });
    if (r.j?.ok) n++;
    else if (n === 0) { log("answer refused", nim, JSON.stringify(r.j)); break; }
  }
  if (submit) await c.post("/api/recruitment/test-submit", { part: t.part.key });
  return n;
}

async function roomAct(adm, id, act, extra = {}) {
  const st = (await adm.get(`/api/recruitment/room?id=${id}`)).j;
  const r = await adm.post("/api/recruitment/room-act", { id, act, seq: st.state.seq, ...extra });
  if (!r.j?.ok) log(`room-act ${act} refused`, JSON.stringify(r.j));
  return r.j;
}

async function recruitment() {
  await setClock("real");
  const adm = await asis(ADMIN, "asisten");
  const keyCache = new Map();
  const now = Date.now();
  const iso = (m) => new Date(now + m * 60000).toISOString();
  const ST = "tes_tulis";
  const cand = (await adm.get("/api/recruitment/candidates")).j.candidates;
  const nimsOf = (ids) => ids.map((i) => cand.find((c) => c.id === i)?.nim);

  // Plotting: two evening slots for the written test (A: 8 candidates, B: 12), the real rooms are made from them
  // Room A takes the 8 CaAs who have no seat in the seeded rehearsal room (a practice seat in "prep" would shadow the
  // real room during the Live Coding spins); room B takes the 12 who do.
  const slotA = mustOk("slot A", await adm.post("/api/recruitment/slot-set", { op: "create", stage: ST, room: "TT1", startsAt: iso(-240), endsAt: iso(-30), capacity: 8 })).slot;
  const slotB = mustOk("slot B", await adm.post("/api/recruitment/slot-set", { op: "create", stage: ST, room: "TT2", startsAt: iso(-60), endsAt: iso(400), capacity: 12 })).slot;
  const rehearsalNims = new Set(["999000000001", "999000000002", "999000000003", "999000000004", "999000000011", "999000000012", "999000000013", "999000000014", "999000000015", "999000000016", "999000000021", "999000000022"]);
  for (const c of cand) {
    const to = rehearsalNims.has(c.nim) ? slotB.id : slotA.id;
    const r = await adm.post("/api/recruitment/slot-set", { op: "move", stage: ST, candidateId: c.id, toSlot: to });
    if (!r.j?.ok) log("move refused", c.nim, JSON.stringify(r.j));
  }
  const board = (await adm.get(`/api/recruitment/slots?stage=${ST}`)).j.slots;
  const seatsA = board.find((x) => x.id === slotA.id).seats.map((x) => x.nim);
  const seatsB = board.find((x) => x.id === slotB.id).seats.map((x) => x.nim);
  log(`plotting: room A ${seatsA.length} seats, room B ${seatsB.length} seats`);
  void nimsOf;
  const pengawas = ["999000000024", "999000000023"];

  /* ---- room A: finished written test (all parts), then Live Coding ---- */
  const A = mustOk("room A", await adm.post("/api/recruitment/room-setup", { slotId: slotA.id, title: "Tes Tulis Gelombang 1", pengawas })).room.id;
  // A real room is run by its plotted pengawas (the Koordinator may set it up but not be Master)
  const peng = await asis(pengawas[0], "asisten");
  await peng.post("/api/recruitment/room-master", { id: A, act: "claim" });
  await roomAct(peng, A, "open");
  const tabsA = new Map();
  for (const n of seatsA) tabsA.set(n, await checkIn(n));
  const order = ["logika", "fitb", "kodingan"];
  const skillOf = new Map(seatsA.map((n, i) => [n, 0.9 - i * 0.09]));
  for (const part of order) {
    await roomAct(peng, A, "start");
    for (const n of seatsA) {
      if (n === seatsA[7] && part !== "logika") continue; // one candidate walked out after the first part
      await answerPart(adm, n, tabsA.get(n), { share: 0.9 + 0.1 * rnd(), skill: skillOf.get(n), submit: chance(0.5), keyCache });
    }
    // strikes during the part
    if (part === "fitb") {
      const c = await candClient(seatsA[3]);
      const t0 = Date.now();
      await c.post("/api/recruitment/test-strike", { id: `st-${part}-a1`, kinds: ["tab"], at: t0 - 30000, back: t0 - 12000 });
    }
    await roomAct(peng, A, "skip");
    await new Promise((r) => setTimeout(r, 5600)); // the room's 5 s grace after a part ends (real time)
  }
  log("room A written parts done");
  // Live Coding (in C): the spin deals each seat a hand, then the timer runs and seats Run Sample / Submit
  await roomAct(peng, A, "start");
  const lcSeats = seatsA.slice(0, 7);
  const hands = new Map();
  for (const n of lcSeats) {
    const c = await candClient(n);
    const lc = (await c.get("/api/recruitment/lcc")).j;
    if (!lc?.ok) { log("lcc refused", n, JSON.stringify(lc)); continue; }
    hands.set(n, (lc.problems ?? lc.hand ?? []).map((p) => p.id ?? p.problemId));
  }
  await roomAct(peng, A, "start");
  const CODE = (n, k) => `#include <stdio.h>\n/* ${n} */\nint main(void) {\n  int a, b;\n  scanf("%d %d", &a, &b);\n  printf("%d\\n", a + b + ${k});\n  return 0;\n}\n`;
  for (const [i, n] of lcSeats.entries()) {
    const c = await candClient(n);
    for (const pid of (hands.get(n) ?? []).slice(0, 3)) {
      if (!pid) continue;
      const r1 = await c.post("/api/recruitment/lcc-send", { problemId: pid, kind: "run", code: CODE(n, 0) });
      if (i === 0 && pid === hands.get(n)[0]) log("lcc-send", JSON.stringify(r1.j)?.slice(0, 160));
      if (chance(0.8)) await c.post("/api/recruitment/lcc-send", { problemId: pid, kind: "submit", code: CODE(n, i % 2) });
    }
    if (i < 5) await c.post("/api/recruitment/lcc-done", {});
  }
  // SQL: the judge is the lab PC's agent (not in the rig), so queued submissions never get a verdict. Fill in the
  // verdicts the agent would have written back (status, passed, total, outcome), better for the stronger seats.
  sql(`update rec_c_submission set status='selesai', claimed_at=requested_at, finished_at=requested_at + interval '4 seconds',
        total = 8, passed = case when kind='run' then 2 else greatest(0, 8 - (id % 5)) end,
        outcome = jsonb_build_object('compile', jsonb_build_object('ok', true, 'log', ''),
          'verdicts', (select jsonb_agg(jsonb_build_object('v', case when g <= (case when kind='run' then 2 else greatest(0, 8 - (id % 5)) end) then 'ac' else 'wa' end, 'ms', 12 + g, 'kb', 900)) from generate_series(1, 8) g))
      where room_id=${A} and status='antre'`);
  await roomAct(peng, A, "skip");
  await sleep(5600);
  const fin = await roomAct(peng, A, "finish");
  log("room A finished:", fin?.ok ? "ok" : JSON.stringify(fin));
  // Penilaian: finalize the scores (bank right)
  const fz = await adm.post("/api/recruitment/score-finalize", { note: "Rig: nilai tes tulis difinalkan" });
  log("score-finalize", JSON.stringify(fz.j)?.slice(0, 160));
  const sc = (await adm.get(`/api/recruitment/scores?roomId=${A}`)).j;
  log("scores rows", sc?.rows?.length, JSON.stringify(sc?.rows?.[0])?.slice(0, 260));
  mark("recruitment_roomA", { A });

  /* ---- room B: a running written test, 12 seats, partial answers, strikes, one seat held ---- */
  const B = mustOk("room B", await adm.post("/api/recruitment/room-setup", { slotId: slotB.id, title: "Tes Tulis Gelombang 2", pengawas })).room.id;
  await peng.post("/api/recruitment/room-master", { id: B, act: "claim" });
  await roomAct(peng, B, "open");
  const tabsB = new Map();
  for (const n of seatsB) tabsB.set(n, await checkIn(n));
  await roomAct(peng, B, "start");
  for (const [i, n] of seatsB.entries()) {
    const share = [1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0][i];
    if (share > 0) await answerPart(adm, n, tabsB.get(n), { share, skill: 0.55 + 0.03 * i, submit: i < 2, keyCache });
  }
  // strikes: a few kinds, one still open ("Sedang keluar"), one candidate with several
  const t0 = Date.now();
  const strike = async (n, id, kinds, back) => (await candClient(n)).post("/api/recruitment/test-strike", { id, kinds, at: t0 - 90000, ...(back ? { back: t0 - 90000 + back } : {}) });
  await strike(seatsB[3], "sb-1", ["layar"], 14000);
  await strike(seatsB[3], "sb-2", ["tab"], 26000);
  await strike(seatsB[3], "sb-3", ["fokus"], 5000);
  await strike(seatsB[5], "sb-4", ["tempel"], 2000);
  await strike(seatsB[7], "sb-5", ["layar", "fokus"]); // never closed: still away
  await strike(seatsB[8], "sb-6", ["alat"], 31000);
  // one seat held by the Master
  const roomB = (await peng.get(`/api/recruitment/room?id=${B}`)).j;
  const heldSeat = roomB.seats?.find((x) => x.nim === seatsB[4] || x.candidate?.nim === seatsB[4]);
  const hold = await peng.post("/api/recruitment/room-hold", { id: B, seatId: heldSeat?.seatId ?? heldSeat?.id, hold: true });
  log("room-hold", JSON.stringify(hold.j)?.slice(0, 160), heldSeat ? "" : "(seat not found: " + JSON.stringify(roomB.seats?.[0])?.slice(0, 200) + ")");
  // keep the part running for hours of rig time: +30 min, four times
  for (let k = 0; k < 4; k++) await roomAct(peng, B, "time", { deltaMs: 30 * 60000 });
  mark("recruitment_roomB", { B });

  /* ---- Cutting: Berkas locked (everyone through), Tes Tulis proposed from the finalized scores with one on hold ---- */
  const pool = (await adm.get("/api/recruitment/candidates")).j.candidates;
  const r1 = await adm.post("/api/recruitment/propose", { stage: "berkas", items: pool.map((c) => ({ id: c.id, proposal: "lolos", note: null })) });
  log("cutting berkas propose", JSON.stringify(r1.j)?.slice(0, 120));
  const l1 = await adm.post("/api/recruitment/lock", { stage: "berkas" });
  log("cutting berkas lock", JSON.stringify(l1.j)?.slice(0, 120));
  const byNim = new Map(sc.rows.map((r) => [r.nim, r.total]));
  const ranked = pool.map((c) => ({ c, t: byNim.get(c.nim) ?? -1 })).sort((x, y) => y.t - x.t);
  const items = ranked.map(({ c, t }, i) => ({ id: c.id, proposal: t < 0 ? null : i < 5 ? "lolos" : i === 5 ? "tahan" : i < 7 ? "gagal" : "lolos", note: i === 5 ? "Skor batas, tunggu keputusan Ketua." : null }));
  const r2 = await adm.post("/api/recruitment/propose", { stage: "tes_tulis", items: items.filter((x) => x.proposal) });
  log("cutting tes_tulis propose", JSON.stringify(r2.j)?.slice(0, 160));

  /* ---- Tubes: jump forward (keeps the practice work), split into teams, topics drawn ---- */
  const lj = await adm.post("/api/recruitment/latihan-lompat", { stage: "tubes" });
  log("lompat tubes", lj.j?.ok ? "ok" : JSON.stringify(lj.j));
  const ta = await adm.post("/api/recruitment/tubes-team-auto", {});
  log("tubes-team-auto", JSON.stringify(ta.j)?.slice(0, 200));
  const tb = (await adm.get("/api/recruitment/tubes-board")).j;
  const teams = tb?.teams ?? [];
  log("tubes teams", teams.length, JSON.stringify(teams[0])?.slice(0, 300));
  let filed = 0;
  for (const [ti, tm] of teams.entries()) {
    const memNim = (tm.members ?? tm.anggota ?? [])[0]?.nim;
    if (!memNim) continue;
    const c = await candClient(memNim);
    const pdf = makePdf([[`Laporan Tubes tim ${tm.name ?? ti + 1}`, "Ringkasan: sistem pemantau suhu berbasis ESP32 (data contoh).", "Hasil: pembacaan stabil, error rata-rata 0.4 C."]]);
    const zip = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("rig fake zip body ".repeat(40))]);
    const put = async (part, name, buf) => {
      const t = await c.post("/api/recruitment/tubes-file-ticket", { part, name, size: buf.length, sha256: sha256(buf) });
      if (!t.j?.ok) { if (ti === 0) log("tubes ticket refused", part, JSON.stringify(t.j)); return false; }
      const pr = await fetch(t.j.url, { method: "PUT", body: buf });
      if (pr.status >= 300) { log("tubes PUT", part, pr.status); return false; }
      const sv = await c.post("/api/recruitment/tubes-file-save", { part, ticket: t.j.ticket ?? t.j.tiket });
      if (!sv.j?.ok && ti === 0) log("tubes save refused", part, JSON.stringify(sv.j));
      return !!sv.j?.ok;
    };
    if (ti < 6 && (await put("report", "laporan.pdf", pdf))) filed++;
    if (ti < 5 && (await put("code", "kode.zip", zip))) filed++;
    if (ti < 3) await c.post("/api/recruitment/tubes-file-save", { part: "demo", link: "https://example.invalid/demo-" + ti });
  }
  log("tubes files saved", filed);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* the remaining phases are appended below */
const PHASES = { practicum, profile, recruitment };

async function main() {
  const want = process.argv.slice(2).filter((a) => !a.startsWith("-"));
  const order = want.length ? want : Object.keys(PHASES);
  for (const p of order) {
    if (!PHASES[p]) throw new Error(`unknown phase ${p} (have: ${Object.keys(PHASES).join(", ")})`);
    if (marker()[p]) { log(`phase ${p}: already done (rig reset to start over)`); continue; }
    log(`phase ${p} ...`);
    const t = Date.now();
    await PHASES[p]();
    log(`phase ${p} done in ${Math.round((Date.now() - t) / 1000)} s`);
  }
  for (const c of _as.values()) await c.close();
  process.exit(0);
}
await main().catch((e) => { console.error("[seed-rich] FAILED:", e.message); process.exit(1); });
