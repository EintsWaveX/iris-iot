// Ringkasan, where the panel opens: the next step of this seat, what comes next, today, what waits, and the numbers per stage (phase 3l).
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-ringkas.mjs [scenario ...]
import { all, click, expect, fresh, n, rig, run, sql, start, txt, until, wide } from "./kit.mjs";
import { caasBaru, sebagai } from "./caas-kit.mjs";
import { aktifkan, jan, kunci, mulai as terimaMulai } from "./terima-kit.mjs";

const R = ".pan-ringkas", K = (x) => `${R} [data-kartu=${x}]`, H = `${K("kini")} h2`, WAS = "999000000027";
const URUT = ["berkas", "tes_tulis", "wawancara", "tubes", "mengajar"];
/** Where a CaAs is comes from the results they opened. */
const hasil = (siapa, stage, proposal = "lolos") => sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked,locked_at,reveal_at,opened_at) select id,'${stage}','${proposal}',true,'2026-10-26T12:00+07','2026-10-26T12:00+07','2026-10-26T13:00+07' from rec_candidate where edition_id=1 and ${siapa} on conflict (candidate_id,stage) do update set proposal=excluded.proposal`);
const jam = (t) => rig("clock", `2026-${t}:00+07:00`);
const kursi = (d) => { sql(`delete from rec_committee where edition_id=1 and asisten_nim='${WAS}'`); if (d) sql(`insert into rec_committee (edition_id,asisten_nim,division,seated_by) values (1,'${WAS}','${d}','uji')`); };
const hal = async (role = "admin", x = {}) => { const s = await start(role, "/recruitment/panel", { wait: `${K("kini")}:not([aria-busy])`, ...x }); return s; };
const langkah = async (p) => [await txt(p, H), await all(p, `${R} [data-nanti] button`)];
const bagian = (p) => new URL(p.url()).search;
/** n CaAs in this stage, the stages before it passed. */
const isi = async (n_, stage, status = "approved") => {
  const admin = await sebagai("admin"), k = [];
  for (let i = 0; i < n_; i++) k.push(await caasBaru(admin, String(101012300700 + i), { nama: `Calon ${"ABCDEFG"[i]}`, status }));
  for (const x of URUT.slice(0, URUT.indexOf(stage))) hasil("true", x); return k;
};

await run({
  /** The step, its progress, its button, and the ones after it. */
  async langkah() {
    fresh(); jam("12-09T10:00"); await isi(3, "wawancara"); const { p, close } = await hal();
    expect("proposals come first, then the lock", await until(async () => (await langkah(p)).flat(), ["Usulkan hasil Wawancara", "Kunci Cutting Wawancara"]), ["Usulkan hasil Wawancara", "Kunci Cutting Wawancara"]);
    expect("where, until when", await txt(p, `${K("kini")} [data-kapan]`), "Sekarang · Wawancara · sampai Kamis, 10 Desember 2026"); expect("how far", [await txt(p, `${K("kini")} [data-maju]`), await p.getAttribute(`${K("kini")} [role=progressbar]`, "aria-valuenow")], ["0 dari 3 CaAs sudah punya usulan", "0"]);
    expect("one h1, nothing beside the screen", [await n(p, "main h1"), await wide(p)], [1, 0]);
    await click(p, `${K("kini")} [data-buka]`); await until(() => bagian(p), "?bagian=wawancara&tab=cutting"); expect("the button opens that Cutting", bagian(p), "?bagian=wawancara&tab=cutting"); await p.goBack(); await p.waitForSelector(H);
    sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked) select id,'wawancara','lolos',false from rec_candidate where edition_id=1`); await p.reload(); expect("all proposed: only the lock is left", await until(async () => (await langkah(p)).flat(), ["Kunci Cutting Wawancara"]), ["Kunci Cutting Wawancara"]);
    sql("update rec_stage_result set locked=true, locked_at='2026-12-09T11:00+07', reveal_at='2026-12-11T12:00+07' where stage='wawancara'"); await p.reload(); expect("locked: the next stage", await until(() => txt(p, H), "Pastikan semua CaAs punya kelompok"), "Pastikan semua CaAs punya kelompok"); await close();
  },
  /** The Wakil and PDD see only what they may do. */
  async wakil() {
    fresh(); jam("12-09T10:00"); await isi(2, "wawancara"); kursi("wakil"); let s = await hal("asisten"); expect("no dead button for the Wakil", [await until(() => txt(s.p, H), "Belum ada tugas untukmu"), await n(s.p, `${K("kini")} [data-buka]`), await n(s.p, `${R} [data-nanti]`)], ["Belum ada tugas untukmu", 0, 0]); await s.close();
    kursi("pdd"); s = await hal("asisten"); expect("PDD proposes, never locks", (await langkah(s.p)).flat(), ["Usulkan hasil Wawancara"]); await s.close();
    kursi("acara"); jam("12-02T19:00"); s = await hal("asisten"); expect("Acara runs the evening", (await langkah(s.p))[0], "Jalankan malam Wawancara"); await s.close();
  },
  /** Final review 1 to 3: no step leads to a page that takes nothing from this person yet. */
  async tanpaJalanBuntu() {
    fresh(); jam("12-06T10:00"); await isi(2, "wawancara"); kursi("pdd"); let s = await hal("asisten"); expect("three days before the Cutting: nothing for PDD", [await until(() => txt(s.p, H), "Belum ada tugas untukmu"), await n(s.p, `${K("kini")} [data-buka]`)], ["Belum ada tugas untukmu", 0]); await s.close();
    kursi("wakil"); jam("10-28T10:00"); s = await hal("asisten"); expect("the Wakil is not sent to the seats", (await langkah(s.p)).flat().includes("Lengkapi kursi Panitia"), false); await s.close();
  },
  /** An Asisten with full rights and no seat reads the Ketua's steps; one without rights has no Ringkasan. */
  async tanpaKursi() {
    fresh(); jam("10-28T10:00"); let s = await hal(); expect("full rights: the seats first", [await until(() => txt(s.p, H), "Lengkapi kursi Panitia"), await txt(s.p, `${K("kini")} [data-maju]`)], ["Lengkapi kursi Panitia", "0 dari 6 divisi sudah terisi"]);
    await click(s.p, `${K("kini")} [data-buka]`); await until(() => bagian(s.p), "?bagian=panitia"); expect("opens Panitia", bagian(s.p), "?bagian=panitia"); await s.close();
    kursi(null); s = await start("asisten", "/recruitment/panel", { wait: ".pan-rel a[aria-current]" }); expect("nobody else", await n(s.p, R), 0); await s.close();
  },
  /** Today's events, Kehadiran while one runs, and the QR some days before. */
  async hariIni() {
    fresh(); jam("11-12T19:00"); let s = await hal(); const h = K("hari"); expect("what runs", [await txt(s.p, `${h} h2`), (await txt(s.p, `${h} li`)).includes("First Meet"), (await txt(s.p, `${h} li`)).includes("berjalan"), await wide(s.p)], ["Hari Ini", true, true, 0]);
    await click(s.p, `${h} .btn`, { hasText: "Kehadiran" }); await s.p.waitForSelector("dialog[open]"); expect("its attendance, here", (await txt(s.p, "dialog[open] h2")).includes("First Meet"), true); await s.p.keyboard.press("Escape"); await until(() => n(s.p, "dialog[open]"), 0); await s.close();
    jam("11-10T10:00"); s = await hal(); expect("ahead of time: the QR", [await s.p.getAttribute(`${h} a.btn`, "href"), (await txt(s.p, h)).includes("First Meet, Kamis, 12 November 2026")], ["/recruitment/qr", true]); await s.close();
    kursi("akademik"); s = await hal("asisten"); expect("not without the attendance right", await n(s.p, `${h} .btn`), 0); await s.close();
    jam("12-28T10:00"); s = await hal(); expect("nothing today: no card", await n(s.p, h), 0); await s.close();
  },
  /** What comes next, on the server's clock. */
  async tenggat() {
    fresh(); jam("10-28T10:00"); let s = await hal(); const b = K("berikut"); expect("registration's end", [await txt(s.p, `${b} h2`), await txt(s.p, `${b} [data-kapan]`)], ["Pendaftaran Tutup", "Senin, 2 November 2026, 23:59 WIB"]); expect("counted down", await txt(s.p, `${b} [role=timer]`), /^5 hari 13:59:\d\d$/); await s.close();
    jam("12-10T10:00"); s = await hal(); expect("the announcement, at noon", [await txt(s.p, `${b} h2`), await txt(s.p, `${b} [data-kapan]`), await txt(s.p, `${b} [data-kunci]`)], ["Pengumuman Wawancara", "Jumat, 11 Desember 2026, 12:00 WIB", "Hasilnya harus dikunci sebelum itu. Amplop terbuka sendiri."]); expect("noon tomorrow", await txt(s.p, `${b} [role=timer]`), /^1 hari 01:59:\d\d$/);
    await click(s.p, `${b} .btn`); await until(() => bagian(s.p), "?bagian=kalender"); expect("opens the Kalender", bagian(s.p), "?bagian=kalender"); await s.close();
    jan("07T10:00"); s = await hal(); expect("nothing left: no card", await n(s.p, b), 0); await s.close();
  },
  /** What waits beside the step itself. */
  async menunggu() {
    fresh(); jam("12-02T10:00"); const k = await isi(4, "berkas", "applied"); sql(`update rec_candidate set status='approved' where id=${k[3].id}`); hasil(`id=${k[3].id}`, "berkas"); hasil(`id=${k[3].id}`, "tes_tulis"); const { p, close } = await hal(); const w = K("tunggu"); await p.waitForSelector(w); expect("counted, each with its Abaikan", await all(p, `${w} button`), ["3 berkas belum diperiksa", "Abaikan", "1 CaAs belum diusulkan di Cutting Wawancara", "Abaikan"]);
    await click(p, `${w} button`, { hasText: "berkas" }); await until(() => bagian(p), "?bagian=kandidat"); expect("opens it", bagian(p), "?bagian=kandidat"); await close();
    sql("delete from rec_stage_result"); jam("11-09T10:00"); kursi("admin"); const s = await hal("asisten"); expect("not twice when it is the step", [await until(() => txt(s.p, H), "Periksa 3 berkas yang menunggu"), (await all(s.p, `${w} button`)).filter((x) => x.includes("berkas"))], ["Periksa 3 berkas yang menunggu", []]); await s.close();
  },
  /** The numbers per stage. */
  async corong() {
    fresh(); jam("12-09T10:00"); const k = await isi(4, "wawancara"); hasil(`id=${k[0].id}`, "tes_tulis", "gagal"); let s = await hal(); const c = `${R} [data-corong]`; await s.p.waitForSelector(`${c} li`);
    expect("who is still in", [await all(s.p, `${c} li b`), await s.p.$$eval(`${c} li`, (x) => x.map((e) => e.dataset.st))], [["4", "4", "4", "3", "3", "-", "-", "-"], ["sudah", "sudah", "sudah", "sudah", "kini", "nanti", "nanti", "nanti"]]); expect("and who left", (await all(s.p, `${c} li`))[3].includes("1 gugur"), true); await s.close();
    kursi("logistik"); const o = await sebagai("pencipta"), r = await o("rights-config"); r.config.peran.candidates = r.config.peran.candidates.filter((x) => x !== "logistik"); r.config.peran.documents = r.config.peran.documents.filter((x) => x !== "logistik"); r.config.peran.approve = r.config.peran.approve.filter((x) => x !== "logistik"); await o("rights-save", { ...r.config, at: r.at });
    s = await hal("asisten"); expect("not for who may not see the CaAs", await n(s.p, c), 0); await s.close();
  },
  /** While registration runs: the documents, the days, the target of the settings. */
  async pendaftaran() {
    fresh(); jam("10-28T10:00"); for (const [i, x] of ["ketua", "acara", "akademik", "logistik", "admin", "pdd"].entries()) sql(`insert into rec_committee (edition_id,asisten_nim,division,seated_by) values (1,'9990000000${11 + i}','${x}','uji')`);
    const k = await isi(4, "berkas", "applied"); sql(`update rec_candidate set status='revision' where id=${k[1].id}`); sql(`update rec_candidate set status='approved' where id=${k[2].id}`); sql(`update rec_candidate set status='approved' where id=${k[3].id}`); hasil(`id=${k[3].id}`, "berkas", "gagal"); sql(`update rec_candidate set applied_at='2026-10-27T18:30:00Z' where edition_id=1`);
    const o = await sebagai("pencipta"), d = (await o("settings")).settings.find((x) => x.key === "pendaftaran"); expect("target saved", (await o("setting-save", { key: "pendaftaran", value: { ...d.value, target: 40 }, at: d.at })).s, 200);
    const { p, close } = await hal(); expect("against the target", [await until(() => txt(p, H), "Pantau pendaftar yang masuk"), await txt(p, `${K("kini")} [data-maju]`)], ["Pantau pendaftar yang masuk", "4 pendaftar dari target 40"]); expect("until the extension ends", await txt(p, `${K("kini")} [data-kapan]`), "Sekarang · Pendaftaran · sampai Senin, 2 November 2026");
    expect("the documents, a cut CaAs apart", await all(p, `${R} [data-berkas] dd`), ["1", "1", "1", "1"]); expect("the days, in Bandung's time", [await txt(p, `${R} [data-perhari] h3`), await p.$$eval(`${R} [data-perhari] [data-n]`, (x) => x.map((e) => e.dataset.n).at(-1)), await txt(p, `${R} [data-perhari] .small`)], ["Pendaftar per Hari", "4", "4 pendaftar dalam 4 hari"]); await close();
  },
  /** Penerimaan's own steps, to the closed edition. */
  async penerimaan() {
    const { admin } = await terimaMulai(2); let s = await hal(); expect("confirm the list", await until(() => txt(s.p, H), "Tinjau dan konfirmasi daftar Penerimaan"), "Tinjau dan konfirmasi daftar Penerimaan"); expect("the announcement waits for it", await txt(s.p, `${K("berikut")} [data-kunci]`), /harus dikonfirmasi|sudah terkunci/); await s.close();
    expect("confirmed", (await kunci(admin)).s, 200); s = await hal(); expect("ready", await until(() => txt(s.p, H), "Daftar Penerimaan siap diumumkan"), "Daftar Penerimaan siap diumumkan"); await s.close();
    jan("06T12:05"); const o = await sebagai("admin"); s = await hal(); expect("accounts", await until(() => txt(s.p, H), "Aktifkan akun asisten baru"), "Aktifkan akun asisten baru"); await s.close();
    expect("made", (await aktifkan(o)).s, 200); s = await hal(); expect("close it", await until(() => txt(s.p, H), "Tutup edisi ini"), "Tutup edisi ini"); await s.close();
    expect("closed", (await o("pn-close", { confirm: true })).s, 200); s = await hal(); expect("and said", await until(() => txt(s.p, H), "Edisi ini sudah ditutup"), "Edisi ini sudah ditutup"); await s.close();
  },
  async ponsel() {
    fresh(); jam("12-09T10:00"); await isi(3, "wawancara"); const { p, close } = await hal("admin", { w: 390, h: 844 }); await p.waitForSelector(`${R} [data-corong] li`); expect("nothing beside the screen", await wide(p), 0);
    expect("targets", await p.$$eval(`${R} :is(button, a.btn)`, (x) => x.map((e) => [e.innerText.trim(), Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 44)), []); await close();
  },
});
