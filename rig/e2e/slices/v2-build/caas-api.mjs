// The candidate's server (phase 3a): what a CaAs may do, see and lose. No page is opened but the Asisten's sign-in.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/caas-api.mjs [scenario ...]
import { clock, expect, fresh, rig, run, sql } from "./kit.mjs";
import { api, biodata, caasBaru, duduk, hasil, kirimPdf, masukDari, sebagai, sementara, slotBaru } from "./caas-kit.mjs";

const status = (id) => sql(`select status from rec_candidate where id=${id}`);
const tahap = (r) => r.stages?.map((x) => x.stage);
/** The evening after the Tes Tulis announcement, with Pilih Jadwal Wawancara open. */
const mulai = async () => { fresh(); clock("20:00"); sql("update rec_event set starts_on='2026-11-30', ends_on='2026-12-02' where id=27"); return sebagai("admin"); };

await run({
  /** F2: files marked for a fix after registration closed. */
  async revisi() {
    // Today's date: the upload relay checks its tickets against the real clock. Registration is over on it too.
    fresh(); rig("clock", new Date().toISOString()); const admin = await sebagai("admin"), c = await caasBaru(admin, "101012300101", { status: "applied" });
    const wajib = (await api("edition")).docs.filter((d) => d.required && d.mode === "pdf").map((d) => d.kind);
    for (const k of wajib) expect(`Panitia put in ${k}`, (await kirimPdf(admin, k, `lama ${k}`, { id: c.id }, ["candidate-ticket", "candidate-document"])).s, 200);
    expect("registration is closed", (await kirimPdf(c.ke, wajib[0], "x")).kode, "jendela_tutup");
    expect("two need a fix", (await admin("review", { id: c.id, decision: "revision", note: "Dua berkas buram", files: { [wajib[0]]: "fix", [wajib[1]]: "fix", [wajib[2]]: "ok" } })).status, "revision");
    expect("the first: still in revision", [(await kirimPdf(c.ke, wajib[0], "baru 1")).status, status(c.id)], ["revision", "revision"]);
    const me = await c.ke("me"); expect("the other mark is still there to read", me.documents.find((d) => d.kind === wajib[1]).verdict, "fix");
    expect("the second: back to waiting", [(await kirimPdf(c.ke, wajib[1], "baru 2")).status, status(c.id)], ["applied", "applied"]);
    await admin("review", { id: c.id, decision: "revision", note: "Lagi", files: { [wajib[0]]: "fix", [wajib[1]]: "fix" } });
    expect("a file the Panitia replace counts as replaced", [(await kirimPdf(admin, wajib[0], "dari Panitia", { id: c.id }, ["candidate-ticket", "candidate-document"])).status, sql(`select coalesce(verdict,'-') from rec_document where candidate_id=${c.id} and kind='${wajib[0]}'`)], ["revision", "-"]);
    expect("one more and it is done", (await kirimPdf(c.ke, wajib[1], "baru 3")).status, "applied");
    sql(`delete from rec_document where candidate_id=${c.id} and kind='${wajib[1]}'`); await admin("review", { id: c.id, decision: "revision", note: "Satu belum ada", files: { [wajib[0]]: "fix", [wajib[1]]: "fix" } }); expect("one marked file was never sent: still open after the other", (await kirimPdf(c.ke, wajib[0], "baru 4")).status, "revision"); expect("that one too: done", (await kirimPdf(c.ke, wajib[1], "baru 5")).status, "applied");
    sql(`update rec_document set verdict='ok' where candidate_id=${c.id}`); hasil(c.id, "berkas", "lolos"); const lihat = async () => (await c.ke("me")).documents.map((d) => d.verdict);
    expect("the checks stay out of sight until the Berkas envelope is opened", await lihat(), wajib.map(() => null)); await c.ke("envelope-open", { stage: "berkas" }); expect("then they show", await lihat(), wajib.map(() => "ok"));
  },

  /** F3: Mundur is for those still in it. */
  async mundur() {
    const admin = await mulai(), gagal = await caasBaru(admin, "101012300102"), terima = await caasBaru(admin, "101012300103"), belum = await caasBaru(admin, "101012300104"), jalan = await caasBaru(admin, "101012300105");
    hasil(gagal.id, "berkas", "gagal", true); for (const s of ["berkas", "tes_tulis", "wawancara", "tubes", "mengajar", "penerimaan"]) hasil(terima.id, s, "lolos", true); hasil(belum.id, "berkas", "gagal");
    expect("cut, and knows it", [(await gagal.ke("withdraw", {})).kode, status(gagal.id)], ["status_salah", "approved"]);
    expect("accepted", [(await terima.ke("withdraw", {})).kode, status(terima.id)], ["status_salah", "approved"]);
    expect("an envelope not opened yet gives nothing away", (await belum.ke("withdraw", {})).status, "withdrawn"); expect("still going", (await jalan.ke("withdraw", {})).status, "withdrawn");
    expect("cut: no more files either", (await kirimPdf(gagal.ke, "cv", "x")).kode, "status_salah");
  },

  /** F4: nothing in an answer tells what a closed envelope holds. */
  async bocor() {
    const admin = await mulai(), lolos = await caasBaru(admin, "101012300106"), gagal = await caasBaru(admin, "101012300107"); const slot = slotBaru("wawancara", 48, 12), tes = slotBaru("tes_tulis", 72, 7);
    for (const c of [lolos, gagal]) hasil(c.id, "berkas", "lolos", true); hasil(lolos.id, "tes_tulis", "lolos"); hasil(gagal.id, "tes_tulis", "gagal"); duduk(lolos.id, slot, "wawancara"); duduk(gagal.id, tes, "tes_tulis"); duduk(lolos.id, tes, "tes_tulis");
    const isi = async (c) => [tahap(await c.ke("slots")), (await c.ke("calendar")).events.some((e) => e.id === 12)]; expect("passed or not: the same answer", await isi(lolos), await isi(gagal)); expect("which is Tes Tulis alone", await isi(lolos), [["tes_tulis"], false]);
    expect("no pick before it is opened", (await lolos.ke("slot-pick", { slotId: slot })).kode, "bukan_peserta");
    sql(`insert into rec_makeup (candidate_id,stage,status,via,note,offered_by) values (${lolos.id},'wawancara','tawar','web','','x')`); const tawar = async (c) => [(await c.ke("ms-mine")).offers.length, (await c.ke("calendar")).events.some((e) => e.id === 13), (await c.ke("ms-answer", { stage: "wawancara", ans: "ikut" })).kode]; expect("a Susulan offered ahead stays unseen", await tawar(lolos), await tawar(gagal));
    const b = await lolos.ke("envelope-open", { stage: "tes_tulis" }); expect("opened: Wawancara is there, their own evening too", await isi(lolos), [["tes_tulis", "wawancara"], true]); expect("and the next date is theirs", [b.result, b.next?.id], ["lolos", 12]);
    const e = (await lolos.ke("envelopes")).envelopes.find((x) => x.stage === "tes_tulis"); expect("F12: the day it was opened", [e.openedAt === b.openedAt, e.openedAt !== e.revealAt], [true, true]);
  },

  /** Tubes and practice: two more ways to learn or do what is not yours. */
  async pintu() {
    const admin = await mulai(), a = await caasBaru(admin, "101012300115"), b = await caasBaru(admin, "101012300116"); for (const c of [a, b]) for (const s of ["berkas", "tes_tulis"]) hasil(c.id, s, "lolos", true); hasil(a.id, "wawancara", "lolos"); hasil(b.id, "wawancara", "gagal");
    const tubes = async (c) => [(await c.ke("tubes")).eligible, (await c.ke("tubes-file-save", { part: "demo", link: "https://contoh.id/x" })).kode]; expect("Tubes: the same answer before the envelope", [await tubes(a), await tubes(b)], [[false, "bukan_tahap"], [false, "bukan_tahap"]]); await a.ke("envelope-open", { stage: "wawancara" }); expect("opened: theirs, but no group yet", await tubes(a), [true, "belum_punya_tim"]);
    const orang = await sebagai("asisten"), l = await orang("latihan-masuk", { as: "asisten" }), cookie = `${orang.cookie}; ${l.cookie}`; expect("any Asisten may practise", l.s, 200);
    const t = await api("candidate-add", { nim: a.nim, nama: "Calon Contoh", biodata: biodata() }, cookie); expect("and add a sample with a real NIM", [t.s, /^E\d\d$/.test(t.candidate?.kode)], [200, true]); const m = await api("account-signin", { nim: a.nim, kode: t.candidate?.kode }, cookie); expect("which signs in nobody", [m.s, m.kode, m.cookie], [403, "latihan_tidak_bisa", ""]);
    const luar = await api("me", null, `__Host-iris_oprec=${a.cookie.split("=")[1]}`); expect("the real one is untouched", luar.candidate?.nim ?? luar.candidate?.id, luar.candidate?.nim ? a.nim : a.id);
  },

  /** Deleted, or lost in a restore, and made again: the count in the old cookie must not fit the new account. */
  async ulang() {
    const c = await caasBaru(await mulai(), "101012300119"), siapa = async (kue) => (await api("account", null, kue)).account?.nim ?? null; expect("signed in", await siapa(c.cookie), c.nim);
    sql(`delete from rec_account where nim='${c.nim}'`); expect("without an account: nobody", await siapa(c.cookie), null); clock("20:02");
    const m = await api("account-signin", { nim: c.nim, kode: c.kode }); expect("made again: the new cookie works, the old one does not", [await siapa(m.cookie), await siapa(c.cookie)], [c.nim, null]);
  },

  /** Two people press at the same moment. */
  async balapan() {
    const admin = await mulai(), nim = "101012300117", c = await caasBaru(admin, nim, { nama: "Calon Balapan" }); let kode = c.kode, hidup = 0, galat = 0, balik = 0;
    for (let i = 0; i < 12; i++) { const [m1, r, m2] = await Promise.all([api("account-signin", { nim, kode }), admin("account-reset", { nim }), api("account-signin", { nim, kode })]); if (r.s !== 200) galat++; for (const m of [m1, m2]) if (m.cookie && (await api("me", null, m.cookie)).s === 200) hidup++; kode = r.kode ?? kode; }
    expect("the old code beside Ganti Kode: no device stays in", [hidup, galat], [0, 0]);
    for (let i = 0; i < 12; i++) { const [u, r] = await Promise.all([admin("candidate-add", { nim, nama: "Calon Balapan", biodata: biodata(), ubah: true }), admin("account-reset", { nim })]); if (u.s !== 200 || r.s !== 200) galat++; if (sql(`select kode from rec_candidate where id=${c.id}`) !== r.kode) balik++; }
    expect("Ubah Data beside Ganti Kode: both land, the new code stays", [galat, balik], [0, 0]);
  },

  /** F5: a seat the Panitia gave shows, with or without a Pilih Jadwal, and whether they were there. */
  async kursi() {
    const admin = await mulai(), c = await caasBaru(admin, "101012300108"); hasil(c.id, "berkas", "lolos", true); hasil(c.id, "tes_tulis", "lolos", true); sql("delete from rec_event where edition_id=1 and kind='pick'");
    const slot = slotBaru("wawancara", 48, 12); expect("nothing to show", (await c.ke("slots")).stages, []); duduk(c.id, slot, "wawancara");
    const [w, ...lain] = (await c.ke("slots")).stages; expect("the seat, no window", [w?.stage, w?.window, w?.mine?.slotId, w?.hadir, lain.length], ["wawancara", null, slot, false, 0]);
    sql(`insert into rec_attendance (candidate_id,event_id,via) values (${c.id},12,'uji')`); expect("a test scan is no attendance", (await c.ke("slots")).stages[0].hadir, false); sql(`update rec_attendance set via='qr' where candidate_id=${c.id}`); expect("a real one is", (await c.ke("slots")).stages[0].hadir, true);
  },

  /** F6, F7: asking for another slot. */
  async ubah() {
    const admin = await mulai(), c = await caasBaru(admin, "101012300109"), d = await caasBaru(admin, "101012300110"); const a = slotBaru("wawancara", 48, 12), b = slotBaru("wawancara", 50, 12), alasan = "Ada ujian di jam itu";
    for (const x of [c, d]) { hasil(x.id, "berkas", "lolos", true); hasil(x.id, "tes_tulis", "lolos", true); duduk(x.id, a, "wawancara"); }
    expect("asked", (await c.ke("slot-change", { toSlot: b, reason: alasan })).status, "open"); const id = sql(`select id from rec_slot_change where candidate_id=${c.id}`);
    sql(`insert into rec_slot_change (candidate_id,stage,from_slot,to_slot,reason) values (${c.id},'mengajar',null,null,'permintaan tahap lain')`);
    expect("taking back names its stage", [(await c.ke("slot-change", { withdraw: true, stage: "wawancara" })).status, sql(`select string_agg(stage||':'||status,',' order by id) from rec_slot_change where candidate_id=${c.id}`)], ["withdrawn", "wawancara:withdrawn,mengajar:open"]);
    const lagi = () => sql(`update rec_slot_change set status='open', decided_at=null where id=${id}`), akhir = () => sql(`select status from rec_slot_change where id=${id}`); lagi(); sql(`delete from rec_slot_change where candidate_id=${c.id} and stage='mengajar'`);
    const tarik = await sementara(`update rec_slot_change set status='approved' where id=${id}`, () => c.ke("slot-change", { withdraw: true, stage: "wawancara" })); expect("approved in the same moment: that stands", [tarik.kode, akhir()], ["sudah_diputus", "approved"]);
    lagi(); const ya = await sementara(`update rec_slot_change set status='withdrawn' where id=${id}`, () => admin("slot-decide", { id: Number(id), approve: true })); expect("and the other way round: the seat stays", [ya.kode, akhir(), Number(sql(`select slot_id from rec_slot_assignment where candidate_id=${c.id}`))], ["status_salah", "withdrawn", a]);
    hasil(d.id, "wawancara", "gagal", true); expect("somebody cut asks for nothing", (await d.ke("slot-change", { toSlot: b, reason: alasan })).kode, "bukan_peserta"); sql(`update rec_candidate set status='withdrawn' where id=${c.id}`); expect("nor somebody who left", (await c.ke("slot-change", { toSlot: a, reason: alasan })).kode, "bukan_peserta");
  },

  /** Kode CaAs: given once, one per CaAs, and what signs them in. */
  async kode() {
    const admin = await mulai(); const nim = "101012300111", masuk = (n, kode, ip) => api("account-signin", { nim: n, kode }, "", ip ? { "x-forwarded-for": ip } : {});
    const c = await caasBaru(admin, nim, { nama: "Calon Kode", prodi: "tt" }); expect("a letter and two digits", /^T\d\d$/.test(c.kode), true); const e = await api("edition"); expect("the sign-in page knows the shape", [e.kodeCaas.digit, e.kodeCaas.jurusan.map((j) => j.huruf)], [2, ["E", "T", "B"]]);
    expect("who am I", (await c.ke("account")).account, { nim, nama: "Calon Kode", kode: c.kode }); expect("typed in small letters with a space", (await masuk(nim, ` ${c.kode.toLowerCase().replace(/(.)(.*)/, "$1 $2")}`)).account?.kode, c.kode);
    const lain = c.kode === "T00" ? "T01" : "T00"; const a = await masuk(nim, lain), b = await masuk("101012399999", c.kode); expect("a wrong code and an unknown NIM: one answer", [a.s, a.kode, a.cookie, b.s, b.kode, b.cookie], [401, "salah", "", 401, "salah", ""]);
    sql(`insert into rec_account (nim,nama,pass_hash) values ('101012300112','Akun Lama','x'); insert into rec_candidate (edition_id,nim,biodata,status) values (1,'101012300112','{"prodi":"tb"}','approved'), (1,'101012300113','{}','approved')`);
    expect("an account of before, without a code", (await masuk("101012300112", "B00")).kode, "salah"); const g = await admin("account-codes", {}); expect("one button gives the codes", [g.dibuat, g.tanpa.map((x) => x.nim)], [1, ["101012300113"]]);
    const kb = sql("select kode from rec_candidate where nim='101012300112'"); expect("of the right letter", [/^B\d\d$/.test(kb), (await masuk("101012300112", kb)).s], [true, 200]); expect("pressed again: nothing changes", [(await admin("account-codes", {})).dibuat, sql("select kode from rec_candidate where nim='101012300112'")], [0, kb]);
    const baru = await admin("account-reset", { nim }); expect("Ganti Kode", [baru.s, /^T\d\d$/.test(baru.kode), baru.kode !== c.kode], [200, true, true]); expect("every device is out, the old code is over, the new one works", [(await c.ke("account")).account, (await c.ke("me")).kode, (await masuk(nim, c.kode)).kode, (await masuk(nim, baru.kode)).s], [null, "belum_masuk_oprec", "salah", 200]);
    expect("no jurusan, no letter", [(await admin("account-reset", { nim: "101012300113" })).kode, (await admin("account-reset", { nim: "101012300199" })).kode], ["kode_habis", "tidak_ditemukan"]);
    const banyak = await Promise.all(Array.from({ length: 6 }, (_, i) => admin("candidate-add", { nim: `10101230012${i}`, nama: "Calon Bersamaan", biodata: biodata("tb") }))); expect("six added at once: six codes", [banyak.map((x) => x.s), new Set(banyak.map((x) => x.candidate?.kode)).size], [Array(6).fill(200), 6]);
    sql(`insert into rec_candidate (edition_id,nim,biodata,status,kode) select 1, '2010123'||lpad(i::text,5,'0'), '{"prodi":"te"}', 'approved', 'E'||lpad(i::text,2,'0') from generate_series(0,99) i on conflict do nothing`); expect("a full letter says so", (await admin("candidate-add", { nim: "101012300130", nama: "Calon Penuh", biodata: biodata("te") })).kode, "kode_habis");
    expect("one digit more makes room", [(await admin("setting-save", { key: "kodeCaas", value: { digit: 3, jurusan: [{ prodi: "te", huruf: "E", nama: "Teknik Elektro" }, { prodi: "tt", huruf: "T", nama: "Teknik Telekomunikasi" }, { prodi: "tb", huruf: "B", nama: "Teknik Biomedis" }, { prodi: "ti", huruf: "I", nama: "Teknik Industri" }] } })).s, /^E\d{3}$/.test((await admin("candidate-add", { nim: "101012300130", nama: "Calon Penuh", biodata: biodata("te") })).candidate?.kode), /^I\d{3}$/.test((await admin("candidate-add", { nim: "101012300131", nama: "Calon Industri", biodata: biodata("ti") })).candidate?.kode)], [200, true, true]); expect("codes given before still work", (await masuk(nim, baru.kode)).s, 200);
    const orang = await sebagai("asisten"); for (const x of ["account-reset", "account-unlock", "account-codes"]) expect(`${x}: not for every Asisten`, (await orang(x, { nim })).kode, "tanpa_hak"); expect("nor for a CaAs", (await c.ke("account-reset", { nim })).s, 401);
    const jejak = sql("select coalesce(string_agg(detail::text,' '),'') from audit where aksi like 'rec_k%'"); expect("no code in the audit", [jejak.includes(baru.kode), jejak.includes(nim)], [false, true]);
  },

  /** What keeps three characters from being guessed. */
  async kunci() {
    const admin = await mulai(), nim = "101012300114", c = await caasBaru(admin, nim, { prodi: "te" }); sql("delete from percobaan_masuk"); const masuk = (n, kode, ip) => masukDari(ip, n, kode); const salah = c.kode === "E00" ? "E01" : "E00";
    const berapa = () => Number(sql(`select count(*) from percobaan_masuk where nim='${nim}' and not berhasil`));
    const rame = await Promise.all(Array.from({ length: 12 }, () => masuk(nim, salah, "127.0.0.21"))); expect("twelve at once: two tries, the rest wait", [rame.filter((x) => x.kode === "salah").length, rame.filter((x) => x.kode === "terlalu_sering").length, berapa()], [2, 10, 2]);
    const t = await masuk(nim, c.kode, "127.0.0.21"); expect("the right code waits too, and is told how long", [t.s, t.kode, t.detik > 0 && t.detik <= 30], [429, "terlalu_sering", true]); expect("another address is free", (await masuk(nim, c.kode, "127.0.0.2")).s, 200);
    for (let i = 3; i < 7; i++) for (let k = 0; k < 2; k++) await masuk(nim, salah, `127.0.0.${i}`); const penuh = await masuk(nim, c.kode, "127.0.0.9"); expect("ten in a day, from anywhere: only the Panitia", [berapa(), penuh.s, penuh.kode], [10, 429, "terkunci_panitia"]); expect("who is signed in stays so", (await c.ke("me")).s, 200);
    expect("Buka Kunci", [(await admin("account-unlock", { nim })).s, (await masuk(nim, c.kode, "127.0.0.9")).s], [200, 200]);
    for (let i = 0; i < 10; i++) await masuk(`10101239990${i}`, "E11", "127.0.1.1"); expect("ten NIMs nobody has: a prank stops nobody", (await masuk(nim, c.kode, "127.0.1.1")).s, 200);
    sql("delete from percobaan_masuk"); sql(`insert into rec_candidate (edition_id,nim,biodata,status,kode) select 1, '20101230000'||(row_number() over () - 1), '{"prodi":"te"}', 'approved', k from (select 'E'||lpad(n::text,2,'0') k from generate_series(0,99) n except select kode from rec_candidate where edition_id=1 limit 10) x`); for (let i = 0; i < 10; i++) await masuk(`20101230000${i}`, "T11", "127.0.1.1");
    const banyak = await masuk(nim, c.kode, "127.0.1.1"); expect("one address trying many CaAs: said to be the address, and until when", [banyak.s, banyak.kode, banyak.jaringan, banyak.detik > 800 && banyak.detik <= 900], [429, "terlalu_sering", true, true]); expect("the campus next door does not notice", (await masuk(nim, c.kode, "127.0.1.2")).s, 200);
    await admin("account-unlock", { nim }); expect("Buka Kunci lets this one through", (await masuk(nim, c.kode, "127.0.1.1")).s, 200);
  },
});
