// What the Mengajar suites share: 22 December 2026, 18:20, ten minutes before a session of P313 in the live edition.
import { expect, sql } from "./kit.mjs";
import { sebagai } from "./caas-kit.mjs";
import { BAR, CAD, EAR, orang, WAS } from "./iv-kit.mjs";
import { jam, mulai, ruang, taruh } from "./plot-kit.mjs";

export { BAR, CAD, EAR, orang, WAS, jam, taruh };
export const M = "mengajar";
/** One session of P313; the first of the 22nd is 18:30 to 19:45. */
export const sesi = (hari = "12-22", dari = "18:30", ke = "19:45", kap = 6, nama = "P313") => ruang(nama, hari, kap, { acara: 22, stage: M, dari, ke });
/** n CaAs in the first session, in order: { admin, k, s }. */
export const malam = async (n, t = "12-22T18:20") => { const { k } = await mulai(n, "wawancara"); jam(t); const admin = await sebagai("admin"), s = sesi(); for (const c of k) taruh(c, s, "self", M); return { admin, k, s }; };
export const pasang = (ke, slot, c, nims) => ke("iv-pair", { stage: M, pairs: [{ slotId: slot, id: c.id, nims }] });
export const peran = (ke, slot, role, nims) => ke("iv-crew-set", { stage: M, slotIds: [slot], role, nims });
export const huruf = (c) => sql(`select coalesce(varian,'') from rec_slot_assignment where candidate_id=${c.id} and stage='${M}'`);
export const buka = (ke, c) => ke(`iv-sheet?stage=${M}&id=${c.id}`);
export const tulis = (ke, c, shared) => ke("iv-sheet-save", { stage: M, id: c.id, shared });
export const kirim = (ke, c) => ke("iv-sheet-send", { stage: M, id: c.id });
export const kasus = (ke, c, x) => ke("iv-case", { stage: M, id: c.id, ...x });
/** A sheet that is written and sent by its first examiner. */
export const lembar = async (ke, c, verdict = "lolos", x = {}) => { await tulis(ke, c, { answers: { "_s:n1": "4", "_t:hw1": "1" }, other: "Penjelasannya runtut.", verdict, ...x }); expect(`the sheet of ${c.id}`, (await kirim(ke, c)).s, 200); };
/** Change one setting of the stage the way the page does. */
export const atur = async (admin, f, key = M) => { const v = structuredClone((await admin("settings")).settings.find((x) => x.key === key).value); f(v); return admin("setting-save", { key, value: v }); };
