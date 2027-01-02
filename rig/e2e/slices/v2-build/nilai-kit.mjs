// A finished evening of Tes Tulis with answers, Submits and cuts, written straight into the rig's database (no waiting, no pages).
import { sql } from "./kit.mjs";
import { duduk, slotBaru } from "./caas-kit.mjs";
import { bankC, malamTes } from "./tes-kit.mjs";

const NAMA = "Rani Tono Sari Dewi Eka Fajar Gita Hadi Intan Joko Kiki Lala Miko Nina".split(" ");
// The last part ends at 20:00, five minutes before the evening's clock (malamTes): over, and its queue not yet closed by itself.
const T0 = Date.parse("2026-12-01T11:12:00Z"), MENIT = 60_000;
const run = (i, menit) => ({ durMs: menit * MENIT, usedMs: menit * MENIT, mark: null, state: "ended", pausedAt: null, extra: {}, startedAt: T0 + i * 16 * MENIT, endedAt: T0 + i * 16 * MENIT + menit * MENIT, endedBy: "time", leftAtSkip: 0, reopened: 0 });
export const BAGIAN = ["logika", "fitb", "kodingan"];
/** Turns a room into one that ran its parts. `live`: how Live Coding stands: "usai" or "jalan". */
export const jadikan = (room, live = "usai") => {
  const runs = Object.fromEntries(BAGIAN.map((b, i) => [b, run(i, 15)])); const akhir = run(3, 60);
  runs.livecode = live === "usai" ? akhir : { ...akhir, state: "running", usedMs: 0, mark: Date.now(), endedAt: null, endedBy: null, startedAt: Date.now() };
  const isi = live === "usai" ? { stage: "finished", cur: null, runs, startedAt: T0, finishedAt: akhir.endedAt } : { stage: "parts", cur: "livecode", runs, startedAt: T0 };
  sql(`update rec_exam_room set state = state || '${JSON.stringify(isi)}'::jsonb where id=${room}`);
};
/**
 * `n` CaAs over the rooms P30 and (from 8 on) P32. CaAs i answers the first i * 15 / n questions of a part right, so the totals climb with i.
 * CaAs 0 opened no part, CaAs 1 never reached Live Coding, CaAs 2 waits for the judge, CaAs 3 has an undecided cut, CaAs 4 lost 10 % of FITB.
 */
export const malamNilai = async (n = 14, { live = "usai", panjang = false } = {}) => {
  const m = await malamTes(0); bankC(1); const slot = [Number(sql(`select slot_id from rec_exam_room where id=${m.room}`))], rooms = [m.room];
  sql(`delete from rec_exam_seat where room_id<>${m.room}; delete from rec_exam_room where id<>${m.room}; update rec_slot set capacity=99 where id=${slot[0]}`);
  if (n > 7) { slot.push(slotBaru("tes_tulis", 2, "null", 99)); const r = await m.admin("room-setup", { slotId: slot[1], pengawas: ["999000000001"] }); rooms.push(r.id ?? Number(sql(`select id from rec_exam_room where slot_id=${slot[1]}`))); }
  const soal = Object.fromEntries(BAGIAN.map((b) => [b, sql(`select id from rec_question where edition_id=1 and part='${b}' and title ~ '^${b} [0-9]+$' order by id limit 15`).split("\n").map(Number)]));
  const c = sql("select id from rec_c_problem where title like 'Contoh %' order by id").split("\n").map(Number), orang = [];
  for (let i = 0; i < n; i++) {
    const di = n > 7 ? i % 2 : 0, nama = `${NAMA[i % NAMA.length]} Contoh${i >= NAMA.length ? ` ${i}` : ""}${panjang ? " Bernama Panjang Sekali" : ""}`, nim = String(101012300300 + i);
    const draw = i === 0 ? {} : { ...Object.fromEntries(BAGIAN.map((b) => [b, { at: T0, room: rooms[di], items: soal[b].map((q) => ({ q, v: 1, lang: "id", perm: {} })) }])), ...(i === 1 ? {} : { livecode: { at: T0, room: rooms[di], problems: c } }) };
    sql(`insert into rec_account (nim,nama) values ('${nim}','${nama}') on conflict (nim) do update set nama=excluded.nama`);
    const id = Number(sql(`insert into rec_candidate (edition_id,nim,biodata,current_stage) values (1,'${nim}','${JSON.stringify({ nama })}','tes_tulis') returning id`).split("\n")[0]); duduk(id, slot[di], "tes_tulis");
    const seat = Number(sql(`insert into rec_exam_seat (edition_id,room_id,candidate_id,checkin,draw) values (1,${rooms[di]},${id},'{"at":${T0}}','${JSON.stringify(draw)}') returning id`).split("\n")[0]); orang.push({ id, nim, nama, seat, room: rooms[di] });
    if (i === 0) continue;
    const benar = Math.round((i * 15) / n);
    sql(`insert into rec_answer (seat_id,question_id,part,value,rev) values ${BAGIAN.flatMap((b) => soal[b].map((q, j) => `(${seat},${q},'${b}','{"pick":"${j < benar ? "a" : j % 3 ? "b" : "c"}"}',1)`)).join(",")}`);
    if (i > 1) sql(`insert into rec_c_submission (kind,seat_id,room_id,problem_id,code,status,requested_at,finished_at,passed,total) values ${c.map((p, j) => `('submit',${seat},${rooms[di]},${p},'// contoh ${i} ${j}','selesai',now(),now(),${Math.min(10, Math.round((i * 10) / n) + j)},10)`).join(",")}`);
  }
  if (n > 2) sql(`update rec_c_submission set status='antre', passed=null, total=null, finished_at=null where seat_id=${orang[2].seat} and problem_id=${c[0]}`);
  if (n > 3) sql(`insert into rec_strike (client_id,seat_id,room_id,part,kinds,at,back_at) select 's'||i,${orang[3].seat},${orang[3].room},'logika','{tab}',to_timestamp(${T0 / 1000}+i*30),to_timestamp(${T0 / 1000}+i*30+9) from generate_series(1,4) i`);
  if (n > 4) sql(`insert into rec_seat_penalty (seat_id,part,state,pct,by_nim) values (${orang[4].seat},'fitb','applied',10,'999000000001')`);
  for (const r of rooms) jadikan(r, live);
  return { ...m, rooms, slot, soal, c, orang };
};
