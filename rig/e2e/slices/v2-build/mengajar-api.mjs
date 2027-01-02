// The server behind Mengajar: variant letters, arrivals, the jobs of a session, one send per pair, and the recap that goes to the Cutting.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/mengajar-api.mjs [scenario ...]
import { readFileSync } from "node:fs";
import { expect, kue, rig, run, sql, start, txt, until } from "./kit.mjs";
import { api, hasil, sebagai } from "./caas-kit.mjs";
import { atur, BAR, buka, CAD, EAR, huruf, jam, kasus, kirim, lembar, M, malam, orang, pasang, peran, sesi, taruh, tulis, WAS } from "./ajar-kit.mjs";
import { shift } from "./iv-kit.mjs";

const papan = async (ke, slot) => (await ke(`iv-crew?stage=${M}`)).slots.find((x) => x.id === slot);
const baris = async (ke, slot, c) => (await papan(ke, slot)).booths.find((x) => x.id === c.id);
/** A CaAs signed in now: the sign-in of the kit is hours old after the clock moved. */
const masuk = async (c) => { const { cookie } = await api("account-signin", { nim: c.nim, kode: c.kode }); return { cookie, ke: (aksi) => api(aksi, undefined, cookie) }; };
const pindah = (ke, c, x) => ke("slot-set", { op: "move", stage: M, candidateId: c.id, ...x });

await run({
  /** Migration 0080 on rows as v1 wrote them: a panel becomes everybody's pair, a sent sheet stays in, a locked stage counts as sent. */
  async pindahan() {
    const { k: [a, b], s } = await malam(2); sql(`insert into rec_slot_examiner (slot_id,asisten_nim,role,pos) values (${s},'${WAS}','penguji',0),(${s},'${BAR}','penguji',1),(${s},'${EAR}','pj_dalam',0)`); sql(`insert into rec_sheet (candidate_id,stage,grader_nim,levels,sent_at) values (${a.id},'${M}','${WAS}','{"materi":4}','2026-12-22T19:00+07'),(${a.id},'${M}','${BAR}','{"materi":3}','2026-12-22T19:05+07'),(${b.id},'${M}','${WAS}','{}',null)`); sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked,locked_at,locked_by) values (${a.id},'${M}','lolos',true,'2027-01-05T20:00+07','999000000001')`);
    const m = readFileSync("../../apps/web/drizzle/0080_rec_mengajar.sql", "utf8"); for (const q of m.split("--> statement-breakpoint").filter((x) => /INSERT|DELETE FROM/.test(x))) sql(q);
    expect("both of the panel for each CaAs", sql(`select string_agg(asisten_nim,',' order by pos) from rec_pair where slot_id=${s} group by candidate_id`).split("\n"), [`${WAS},${BAR}`, `${WAS},${BAR}`]); expect("the PJ stay", sql(`select role from rec_slot_examiner where slot_id=${s}`), "pj_dalam"); expect("the sent sheet is in, by the last", sql(`select candidate_id||' '||sent_by from rec_sheet_shared where stage='${M}'`), `${a.id} ${BAR}`); expect("the levels are kept", sql(`select levels->>'materi' from rec_sheet where grader_nim='${WAS}' and candidate_id=${a.id}`), "4"); expect("and the recap went", sql(`select sent_by from rec_stage_sent where stage='${M}' and edition_id=1`), "999000000001");
  },
  async varian() {
    const { admin, k: [a, b, c], s } = await malam(3), set = (x) => admin("mg-varian", x);
    expect("one letter by hand", [(await set({ id: a.id, slotId: s, huruf: "B", dari: null })).s, huruf(a)], [200, "B"]); expect("an old screen is told", (await set({ id: a.id, slotId: s, huruf: "C", dari: null })).kode, "berubah"); expect("no letter of ours", (await set({ id: a.id, slotId: s, huruf: "Z", dari: "B" })).s, 400);
    const r = await set({ bagi: true }); expect("the other two get theirs", [r.s, r.n, huruf(a), new Set([a, b, c].map(huruf)).size], [200, 2, "B", 3]); expect("nothing left to deal", (await set({ bagi: true })).n, 0);
    expect("on the board, with who placed them", [(await baris(admin, s, a)).varian, (await baris(admin, s, a)).via], ["B", "self"]);
    const dua = sesi("12-23"); await pindah(admin, a, { toSlot: dua }); expect("the letter goes with them", huruf(a), "B"); await set({ id: b.id, slotId: s, huruf: "B", dari: huruf(b) }); await pindah(admin, b, { toSlot: dua }); expect("not to a session where it is taken", huruf(b), "");
    expect("an Asisten may not", (await (await orang(WAS))("mg-varian", { bagi: true })).kode, "tanpa_hak");
    const lama = sesi("12-21"); taruh(c, lama, "self", M); sql(`update rec_slot_assignment set varian=null where candidate_id=${c.id}`); await set({ bagi: true }); expect("a session that is over is left alone", [huruf(b) !== "", huruf(c)], [true, ""]);
  },
  /** Off at random: in order of the list. */
  async urut() {
    const { admin, k } = await malam(3); expect("saved", (await atur(admin, (v) => { v.ajar.acak = false; v.ajar.varian = "CDE"; })).s, 200); await admin("mg-varian", { bagi: true }); expect("in order", k.map(huruf), ["C", "D", "E"]);
  },
  async datang() {
    const { admin, k: [a, b, c], s } = await malam(3), lihat = async (x) => { const r = await baris(admin, s, x); return [!!r.here, r.case?.status ?? null]; }; await pasang(admin, s, a, [WAS]); await peran(admin, s, "pj_luar", [EAR]); const [ear, bar, was] = [await orang(EAR), await orang(BAR), await orang(WAS)];
    expect("PJ Shift signs in by hand", [(await ear("attend-manual", { id: a.id, event: 22 })).s, await lihat(a)], [200, [true, null]]); expect("three minutes late is fine", [(await kasus(ear, b, { kind: "telat", minutes: 3 })).outcome.status, await lihat(b)], [null, [false, null]]);
    expect("six is not, whatever the reason", [(await kasus(ear, b, { kind: "telat", minutes: 6, why: "akademik" })).outcome.status, await lihat(b)], ["gugur", [false, "gugur"]]); expect("taken back", [(await ear("iv-case-clear", { stage: M, id: b.id })).s, await lihat(b)], [200, [false, null]]);
    expect("excused with a reason", (await kasus(admin, c, { kind: "absen", why: "sehat" })).outcome.status, "susulan"); expect("without one", (await kasus(admin, c, { kind: "absen", why: "tanpa" })).outcome.status, "gugur"); expect("not a reason of ours", (await kasus(admin, c, { kind: "absen", why: "malas" })).s, 400);
    await atur(admin, (v) => { v.ajar.alasan.push({ key: "malas", label: { id: "Malas", en: "Lazy" } }); }); expect("until it is one", (await kasus(admin, c, { kind: "absen", why: "malas" })).outcome.status, "susulan");
    expect("a stranger may not", [(await kasus(bar, b, { kind: "telat", minutes: 2 })).kode, (await bar("attend-manual", { id: b.id, event: 22 })).kode], ["tanpa_hak", "tanpa_hak"]); expect("nor an examiner of another CaAs", (await kasus(was, b, { kind: "telat", minutes: 2 })).kode, "tanpa_hak"); expect("PJ Shift records arrivals, not what happens inside", (await kasus(ear, b, { kind: "sakit" })).kode, "tanpa_hak"); expect("and opens no sheet", (await buka(ear, a)).kode, "tanpa_hak");
  },
  async peran() {
    const { admin, k: [a], s } = await malam(1); await pasang(admin, s, a, [WAS, BAR]); expect("a job of our own list", (await peran(admin, s, "pdd", [CAD])).s, 200); expect("on the board", (await papan(admin, s)).lain, { pdd: [CAD] }); expect("not one we do not have", (await peran(admin, s, "satpam", [CAD])).s, 400); expect("Wawancara has no such job", (await admin("iv-crew-set", { stage: "wawancara", slotIds: [shift("R1")], role: "pdd", nims: [CAD] })).s, 400);
    await peran(admin, s, "pj_dalam", [EAR]); const ear = await orang(EAR); expect("the Backup steps in", [(await ear("iv-standin", { stage: M, slotId: s, from: BAR })).s, (await buka(ear, a)).pair.map((x) => x.nim)], [200, [WAS, EAR]]);
    const t = (await admin(`iv-crew?stage=${M}`)).template; expect("the jobs with their numbers", t.ajar.peran.map((p) => [p.key, p.n]), [["pj_luar", 1], ["pj_dalam", 1], ["pdd", 1]]);
  },
  /** The configuration of a variant is an answer key: the pair of that CaAs and who edits it, nobody else. */
  async rahasia() {
    const { admin, k: [a, b], s } = await malam(2), kunci = "UUID-RAHASIA-9"; await admin("setting-save", { key: "varian", value: { isi: { A: kunci, B: "lain" } } }); await admin("mg-varian", { id: a.id, slotId: s, huruf: "A", dari: null }); await admin("mg-varian", { id: b.id, slotId: s, huruf: "B", dari: null }); await pasang(admin, s, a, [WAS]); await pasang(admin, s, b, [BAR]); await peran(admin, s, "pj_luar", [EAR]);
    const semua = async (nim) => { const ke = await orang(nim), out = []; for (const x of ["settings", `iv-crew?stage=${M}`, `iv-mine?stage=${M}`, `iv-nilai?stage=${M}`, `iv-sheet?stage=${M}&id=${a.id}`, `iv-sheet?stage=${M}&id=${b.id}`]) out.push(JSON.stringify(await ke(x)).includes(kunci)); return out; };
    expect("only on the sheet of their own CaAs", await semua(WAS), [false, false, false, false, true, false]); expect("not for the other pair", (await semua(BAR)).includes(true), false); expect("not for PJ Shift", (await semua(EAR)).includes(true), false); expect("the letter and its text", (await buka(await orang(WAS), a)).varian, { huruf: "A", isi: kunci });
    expect("never in the audit", sql(`select count(*) from audit where detail::text like '%${kunci}%'`), "0"); const c = await masuk(a), lihat = [await c.ke("me"), await c.ke("slots")]; expect("nor for the CaAs", [lihat.map((x) => x.s), JSON.stringify(lihat).includes(kunci)], [[200, 200], false]);
  },
  /** Practice is open to every Asisten, so the real answer key never shows there; its recap goes even with sheets missing. */
  async latihan() {
    const { admin, k: [a] } = await malam(1), kunci = "UUID-RAHASIA-9"; await admin("setting-save", { key: "varian", value: { isi: { A: kunci } } }); const l = await sebagai("latihanPanel"), nilai = async () => (await l("settings")).settings.find((x) => x.key === "varian");
    expect("the live key is not in practice", [(await nilai()).canEdit, (await nilai()).value.isi], [true, {}]); await l("setting-save", { key: "varian", value: { isi: { B: "contoh" } } }); expect("practice has its own", [(await nilai()).value.isi, (await admin("settings")).settings.find((x) => x.key === "varian").value.isi], [{ B: "contoh" }, { A: kunci }]);
    const s = sql(`insert into rec_slot (edition_id,stage,room,starts_at,ends_at,capacity) values (2,'${M}','P313','3026-12-22T18:30+07','3026-12-22T19:45+07',6) returning id`).split("\n")[0], c = sql("select id from rec_candidate where edition_id=2 order by id limit 1"); sql(`delete from rec_slot_assignment where candidate_id=${c} and stage='${M}'`); sql(`insert into rec_slot_assignment (slot_id,candidate_id,stage,via) values (${s},${c},'${M}','auto')`);
    const r = await l("mg-rekap"); expect("a sheet is missing, and it is practice", [r.rows.some((x) => !x.dikirim), r.latihan], [true, true]); expect("it goes to the Cutting all the same", (await l("stage-send", { stage: M, on: true })).s, 200); expect("not the live one", [(await admin("mg-rekap")).latihan ?? false, (await admin("stage-send", { stage: M, on: true })).kode, (await buka(admin, a)).ok], [false, "belum_lengkap", true]);
  },
  /** Opening Tubes again takes Mengajar's sheets away, and with them the mark that its recap was sent. */
  async mundur() {
    const { admin, k: [a], s } = await malam(1); await pasang(admin, s, a, [WAS]); await lembar(await orang(WAS), a); expect("the recap is sent", (await admin("stage-send", { stage: M, on: true })).s, 200);
    sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked,reveal_at) values (${a.id},'tubes','lolos',true,'2026-12-20T12:00+07') on conflict (candidate_id,stage) do update set locked=true, proposal='lolos'`);
    expect("Tubes is open again", (await admin("cut-unlock-force", { stage: "tubes", confirm: "tubes" })).s, 200); expect("nothing of Mengajar is left as sent", sql(`select count(*) from rec_stage_sent where edition_id=1 and stage='${M}'`), "0");
  },
  /** A sheet is never emptied behind a recap that was sent, however close together the two come. */
  async balapan() {
    const { admin, k: [a], s } = await malam(1), was = await orang(WAS); await pasang(admin, s, a, [WAS]); await lembar(was, a); const dua = await sebagai("admin"), hasilnya = [];
    for (let i = 0; i < 16; i++) { const [k] = await Promise.all([admin("stage-send", { stage: M, on: true }), new Promise((r) => setTimeout(r, i % 8)).then(() => dua("iv-sheet-reset", { stage: M, id: a.id, scope: "all" }))]); const ada = sql(`select count(*) from rec_sheet_shared where candidate_id=${a.id} and stage='${M}' and sent_at is not null`); hasilnya.push(k.s === 200 && ada === "0"); await admin("stage-send", { stage: M, on: false }); if (ada === "0") await lembar(was, a); }
    expect("no recap without its sheet", hasilnya.filter(Boolean).length, 0);
  },
  /** On the Susulan day the old case is behind them, and only an arrival of that day counts. */
  async susulan() {
    const { admin, k: [a], s } = await malam(1); await pasang(admin, s, a, [WAS]); expect("came on the 22nd", (await admin("attend-manual", { id: a.id, event: 22 })).s, 200); await kasus(admin, a, { kind: "sakit" }); expect("to the Susulan", (await baris(admin, s, a)).case?.status, "susulan");
    sql(`delete from rec_slot_assignment where candidate_id=${a.id} and stage='${M}'`); const t = sql(`insert into rec_slot (edition_id,stage,event_id,room,starts_at,ends_at,capacity) values (1,'${M}',23,'P313','2026-12-26T18:30+07','2026-12-26T19:45+07',6) returning id`).split("\n")[0]; taruh(a, t, "panitia", M); jam("12-26T18:20"); const ad = await sebagai("admin"); await pasang(ad, +t, a, [WAS]); const was = await orang(WAS);
    const milik = async () => { const b = (await was(`iv-mine?stage=${M}`)).slots.flatMap((x) => x.booths).find((x) => x.candidate?.id === a.id); return [b.here, b.case]; }, lihat = async () => { const b = await baris(ad, +t, a); return [b.here, b.case]; };
    expect("not here yet, and no case, on every page", [await lihat(), await milik(), (await buka(was, a)).here], [[null, null], [null, null], null]); expect("their arrival is taken", (await was("attend-manual", { id: a.id, event: 23 })).s, 200); const x = await lihat(); expect("of today", [x[0]?.slice(0, 10), x[1]], ["2026-12-26", null]);
    expect("the record of the Susulan is still there", sql(`select case_info->>'kind' from rec_sheet_shared where candidate_id=${a.id} and stage='${M}'`), "sakit");
  },
  /** Stopping the clock takes the pauses of the old run along; the answers stay. */
  async jeda() {
    const { admin, k: [a], s } = await malam(1), was = await orang(WAS); await pasang(admin, s, a, [WAS]); await tulis(was, a, { start: true, answers: { "_s:n1": "4", _jeda: JSON.stringify([[1, 600000]]) } }); expect("stopped", (await admin("iv-sheet-reset", { stage: M, id: a.id, scope: "start" })).s, 200); const r = await buka(was, a); expect("no pause left, the score is", [r.shared.startedAt, r.shared.answers._jeda ?? "", r.shared.answers["_s:n1"]], [null, "", "4"]);
  },
  /** Whoever has no session is not forgotten by the recap. */
  async tanpaSesi() {
    const { admin, k: [a, b], s } = await malam(2), was = await orang(WAS); await pasang(admin, s, a, [WAS]); await lembar(was, a); await admin("slot-set", { op: "unseat", stage: M, candidateId: b.id, from: s }); sql(`delete from rec_slot_assignment where candidate_id=${b.id} and stage='${M}'`); sql(`delete from rec_stage_result where candidate_id in (${a.id},${b.id})`); for (const c of [a, b]) for (const t of ["berkas", "tes_tulis", "wawancara", "tubes"]) hasil(c.id, t, "lolos", true);
    const r = await admin("mg-rekap"); expect("one CaAs without a session, and no row", [r.tanpaSesi.length, r.rows.map((x) => x.id)], [1, [a.id]]);
    sql(`delete from rec_slot_assignment where candidate_id=${a.id} and stage='${M}'`); await admin("iv-sheet-reopen", { stage: M, id: a.id }); expect("a sheet taken back stays a row without a seat", (await admin("mg-rekap")).rows.map((x) => [x.id, x.dikirim]), [[a.id, null]]); expect("and holds the recap", (await admin("stage-send", { stage: M, on: true })).kode, "belum_lengkap");
  },
  /** PJ Shift records arrivals: a case of the pair is not theirs to write over. */
  async timpa() {
    const { admin, k: [a], s } = await malam(1); await pasang(admin, s, a, [WAS]); await peran(admin, s, "pj_luar", [EAR]); const [ear, was] = [await orang(EAR), await orang(WAS)]; await kasus(was, a, { kind: "sakit" }); expect("refused", (await kasus(ear, a, { kind: "telat", minutes: 2 })).kode, "tanpa_hak"); expect("the pair's stands", (await baris(admin, s, a)).case, { kind: "sakit", status: "susulan" });
  },
  /** Who examined stays who examined, wherever the CaAs is put later. */
  async pengujinya() {
    const { admin, k: [a], s } = await malam(1); await pasang(admin, s, a, [WAS, BAR]); await lembar(await orang(WAS), a); const siapa = async () => (await admin("mg-rekap")).rows[0].penguji, dulu = await siapa(), dua = sesi("12-23"); expect("both", dulu.length, 2); await pindah(admin, a, { toSlot: dua }); await pasang(admin, dua, a, [CAD]); expect("the same two after a move", (await siapa()).sort(), [...dulu].sort()); expect("on the sheet as well", (await buka(admin, a)).pair.map((x) => x.nim).sort(), [WAS, BAR].sort());
  },
  /** What a CaAs is told: when to come and when it is over; never a letter. */
  async caas() {
    const { admin, k: [a], s } = await malam(1); await admin("mg-varian", { id: a.id, slotId: s, huruf: "B", dari: null }); await atur(admin, (v) => { v.late = 7; }); sql(`delete from rec_stage_result where candidate_id=${a.id}`); for (const t of ["berkas", "tes_tulis", "wawancara", "tubes"]) hasil(a.id, t, "lolos", true);
    const c = await masuk(a), r = await c.ke("slots"), x = r.stages.find((y) => y.stage === M); expect("the rules of coming", x.tata, { datang: 15, late: 7, excuse: 30, bukti: true }); expect("no letter anywhere", /varian/.test(JSON.stringify([r, await c.ke("me")])), false);
    const { p, close } = await start("guest", "/recruitment?tab=jadwal", { wait: ".rk [role=tab]", before: (p) => p.context().addCookies(kue(c.cookie)) }); expect("on their own page", await until(async () => (await txt(p, ".rk-baris li"))?.includes("Datang 15 menit sebelumnya. Terlambat lebih dari 7 menit berarti Gugur. Izin paling lambat 30 menit sebelum sesi, dengan bukti."), true), true); await close();
  },
  async kirim() {
    const { admin, k: [a], s } = await malam(1); await pasang(admin, s, a, [WAS, BAR]); const [was, bar] = [await orang(WAS), await orang(BAR)];
    expect("nothing written", (await kirim(was, a)).kurang, ["verdict"]); await tulis(was, a, { answers: { "_n:1": '{"t":61,"row":"n1","text":"Pembukaannya bagus"}' } }); await tulis(bar, a, { verdict: "ragu", other: "Perlu latihan bicara." });
    await atur(admin, (v) => { v.ajar.aturan = v.ajar.aturan.slice(0, 1); v.ajar.wajibNilai = true; }); expect("the form was kept from the first word on", [(await buka(was, a)).template.ajar.aturan.length > 1, (await buka(was, a)).template.ajar.wajibNilai], [true, false]);
    expect("either of them sends, once for both", [(await kirim(bar, a)).s, (await buka(was, a)).sent.by, (await buka(was, a)).pair.every((p) => p.sent)], [200, "BAR", true]); expect("a second press says so", (await kirim(was, a)).kode, "terkirim");
    expect("closed for both", [(await tulis(was, a, { other: "Diubah" })).kode, (await buka(was, a)).shared.other], ["terkirim", "Perlu latihan bicara."]); expect("they cannot open it again", (await was("iv-sheet-reopen", { stage: M, id: a.id })).kode, "tanpa_hak"); expect("a control seat can", (await admin("iv-sheet-reopen", { stage: M, id: a.id })).s, 200); expect("open", (await tulis(was, a, { other: "Diubah" })).s, 200); expect("and sent again", (await kirim(was, a)).s, 200);
  },
  /** With scores required every row is owed. */
  async wajib() {
    const { admin, k: [a], s } = await malam(1); await atur(admin, (v) => { v.ajar.wajibNilai = true; }); await pasang(admin, s, a, [WAS]); const was = await orang(WAS); await tulis(was, a, { verdict: "cut", answers: { "_s:n1": "3" } }); const r = await kirim(was, a); expect("ten rows open", [r.kode, r.kurang.length, r.kurang.includes("n1")], ["belum_lengkap", 10, false]);
    await tulis(was, a, { answers: Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`_s:n${i + 1}`, "5"])) }); expect("sent", (await kirim(was, a)).s, 200);
  },
  /** Two people type while one of them sends: what was accepted is in the sheet, what was not is refused. */
  async berdua() {
    const { admin, k: [a], s } = await malam(1); await pasang(admin, s, a, [WAS, BAR]); const [was, bar] = [await orang(WAS), await orang(BAR)]; await tulis(was, a, { verdict: "lolos" });
    const r = await Promise.all([...Array(12)].map((_, i) => (i === 6 ? kirim(bar, a) : tulis(was, a, { answers: { [`_n:${i}`]: "x" } })))); const masuk = r.map((x, i) => (i !== 6 && x.s === 200 ? `_n:${i}` : null)).filter(Boolean).sort(), isi = (await buka(was, a)).shared.answers; expect("all that was accepted, nothing else", Object.keys(isi).sort(), masuk); expect("the rest was told", r.every((x) => x.s === 200 || x.kode === "terkirim"), true);
  },
  async kasus() {
    const { admin, k: [a, b, c], s } = await malam(3); for (const x of [a, b, c]) await pasang(admin, s, x, [WAS]); const was = await orang(WAS); await tulis(was, a, { verdict: "lolos" }); await kasus(was, a, { kind: "telat", minutes: 20 }); expect("who is out has no sheet to send", (await kirim(was, a)).kode, "ada_kasus"); await kasus(was, b, { kind: "sakit" }); await tulis(was, b, { verdict: "lolos" }); expect("nor who sits the Susulan first", (await kirim(was, b)).kode, "ada_kasus");
    taruh(b, sesi("12-26"), "panitia", M); jam("12-26T18:20"); const lagi = await orang(WAS); await pasang(await orang("999000000001"), Number(sql(`select slot_id from rec_slot_assignment where candidate_id=${b.id} and stage='${M}'`)), b, [WAS]); expect("there they are judged", (await kirim(lagi, b)).s, 200); await lembar(lagi, c); expect("a sheet that is in takes no case", (await kasus(lagi, c, { kind: "sakit" })).kode, "terkirim");
  },
  /** Kirim ke Cutting: everything is in, or it says who is missing; then nothing moves until it is taken back. */
  async tahap() {
    const { admin, k: [a, b, c], s } = await malam(3), set = (on, ke = admin) => ke("stage-send", { stage: M, on }); for (const x of [a, b, c]) await pasang(admin, s, x, [WAS]); const was = await orang(WAS); await lembar(was, a); await kasus(was, b, { kind: "telat", minutes: 9 });
    let r = await set(true); expect("one is still out", [r.kode, r.nama?.length], ["belum_lengkap", 1]); await kasus(admin, c, { kind: "absen", why: "sehat" }); expect("a Susulan to come is not done either", (await set(true)).kode, "belum_lengkap"); await admin("iv-case-clear", { stage: M, id: c.id }); await lembar(was, c, "cut"); expect("not for an examiner", (await set(true, was)).kode, "tanpa_hak"); r = await set(true); expect("sent", [r.s, (await buka(was, a)).tahap], [200, true]); expect("twice changes nothing", (await set(true)).s, 200);
    expect("everything stands still", [(await admin("iv-sheet-reopen", { stage: M, id: a.id })).kode, (await tulis(was, b, { other: "x" })).kode, (await kasus(admin, b, { kind: "sakit" })).kode, (await admin("iv-sheet-reset", { stage: M, id: a.id, scope: "all" })).kode], Array(4).fill("tahap_terkirim"));
    expect("taken back", (await set(false)).s, 200); expect("and open", (await admin("iv-sheet-reopen", { stage: M, id: a.id })).s, 200); await kirim(was, a); await set(true); sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked) values (${a.id},'${M}','lolos',true)`); expect("not once the Cutting is locked", (await set(false)).kode, "terkunci");
  },
  /** The recap: how far every sheet is, what is in it once it is sent, and no score out of a hundred. */
  async rekap() {
    const { admin, k: [a, b, c, d], s } = await malam(4), rekap = (ke = admin) => ke("mg-rekap"); for (const x of [a, b, c, d]) await pasang(admin, s, x, [WAS, BAR]); const was = await orang(WAS);
    await lembar(was, a, "ragu", { answers: { "_s:n1": "4", "_s:n2": "2", "_n:x1": JSON.stringify({ t: "03:10", row: "", text: "Bertanya balik" }), _info: "Suaranya pelan" }, concl: { n1: "Runtut" }, ba: "Perlu latihan" }); await tulis(was, b, { verdict: "lolos", other: "Belum selesai" }); await kasus(was, c, { kind: "telat", minutes: 9 }); await kasus(admin, d, { kind: "absen", why: "sehat" });
    const r = await rekap(), [ra, rb, rc, rd] = [a, b, c, d].map((x) => r.rows.find((y) => y.id === x.id)); expect("not sent, not locked", [r.s, r.terkirim, r.terkunci, r.rows.length], [200, null, false, 4]);
    expect("a sheet that is in", [ra.kode, ra.room, ra.penguji, ra.verdict, ra.diisi, ra.dari, ra.dikirim.by, ra.case], [a.kode, "P313", ["WAS", "BAR"], "ragu", 2, 11, "WAS", null]);
    expect("and what it says", [ra.lembar.kesimpulan, ra.lembar.tambahan, ra.lembar.info, ra.lembar.catatan, ra.lembar.baris.length, ra.lembar.baris[0].skor, ra.lembar.baris[0].teks, ra.lembar.baris[2].skor], ["Penjelasannya runtut.", "Perlu latihan", "Suaranya pelan", [{ id: "_n:x1", t: "03:10", text: "Bertanya balik" }], 11, 4, "Runtut", null]);
    expect("one that is not in tells nothing yet", [rb.verdict, rb.dikirim, rb.lembar], [null, null, null]); expect("out, with why", rc.case, { kind: "telat", status: "gugur", minutes: 9 }); expect("a Susulan to come", rd.case, { kind: "absen", status: "susulan", why: "sehat" });
    expect("nothing out of a hundred", JSON.stringify(r).includes('"mean"') || JSON.stringify(r).includes('"score"'), false); expect("not for an examiner", (await rekap(was)).kode, "tanpa_hak");
  },
  /** The Cutting knows nothing before the recap is sent; then it has the verdict, the words and the interview. */
  async cutting() {
    const { admin, k: [a, b, c], s } = await malam(3), satu = (r, x) => r.rows.find((y) => y.id === x.id); for (const x of [a, b, c]) await pasang(admin, s, x, [WAS]); sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked,reveal_at) select x, 'tubes','lolos',true,'2026-12-20T12:00+07' from unnest(array[${[a, b, c].map((x) => x.id)}]) x on conflict do nothing`);
    const was = await orang(WAS); await lembar(was, a, "cut"); await lembar(was, b, "lolos"); await kasus(was, c, { kind: "telat", minutes: 9 }); rig("clock", "2027-01-04T09:00:00+07:00"); const lagi = await sebagai("admin"), p2 = () => lagi(`results?stage=${M}`);
    let r = await p2(); expect("not sent: nothing of it", [r.s, r.belumDikirim, r.rows.length, r.rows.every((x) => !x.iv)], [200, true, 3, true]); expect("nor in the drawer", (await lagi(`cutting-detail?stage=${M}&id=${a.id}`)).iv, null); for (const x of [a, b, c]) await lagi("propose", { stage: M, items: [{ id: x.id, proposal: "lolos" }] }); expect("and it cannot be locked", (await lagi("lock", { stage: M })).kode, "rekap_belum");
    expect("sent", (await lagi("stage-send", { stage: M, on: true })).s, 200); r = await p2(); expect("the verdict, no score", [r.belumDikirim, satu(r, a).iv.verdict, satu(r, a).iv.mean, satu(r, a).total, satu(r, c).iv.case.status, "waw" in satu(r, a).iv], [false, "cut", null, null, "gugur", true]); expect("no sheet is missing", [satu(r, a).iv.sheets >= satu(r, a).iv.expected], [true]);
    const d = await lagi(`cutting-detail?stage=${M}&id=${a.id}`); expect("the words of the sheet", [d.iv.ajar.kesimpulan, d.iv.ajar.baris[0].skor, d.iv.sheets.some((x) => x.score)], ["Penjelasannya runtut.", 4, false]); expect("locked now", (await lagi("lock", { stage: M })).s, 200); expect("and the recap stays there", [(await lagi("stage-send", { stage: M, on: false })).kode, (await lagi("mg-rekap")).terkunci], ["terkunci", true]);
    const dua = await sebagai("admin"); let salah = 0; for (let i = 0; i < 6; i++) { await lagi("unlock", { stage: M }); await lagi("stage-send", { stage: M, on: true }); await Promise.all([lagi("lock", { stage: M }), dua("stage-send", { stage: M, on: false })]); if (sql(`select (select count(*) from rec_stage_sent where stage='${M}')=0 and (select count(*) from rec_stage_result where stage='${M}' and locked)>0`) === "t") salah++; } expect("never locked while the recap is on its way back", salah, 0);
  },
  /** Taking a sheet back while somebody sends the recap: one of the two wins, never both. */
  async bersamaan() {
    const { admin, k: [a], s } = await malam(1); await pasang(admin, s, a, [WAS]); const was = await orang(WAS), dua = await orang("999000000001"); await lembar(was, a);
    for (let i = 0; i < 6; i++) { await Promise.all([admin("stage-send", { stage: M, on: true }), dua("iv-sheet-reopen", { stage: M, id: a.id })]); const [tahap, lembarnya] = sql(`select (select count(*) from rec_stage_sent where stage='${M}'), (select count(*) from rec_sheet_shared where candidate_id=${a.id} and sent_at is not null)`).split("|"); if (tahap === "1" && lembarnya === "0") expect(`round ${i}: a sent recap without its sheet`, true, false); await admin("stage-send", { stage: M, on: false }); await kirim(was, a); }
    expect("never half", sql(`select count(*) from rec_sheet_shared where candidate_id=${a.id} and sent_at is not null`), "1");
  },
});
