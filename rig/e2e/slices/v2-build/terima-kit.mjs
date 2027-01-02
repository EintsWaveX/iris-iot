// What the Penerimaan suites share: CaAs with a locked Lolos in Mengajar, on 5 January 2027, the day before both announcements.
import { rig, sql } from "./kit.mjs";
import { api, sebagai } from "./caas-kit.mjs";
import { mulai as plotMulai, satu } from "./plot-kit.mjs";

export { satu };
/** The clock in January 2027 ("05T10:00"); a sign-in lasts three hours, so sign in after it. */
export const jan = (t) => rig("clock", `2027-01-${t}:00+07:00`);
export const TAHAP = ["tes_tulis", "wawancara", "tubes", "mengajar"];
/** n CaAs who passed everything; Mengajar is locked but not announced yet: { admin, k }. */
export const mulai = async (n = 4) => {
  const { k } = await plotMulai(n);
  for (const s of TAHAP) sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked,locked_at,reveal_at,opened_at) select id,'${s}','lolos',true,'2026-12-01T12:00+07',${s === "mengajar" ? "'2027-01-06T12:00+07',null" : "'2026-12-01T12:00+07','2026-12-01T13:00+07'"} from rec_candidate where edition_id=1`);
  jan("05T10:00"); // A CaAs's sign-in lasts seven days: they come back.
  for (const c of k) { const m = await api("account-signin", { nim: c.nim, kode: c.kode }); if (!m.cookie) throw new Error(`account-signin ${c.nim}: ${JSON.stringify(m)}`); c.cookie = m.cookie; c.ke = (aksi, body) => api(aksi, body, m.cookie); }
  return { admin: await sebagai("admin"), k };
};
export const daftar = (ke) => ke("pn-list");
export const baris = async (ke, c) => (await daftar(ke)).rows?.find((r) => r.id === c.id);
/** What the page would send along: every accepted CaAs with the code shown. */
export const lihat = async (ke) => Object.fromEntries((await daftar(ke)).rows.filter((r) => r.decision === "terima").map((r) => [r.id, r.code]));
export const kunci = async (ke) => ke("pn-confirm", { dilihat: await lihat(ke) });
/** Confirmed on the 5th, announced on the 6th at noon; `buka` opens every envelope. */
export const umumkan = async (admin, buka = true) => {
  const r = await kunci(admin); if (r.s !== 200) throw new Error(`pn-confirm: ${JSON.stringify(r)}`); jan("06T12:05");
  if (buka) sql("update rec_stage_result set opened_at='2027-01-06T12:02+07' where stage in ('mengajar','penerimaan')"); return sebagai("admin");
};
export const aktifkan = async (ke, stay = []) => {
    const d = await daftar(ke);
    return ke("pn-activate", {
        dilihat: d.rows.filter((r) => r.decision === "terima" && !r.promotedNim).map((r) => r.id),
        leave: d.graduates.map((g) => g.nim).filter((nim) => !stay.includes(nim)),
        stay,
    });
};
/** An Asisten who came in 2023, so in January 2027 they are in their fourth year. */
export const senior = (n, kode, { tier = "asisten", role } = {}) => {
    const nim = `10101230090${n}`;
    sql(`insert into asisten (nim,nama,kode,divisi,divisi_id,divisi_en,tier) values ('${nim}','Senior ${kode}','${kode}','ASO','Anggota Divisi ASO','Member of ASO Division','${tier}')`);
    if (role) sql(`update jabatan_pemegang set selesai=now() where kategori='${role}' and selesai is null; insert into jabatan_pemegang (kategori,nim) values ('${role}','${nim}')`);
    return nim;
};
export const asisten = (c) => sql(`select kode||':'||status from asisten where nim='${c.nim}'`);
/** When every Asisten may ask for another code; the setting as the page saves it. */
export const windowSet = async (ke, value) => {
    const { at } = (await ke("settings")).settings.find((x) => x.key === "codeWindow");
    return ke("setting-save", { key: "codeWindow", at, value: { opens: null, closes: null, oddOnly: true, toldDays: 30, ...value } });
};
export const WAS = "999000000027";
