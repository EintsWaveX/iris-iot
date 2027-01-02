// The calendar's server (phase 3e, Task 1): two editors, the envelopes behind a moved Pengumuman, and what a delete may not take with it. No page but the sign-in.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-acara-api.mjs [scenario ...]
import { clock, expect, fresh, run, sql } from "./kit.mjs";
import { caasBaru, sebagai } from "./caas-kit.mjs";

const WAS = "999000000027";
const mulai = async () => { fresh(); clock("20:00"); return sebagai("admin"); };
const acara = async (admin, id) => (await admin("calendar")).events.find((e) => e.id === id);
const buka = (id, stage) => sql(`select to_char(reveal_at at time zone 'Asia/Jakarta','DD HH24:MI') from rec_stage_result where candidate_id=${id} and stage='${stage}'`);
const kunci = (id, stage, saat, x = "null") => sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked,reveal_at,opened_at) values (${id},'${stage}','lolos',true,'${saat}',${x})`);

await run({
  /** Two people have the same event open (B8). */
  async berdua() {
    const admin = await mulai(), a = await acara(admin, 16), { id, sort, ...isi } = a; expect("an event says which version it is", typeof a.versi, "string");
    const satu = await admin("event-save", { ...isi, id, title: "Techmeet Satu", confirm: true }); expect("the first save", [satu.s, satu.event?.title, satu.event?.versi !== a.versi], [200, "Techmeet Satu", true]);
    const dua = await admin("event-save", { ...isi, id, title: "Techmeet Dua", confirm: true }); expect("the second is told, with the newer one", [dua.s, dua.kode, dua.event?.title, (await acara(admin, id)).title], [409, "berubah", "Techmeet Satu", "Techmeet Satu"]);
    expect("a stale drag too", (await admin("event-move", { id, versi: a.versi, startsOn: "2026-12-13", endsOn: "2026-12-13", confirm: true })).kode, "berubah"); expect("a stale delete too", (await admin("event-delete", { id, versi: a.versi, confirm: true })).kode, "berubah");
    expect("with the newer version it goes through", (await admin("event-save", { ...isi, id, versi: satu.event.versi, title: "Techmeet Dua", confirm: true })).event?.title, "Techmeet Dua");
  },
  /** The Pengumuman moves after the lock (B3). Event 15 is 11 December. */
  async amplop() {
    const admin = await mulai(), [a, b, c] = [await caasBaru(admin, "101012300401"), await caasBaru(admin, "101012300402"), await caasBaru(admin, "101012300403")], e = await acara(admin, 15); const lama = `2026-12-11T${e.dayStart ?? "12:00"}:00+07`;
    kunci(a.id, "wawancara", lama); kunci(b.id, "wawancara", "2026-12-10T09:00:00+07"); kunci(c.id, "tes_tulis", lama);
    const tanya = await admin("event-move", { id: 15, versi: e.versi, startsOn: "2026-12-12", endsOn: "2026-12-12" }); expect("it asks, and says how many envelopes go along", [tanya.kode, tanya.amplop], ["perlu_konfirmasi", 1]); expect("nothing moved yet", buka(a.id, "wawancara"), `11 ${e.dayStart ?? "12:00"}`);
    const jadi = await admin("event-move", { id: 15, versi: e.versi, startsOn: "2026-12-12", endsOn: "2026-12-12", confirm: true }); expect("moved, and said", [jadi.s, jadi.amplop], [200, 1]);
    expect("the sealed one follows; one with a time of its own and another stage do not", [buka(a.id, "wawancara"), buka(b.id, "wawancara"), buka(c.id, "tes_tulis")], [`12 ${e.dayStart ?? "12:00"}`, "10 09:00", `11 ${e.dayStart ?? "12:00"}`]);
    const { id, sort, ...isi } = jadi.event; const jam = await admin("event-save", { ...isi, id, dayStart: "15:30", dayEnd: "16:00", confirm: true }); expect("a new hour moves it as well", [jam.amplop, buka(a.id, "wawancara")], [1, "12 15:30"]);
    clock("20:00", "13"); const lewat = await (await sebagai("admin"))("event-move", { id, versi: jam.event.versi, startsOn: "2026-12-20", endsOn: "2026-12-20", confirm: true }); expect("open already: it stays open", [lewat.s, lewat.amplop, buka(a.id, "wawancara")], [200, 0, "12 15:30"]);
  },
  /** A sealed result never opens because its Pengumuman was moved to a time that has passed. */
  async lampau() {
    const admin = await mulai(), a = await caasBaru(admin, "101012300404"), e = await acara(admin, 15), lama = `2026-12-11T${e.dayStart ?? "12:00"}:00+07`; kunci(a.id, "wawancara", lama); const { id, sort, ...isi } = e;
    const geser = await admin("event-move", { id: 15, versi: e.versi, startsOn: "2026-11-30", endsOn: "2026-11-30", confirm: true }); expect("a move into the past is refused, with how many wait", [geser.s, geser.kode, geser.amplop], [409, "amplop_lewat", 1]);
    const jam = await admin("event-save", { ...isi, id, startsOn: "2026-12-01", endsOn: "2026-12-01", dayStart: "19:59", dayEnd: "21:00", confirm: true }); expect("a minute ago too", jam.kode, "amplop_lewat"); expect("still sealed, the calendar untouched", [buka(a.id, "wawancara"), sql("select starts_on from rec_event where id=15")], [`11 ${e.dayStart ?? "12:00"}`, "2026-12-11"]);
    expect("a minute ahead may", (await admin("event-save", { ...isi, id, startsOn: "2026-12-01", endsOn: "2026-12-01", dayStart: "20:30", dayEnd: "21:00", confirm: true })).amplop, 1); sql(`delete from rec_stage_result where candidate_id=${a.id}`); const kini = await acara(admin, 15); expect("without an envelope a past day is only a day", (await admin("event-move", { id: 15, versi: kini.versi, startsOn: "2026-11-30", endsOn: "2026-11-30", confirm: true })).s, 200);
  },
  /** Whoever may edit the calendar but not lock results cannot shift when the sealed ones open; nor does the calendar move alone. */
  async hakAmplop() {
    const admin = await mulai(), a = await caasBaru(admin, "101012300405"), e = await acara(admin, 15), lama = `2026-12-11T${e.dayStart ?? "12:00"}:00+07`; kunci(a.id, "wawancara", lama);
    sql(`delete from rec_committee where edition_id=1 and asisten_nim='${WAS}'`); sql(`insert into rec_committee (edition_id,asisten_nim,division,seated_by) values (1,'${WAS}','acara','${WAS}')`); const was = await sebagai("asisten"), geser = (h) => was("event-move", { id: 15, versi: e.versi, startsOn: h, endsOn: h, confirm: true });
    const r = await geser("2026-12-12"); expect("the Acara seat may not move sealed results", [r.s, r.kode], [403, "amplop_hak"]); expect("nothing moved", [buka(a.id, "wawancara"), sql("select starts_on from rec_event where id=15")], [`11 ${e.dayStart ?? "12:00"}`, "2026-12-11"]);
    sql(`delete from rec_stage_result where candidate_id=${a.id}`); expect("with nothing sealed it may move the day", (await geser("2026-12-12")).s, 200);
  },
  /** What a delete would take along, and a registration made again (B9). */
  async hapus() {
    const admin = await mulai(), c = await caasBaru(admin, "101012300411"); sql(`insert into rec_attendance (candidate_id,event_id,via) values (${c.id},5,'qr')`); sql("insert into rec_slot (edition_id,stage,event_id,room,starts_at,ends_at,capacity) values (1,'mengajar',22,'P313','2026-12-22T18:30+07','2026-12-22T21:00+07',5)");
    const hadir = await admin("event-delete", { id: 5, confirm: true }); expect("attendance is never deleted with its event", [hadir.s, hadir.kode, hadir.hadir, sql("select count(*) from rec_attendance where event_id=5")], [409, "acara_dipakai", 1, "1"]);
    const ruang = await admin("event-delete", { id: 22, confirm: true }); expect("nor an event with rooms", [ruang.kode, ruang.ruang], ["acara_dipakai", 1]);
    const lama = await acara(admin, 1); expect("registration has its gate", lama.gates.includes("daftar"), true); expect("it can go", (await admin("event-delete", { id: 1, confirm: true })).s, 200);
    const { id, sort, versi, ...isi } = lama; const balik = await admin("event-save", { ...isi, confirm: true }); expect("undo brings its gates back", balik.event?.gates, lama.gates);
    const t = await acara(admin, 16), { id: i16, sort: s16, versi: _v, ...isi16 } = t; await admin("event-delete", { id: 16, confirm: true }); const lagi = await admin("event-save", { ...isi16, dulu: { id: i16, sort: s16 }, confirm: true }); expect("undo gives it its own number and place back, so its QR setup still fits", [lagi.event?.id, lagi.event?.sort], [16, s16]);
    expect("a number in use, or one never given out, is refused", [(await admin("event-save", { ...isi16, dulu: { id: 16, sort: s16 }, confirm: true })).kode, (await admin("event-save", { ...isi16, dulu: { id: 99999, sort: 0 }, confirm: true })).kode, (await admin("event-save", { ...isi16, dulu: { id: "16", sort: 0 }, confirm: true })).kode], ["berubah", "data_salah", "data_salah"]);
    const baru = await admin("event-save", { kind: "registration", title: "Pendaftaran Tambahan", startsOn: "2027-02-01", endsOn: "2027-02-05", stage: "berkas", confirm: true }); expect("a new registration opens registration", baru.event?.gates, ["daftar"]);
    expect("a kept event keeps an empty list", (await admin("event-save", { ...isi, title: "Tanpa Gerbang", gates: [], confirm: true })).event?.gates, []);
  },
  /** What the rail needs to know about each stage: nothing, sealed, or announced. */
  async rel() {
    const admin = await mulai(), a = await caasBaru(admin, "101012300421"), b = await caasBaru(admin, "101012300422");
    expect("nothing locked", (await admin("edition")).kunci, {});
    kunci(a.id, "berkas", "2026-11-11T12:00+07"); kunci(a.id, "wawancara", "2026-12-11T12:00+07"); sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked) values (${b.id},'tubes','lolos',false)`);
    const k = (await admin("edition")).kunci; expect("announced, sealed, and a proposal that says nothing yet", [k.berkas, k.wawancara, "tubes" in k], ["umum", "kunci", false]);
    expect("an Asisten outside the Panitia is not told", (await (await sebagai("asisten"))("edition")).kunci ?? null, null); expect("nor a visitor", (await (await import("./caas-kit.mjs")).api("edition")).kunci ?? null, null);
  },
});
