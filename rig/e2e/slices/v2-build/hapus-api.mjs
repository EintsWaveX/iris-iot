// The end of an edition (phase 3l, Task 2): the applicants' data goes when its time is over, by hand and completely, and two people who left stop holding things up.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/hapus-api.mjs [scenario ...]
import { chmodSync, readdirSync } from "node:fs";
import { INSTANCE } from "../../lib.mjs";
import { expect, rig, run, sql } from "./kit.mjs";
import { api, kirimPdf, sebagai } from "./caas-kit.mjs";
import { atur, BAR, huruf, lembar, malam, orang, pasang, WAS } from "./ajar-kit.mjs";
import { aktifkan, asisten, daftar, kunci, mulai, satu, umumkan } from "./terima-kit.mjs";

const R2 = new URL(`../../../../.rig/inst/${INSTANCE}/r2/`, import.meta.url).pathname;
/** The keys kept for the live edition. */
const berkas = () => readdirSync(R2).filter((f) => f.endsWith(".json")).map((f) => Buffer.from(f.slice(0, -5), "base64url").toString()).filter((k) => k.startsWith("recruitment/1/"));
const lewat = (bulan) => sql(`update rec_edition set closed_at = now() - interval '${bulan} months' where id=1`);
const n = (t, w = "true") => Number(sql(`select count(*) from ${t} where ${w}`));
/** Four CaAs who became Asisten, one with a PDF, in an edition closed by hand. The rig's clock is in January; the closing day is moved back. */
const usai = async () => { const { admin, k } = await mulai(); const a = await umumkan(admin); const p = await kirimPdf(a, "cv", "cv", { id: k[0].id }, ["candidate-ticket", "candidate-document"]); if (p.s !== 200) throw new Error(JSON.stringify(p)); await aktifkan(a); expect("closed", (await a("pn-close", { confirm: true })).s, 200); return { a, k }; };
const hapus = (ke, confirm = "2026") => ke("edition-purge", { confirm });

await run({
  async belumWaktunya() {
    const { a, k } = await usai(); const p = await a("edition-purge", { preview: true }); expect("told how much and from when", [p.s, p.n >= 4, p.berkas >= 1, p.boleh, p.sampai > "2027-06"], [200, true, true, false, true]); expect("too early", [(await hapus(a)).kode, n("rec_candidate", `id=${k[0].id}`)], ["belum_waktunya", 1]);
    await a("pn-reopen", { confirm: true }); expect("an open edition is never old enough", (await hapus(a)).kode, "belum_waktunya");
  },
  /** Everything of the applicants goes; the seats, the calendar, the bank and the new Asisten stay. */
  async hapus() {
    const { a, k } = await usai(); lewat(7); const tetap = () => ["rec_committee", "rec_event", "rec_question", "rec_c_problem"].map((t) => n(t, "edition_id=1")); const dulu = tetap(), latihan = n("rec_candidate", "edition_id=2"), pdf = berkas(); const bank = pdf.filter((x) => x.startsWith("recruitment/1/bank/"));
    // An exam room with a strike: its rows hang on the room without a cascade.
    const kamar = Number(sql("insert into rec_exam_room (edition_id,title,state) values (1,'P399','{}') returning id").split("\n")[0]), kursi = Number(sql(`insert into rec_exam_seat (edition_id,room_id,candidate_id) values (1,${kamar},${k[1].id}) returning id`).split("\n")[0]); sql(`insert into rec_strike (seat_id,room_id,part,client_id,kinds,at) values (${kursi},${kamar},'pu','uji','{}',now())`); sql(`insert into rec_exam_log (room_id,who,act) values (${kamar},'RKO','uji')`);
    expect("who may not", (await (await sebagai("asisten"))("edition-purge", { preview: true })).s, 403); expect("the year has to be right", [(await hapus(a, "2025")).kode, (await hapus(a, true)).kode], ["perlu_konfirmasi", "perlu_konfirmasi"]); const p = await a("edition-purge", { preview: true }); expect("now it may", p.boleh, true);
    const r = await hapus(a); expect("done", [r.s, r.n, r.berkas >= 1], [200, p.n, true]); expect("no CaAs, result, file or account", [n("rec_candidate", "edition_id=1"), n("rec_stage_result r", "not exists (select 1 from rec_candidate c where c.id=r.candidate_id)"), n("rec_document d", "not exists (select 1 from rec_candidate c where c.id=d.candidate_id)"), n("rec_account", `nim='${k[0].nim}'`)], [0, 0, 0, 0]); expect("nor a seat, a strike or a line of the exam", [n("rec_exam_seat", "edition_id=1"), n("rec_strike", `room_id=${kamar}`), n("rec_exam_log", `room_id=${kamar}`)], [0, 0, 0]); expect("only the bank's pictures are left", berkas().sort(), bank.sort());
    expect("the rest stands", [tetap(), n("rec_candidate", "edition_id=2"), asisten(k[0]).endsWith(":aktif")], [dulu, latihan, true]); const d = await daftar(a); expect("still closed, and the page still works", [d.s, d.close.closed, d.rows.length], [200, true, 0]); expect("written down", satu("select detail::json->>'n' from audit where aksi='rec_edisi_hapus'"), String(r.n)); expect("again: nothing left", [(await hapus(a)).n], [0]);
  },
  /** Final review 3: an account whose CaAs was taken off earlier goes too; one made for the next edition stays. */
  async bekas() {
    const { a } = await usai(); lewat(7); sql("insert into rec_account (nim,nama,created_at) values ('101012399901','Pernah Mendaftar', now() - interval '9 months'),('101012399902','Baru Saja', now())"); await hapus(a); expect("the old one is gone, the new one stands", [n("rec_account", "nim='101012399901'"), n("rec_account", "nim='101012399902'")], [0, 1]);
  },
  /** Final review 1: the next edition is live and the one before it still holds its CaAs. */
  async edisiLama() {
    const { a, k } = await usai(); lewat(7); sql("insert into rec_edition (year,title,status) values (2027,'Oprec 2027','live')"); sql("update rec_edition set status='closed' where id=1"); const ed = sql("select id from rec_edition where year=2027"); sql(`insert into rec_committee (edition_id,asisten_nim,division,seated_by) values (${ed},'999000000027','ketua','uji')`); const w = await sebagai("asisten");
    const p = await w("edition-purge", { preview: true }); expect("told about the older one", p.lama.map((x) => [x.year, x.n >= 4, x.boleh]), [[2026, true, true]]); expect("not with this year's number, nor without a right", [(await w("edition-purge", { year: 2026, confirm: "2027" })).kode, (await (await sebagai("adsHadir"))("edition-purge", { year: 2026, confirm: "2026" })).s, (await w("edition-purge", { year: 2031, confirm: "2031" })).kode], ["perlu_konfirmasi", 403, "tidak_ada_edisi"]);
    const r = await w("edition-purge", { year: 2026, confirm: "2026" }); expect("gone, and nothing more to say", [r.s, r.n >= 4, n("rec_candidate", "edition_id=1"), (await w("edition-purge", { preview: true })).lama], [200, true, 0, []]); void k;
  },
  async dua() {
    const { a } = await usai(); lewat(7); const r = await Promise.all([hapus(a), hapus(a)]); expect("both answered, counted once", [r.map((x) => x.s), r.map((x) => x.n > 0).sort()], [[200, 200], [false, true]]);
  },
  /** Closed by the calendar alone: deleting the list must not open the edition again. */
  async olehJadwal() {
    const { admin } = await mulai(); await kunci(admin); await atur(admin, (v) => { v.autoClose = true; v.closeDays = 7; }, "penerimaan"); sql("update rec_stage_result set reveal_at = now() - interval '9 months', locked_at = now() - interval '9 months' where stage='penerimaan'"); const a = await sebagai("admin"); expect("closed", (await daftar(a)).close.closed, true); expect("gone", (await hapus(a)).s, 200); expect("closed still", (await daftar(a)).close.closed, true);
  },
  async latihan() {
    await mulai(1); const o = await sebagai("asisten"), l = await o("latihan-masuk", { as: "asisten" }); expect("not from practice", (await api("edition-purge", { confirm: "2026" }, `${o.cookie}; ${l.cookie}`)).kode, "latihan_tidak_bisa");
  },
  /** The store does not answer: nothing is gone, and the next press finishes it. */
  async gagalR2() {
    const { a } = await usai(); lewat(7); const dulu = n("rec_candidate", "edition_id=1"); chmodSync(R2, 0); let r; try { r = await hapus(a); } finally { chmodSync(R2, 0o755); } expect("refused, all still there", [r.kode, n("rec_candidate", "edition_id=1")], ["penyimpanan_mati", dulu]); expect("pressed again", [(await hapus(a)).n, n("rec_candidate", "edition_id=1")], [dulu, 0]);
  },
  /** Confirmed weeks after the announcement day: the closing day counts from the confirm. */
  async terlambat() {
    const { admin } = await mulai(); await atur(admin, (v) => { v.autoClose = true; v.closeDays = 7; }, "penerimaan"); rig("clock", "2027-01-20T03:00:00.000Z"); const a = await sebagai("admin"); expect("confirmed late", (await kunci(a)).s, 200); const c = (await daftar(a)).close; expect("open, for the seven days", [c.closed, c.closeAt?.slice(0, 10)], [false, "2027-01-27"]);
  },
  /** Who withdrew but still has a seat is owed no sheet. */
  async mundurKursi() {
    const { admin, k: [x, y], s } = await malam(2); for (const c of [x, y]) await pasang(admin, s, c, [WAS, BAR]); await lembar(await orang(WAS), x); const r = await admin("mg-rekap"); expect("waited for", r.rows.map((z) => z.id).sort(), [x.id, y.id].sort()); sql(`update rec_candidate set status='withdrawn' where id=${y.id}`); const z = await admin("mg-rekap"); expect("no longer", z.rows.map((q) => q.id), [x.id]); expect("and the recap can go", (await admin("stage-send", { stage: "mengajar", on: true })).kode ?? "ok", "ok"); expect("their seat is still theirs", [huruf(y) !== undefined, n("rec_slot_assignment", `candidate_id=${y.id}`)], [true, 1]);
  },
  /** They said no after the announcement: their page says they withdrew. */
  async menolak() {
    const { admin, k } = await mulai(); const a = await umumkan(admin); expect("accepted", (await k[0].ke("me")).candidate.status, "accepted"); await a("pn-decide", { id: k[0].id, decision: "tolak", reason: "Mundur", dari: "terima" }); const m = await k[0].ke("me"); expect("withdrew", [m.candidate.status, m.akhir], ["withdrawn", null]); expect("the committee's list says so too, and Home greets only the others", [(await a("candidates")).candidates.find((x) => x.id === k[0].id).status, (await k[0].ke("banner")).status ?? null, (await k[1].ke("banner")).status], ["withdrawn", null, "accepted"]); expect("the others are as they were", (await k[1].ke("me")).candidate.status, "accepted");
  },
});
