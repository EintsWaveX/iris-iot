// The server behind Panitia (phase 3l, Task 1): seats and rights changed by two people, settings that follow a right, the registration and attendance settings.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panitia-api.mjs [scenario ...]
import { expect, fresh, rig, run, sql } from "./kit.mjs";
import { api, caasBaru, sebagai } from "./caas-kit.mjs";

const WAS = "999000000027", BAR = "999000000028", CAD = "999000000029", RKO = "999000000001";
const mulai = async () => { fresh(); return sebagai("admin"); };
const kursi = (nim, d, koor = false, judul = null) => { sql(`delete from rec_committee where edition_id=1 and asisten_nim='${nim}'`); if (d) sql(`insert into rec_committee (edition_id,asisten_nim,division,is_koor,title,seated_by) values (1,'${nim}','${d}',${koor},${judul ? `'${judul}'` : "null"},'uji')`); };
const di = (nim) => sql(`select division||':'||is_koor||':'||coalesce(title,'') from rec_committee where edition_id=1 and asisten_nim='${nim}'`);
const set = async (ke, key) => (await ke("settings")).settings.find((x) => x.key === key);
const tulis = async (ke, key, value) => { const s = await set(ke, key); return ke("setting-save", { key, value: { ...s.value, ...value }, at: s.at }); };
const peran = (c, k, p, v) => ({ ...c, peran: { ...c.peran, [k]: v ? [...c.peran[k], p] : c.peran[k].filter((x) => x !== p) } });

await run({
  /** Only the Ketua seat and the Pencipta change the table; what a right needs comes along. */
  async hak() {
    const admin = await mulai(); kursi(WAS, "ketua"); const ketua = await sebagai("asisten"); const a = await ketua("rights-config"); expect("the Admin tier only reads", [(await admin("rights-config")).canManage, (await admin("rights-save", { ...a.config, at: a.at })).s], [false, 403]);
    const r = await ketua("rights-save", { ...peran(a.config, "approve", "pdd", true), at: a.at }); expect("saved, with the right to read", [r.s, r.config.peran.approve.includes("pdd"), r.config.peran.documents.includes("pdd")], [200, true, true]);
  },
  /** Final review 4: practice shows the table and changes nothing, so it offers nothing. */
  async hakLatihan() {
    await mulai(); const o = await sebagai("asisten"), l = await o("latihan-masuk", { as: "asisten" }), r = await api("rights-config", undefined, `${o.cookie}; ${l.cookie}`); expect("only to look at", [r.s, r.canManage, r.practice], [200, false, true]); const p = await (await sebagai("pencipta"))("rights-config"); expect("outside it, who may", [p.canManage, !!p.practice], [true, false]);
  },
  /** Two people at the table: the second one is told, also when both press at once. */
  async hakSerentak() {
    await mulai(); kursi(WAS, "ketua"); const a = await sebagai("asisten"), b = await sebagai("pencipta"); const c = await a("rights-config"); expect("the first", (await a("rights-save", { ...peran(c.config, "bank", "pdd", true), at: c.at })).s, 200); expect("the second is behind", (await b("rights-save", { ...peran(c.config, "bank", "acara", true), at: c.at })).kode, "setelan_berubah"); const kini = await b("rights-config"); expect("nothing lost", [kini.config.peran.bank.includes("pdd"), kini.config.peran.bank.includes("acara")], [true, false]);
    const dua = await Promise.all([a("rights-save", { ...peran(kini.config, "bank", "acara", true), at: kini.at }), b("rights-save", { ...peran(kini.config, "bank", "logistik", true), at: kini.at })]); expect("one of two", dua.map((x) => x.s).sort(), [200, 409]); expect("back to the default", [(await b("rights-reset", {})).s, (await b("rights-config")).at], [200, null]); expect("a table saved since a reset", (await a("rights-save", { ...c.config, at: kini.at })).kode, "setelan_berubah");
  },
  /** A seat is moved from where it was seen; the title goes along inside a division. */
  async kursi() {
    const admin = await mulai(); expect("in", [(await admin("seat", { nim: BAR, division: "acara", dari: null })).s, di(BAR)], [200, "acara:false:"]); expect("somebody already did", (await admin("seat", { nim: BAR, division: "pdd", dari: null })).kode, "berubah"); expect("moved", [(await admin("seat", { nim: BAR, division: "pdd", dari: "acara" })).s, di(BAR)], [200, "pdd:false:"]); expect("out, from where it was", [(await admin("unseat", { nim: BAR, dari: "acara" })).kode, (await admin("unseat", { nim: BAR, dari: "pdd" })).s, di(BAR)], ["berubah", 200, ""]);
  },
  async judul() {
    const admin = await mulai(); kursi(BAR, "acara", false, "Sekretaris"); kursi(CAD, "acara", true); await admin("seat", { nim: BAR, division: "acara", isKoor: true, dari: "acara" }); expect("the star keeps the title and leaves the other", [di(BAR), di(CAD)], ["acara:true:Sekretaris", "acara:false:"]); await admin("seat", { nim: BAR, division: "acara", isKoor: false, title: null, dari: "acara" }); expect("said outright: gone", di(BAR), "acara:false:");
  },
  /** One Ketua and one Koordinator, whatever arrives together. */
  async kursiSerentak() {
    const admin = await mulai(); for (let i = 0; i < 5; i++) { for (const n of [WAS, BAR, CAD]) kursi(n, "acara"); const r = await Promise.all([WAS, BAR, CAD].map((nim) => admin("seat", { nim, division: "acara", isKoor: true, dari: "acara" }))); expect(`round ${i}: nobody refused, one star`, [r.map((x) => x.s), sql("select count(*) from rec_committee where edition_id=1 and division='acara' and is_koor")], [[200, 200, 200], "1"]); }
    for (const n of [WAS, BAR, CAD]) kursi(n, null); const k = await Promise.all([WAS, BAR].map((nim) => admin("seat", { nim, division: "ketua", dari: null }))); expect("one Ketua", k.map((x) => x.kode ?? "ok").sort(), ["ketua_sudah_ada", "ok"]);
  },
  /** The two links, for everybody; an empty one is no link. */
  async formulir() {
    const admin = await mulai(), tamu = await sebagai("guest"); const e = await tamu("edition"); expect("the links as they were", [e.daftar?.formulir.startsWith("https://forms.gle/"), e.daftar?.grupLine.startsWith("https://line.me/")], [true, true]); expect("no numbers of the committee", [e.target, e.angkatan], [undefined, undefined]); expect("changed", (await tulis(admin, "pendaftaran", { formulir: "https://forms.gle/contoh", grupLine: "" })).s, 200); expect("read", (await tamu("edition")).daftar, { formulir: "https://forms.gle/contoh", grupLine: "" }); expect("not a link", (await tulis(admin, "pendaftaran", { formulir: "javascript:alert(1)" })).s, 400);
  },
  async angkatan() {
    const admin = await mulai(); expect("2024 to 2026", (await admin("edition")).angkatan, { dari: 2024, sampai: 2026 }); await tulis(admin, "pendaftaran", { dari: 2025, sampai: 2027 }); const isi = (angkatan) => ({ nim: "101012300901", nama: "Zaki Contoh", biodata: { angkatan, prodi: "tt", kelas: "TT-51-01", phone: "081200000000", lineId: "zaki", mkIot: true, praktikumIot: null } }); expect("too old now", (await admin("candidate-add", isi(2024))).field, "angkatan"); expect("taken", (await admin("candidate-add", isi(2027))).s, 200);
  },
  /** A jurusan somebody belongs to stays; letters may change. */
  async jurusan() {
    const admin = await mulai(); await caasBaru(admin, "101012300902", { prodi: "tb" }); const s = await set(admin, "kodeCaas"); const tanpa = { jurusan: s.value.jurusan.filter((j) => j.prodi !== "tb") }; const r = await tulis(admin, "kodeCaas", tanpa); expect("refused, by name", [r.s, r.kode, r.nama, r.n >= 1], [409, "jurusan_dipakai", "Teknik Biomedis", true]); expect("another letter is fine", (await tulis(admin, "kodeCaas", { jurusan: s.value.jurusan.map((j) => (j.prodi === "tb" ? { ...j, huruf: "M" } : j)) })).s, 200); sql("update rec_candidate set biodata = biodata || '{\"prodi\":\"tt\"}' where biodata->>'prodi'='tb'"); expect("nobody left: gone", (await tulis(admin, "kodeCaas", tanpa)).s, 200);
  },
  /** First Meet takes its attendance that long before the end. */
  async absen() {
    const admin = await mulai(); const id = Number(sql("select id from rec_event where edition_id=1 and stage='first_meet' and kind='meeting' limit 1")); sql(`update rec_event set starts_on='2026-11-14', ends_on='2026-11-14', day_start='18:30', day_end='21:00' where id=${id}`); rig("clock", "2026-11-14T13:10:00.000Z"); const ke = await sebagai("admin"); const buka = async () => (await ke("qr-events")).events.find((e) => e.id === id); expect("30 minutes", [(await buka()).open, (await buka()).opensAt], [false, "20:30"]); await tulis(ke, "kehadiran", { menit: 60 }); expect("an hour", [(await buka()).open, (await buka()).opensAt], [true, "20:00"]); expect("too long", (await tulis(ke, "kehadiran", { menit: 300 })).s, 400);
  },
  /** The table decides who changes a setting and who hides Oprec. */
  async setelanHak() {
    await mulai(); kursi(WAS, "pdd"); const was = await sebagai("asisten"), pct = await sebagai("pencipta"); expect("PDD: no", [(await set(was, "words")).canEdit, (await tulis(was, "words", {})).s, (await was("visibility", { hidden: false })).s], [false, 403, 403]); const c = await pct("rights-config"); await pct("rights-save", { ...peran(peran(c.config, "bank", "pdd", true), "board", "pdd", true), at: c.at }); expect("now yes", [(await set(was, "words")).canEdit, (await tulis(was, "words", {})).s, (await was("visibility", { hidden: false })).s, (await set(was, "docs")).canEdit], [true, 200, 200, false]);
  },
});
