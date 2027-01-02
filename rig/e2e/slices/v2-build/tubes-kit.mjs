// What the Tubes suites share: CaAs who passed Wawancara, sample topics and groups in the live edition, and Presentasi on 18 December.
import { expect, sql } from "./kit.mjs";
import { sebagai } from "./caas-kit.mjs";
import { jam, mulai, satu } from "./plot-kit.mjs";

import { BAR, CAD, EAR, orang, WAS } from "./iv-kit.mjs";

export { BAR, CAD, EAR, orang, WAS };
export { jam, satu };
export const T = "tubes";
export const TOPIK = ["Kebun Pintar Contoh", "Parkir Pintar Contoh", "Pakan Otomatis Contoh"];
/** A POST that has to work. */
export const ya = async (ke, aksi, body = {}) => { const r = await ke(aksi, body); if (r.s !== 200) expect(`${aksi} ${JSON.stringify(body).slice(0, 80)}`, r.kode ?? r.s, 200); return r; };
/** n CaAs at Tubes on the day of the Techmeet: { admin, k }. */
export const awal = async (n = 10, t = "12-12T10:00") => { const { k } = await mulai(n, "wawancara"); jam(t); return { admin: await sebagai("admin"), k }; };
export const topik = async (admin, cap = 2) => { for (const title of TOPIK) await ya(admin, "tubes-topic-save", { title, brief: `Contoh tugas ${title}.`, cap }); };
export const papan = (ke) => ke("tubes-board");
/** Groups made by hand, so who is in which is known: sizes [4, 3, 3] of the CaAs in order; answers their ids. */
export const grup = async (admin, k, ukuran = [4, 3, 3]) => {
  const ids = []; let i = 0;
  for (const n of ukuran) {
    const id = (await ya(admin, "tubes-team-admin", { op: "make", candidateId: k[i].id })).teamId; ids.push(id);
    for (const c of k.slice(i + 1, i + n)) await ya(admin, "tubes-team-admin", { op: "add", teamId: id, candidateId: c.id });
    i += n;
  }
  return ids;
};
/** Presentasi: the groups locked with a topic each, two tables, the order [[0, 2], [1]] of the groups; the clock at 18.20 of the 18th. */
export const presentasi = async ({ ukuran, urut = [[0, 2], [1]], n = 10 } = {}) => {
  const { admin, k } = await awal(n); await topik(admin); const g = await grup(admin, k, ukuran); await ya(admin, "tubes-draw"); await ya(admin, "tubes-team-lock", { mode: "closed" });
  jam("12-18T18:20"); const a = await sebagai("admin"); await ya(a, "tubes-tables-make", { tables: urut.length }); const meja = (await papan(a)).tables;
  for (const [i, t] of urut.entries()) await ya(a, "tubes-order-set", { slotId: meja[i].slotId, teamIds: t.map((x) => g[x]), dari: [] });
  return { admin: a, k, g, meja: meja.map((m) => m.slotId) };
};
/** A sent sheet written straight into the table. */
export const lembarSql = (team, nim, isi = { g: { kreativitas: 90, flowchart: 45, kesesuaian: 80, alat: 80 }, b: 0, m: {}, cek: [], tanya: [], note: "" }, kirim = true) => sql(`insert into rec_team_sheet (team_id,grader_nim,isi,sent_at) values (${team},'${nim}','${JSON.stringify(isi)}',${kirim ? "'2026-12-18T19:00+07'" : "null"})`);

// Scoring: who examines whom, and whole sheets.
export const RKO = "999000000001", KRIT = ["kreativitas", "flowchart", "kesesuaian", "alat"];
export const g4 = (...v) => Object.fromEntries(KRIT.map((k, i) => [k, v[i]]));
/** A whole sheet as one save: the four criteria, the Bonus, and [Pemahaman, Pengerjaan] per member. */
export const isi = (g, b, m) => ({ g: g4(...g), b, m: Object.fromEntries(Object.entries(m).map(([id, [p, k]]) => [id, { ...(p !== null && { p }), k }])) });
export const semua = (ks, p, k) => Object.fromEntries(ks.map((x) => [x.id, [p, k]]));
export const simpan = (ke, team, x) => ke("tubes-lembar-simpan", { team, isi: x });
/** Presentasi with examiners [WAS, BAR] on the first and third group, [CAD, RKO] on the second; everybody came. */
export const mulaiNilai = async (hadir = true) => {
  const p = await presentasi(), { admin, g } = p; for (const [i, n] of [[WAS, BAR], [CAD, RKO], [WAS, BAR]].entries()) await ya(admin, "tubes-penguji", { teamId: g[i], nims: n, dari: [] });
  if (hadir) sql("update rec_team_member set hadir='hadir'");
  return { ...p, was: await orang(WAS), bar: await orang(BAR), ang: [p.k.slice(0, 4), p.k.slice(4, 7), p.k.slice(7, 10)] };
};
export const penuh = async (ke, team, x) => { await ya(ke, "tubes-lembar-simpan", { team, isi: x }); await ya(ke, "tubes-lembar-kirim", { team }); };
export const rekap = async (ke, id) => { const r = await ke("tubes-rekap"); return id ? r.grup.find((x) => x.id === id) : r; };
/** Everybody scored by everybody, the same way. */
export const beres = async (m) => { const cad = await orang(CAD); for (const [i, kes] of [[m.was, m.bar], [cad, m.admin], [m.was, m.bar]].entries()) for (const ke of kes) await penuh(ke, m.g[i], isi([90, 45, 80, 80], 0, semua(m.ang[i], 65, 80))); return cad; };
