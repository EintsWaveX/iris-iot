// The Master's console and the seat sheet of a test evening (phase 3i, part B).
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-konsol.mjs [scenario ...]
import { all, clean, click, dlg, expect, n, rig, run, sleep, sql, start, toast, txt, until, wide } from "./kit.mjs";
import { caasBaru, duduk, sebagai } from "./caas-kit.mjs";
import { malamNilai } from "./nilai-kit.mjs";
import { bankC, keUndian, malamTes as malamKit, MASTER, masukKursi } from "./tes-kit.mjs";

const P = ".pan-konsol", J = ".pan-jam", D = "dialog.dlg[open]", TEMAN = "999000000027";
const buka = (m, x = {}, role = "admin") => start(role, `/recruitment/panel?bagian=tes&ruang=${m.room}&b=konsol`, { wait: P, ...x });
const pukul = (t) => rig("clock", new Date(`2026-12-01T${t}+07:00`).toISOString());
const st = (m, q) => sql(`select ${q} from rec_exam_room where id=${m.room}`), tahap = (m) => st(m, "state->>'stage'"), tombol = async (p) => (await all(p, `${J} button`)).filter(Boolean);
const bilang = async (p, t) => (await toast(p, t)) === t;
/** One room, `k` CaAs of whom all signed in; the proctors are the Master and WAS. */
const siap = async (k = 1, masuk = k) => {
  const m = await malamKit(k); sql(`delete from rec_exam_seat where room_id<>${m.room}; delete from rec_exam_room where id<>${m.room}`); bankC();
  await m.admin("room-setup", { id: m.room, slotId: Number(st(m, "slot_id")), pengawas: [MASTER, TEMAN] }); for (const [i, c] of m.caas.slice(0, masuk).entries()) await masukKursi(c, `tab-kit0${i}`); return { ...m, c: m.caas[0] };
};
/** 39 more CaAs with long names, plotted and not here. */
const penuh = (slot) => sql(`update rec_slot set capacity=60 where id=${slot}; with x as (insert into rec_candidate (edition_id,nim,biodata,current_stage) select 1,'1010129'||lpad(i::text,5,'0'),jsonb_build_object('nama','Contoh Bernama Panjang Sekali Nomor '||i),'tes_tulis' from generate_series(1,39) i returning id) insert into rec_slot_assignment (slot_id,candidate_id,stage,via) select ${slot},id,'tes_tulis','auto' from x`);
const berjalan = async (k = 1) => { const m = await siap(k); await m.aksi("start"); for (const c of m.caas) await c.ke("test"); return m; };
/** Holds the button with this text for `ms`. */
const pegang = async (p, teks, ms, di = J) => { const b = p.locator(`${di} button`, { hasText: teks }).first(); await b.scrollIntoViewIfNeeded(); const k = await b.boundingBox(); await p.mouse.move(k.x + k.width / 2, k.y + k.height / 2); await p.mouse.down(); await sleep(ms); await p.mouse.up(); await p.mouse.move(2, 2); };
const sisa = async (p) => { const [m, s] = (await txt(p, `${J} .pan-jam__sisa`)).split(":").slice(-2).map(Number); return m * 60 + s; };
const LOG = "PU dan Dasar IoT", KRS = ".pan-krs", AKT = ".pan-akt li", LB = ".pan-lembar";
/** Without the relay nobody knows who is connected; the seats here have no page, so with it they are all "Terputus". */
const tanpaRelay = { before: (p) => p.route("**/room-ticket*", (r) => r.abort()) };
const kini = async (m) => (await m.admin(`room?id=${m.room}`)).now;
let urut = 0;
/** `k` violations of one seat, 40 seconds ago; `keluar`: the last one is still out. */
const langgar = async (m, c, k, { part = "logika", keluar } = {}) => { const t = (await kini(m)) / 1000; for (let i = 0; i < k; i++) sql(`insert into rec_strike (client_id,seat_id,room_id,part,kinds,at,back_at) values ('konsol-${++urut}',${c.seat},${m.room},'${part}','{tab}',to_timestamp(${t - 40 + i}),${keluar && i === k - 1 ? "null" : `to_timestamp(${t - 20 + i})`})`); };
/** The lab PC's judge answers, for the rest of the evening. */
const pcLab = () => sql(`insert into server (nama,kode,info_sistem,kondisi_pada) values ('PC Contoh','PC1','{"judge":true}','2026-12-03')`);
const beku = () => sql(`insert into rec_score_freeze (edition_id,stage,by,scores,stats) values (1,'tes_tulis','${MASTER}','[]','{}')`);
const petak = (p, nama) => p.locator(KRS, { hasText: nama }).first(), chip = (p, teks, di = P) => p.locator(`${di} .chipbtn`, { hasText: teks }).first();
const pilihKursi = async (p, nama, tab) => { await petak(p, nama).click(); await until(async () => ((await txt(p, `${LB} h4`)) ?? "").includes(nama), true); if (tab) await click(p, `${LB} [role=tab]`, { hasText: tab }); };
const extra = (m, c) => Number(st(m, `state->'runs'->'logika'->'extra'->>'${c.seat}'`) || 0);

await run({
  /** Every state of the room shows the buttons that work in it, and each does what it says. */
  async kendali() {
    const m = await siap(1); sql(`update rec_exam_room set state = state || '{"stage":"setup"}' where id=${m.room}`); const { p, close } = await buka(m);
    expect("not open yet", await tombol(p), ["Tahan untuk Buka Ruang", "Lepas Master"]); await pegang(p, "Buka Ruang", 1000); expect("opened", await until(() => tahap(m), "prep"), "prep");
    expect("before the first part", await until(() => tombol(p), [`Tahan untuk Mulai ${LOG}`, "Selesai Lebih Awal", "Lepas Master"]), [`Tahan untuk Mulai ${LOG}`, "Selesai Lebih Awal", "Lepas Master"]); await pegang(p, "Mulai", 1000); expect("started", await until(() => st(m, "state->>'cur'"), "logika"), "logika");
    const jalan = ["Tahan untuk Jeda", "Ubah Waktu", "Tahan untuk Lewati", "Lepas Master"]; expect("while it runs", await until(() => tombol(p), jalan), jalan); expect("what runs, and the clock", [/PU dan Dasar IoT berjalan/.test(await txt(p, J)), (await sisa(p)) > 800], [true, true]);
    await pegang(p, "Jeda", 800); const jeda = ["Tahan untuk Lanjutkan", "Ubah Waktu", "Tahan untuk Lewati", "Lepas Master"]; expect("paused", await until(() => tombol(p), jeda), jeda); const beku = await sisa(p); await sleep(1500); expect("the clock stands still", await sisa(p), beku);
    await click(p, `${J} button`, { hasText: "Ubah Waktu" }); await click(p, `${D} .chipbtn`, { hasText: "+30" }); await click(p, `${D} .chipbtn`, { hasText: "+30" }); expect("the new time is shown first", (await txt(p, `${D} [data-baru]`)).includes(`${String(Math.floor((beku + 60) / 60)).padStart(2, "0")}:${String((beku + 60) % 60).padStart(2, "0")}`), true); await dlg(p, "Simpan"); expect("a minute more", await until(() => sisa(p), beku + 60), beku + 60);
    await click(p, `${J} button`, { hasText: "Ubah Waktu" }); await p.fill(`${D} input[type=number]`, "45"); await click(p, `${D} button`, { hasText: "Kurangi" }); await dlg(p, "Simpan"); expect("my own number off", await until(() => sisa(p), beku + 15), beku + 15);
    await pegang(p, "Lanjutkan", 800); await until(() => tombol(p), jalan); await pegang(p, "Lewati", 1200); const ruang = ["Tahan untuk Mulai FITB", "Buka Ulang", "Selesai Lebih Awal", "Lepas Master"]; expect("skipped: between two parts", await until(() => tombol(p), ruang, 12_000), ruang);
    await click(p, `${J} button`, { hasText: "Buka Ulang" }); await click(p, `${D} .chipbtn`, { hasText: "+2 menit" }); await dlg(p, "Buka Ulang"); expect("the part runs again, two minutes longer", [await until(() => tombol(p), jalan), sql(`select params->>'addMs' from rec_exam_log where act='reopen'`)], [jalan, "120000"]);
    await pegang(p, "Lewati", 1200); await until(() => tombol(p), ruang, 12_000); await click(p, `${J} button`, { hasText: "Selesai Lebih Awal" }); expect("needs a reason", await p.locator(`${D} .btn--hold`).isDisabled(), true); await p.fill(`${D} textarea`, "Listrik padam"); await pegang(p, "Tahan untuk Selesai", 1800, D); expect("finished, with the reason", [await until(() => tahap(m), "finished"), sql(`select params->>'reason' from rec_exam_log where act='finish'`)], ["finished", "Listrik padam"]); await close();
  },
  /** A hold lives through the redraw of every second; a tap does nothing; a next step that is blocked says why. */
  async pegang() {
    const m = await berjalan(1); const { p, close } = await buka(m); await pegang(p, "Jeda", 250); await sleep(700); expect("a tap", st(m, "state->'runs'->'logika'->>'state'"), "running"); const seq = Number(st(m, "state->>'seq'"));
    await p.locator(`${J} button`, { hasText: "Lewati" }).focus(); await p.keyboard.down("Space"); for (let i = 0; i < 3; i++) { await sleep(450); await m.admin("room-note", { id: m.room, candidateId: m.c.id, text: `Contoh ${i}` }); } await p.keyboard.up("Space"); expect("held by the keyboard through a reload: once", await until(() => Number(st(m, "state->>'seq'")), seq + 1), seq + 1);
    sql("update rec_question set status='draft' where part='fitb'"); await p.reload(); await until(() => p.locator(`${J} button`, { hasText: "Mulai FITB" }).count(), 1, 12_000); expect("no questions: blocked, and why", [await p.locator(`${J} button`, { hasText: "Mulai FITB" }).isDisabled(), /Soal belum cukup/.test(await txt(p, J))], [true, true]); await close();
  },
  /** One holds the buttons; asking, giving, letting go, and taking over from a console that went silent. */
  async master() {
    const m = await siap(1); const a = await buka(m), b = await buka(m, {}, "asisten"); expect("the proctor has no room buttons", await tombol(b.p), ["Minta Jadi Master"]); await click(b.p, `${J} button`, { hasText: "Minta" }); expect("asked", await bilang(b.p, "Permintaan terkirim ke Master."), true);
    await until(() => a.p.locator(".gbanner", { hasText: "minta jadi Master" }).count(), 1); await click(a.p, ".gbanner button", { hasText: "Serahkan" }); expect("handed over", [await until(() => st(m, "state->'master'->>'nim'"), TEMAN), await until(() => n(b.p, `${J} .btn--hold`).then((x) => x > 0), true)], [TEMAN, true]);
    await click(b.p, `${J} button`, { hasText: "Lepas Master" }); expect("nobody holds it", await until(() => a.p.locator(".gbanner", { hasText: "belum punya Master" }).count(), 1), 1); await click(a.p, ".gbanner button", { hasText: "Jadi Master" }); expect("taken", await until(() => st(m, "state->'master'->>'nim'"), MASTER), MASTER); await a.close();
    sql(`update rec_exam_room set master_seen_at = master_seen_at - interval '5 minutes' where id=${m.room}`); await b.p.reload(); await until(() => b.p.locator(".gbanner", { hasText: "Master tidak aktif" }).count(), 1); await click(b.p, ".gbanner button", { hasText: "Ambil Alih" }); await dlg(b.p, "Ambil Alih"); expect("taken over", await until(() => st(m, "state->'master'->>'nim'"), TEMAN), TEMAN); await b.close();
  },
  /** Somebody of the committee who does not watch this room: to read. */
  async penonton() {
    const m = await berjalan(1); await m.admin("room-setup", { id: m.room, slotId: Number(st(m, "slot_id")), pengawas: [TEMAN] }); sql(`update rec_exam_room set state = jsonb_set(state,'{master}','{"nim":"${TEMAN}","since":1}'), master_seen_at=now()+interval '10 years' where id=${m.room}`); const { p, close } = await buka(m);
    expect("no buttons, and why", [await tombol(p), /tidak diplot sebagai pengawas/.test(await txt(p, J))], [[], true]); expect("the clock runs for them too", (await sisa(p)) > 0, true); await close();
  },
  /** The seats: what is not normal stands out, one row of filters, and "Terputus" only when the relay really knows. */
  async kursi() {
    const m = await siap(3, 2); const [a, b, c] = m.caas; await c.ke("test-checkin", { step: "fullscreen", tab: "tab-kit09", info: { rttMs: 1, offsetMs: 0, chromium: true } }); const x = await buka(m, tanpaRelay), { p } = x;
    expect("before the start: in, or which steps are missing", await all(p, `${KRS} .pan-krs__st`), ["Sudah masuk", "Sudah masuk", "Belum: sambungan, nama"]); expect("only filters that would show something", await all(p, `${P} .pan-kursi .chipbtn`), ["Semua 3", "Belum Masuk 1"]);
    await m.aksi("start"); for (const s of [a, b]) await s.ke("test"); await langgar(m, a, 1); await langgar(m, b, 4, { keluar: true }); await p.reload(); await until(() => n(p, KRS), 3);
    expect("the filters now", await until(() => all(p, `${P} .pan-kursi .chipbtn`), ["Semua 3", "Perlu Perhatian 1", "Sedang Keluar 1", "Perlu Keputusan 1", "Ada Kejadian 2", "Belum Masuk 1"]), ["Semua 3", "Perlu Perhatian 1", "Sedang Keluar 1", "Perlu Keputusan 1", "Ada Kejadian 2", "Belum Masuk 1"]);
    expect("each in words", [await petak(p, "Rani").locator(".pan-krs__st").innerText(), /^Sedang keluar \d/.test(await petak(p, "Tono").locator(".pan-krs__st").innerText()), await petak(p, "Sari").locator(".pan-krs__st").innerText()], ["Mengerjakan", true, "Belum: sambungan, nama"]);
    await m.tahan(a.seat, true); await m.aksi("seat-time", { seatId: a.seat, deltaMs: 180_000 }); await p.reload(); await until(() => n(p, KRS), 3); expect("held, and more time", [/Ditahan/.test(await petak(p, "Rani").innerText()), /\+3 menit/.test(await petak(p, "Rani").innerText())], [true, true]);
    await chip(p, "Perlu Perhatian").click(); expect("the worst first", (await all(p, `${KRS} b`)).map((t) => t.split(" ")[0]), ["Tono", "Rani"]); await m.tahan(a.seat, false); await chip(p, "Ditahan").click().catch(() => {}); await chip(p, "Semua").click(); expect("all again, in seat order", (await all(p, `${KRS} b`)).map((t) => t.split(" ")[0]), ["Rani", "Tono", "Sari"]); await x.close();
    const y = await buka(m); expect("the relay knows: not connected", await until(() => petak(y.p, "Rani").locator(".pan-krs__st").innerText(), "Terputus", 12_000), "Terputus"); await y.close();
  },
  /** A call for an Asisten is seen on every console, and answered once. */
  async panggil() {
    const m = await berjalan(1); const a = await buka(m), b = await buka(m, {}, "asisten"); await m.c.ke("test-help", {}); const B = ".gbanner"; const ada = (p) => p.locator(B, { hasText: "Rani Contoh memanggil" }).count();
    expect("both see it", [await until(() => ada(a.p), 1), await until(() => ada(b.p), 1)], [1, 1]); await click(a.p, `${B} button`, { hasText: "Lihat Kursi" }); expect("the seat opens", await until(async () => /Rani/.test((await txt(a.p, `${LB} h4`)) ?? ""), true), true);
    await click(b.p, `${B} button`, { hasText: "Aku Datang" }); expect("gone on both", [await until(() => ada(b.p), 0), await until(() => ada(a.p), 0)], [0, 0]); expect("one answer in the activity", (await all(b.p, AKT)).filter((t) => /mendatangi Rani/.test(t)).length, 1); await a.close(); await b.close();
  },
  /** The activity: every line names its own part and person, once; the new ones are marked. */
  async aktivitas() {
    const m = await berjalan(1), { c } = m; const { p, close } = await buka(m); await m.tahan(c.seat, true); await m.tahan(c.seat, false); await langgar(m, c, 1); await m.admin("room-penalty", { id: m.room, seatId: c.seat, part: "logika", state: "applied", pct: 10 }); await m.admin("room-strike", { id: m.room, seatId: c.seat, strikeId: `konsol-${urut}`, excuse: true, reason: "Laptop mati" });
    await m.aksi("skip"); await sleep(5400); await m.aksi("start"); await until(async () => (await all(p, AKT)).some((t) => /memulai FITB/.test(t)), true, 12_000); const t = await all(p, AKT), kali = (r) => t.filter((x) => r.test(x)).length;
    expect("once each", [/memulai PU dan Dasar IoT/, /memulai FITB/, /menahan Rani/, /melepas Rani/, /memotong .*Rani.* 10%/, /memaafkan .*Rani/].map(kali), [1, 1, 1, 1, 1, 1]); expect("no code words", t.some((x) => /tahan |potongan$|seat-time|undefined|null/.test(x)), false);
    expect("the new ones are marked", (await n(p, `${AKT}[data-baru]`)) > 0, true); await click(p, ".pan-akt button", { hasText: "Tandai Dibaca" }); expect("read", await until(() => n(p, `${AKT}[data-baru]`), 0), 0);
    for (let i = 0; i < 9; i++) await m.admin("room-warn", { id: m.room, seatId: c.seat, text: `Contoh ${i}` }); await until(() => n(p, `${AKT}[data-baru]`), 9, 12_000); expect("ten on a page", await n(p, AKT), 10); const satu = (await all(p, AKT))[0]; await click(p, ".pan-akt .pager button[aria-label*=erikut]"); expect("and the older ones on the next", [(await n(p, AKT)) > 0, (await all(p, AKT))[0] !== satu], [true, true]); await close();
  },
  /** The sheet: message, hold and release with the time given back, more time. */
  async lembar() {
    const m = await berjalan(2), { c } = m; const { p, close } = await buka(m); expect("nothing chosen: the activity", [await n(p, LB), await n(p, ".pan-akt")], [0, 1]); await pilihKursi(p, "Rani"); expect("its sheet beside the seats", [await n(p, LB), await n(p, "dialog.drawer[open]"), await petak(p, "Rani").getAttribute("aria-pressed")], [1, 0, "true"]);
    await chip(p, "layar penuh", LB).click(); expect("a ready message is put in the box, not sent", [await p.inputValue(`${LB} textarea`), sql("select count(*) from rec_seat_warning")], ["Tolong tetap di layar penuh.", "0"]); await pilihKursi(p, "Tono"); expect("another seat has its own box", await p.inputValue(`${LB} textarea`), ""); await pilihKursi(p, "Rani"); expect("and mine waited", await p.inputValue(`${LB} textarea`), "Tolong tetap di layar penuh.");
    await click(p, `${LB} button`, { hasText: /^Kirim$/ }); expect("sent, unread", [await bilang(p, "Pesan terkirim."), await until(async () => /Tolong tetap di layar penuh\..*belum dibaca|belum dibaca.*Tolong tetap/s.test(await txt(p, `${LB} .pan-pesan`)), true)], [true, true]);
    await chip(p, "+5 menit", LB).click(); await click(p, `${LB} button`, { hasText: "Beri +5 Menit" }); expect("five minutes for this seat", [await bilang(p, "Rani mendapat 5 menit lagi."), await until(() => extra(m, c), 300_000), extra(m, m.caas[1])], [true, 300_000, 0]);
    await click(p, `${LB} button`, { hasText: "Tahan Kursi" }); await until(() => n(p, `${LB} button:has-text("Lepas Kursi")`), 1); expect("held", sql(`select held_at is not null from rec_exam_seat where id=${c.seat}`), "t"); await sleep(1200); await click(p, `${LB} button`, { hasText: "Lepas Kursi" }); expect("released, a minute given back", [await bilang(p, "Kursi dilepas, +1 menit dikembalikan."), await until(() => extra(m, c), 360_000)], [true, 360_000]);
    await click(p, `${LB} button[aria-label=Tutup]`); expect("closed: the activity again", [await until(() => n(p, LB), 0), await n(p, ".pan-akt")], [0, 1]); await close();
  },
  /** A cut is decided on the suggestion that was seen; a violation can be forgiven and counted again. */
  async langgar() {
    const m = await berjalan(1), { c } = m; await langgar(m, c, 4); const { p, close } = await buka(m), D1 = () => sql(`select state||' '||pct||' '||coalesce(note,'') from rec_seat_penalty where seat_id=${c.seat}`), V = ".pan-vio";
    await pilihKursi(p, "Rani"); expect("the tab says how many wait", await txt(p, `${LB} [role=tab]:nth-child(2)`), "Pelanggaran 1"); await click(p, `${LB} [role=tab]`, { hasText: "Pelanggaran" }); expect("the part, its points, the suggestion", await txt(p, V).then((x) => [/PU dan Dasar IoT/, /4 poin/, /Disarankan potong 10%/].map((r) => r.test(x))), [true, true, true]);
    await click(p, `${V} button`, { hasText: "Terapkan 10%" }); expect("applied", [await until(D1, "applied 10"), await until(async () => /Dipotong 10%/.test(await txt(p, V)), true), await until(() => txt(p, `${LB} [role=tab]:nth-child(2)`), "Pelanggaran")], ["applied 10", true, "Pelanggaran"]);
    await langgar(m, c, 2); await m.admin("room-note", { id: m.room, candidateId: c.id, text: "Contoh" }); expect("two more: asks again, and says why", await until(async () => /Terapkan 20%/.test(await txt(p, V)) && /saat sarannya 10%/.test(await txt(p, V)), true), true);
    await click(p, `${V} button`, { hasText: "Ubah Persen" }); await click(p, `${D} .stepper button[aria-label=Kurangi]`); await p.fill(`${D} input`, "Koneksi putus"); await dlg(p, "Simpan Keputusan"); expect("my own number", await until(D1, "applied 5 Koneksi putus"), "applied 5 Koneksi putus"); await click(p, `${V} button`, { hasText: "Bebaskan" }); expect("waived", await until(D1, "waived 0"), "waived 0"); await click(p, `${V} button`, { hasText: "Belum Diputuskan" }); expect("undecided again", await until(D1, ""), "");
    const maaf = () => sql(`select count(*) from rec_strike where excused_at is not null`); await p.locator(".pan-langgar li button", { hasText: "Maafkan" }).first().click(); expect("a reason is needed", await p.locator(`${D} .btn--primary`).isDisabled(), true); await p.fill(`${D} input`, "Laptop mati"); await dlg(p, "Maafkan"); expect("forgiven, a point less", [await until(maaf, "1"), await until(async () => /5 poin/.test(await txt(p, V)), true)], ["1", true]);
    await p.locator(".pan-langgar li button", { hasText: "Hitung Lagi" }).first().click(); expect("counted again", [await until(maaf, "0"), await until(async () => /6 poin/.test(await txt(p, V)), true)], ["0", true]); await close();
    const w = await buka(m, {}, "asisten"); await pilihKursi(w.p, "Rani", "Pelanggaran"); expect("without the right: to read", [await w.p.locator(`${V} button`).count(), /hanya diputuskan Akademik dan Ketua/.test(await txt(w.p, V))], [0, true]); await w.close();
  },
  /** Notes save themselves, stay through a reload of the room, and show what a colleague wrote. */
  async catatan() {
    const m = await berjalan(2), { c } = m; const teman = await sebagai("asisten"); await teman("room-note", { id: m.room, candidateId: c.id, text: "Sering bertanya soal waktu." }); const { p, close } = await buka(m), K = `${LB} textarea`, punyaku = () => sql(`select coalesce(max(text),'') from rec_seat_note where author_nim='${MASTER}' and candidate_id=${c.id}`);
    await pilihKursi(p, "Rani", "Catatan"); expect("a colleague's note", /Sering bertanya soal waktu\./.test(await txt(p, LB)), true); await p.fill(K, "Tenang, cepat."); await m.admin("room-warn", { id: m.room, seatId: c.seat, text: "Contoh" }); await sleep(1500); expect("still there after the room reloads", await p.inputValue(K), "Tenang, cepat.");
    await pilihKursi(p, "Tono"); expect("another seat: it was saved", [await until(punyaku, "Tenang, cepat."), await until(() => p.inputValue(K), "")], ["Tenang, cepat.", ""]); await pilihKursi(p, "Rani"); expect("and is there again", await until(() => p.inputValue(K), "Tenang, cepat."), "Tenang, cepat.");
    await p.route("**/room-note*", (r) => r.abort()); await p.fill(K, "Berubah."); await petak(p, "Tono").click(); await sleep(900); expect("it could not be saved: we stay, and it is still written", [/Rani/.test(await txt(p, `${LB} h4`)), await p.inputValue(K)], [true, "Berubah."]); await p.unroute("**/room-note*"); await petak(p, "Tono").click(); expect("now it goes", [await until(punyaku, "Berubah."), await until(async () => /Tono/.test(await txt(p, `${LB} h4`)), true)], ["Berubah.", true]); await close();
  },
  /** Signing in by hand, and taking it back. */
  async masuk() {
    const m = await siap(1); const { p, close } = await buka(m), ada = () => sql(`select coalesce(max(via||' '||coalesce(reason,'')),'') from rec_attendance where candidate_id=${m.c.id}`); await pilihKursi(p, "Rani"); if (st(m, "slot_id is null") === "t" || (await m.admin(`room?id=${m.room}`)).room.eventId === null) { expect("no event, no sign in", await p.locator(`${LB} button`, { hasText: "Sign In Manual" }).count(), 0); sql(`update rec_slot set event_id=(select id from rec_event where edition_id=1 and stage='tes_tulis' and kind<>'pick' order by starts_at desc limit 1) where id=${st(m, "slot_id")}`); await p.reload(); await pilihKursi(p, "Rani"); }
    await p.fill(`${LB} .pan-masuk input`, "HP mati"); await click(p, `${LB} button`, { hasText: "Sign In Manual" }); expect("signed in", [await until(ada, "manual HP mati"), await until(async () => /Sudah sign in/.test(await txt(p, LB)), true)], ["manual HP mati", true]); await click(p, `${LB} .pan-masuk button`, { hasText: "Batalkan" }); expect("taken back", await until(ada, ""), ""); await m.admin("attend-manual", { id: m.c.id, event: (await m.admin(`room?id=${m.room}`)).room.eventId, reason: "HP mati" }); const w = await buka(m, {}, "asisten"); await pilihKursi(w.p, "Rani"); const isi = await txt(w.p, `${LB} .pan-masuk`); expect("a proctor reads a colleague's mark, by name, without a button that is refused", [/Sudah sign in/.test(isi), isi.includes(MASTER), await w.p.locator(`${LB} .pan-masuk button`).count()], [true, false, 0]); await w.close(); await close();
  },
  /** Another hand for one seat, with a reason and a question first. */
  async undi() {
    const m = await siap(1); keUndian(m.room); const { p, close } = await buka(m); await pilihKursi(p, "Rani"); const U = `${LB} .pan-lipat`; await click(p, `${U} summary`); expect("a reason first", await p.locator(`${U} button`, { hasText: "Undi Ulang" }).isDisabled(), true); await chip(p, "terlalu mirip", U).click(); await click(p, `${U} button`, { hasText: /^Undi Ulang$/ }); await dlg(p, "Undi Ulang"); expect("dealt again", [await bilang(p, "Diundi ulang."), await until(() => sql("select params->>'reason' from rec_exam_log where act='reroll'"), "topik_terlalu_mirip")], [true, "topik_terlalu_mirip"]); await close();
  },
  /** The committee's own reasons replace the built-in ones, and the log keeps the words. */
  async alasan() {
    const m = await siap(1); keUndian(m.room); const { p, close } = await buka(m), D = "dialog[open]"; await click(p, 'button[aria-label="Atur Konsol"]'); await p.fill(`${D} label:has-text("Alasan undi ulang") textarea, ${D} .fld:has-text("Alasan undi ulang") textarea`, "Soal tertukar\nLayar mati"); await click(p, `${D} button`, { hasText: "Simpan" });
    expect("stored", await until(() => sql("select nilai->'alasan'->>1 from pengaturan where kunci like '%konsol'"), "Layar mati"), "Layar mati"); await pilihKursi(p, "Rani"); const U = `${LB} .pan-lipat`; await click(p, `${U} summary`); expect("only these are offered", await until(() => p.locator(`${U} .chipbtn`).allInnerTexts(), ["Soal tertukar", "Layar mati"]), ["Soal tertukar", "Layar mati"]);
    await chip(p, "Soal tertukar", U).click(); await click(p, `${U} button`, { hasText: /^Undi Ulang$/ }); await dlg(p, "Undi Ulang"); expect("the log keeps the words", await until(() => sql("select params->>'reason' from rec_exam_log where act='reroll'"), "Soal tertukar"), "Soal tertukar"); await close();
  },
  /** After Finalkan the server refuses, and the page says so in words. */
  async beku() {
    const m = await berjalan(1), { c } = m; await langgar(m, c, 4); beku(); const { p, close } = await buka(m); await pilihKursi(p, "Rani", "Pelanggaran"); await click(p, ".pan-vio button", { hasText: "Terapkan 10%" }); expect("a cut", await bilang(p, "Nilai Tes Tulis sudah difinalkan. Buka kembali dulu di Penilaian."), true); expect("nothing written", sql("select count(*) from rec_seat_penalty"), "0"); await close();
  },
  /** After the end: the figures, then the same seats and sheets, so a cut can still be decided. */
  async usai() {
    const m = await siap(3, 2); const [a] = m.caas; await m.aksi("start"); for (const c of m.caas.slice(0, 2)) await c.ke("test"); await langgar(m, a, 4); await m.aksi("skip"); await sleep(5400); await m.aksi("finish", { early: true, reason: "Contoh" }); const { p, close } = await buka(m);
    expect("the figures", [await all(p, ".pan-usai .figs dt"), (await all(p, ".pan-usai .figs dd")).slice(0, 3)], [["Hadir", "Tidak hadir", "Kejadian", "Sisa waktu rata-rata"], ["2", "1", "4"]]); expect("each part that ran", [await n(p, ".pan-usai .tbl tbody tr"), /PU dan Dasar IoT/.test(await txt(p, ".pan-usai .tbl"))], [1, true]); expect("no clock, no Master buttons", await n(p, J), 0);
    expect("the seats in words", await all(p, `${KRS} .pan-krs__st`), ["Mengikuti tes", "Mengikuti tes", "Tidak hadir"]); await pilihKursi(p, "Rani", "Pelanggaran"); await click(p, ".pan-vio button", { hasText: "Terapkan 10%" }); expect("a cut is still decided", await until(() => sql("select state||' '||pct from rec_seat_penalty"), "applied 10"), "applied 10");
    await click(p, `${LB} [role=tab]`, { hasText: "Kursi" }); expect("no message, hold or time any more", await p.locator(`${LB} button`, { hasText: /Kirim|Tahan|Beri/ }).count(), 0); await click(p, ".pan-usai button", { hasText: "Buka Penilaian" }); expect("on to the scores", await until(() => new URL(p.url()).searchParams.get("tab"), "nilai"), "nilai"); await close();
  },
  /** The quick choices are the committee's own. */
  async atur() {
    const m = await berjalan(1); const { p, close } = await buka(m); await click(p, `${P} button[aria-label="Atur Konsol"]`); expect("what is built in", [await p.locator(`${D} input`).nth(0).inputValue(), await p.locator(`${D} input`).nth(1).inputValue(), await p.locator(`${D} input`).nth(2).inputValue()], ["1, 3, 5, 10", "1, 2, 5", "10, 30"]);
    await p.locator(`${D} input`).nth(0).fill("4, 99"); await dlg(p, "Simpan"); expect("nonsense: said, and still open", [/1 sampai 30/.test(await txt(p, `${D} .fld__error`)), await n(p, D)], [true, 1]); await p.locator(`${D} input`).nth(0).fill("4 2"); await p.fill(`${D} textarea`, "Tenang ya.\n\nWaktunya masih cukup."); await dlg(p, "Simpan"); await until(() => n(p, D), 0);
    await pilihKursi(p, "Rani"); expect("the chips of this seat", await until(() => all(p, `${LB} .chipbtn`), ["Tenang ya.", "Waktunya masih cukup.", "+2 menit", "+4 menit"]), ["Tenang ya.", "Waktunya masih cukup.", "+2 menit", "+4 menit"]); await click(p, `${P} button[aria-label="Atur Konsol"]`); await click(p, `${D} button`, { hasText: "Kembalikan Bawaan" }); await dlg(p, "Simpan"); expect("and back", await until(() => all(p, `${LB} .chipbtn`).then((x) => x.length), 7), 7); await close();
    const b = await buka(m, {}, "asisten"); expect("a proctor has no such button", await n(b.p, `${P} button[aria-label="Atur Konsol"]`), 0); await b.close();
  },
  /** On the phone the sheet is a drawer over the seats. */
  async kecil() {
    const m = await berjalan(2), { c } = m; const { p, close } = await buka(m, { w: 390, h: 844 }); expect("no sideways scroll, the clock readable", [await wide(p), (await sisa(p)) > 0, await n(p, ".pan-akt")], [0, true, 1]); await petak(p, "Rani").click(); await until(() => n(p, "dialog.drawer[open]"), 1); const L2 = "dialog.drawer[open]";
    expect("the whole sheet", [await txt(p, `${L2} h2`), await all(p, `${L2} [role=tab]`)], ["Rani Contoh", ["Kursi", "Pelanggaran", "Catatan"]]); await click(p, `${L2} [role=tab]`, { hasText: "Catatan" }); await p.fill(`${L2} textarea`, "Dari HP."); await p.keyboard.press("Escape"); expect("closed only once the note is kept", [await until(() => n(p, L2), 0), sql("select text from rec_seat_note")], [0, "Dari HP."]);
    await p.setViewportSize({ width: 1920, height: 1080 }); await pilihKursi(p, "Rani", "Catatan"); await p.fill(`${LB} textarea`, "Berubah lebar."); await p.setViewportSize({ width: 1200, height: 800 }); expect("from column to drawer with what was typed", await until(() => p.inputValue(`${L2} textarea`).catch(() => ""), "Berubah lebar."), "Berubah lebar."); await close();
  },
  /** The clock of one seat: extra time after the room's time is over is still working. */
  async sisaKursi() {
    const m = await berjalan(2), [a] = m.caas; await m.aksi("seat-time", { seatId: a.seat, deltaMs: 300_000 }); sql(`update rec_exam_room set state = jsonb_set(state,'{runs,logika,durMs}','1000') where id=${m.room}`); const { p, close } = await buka(m, tanpaRelay);
    expect("the room's time is over, hers is not", [await petak(p, "Rani").locator(".pan-krs__st").innerText(), await petak(p, "Tono").locator(".pan-krs__st").innerText(), /1 mengerjakan/.test(await txt(p, ".pan-kursi__atas"))], ["Mengerjakan", "Menunggu", true]); await close();
  },
  /** A percentage is sent with the suggestion the dialog was opened on; a refusal keeps what was typed. */
  async putusan() {
    const m = await berjalan(1), { c } = m; await langgar(m, c, 4); const { p, close } = await buka(m); await pilihKursi(p, "Rani", "Pelanggaran"); await click(p, ".pan-vio button", { hasText: "Ubah Persen" });
    await langgar(m, c, 2); await m.admin("room-note", { id: m.room, candidateId: c.id, text: "Contoh" }); await until(async () => /potong 20%/.test(await txt(p, ".pan-vio")), true); await p.route("**/room-penalty*", (r) => r.fulfill({ status: 409, contentType: "application/json", body: '{"ok":false,"kode":"versi_lama"}' })); await p.fill(`${D} input`, "Koneksi putus"); await dlg(p, "Simpan Keputusan"); await sleep(600); expect("refused: the note is still there", await p.inputValue(`${D} input`).catch(() => null), "Koneksi putus");
    await p.unroute("**/room-penalty*"); await dlg(p, "Simpan Keputusan"); expect("decided on 10, and 20 still asks", [await until(() => sql("select pct||' '||saran from rec_seat_penalty"), "10 10"), await until(async () => /saat sarannya 10%/.test(await txt(p, ".pan-vio")), true)], ["10 10", true]); await close();
  },
  /** The Master's dialogs: a refusal keeps the reason, and a dialog whose moment is over does not come back. */
  async dialog() {
    const m = await siap(1); const { p, close } = await buka(m); await click(p, `${J} button`, { hasText: "Selesai Lebih Awal" }); await p.fill(`${D} textarea`, "Listrik padam"); await p.route("**/room-act*", (r) => r.fulfill({ status: 409, contentType: "application/json", body: '{"ok":false,"kode":"versi_lama"}' })); await pegang(p, "Tahan untuk Selesai", 1800, D); await sleep(600); expect("refused: the reason is still there", await p.inputValue(`${D} textarea`).catch(() => null), "Listrik padam"); await p.unroute("**/room-act*"); await click(p, `${D} .dlg__left`);
    await m.aksi("start"); await until(() => p.locator(`${J} button`, { hasText: "Ubah Waktu" }).count(), 1); await click(p, `${J} button`, { hasText: "Ubah Waktu" }); await m.aksi("skip"); expect("its part ended: gone", await until(() => n(p, D), 0, 9000), 0); await sleep(5400); await m.aksi("start"); await until(() => p.locator(`${J} button`, { hasText: "Ubah Waktu" }).count(), 1); expect("and it stays gone in the next part", await n(p, D), 0); await close();
  },
  /** A slow line: one press, one message, and what is typed meanwhile stays. */
  async lambat() {
    const m = await berjalan(1); const { p, close } = await buka(m); await pilihKursi(p, "Rani"); await p.route("**/room-warn*", async (r) => { await sleep(1500); await r.continue(); }); const T = `${LB} textarea`, K = p.locator(`${LB} button`, { hasText: /^Kirim$/ }); await p.fill(T, "Contoh satu"); await K.click(); await sleep(200); expect("on its way: not again", await K.isDisabled(), true); await p.fill(T, "Contoh dua");
    expect("one message, and the next one is still in the box", [await until(() => sql("select string_agg(text,'|') from rec_seat_warning"), "Contoh satu"), await bilang(p, "Pesan terkirim."), await p.inputValue(T)], ["Contoh satu", true, "Contoh dua"]); await close();
  },
  /** What was written for a seat outlives the console and the last load of the room. */
  async simpanan() {
    const m = await berjalan(2), punyaku = () => sql(`select coalesce(max(text),'') from rec_seat_note where author_nim='${MASTER}'`); const { p, close } = await buka(m), K = `${LB} textarea`, tab = (t) => click(p, ".pan-bagi button", { hasText: t }); await pilihKursi(p, "Rani", "Catatan"); await p.route("**/room-note*", (r) => r.abort()); await p.fill(K, "Belum terkirim."); await tab("Persiapan"); await until(() => n(p, P), 0); await tab("Konsol"); await until(() => n(p, P), 1); await pilihKursi(p, "Rani", "Catatan"); expect("not saved, but not gone", await p.inputValue(K), "Belum terkirim.");
    await p.unroute("**/room-note*"); await p.locator(K).focus(); await p.locator(K).blur(); expect("and saved when it can be", await until(punyaku, "Belum terkirim."), "Belum terkirim.");
    const RUANG = (u) => /\/room\?/.test(u.toString()); await p.route(RUANG, (r) => r.abort()); await p.fill(K, "Baru."); await pilihKursi(p, "Tono"); await pilihKursi(p, "Rani"); expect("the room was not read again: still the new text", [punyaku(), await p.inputValue(K)], ["Baru.", "Baru."]); await p.unroute(RUANG); await close();
  },
  /** The Master stays the Master on another part of the page, and hears a call there; a call follows the scrolling. */
  async jauh() {
    const m = await berjalan(2), dilihat = () => st(m, "extract(epoch from master_seen_at)::int"); sql(`update rec_exam_room set master_seen_at = master_seen_at - interval '5 minutes' where id=${m.room}`); const lama = dilihat(); const { p, close } = await buka(m); await click(p, ".pan-bagi button", { hasText: "Persiapan" }); sql(`update rec_exam_room set master_seen_at = to_timestamp(${lama}) where id=${m.room}`); expect("still says it is alive", await until(() => dilihat() !== lama, true, 24_000), true);
    await m.c.ke("test-help", {}); const B = ".gbanner"; expect("the call is heard here", await until(() => p.locator(B, { hasText: "Rani Contoh memanggil" }).count(), 1), 1); await click(p, `${B} button`, { hasText: "Lihat Kursi" }); expect("and leads to the seat", await until(async () => /Rani/.test((await txt(p, `${LB} h4`)) ?? ""), true), true);
    penuh(st(m, "slot_id")); await p.reload(); await until(() => n(p, KRS), 41); await p.setViewportSize({ width: 1440, height: 700 }); await p.mouse.move(400, 300); await p.mouse.wheel(0, 900); await sleep(500); expect("scrolled down: the call and the clock are still on the screen", [await p.evaluate(() => scrollY > 100), ...(await Promise.all([p.locator(B, { hasText: "memanggil" }), p.locator(J)].map(async (l) => { const b = await l.boundingBox(); return b.y >= 0 && b.y + 20 < 700; })))], [true, true, true]);
    await p.setViewportSize({ width: 1920, height: 1080 }); await pilihKursi(p, "Rani"); await click(p, `${LB} button[aria-label=Tutup]`); expect("closed: back on the seat", await p.evaluate(() => document.activeElement?.querySelector("b")?.textContent), "Rani Contoh"); await close();
  },
  /** A page that crashed is not "still away" for ever. */
  async takKembali() {
    const m = await berjalan(1); await langgar(m, m.c, 1, { keluar: true }); const { p, close } = await buka(m, tanpaRelay); await pilihKursi(p, "Rani", "Pelanggaran"); expect("out now", /masih keluar/i.test(await txt(p, ".pan-langgar")), true); await m.aksi("skip"); await sleep(5600); await p.reload(); await until(() => n(p, KRS), 1); expect("the part is over: the activity", (await all(p, AKT)).some((t) => /masih keluar/i.test(t)), false); await pilihKursi(p, "Rani", "Pelanggaran"); expect("and the sheet", [/masih keluar/i.test(await txt(p, ".pan-langgar")), /tidak tercatat kembali/.test(await txt(p, ".pan-langgar"))], [false, true]); await close();
  },
  /** Live Coding as the judge sees it: what waits, what each seat got, what was never sent. */
  async judge() {
    const m = await malamNilai(6, { live: "jalan" }), JG = ".pan-judge", [, , o] = m.orang; pcLab(); sql(`insert into rec_c_draft (seat_id,problem_id,code,rev,tab,at) values (${m.orang[4].seat},${m.c[1]},'int main(void){return 7;}',1,'t',now())`); const { p, close } = await start("admin", `/recruitment/panel?bagian=tes&ruang=${m.rooms[0]}&b=nilai`, { wait: P });
    expect("an old address opens the console; the part is called Judge", [await n(p, P), await all(p, ".pan-bagi button")], [1, ["Persiapan", "Konsol", "Judge"]]); await click(p, ".pan-bagi button", { hasText: "Judge" }); await until(() => n(p, JG), 1); const baris = (nama) => p.locator(`${JG} tbody tr`, { hasText: nama }).innerText();
    expect("the judge, and what waits", [/Judge siap/.test(await txt(p, JG)), /1 menunggu/.test(await txt(p, JG))], [true, true]); expect("a seat's tests and points", [/7\/10/.test(await baris("Dewi") + await baris("Eka")), /menunggu judge/.test(await baris(o.nama)), /1 kode belum dikirim/.test(await baris("Eka")), /belum dapat soal/.test(await baris("Rani"))], [true, true, true, true]); expect("nothing to close while it runs", await p.locator(`${JG} button`, { hasText: "Tutup Antrean" }).count(), 0);
    sql(`update rec_c_submission set status='selesai', passed=10, total=10, finished_at=now() where status='antre'`); await m.aksi("time", { deltaMs: 60_000 }); expect("judged: it shows by itself", await until(async () => /10\/10/.test(await baris(o.nama)), true, 8000), true); await close();
    sql(`delete from rec_slot_examiner where asisten_nim='${TEMAN}'; insert into rec_committee (edition_id,asisten_nim,division,is_koor,seated_by) values (1,'${TEMAN}','logistik',false,'${MASTER}')`); const w = await start("asisten", `/recruitment/panel?bagian=tes&ruang=${m.rooms[0]}&b=judge`, { wait: ".pan-uji" }); expect("somebody who does not judge here has no such part", await all(w.p, ".pan-bagi button"), ["Persiapan", "Konsol"]); await w.close();
  },
  /** The judge is gone: said at once, the queue closed after the end, and judged again when it is back. */
  async judgeMati() {
    const m = await malamNilai(6), JG = ".pan-judge", gagal = () => sql("select count(*) from rec_c_submission where kode='judge_mati'"); const { p, close } = await start("admin", `/recruitment/panel?bagian=tes&ruang=${m.rooms[0]}&b=judge`, { wait: JG }); expect("gone, and what to do", [/Judge belum siap/.test(await txt(p, JG)), /Cek PC Lab/.test(await txt(p, JG))], [true, true]);
    await click(p, `${JG} button`, { hasText: "Tutup Antrean" }); expect("asks first, and says what is lost", [/1 kiriman/.test(await txt(p, D)), gagal()], [true, "0"]); await dlg(p, "Tutup Antrean"); expect("closed", [await bilang(p, "1 kiriman ditutup."), gagal()], [true, "1"]); expect("said on the seat, and it can be judged again", [await until(async () => /1 tidak dinilai/.test(await p.locator(`${JG} tbody tr`, { hasText: "Sari" }).innerText()), true), await until(() => p.locator(`${JG} button`, { hasText: "Nilai Ulang" }).count(), 1)], [true, 1]);
    sql("update rec_c_submission set room_id=null where kode='judge_mati'"); await click(p, `${JG} button`, { hasText: "Nilai Ulang" }); expect("waits again, wherever it was sent from", [await bilang(p, "1 kiriman masuk antrean lagi."), await until(gagal, "0")], [true, "0"]); await click(p, `${JG} button`, { hasText: "Tutup Antrean" }); await dlg(p, "Tutup Antrean"); await until(() => p.locator(`${JG} button`, { hasText: "Nilai Ulang" }).count(), 1); beku(); await click(p, `${JG} button`, { hasText: "Nilai Ulang" }); expect("after Finalkan: refused in words", await bilang(p, "Nilai Tes Tulis sudah difinalkan. Buka kembali dulu di Penilaian."), true); await close();
  },
  /** Forty seats with long names. */
  async banyak() {
    const m = await berjalan(1), slot = st(m, "slot_id"); penuh(slot);
    for (const [w, h] of [[1920, 1080], [1366, 768], [390, 844]]) { const { p, close } = await buka(m, { w, h }); expect(`forty at ${w}, no sideways scroll`, [await until(() => n(p, KRS), 40), await wide(p)], [40, 0]); await close(); }
  },
});
