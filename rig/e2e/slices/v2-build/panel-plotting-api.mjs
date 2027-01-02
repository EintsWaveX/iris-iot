// The server behind Plotting (phase 3h, Task 2): Susulan rooms, the event of a new room, two people at once, and the rules the committee sets.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-plotting-api.mjs [scenario ...]
import { expect, run, sql } from "./kit.mjs";
import { sebagai } from "./caas-kit.mjs";
import { di, jam, minta, mulai, ruang, satu, taruh } from "./plot-kit.mjs";

const T = "tes_tulis", isi = (id) => Number(sql(`select count(*) from rec_slot_assignment where slot_id=${id}`)), papan = (ke) => ke(`slots?stage=${T}`);
const pindah = (ke, c, dari, tujuan, x = {}) => ke("slot-set", { op: "move", stage: T, candidateId: c.id, from: dari, toSlot: tujuan, ...x });

await run({
  /** A Susulan room and an evening that began are for the committee's hand only. */
  async susulan() {
    const { admin, k: [a, b, c, d] } = await mulai(4), biasa = ruang("TULT 0604", "11-17", 2), susul = ruang("Lab IRIS", "11-20", 10, { acara: 8 }), jalan = ruang("TULT 0101", "11-13", 9, { dari: "08:00", ke: "11:00" });
    expect("a CaAs sees only rooms they may take", (await a.ke("slots")).stages.map((s) => s.slots.map((x) => x.id)), [[biasa]]); for (const [apa, id] of [["Susulan", susul], ["running", jalan]]) expect(`picking the ${apa} room`, await a.ke("slot-pick", { slotId: id }).then((r) => [r.s, r.kode]), [404, "slot_salah"]);
    expect("the normal one is fine", (await b.ke("slot-pick", { slotId: biasa })).s, 200); expect("asking for the Susulan room", await b.ke("slot-change", { toSlot: susul, reason: "Bentrok jadwal kuliah" }).then((r) => [r.s, r.kode]), [404, "slot_salah"]);
    const r = await admin("slot-autofill", { stage: T }); expect("Auto Isi fills only what can be picked", [r.placed, r.left, isi(biasa), isi(susul), isi(jalan)], [1, 2, 2, 0, 0]);
    expect("the committee seats there by hand", [(await pindah(admin, c, null, susul)).s, di(c)], [200, susul]); expect("and that CaAs sees their own room", (await c.ke("slots")).stages[0].slots.map((x) => x.id), [biasa, susul]); expect("the others do not", (await d.ke("slots")).stages[0].slots.map((x) => x.id), [biasa]);
  },
  /** B16: a room belongs to the event of its own evening. */
  async acara() {
    const { admin } = await mulai(0), dua = Number(satu("insert into rec_event (edition_id,kind,title,starts_on,ends_on,day_start,day_end,internal,audience,gates,stage,sort) select edition_id,kind,'Tes Tulis kedua','2026-11-24','2026-11-24',day_start,day_end,internal,audience,gates,stage,sort+1 from rec_event where id=7 returning id"));
    const buat = async (hari) => { const r = await admin("slot-set", { op: "create", stage: T, room: `R${hari}`, startsAt: `2026-11-${hari}T18:30:00+07:00`, endsAt: `2026-11-${hari}T21:00:00+07:00`, capacity: 5 }); return r.slot?.eventId; }; expect("first test, second test, Susulan, a day of none", [await buat(18), await buat(24), await buat(20), await buat(28)], [7, dua, 8, 7]);
  },
  /** Two in the same moment: one of them hears it, nobody loses a seat, nothing breaks. */
  async serentak() {
    const { admin, k: [a, b] } = await mulai(2), [r1, r2, r3] = ["11-17", "11-18", "11-19"].map((h, i) => ruang(`R${i + 1}`, h, 9)); const beda = [], pilih = [], hapus = [], muat = [], putus = [];
    for (let i = 0; i < 12; i++) {
      taruh(a, r1); let x = await Promise.all([pindah(admin, a, r1, r2), pindah(admin, a, r1, r3)]); beda.push(x.map((r) => r.kode ?? r.s).sort().join());
      sql(`delete from rec_slot_assignment where candidate_id in (${a.id},${b.id})`); x = await Promise.all([pindah(admin, a, null, r2), pindah(admin, a, null, r3)]); beda.push(x.map((r) => r.kode ?? r.s).sort().join());
      x = await Promise.all([b.ke("slot-pick", { slotId: r1 }), pindah(admin, b, null, r3)]); pilih.push([x[0].s === 200 ? di(b) === r1 : x[0].kode === "sudah_pilih", x[1].s === 200 ? di(b) === r3 : x[1].kode === "berubah"].join());
      sql(`delete from rec_slot_assignment where candidate_id=${b.id}`); const r4 = ruang("R4", "11-18", 9); x = await Promise.all([b.ke("slot-pick", { slotId: r4 }), admin("slot-set", { op: "delete", id: r4 })]); hapus.push(x.map((r) => r.kode ?? r.s).join() + (x[0].s === 200 && di(b) !== r4 ? " LOST" : ""));
      sql(`delete from rec_slot_assignment where candidate_id=${b.id}`); const r5 = ruang("R5", "11-18", 2); taruh(a, r5); x = await Promise.all([b.ke("slot-pick", { slotId: r5 }), admin("slot-set", { op: "edit", id: r5, capacity: 1 })]); muat.push(isi(r5) <= Number(sql(`select capacity from rec_slot where id=${r5}`)) && x.every((r) => r.s < 500));
      taruh(a, r1); sql(`delete from rec_slot_change`); const m = minta(a, r1, r2); x = await Promise.all([admin("slot-decide", { id: m, approve: true }), pindah(admin, a, r1, r3)]); putus.push(x.filter((r) => r.s === 200).length === 1 && x.every((r) => r.s === 200 || r.s === 409));
    }
    const unik = (y) => [...new Set(y)].sort(); expect("two moves of one CaAs: one holds, the other is told", unik(beda), ["200,berubah"]); expect("a pick and a move", unik(pilih), ["true,true"]);
    expect("a pick and a delete: never a seat that is gone", unik(hapus).filter((x) => !["200,slot_terisi", "slot_salah,200"].includes(x)), []); expect("a pick and fewer seats: never over", unik(muat), [true]); expect("approve and move: one of the two", unik(putus), [true]);
    taruh(a, r2); expect("a move from an old screen", [(await pindah(admin, a, r1, r3)).kode, di(a)], ["berubah", r2]); expect("without `from` it just moves, as before", [(await admin("slot-set", { op: "move", stage: T, candidateId: a.id, toSlot: r3 })).s, di(a)], [200, r3]);
  },
  /** The rules of the setting reach the CaAs, the committee and the Susulan. */
  async aturan() {
    const { admin, k: [a] } = await mulai(1), r1 = ruang("R1", "11-17", 5), r2 = ruang("R2", "11-18", 5); taruh(a, r1); const lihat = async () => { const s = (await a.ke("slots")).stages[0]; return [s.alasanMin, s.changeUntil, s.canChange]; }, tenggat = async () => (await admin(`ms-list?stage=${T}`)).deadline;
    expect("the start: H-1, ten letters, the day before at noon", [await lihat(), await tenggat()], [[10, "2026-11-16T17:00:00.000Z", true], "2026-11-19T05:00:00.000Z"]); expect("a wrong value is refused", (await admin("setting-save", { key: "plotting", value: { ubahHari: 0 } })).s, 400);
    expect("saved", (await admin("setting-save", { key: "plotting", value: { ubahHari: 3, alasanMin: 20, susulanHari: 2, susulanJam: 15 } })).s, 200); expect("followed", [await lihat(), await tenggat()], [[20, "2026-11-14T17:00:00.000Z", true], "2026-11-18T08:00:00.000Z"]); const tanya = (reason) => a.ke("slot-change", { toSlot: r2, reason });
    expect("a short reason", await tanya("Urusan keluarga").then((r) => [r.kode, r.field]), ["data_salah", "reason"]); jam("11-15T01:00"); expect("past the new cutoff", [(await tanya("Ada kelas pengganti di jam yang sama")).kode, (await lihat())[2]], ["lewat_batas", false]); jam("11-14T23:00"); expect("before it", (await tanya("Ada kelas pengganti di jam yang sama")).s, 200);
  },
  /** What the board carries, and a request whose room began meanwhile. */
  async baca() {
    const { admin, k: [a, b, c] } = await mulai(3), r1 = ruang("R1", "11-17", 5), r2 = ruang("R2", "11-18", 5), s = ruang("Lab IRIS", "11-20", 5, { acara: 8 }); taruh(a, r1); taruh(b, r2); const lama = minta(a, r1, r2, { pada: "2026-11-12T09:00+07" }), baru = minta(b, r1, r2, { status: "declined", oleh: "999000000001", catatan: "Contoh" });
    const d = await papan(admin); expect("codes everywhere", [d.slots[0].seats[0].kode, d.unplaced.map((x) => x.kode), d.requests.map((x) => x.kode)], [a.kode, [c.kode], [a.kode, b.kode]]); expect("open requests first, and who decided", d.requests.map((x) => [x.id, x.decidedBy]), [[lama, null], [baru, "RKO"]]); expect("which room is Susulan", d.slots.map((x) => [x.id, x.susulan]), [[r1, false], [r2, false], [s, true]]); expect("the rules come with it", [d.aturan?.mulai, d.aturan?.kursi], ["18:30", 15]);
    const t = JSON.stringify(await c.ke("slots")); expect("a CaAs reads nobody else", [a.nim, b.nim, "Ayu", "Bimo", a.kode].filter((x) => t.includes(x)), []); jam("11-18T19:00"); const lagi = await sebagai("admin"); expect("the room began: not approved any more", [(await lagi("slot-decide", { id: lama, approve: true })).kode, di(a)], ["lewat_batas", r1]); expect("but declined", (await lagi("slot-decide", { id: lama, approve: false })).s, 200);
  },
  /** The review's findings: a request whose room is deleted, and a Susulan seat two people touch at once. */
  async tinjau() {
    const { admin, k: [a, b] } = await mulai(2), r1 = ruang("R1", "11-17", 9), s1 = ruang("Lab IRIS", "11-20", 9, { acara: 8 }), s2 = ruang("P313", "11-20", 9, { acara: 8 }); const setuju = [], kode = (x) => x.map((r) => r.kode ?? r.s).join();
    for (let i = 0; i < 25; i++) { const r = ruang("R9", "11-18", 9); taruh(a, r1); sql("delete from rec_slot_change"); const m = minta(a, r1, r); setuju.push(kode(await Promise.all([admin("slot-decide", { id: m, approve: true }), admin("slot-set", { op: "delete", id: r })]))); sql(`delete from rec_slot_assignment where candidate_id=${a.id}`); }
    expect("approve while the room is deleted: one of the two, never a crash", [...new Set(setuju)].filter((x) => !["200,slot_terisi", "status_salah,200"].includes(x)), []); sql("delete from rec_slot where room='R9'");
    const r = ruang("R8", "11-18", 9); taruh(a, r1); sql("delete from rec_slot_change"); const m = minta(a, r1, r); expect("the room somebody asked for goes", (await admin("slot-set", { op: "delete", id: r })).s, 200); expect("their request cannot be approved, but it can be closed", [(await admin("slot-decide", { id: m, approve: true })).kode, (await admin("slot-decide", { id: m, approve: false })).s, sql(`select status from rec_slot_change where id=${m}`)], ["status_salah", 200, "declined"]);
    const lepas = (aksi, x = {}) => admin(aksi, { id: b.id, stage: T, ...x }), tawar = () => { sql(`delete from rec_makeup`); sql(`insert into rec_makeup (candidate_id,stage,from_slot_id,offered_by,status) values (${b.id},'${T}',${r1},'999000000001','ya')`); taruh(b, s1); };
    for (const [aksi, x] of [["ms-release", {}], ["ms-retract", {}], ["ms-record", { ans: "tidak", via: "line", note: "Tidak bisa hari itu" }]]) {
      const hasil = []; for (let i = 0; i < 8; i++) { tawar(); const y = await Promise.all([lepas(aksi, { from: s1, ...x }), pindah(admin, b, s1, s2)]); hasil.push(kode(y) + (y[1].s === 200 && di(b) !== s2 ? " LOST" : "")); }
      expect(`${aksi} and a move: one holds, the other is told`, [...new Set(hasil)].filter((h) => !["200,berubah", "berubah,200"].includes(h)), []);
      tawar(); taruh(b, s2); expect(`${aksi} from an old screen`, [(await lepas(aksi, { from: s1, ...x })).kode, di(b), sql("select status from rec_makeup")], ["berubah", s2, "ya"]); expect(`${aksi} without from works as before`, [(await lepas(aksi, x)).s, di(b)], [200, r1]);
    }
    const besok = ruang("R7", "11-14", 9); sql("delete from rec_slot_change"); minta(a, r1, besok); jam("11-14T19:00"); const lihat = (await a.ke("slots")).stages?.[0]; expect("the room they asked for keeps its name after it began", [lihat?.change?.toSlot, lihat?.slots.map((x) => x.id)], [besok, [besok, r1]]);
  },
});
