// The server behind Wawancara (phase 3k part A): a CaAs keeps their examiners, a sent sheet stays with its own form, a wrong record can be cancelled.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/wawancara-api.mjs [scenario ...]
import { expect, fresh, run, sql } from "./kit.mjs";
import { BAR, CAD, EAR, IV, lembar, malam, nilai, orang, PARAM, pasang, shift, WAS } from "./iv-kit.mjs";
import { taruh } from "./plot-kit.mjs";

const buka = async (ke, c) => { const r = await ke(`iv-sheet?stage=${IV}&id=${c.id}`); return r.s === 200 ? r.pair.map((x) => x.nim) : r.s; };
const pindah = (ke, c, tujuan) => ke("slot-set", { op: "move", stage: IV, candidateId: c.id, toSlot: tujuan });
const aturan = (admin, f) => admin("settings").then((r) => { const v = structuredClone(r.settings.find((x) => x.key === IV).value); f(v); return admin("setting-save", { key: IV, value: v }); });

await run({
  /** Migration 0079 on rows of v1 (the practice edition): the pairs are v1's cut by position, and nobody stays behind in the list. */
  async pindahan() {
    fresh(); const p = sql("select p.slot_id||':'||string_agg(p.asisten_nim,',' order by a.id,p.pos) from rec_pair p join rec_slot_assignment a on a.slot_id=p.slot_id and a.candidate_id=p.candidate_id join rec_slot s on s.id=p.slot_id where s.stage='wawancara' group by p.slot_id order by p.slot_id").split("\n");
    expect("three rooms, the first two CaAs of each", p, [1, 2, 3].map((x) => `${x}:${[WAS, BAR, CAD, EAR].join(",")}`)); expect("moved, not copied", sql("select count(*) from rec_slot_examiner e join rec_slot s on s.id=e.slot_id where s.stage='wawancara' and role='penguji'"), "0"); expect("the PJ stay", sql("select count(*) from rec_slot_examiner e join rec_slot s on s.id=e.slot_id where s.stage='wawancara'"), "9");
  },
  /** B1: the one in front leaves; the next CaAs keeps pair, sheet and score. */
  async pindah() {
    const { admin, k: [a, b], slot } = await malam(2), lain = shift("R2", "12-02"); expect("two pairs", [(await pasang(admin, slot, a, [WAS, BAR])).s, (await pasang(admin, slot, b, [CAD, EAR])).s], [200, 200]);
    const cad = await orang(CAD), was = await orang(WAS); expect("each their own", [await buka(cad, b), await buka(cad, a), await buka(was, a)], [[CAD, EAR], 403, [WAS, BAR]]); lembar(b, CAD, PARAM); const dulu = (await nilai(admin, b)).mean;
    expect("the first moves away", (await pindah(admin, a, lain)).s, 200); expect("the second keeps the pair and the score", [await buka(cad, b), (await nilai(admin, b)).mean === dulu, (await nilai(admin, b)).waiting.length], [[CAD, EAR], true, 1]);
    expect("another evening has no pair yet", [(await nilai(admin, a)).expected, await buka(was, a)], [0, 403]); await pindah(admin, a, slot); expect("back again, the old pair", await buka(was, a), [WAS, BAR]);
  },
  async hak() {
    const { admin, k: [a], slot } = await malam(1), was = await orang(WAS); expect("an Asisten may not", (await pasang(was, slot, a, [WAS])).kode, "tanpa_hak"); expect("nobody unknown", (await pasang(admin, slot, a, ["123"])).kode, "bukan_asisten"); expect("not twice the same", (await pasang(admin, slot, a, [WAS, WAS])).s, 400);
    expect("a CaAs of another shift", (await pasang(admin, shift("R9"), a, [WAS])).kode, "kandidat_tidak_ada"); await pasang(admin, slot, a, [WAS]); expect("one alone is enough", (await nilai(admin, a)).expected, 1); expect("and none again", [(await pasang(admin, slot, a, [])).s, await buka(was, a)], [200, 403]);
  },
  /** Two people on one shift: a move is one request, all or nothing, and an old screen is told. */
  async tarik() {
    const { admin, k: [a, b], slot } = await malam(2), pair = (pairs) => admin("iv-pair", { stage: IV, pairs }), isi = (c) => sql(`select string_agg(asisten_nim,',' order by pos) from rec_pair where candidate_id=${c.id}`); await pasang(admin, slot, a, [WAS, BAR]);
    expect("moved in one go", [(await pair([{ slotId: slot, id: a.id, nims: [WAS], dari: [WAS, BAR] }, { slotId: slot, id: b.id, nims: [BAR], dari: [] }])).s, isi(a), isi(b)], [200, WAS, BAR]);
    expect("an old screen is refused, and nothing half done", [(await pair([{ slotId: slot, id: b.id, nims: [BAR, CAD], dari: [BAR] }, { slotId: slot, id: a.id, nims: [EAR], dari: [WAS, BAR] }])).kode, isi(a), isi(b)], ["berubah", WAS, BAR]);
    const ganda = await Promise.all([pair([{ slotId: slot, id: a.id, nims: [WAS, CAD], dari: [WAS] }]), pair([{ slotId: slot, id: a.id, nims: [WAS, EAR], dari: [WAS] }])]); expect("two in the same moment: one wins, one is told", ganda.map((r) => r.s).sort(), [200, 409]);
    expect("a stage with a panel has no pairs", (await admin("iv-pair", { stage: "tubes", pairs: [{ slotId: slot, id: a.id, nims: [WAS] }] })).s, 400);
  },
  /** Standby and PJ are changed one name at a time, so two people at work never undo each other. */
  async siagaPj() {
    const { admin, slot } = await malam(1), dua = shift("R2"), ubah = (x) => admin("iv-crew-set", { stage: IV, ...x }), isi = (role, s = slot) => sql(`select string_agg(asisten_nim,',' order by pos) from rec_slot_examiner where slot_id=${s} and role='${role}'`);
    await Promise.all([WAS, BAR, CAD].map((n) => ubah({ slotIds: [slot], role: "penguji", tambah: [n] })));
    expect("three at the same moment, all three stay", isi("penguji").split(",").sort(), [WAS, BAR, CAD]); await ubah({ slotIds: [slot], role: "penguji", tambah: [WAS], lepas: [BAR] }); expect("one out, nobody twice", isi("penguji").split(",").sort(), [WAS, CAD]);
    await ubah({ slotIds: [slot, dua], role: "pj_luar", tambah: [EAR] }); await ubah({ slotIds: [dua], role: "pj_luar", lepas: [EAR] }); expect("a PJ of the hour, over its rooms", [isi("pj_luar"), isi("pj_luar", dua)], [EAR, ""]);
    expect("nobody from outside", (await ubah({ slotIds: [slot], role: "penguji", tambah: ["123"] })).kode, "bukan_asisten"); expect("nothing to change", (await ubah({ slotIds: [slot], role: "penguji" })).s, 400);
    const s = (await admin(`iv-crew?stage=${IV}`)).slots.find((x) => x.id === slot); expect("the board names the CaAs by their code too", /^[ETB]\d\d$/.test(s.booths[0].kode), true);
  },
  /** B12: two examiners skip questions at the same moment; every mark stays. The sheet also says whose it is. */
  async lewati() {
    const { admin, k: [a], slot } = await malam(1); await pasang(admin, slot, a, [WAS, BAR]); const [was, bar] = [await orang(WAS), await orang(BAR)], qs = (await admin("settings")).settings.find((x) => x.key === IV).value.questions.map((q) => q.id), tandai = (ke, skip) => ke("iv-sheet-save", { stage: IV, id: a.id, shared: { skip } }), isi = () => JSON.parse(sql(`select skipped from rec_sheet_shared where candidate_id=${a.id}`)).sort();
    await tandai(was, { [qs[9]]: true }); await Promise.all([tandai(was, { [qs[0]]: true }), tandai(bar, { [qs[1]]: true }), tandai(bar, { [qs[2]]: true })]); expect("all of them", isi(), [qs[0], qs[1], qs[2], qs[9]].sort()); await tandai(bar, { [qs[0]]: false, [qs[2]]: true, lain: true }); expect("one off, nothing twice, nothing unknown", isi(), [qs[1], qs[2], qs[9]].sort());
    expect("not a mark", (await tandai(was, { [qs[0]]: "ya" })).s, 400); const s1 = await was(`iv-sheet?stage=${IV}&id=${a.id}`), s2 = await admin(`iv-sheet?stage=${IV}&id=${a.id}`); expect("who examines, who only may", [s1.penguji, s1.penuh, s2.penguji, s2.penuh], [true, false, false, true]); expect("the CaAs's code", s1.candidate.kode, a.kode);
  },
  /** The examiner of a pair still marks presence by hand in their own room, and nobody else's. */
  async kehadiran() {
    const { admin, k: [a], slot } = await malam(1); await pasang(admin, slot, a, [WAS]); const tandai = async (nim) => { const r = await (await orang(nim))("attend-manual", { id: a.id, event: 12, reason: "QR rusak" }); return r.kode ?? r.s; }; expect("not from outside the room", await tandai(CAD), "tanpa_hak"); expect("their own", await tandai(WAS), 200);
  },
  /** The PJ inside takes the seat of who did not come. Who had sent keeps their sheet. */
  async gantikan() {
    const { admin, k: [a, b], slot } = await malam(2); await pasang(admin, slot, a, [WAS, BAR]); await pasang(admin, slot, b, [CAD]); await admin("iv-crew-set", { stage: IV, slotIds: [slot], role: "pj_dalam", nims: [EAR] }); const ear = await orang(EAR), was = await orang(WAS);
    expect("not for somebody who is not examining", (await ear("iv-standin", { stage: IV, slotId: slot, from: EAR })).kode, "bukan_penguji"); expect("steps in", (await ear("iv-standin", { stage: IV, slotId: slot, from: BAR })).s, 200); expect("in the same place", await buka(ear, a), [WAS, EAR]); expect("no longer a PJ", (await ear("iv-standin", { stage: IV, slotId: slot, from: CAD })).kode, "tanpa_hak");
    lembar(a, BAR, PARAM); expect("a sheet that was sent still counts", (await nilai(admin, a)).sheets.length, 1); expect("and opens for who sent it", await buka(await orang(BAR), a), [WAS, EAR]); void was;
  },
  /** B2: out of the slot, the score stays. */
  async tanpaKursi() {
    const { admin, k: [a], slot } = await malam(1); await pasang(admin, slot, a, [WAS, BAR]); lembar(a, WAS, PARAM); lembar(a, BAR, PARAM); const dulu = (await nilai(admin, a)).mean; expect("a score", dulu > 0, true);
    sql(`delete from rec_slot_assignment where candidate_id=${a.id}`); const r = await nilai(admin, a); expect("still there, without a room", [r?.mean === dulu, r?.room, r?.expected], [true, null, 2]); expect("Cutting too", (await admin(`results?stage=${IV}`)).rows.find((x) => x.id === a.id)?.iv?.mean, dulu);
    expect("the committee opens it, so does who sent it", [Array.isArray(await buka(admin, a)), Array.isArray(await buka(await orang(WAS), a)), await buka(await orang(CAD), a)], [true, true, 403]);
  },
  /** B3: the form is the one the interview started with. */
  async formulirBerubah() {
    const { admin, k: [a, b], slot } = await malam(2); for (const c of [a, b]) await pasang(admin, slot, c, [WAS]); const was = await orang(WAS), kirim = async (c) => { await was("iv-sheet-save", { stage: IV, id: c.id, shared: { start: true, verdict: "lolos", concl: Object.fromEntries(PARAM.map((x) => [x, "Baik."])) }, levels: Object.fromEntries(PARAM.map((x, i) => [x, i ? 4 : 2])) }); return was("iv-sheet-send", { stage: IV, id: c.id }); };
    expect("sent", (await kirim(a)).s, 200); const dulu = (await nilai(admin, a)).mean; await was("iv-sheet-save", { stage: IV, id: b.id, shared: { start: true } });
    expect("the form changes", (await aturan(admin, (v) => { v.params[0].weight -= 5; v.params.push({ ...v.params[1], key: "baru", weight: 5 }); })).s, 200);
    expect("the sent score stays", (await nilai(admin, a)).mean, dulu); expect("and Cutting reads its conclusions by the old form", (await admin(`cutting-detail?stage=${IV}&id=${a.id}`)).iv?.conclusions.length, PARAM.length); expect("a running interview keeps its form", (await was(`iv-sheet?stage=${IV}&id=${b.id}`)).template.params.length, PARAM.length); expect("and can be sent on it", (await kirim(b)).s, 200);
    await admin("iv-sheet-reset", { stage: IV, id: b.id, scope: "all" }); expect("started over: the new form", (await was(`iv-sheet?stage=${IV}&id=${b.id}`)).template.params.length, PARAM.length + 1);
  },
  /** B4: a wrong Gugur is taken back. */
  async batalKasus() {
    const { admin, k: [a, b], slot } = await malam(2); for (const c of [a, b]) { await pasang(admin, slot, c, [WAS]); lembar(c, WAS, PARAM); } const was = await orang(WAS), kasus = async (c) => (await nilai(admin, c)).case?.status ?? null;
    await was("iv-case", { stage: IV, id: a.id, kind: "absen", why: "tanpa" }); expect("Gugur", await kasus(a), "gugur"); expect("taken back", [(await was("iv-case-clear", { stage: IV, id: a.id })).s, await kasus(a)], [200, null]); expect("nothing to take back", (await was("iv-case-clear", { stage: IV, id: a.id })).s, 200);
    expect("the old one can be read back", sql("select count(*) from audit where aksi='rec_iv_kasus_batal'"), "1"); expect("not by somebody else", (await (await orang(CAD))("iv-case-clear", { stage: IV, id: a.id })).kode, "tanpa_hak");
    const susul = shift("Susulan", "12-04", 6, { acara: 13 }); await was("iv-case", { stage: IV, id: b.id, kind: "sakit" }); taruh(b, susul, "panitia", IV); await pasang(admin, susul, b, [WAS]); expect("who sits the Susulan is released there", (await was("iv-case-clear", { stage: IV, id: b.id })).kode, "sudah_susulan");
  },

  /** A sent sheet taken back stays its writer's, also when the CaAs left the shift or somebody took the place meanwhile. */
  async tarikPindah() {
    const { admin, k: [a, b], slot } = await malam(2); for (const c of [a, b]) { await pasang(admin, slot, c, [WAS]); lembar(c, WAS, PARAM); } sql(`insert into rec_sheet_shared (candidate_id,stage,verdict,concl) select id,'${IV}','lolos','${JSON.stringify(Object.fromEntries(PARAM.map((x) => [x, "Baik."])))}' from rec_candidate where id in (${a.id},${b.id})`);
    const was = await orang(WAS); sql(`delete from rec_slot_assignment where candidate_id=${a.id}`); await pasang(admin, slot, b, [BAR]);
    for (const c of [a, b]) { expect("taken back", (await was("iv-sheet-reopen", { stage: IV, id: c.id })).s, 200); expect("still opens", Array.isArray(await buka(was, c)), true); expect("sent again", (await was("iv-sheet-send", { stage: IV, id: c.id })).s, 200); expect("the score counts", (await nilai(admin, c))?.sheets.length, 1); }
  },
  /** A pair of a CaAs who moved away gives no rights over the others of that shift. */
  async bekas() {
    const { admin, k: [a, b], slot } = await malam(2), lain = shift("R2"); await pasang(admin, slot, a, [WAS]); await pasang(admin, slot, b, [CAD]); const was = await orang(WAS), tandai = async (c) => { const r = await was("attend-manual", { id: c.id, event: 12, reason: "QR rusak" }); return r.kode ?? r.s; };
    const [dok] = sql(`insert into rec_document (candidate_id,kind,r2_key,size,sha256) values (${b.id},'cv','uji/${b.id}',10,'x') on conflict (candidate_id,kind) do update set note=null returning id`).split("\n"), berkas = async () => (await was(`berkas?id=${dok}`)).kode === "tanpa_hak" ? "tanpa_hak" : "boleh";
    expect("while in the room", [await tandai(b), await berkas()], [200, "boleh"]); sql(`delete from rec_attendance where candidate_id=${b.id}`); await pindah(admin, a, lain); expect("after their CaAs left", [await tandai(b), await berkas()], ["tanpa_hak", "tanpa_hak"]);
    await admin("iv-crew-set", { stage: IV, slotIds: [slot], role: "pj_dalam", nims: [WAS] }); expect("and may step in there", (await was("iv-standin", { stage: IV, slotId: slot, from: CAD })).s, 200);
  },
  /** Starting a sheet over leaves the committee's notes. */
  async resetCatatan() {
    const { admin, k: [a], slot } = await malam(1); await pasang(admin, slot, a, [WAS]); const was = await orang(WAS); await was("iv-catatan-save", { stage: IV, id: a.id, note: "Datang rapi" }); await was("iv-sheet-save", { stage: IV, id: a.id, shared: { start: true, other: "Isi lembar", verdict: "lolos" } });
    await admin("iv-sheet-reset", { stage: IV, id: a.id, scope: "all" }); const r = await admin(`iv-catatan?stage=${IV}&id=${a.id}`), l = await was(`iv-sheet?stage=${IV}&id=${a.id}`); expect("the note stays", r.catatan?.notes.map((x) => x.text), ["Datang rapi"]); expect("the sheet is empty", [l.shared?.other ?? "", l.shared?.verdict ?? null, l.shared?.startedAt ?? null], ["", null, null]);
  },
  /** Two people save the same setting at once: whoever read it before the other wrote is told, nothing is wiped. */
  async bersamaan() {
    const { admin } = await malam(1), baca = async () => (await admin("settings")).settings.find((x) => x.key === IV), s0 = await baca(), v = (n) => ({ ...s0.value, minutes: n });
    expect("the first", (await admin("setting-save", { key: IV, value: v(41), at: s0.at })).s, 200); const r = await admin("setting-save", { key: IV, value: v(42), at: s0.at }); expect("the second is told", [r.s, r.kode, (await baca()).value.minutes], [409, "setelan_berubah", 41]);
    const s1 = await baca(), dua = await Promise.all([43, 44].map((n) => admin("setting-save", { key: IV, value: v(n), at: s1.at }))); expect("of two at once, one", dua.map((x) => x.s).sort(), [200, 409]); expect("without it, as before", (await admin("setting-save", { key: IV, value: v(45) })).s, 200);
  },
  /** An answer typed before Mulai keeps its question, also when the committee deletes that question. */
  async sebelumMulai() {
    const { admin, k: [a], slot } = await malam(1); await pasang(admin, slot, a, [WAS]); const was = await orang(WAS), q = (await admin("settings")).settings.find((x) => x.key === IV).value.questions[0].id, tulis = (answers) => was("iv-sheet-save", { stage: IV, id: a.id, shared: { answers } });
    await tulis({ _lab: "1" }); expect("a mark of one's own keeps no form", sql(`select (form is null)::text from rec_sheet_shared where candidate_id=${a.id}`), "true"); await tulis({ [q]: "Sebelum" }); await aturan(admin, (v) => { v.questions = v.questions.filter((x) => x.id !== q); }); await tulis({ [q]: "Sebelum dan sesudah" });
    expect("all of it is stored", sql(`select answers->>'${q}' from rec_sheet_shared where candidate_id=${a.id}`), "Sebelum dan sesudah");
  },
});
