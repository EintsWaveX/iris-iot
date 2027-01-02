// The committee's test nights on the server: seats, holds, decisions, proctors, judge and settings (phase 3i, part A).
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-tes-api.mjs [scenario ...]
import { expect, rig, run, sql } from "./kit.mjs";
import { duduk, sebagai, slotBaru } from "./caas-kit.mjs";
import { malamNilai } from "./nilai-kit.mjs";
import { bankC, keUndian, malamTes, MASTER, masukKursi } from "./tes-kit.mjs";

const jawab = (r) => [r.s, r.kode ?? "ok"], pukul = (t) => rig("clock", new Date(`2026-12-01T${t}+07:00`).toISOString());
const LAIN = "999000000002";
const siap = async (n = 1) => { const m = await malamTes(n); for (const [i, c] of m.caas.entries()) await masukKursi(c, `tab-kit0${i}`); return { ...m, c: m.caas[0] }; };
const berjalan = async (n = 1) => { const m = await siap(n); await m.aksi("start"); for (const c of m.caas) await c.ke("test"); return m; };
/** `k` violations of a seat in a part, one minute apart. */
let urut = 0;
const langgar = (m, c, k, part = "logika") => { for (let i = 0; i < k; i++) sql(`insert into rec_strike (client_id,seat_id,room_id,part,kinds,at,back_at) values ('uji-${++urut}',${c.seat},${m.room},'${part}','{tab}','2026-12-01 20:0${i % 9}+07','2026-12-01 20:0${i % 9}+07')`); };
const isi = (c, i, value, part = "logika") => sql(`insert into rec_answer (seat_id,question_id,part,value,rev) select ${c.seat},(draw->'${part}'->'items'->${i}->>'q')::int,'${part}','${JSON.stringify(value)}'::jsonb,1 from rec_exam_seat where id=${c.seat}`);
const kursi = async (m, c) => (await m.admin(`room?id=${m.room}`)).seats.find((x) => x.seatId === c.seat);
const log = (m, act) => JSON.parse(sql(`select coalesce(json_agg(params order by id),'[]') from rec_exam_log where room_id=${m.room} and act='${act}'`));
const beku = () => sql(`insert into rec_score_freeze (edition_id,stage,by,scores,stats) values (1,'tes_tulis','${MASTER}','[]','{}')`);
const tahap = (m, x) => sql(`update rec_exam_room set state = state || '${JSON.stringify(x)}' where id=${m.room}`);
const extra = (m, c) => Number(sql(`select coalesce(state->'runs'->'logika'->'extra'->>'${c.seat}','0') from rec_exam_room where id=${m.room}`)) / 60_000;

const TES3 = [4, 5, 6].map((x) => ({ input: `${x} 5\n`, output: `${x + 5}\n` }));
/** One ready problem with the three tests a save asks for. */
const soalC = () => { bankC(1); sql(`update rec_c_problem set tests='${JSON.stringify(TES3)}'::jsonb where title like 'Contoh %'`); return Number(sql(`select max(id) from rec_c_problem where title like 'Contoh easy%'`)); };

await run({
  /** F12: a reset never throws away what a CaAs handed in. */
  async reset() {
    const m = await siap(2); const [a, b] = m.caas, ulang = (c) => m.admin("room-seat-reset", { id: m.room, candidateId: c.id });
    expect("nothing answered, before the test: reset", jawab(await ulang(b)), [200, "ok"]); await masukKursi(b, "tab-kit01");
    await m.aksi("start"); await a.ke("test"); expect("a part is running", jawab(await ulang(a)), [409, "ruang_berjalan"]);
    isi(a, 0, { pick: "a" }); tahap(m, { stage: "finished", finishedAt: Date.parse("2026-12-01T20:30:00+07:00") });
    expect("finished, with an answer", jawab(await ulang(a)), [409, "ruang_ada_jawaban"]); expect("the seat and its answer are still there", sql(`select count(*) from rec_answer where seat_id=${a.seat}`), "1");
    expect("finished, never answered", jawab(await ulang(b)), [200, "ok"]);
    sql(`update rec_exam_room set rehearsal=true, slot_id=null where id=${m.room}`); sql(`update rec_exam_seat set rehearsal=true where id=${a.seat}`); expect("a practice seat always", jawab(await ulang(a)), [200, "ok"]);
  },

  /** F13: a release gives back the time the clock ran, once, or says it did not. */
  async tahan() {
    const m = await berjalan(2), { c, tahan } = m; await tahan(c.seat, true); pukul("20:10:00"); await m.aksi("pause"); pukul("20:20:00"); await m.aksi("resume"); pukul("20:21:30");
    const lama = Number(sql(`select extract(epoch from held_at)*1000 from rec_exam_seat where id=${c.seat}`)); expect("held since about 20.05", Math.abs(lama - Date.parse("2026-12-01T20:05:00+07:00")) < 60_000, true);
    const r = await tahan(c.seat, false); expect("16 minutes held, 10 of them paused: 6 or 7 back", [6, 7].includes(r.creditedMs / 60_000), true); expect("and the seat has them", extra(m, c), r.creditedMs / 60_000);
    expect("the log says both", [log(m, "tahan"), log(m, "lepas")], [[{ seatId: c.seat }], [{ seatId: c.seat, creditedMs: r.creditedMs }]]);
    await m.aksi("pause"); await tahan(c.seat, true); pukul("20:26:00"); expect("held in a pause only: nothing", (await tahan(c.seat, false)).creditedMs, 0);
  },
  /** Held past everybody's end, or over a part that ended and ran again for one seat: exactly what was left comes back. */
  async lembur() {
    const m = await berjalan(2), { tahan } = m, [c, lain] = m.caas, sisa = async () => { const k = JSON.parse(sql(`select state->'runs'->'logika' from rec_exam_room where id=${m.room}`)); const at = Number(sql(`select extract(epoch from at)*1000 from rec_exam_log where room_id=${m.room} order by id desc limit 1`)); return Math.round((k.durMs + (k.extra[c.seat] ?? 0) - (k.usedMs + (k.state === "running" ? at - k.mark : 0))) / 60_000); };
    await m.aksi("seat-time", { seatId: lain.seat, deltaMs: 15 * 60_000 }); pukul("20:15:00"); await tahan(c.seat, true); pukul("20:28:00"); await tahan(c.seat, false); expect("held with 5 minutes left, let go 8 minutes after the end", [5, 6].includes(await sisa()), true);
    const n = await berjalan(2); Object.assign(m, n); const [a, b] = n.caas; c.seat = a.seat; pukul("20:15:00"); await n.tahan(a.seat, true); pukul("20:40:00"); await n.aksi("seat-time", { seatId: b.seat, deltaMs: 10 * 60_000 }); pukul("20:42:00"); await n.tahan(a.seat, false);
    expect("the part ended and ran again for another seat meanwhile", [5, 6].includes(await sisa()), true);
  },
  async serentak() {
    const m = await berjalan(1), { c, tahan } = m; let hilang = 0, ganda = 0;
    for (let i = 0; i < 12; i++) {
      const dulu = extra(m, c); await tahan(c.seat, true);
      const rs = await Promise.all([m.admin("room-hold", { id: m.room, seatId: c.seat, hold: false }), m.admin("room-master", { id: m.room, act: "claim" }), m.admin("room-hold", { id: m.room, seatId: c.seat, hold: false })]);
      const kini = extra(m, c), ditahan = sql(`select held_at is not null from rec_exam_seat where id=${c.seat}`) === "t";
      if (kini === dulu && !ditahan) hilang++; if (kini > dulu + 1) ganda++; if (ditahan) await tahan(c.seat, false); if (rs.some((x) => x.s >= 500)) hilang++;
    }
    expect("12 rounds, two releases and a Master action at once: never lost, never twice", [hilang, ganda], [0, 0]);
  },

  /** Panggil Asisten: whoever goes says so, once, and the call is closed for everybody. */
  async panggil() {
    const m = await siap(2), [a, b] = m.caas, { admin } = m, teman = await sebagai("asisten"); await admin("room-setup", { id: m.room, slotId: Number(sql(`select slot_id from rec_exam_room where id=${m.room}`)), pengawas: [MASTER, "999000000027"] }); await a.ke("test-help", {}); await b.ke("test-help", {});
    const x = { id: m.room, candidateId: a.id }; expect("two proctors at once", (await Promise.all([admin("room-help", x), teman("room-help", x)])).map(jawab), [[200, "ok"], [200, "ok"]]); expect("one line, for that CaAs", log(m, "datang"), [{ candidateId: a.id }]);
    expect("nobody else may say it", [(await a.ke("room-help", x)).s === 200, jawab(await (await sebagai("devARM"))("room-help", x))], [false, [403, "tanpa_hak"]]); expect("nothing to answer", (await admin("room-help", x)).sudah, true);
    expect("answered, and called again within the minute: heard", [(await a.ke("test-help", {})).baru, log(m, "panggil").filter((p) => p.candidateId === a.id).length], [true, 2]); expect("but not twice in a row", (await a.ke("test-help", {})).baru, false);
  },
  /** The console's quick choices come with the room. */
  async pilihan() {
    const m = await siap(1), { admin } = m; expect("the built-in ones", (await admin(`room?id=${m.room}`)).atur, { kursiMenit: [1, 3, 5, 10], ulangMenit: [1, 2, 5], ruangDetik: [10, 30], pesan: null, alasan: null });
    const v = { kursiMenit: [2, 4], ulangMenit: [3], ruangDetik: [15], pesan: ["Tenang ya."] }; expect("saved", jawab(await admin("setting-save", { key: "konsol", value: v })), [200, "ok"]); expect("and used", (await admin(`room?id=${m.room}`)).atur, { ...v, alasan: null }); expect("nonsense is refused", (await admin("setting-save", { key: "konsol", value: { ...v, kursiMenit: [99] } })).s, 400);
  },
  /** A reset and a hold of one seat in the same moment: both are answered. */
  async kunci() {
    const m = await siap(1), { c, admin } = m; let rusak = 0;
    for (let i = 0; i < 15; i++) { const rs = await Promise.all([admin("room-hold", { id: m.room, seatId: c.seat, hold: true }), admin("room-seat-reset", { id: m.room, candidateId: c.id }), admin("room-hold", { id: m.room, seatId: c.seat, hold: false })]); if (rs.some((x) => x.s >= 500)) rusak++; await masukKursi(c); }
    expect("15 rounds without a server error", rusak, 0);
  },

  /** F14: once the scores are final, nothing under them moves. */
  async beku() {
    const m = await berjalan(1), { c, admin } = m; langgar(m, c, 4); const potong = () => admin("room-penalty", { id: m.room, seatId: c.seat, part: "logika", state: "applied", pct: 10, note: "Contoh" }), maaf = () => admin("room-strike", { id: m.room, seatId: c.seat, strikeId: `uji-${urut}`, excuse: true, reason: "Laptop mati" });
    beku(); expect("a cut, a forgiven strike", [jawab(await potong()), jawab(await maaf())], [[409, "nilai_final"], [409, "nilai_final"]]); expect("nothing written", [sql(`select count(*) from rec_seat_penalty`), sql(`select count(*) from rec_strike where excused_at is not null`)], ["0", "0"]);
    tahap(m, { stage: "finished", finishedAt: 1 }); expect("a reset", jawab(await admin("room-seat-reset", { id: m.room, candidateId: c.id })), [409, "nilai_final"]);
    sql(`update rec_exam_room set rehearsal=true where id=${m.room}`); expect("a practice room is free of it", jawab(await potong()), [200, "ok"]);
  },

  /** F14, F26: who decided what is in the activity, and a grown suggestion asks again. */
  async putusan() {
    const m = await berjalan(1), { c, admin } = m; langgar(m, c, 4); expect("four violations wait for a decision", (await kursi(m, c)).pending, ["logika"]);
    await admin("room-penalty", { id: m.room, seatId: c.seat, part: "logika", state: "applied", pct: 10 }); let k = await kursi(m, c); expect("decided at the suggestion of 10", [k.pending, k.penalties.logika.saran, k.penalties.logika.pct], [[], 10, 10]);
    langgar(m, c, 2); k = await kursi(m, c); expect("two more: it asks again, the old cut still holds", [k.pending, k.violations.logika.cut, k.penalties.logika.pct], [["logika"], 20, 10]); const s = (await admin("scores")).rows?.find((x) => x.seatId === c.seat); expect("Penilaian says the same", s?.penalty, { applied: { logika: 10 }, pending: ["logika"] });
    await admin("room-penalty", { id: m.room, seatId: c.seat, part: "logika", state: "waived" }); expect("waived for all six", (await kursi(m, c)).pending, []); await admin("room-penalty", { id: m.room, seatId: c.seat, part: "logika", clear: true }); await admin("room-strike", { id: m.room, seatId: c.seat, strikeId: `uji-${urut}`, excuse: true, reason: "Laptop mati" });
    expect("the activity", [log(m, "potongan").map((x) => [x.part, x.state, x.pct]), log(m, "maafkan")], [[["logika", "applied", 10], ["logika", "waived", 0], ["logika", null, 0]], [{ part: "logika", excuse: true, reason: "Laptop mati", seatId: c.seat }]]);
    expect("the start line names its part", log(m, "start"), [{ part: "logika" }]);
  },

  /** F15: answered never passes the number of questions. */
  async terjawab() {
    const m = await berjalan(1), { c } = m; isi(c, 0, { pick: "a" }); isi(c, 1, { pick: "b" }); isi(c, 2, null); isi(c, 3, { pick: null });
    sql(`insert into rec_answer (seat_id,question_id,part,value,rev) select ${c.seat},id,'logika','{"pick":"a"}'::jsonb,1 from rec_question q where part='logika' and not exists (select 1 from rec_exam_seat s, jsonb_array_elements(s.draw->'logika'->'items') i where s.id=${c.seat} and (i->>'q')::int=q.id) limit 3`);
    const k = await kursi(m, c); expect("two answered of fifteen", [k.answered, k.total], [2, 15]);
  },

  /** Two of the committee on one room's proctors. */
  async pengawas() {
    const m = await siap(1); const atur = (x) => m.admin("room-setup", { id: m.room, slotId: Number(sql(`select slot_id from rec_exam_room where id=${m.room}`)), ...x }), kini = () => sql(`select string_agg(asisten_nim,',' order by asisten_nim) from rec_slot_examiner x join rec_exam_room r on r.slot_id=x.slot_id where r.id=${m.room}`);
    expect("from what I saw", jawab(await atur({ pengawas: [MASTER, LAIN], dari: [MASTER] })), [200, "ok"]); expect("a stale list", jawab(await atur({ pengawas: [MASTER], dari: [MASTER], title: "Salah" })), [409, "berubah"]);
    expect("nothing of it was written", [kini(), sql(`select title from rec_exam_room where id=${m.room}`) === "Salah"], [`${MASTER},${LAIN}`, false]); await atur({ title: "Ruang Contoh" }); await atur({ pengawas: [MASTER], dari: [LAIN, MASTER] }); expect("a name stays when only proctors are sent", sql(`select title from rec_exam_room where id=${m.room}`), "Ruang Contoh");
    const seq = Number(sql(`select state->>'seq' from rec_exam_room where id=${m.room}`)); await m.admin("room-setup", { id: m.room, slotId: Number(sql(`select slot_id from rec_exam_room where id=${m.room}`)), pengawas: [LAIN], dari: [MASTER] });
    expect("taking the Master off moves the room on: a button pressed on the old screen is refused", [sql(`select state->>'master' from rec_exam_room where id=${m.room}`) || null, Number(sql(`select state->>'seq' from rec_exam_room where id=${m.room}`)) > seq], [null, true]);
  },

  /** DEBT 3h: the exam seat follows Lepas. */
  async susulan() {
    const m = await siap(1), { c, admin } = m; const asal = Number(sql(`select slot_id from rec_exam_room where id=${m.room}`)); sql(`update rec_event set starts_on='2026-12-01', ends_on='2026-12-05' where id=8`);
    const s = slotBaru("tes_tulis", 72, "null", 5); await admin("room-setup", { slotId: s, title: "Susulan" }); const ruang = Number(sql(`select id from rec_exam_room where slot_id=${s}`));
    sql(`insert into rec_makeup (candidate_id,stage,from_slot_id,offered_by,status) values (${c.id},'tes_tulis',${asal},'${MASTER}','bersedia')`); sql(`delete from rec_slot_assignment where candidate_id=${c.id}`); duduk(c.id, s, "tes_tulis"); sql(`update rec_exam_seat set room_id=${ruang} where id=${c.seat}`);
    expect("let go", jawab(await admin("ms-release", { stage: "tes_tulis", id: c.id })), [200, "ok"]); expect("plotted and seated in the first room again", [sql(`select slot_id from rec_slot_assignment where candidate_id=${c.id}`), sql(`select room_id from rec_exam_seat where id=${c.seat}`)], [String(asal), String(m.room)]);
    // Once that Susulan was taken, its room keeps the seat and everything handed in.
    sql(`update rec_makeup set status='bersedia' where candidate_id=${c.id}`); sql(`delete from rec_slot_assignment where candidate_id=${c.id}`); duduk(c.id, s, "tes_tulis"); sql(`update rec_exam_seat set room_id=${ruang}, draw='{"logika":{"items":[]}}' where id=${c.seat}`); sql(`update rec_exam_room set state = state || '{"stage":"finished","finishedAt":1}' where id=${ruang}`);
    await admin("ms-release", { stage: "tes_tulis", id: c.id }); expect("a seat that sat the Susulan stays in its room", sql(`select room_id from rec_exam_seat where id=${c.seat}`), String(ruang));
    bankC(1); sql(`update rec_exam_seat set room_id=${m.room}, draw='{}' where id=${c.seat}`); sql(`insert into rec_c_submission (problem_id,seat_id,room_id,kind,code,status) select max(id),${c.seat},${ruang},'submit','x','selesai' from rec_c_problem`); expect("a room whose Submits belong to a seat that moved on is not deleted", jawab(await admin("room-delete", { id: ruang })), [409, "ruang_ada_jawaban"]);
  },

  /** F17, F18: a changed problem is not verified by an old check, and no ready one changes during a test. */
  async cek() {
    const m = await siap(1); const id = soalC(); tahap(m, { stage: "finished", finishedAt: 1 });
    const p = (await m.admin(`problem?id=${id}`)).problem; await m.admin("problem-check", { id }); const simpan = (d, x = {}) => m.admin("problem-save", { id, version: Number(sql(`select version from rec_c_problem where id=${id}`)), status: "draft", draft: { ...p.draft, ...d }, ...x });
    expect("a new title keeps the check waiting", [jawab(await simpan({ title: "Judul lain" })), sql(`select status from rec_c_submission where problem_id=${id} order by id desc limit 1`)], [[200, "ok"], "antre"]);
    expect("a new test sends it away", [jawab(await simpan({ tests: TES3.slice(1).concat({ input: "7 8\n", output: "15\n" }) })), sql(`select status||' '||kode from rec_c_submission where problem_id=${id} order by id desc limit 1`)], [[200, "ok"], "gagal soal_berubah"]);
  },
  async soal() {
    const m = await siap(1); const id = soalC(), p = (await m.admin(`problem?id=${id}`)).problem;
    const simpan = (d) => m.admin("problem-save", { id, version: p.version, status: "draft", draft: { ...p.draft, ...d } }); expect("a ready problem while the room is open", [jawab(await simpan({ title: "Lain" })), jawab(await m.admin("problem-delete", { id }))], [[409, "ruang_berjalan"], [409, "ruang_berjalan"]]);
    expect("still in the pool", sql(`select status from rec_c_problem where id=${id}`), "ready"); sql(`update rec_c_problem set status='draft' where id=${id}`); expect("a draft may change", jawab(await simpan({ title: "Lain" })), [200, "ok"]);
  },

  /** F19: what the judge never answered can be judged after all. */
  async ulang() {
    const m = await siap(1), { c, admin } = m; bankC(); keUndian(m.room); await m.aksi("start"); const [p, q] = (await c.ke("lcc")).hand.map((x) => x.id); for (const x of [p, q]) await c.ke("lcc-send", { problemId: x, kind: "submit", code: "int main(void){return 0;}" });
    expect("not while it runs", jawab(await admin("lcc-rejudge", { id: m.room })), [409, "tahap_salah"]); tahap(m, { stage: "finished", finishedAt: Date.parse("2026-12-01T20:04:00+07:00") }); await admin("lcc-flush", { id: m.room }); sql(`update rec_c_submission set kode='soal_hilang' where problem_id=${q}`);
    const st = () => sql(`select string_agg(status||coalesce(' '||kode,''),', ' order by id) from rec_c_submission where room_id=${m.room}`); expect("closed", st(), "gagal judge_mati, gagal soal_hilang"); pukul("20:40:00"); const r = await admin("lcc-rejudge", { id: m.room }); expect("the one the judge missed waits again", [jawab(r), r.count, st()], [[200, "ok"], 1, "antre, gagal soal_hilang"]);
    await admin("scores"); expect("and is not closed again at once, though the room ended long ago", st(), "antre, gagal soal_hilang"); await admin("lcc-flush", { id: m.room }); expect("Tutup Antrean still closes it", st(), "gagal judge_mati, gagal soal_hilang"); beku(); expect("final scores", jawab(await admin("lcc-rejudge", { id: m.room })), [409, "nilai_final"]);
  },

  /** What the Judge part shows beyond v1: who may see it, code never sent, Submits the judge lost; and its two numbers are a setting. */
  async judge() {
    const m = await malamNilai(4), { admin, c } = m, [room] = m.rooms, o = m.orang[2], was = await sebagai("asisten"), lihat = async () => { const r = await admin(`lcc-room?id=${room}`); return [r.macet, r.seats.find((x) => x.seatId === o.seat)?.draf]; };
    const WAS = "999000000027"; sql(`delete from rec_slot_examiner where slot_id=${m.slot[0]} and asisten_nim='${WAS}'`); expect("who may judge", [(await admin(`room?id=${room}`)).me.canJudge, (await was(`room?id=${room}`)).me?.canJudge ?? false], [true, false]); sql(`insert into rec_slot_examiner (slot_id,asisten_nim) values (${m.slot[0]},'${WAS}')`); expect("a proctor of the room may", (await was(`room?id=${room}`)).me.canJudge, true);
    const draf = (code) => sql(`insert into rec_c_draft (seat_id,problem_id,code,rev,tab,at) values (${o.seat},${c[1]},'${code}',1,'t',now()) on conflict (seat_id,problem_id) do update set code=excluded.code`); expect("nothing lost, nothing unsent", await lihat(), [0, 0]); draf("int main(void){return 7;}"); expect("written, never sent", await lihat(), [0, 1]);
    sql(`insert into rec_c_submission (kind,seat_id,room_id,problem_id,code,status,requested_at,finished_at,passed,total) values ('submit',${o.seat},${room},${c[1]},'int main(void){return 7;}','selesai',now(),now(),1,10)`); expect("sent after all", await lihat(), [0, 0]);
    sql(`update rec_c_submission set status='gagal', kode='judge_mati', passed=null, total=null where seat_id=${o.seat} and problem_id=${c[0]}; update rec_c_submission set status='gagal', kode='agen_diam', passed=null, total=null where seat_id=${m.orang[3].seat} and problem_id=${c[0]}`); expect("two lost to the judge", (await lihat())[0], 2); expect("judged again: none", [(await admin("lcc-rejudge", { id: room })).count, (await lihat())[0]], [2, 0]);
    const nilai = { cekPersen: 20, cekOrang: 5, judgeDiam: 120, judgeTutup: 5 }; expect("the numbers are a setting", [jawab(await admin("setting-save", { key: "penilaian", value: nilai })), (await admin("setting-save", { key: "penilaian", value: { ...nilai, judgeTutup: 1 } })).s], [[200, "ok"], 400]);
    const sejak = async (menit) => { const kini = Date.parse(sql("select now()")) && (await admin(`room?id=${room}`)).now, w = kini - menit * 60_000; sql(`update rec_c_submission set status='antre', kode=null, requeued_at=null where kode in ('judge_mati','agen_diam') or status='antre'; update rec_c_submission set requeued_at=to_timestamp(${w / 1000}) where status='antre'; update rec_exam_room set state = state || '{"finishedAt":${Math.round(w)}}' where id=${room}`); return (await lihat())[0]; };
    expect("four minutes after the end they still wait, after five they are closed", [await sejak(4), (await sejak(5.1)) > 0], [0, true]);
    sql(`insert into server (nama,kode,info_sistem,kondisi_pada) values ('PC Contoh','PC1','{"judge":true}',to_timestamp(${((await admin(`room?id=${room}`)).now - 90_000) / 1000}))`); const siap = async () => (await admin(`lcc-room?id=${room}`)).judgeReady; const a = await siap(); await admin("setting-save", { key: "penilaian", value: { ...nilai, judgeDiam: 60 } }); expect("silent for 90 seconds: there at 120, gone at 60", [a, await siap()], [true, false]);
  },

  /** F16: exam settings, two editors, and the workers on the night itself. */
  async setelan() {
    const m = await siap(1), { admin } = m; const cfg = (await admin("exam-config")).config, simpan = (config, dari) => admin("exam-config-save", { config, dari }), lain = { ...cfg, budgetMin: cfg.budgetMin + 10 };
    expect("one saves", jawab(await simpan(lain, cfg)), [200, "ok"]); expect("the other, from the old settings", jawab(await simpan({ ...cfg, budgetMin: cfg.budgetMin + 5 }, cfg)), [409, "versi_lama"]); expect("the first one stays", (await admin("exam-config")).config.budgetMin, lain.budgetMin);
    await m.aksi("start"); const w = { ...lain, livecode: { ...lain.livecode, workers: 3 } }; expect("after the first Start: the workers", jawab(await simpan(w, lain)), [200, "ok"]); expect("but no other number", jawab(await simpan({ ...w, livecode: { ...w.livecode, minutes: 55 } }, w)), [409, "terkunci"]);
  },
});
