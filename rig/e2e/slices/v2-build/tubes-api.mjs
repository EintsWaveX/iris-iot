// The server behind Tubes before anybody is scored: groups, topics, tables, and what may not be lost.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/tubes-api.mjs [scenario ...]
import { expect, run, sql } from "./kit.mjs";
import { api, sebagai } from "./caas-kit.mjs";
import { awal, BAR, CAD, grup, jam, lembarSql, orang, papan, presentasi, satu, T, topik, WAS, ya } from "./tubes-kit.mjs";

const nama = async (ke) => (await papan(ke)).teams.map((t) => t.name);
const tim = async (ke, id) => (await papan(ke)).teams.find((t) => t.id === id);
const atur = (ke, b) => ke("tubes-team-admin", b);
const uji = (ke, teamId, nims, dari = []) => ke("tubes-penguji", { teamId, nims, dari });
const giliran = async (ke, id) => (await ke("tubes-giliran")).groups?.find((g) => g.id === id);
const caas = async (k) => { const { cookie } = await api("account-signin", { nim: k.nim, kode: k.kode }); return (await api("tubes", undefined, cookie)).team; };
// The database keeps the keys of an object in its own order.
const urut = (v) => (Array.isArray(v) ? v.map(urut) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, urut(v[k])])) : v);
const DESK = { deskripsi: "Menyiram tanaman sendiri.", usulan: ["Tambah sensor hujan."], request: ["Kirim data tiap menit."], qna: [] };
const seat = (c) => sql(`select slot_id||':'||id from rec_slot_assignment where candidate_id=${c.id} and stage='${T}'`);

await run({
  async grup() {
    const { admin, k } = await awal(); const r = await ya(admin, "tubes-team-auto"); expect("everybody has a group", [r.made, (await papan(admin)).candidates.filter((c) => !c.teamId).length], [3, 0]); expect("numbered", (await nama(admin)).sort(), ["Kelompok 1", "Kelompok 2", "Kelompok 3"]);
    const dua = (await papan(admin)).teams.find((t) => t.name === "Kelompok 2"); await ya(admin, "tubes-team-admin", { op: "disband", teamId: dua.id }); await ya(admin, "tubes-team-admin", { op: "make", candidateId: dua.members[0].candidateId }); expect("the free number is used again", (await nama(admin)).sort(), ["Kelompok 1", "Kelompok 2", "Kelompok 3"]);
    const b = await papan(admin), sisa = b.candidates.find((c) => !c.teamId), [x, y] = b.teams, dua2 = await Promise.all([x, y].map((t) => atur(admin, { op: "add", teamId: t.id, candidateId: sisa.id }))); expect("two adds at once: one group has them", dua2.map((q) => q.kode ?? q.s).sort(), [200, "sudah_punya_tim"]);
    expect("an Asisten may not", (await (await (await import("./tubes-kit.mjs")).orang(WAS))("tubes-team-auto", {})).kode, "tanpa_hak"); void k;
  },
  /** Presentasi has its own sheet now: the interview engine no longer knows the stage. */
  async mesinLama() {
    const { admin, k: [a] } = await presentasi(), q = `stage=tubes&id=${a.id}`, b = { stage: T, id: a.id };
    const baca = await Promise.all([`iv-crew?${q}`, `iv-mine?${q}`, `iv-nilai?${q}`, `iv-sheet?${q}`, `iv-catatan?${q}`].map(async (x) => (await admin(x)).s)); expect("nothing to read", baca, [400, 400, 400, 400, 400]);
    const tulis = []; for (const [x, y] of [["iv-crew-set", { slotId: 1, crew: [] }], ["iv-pair", { pairs: [{ slotId: 1, id: a.id, nims: [WAS] }] }], ["iv-sheet-save", { levels: {} }], ["iv-sheet-send", {}], ["iv-sheet-reopen", {}], ["iv-sheet-reset", { scope: "all" }], ["iv-case", { kind: "telat", minutes: 5 }], ["iv-case-clear", {}]]) tulis.push((await admin(x, { ...b, ...y })).s); expect("nothing to write", tulis, Array(8).fill(400));
  },
  async pemimpin() {
    const { admin, k, g: [satuG] } = await presentasi(), lama = seat(k[0]); expect("the leader changes though the order is made", (await atur(admin, { op: "leader", teamId: satuG, candidateId: k[1].id })).s, 200); expect("the turn stays, in its place", [seat(k[1]), seat(k[0])], [lama, ""]);
    expect("the board still has it", (await tim(admin, satuG)).table?.pos, 0);
  },
  async meja() {
    const { admin, g, meja } = await presentasi(), urut = async () => (await papan(admin)).tables.map((t) => t.teamIds);
    await ya(admin, "tubes-tables-make", { tables: 3 }); expect("one more table, the others as they were", await urut(), [[g[0], g[2]], [g[1]], []]); await ya(admin, "tubes-tables-make", { tables: 2 }); expect("an empty one goes", await urut(), [[g[0], g[2]], [g[1]]]);
    const r = await admin("tubes-tables-make", { tables: 1 }); expect("not one with a group", [r.s, r.kode, r.meja], [409, "meja_terisi", ["Meja 2"]]);
    expect("an old screen is told", (await admin("tubes-order-set", { slotId: meja[0], teamIds: [g[2], g[0]], dari: [g[0]] })).kode, "berubah"); expect("nothing moved", (await urut())[0], [g[0], g[2]]);
    await ya(admin, "tubes-order-set", { slotId: meja[0], teamIds: [g[2], g[0]], dari: [g[0], g[2]] }); expect("the order turns round", (await urut())[0], [g[2], g[0]]);
    await ya(admin, "tubes-order-set", { slotId: meja[1], teamIds: [g[1], g[2]], dari: [g[1]] }); expect("a group moves to the other table", await urut(), [[g[0]], [g[1], g[2]]]);
    const v = structuredClone((await admin("settings")).settings.find((x) => x.key === "tubesNilai").value); v.minutes = 60; v.henti = 60; v.jeda = 60; await ya(admin, "setting-save", { key: "tubesNilai", value: v }); const t = (await papan(admin)).tables[1]; expect("a turn past the end of the evening is named", t.lewat, 1);
    const w = await Promise.all([admin("tubes-order-deal", {}), admin("tubes-order-deal", {})]); expect("two deals at once: each group once", [w.map((x) => x.s), (await urut()).flat().sort()], [[200, 200], [...g].sort()]);
  },
  async topik() {
    const { admin, k } = await awal(3); await topik(admin); const [g] = await grup(admin, k, [3]); await ya(admin, "tubes-draw"); const t = await tim(admin, g); expect("it has a topic", t.drawn, true);
    await ya(admin, "tubes-topic-delete", { id: t.topicId }); const u = await tim(admin, g); expect("its topic is deleted: it waits for the wheel again", [u.topicId, u.drawn], [null, false]); expect("and the wheel finds it", (await admin("tubes-roulette", {})).pick?.teamId, g);
    const { id, title, brief, cap } = (await papan(admin)).topics[0], dari = { title, brief, cap }; await ya(admin, "tubes-topic-save", { id, title, brief: "Tulisan teman.", cap, dari }); expect("a stale text does not go over a colleague's", [(await admin("tubes-topic-save", { id, title, brief: "Tulisanku.", cap, dari })).kode, (await papan(admin)).topics[0].brief], ["berubah", "Tulisan teman."]); expect("a topic that is gone", (await admin("tubes-topic-save", { id: 999999, title, brief, cap, dari })).kode, "tidak_ada");
  },
  /** Taking a CaAs out of the edition never takes a whole group along. */
  async hapusPemimpin() {
    const { admin, k, g } = await presentasi(); lembarSql(g[0], WAS); sql(`update rec_stage_result set opened_at=null where candidate_id=${k[0].id}`); const r = await admin("candidate-delete", { id: k[0].id }); expect("who leads a group stays, and why", [r.s, r.kode, satu("select count(*) from rec_team_sheet"), (await tim(admin, g[0])).size], [409, "pimpin_kelompok", "1", 4]);
    await ya(admin, "tubes-team-admin", { op: "leader", teamId: g[0], candidateId: k[1].id }); expect("with another leader they may go, the group stays", [(await admin("candidate-delete", { id: k[0].id })).s, (await tim(admin, g[0])).size, satu("select count(*) from rec_team_sheet")], [200, 3, "1"]);
  },
  /** The evening moves in the Kalender: tables, turns and what the CaAs reads go along. */
  async geser() {
    const { admin, k, g } = await presentasi(), acara = (await admin("calendar")).events.find((e) => e.id === 18), lama = (await giliran(admin, g[2])).giliran; expect("the evening as it was", lama[0], "2026-12-18T11:50:00.000Z");
    const r = await admin("event-move", { id: 18, startsOn: "2026-12-19", endsOn: "2026-12-19", versi: acara.versi, confirm: true }); expect("moved", r.s, 200); expect("every turn a day later, in the same order", [(await giliran(admin, g[2])).giliran[0], (await caas(k[0])).turn.startsAt], ["2026-12-19T11:50:00.000Z", "2026-12-19T11:30:00.000Z"]);
  },
  /** A mentor or the PJ of the evening may be outside the committee: what they are shown, they can open. */
  async berkasMentor() {
    const { admin, g } = await presentasi(); sql(`insert into rec_tubes_file (team_id,part,kind,key,url,name,size,by) values (${g[0]},'demo','link',null,'https://contoh.test/demo','demo',0,'uji')`); const cad = await orang(CAD), buka = async () => (await cad(`tubes-file?team=${g[0]}&part=demo`)).s; expect("a stranger", await buka(), 403);
    await ya(admin, "tubes-team-admin", { op: "mentor", teamId: g[0], mentor: "CAD" }); expect("the mentor", await buka(), 200); await ya(admin, "tubes-team-admin", { op: "mentor", teamId: g[0], mentor: "" }); await ya(admin, "tubes-pj", { nims: [CAD], dari: [] }); expect("the PJ", await buka(), 200);
  },
  /** In practice a CaAs may change groups freely: the old group's turn goes with it. */
  async latihanPindah() {
    const { k } = await presentasi(); void k; const o = await sebagai("asisten"), l = await o("latihan-masuk", { as: "asisten" }), ke = (aksi, body) => api(aksi, body, `${o.cookie}; ${l.cookie}`); const b = await ke("tubes-board"); expect("groups to practise with", b.teams?.length > 1, true); const [x, y] = b.teams, ketua = x.members.find((m) => m.leader).candidateId;
    expect("tables in practice", (await ke("tubes-tables-make", { tables: 1 })).s, 200); expect("an order", (await ke("tubes-order-deal", {})).s, 200); expect("the leader of a group joins another", (await ke("tubes-team-admin", { op: "add", teamId: y.id, candidateId: ketua })).s, 200); expect("no seat without a group", satu(`select count(*) from rec_slot_assignment a join rec_candidate c on c.id=a.candidate_id where c.edition_id=2 and a.stage='tubes' and a.candidate_id not in (select leader_id from rec_team where edition_id=2)`), "0");
  },
  async bernilai() {
    const { admin, k, g } = await presentasi(); lembarSql(g[0], WAS, { g: { kreativitas: 90 }, b: 0, m: { [k[1].id]: { p: 65, k: 80 } }, cek: [], tanya: [], note: "" });
    expect("a group with a sent sheet stays", [(await atur(admin, { op: "disband", teamId: g[0] })).kode, !!(await tim(admin, g[0]))], ["ada_nilai", true]); expect("and a member with levels", (await atur(admin, { op: "remove", teamId: g[0], candidateId: k[1].id })).kode, "ada_nilai"); expect("one without may go", (await atur(admin, { op: "remove", teamId: g[0], candidateId: k[2].id })).s, 200);
    sql(`update rec_team_sheet set sent_at=null`); expect("a draft holds nobody", (await atur(admin, { op: "disband", teamId: g[0] })).s, 200); expect("and goes with its group", satu("select count(*) from rec_team_sheet"), "0");
  },
  /** Who withdrew is no member any more: not for the size, not for a new leader; a group they led is told. */
  async mundurCaas() {
    const { admin, k, g } = await presentasi(); sql(`update rec_candidate set status='withdrawn' where id=${k[1].id}`); const t = await tim(admin, g[0]); expect("three are left", [t.size, t.members.some((m) => m.candidateId === k[1].id)], [3, false]);
    sql(`update rec_candidate set status='withdrawn' where id=${k[0].id}`); expect("the group of a leader who left keeps its turn", [(await tim(admin, g[0])).size, (await tim(admin, g[0])).table?.pos], [2, 0]);
  },
  async mundur() {
    const { admin, k, g } = await presentasi(); lembarSql(g[0], WAS); sql(`insert into rec_team_examiner (team_id,asisten_nim,pos) values (${g[0]},'${WAS}',0)`); sql(`update rec_tubes_state set plot_locked_at=now(), plot_locked_by='${WAS}'`);
    expect("the question before it counts their sheet", (await admin("cut-unlock-force", { stage: "wawancara", confirm: "wawancara", preview: true })).counts?.sheets, 1); expect("Wawancara is open again", (await admin("cut-unlock-force", { stage: "wawancara", confirm: "wawancara" })).s, 200); expect("no group, sheet, examiner or lock is left", [satu("select count(*) from rec_team where edition_id=1"), satu("select count(*) from rec_team_sheet"), satu("select count(*) from rec_team_examiner"), satu("select count(*) from rec_tubes_state where edition_id=1 and plot_locked_at is not null")], ["0", "0", "0", "0"]); void k;
  },
  /** The parts of the submission: a deleted middle one frees its key. */
  async caas() {
    const { admin, k, g } = await presentasi(); await ya(admin, "tubes-tables-make", { tables: 2 }); jam("12-18T18:21"); const { cookie } = await api("account-signin", { nim: k[2].nim, kode: k[2].kode }), r = await api("tubes", undefined, cookie); expect("a CaAs reads their group and turn", [r.team?.name, r.team?.size, r.team?.turn?.table], ["Kelompok 1", 4, "Meja 1"]); expect("and nothing of the committee", /tanya|penguji|sepakat/.test(JSON.stringify(r)), false); void g;
  },
  /** Who examines whom: by NIM, in order, never over a colleague's choice, and not away from scores. */
  async penguji() {
    const { admin, g } = await presentasi(); expect("two examiners, in this order", [(await uji(admin, g[0], [WAS, BAR])).s, (await tim(admin, g[0])).penguji], [200, [WAS, BAR]]); expect("the turn has its hours", (await tim(admin, g[2])).giliran, ["2026-12-18T11:50:00.000Z", "2026-12-18T12:10:00.000Z"]);
    expect("an old screen is told", (await uji(admin, g[0], [CAD], [WAS])).kode, "berubah"); expect("not twice the same", (await uji(admin, g[0], [WAS, WAS], [WAS, BAR])).kode, "data_salah"); expect("not a stranger", (await uji(admin, g[0], ["123"], [WAS, BAR])).kode, "bukan_asisten"); expect("a group that is gone", (await uji(admin, 999999, [WAS])).kode, "tidak_ada");
    lembarSql(g[0], WAS); expect("who sent scores stays", (await uji(admin, g[0], [BAR], [WAS, BAR])).kode, "ada_nilai"); await ya(admin, "tubes-penguji", { teamId: g[0], nims: [CAD, WAS], dari: [WAS, BAR] }); expect("the other changes", (await tim(admin, g[0])).penguji, [CAD, WAS]);
    expect("an Asisten may not", (await uji(await orang(WAS), g[1], [WAS])).kode, "tanpa_hak"); const b = await papan(admin); expect("everybody who may examine is on the board", [b.asisten.some((a) => a.nim === WAS && a.kode === "WAS"), b.rights.penguji], [true, true]);
  },
  /** The lock: only when nothing is missing, and then nothing moves. */
  async kunciPlot() {
    const { admin, g, meja } = await presentasi(); await uji(admin, g[0], [WAS, BAR]); await uji(admin, g[1], [WAS, CAD]); const r = await admin("tubes-plot-lock", { on: true }); expect("refused with the list", [r.s, r.kode, r.list], [409, "masalah", [{ jenis: "bentrok", siapa: WAS, grup: [g[0], g[1]] }, { jenis: "kurang", grup: [g[2]], n: 2 }]]); expect("the board has the same", (await papan(admin)).masalah, r.list);
    await uji(admin, g[1], [CAD, "999000000001"], [WAS, CAD]); await uji(admin, g[2], [WAS, BAR]); await ya(admin, "tubes-plot-lock", { on: true }); const b = await papan(admin); expect("locked, by whom", [b.plot.by, b.masalah], ["RKO", []]);
    expect("nothing moves any more", [(await uji(admin, g[0], [CAD], [WAS, BAR])).kode, (await admin("tubes-order-set", { slotId: meja[0], teamIds: [g[2], g[0]], dari: [g[0], g[2]] })).kode, (await admin("tubes-order-deal", {})).kode, (await admin("tubes-tables-make", { tables: 3 })).kode], ["terkunci", "terkunci", "terkunci", "terkunci"]);
    await ya(admin, "tubes-plot-lock", { on: false }); expect("open again", [(await papan(admin)).plot, (await uji(admin, g[0], [CAD, BAR], [WAS, BAR])).s], [null, 200]); expect("an Asisten may not", (await (await orang(WAS))("tubes-plot-lock", { on: true })).kode, "tanpa_hak");
    await uji(admin, g[0], [WAS, BAR], [CAD, BAR]); await ya(admin, "tubes-plot-lock", { on: true }); sql(`insert into rec_stage_sent (edition_id,stage,sent_by) values (1,'${T}','${WAS}')`); expect("not after the recap went on", (await admin("tubes-plot-lock", { on: false })).kode, "tahap_terkirim");
  },
  /** Who came: a scan counts by itself, what somebody writes counts more. */
  async hadir() {
    const { admin, k, g } = await presentasi(); await uji(admin, g[0], [WAS, BAR]); const was = await orang(WAS), siapa = async () => (await giliran(was, g[0])).anggota.map((a) => a.hadir), tulis = (ke, id, hadir, dari = null, teamId = g[0]) => ke("tubes-hadir", { teamId, id, hadir, dari });
    expect("nobody noted yet", await siapa(), [null, null, null, null]); sql(`insert into rec_attendance (candidate_id,event_id,via) values (${k[0].id},18,'qr')`); sql(`insert into rec_attendance (candidate_id,event_id,via) values (${k[2].id},18,'uji')`); expect("a scan counts, one of the test mode does not", await siapa(), ["hadir", null, null, null]);
    await ya(was, "tubes-hadir", { teamId: g[0], id: k[1].id, hadir: "izin", dari: null }); await ya(was, "tubes-hadir", { teamId: g[0], id: k[0].id, hadir: "alpa", dari: "hadir" }); expect("written over the scan", await siapa(), ["alpa", "izin", null, null]); expect("the committee reads it", (await tim(admin, g[0])).members.map((m) => m.hadir), ["alpa", "izin", null, null]);
    expect("an old screen is told", (await tulis(was, k[1].id, "hadir")).kode, "berubah"); await ya(was, "tubes-hadir", { teamId: g[0], id: k[0].id, hadir: null, dari: "alpa" }); expect("taken back: the scan again", (await siapa())[0], "hadir");
    expect("not of another group", [(await tulis(was, k[4].id, "hadir", null, g[1])).kode, (await tulis(was, k[4].id, "hadir")).kode], ["tanpa_hak", "tidak_ada"]); expect("a word that does not exist", (await tulis(was, k[2].id, "telat")).kode, "data_salah");
    sql(`insert into rec_stage_sent (edition_id,stage,sent_by) values (1,'${T}','${WAS}')`); expect("not after the recap went on", (await tulis(was, k[2].id, "hadir")).kode, "tahap_terkirim"); sql("delete from rec_stage_sent where stage='tubes'");
    jam("12-17T09:00"); const w = await orang(WAS); expect("nobody was there before the day", (await tulis(w, k[2].id, "hadir")).kode, "belum_buka"); expect("a leave can be known before", (await tulis(w, k[2].id, "izin")).s, 200);
  },
  /** What the group builds, and the questions about it: written by its examiners, its mentor or the committee. */
  async deskripsi() {
    const { admin, k, g } = await presentasi(); await uji(admin, g[0], [WAS, BAR]); await ya(admin, "tubes-team-admin", { op: "mentor", teamId: g[0], mentor: "cad" }); const [was, cad, ear] = [await orang(WAS), await orang(CAD), await orang((await import("./tubes-kit.mjs")).EAR)], desk = (ke, isi, dari = null, bagian = "deskripsi", teamId = g[0]) => ke("tubes-desk", { teamId, bagian, isi, dari });
    expect("the examiner writes it", (await desk(was, { ...DESK, usulan: [" Tambah sensor hujan. ", ""] })).s, 200); expect("trimmed, without empty lines", urut((await giliran(was, g[0])).deskripsi), urut(DESK)); const v2 = { ...DESK, qna: ["Boleh pakai baterai."] }; expect("an old screen is told", (await desk(cad, v2)).kode, "berubah"); expect("the mentor too, by code", (await desk(cad, v2, DESK)).s, 200);
    const tanya = [{ id: "t1", prio: "wajib", text: { id: "Kenapa pompa diatur waktu?", en: "Why is the pump timed?" }, cari: { id: "", en: "" } }]; expect("questions of their own", [(await desk(was, tanya, null, "tanya")).s, urut((await giliran(was, g[0])).tanya)], [200, urut(tanya)]); expect("not longer than it may be", (await desk(was, { ...DESK, deskripsi: "x".repeat(4001) }, v2)).kode, "data_salah"); expect("another Asisten may not", [(await desk(ear, DESK, v2)).kode, await giliran(ear, g[0])], ["tanpa_hak", undefined]);
    const t = await caas(k[2]); expect("the group reads the description", urut(t.deskripsi), urut(v2)); expect("and its mentor", t.mentor, "cad"); expect("never the questions", JSON.stringify(t).includes("pompa"), false);
  },
  /** Who reads what. */
  async rahasia() {
    const { admin, k, g } = await presentasi(); await uji(admin, g[0], [WAS, BAR]); await uji(admin, g[2], [WAS, BAR]); await uji(admin, g[1], [CAD, "999000000001"]); lembarSql(g[0], BAR); lembarSql(g[0], WAS, undefined, false); sql(`insert into rec_tubes_file (team_id,part,kind,url,name,size,by) values (${g[0]},'demo','link','https://contoh.id/demo','Link',0,'${k[0].nim}')`); sql(`update rec_team set drawn_at=null where id=${g[2]}`);
    const was = await orang(WAS), cad = await orang(CAD), r = await was("tubes-giliran"); expect("only the own groups, by hour", [r.panitia, r.groups.map((x) => x.id), r.groups.map((x) => x.periksa)], [false, [g[0], g[2]], [true, true]]); expect("the own sheet, begun", r.groups[0].sheet, { sent: false }); expect("nothing of the other's", /"g":|kreativitas|"b":0/.test(JSON.stringify(r)), false); expect("a topic the wheel did not show yet", [!!r.groups[0].topic, r.groups[1].topic], [true, null]);
    expect("the files of the own group", [(await was(`tubes-file?team=${g[0]}&part=demo`)).url, (await cad(`tubes-file?team=${g[0]}&part=demo`)).kode], ["https://contoh.id/demo", "tanpa_hak"]); const a = await admin("tubes-giliran"); expect("the committee: all, by hour and table", [a.panitia, a.groups.map((x) => x.id), a.groups[0].periksa], [true, [g[0], g[1], g[2]], false]);
    expect("the mentor of an open plotting", (await caas(k[0])).mentor, ""); await ya(admin, "tubes-plot-lock", { on: true }); const t = await caas(k[0]); expect("the examiners once it is locked", t.mentor, "WAS, BAR"); expect("no score, no question", /tanya|sheet|kreativitas|sepakat/.test(JSON.stringify(t)), false);
  },
  /** The PJ of the evening: in the room for every group, so they note who came; the scores are not theirs. */
  async pj() {
    const { admin, k, g } = await presentasi(); await ya(admin, "tubes-pj", { nims: [CAD], dari: [] }); expect("on the board", (await papan(admin)).pj, [CAD]); expect("an old screen is told", (await admin("tubes-pj", { nims: [BAR], dari: [] })).kode, "berubah"); expect("an Asisten may not", (await (await orang(WAS))("tubes-pj", { nims: [WAS], dari: [CAD] })).kode, "tanpa_hak");
    const cad = await orang(CAD), r = await cad("tubes-giliran"); expect("sees every group and may note who came, no more", [r.pj.map((x) => x.kode), r.groups.map((x) => [x.periksa, x.catat, x.tulis, x.tanya])], [["CAD"], g.map(() => [false, true, false, null])]); await ya(cad, "tubes-hadir", { teamId: g[1], id: k[4].id, hadir: "hadir", dari: null });
    await ya(admin, "tubes-tables-make", { tables: 3 }); await ya(admin, "tubes-tables-make", { tables: 2 }); expect("stays when the tables change", (await papan(admin)).pj, [CAD]);
  },
});
