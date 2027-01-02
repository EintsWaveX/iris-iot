// The exam settings on the server: who saved first, what the first Start locks, and that the bonus round's numbers reach the CaAs and the scores (phase 3j, part A).
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/bank-api.mjs [scenario ...]
import { expect, rig, run, sql } from "./kit.mjs";
import { bankC, keUndian, malamTes, masukKursi } from "./tes-kit.mjs";
import { malamNilai } from "./nilai-kit.mjs";

const jawab = (r) => [r.s, r.kode ?? "ok"];
const simpan = (admin, config, dari) => admin("exam-config-save", { config, dari });
const tersimpan = (jalur) => sql(`select config#>>'{${jalur}}' from rec_exam_config where edition_id=1`);
/** Settings changed straight in the database, as if they had been saved before the evening. */
const tulis = (x) => sql(`update rec_exam_config set config = config || '${JSON.stringify(x)}'::jsonb where edition_id=1`);
const kunci = (v) => sql(`update rec_exam_config set locked_at=${v ? "now()" : "null"} where edition_id=1`);

await run({
  /** F16: the second of two forms opened together is told, and nothing of it is stored. */
  async dari() {
    const { admin } = await malamTes(0); kunci(false); const a = (await admin("exam-config")).config;
    expect("the first form", jawab(await simpan(admin, { ...a, budgetMin: 130 }, a)), [200, "ok"]);
    expect("the second, opened before", jawab(await simpan(admin, { ...a, jam: { emasDetik: 300, merahDetik: 60 } }, a)), [409, "versi_lama"]);
    expect("only the first is stored", [tersimpan("budgetMin"), tersimpan("jam,emasDetik")], ["130", "120"]);
  },
  /** After the first real Start: the budget and the workers, nothing that changes anyone's test. */
  async kunci() {
    const { admin } = await malamTes(0); kunci(true); const a = (await admin("exam-config")).config;
    for (const [apa, x] of [["the bonus worth", { bonus: { nilaiPersen: 40, tanya: 2 } }], ["the clock's colours", { jam: { emasDetik: 90, merahDetik: 30 } }]]) expect(`${apa} is locked`, jawab(await simpan(admin, { ...a, ...x }, a)), [409, "terkunci"]);
    expect("budget and workers are not", jawab(await simpan(admin, { ...a, budgetMin: 140, livecode: { ...a.livecode, workers: 3 } }, a)), [200, "ok"]);
  },
  /** A config stored before these numbers existed, and a tab from before the deploy that sends one without them. */
  async lama() {
    const { admin, caas: [c] } = await malamTes(1); kunci(false); sql("update rec_exam_config set config = config - 'bonus' - 'jam' where edition_id=1"); await masukKursi(c);
    const a = (await admin("exam-config")).config; expect("read as what was fixed in the code", [a.bonus, a.jam], [{ nilaiPersen: 50, tanya: 2 }, { emasDetik: 120, merahDetik: 30 }]); expect("the test page opens with them", (await c.ke("test")).jam, { emasDetik: 120, merahDetik: 30 });
    const { bonus: _b, jam: _j, ...tanpa } = a; const r = await simpan(admin, tanpa); expect("sent without them: refused, by name", [jawab(r), r.errors?.map((e) => e.field)], [[400, "format_salah"], ["bonus", "jam"]]);
  },
  /** What the CaAs is told: how often it is asked, what a bonus question is worth, when the clock turns. */
  async peserta() {
    const m = await malamTes(1), [c] = m.caas; bankC(); tulis({ bonus: { nilaiPersen: 25, tanya: 3 }, jam: { emasDetik: 300, merahDetik: 60 } }); await masukKursi(c); await m.aksi("start", { part: "logika" }); const v = await c.ke("test");
    expect("a written part", [v.jam, v.part?.bonus.tanya, v.part?.bonus.nilaiPersen], [{ emasDetik: 300, merahDetik: 60 }, 3, 25]);
    await m.aksi("skip"); keUndian(m.room); await m.aksi("start"); const l = await c.ke("lcc"); expect("Live Coding", [l.bonus.tanya, l.bonus.nilaiPersen], [3, 25]);
    const lebih = Number(sql(`select id from rec_c_problem where tier='hard' and id not in (${l.hand.map((x) => x.id).join()}) limit 1`)); sql(`update rec_exam_seat set draw = jsonb_set(draw, '{livecode,bonus}', '[${lebih}]') where id=${c.seat}`);
    const h = (await c.ke("lcc")).hand, biasa = h.find((x) => x.tier === "hard" && !x.bonus).points; expect("a bonus problem says its own worth", h.find((x) => x.bonus)?.points, Math.round(biasa / 4));
  },
  /** One right bonus question and one passed bonus problem, at 50 and at 100 percent: exactly twice as much. */
  async nilai() {
    const m = await malamNilai(14), o = m.orang[13], ekstra = Number(sql(`select id from rec_question where edition_id=1 and part='logika' and title ~ '^logika [0-9]+$' and id not in (${m.soal.logika.join()}) order by id limit 1`));
    const baca = async (persen) => { tulis({ bonus: { nilaiPersen: persen, tanya: 2 } }); return (await m.admin("scores")).rows.find((r) => r.candidateId === o.id); };
    const awal = await baca(50); sql(`update rec_exam_seat set draw = jsonb_set(draw, '{logika,bonus}', '[{"q":${ekstra},"v":1,"lang":"id","perm":{}}]') where id=${o.seat}; insert into rec_answer (seat_id,question_id,part,value,rev) values (${o.seat},${ekstra},'logika','{"pick":"a"}',1)`);
    const c = Number(sql(`insert into rec_c_problem (edition_id,title,tier,body,samples,tests,reference,check_ok,status) select edition_id,'Contoh bonus',tier,body,samples,tests,reference,true,'ready' from rec_c_problem where id=${m.c[0]} returning id`).split("\n")[0]);
    sql(`update rec_exam_seat set draw = jsonb_set(draw, '{livecode,bonus}', '[${c}]') where id=${o.seat}; insert into rec_c_submission (kind,seat_id,room_id,problem_id,code,status,requested_at,finished_at,passed,total) select 'submit',seat_id,room_id,${c},code,'selesai',now(),now(),total,total from rec_c_submission where seat_id=${o.seat} and total is not null limit 1`);
    const lebih = async (persen) => { const r = await baca(persen); return [r.parts.logika.score - awal.parts.logika.score, r.livecode - awal.livecode]; };
    const a = await lebih(50), b = await lebih(100); expect("50 percent adds something in both", a.every((x) => x > 0), true); expect("100 percent adds twice that", b.every((x, i) => Math.abs(x - 2 * a[i]) <= 1), true);
  },
  /** The reasons for another hand: the built-in ones, or the committee's own words. */
  async alasan() {
    const m = await malamTes(1); bankC(); await masukKursi(m.caas[0]); keUndian(m.room); const seq = () => Number(sql(`select state->>'seq' from rec_exam_room where id=${m.room}`));
    const undi = async (reason) => jawab(await m.admin("room-act", { id: m.room, act: "reroll", what: "topic", seatId: m.caas[0].seat, reason, seq: seq() }));
    const s = (await m.admin("settings")).settings.find((x) => x.key === "konsol"); expect("built-in, and words nobody set", [await undi("lainnya"), await undi("Soal tertukar")], [[200, "ok"], [400, "data_salah"]]);
    expect("the committee sets its own", jawab(await m.admin("setting-save", { key: "konsol", value: { ...s.value, alasan: ["Soal tertukar"] } })), [200, "ok"]);
    expect("now they count, and an open console may still send a built-in one", [await undi("Soal tertukar"), await undi("lainnya")], [[200, "ok"], [200, "ok"]]);
    expect("kept in the log as written", sql(`select count(*) from rec_exam_log where room_id=${m.room} and params->>'reason'='Soal tertukar'`), "1");
  },
});
