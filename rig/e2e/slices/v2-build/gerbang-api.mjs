// The SeeLabs gate's turns (DECISIONS 54) on a real database: one person at a time, who may do what, and how a turn ends.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/gerbang-api.mjs [scenario ...]
import { BASE } from "../../lib.mjs";
import { clock, expect, fresh, run, sql } from "./kit.mjs";

const ORANG = { admin: "999000000001", pencipta: "999000000030", asisten: "999000000027", dua: "999000000023", tiga: "999000000026", empat: "999000000016", lima: "999000000011" };
/** A restore restarts the server, so a kept connection may be dead: once more. */
const minta = (...a) => fetch(...a).catch(() => fetch(...a));
const kirim = async (jalur, { cookie = "", body, ...h } = {}) => {
  const r = await minta(`${BASE}${jalur}`, { method: body === undefined ? "GET" : "POST", headers: { origin: BASE, "content-type": "application/json", cookie, ...h }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { s: r.status, set: r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "), ...(await r.json().catch(() => ({}))) };
};
/** Signed in, with a password of their own unless `awal`. */
const sebagai = async (siapa, { awal = false } = {}) => {
  const nim = ORANG[siapa]; sql(`update asisten set password_hash=null where nim='${nim}'`); const m = await kirim("/api/auth/assistant", { body: { nim, password: `${nim}rig` } });
  if (!m.ok) throw new Error(`sign-in ${siapa}: ${JSON.stringify(m)}`);
  sql(`update asisten set password_hash=${awal ? "null" : "'milik-sendiri'"} where nim='${nim}'`);
  return Object.assign((aksi, x = {}) => kirim("/api/session/gerbang", { cookie: m.set, body: aksi && { aksi, ...x } }), { cookie: m.set, nim });
};
const SET = { nyala: true, diamMenit: 15, ingatMenit: 2, tutupDetik: 60, hilangMenit: 30 };
const mulai = async (nyala = true) => { fresh(); clock("20:00"); sql("delete from seelabs_giliran"); const admin = await sebagai("admin"); if (nyala) await admin("atur", SET); return admin; };
const baris = () => sql("select nim, cara, oleh, kunci is null, to_char(selesai at time zone 'Asia/Jakarta','HH24:MI') from seelabs_giliran order by id desc limit 1");

await run({
  /** Off until somebody with the right switches it on. */
  async mati() {
    const admin = await mulai(false), a = await sebagai("asisten");
    const g = await a(); expect("off by default, and it says so", [g.s, g.nyala, g.giliran], [200, false, null]); expect("no settings for an ordinary Asisten", g.kelola, null);
    expect("nobody gets in", (await a("masuk")).kode, "mati"); expect("nor an Admin", (await admin("masuk")).kode, "mati"); expect("nothing written", sql("select count(*) from seelabs_giliran"), "0");
    expect("an ordinary Asisten cannot switch it on", [(await a("atur", SET)).s, (await a()).nyala], [403, false]);
    expect("numbers out of range are refused", (await admin("atur", { ...SET, diamMenit: 1 })).kode, "format_salah");
    expect("an Admin can", [(await admin("atur", { ...SET, diamMenit: 20 })).ok, (await a()).nyala, (await admin()).kelola?.set.diamMenit], [true, true, 20]);
    expect("and it is in the audit log", sql("select count(*) from audit where aksi='seelabs_gerbang'"), "1");
  },
  /** Only signed-in, active Asisten with a password of their own. */
  async siapa() {
    await mulai(); expect("a visitor", (await kirim("/api/session/gerbang")).s, 401);
    const p = await kirim("/api/auth/student", { body: { nim: "999100000001", tujuan: "lihat" } }); expect("a Praktikan", (await kirim("/api/session/gerbang", { cookie: p.set, body: { aksi: "masuk" } })).s, 403);
    const awal = await sebagai("asisten", { awal: true }); expect("the starting password", [(await awal("masuk")).kode, (await awal()).sandiAwal], ["sandi_awal", true]);
    const dua = await sebagai("dua"); for (const st of ["cuti", "nonaktif", "alumni"]) { sql(`update asisten set status='${st}' where nim='${dua.nim}'`); expect(st, [(await dua()).s, (await dua("masuk")).s], [403, 403]); }
    sql(`update asisten set status='aktif' where nim='${dua.nim}'`); const m = await dua("masuk"); expect("active: a ticket and where to take it", [m.ok, /^\d+\.[\w-]{12}\.\d+\.[\w-]{43}$/.test(m.tiket), m.alamat], [true, true, "https://seelabs.irisiotlab.com/_iris/"]);
    expect("the turn's key is never in an answer", JSON.stringify([m, await dua()]).includes(sql("select kunci from seelabs_giliran where selesai is null")), false);
  },
  /** Everybody presses at the same moment: one gets in. */
  async bersamaan() {
    await mulai(); const semua = []; for (const k of ["admin", "pencipta", "asisten", "dua", "tiga", "empat", "lima"]) semua.push(await sebagai(k));
    for (let i = 0; i < 5; i++) {
      sql("delete from seelabs_giliran"); const j = await Promise.all([...semua, ...semua].map((o) => o("masuk"))); const nim = sql("select nim from seelabs_giliran where selesai is null");
      expect(`round ${i + 1}: one open turn, and only its owner got a ticket`, [sql("select count(*) from seelabs_giliran"), j.every((r, k) => r.ok === (semua[k % semua.length].nim === nim))], ["1", true]);
    }
  },
  /** The others see who and since when; Selesai frees it. */
  async giliran() {
    const admin = await mulai(), a = await sebagai("asisten"), b = await sebagai("dua"); await a("masuk");
    const g = (await b()).giliran, kode = sql(`select kode from asisten where nim='${a.nim}'`); expect("who, since when, and not mine", [g?.kode, g?.mulai?.slice(0, 16), g?.milikku], [kode, "2026-12-01T13:00", false]);
    expect("refused, with the same", [(await b("masuk")).kode, (await b("masuk")).giliran?.kode], ["dipakai", kode]); expect("somebody else's Selesai does nothing", [(await b("selesai")).ok, (await b()).giliran?.kode], [false, kode]);
    expect("the owner comes back to the same turn", [(await a("masuk")).ok, sql("select count(*) from seelabs_giliran")], [true, "1"]);
    expect("Selesai", [(await a("selesai")).ok, (await b()).giliran, baris()], [true, null, `${a.nim}|selesai||t|20:00`]); expect("and the next one enters", (await b("masuk")).ok, true);
    const r = (await admin()).kelola?.riwayat; expect("the history: who, from, to, how", r?.map((x) => [x.kode, x.cara, !!x.selesai]), [[sql(`select kode from asisten where nim='${b.nim}'`), null, false], [kode, "selesai", true]]);
  },
  /** Pencipta and Admin release it, this turn and no other. */
  async lepas() {
    const admin = await mulai(), a = await sebagai("asisten"), b = await sebagai("dua"); await a("masuk"); const id = (await admin()).giliran?.id;
    expect("an ordinary Asisten cannot", (await b("lepas", { id })).s, 403); expect("a turn that is over by now", (await admin("lepas", { id: id + 1 })).kode, "sudah_berakhir");
    expect("an Admin can, by name in the history", [(await admin("lepas", { id })).ok, baris()], [true, `${a.nim}|dilepas|${admin.nim}|t|20:00`]);
    expect("twice changes nothing", [(await admin("lepas", { id })).kode, sql("select count(*) from audit where aksi='seelabs_gerbang'")], ["sudah_berakhir", "2"]);
  },
  /** Ends nobody pressed: quiet, switched off, sign-out, no longer active. */
  async berakhir() {
    const admin = await mulai(), a = await sebagai("asisten"), b = await sebagai("dua");
    await a("masuk"); clock("20:14"); expect("quiet for 14 minutes: still theirs", (await b("masuk")).kode, "dipakai"); clock("20:40"); expect("then it is free, and ended when it really did", [(await b()).giliran, baris()], [null, `${a.nim}|diam||t|20:15`]);
    await b("masuk"); await admin("atur", { ...SET, nyala: false }); expect("switched off", [(await b()).giliran, baris()], [null, `${b.nim}|mati||t|20:40`]); await admin("atur", SET);
    await a("masuk"); await kirim("/api/auth/logout", { cookie: a.cookie, body: {} }); expect("signed out of IRIS", [(await b()).giliran, baris()], [null, `${a.nim}|keluar||t|20:40`]);
    await b("masuk"); sql(`update asisten set status='nonaktif' where nim='${b.nim}'`); expect("no longer active", [(await admin()).giliran, baris()], [null, `${b.nim}|mati||t|20:40`]);
  },
  /** A write that a page of another address sends is refused, everywhere in the API. */
  async asal() {
    const admin = await mulai(), body = { aksi: "atur", ...SET, diamMenit: 99 };
    for (const origin of ["https://seelabs.irisiotlab.com", "https://contoh.test", "null"]) expect(origin, (await kirim("/api/session/gerbang", { cookie: admin.cookie, body, origin })).kode, "asal_lain");
    expect("nothing changed", (await admin()).kelola.set.diamMenit, 15);
  },
});
process.exit(0);
