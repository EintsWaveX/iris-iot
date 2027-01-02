// The server behind Cutting (phase 3g, Task 1): somebody added after the lock (B2), and a proposal arriving while the Ketua locks (B7).
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-cutting-api.mjs [scenario ...]
import { expect, fresh, rig, run, sql } from "./kit.mjs";
import { caasBaru, sebagai } from "./caas-kit.mjs";

// 11 November 09:00: Berkas is being decided, its Pengumuman is today at noon.
const mulai = async () => { fresh(); rig("clock", "2026-11-11T09:00:00+07:00"); return sebagai("admin"); };
const isi = (ids) => sql(`select candidate_id,proposal,locked,locked_by,locked_at,reveal_at,opened_at from rec_stage_result where stage='berkas' and candidate_id in (${ids.join(",")}) order by 1`);
const usul = (ke, ...x) => ke("propose", { stage: "berkas", items: x.map(([c, proposal]) => ({ id: c.id, proposal })) });
// The practice edition has results of its own.
const HIDUP = "candidate_id in (select id from rec_candidate where edition_id=1)";
const papan = (ke) => ke("results?stage=berkas");

await run({
  /** Berkas is locked, then one more CaAs is added: decided and locked alone, nobody else touched. */
  async telat() {
    const admin = await mulai(), a = await caasBaru(admin, "101012300901"), b = await caasBaru(admin, "101012300902"); await usul(admin, [a, "lolos"], [b, "gagal"]); expect("locked", (await admin("lock", { stage: "berkas" })).s, 200); const dulu = isi([a.id, b.id]);
    const c = await caasBaru(admin, "101012300903"); let d = await papan(admin); expect("the board says one is left, and when the rest opens", [d.lock?.locked, d.lock?.sisa, !!d.lock?.revealAt, d.rows?.map((r) => [r.id, r.locked])], [false, 1, true, [[a.id, true], [b.id, true], [c.id, false]]]);
    expect("a locked one stays as it is", [(await usul(admin, [a, "gagal"])).kode, (await usul(admin, [c, "lolos"], [a, "gagal"])).kode], ["terkunci", "terkunci"]); expect("not decided yet", (await admin("lock", { stage: "berkas" })).kode, "belum_lengkap");
    expect("the new one can be decided", (await usul(admin, [c, "lolos"])).s, 200); const k = await admin("lock", { stage: "berkas" }); expect("and locked", [k.s, isi([a.id, b.id]) === dulu], [200, true]);
    expect("with the reveal time of the others", sql(`select count(distinct reveal_at) from rec_stage_result where stage='berkas' and locked and ${HIDUP}`), "1"); d = await papan(admin); expect("all locked again", [d.lock.locked, d.lock.sisa], [true, 0]); expect("nothing left to lock", (await admin("lock", { stage: "berkas" })).kode, "terkunci");
    rig("clock", "2026-11-11T13:00:00+07:00"); const lagi = await sebagai("admin"), e = await caasBaru(lagi, "101012300904"); await usul(lagi, [e, "lolos"]); expect("after the announcement too: open at once", [(await lagi("lock", { stage: "berkas" })).s, sql(`select count(distinct reveal_at) from rec_stage_result where stage='berkas' and locked and ${HIDUP}`), isi([a.id, b.id]) === dulu], [200, "1", true]);
  },
  /** The choice and the note are two things: sending one leaves the other as a colleague just made it. */
  async terpisah() {
    const admin = await mulai(), a = await caasBaru(admin, "101012300905"), kini = () => sql(`select proposal,proposed_by,note from rec_stage_result where candidate_id=${a.id}`), kirim = (x) => admin("propose", { stage: "berkas", items: [{ id: a.id, ...x }] });
    await kirim({ proposal: "lolos", note: "catatan contoh" }); await kirim({ proposal: "gagal" }); expect("a choice leaves the note", kini(), "gagal|999000000001|catatan contoh"); sql(`update rec_stage_result set proposed_by='999000000027' where candidate_id=${a.id}`); await kirim({ note: "baru" }); expect("a note leaves the choice and whose it is", kini(), "gagal|999000000027|baru"); await kirim({ note: null }); expect("emptied", kini(), "gagal|999000000027|"); expect("neither is refused", (await kirim({})).s, 400);
    expect("and the history knows each", sql(`select string_agg(coalesce(proposal,'-')||':'||coalesce(note,'-'),',' order by id) from rec_stage_proposal_log where candidate_id=${a.id}`), "lolos:catatan contoh,gagal:catatan contoh,gagal:baru,gagal:-");
    await kirim({ note: "dari teman" }); const r = await kirim({ note: "punyaku", dari: "" }); expect("a colleague's newer note is not written over", [r.s, r.error ?? r.kode, r.note, kini()], [409, "berubah", "dari teman", "gagal|999000000027|dari teman"]); expect("nor when it is the one this started from", [(await kirim({ note: "punyaku", dari: "dari teman" })).s, kini()], [200, "gagal|999000000027|punyaku"]);
  },
  /** Two people in the same moment: exactly the later one hears whose choice it was, and of two notes the second is refused. */
  async serentak() {
    const admin = await mulai(), k = []; for (let i = 0; i < 4; i++) k.push(await caasBaru(admin, String(101012300930 + i))); sql(`delete from rec_committee where edition_id=1 and asisten_nim='999000000027'`); sql(`insert into rec_committee (edition_id,asisten_nim,division,seated_by) values (1,'999000000027','acara','999000000001')`); const was = await sebagai("asisten"); let diam = 0, hilang = 0, sesat = 0;
    for (let i = 0; i < 15; i++) {
      sql(`delete from rec_stage_result where ${HIDUP}`); sql(`delete from rec_stage_proposal_log where ${HIDUP}`); const satu = (ke, c, x) => ke("propose", { stage: "berkas", items: [{ id: c.id, ...x }] });
      const r = await Promise.all(k.flatMap((c) => [satu(admin, c, { proposal: "lolos" }), satu(was, c, { proposal: "gagal" })])); k.forEach((c, j) => { if (r[2 * j].overwrote.length + r[2 * j + 1].overwrote.length !== 1) diam++; });
      const t = await Promise.all(k.flatMap((c) => [satu(admin, c, { note: "dari RKO", dari: "" }), satu(was, c, { note: "dari WAS", dari: "" })])); k.forEach((c, j) => { const [a, b] = [t[2 * j], t[2 * j + 1]], kini = sql(`select note from rec_stage_result where candidate_id=${c.id}`); if (a.s + b.s !== 609) hilang++; else if (kini !== (a.s === 200 ? "dari RKO" : "dari WAS") || (a.s === 200 ? b : a).note !== kini) sesat++; });
    }
    expect("the later one is always told, no note is replaced unseen, the refused one is shown the other", [diam, hilang, sesat], [0, 0, 0]);
  },
  /** Emptying a stage's proposals while the Ketua locks it: never a locked row without a decision. */
  async kosongkan() {
    const admin = await mulai(), k = []; for (let i = 0; i < 6; i++) k.push(await caasBaru(admin, String(101012300940 + i))); let rusak = 0, dua = 0;
    for (let i = 0; i < 25; i++) { sql(`update rec_stage_result set locked=false,locked_at=null,reveal_at=null where ${HIDUP}`); await usul(admin, ...k.map((c) => [c, "lolos"])); const [l, x] = await Promise.all([admin("lock", { stage: "berkas" }), admin("cut-clear", { stage: "berkas", confirm: "berkas" })]); if (l.s === 200 && x.s === 200) dua++; rusak += Number(sql(`select count(*) from rec_stage_result where locked and proposal is null and ${HIDUP}`)); }
    const x = await admin("cut-clear", { stage: "berkas", confirm: "berkas" }); console.log(`-- both answered ok in ${dua} of 25 rounds; cut-clear now: ${x.s} ${x.kode ?? ""}`); expect("never locked and empty", rusak, 0);
  },
  /** Twenty times a lock and a proposal at once: a locked row always keeps the decision it was locked with. */
  async balapan() {
    const admin = await mulai(), k = []; for (let i = 0; i < 6; i++) k.push(await caasBaru(admin, String(101012300910 + i))); let kosong = 0, sesudah = 0, dua = 0;
    for (let i = 0; i < 20; i++) {
      sql(`update rec_stage_result set locked=false,locked_at=null,reveal_at=null where ${HIDUP}`); await usul(admin, ...k.map((c) => [c, "lolos"]));
      const [l, ...p] = await Promise.all([admin("lock", { stage: "berkas" }), ...k.map((c) => usul(admin, [c, i % 2 ? null : "tahan"]))]); if (l.s === 200 && p.some((x) => x.s === 200)) dua++;
      kosong += Number(sql(`select count(*) from rec_stage_result where locked and (proposal is null or proposal='tahan') and ${HIDUP}`)); sesudah += Number(sql(`select count(*) from rec_stage_result where locked and proposal<>'lolos' and ${HIDUP}`));
    }
    console.log(`-- both answered ok in ${dua} of 20 rounds`); expect("never locked without a decision", [kosong, sesudah], [0, 0]);
  },
});
