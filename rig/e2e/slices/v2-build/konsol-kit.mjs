// The Konsol suites' shared class and helpers (konsol-room.mjs, konsol-side.mjs): importing it writes the mockup's class for demo
// session 19 (answers, telemetry, attendance) at 10:07, minute 47. It needs `restore rich` and `session 2 2026-12-01` once.
import { execSync, execFileSync } from "node:child_process";
import { open, closeBrowser, BASE, INSTANCE } from "../../lib.mjs";

export const failures = [];
export const expect = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures.push(name);
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : ` want ${JSON.stringify(want)}`}`);
};
export const rig = (...a) => execFileSync("../../rig/rig", ["-i", String(INSTANCE), ...a], { encoding: "utf8" });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- The mockup's class on Modul 1's blanks (C1 to C6, P1 to P6), 10:07, minute 47
export const S = 19;
export const SOAL = ["central", "peripheral"].flatMap((f) => [1, 2, 3, 4, 5, 6].map((n) => `m1.modul1_ble_${f}.${n}`));
export const LABEL = SOAL.map((s) => `${s.includes("central") ? "C" : "P"}${s.at(-1)}`);
export const ok = (n) => Array(n).fill("ok");
export const CELLS = { 1: [...ok(9), 3], 2: [...ok(5), 1, ...ok(3), 4], 3: ok(12), 4: [...ok(4), 2], 5: ok(2) };
export const NIM = { 1: "999100000061", 2: "999100000065", 3: "999100000069", 4: "999100000073", 5: "999100000077" };
export const at = (hms) => `2026-12-01 ${hms}+07`;
export const answers = Object.entries(CELLS).flatMap(([g, cs]) => cs.map((c, i) =>
  `(${S},${g},'${SOAL[i]}','${c === "ok" ? "isi_benar" : `salah_${g}`}','${NIM[g]}','${at(`09:4${i % 10}:00`)}',${c === "ok"},${c === "ok" ? 1 : c},${c === "ok" ? 0 : c})`));
export const sent = [[1, 180, "10:06:58"], [2, 210, "09:59:41"], [3, 210, "10:06:59"]].map(([g, ms, t]) => `(${S},1,${g},1,'a','a',${ms},'${at(t)}')`);
rig("psql", "-q", "-v", "ON_ERROR_STOP=1", "-c", `
  delete from jawaban where sesi_id=${S}; delete from telemetri_log where sesi_id=${S};
  insert into jawaban (sesi_id,kelompok_id,soal_kode,isi,diubah_oleh,diubah_pada,benar,percobaan,salah) values ${answers.join(",")};
  insert into telemetri_log (sesi_id,modul,kelompok_nomor,seq,tx,rx,delay_ms,dicatat_pada) values ${sent.join(",")};
  update percobaan_masuk set berhasil=false where pada>='${at("09:20:00")}' and nim in ('999100000063','999100000075');
  update hadir_mengajar set hadir_pada=case when nim='999000000025' then null else timestamptz '${at("09:21:00")}' end where sesi_id=${S};
  insert into hadir_mengajar (kunci,tanggal,jadwal_id,sesi_id,nim,diharapkan,hadir_pada) select 'j:7:2026-12-01','2026-12-01',7,${S},n,true,timestamptz '${at("09:21:00")}'
    from unnest(array['999000000021','999000000022','999000000023','999000000024']) n where not exists (select 1 from hadir_mengajar h where h.kunci='j:7:2026-12-01' and h.nim=n);`);
execSync(`../../rig/rig -i ${INSTANCE} clock 2026-12-01T03:07:00.000Z`, { stdio: "ignore" });

export const errors = []; // page errors, of every page a suite opens
export const start = async (role, o, before) => {
  const s = await open(role, o);
  s.page.setDefaultTimeout(5000);
  // the browser says this when a reload meets a page transition; nothing in the page failed
  s.page.on("pageerror", (e) => e.message.startsWith("Transition was skipped") || errors.push(e.message));
  await before?.(s.page);
  await s.page.goto(`${BASE}/session${o.hash ?? ""}`, { waitUntil: "domcontentloaded" });
  await s.page.waitForSelector(o.wait ?? ".v2 .desk", { timeout: 9000 }).catch(() => {});
  await sleep(1500);
  // a routed request still on its way when the page closes would end the run
  return { ...s, close: async () => { await s.page.unrouteAll({ behavior: "ignoreErrors" }); await s.close(); } };
};
export const txt = (p, sel) => p.$eval(sel, (e) => e.innerText.replace(/\s+/g, " ").trim()).catch(() => null);
export const all = (p, sel) => p.$$eval(sel, (x) => x.filter((e) => e.getClientRects().length).map((e) => e.innerText.replace(/\s+/g, " ").trim()));
export const n = async (p, sel) => (await all(p, sel)).length;
export const mode = (p) => p.$eval(".v2 .side", (e) => e.dataset.mode).catch(() => null);
export const pressed = (p) => p.$$eval('.desk__open[aria-pressed="true"]', (x) => x.map((e) => e.dataset.g));
export const click = async (p, sel, opt) => { await p.locator(sel, opt).first().click({ timeout: 4000 }).catch((e) => failures.push(`click ${sel}: ${e.message.split("\n")[0]}`)); await sleep(350); };
export const lens = (p, name) => click(p, ".lensbar [role=tab]", { hasText: name });
export const desk = (p, g) => click(p, `.desk__open[data-g="${g}"]`);
export const wide = (p) => p.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));
export const says = (p) => p.$$eval(".desk", (x) => x.map((d) => [d.querySelector(".say").innerText.trim(), d.dataset.tone ?? ""]));

/** Closes the browser, prints what failed and ends the run. */
export async function done() {
  expect("no page errors", errors, []);
  await closeBrowser();
  console.log(failures.length ? `\n${failures.length} FAILED:\n- ${failures.join("\n- ")}` : "\nall ok");
  process.exit(failures.length ? 1 : 0);
}
