// The server behind Penerimaan (phase 3k): the final list, codes, confirming, accounts after the announcement, closing.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/penerimaan-api.mjs [scenario ...]
import { expect, rig, run, sql } from "./kit.mjs";
import { BASE } from "../../lib.mjs";
import { api, sebagai } from "./caas-kit.mjs";
import { aktifkan, asisten, baris, daftar, jan, kunci, lihat, mulai, satu, senior, umumkan, WAS, windowSet } from "./terima-kit.mjs";

const putus = (ke, c, decision, reason = null, dari = decision === "tolak" ? "terima" : "tolak") => ke("pn-decide", { id: c.id, decision, reason, dari });
const kode = (ke, ...xs) => ke("pn-codes", { items: xs.map(([c, code, dari = null]) => ({ id: c.id, code, dari })) });

const orang = (nim, kolom = "kode||':'||status") => satu(`select ${kolom} from asisten where nim='${nim}'`);
const jabatan = (nim) => satu(`select count(*) from jabatan_pemegang where nim='${nim}' and selesai is null`);

await run({
    /** Who is in their last year leaves in the step that makes the accounts; who is kept stays. */
    async alumni() {
        const { admin, k } = await mulai();
        const [kepala, tetap, biasa] = [senior(1, "SNA", { tier: "pengelola", role: "kepala-ASO" }), senior(2, "SNB"), senior(3, "SNC")];
        const d = await daftar(admin);
        expect("three in their fourth year, with the role that becomes empty", d.graduates.map((g) => [g.kode, g.role, g.admin, g.stay]), [["SNA", "kepala-ASO", false, false], ["SNB", null, false, false], ["SNC", null, false, false]]);
        expect("an Admin is left", d.admins.length > 0, true);
        expect("their codes can be given on", [d.taken.find((t) => t.kode === "SNC").pergi, (await kode(admin, [k[0], "SNC"])).s], [true, 200]);
        const a = await umumkan(admin), ids = (await daftar(a)).rows.map((r) => r.id);
        expect("nobody left by confirming", orang(kepala), "SNA:aktif");
        expect("a list somebody did not see", [(await a("pn-activate", { dilihat: ids })).kode, (await a("pn-activate", { dilihat: ids, leave: [kepala, kepala], stay: [tetap] })).kode], ["berubah", "berubah"]);
        expect("whose code goes to somebody new cannot be kept", (await aktifkan(a, [biasa])).kode, "kode_bermasalah");
        expect("and nothing of it was kept", [orang(kepala), asisten(k[0])], ["SNA:aktif", ""]);
        const r = await aktifkan(a, [tetap]);
        expect("four accounts, two alumni", [r.s, r.created.length, r.alumni], [200, 4, 2]);
        expect("what they are now", [orang(kepala), orang(tetap), orang(biasa), asisten(k[0])], ["SNA:alumni", "SNB:aktif", "SNC-1:alumni", "SNC:aktif"]);
        expect("no head role, signed out, still on the Lab Profile", [jabatan(kepala), orang(kepala, "tier"), satu(`select count(*) from sesi_putus where siapa='${kepala}'`), orang(kepala, "tampil_profil")], ["0", "asisten", "1", "t"]);
        const lagi = await daftar(a);
        expect("who was kept is remembered, and their code is theirs", [lagi.graduates.map((g) => [g.kode, g.stay]), lagi.taken.find((t) => t.kode === "SNB").pergi], [[["SNB", true]], false]);
        const u = await a("pn-undo", { confirm: "penerimaan", force: true });
        expect("undone together", [u.s, u.alumniBack, orang(kepala), orang(biasa), asisten(k[0])], [200, 2, "SNA:aktif", "SNC:aktif", ""]);
        expect("with the role", [jabatan(kepala), orang(kepala, "tier"), orang(kepala, "tampil_profil")], ["1", "pengelola", "f"]);
        expect("and once more", [(await kunci(a)).s, (await aktifkan(a)).alumni, orang(tetap)], [200, 3, "SNB:alumni"]);
    },
    /** What the undo does when somebody else has their code and role by then, and the rule turned off. */
    async alumniLama() {
        const { admin, k } = await mulai();
        const nim = senior(1, "SNA", { tier: "pengelola", role: "kepala-ASO" }), olehTim = senior(2, "SNB");
        await kode(admin, [k[0], "SNA"]);
        const a = await umumkan(admin);
        await aktifkan(a);
        sql(`insert into audit (aktor_nim,aksi,detail) values ('uji','tim_ubah','{"nim":"${olehTim}","status":"alumni"}')`);
        sql(`insert into jabatan_pemegang (kategori,nim) values ('kepala-ASO','${k[0].nim}')`);
        const u = await a("pn-undo", { confirm: "penerimaan", force: true });
        expect("the new holder stays, the old one is back without both", [u.alumniBack, asisten(k[0]), jabatan(nim), /^[A-Z]{3}:aktif$/.test(orang(nim)) && orang(nim) !== "SNA:aktif"], [1, "SNA:aktif", "0", true]);
        expect("whose status was set in Tim since stays as set there", orang(olehTim), "SNB:alumni");
        const s = (await a("settings")).settings.find((x) => x.key === "penerimaan");
        expect("the rule can be turned off", [(await a("setting-save", { key: "penerimaan", value: { ...s.value, alumniYear: 0 }, at: s.at })).s, (await daftar(a)).graduates], [200, []]);
    },
    /** The last Admin cannot leave, and only who may decide sees the names. */
    async alumniAdmin() {
        const { admin } = await mulai();
        sql("insert into rec_committee (edition_id,asisten_nim,division,seated_by) values (1,'999000000027','acara','uji') on conflict do nothing");
        const nim = senior(1, "SNA", { tier: "admin" });
        const was = await daftar(await sebagai("asisten"));
        expect("who may not decide reads no names", [was.graduates, was.admins], [[], []]);
        const a = await umumkan(admin);
        sql(`update asisten set status='cuti' where nim<>'${nim}' and (tier='admin' or badges ? 'pencipta' or hak_override->>'tim'='true')`);
        const d = await daftar(a);
        expect("none is left", [d.admins, d.graduates.map((g) => g.admin)], [[], [true]]);
        expect("refused, and nothing happened", [(await aktifkan(a)).kode, orang(nim), satu("select count(*) from rec_acceptance where promoted_nim is not null")], ["admin_terakhir", "SNA:aktif", "0"]);
        expect("kept, it goes on", (await aktifkan(a, [nim])).s, 200);
    },
  /** Who is on the list, with what every stage came to; who withdrew is named, not listed. */
  async daftar() {
    const { admin, k } = await mulai(); sql(`update rec_candidate set status='withdrawn', berkas_score=null where id=${k[3].id}`); sql(`update rec_candidate set berkas_score=88 where id=${k[0].id}`);
    const d = await daftar(admin); expect("three, and one who left", [d.rows.length, d.mundur], [3, ["Dewi Contoh"]]); expect("accepted unless somebody says otherwise, each with a code of their own", [d.rows.every((r) => r.decision === "terima"), new Set(d.rows.map((r) => r.code)).size, d.rows.every((r) => !r.saved)], [true, 3, true]);
    const r = d.rows.find((x) => x.id === k[0].id); expect("the stages: no number for Mengajar", [Object.keys(r.scores).sort(), r.scores.berkas], [["berkas", "mengajarVerdict", "tes", "tubes", "wawancara", "wawancaraVerdict"], 88]); expect("not confirmed; the Kalender says when", [d.terkunci, d.diumumkan, d.umum], [null, false, "2027-01-06T05:00:00.000Z"]); expect("the rules", d.aturan, { quota: 24, closeDays: 14, keep: 6, keepUnit: "bulan", autoClose: true, proposeDays: 7, alumniYear: 4 });
  },
  /** One decision at a time, on what the page showed. */
  async putusan() {
    const { admin, k } = await mulai(); expect("no reason, no Tidak Jadi", (await putus(admin, k[0], "tolak")).kode, "data_salah"); expect("with one", (await putus(admin, k[0], "tolak", "Kuota")).s, 200); expect("their code is free again", (({ decision, reason, code }) => [decision, reason, code])(await baris(admin, k[0])), ["tolak", "Kuota", null]);
    expect("a colleague was faster", (await putus(admin, k[0], "tolak", "Pleno", "terima")).kode, "berubah"); expect("the reason alone may change", (await putus(admin, k[0], "tolak", "Pleno", "tolak")).s, 200); expect("back again, without a reason", [(await putus(admin, k[0], "terima")).s, (await baris(admin, k[0])).reason], [200, null]); expect("nobody of the list", (await admin("pn-decide", { id: 999999, decision: "tolak", reason: "Kuota", dari: "terima" })).s, 404);
  },
  /** Codes: a swap, the code of somebody who is not accepted any more, and everything that is wrong. */
  async kode() {
    const { admin, k } = await mulai(); expect("two saved", (await kode(admin, [k[0], "AAA"], [k[1], "BBB"])).s, 200); expect("swapped in one save", (await kode(admin, [k[0], "BBB", "AAA"], [k[1], "AAA", "BBB"])).s, 200); expect("really", [(await baris(admin, k[0])).code, (await baris(admin, k[1])).code], ["BBB", "AAA"]);
    const masalah = async (...x) => (await kode(admin, ...x)).masalah?.map((m) => m.problem); expect("what is wrong with it", [await masalah([k[2], "AB"]), await masalah([k[2], ""]), await masalah([k[2], "CCC"], [k[3], "CCC"]), await masalah([k[2], "AAA"]), await masalah([k[2], "WAS"])], [["format"], ["kosong"], ["ganda", "ganda"], ["dipakai"], ["dipakai"]]);
    expect("small letters are the same code", [(await kode(admin, [k[2], "ccc"])).s, (await baris(admin, k[2])).code], [200, "CCC"]); expect("a colleague changed it meanwhile", (await kode(admin, [k[2], "DDD", null])).kode, "berubah"); await putus(admin, k[0], "tolak", "Kuota"); expect("a code nobody holds any more", (await kode(admin, [k[2], "BBB", "CCC"])).s, 200); expect("none for who is not accepted", (await kode(admin, [k[0], "EEE"])).kode, "berubah");
  },
  /** Whoever is an Asisten right now keeps their code; one who left can get another (orangLama). */
  async punya() {
    const { admin, k } = await mulai(); sql(`insert into asisten (nim,nama,kode,divisi_id,divisi_en,status) values ('${k[0].nim}','Ayu Contoh','AYU','Inti','Core','aktif')`); expect("shown with it", (({ code, punya }) => [code, punya])(await baris(admin, k[0])), ["AYU", { kode: "AYU", status: "aktif" }]); expect("not for the taking here", (await kode(admin, [k[0], "XYZ"])).kode, "berubah"); expect("nor for somebody else on the list", (await kode(admin, [k[1], "AYU"])).masalah?.[0].problem, "dipakai");
  },
  /** What a CaAs proposed: taken over or not, on what was shown. */
  async usul() {
    const { admin, k } = await mulai();
    const minta = (wanted) => admin("pn-wanted", { id: k[0].id, wanted });
    expect("small letters, and twice the same", [(await minta(["zed", "ZED", "NEW"])).s, (await baris(admin, k[0])).wanted], [200, ["ZED", "NEW"]]);
    expect("five at most, three letters each, and of somebody on the list", [(await minta(["AAA", "BBB", "CCC", "DDD", "EEE", "FFF"])).kode, (await minta(["AB"])).kode, (await minta("AAA")).kode, (await admin("pn-wanted", { id: 999999, wanted: [] })).s], ["data_salah", "data_salah", "data_salah", 404]);
    expect("none any more", [(await minta([])).s, (await baris(admin, k[0])).wanted], [200, []]);
  },
  async hak() {
    const { admin, k } = await mulai(); void admin; sql("insert into rec_committee (edition_id,asisten_nim,division,seated_by) values (1,'999000000027','acara','uji') on conflict do nothing"); const was = await sebagai("asisten"); expect("Acara reads, and may not write", [(await daftar(was)).s, (await daftar(was)).boleh, (await putus(was, k[0], "tolak", "Kuota")).s, (await kode(was, [k[0], "AAA"])).s, (await was("pn-confirm", { dilihat: {} })).s, (await was("pn-activate", { dilihat: [] })).s], [200, false, 403, 403, 403, 403]);
    expect("a CaAs and a guest get nothing", [(await k[0].ke("pn-list")).s >= 401, (await api("pn-list")).s], [true, 401]);
  },
  /** Confirming locks the results for the announcement and makes nobody an Asisten. */
  async kunci() {
    const { admin, k } = await mulai(); await putus(admin, k[3], "tolak", "Kuota"); const dulu = satu("select count(*) from asisten"), d = await lihat(admin); expect("a list that is not what stands", (await admin("pn-confirm", { dilihat: { ...d, [k[3].id]: "DEW" } })).kode, "berubah"); expect("nor a code that is not", (await admin("pn-confirm", { dilihat: { ...d, [k[0].id]: "QQQ" } })).kode, "berubah");
    const r = await admin("pn-confirm", { dilihat: d }); expect("confirmed", [r.s, r.diterima, r.tidak, r.revealAt], [200, 3, 1, "2027-01-06T05:00:00.000Z"]); expect("nobody new in the lab", satu("select count(*) from asisten"), dulu); expect("the final results wait", sql(`select proposal, count(*), bool_and(locked), bool_and(reveal_at='2027-01-06T12:00+07') from rec_stage_result where stage='penerimaan' and candidate_id in (${k.map((x) => x.id)}) group by 1 order by 1`).split("\n"), ["gagal|1|t|t", "lolos|3|t|t"]);
    const x = await daftar(admin); expect("said on the list, codes kept", [x.terkunci.revealAt, x.diumumkan, x.tanpaAkun, x.rows.filter((y) => y.decision === "terima").every((y) => y.saved)], ["2027-01-06T05:00:00.000Z", false, 3, true]); expect("twice is refused", (await kunci(admin)).kode, "terkunci"); expect("decisions stand now", (await putus(admin, k[0], "tolak", "Mundur")).kode, "terkunci"); expect("a code may still change", (await kode(admin, [k[0], "ZZA", x.rows.find((y) => y.id === k[0].id).code])).s, 200);
    expect("Mengajar cannot be unlocked under it", (await admin("unlock", { stage: "mengajar" })).kode, "penerimaan_terkunci");
  },
  /** No Pengumuman in the Kalender, no date to wait for: that is said first. */
  async tanpaTanggal() {
    const { admin } = await mulai(); sql("delete from rec_event where edition_id=1 and kind='announcement' and stage='penerimaan'"); expect("refused", (await kunci(admin)).kode, "tanpa_pengumuman"); expect("and shown", (await daftar(admin)).umum, null);
  },
  /** The accounts: from the announcement on, once each. */
  async akun() {
    const { admin, k } = await mulai(); await putus(admin, k[3], "tolak", "Kuota"); await kunci(admin); expect("not before it", (await aktifkan(admin)).kode, "belum_diumumkan"); jan("06T12:05"); const a = await sebagai("admin"); expect("somebody left meanwhile: the list on the screen is old", (await a("pn-activate", { dilihat: [k[0].id] })).kode, "berubah"); const r = await aktifkan(a);
    expect("three accounts, with their codes", [r.s, r.created.length, asisten(k[0]), asisten(k[3])], [200, 3, `${(await baris(a, k[0])).code}:aktif`, ""]); expect("again makes nobody", [(await a("pn-activate", { dilihat: [] })).kode, satu(`select count(*) from asisten where nim in (${k.map((x) => `'${x.nim}'`)})`)], ["kosong", "3"]); expect("their code is an account's now", (await kode(a, [k[0], "ZZA", (await baris(a, k[0])).code])).kode, "sudah_dijadikan"); expect("what was done, newest first", (await daftar(a)).riwayat.map((x) => [x.apa, x.n]), [["akun", 3], ["kunci", 3]]);
  },
  /** Somebody who says no after reading Lolos gets no account; nobody else can be taken off any more. */
  async mundur() {
    const { admin, k } = await mulai(); await putus(admin, k[3], "tolak", "Kuota"); const a = await umumkan(admin); expect("only for that reason", (await putus(a, k[0], "tolak", "Kuota")).kode, "terkunci"); expect("they said no", (await putus(a, k[0], "tolak", "Mundur")).s, 200); expect("whose envelope says Gagal stays out", (await putus(a, k[3], "terima")).kode, "terkunci"); await aktifkan(a); expect("no account", [asisten(k[0]), !!asisten(k[1])], ["", true]); expect("their envelope is as it was", satu(`select proposal from rec_stage_result where stage='penerimaan' and candidate_id=${k[0].id}`), "lolos"); expect("changed their mind", [(await putus(a, k[0], "terima")).s, (await aktifkan(a)).created.length, !!asisten(k[0])], [200, 1, true]);
  },
  /** An old Asisten comes back with their code; a code somebody got in Tim meanwhile is found in time. */
  async kembali() {
    const { admin, k } = await mulai(); sql(`insert into asisten (nim,nama,kode,divisi_id,divisi_en,status) values ('${k[0].nim}','Ayu Contoh','AYU','Inti','Core','alumni')`); await kode(admin, [k[1], "BBB"]); const a = await umumkan(admin); sql("insert into asisten (nim,nama,kode,divisi_id,divisi_en) values ('999000009999','Orang Baru','BBB','Inti','Core')"); const x = await aktifkan(a); expect("the code went to somebody else", [x.kode, x.masalah?.map((m) => m.problem), asisten(k[2])], ["kode_bermasalah", ["dipakai"], ""]);
    await kode(a, [k[1], "BBC", "BBB"]); const r = await aktifkan(a); expect("back with their own", [r.created.length, r.again.map((y) => y.kode), asisten(k[0])], [3, ["AYU"], "AYU:aktif"]);
  },
  /** Undo: before the accounts only the list opens again, after them the accounts go too. */
  async batal() {
    const { admin, k } = await mulai(); await kunci(admin); const p = await admin("pn-undo", { preview: true }); expect("nobody to remove yet", [p.promoted, p.results], [0, 4]); expect("the list is open again", [(await admin("pn-undo", { confirm: "penerimaan" })).s, (await daftar(admin)).terkunci, (await putus(admin, k[0], "tolak", "Kuota")).s], [200, null, 200]); await putus(admin, k[0], "terima"); const a = await umumkan(admin, false); await aktifkan(a);
    expect("accounts and results", [(await a("pn-undo", { confirm: "penerimaan" })).asistenDeleted, asisten(k[0]), (await daftar(a)).terkunci], [4, "", null]); expect("all of it is written down", (await daftar(a)).riwayat.map((x) => x.apa), ["batal", "akun", "kunci", "batal", "kunci"]);
  },
  /** Closed is closed, but nobody is locked out of their account by it. */
  async tutup() {
    const { admin, k } = await mulai(); const a = await umumkan(admin); expect("closed by hand", (await a("pn-close", { confirm: true })).s, 200); expect("nothing can be written", (await putus(a, k[0], "tolak", "Mundur")).s, 423); expect("still four without an account, and they can get it", [(await daftar(a)).tanpaAkun, (await aktifkan(a)).created.length, (await daftar(a)).tanpaAkun], [4, 4, 0]);
  },
  /** Practice: the whole way at once, and nobody becomes an Asisten. */
  async latihan() {
    await mulai(1); const o = await sebagai("asisten"), l = await o("latihan-masuk", { as: "asisten" }), ke = (aksi, body) => api(aksi, body, `${o.cookie}; ${l.cookie}`), dulu = satu("select count(*)||max(kode) from asisten"); const d = await daftar(ke); expect("a list to practise on, with codes to give", [d.rows.length > 5, d.rows.every((r) => !r.punya), d.latihan], [true, true, true]); expect("a code", (await ke("pn-codes", { items: [{ id: d.rows[0].id, code: "ZZA", dari: null }] })).s, 200); expect("confirmed", (await kunci(ke)).s, 200); const r = await aktifkan(ke); expect("accounts on paper only", [r.created.length, r.latihan, satu("select count(*)||max(kode) from asisten")], [d.rows.length, true, dulu]); expect("and back", (await ke("pn-undo", { confirm: "penerimaan" })).s, 200);
  },
  /** Final review 1: Tidak Jadi and back is the same person with the same code, also after they read it. */
  async kodeTetap() {
    const { admin, k } = await mulai(); await kode(admin, [k[0], "ZED"], [k[1], "ZEE"]); await putus(admin, k[0], "tolak", "Kuota"); await putus(admin, k[0], "terima"); expect("before the confirm", (await baris(admin, k[0])).code, "ZED"); await putus(admin, k[1], "tolak", "Kuota"); await kode(admin, [k[2], "ZEE"]); await putus(admin, k[1], "terima"); const b = await baris(admin, k[1]); expect("somebody has it by now: another one", [b.code !== "ZEE", !!b.code], [true, true]);
    const a = await umumkan(admin); await putus(a, k[0], "tolak", "Mundur"); await putus(a, k[0], "terima"); expect("after the announcement", (await baris(a, k[0])).code, "ZED");
  },
  /** Final review 3, 4, 9: one who comes back may get another code, and undo gives back what was. */
  async orangLama() {
    const { admin, k } = await mulai(), orang = (nim, nama, kd, st) => sql(`insert into asisten (nim,nama,kode,divisi_id,divisi_en,status) values ('${nim}','${nama}','${kd}','Inti','Core','${st}')`); orang("999000009998", "Orang Lama", "OLD", "alumni"); orang(k[3].nim, "Dewi Contoh", "DWI", "aktif"); await putus(admin, k[3], "tolak", "Kuota"); const kenapa = async (x) => (await kode(admin, [k[0], x])).masalah?.[0].problem;
    sql(`insert into pengaturan (kunci,nilai) values ('rec_cfg_penerimaan','{"quota":24,"closeDays":14,"keep":6,"alumniYear":0}')`);
    expect("the code of an Asisten who is Tidak Jadi, and stays one", await kenapa("DWI"), "dipakai"); orang(k[1].nim, "Bimo Contoh", "BIM", "alumni"); orang("999000009997", "Orang Baru", "BIM", "aktif"); const x = await kunci(admin); expect("their old code went to somebody else", [x.kode, x.masalah?.map((m) => m.id)], ["kode_bermasalah", [k[1].id]]); expect("the committee gives another", (await kode(admin, [k[1], "BMO"])).s, 200);
    const a = await umumkan(admin); const r = await aktifkan(a); expect("back with the new code", [r.s, r.again?.map((y) => y.kode), asisten(k[1])], [200, ["BMO"], "BMO:aktif"]); expect("undone", (await a("pn-undo", { confirm: "penerimaan", force: true })).s, 200); expect("an alumnus again; their old code is somebody's, so the new one stays", asisten(k[1]), "BMO:alumni");
  },
  /** An alumnus's code may be given on (DECISIONS 55, 10): they go on as OLD-1, also in the schedule, so nobody inherits their seats; until an undo. */
  async kodeBekas() {
    const { admin, k } = await mulai(), orang = (nim, nama, kd, st) => sql(`insert into asisten (nim,nama,kode,divisi_id,divisi_en,status) values ('${nim}','${nama}','${kd}','Inti','Core','${st}')`), lama = () => satu("select kode||':'||status from asisten where nim='999000009998'"), jadwal = () => sql("select semester, asisten->>0, pj from jadwal where id in (99001,99002) order by id"); orang("999000009998", "Orang Lama", "OLD", "alumni"); orang(k[1].nim, "Bimo Contoh", "BIM-1", "alumni"); orang("999000009997", "Orang Baru", "BIM", "aktif");
    sql(`insert into jadwal (id,semester,hari,slot,kelas,asisten,pj) values (99001,'2025-genap',7,1,'UJI-1','["OLD"]','OLD'),(99002,'2026-ganjil',7,1,'UJI-1','["OLD"]','OLD')`); const tulisan = (await daftar(admin)).taken.find((x) => x.kode === "OLD"); expect("said whose it was", tulisan, { kode: "OLD", nama: "Orang Lama", pergi: true, graduate: false }); expect("never proposed, yet it can be typed", [(await kode(admin, [k[0], "OLD"])).s, (await baris(admin, k[0])).code], [200, "OLD"]); expect("nobody loses a code before there are accounts", lama(), "OLD:alumni"); expect("somebody back whose code was given on gets a proposal", /^[A-Z]{3}$/.test((await baris(admin, k[1])).code) && (await baris(admin, k[1])).code !== "BIM", true);
    const a = await umumkan(admin); expect("made", (await aktifkan(a)).s, 200); expect("the code went over, once", [asisten(k[0]), lama(), satu("select count(*) from asisten where kode='OLD'")], ["OLD:aktif", "OLD-1:alumni", "1"]); expect("their seats and their PJ stay theirs, in every semester", jadwal(), "2025-genap|OLD-1|OLD-1\n2026-ganjil|OLD-1|OLD-1"); expect("undone: theirs again", [(await a("pn-undo", { confirm: "penerimaan", force: true })).s, asisten(k[0]), lama(), jadwal()], [200, "", "OLD:alumni", "2025-genap|OLD|OLD\n2026-ganjil|OLD|OLD"]); expect("and the one who came back is as before", asisten(k[1]), "BIM-1:alumni");
  },
  /** Tim gives out the same codes while the accounts are made: every code ends up with one person, and a refusal leaves nothing behind. */
  async kodeSerentak() {
    const { admin, k } = await mulai(), huruf = ["AAA", "BBB", "CCC", "DDD"]; await kode(admin, ...k.map((c, i) => [c, huruf[i]])); const a = await umumkan(admin); const tambah = (x, i) => fetch(`${BASE}/api/session/tim`, { method: "POST", headers: { "content-type": "application/json", origin: BASE, cookie: a.cookie }, body: JSON.stringify({ aksi: "tambah", nim: `99900000970${i}`, nama: "Contoh Bersamaan", kode: x, divisi: null }) }).then((r) => r.json());
    const [r, ...t] = await Promise.all([aktifkan(a), ...huruf.map(tambah), ...huruf.map((x, i) => tambah(x, i + 4))]); expect("each code is one person's", sql("select kode, count(*) from asisten where kode in ('AAA','BBB','CCC','DDD') group by 1 order by 1"), huruf.map((x) => `${x}|1`).join("\n")); expect("of the accounts all or none", [0, 4].includes(Number(satu(`select count(*) from asisten where nim in (${k.map((c) => `'${c.nim}'`)})`))), true); expect("who lost was told", [r.s === 200 || ["berubah", "kode_bermasalah"].includes(r.kode), [...new Set(t.filter((x) => !x.ok).map((x) => x.kode))]], [true, ["kode_dipakai"]]);
  },
  /** Final review 5: somebody who joins after the confirm gets an envelope of their own; the others' stay. */
  async susulan() {
    const { admin, k } = await mulai(); sql(`update rec_candidate set status='withdrawn' where id in (${k[2].id},${k[3].id})`); await kunci(admin); expect("both are back", [(await admin("candidate-reinstate", { id: k[2].id })).s, (await admin("candidate-reinstate", { id: k[3].id })).s], [200, 200]); expect("without an envelope", [(await baris(admin, k[2])).hasil, (await baris(admin, k[0])).hasil], [null, "lolos"]);
    expect("those may still be decided", [(await putus(admin, k[3], "tolak", "Kuota")).s, (await putus(admin, k[0], "tolak", "Kuota")).kode], [200, "terkunci"]); const c = (await baris(admin, k[2])).code; expect("the page is old", (await admin("pn-confirm", { dilihat: {} })).kode, "berubah"); const r = await admin("pn-confirm", { dilihat: { [k[2].id]: c } }); expect("confirmed for the same moment", [r.s, r.diterima, r.tidak, r.revealAt], [200, 1, 1, "2027-01-06T05:00:00.000Z"]); expect("an envelope each", [(await baris(admin, k[2])).hasil, (await baris(admin, k[3])).hasil], ["lolos", "gagal"]); expect("nobody left to confirm", (await admin("pn-confirm", { dilihat: {} })).kode, "terkunci");
    jan("06T12:05"); expect("three accounts", (await aktifkan(await sebagai("admin"))).created?.length, 3);
  },
  /** Final review 7: Mengajar opened with force would take the final list along. */
  async paksa() {
    const { admin, k } = await mulai(); const a = await umumkan(admin); expect("said in the preview", (await a("cut-unlock-force", { stage: "mengajar", preview: true })).blocked?.map((b) => b.kode), ["penerimaan_terkunci"]); expect("refused", (await a("cut-unlock-force", { stage: "mengajar", confirm: "mengajar" })).s, 409); expect("the list is as it was", (await baris(a, k[0])).hasil, "lolos"); await a("pn-undo", { confirm: "penerimaan", force: true }); expect("possible once the list is open", (await a("cut-unlock-force", { stage: "mengajar", confirm: "mengajar" })).s, 200);
  },
  /** Final review 8: the undo reads what stands when its turn comes. */
  async batalSerentak() {
    const { admin, k } = await mulai(); let a = await umumkan(admin); expect("the plain way back is only for before the announcement", (await a("pn-undo", { confirm: "penerimaan", hanya: "daftar" })).kode, "berubah"); expect("not without a word on opened envelopes", (await a("pn-undo", { confirm: "penerimaan" })).kode, "amplop_sudah_dibuka");
    for (let i = 0; i < 6; i++) { const dilihat = (await daftar(a)).rows.map((r) => r.id); const [, u] = await Promise.all([a("pn-activate", { dilihat }), a("pn-undo", { confirm: "penerimaan", force: true })]); const sisa = satu(`select count(*) from asisten where nim in (${k.map((c) => `'${c.nim}'`)})`); if (u.s !== 200 || sisa !== "0") expect(`round ${i}: no account outlives the undo`, [u.s, sisa], [200, "0"]); await a("pn-undo", { confirm: "penerimaan", force: true }); sql(`delete from asisten where nim in (${k.map((c) => `'${c.nim}'`)})`); await kunci(a); }
  },
  /** Once they are an Asisten, the applicant's page cannot take them off the list. */
  async mundurAkun() {
    const { admin, k } = await mulai(); const a = await umumkan(admin, false); await aktifkan(a); expect("refused", (await k[0].ke("withdraw", { confirm: true })).s, 409); expect("still on the list", !!(await baris(a, k[0])), true);
  },
  /** The same moment twice. */
  async serentak() {
    const { admin, k } = await mulai(), d = await lihat(admin); const [x, y] = await Promise.all([admin("pn-confirm", { dilihat: d }), admin("pn-confirm", { dilihat: d })]); expect("one confirms", [x.s, y.s].sort(), [200, 409]); await admin("pn-undo", { confirm: "penerimaan" }); for (let i = 0; i < 6; i++) {
      const [c, t] = await Promise.all([admin("pn-confirm", { dilihat: await lihat(admin) }), putus(admin, k[0], "tolak", "Kuota")]); const hasil = satu(`select coalesce((select proposal from rec_stage_result where stage='penerimaan' and candidate_id=${k[0].id}),'-')`), kini = (await baris(admin, k[0])).decision; if (!((c.s === 200) !== (t.s === 200) && (c.s === 200 ? hasil === "lolos" && kini === "terima" : hasil === "-" && kini === "tolak"))) expect(`round ${i}`, [c.s, t.s, hasil, kini], "one of the two"); if (c.s === 200) await admin("pn-undo", { confirm: "penerimaan" }); else await putus(admin, k[0], "terima");
    }
    const a = await umumkan(admin), ids = (await daftar(a)).rows.map((r) => r.id), [p, q] = await Promise.all([a("pn-activate", { dilihat: ids }), a("pn-activate", { dilihat: ids })]); expect("one makes them", [[p.s, q.s].sort(), satu(`select count(*) from asisten where nim in (${k.map((c) => `'${c.nim}'`)})`)], [[200, 409], "4"]);
  },
    /** When an Asisten may ask: between the times, before an odd semester only, also once the edition is closed. */
    async kodeWaktu() {
        const { admin } = await mulai();
        const was = await sebagai("asisten"), ask = (ke, ...wanted) => ke("code-ask", { wanted });
        const state = async (ke) => (await ke("code-mine")).window?.state;
        expect("nothing set", [await state(was), (await ask(was, "ZED")).kode], ["closed", "usul_ditutup"]);
        const opens = "2027-01-04T01:00:00.000Z";
        expect("not for everybody to set", (await windowSet(was, { opens }).catch(() => ({ s: 403 }))).s, 403);
        expect("an end before the start", (await windowSet(admin, { opens, closes: opens })).s, 400);
        expect("saved", (await windowSet(admin, { opens })).s, 200);
        expect("the odd semester has run since September", [await state(was), (await ask(was, "ZED")).kode], ["odd", "usul_ditutup"]);
        await windowSet(admin, { opens, oddOnly: false });
        expect("that rule is off", [await state(was), (await ask(was, "ZED")).s], ["open", 200]);
        await windowSet(admin, { opens, closes: "2027-01-05T02:59:00.000Z", oddOnly: false });
        expect("over: no new wish, but it can be withdrawn", [await state(was), (await ask(was, "ZEE")).kode, (await ask(was)).s, (await was("code-mine")).request], ["closed", "usul_ditutup", 200, null]);
        const a = await umumkan(admin);
        await aktifkan(a);
        expect("the edition is closed", (await a("pn-close", { confirm: true })).s, 200);
        rig("clock", "2027-08-10T10:00:00+07:00");
        const [late, me] = [await sebagai("admin"), await sebagai("asisten")];
        expect("still set, in August", (await windowSet(late, { opens: "2027-08-09T01:00:00.000Z", closes: "2027-08-20T01:00:00.000Z" })).s, 200);
        expect("another setting is not", (await late("setting-save", { key: "kehadiran", at: null, value: { menit: 5 } })).kode, "edisi_ditutup");
        expect("before the new practicum year", [await state(me), (await ask(me, "ZED")).s], ["open", 200]);
        expect("and decided", [(await late("code-decide", { nim: WAS, dari: "WAS", wanted: ["ZED"], code: "ZED" })).s, orang(WAS, "kode")], [200, "ZED"]);
    },
    /** What an Asisten can ask for, and the first decision on it. */
    async kodeMinta() {
        const { admin, k } = await mulai();
        senior(1, "SNA");
        await kode(admin, [k[0], "AYC"]);
        await windowSet(admin, { opens: "2027-01-04T01:00:00.000Z", oddOnly: false });
        const was = await sebagai("asisten"), ask = (...wanted) => was("code-ask", { wanted });
        const wrong = async (...w) => { const r = await ask(...w); return [r.s, r.kode, r.masalah, r.code]; };
        expect("what is wrong with it", [(await ask("AB")).s, (await ask("ZAA", "ZAB", "ZAC", "ZAD", "ZAE", "ZAF")).s, await wrong("ZED", "RKO"), await wrong("AYC"), await wrong("WAS")], [400, 400, [409, "kode_bermasalah", "dipakai", "RKO"], [409, "kode_bermasalah", "dipakai", "AYC"], [409, "kode_bermasalah", "dipakai", "WAS"]]);
        sql("update asisten set status='alumni' where kode='SNA'");
        expect("two wishes, the first most wanted", [(await ask("ZED", "SNA")).s, (await was("code-mine")).request], [200, { wanted: [{ kode: "ZED", state: "free" }, { kode: "SNA", state: "graduate" }], status: "waiting", reason: null }]);
        const mine = async () => (await admin("code-list")).people.find((p) => p.nim === WAS);
        expect("the committee sees it first in the list", [(await admin("code-list")).people[0].nim, (await mine()).wanted.map((w) => w.kode)], [WAS, ["ZED", "SNA"]]);
        expect("an Asisten cannot decide, nor see who asked", [(await was("code-decide", { nim: WAS, dari: "WAS", wanted: ["ZED", "SNA"], code: "ZED" })).s, (await was("code-list")).s], [403, 403]);
        const decide = (x) => admin("code-decide", { nim: WAS, dari: "WAS", wanted: ["ZED", "SNA"], ...x });
        expect("refused, with the reason", [(await decide({ reason: "Mirip kode lain" })).s, (({ status, reason }) => [status, reason])((await was("code-mine")).request)], [200, ["refused", "Mirip kode lain"]]);
        expect("already answered", (await decide({ code: "ZED" })).kode, "berubah");
        await ask("ZEE"); await ask("ZED", "SNA");
        expect("the page is old", (await decide({ wanted: ["ZEE"], code: "ZEE" })).kode, "berubah");
        await kode(admin, [k[1], "ZED"]);
        expect("a CaAs got it first", [(await decide({ code: "ZED" })).masalah, (await was("code-mine")).request.wanted[0].state], ["dipakai", "taken"]);
        const [x, y] = await Promise.all([decide({ code: "SNA" }), decide({ code: "ZEG" })]);
        expect("two decide at once: one counts", [[x.s, y.s].sort(), ["SNA", "ZEG"].includes(orang(WAS, "kode"))], [[200, 409], true]);
        expect("told so", (await was("code-mine")).request.status, "given");
    },
    /** A code set for somebody who did not ask, and what follows it: the schedule, the mentors, the accepted list. */
    async kodeIkut() {
        const { admin, k } = await mulai();
        const a0 = await umumkan(admin), made = (await daftar(a0)).rows.find((r) => r.id === k[0].id).code;
        await aktifkan(a0);
        const seats = (x) => satu(`select count(*) from jadwal where asisten ? '${x}' or pj='${x}' or pengganti::text like '%"${x}"%' or asisten_modul::text like '%"${x}"%'`);
        const before = seats("WAS");
        for (const [i, m] of ["WAS dan RKO", "rko, was", "WASTE", "DAN WAS"].entries()) sql(`insert into rec_team (edition_id,leader_id,name,mentor) values (1,${k[i].id},'K${i}','${m}')`);
        const a = await sebagai("admin"), set = (nim, dari, code) => a("code-decide", { nim, dari, wanted: [], code });
        expect("has seats to carry", Number(before) > 0, true);
        const two = await Promise.all([set(WAS, "WAS", "ZED"), set(WAS, "WAS", "ZEE")]);
        const now = orang(WAS, "kode");
        expect("two set one at once: the first counts", [two.map((r) => r.s).sort(), two.find((r) => r.s !== 200).kode], [[200, 409], "berubah"]);
        expect("every seat went along", [seats("WAS"), seats(now)], ["0", before]);
        expect("and the mentors, whole names only", sql("select mentor from rec_team where name in ('K0','K1','K2','K3') order by name").split("\n"), [`${now} dan RKO`, `rko, ${now}`, "WASTE", `DAN ${now}`]);
        expect("the audit says who set it", satu(`select detail::jsonb->>'lama'||'>'||(detail::jsonb->>'kode') from audit where aksi='rec_kode_tetap' order by id desc`), `WAS>${now}`);
        const trail = await fetch(`${BASE}/api/session/tim?nim=${WAS}`, { headers: { cookie: a.cookie } }).then((r) => r.json());
        expect("and so does their trail in Tim", trail.jejak[0].aksi, "rec_kode_tetap");
        expect("somebody just accepted gets another one", (await set(k[0].nim, made, "ZAK")).s, 200);
        expect("the accepted list shows it, and the old one is free", [(await baris(a, k[0])).code, (await set(k[1].nim, orang(k[1].nim, "kode"), made)).s, orang(k[1].nim, "kode")], ["ZAK", 200, made]);
        sql(`update asisten set badges='["pencipta"]' where nim='${k[2].nim}'`);
        const kept = orang(k[2].nim, "kode");
        expect("a Pencipta is nobody else's to change", [(await set(k[2].nim, kept, "ZIP")).kode, orang(k[2].nim, "kode")], ["tanpa_hak", kept]);
    },
    /** The codes a CaAs asked for are refused with a reason, until new ones are noted. */
    async kodeTolak() {
        const { admin, k } = await mulai();
        await admin("pn-wanted", { id: k[0].id, wanted: ["ZED", "ZEE"] });
        expect("nothing to refuse", (await admin("pn-refuse", { id: k[1].id, reason: "Mirip" })).kode, "berubah");
        expect("without a reason", (await admin("pn-refuse", { id: k[0].id, reason: " " })).s, 400);
        expect("refused", [(await admin("pn-refuse", { id: k[0].id, reason: "Mirip" })).s, (await baris(admin, k[0])).refused], [200, "Mirip"]);
        const a = await umumkan(admin), last = async () => (await k[0].ke("me")).akhir;
        expect("they read why", (({ refused, wanted }) => [refused, wanted[0].state])(await last()), ["Mirip", "refused"]);
        expect("and cannot take it", (await k[0].ke("code-choose", { kode: "ZED" })).masalah, "ditolak");
        await a("pn-wanted", { id: k[0].id, wanted: ["ZED"] });
        expect("noted anew", [(await last()).refused, (await k[0].ke("code-choose", { kode: "ZED" })).s], [null, 200]);
    },
});
