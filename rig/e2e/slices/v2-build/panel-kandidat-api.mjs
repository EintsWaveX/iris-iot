// The server behind Kandidat (phase 3f, Task 1): what a decision may still change once Berkas is locked, a file replaced by the Panitia, marks saved as they are made, two people at one note, and what each seat receives.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-kandidat-api.mjs [scenario ...]
import { BASE } from "../../lib.mjs";
import { expect, fresh, rig, run, sql } from "./kit.mjs";
import { caasBaru, kirimPdf, sebagai } from "./caas-kit.mjs";

const WAS = "999000000027", LANGKAH = ["candidate-ticket", "candidate-document"];
// Today's date: the upload relay checks its tickets against the real clock.
const mulai = async () => { fresh(); rig("clock", new Date().toISOString()); return sebagai("admin"); };
const kursi = (d) => { sql(`delete from rec_committee where edition_id=1 and asisten_nim='${WAS}'`); if (d) sql(`insert into rec_committee (edition_id,asisten_nim,division,seated_by) values (1,'${WAS}','${d}','999000000001')`); };
const unggah = (admin, id, kind, isi) => kirimPdf(admin, kind, isi, { id }, LANGKAH);
const WAJIB = ["biodata", "cv", "vision", "khs", "ksm", "ktm"];
const lengkap = async (admin, id) => { for (const k of WAJIB) { const r = await unggah(admin, id, k, `${k} ${id}`); if (r.s !== 200) throw new Error(`${k}: ${JSON.stringify(r)}`); } };
const rinci = (ke, id) => ke(`candidate?id=${id}`);
const berkas = async (ke, id, kind) => (await rinci(ke, id)).documents.find((d) => d.kind === kind);
const status = (id) => sql(`select status from rec_candidate where id=${id}`);
const kunciBerkas = (id, saat = "2026-11-11T12:00:00+07") => sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked,reveal_at) values (${id},'berkas','lolos',true,'${saat}')`);

await run({
  /** Once Berkas is locked a file no longer sends anyone back to the queue (B4). */
  async kunci() {
    const admin = await mulai(), a = await caasBaru(admin, "101012300501", { status: "applied" }); await lengkap(admin, a.id);
    expect("approved while all is there", [(await admin("review", { id: a.id, decision: "approve" })).status, status(a.id)], ["approved", "approved"]);
    expect("before the lock a new file asks for a fresh look", [(await unggah(admin, a.id, "cv", "cv baru")).status, status(a.id)], ["applied", "applied"]); await admin("review", { id: a.id, decision: "approve" });
    expect("and an approval can be taken back", [(await admin("review", { id: a.id, decision: "withdraw" })).s, status(a.id)], [200, "applied"]); await admin("review", { id: a.id, decision: "approve" }); kunciBerkas(a.id);
    expect("locked: a new file changes nothing", [(await unggah(admin, a.id, "cv", "cv ketiga")).status, status(a.id)], ["approved", "approved"]);
    expect("nor does taking a required one off", [(await admin("candidate-document-delete", { id: a.id, kind: "khs" })).status, status(a.id)], ["approved", "approved"]);
    expect("no taking back, no asking for a fix", [(await admin("review", { id: a.id, decision: "withdraw" })).kode, (await admin("review", { id: a.id, decision: "revision", note: "x" })).kode, status(a.id)], ["terkunci", "terkunci", "approved"]);
    const b = await caasBaru(admin, "101012300502", { status: "applied" }); await lengkap(admin, b.id); kunciBerkas(b.id); expect("one still waiting can be approved", (await admin("review", { id: b.id, decision: "approve" })).status, "approved");
  },
  /** The Panitia replace a file: the old one stays as V1, the new one starts unmarked (B5). */
  async versi() {
    const admin = await mulai(), a = await caasBaru(admin, "101012300511", { status: "applied" }); await lengkap(admin, a.id); await admin("review", { id: a.id, decision: "mark", files: { cv: "ok" } });
    expect("marked", (await berkas(admin, a.id, "cv")).verdict, "ok"); await unggah(admin, a.id, "cv", "cv v2"); const d = await berkas(admin, a.id, "cv"); expect("replaced: no mark, and V1 kept", [d.verdict, d.hasPrev], [null, true]);
    const v = async (x) => { const r = await fetch(`${BASE}/api/recruitment/berkas?id=${d.id}${x}`, { headers: { cookie: admin.cookie } }); return (await r.text()).split("\n")[1]; }; expect("both open", [await v(""), await v("&v=1")], ["% cv v2", `% cv ${a.id}`]);
    await unggah(admin, a.id, "cv", "cv v2"); expect("the same file again is no new version", (await berkas(admin, a.id, "cv")).prevUploadedAt, d.prevUploadedAt);
  },
  /** Marks and the score are kept as they are made, and only on the file that was read. */
  async tanda() {
    const admin = await mulai(), a = await caasBaru(admin, "101012300521", { status: "applied" }); await lengkap(admin, a.id); const cv = await berkas(admin, a.id, "cv");
    const satu = await admin("review", { id: a.id, decision: "mark", files: { cv: "fix" }, score: 80, seen: { cv: cv.uploadedAt } }); const c = (await rinci(admin, a.id)).candidate;
    expect("a mark is saved alone", [satu.s, satu.status, c.status, c.reviewedAt, c.berkasScore, (await berkas(admin, a.id, "cv")).verdict], [200, "applied", "applied", null, 80, "fix"]);
    await unggah(admin, a.id, "cv", "cv lain"); const basi = await admin("review", { id: a.id, decision: "approve", files: { cv: "ok" }, seen: { cv: cv.uploadedAt } });
    expect("a file replaced meanwhile: told, nothing written", [basi.s, basi.kode, status(a.id), (await berkas(admin, a.id, "cv")).verdict], [409, "berubah", "applied", null]);
    expect("the same for a mark", (await admin("review", { id: a.id, decision: "mark", files: { cv: "ok" }, seen: { cv: cv.uploadedAt } })).kode, "berubah"); await admin("candidate-document-delete", { id: a.id, kind: "cv" }); expect("and for a file that is gone", (await admin("review", { id: a.id, decision: "mark", files: { cv: "ok" }, seen: { cv: cv.uploadedAt } })).kode, "berubah");
    const p = await caasBaru(admin, "101012300522"); expect("a mark on an approved one leaves it approved", [(await admin("review", { id: p.id, decision: "mark", score: 60 })).status, status(p.id)], ["approved", "approved"]);
  },
  /** Two people at one Catatan. */
  async catatan() {
    const admin = await mulai(), a = await caasBaru(admin, "101012300531"); expect("the first", (await admin("candidate-note", { id: a.id, note: "Satu", dari: "" })).s, 200);
    const dua = await admin("candidate-note", { id: a.id, note: "Dua", dari: "" }); expect("the second is told, with what is there", [dua.s, dua.kode, dua.note, sql(`select panitia_note from rec_candidate where id=${a.id}`)], [409, "berubah", "Satu", "Satu"]);
    expect("knowing it, they may write over it", [(await admin("candidate-note", { id: a.id, note: "Dua", dari: "Satu" })).s, sql(`select panitia_note from rec_candidate where id=${a.id}`)], [200, "Dua"]); expect("Cutting sends no dari", (await admin("candidate-note", { id: a.id, note: "" })).s, 200);
  },
  /** What happened to them so far, and never a result before its hour. */
  async riwayat() {
    const admin = await mulai(), a = await caasBaru(admin, "101012300541", { status: "applied" }); await lengkap(admin, a.id); sql(`update rec_candidate set applied_at='2026-10-26T10:00+07' where id=${a.id}`); await admin("review", { id: a.id, decision: "approve" }); sql(`update rec_candidate set reviewed_at='2026-11-02T10:00+07' where id=${a.id}`);
    kunciBerkas(a.id); sql(`insert into rec_attendance (candidate_id,event_id,via,at) values (${a.id},5,'qr','2026-11-12T18:40+07')`); sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked,reveal_at) values (${a.id},'tes_tulis','gagal',true,'2027-06-01T12:00+07'),(${a.id},'wawancara','lolos',false,null)`);
    const r = (await rinci(admin, a.id)).riwayat; expect("in order", r.map((x) => [x.apa, x.stage]), [["daftar", null], ["berkas", "berkas"], ["lolos", "berkas"], ["hadir", "first_meet"], ["alpa", "tes_tulis"]]); expect("who read the files", r[1].by, "RKO");
    kursi("wakil"); const w = await rinci(await sebagai("asisten"), a.id); expect("a seat without documents: no biodata, no files, no score", [w.s, w.biodata, w.documents, w.candidate.berkasScore, w.riwayat.length], [200, null, null, null, 5]); kursi(null);
  },
  /** Who may change the document list, and which jurusan the add form offers (B10). */
  async hak() {
    const admin = await mulai(), e = await admin("edition"); expect("full rights", [e.canDocs, e.canAdd, e.jurusan], [true, true, [{ prodi: "te", nama: "Teknik Elektro" }, { prodi: "tt", nama: "Teknik Telekomunikasi" }, { prodi: "tb", nama: "Teknik Biomedis" }]]);
    const hak = await admin("rights-config"), pencipta = await sebagai("pencipta"); const peran = { ...hak.config.peran, documents: ["ketua", "admin", "akademik"] }; expect("the right is given", (await pencipta("rights-save", { semua: false, peran, at: hak.at })).s, 200);
    kursi("akademik"); const was = await sebagai("asisten"), x = await was("edition"); expect("may add, may not change the list", [x.canAdd, x.canDocs, (await was("setting-save", { key: "docs", value: x.docs })).s], [true, false, 403]); kursi(null);
  },
});
