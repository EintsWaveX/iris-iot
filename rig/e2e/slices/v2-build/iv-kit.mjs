// What the Wawancara suites share: 1 December 19:00, a shift of the live edition with CaAs and their examiners.
import { sql } from "./kit.mjs";
import { BASE } from "../../lib.mjs";
import { api, sebagai } from "./caas-kit.mjs";
import { jam, mulai, ruang, taruh } from "./plot-kit.mjs";

export const IV = "wawancara", [WAS, BAR, CAD, EAR] = [27, 28, 29, 22].map((n) => `9990000000${n}`);
export const PARAM = ["attitude", "komitmen", "profesional", "konsisten", "keaktifan"];
export const shift = (nama, hari = "12-01", kap = 6, x = {}) => ruang(nama, hari, kap, { acara: 12, stage: IV, ...x });
/** n CaAs in one shift of tonight, seated in order: { admin, k, slot }. */
export const malam = async (n, t = "12-01T19:00") => { const { k } = await mulai(n, "tes_tulis"); jam(t); const admin = await sebagai("admin"); const slot = shift("R1"); for (const c of k) taruh(c, slot, "auto", IV); return { admin, k, slot }; };
export const pasang = (ke, slot, c, nims) => ke("iv-pair", { stage: IV, pairs: [{ slotId: slot, id: c.id, nims }] });
/** Any Asisten's own requests, by NIM: (aksi, body?) => answer. */
export const orang = async (nim) => { const r = await fetch(`${BASE}/api/auth/assistant`, { method: "POST", headers: { origin: BASE, "content-type": "application/json" }, body: JSON.stringify({ nim, password: `${nim}rig` }) }), c = r.headers.getSetCookie().map((x) => x.split(";")[0]).join("; "); return (aksi, body) => api(aksi, body, c); };
/** A sheet that is complete and sent, written straight into the tables: `lv` is the level of every parameter. */
export const lembar = (c, nim, keys, lv = 4, terkirim = true) => sql(`insert into rec_sheet (candidate_id,stage,grader_nim,levels,sent_at) values (${c.id},'${IV}','${nim}','${JSON.stringify(Object.fromEntries(keys.map((x) => [x, lv])))}',${terkirim ? "'2026-12-01T19:30+07'" : "null"}) on conflict (candidate_id,stage,grader_nim) do update set levels=excluded.levels,sent_at=excluded.sent_at`);
export const nilai = async (admin, c) => (await admin(`iv-nilai?stage=${IV}`)).rows?.find((r) => r.id === c.id);
