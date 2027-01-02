// The committee's test nights in the panel (phase 3i, part A): the list, preparing a room, practice, its setup.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-tes.mjs [scenario ...]
import { all, clean, click, clock, dlg, expect, fresh, n, run, sleep, sql, start, toast, txt, until, wide } from "./kit.mjs";
import { caasBaru, duduk, sebagai, slotBaru } from "./caas-kit.mjs";
import { bank, bankC, malamTes as malamKit, MASTER, masukKursi } from "./tes-kit.mjs";

const P = ".pan-uji", D = "dialog.dlg[open]", L = "/recruitment/panel?bagian=tes";
const buka = (q = "", x = {}, role = "admin") => start(role, L + q, { wait: P, ...x });
const malam = (p, teks) => p.locator(`${P} .pan-malam`, { hasText: teks }).first(), baris = (p, teks) => p.locator(`${P} .pan-baris > li`, { hasText: teks }).first();
const q = (p, k) => new URL(p.url()).searchParams.get(k), bilang = async (p, t) => (await toast(p, t)) === t, badge = (l) => l.locator(".badge").allInnerTexts();
/** The rich state on 1 December 20.05, with a slot of Tes Tulis tonight at `jam` hours from now. */
const kosongkan = () => sql("truncate rec_exam_room cascade; delete from rec_slot where stage='tes_tulis'");
/** An Asisten who also has a CaAs account, as Mode Latihan makes them. */
const caasAsisten = (nim) => sql(`insert into rec_candidate (edition_id,nim,biodata,current_stage) values (1,'${nim}','{}','tes_tulis')`);
const mulai = async (nSlot = 1) => { fresh(); clock("17:00"); kosongkan(); const admin = await sebagai("admin"), slot = Array.from({ length: nSlot }, (_, i) => slotBaru("tes_tulis", 2 - i, "null", 10)); return { admin, slot }; };
/** Without the seed's own rooms: only this one counts. */
const malamTes = async (k) => { const m = await malamKit(k); sql(`delete from rec_exam_seat where room_id<>${m.room}; delete from rec_exam_room where id<>${m.room}`); return m; };
const kode = (nim) => sql(`select kode from asisten where nim='${nim}'`), tekan = (p, k, di = D) => click(p, `${di} .pan-pilih button:has(b:text-is("${k}"))`);

await run({
  /** The list: every night once, tonight first, what each room is doing. */
  async malam() {
    const { admin, slot } = await mulai(2); const { p, close } = await buka();
    expect("every night of the test and its Susulan, and tonight's", await all(p, `${P} .pan-malam h3`), ["Selasa, 1 Desember 2026", "Selasa, 17 November 2026", "Rabu, 18 November 2026", "Kamis, 19 November 2026", "Jumat, 20 November 2026", "Ruang Latihan"]);
    expect("tonight is marked, so is the Susulan", [await badge(malam(p, "1 Desember").locator(".card__head")), await badge(malam(p, "20 November").locator(".card__head"))], [["Malam ini"], ["Susulan", "Lewat"]]);
    expect("a slot without a room", [await badge(baris(p, "P32")), await malam(p, "1 Desember").locator("button").allInnerTexts()], [["Belum disiapkan"], ["Siapkan Ruang", "Siapkan Ruang", "Siapkan Semua (2)"]]); expect("a night with nothing", /Belum ada ruang/.test(await malam(p, "17 November").innerText()), true); await close();
    const r = await admin("room-setup", { slotId: slot[0], pengawas: [MASTER] }); await admin("room-master", { id: r.room.id, act: "claim" }); await admin("room-act", { id: r.room.id, act: "open", seq: 1 }); const s = await buka();
    expect("an open room says so", await badge(baris(s.p, "P32")), ["Menunggu kandidat"]); expect("its line", /0 dari 0 masuk.*Master RKO|Master RKO.*0 dari 0 masuk/.test(clean(await baris(s.p, "P32").innerText())), true); expect("no sideways scroll", await wide(s.p), 0); await s.close();
  },
  /** A slot becomes a room, one or all of the night. */
  async siapkan() {
    await mulai(3); const { p, close } = await buka(); await baris(p, "P32").locator("button").click(); expect("prepared and opened", [await until(() => txt(p, `${P} .pan-ruang h3`), "P32"), await until(() => q(p, "ruang") !== null, true)], ["P32", true]); expect("on Persiapan", await txt(p, `${P} .pan-bagi [aria-pressed=true]`), "Persiapan");
    await click(p, `${P} .pan-ruang .btn`, { hasText: "Semua Malam" }); expect("back on the list", [q(p, "ruang"), await until(() => malam(p, "1 Desember").locator("button").allInnerTexts(), ["Siapkan Ruang", "Siapkan Ruang", "Buka", "Siapkan Semua (2)"])], [null, ["Siapkan Ruang", "Siapkan Ruang", "Buka", "Siapkan Semua (2)"]]);
    await click(p, `${P} .btn`, { hasText: "Siapkan Semua (2)" }); expect("all of the night, still on the list", [await bilang(p, "2 ruang disiapkan."), sql("select count(*) from rec_exam_room"), q(p, "ruang")], [true, "3", null]); await close();
  },
  /** A practice room and who joins it. */
  async latihan() {
    await mulai(0); caasAsisten("999000000027"); const { p, close } = await buka(); await click(p, `${P} .btn`, { hasText: "Buat Ruang Latihan" }); const k = kode("999000000027"), l = kode("999000000002");
    await p.fill(`${D} input[type=search]`, k); expect("found by code", await n(p, `${D} .pan-pilih b:text-is("${k}")`), 1); await tekan(p, k); await p.fill(`${D} input[type=search]`, l); await tekan(p, l); await p.fill(`${D} input[type=search]`, ""); expect("two picked", await txt(p, `${D} .pan-pilih__n`), "2 dipilih"); await dlg(p, "Buat Ruang");
    expect("one has no CaAs account: said", await bilang(p, "1 orang belum punya akun CaAs di edisi ini, jadi tidak dapat kursi."), true); expect("the room is open, with one seat", [await until(() => txt(p, `${P} .pan-ruang h3`), "Ruang Latihan 1"), sql("select count(*) from rec_exam_seat where rehearsal")], ["Ruang Latihan 1", "1"]); expect("no Penilaian for a practice room", await all(p, `${P} .pan-bagi button`), ["Persiapan", "Konsol"]);
    await click(p, `${P} .pan-ruang .btn`, { hasText: "Semua Malam" }); expect("listed apart", await badge(malam(p, "Ruang Latihan")), ["Disiapkan"]); await close();
  },
  async hapus() {
    const m = await malamTes(1); await masukKursi(m.caas[0]); await m.aksi("start"); await m.caas[0].ke("test"); sql(`insert into rec_answer (seat_id,question_id,part,value,rev) select ${m.caas[0].seat},id,'logika','{"pick":"a"}'::jsonb,1 from rec_question limit 1`);
    const { p, close } = await buka(`&ruang=${m.room}`); await click(p, `${P} button[aria-label="Hapus ruang"]`); expect("asks, and says what goes", [await txt(p, `${D} h2`), /1 kursi/.test(await txt(p, D))], ["Hapus P30?", true]); await dlg(p, "Hapus Ruang"); expect("answers are not thrown away", [await bilang(p, "Ruang ini sudah menyimpan jawaban kandidat, jadi tidak bisa dihapus."), sql("select count(*) from rec_exam_room")], [true, "1"]);
    sql("delete from rec_answer"); await click(p, `${P} button[aria-label="Hapus ruang"]`); await dlg(p, "Hapus Ruang"); expect("gone, and back on the list", [await bilang(p, "Ruang dihapus."), await until(() => q(p, "ruang"), null), sql("select count(*) from rec_exam_room")], [true, null, "0"]); await close();
  },
  /** The address opens the right place; a room that is gone says so. */
  async alamat() {
    const m = await malamTes(1); await masukKursi(m.caas[0]); const { p, close } = await buka(`&ruang=${m.room}`); expect("an open room: the console", await txt(p, `${P} .pan-bagi [aria-pressed=true]`), "Konsol"); await click(p, `${P} .pan-bagi button`, { hasText: "Persiapan" }); expect("kept in the address", q(p, "b"), "persiapan");
    await p.goBack(); expect("Back is the console again", await until(() => txt(p, `${P} .pan-bagi [aria-pressed=true]`), "Konsol"), "Konsol"); await p.goto(new URL(`${L}&ruang=${m.room}&b=atur`, p.url()).href); expect("an old link to the setup", await until(() => txt(p, `${D} h2`), "Atur Ruang"), "Atur Ruang");
    await m.aksi("start"); sql(`update rec_exam_room set state = state || '{"stage":"finished","finishedAt":1}' where id=${m.room}`); await p.goto(new URL(`${L}&ruang=${m.room}&b=nilai`, p.url()).href); expect("an old link to the scores: the console leads there", await until(() => txt(p, `${P} .pan-bagi [aria-pressed=true]`), "Konsol"), "Konsol"); await p.goto(new URL(`${L}&ruang=999`, p.url()).href);
    expect("a room that is not there", await until(() => txt(p, `${P} :is(.sv, .errview) h2`), "Ruang ini tidak ada"), "Ruang ini tidak ada"); await click(p, `${P} .btn`, { hasText: "Semua Malam" }); expect("a way back", await until(() => n(p, `${P} .pan-malam`).then((x) => x > 0), true), true); await close();
  },
  /** A proctor without the right: their room, nothing to set up. */
  async tanpahak() {
    const { admin, slot } = await mulai(1); await admin("room-setup", { slotId: slot[0], pengawas: [MASTER, "999000000027"] }); const { p, close } = await buka("", {}, "asisten"); expect("only tonight's room", [await all(p, `${P} .pan-malam h3`), await all(p, `${P} button`)], [["Selasa, 1 Desember 2026"], ["Buka"]]);
    await click(p, `${P} .btn`, { hasText: "Buka" }); await until(() => txt(p, `${P} .pan-ruang h3`), "P32"); expect("the preparation, to read", [await n(p, `${P} .pan-siaga .pan-baris > li`), await n(p, `${P} button[aria-label="Hapus ruang"]`), await p.locator(`${P} .btn`, { hasText: /Atur|Plotting|Bank/ }).count()], [5, 0, 0]); await close();
  },
  /** Persiapan: each line is true, and leads to where it is put right. */
  async persiapan() {
    const { admin, slot } = await mulai(1); const c = await caasBaru(admin, "101012300300", { nama: "Rani Contoh" }); duduk(c.id, slot[0], "tes_tulis"); const r = (await admin("room-setup", { slotId: slot[0] })).room.id; const { p, close } = await buka(`&ruang=${r}`); const st = async (t) => (await badge(p.locator(`${P} .pan-siaga li`, { hasText: t }).first()))[0];
    expect("nothing but the slot is ready", [await st("Slot dan Ruang"), await st("Soal"), await st("Pengawas"), await st("C Judge")], ["Siap", "Belum", "Belum", "Belum"]); expect("said beside it", await txt(p, `${P} .pan-siaga h4`), "3 hal belum siap"); expect("the time", [await txt(p, `${P} .pan-waktu + p, ${P} .pan-waktu ~ .small`), await n(p, `${P} .pan-waktu i`)], ["105 dari 120 menit terpakai", 4]);
    expect("check-in, as the server does it", /0 dari 1 sudah masuk\. Kandidat bisa masuk setelah Master membuka ruang\./.test(await txt(p, `${P} .pan-siaga`)), true); bank(); bankC(); await p.reload(); await until(() => st("Soal"), "Siap"); expect("the questions are there now", await st("Soal"), "Siap"); await admin("room-setup", { id: r, slotId: slot[0], pengawas: [MASTER] }); expect("a proctor set by a colleague shows, live", await until(() => st("Pengawas"), "Siap"), "Siap");
    await click(p, `${P} .pan-siaga .btn`, { hasText: "Buka Plotting" }); expect("to Plotting", q(p, "bagian"), "plotting"); await p.goBack(); await until(() => n(p, `${P} .pan-siaga`), 1); await click(p, `${P} .btn--primary`, { hasText: "Buka Konsol" }); expect("and on to the console", await until(() => txt(p, `${P} .pan-bagi [aria-pressed=true]`), "Konsol"), "Konsol"); await close();
  },
  /** The judge: asked now, its details, and how many programs at once. */
  async judge() {
    const { admin, slot } = await mulai(1); const r = (await admin("room-setup", { slotId: slot[0] })).room.id; const { p, close } = await buka(`&ruang=${r}`); await click(p, `${P} .btn`, { hasText: "Cek Judge" }); expect("what the server heard", await until(() => p.locator(`${P} .pan-siaga [role=status]`).first().innerText().then((x) => /^Judge (belum pernah menjawab|tidak menjawab|menjawab)/.test(x), () => false), true), true);
    await click(p, `${P} summary`, { hasText: "Rincian Judge" }); expect("its numbers", await all(p, `${P} .pan-siaga dt`), ["Komputer", "Antrean", "Rata-rata", "Batas program", "Program bersamaan"]); await click(p, `${P} .pan-siaga dd .btn`, { hasText: "Ubah" }); const w = Number(await txt(p, `${D} .stepper b`)); await click(p, `${D} .stepper button[aria-label="Tambah"]`); await dlg(p, "Simpan");
    expect("saved", [await bilang(p, `Judge menjalankan paling banyak ${w + 1} program bersamaan.`), sql("select config->'livecode'->>'workers' from rec_exam_config where edition_id=1")], [true, String(w + 1)]);
    await click(p, `${P} .pan-siaga dd .btn`, { hasText: "Ubah" }); const cfg = (await admin("exam-config")).config; await admin("exam-config-save", { config: { ...cfg, budgetMin: 130 } }); await click(p, `${D} .stepper button[aria-label="Tambah"]`); await dlg(p, "Simpan"); await until(() => n(p, D), 0); expect("a colleague's other change stays", sql("select (config->>'budgetMin')||' '||(config->'livecode'->>'workers') from rec_exam_config where edition_id=1"), `130 ${w + 2}`); await close();
    const l = (await admin("room-setup", { rehearsal: true, title: "Latihan Contoh", pengawas: ["999000000027"] })).room.id, s = await buka(`&ruang=${l}&b=persiapan`, {}, "asisten"); const hal = s.p.locator(`${P} .pan-siaga li`, { hasText: "C Judge" }).first();
    expect("a practice proctor, who may not read the queue, gets an answer too", await until(() => hal.innerText().then((x) => /PC Lab (belum menjawab|menjawab)/.test(x)), true), true); await s.close();
  },
  /** One place for the name and the proctors; a colleague's change is not written over. */
  async atur() {
    const { admin, slot } = await mulai(1); const r = (await admin("room-setup", { slotId: slot[0], pengawas: [MASTER] })).room.id, LAIN = "999000000002"; const { p, close } = await buka(`&ruang=${r}`); const pilih = async (nim) => { await p.fill(`${D} input[type=search]`, kode(nim)); await tekan(p, kode(nim)); await p.fill(`${D} input[type=search]`, ""); }, kini = () => sql(`select string_agg(asisten_nim,',' order by asisten_nim) from rec_slot_examiner where slot_id=${slot[0]} and role='pengawas'`);
    await click(p, `${P} .btn`, { hasText: "Atur Ruang" }); expect("who watches now", [await txt(p, `${D} .pan-pilih__n`), await p.$$eval(`${D} .pan-pilih button[aria-pressed=true]`, (x) => x.length)], ["1 dipilih", 1]); await p.fill(`${D} input >> nth=0`, "Lab IRIS"); await pilih("999000000027"); await admin("room-setup", { id: r, slotId: slot[0], pengawas: [MASTER, LAIN] }); await dlg(p, "Simpan");
    expect("a colleague changed them meanwhile: told", await until(() => txt(p, `${D} .fld__error, ${D} [role=alert]`), "Pengawasnya baru saja diubah orang lain. Daftar ini sudah yang terbaru; pilih lagi lalu simpan."), "Pengawasnya baru saja diubah orang lain. Daftar ini sudah yang terbaru; pilih lagi lalu simpan."); expect("theirs is shown, my name is still typed", [await txt(p, `${D} .pan-pilih__n`), await p.inputValue(`${D} input >> nth=0`), kini()], ["2 dipilih", "Lab IRIS", `${MASTER},${LAIN}`]);
    await pilih("999000000027"); await dlg(p, "Simpan"); expect("saved on top of it", [await bilang(p, "Ruang disimpan."), kini(), sql(`select title from rec_exam_room where id=${r}`)], [true, `${MASTER},${LAIN},999000000027`, "Lab IRIS"]); await click(p, `${P} .btn`, { hasText: "Atur Ruang" }); await p.fill(`${D} input >> nth=0`, "Salah"); await p.keyboard.press("Escape"); await sleep(300); expect("leaving asks", await n(p, `${D} >> text=Perubahannya belum disimpan.`), 1); await close();
  },
  /** A proctor who left the lab is still on the list, so they can be taken off. */
  async pergi() {
    const { admin, slot } = await mulai(1); const LAIN = "999000000002", r = (await admin("room-setup", { slotId: slot[0], pengawas: [MASTER, LAIN] })).room.id; sql(`update asisten set status='nonaktif' where nim='${LAIN}'`); const { p, close } = await buka(`&ruang=${r}`); await click(p, `${P} .btn`, { hasText: "Atur Ruang" });
    expect("both can be seen", await p.$$eval(`${D} .pan-pilih button[aria-pressed=true]`, (x) => x.length), 2); await tekan(p, kode(LAIN)); await dlg(p, "Simpan"); expect("and the one who left taken off", [await bilang(p, "Ruang disimpan."), sql(`select string_agg(asisten_nim,',') from rec_slot_examiner where slot_id=${slot[0]} and role='pengawas'`)], [true, MASTER]); await close();
  },
  /** The session ends while something is typed: the room and the dialog stay. */
  async sesi() {
    const { admin, slot } = await mulai(1); const r = (await admin("room-setup", { slotId: slot[0], pengawas: [MASTER] })).room.id; const { p, close } = await buka(`&ruang=${r}`); await click(p, `${P} .btn`, { hasText: "Atur Ruang" }); await p.fill(`${D} input >> nth=0`, "Lab IRIS");
    await p.context().clearCookies(); await admin("room-setup", { id: r, slotId: slot[0], title: "Lain" }); await sleep(12_000); expect("what was typed is still there", await p.inputValue(`${D} input >> nth=0`).catch(() => null), "Lab IRIS"); await close();
  },
  /** Who joins a practice room, later on. */
  async ikut() {
    const { admin } = await mulai(0); caasAsisten("999000000027"); const r = (await admin("room-setup", { rehearsal: true, title: "Latihan Contoh" })).room.id; const { p, close } = await buka(`&ruang=${r}`); const kursi = () => sql(`select count(*) from rec_exam_seat where room_id=${r}`), G = `${D} .pan-grup:has-text("Peserta")`;
    const ubah = async () => { await click(p, `${P} .btn`, { hasText: "Atur Ruang" }); await p.fill(`${G} input[type=search]`, kode("999000000027")); await tekan(p, kode("999000000027"), G); await dlg(p, "Simpan"); await until(() => n(p, D), 0); }; await ubah(); expect("joined", await until(kursi, "1"), "1"); await sleep(600); await ubah(); expect("and left", await until(kursi, "0"), "0"); await close();
  },
  async kecil() {
    const m = await malamTes(1); await masukKursi(m.caas[0]); sql(`update rec_exam_room set title='Laboratorium Komputer Gedung Tokong Nanas Lantai Enam' where id=${m.room}`); for (const u of ["", `&ruang=${m.room}&b=persiapan`]) { const s = await buka(u, { w: 360, h: 780 }); expect(`360 px ${u || "list"}`, await wide(s.p), 0); await s.close(); }
  },
});
