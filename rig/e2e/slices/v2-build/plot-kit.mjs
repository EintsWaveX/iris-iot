// What the two Plotting suites share: 13 November 10:00, Pilih Jadwal Tes Tulis open until the 14th, CaAs who opened a passed Berkas.
import { fresh, rig, sql } from "./kit.mjs";
import { caasBaru, sebagai } from "./caas-kit.mjs";

export const jam = (t) => rig("clock", `2026-${t}:00+07:00`);
export const satu = (q) => sql(q).split("\n")[0];
const NAMA = "Ayu Bimo Citra Dewi Eka Fajar Gita Hadi Intan Joko".split(" ");
/** n CaAs signed in, in NIM order: { admin, k }. */
export const mulai = async (n, stage = "berkas") => {
  fresh(); jam("11-13T10:00"); const admin = await sebagai("admin"), k = [];
  for (let i = 0; i < n; i++) k.push(await caasBaru(admin, String(101012300700 + i), { nama: `${NAMA[i]} Contoh` }));
  if (n) sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked,reveal_at,opened_at) select id,'${stage}','lolos',true,'2026-11-11T12:00+07','2026-11-11T13:00+07' from rec_candidate where edition_id=1`);
  return { admin, k };
};
/** A room on a day of November or December ("11-17"); its id. Event 7 is Tes Tulis, 8 its Susulan. */
export const ruang = (nama, hari, kap, { acara = 7, stage = "tes_tulis", dari = "18:30", ke = "21:00" } = {}) => Number(satu(`insert into rec_slot (edition_id,stage,event_id,room,starts_at,ends_at,capacity) values (1,'${stage}',${acara},'${nama}','2026-${hari}T${dari}+07','2026-${hari}T${ke}+07',${kap}) returning id`));
export const taruh = (c, slot, via = "self", stage = "tes_tulis") => sql(`insert into rec_slot_assignment (slot_id,candidate_id,stage,via,by,at) values (${slot},${c.id},'${stage}','${via}','${c.nim}','2026-11-12T10:00+07') on conflict (candidate_id,stage) do update set slot_id=excluded.slot_id,via=excluded.via`);
/** The room somebody sits in, "" for none. */
export const di = (c, stage = "tes_tulis") => { const x = sql(`select slot_id from rec_slot_assignment where candidate_id=${c.id} and stage='${stage}'`); return x ? Number(x) : null; };
export const minta = (c, dari, ke, x = {}) => Number(satu(`insert into rec_slot_change (candidate_id,stage,from_slot,to_slot,reason,status,created_at,decided_by,decided_at,note) values (${c.id},'tes_tulis',${dari},${ke},'Ada kelas pengganti di jam yang sama','${x.status ?? "open"}','${x.pada ?? "2026-11-13T09:12+07"}',${x.oleh ? `'${x.oleh}'` : "null"},${x.oleh ? "'2026-11-13T09:30+07'" : "null"},${x.catatan ? `'${x.catatan}'` : "null"}) returning id`));
