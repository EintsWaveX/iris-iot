// Who may sign in and what Mode TOT holds back (DECISIONS 55, points 6 and 7). The server only, no page.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/masuk-api.mjs [scenario ...]
import { BASE } from "../../lib.mjs";
import { clock, expect, fresh, run, sql, until } from "./kit.mjs";

const minta = async (jalur, isi, kue = "") => {
  const kirim = () => fetch(`${BASE}/api/${jalur}`, { method: isi ? "POST" : "GET", headers: { origin: BASE, cookie: kue, ...(isi && { "content-type": "application/json" }) }, body: isi && JSON.stringify(isi) });
  const r = await kirim().catch(kirim); // the first one after a restore may hold a connection of the server before it
  return { s: r.status, ...(await r.json().catch(() => ({}))), kue: r.headers.get("set-cookie")?.split(";")[0] ?? "" };
};
const asisten = (nim, password = `${nim}rig`) => minta("auth/assistant", { nim, password });
const praktikan = (nim, lebih = {}) => minta("auth/student", { nim, ...lebih });
const siapa = async (kue) => { const r = await minta("auth/me", null, kue); return r.nim ?? r.user?.nim ?? null; };
const ADMIN = "999000000002", ORANG = "999000000021", SAYA = "999100000041";
const tot = (kue, aktif) => minta("session/tot", { aktif }, kue);

await run({
  async nonaktif() {
    fresh(); clock("12:00"); const admin = (await asisten(ADMIN)).kue, lama = (await asisten(ORANG)).kue, ubah = (nim, status) => minta("session/tim", { aksi: "ubah", nim, status }, admin);
    expect("signed in", await siapa(lama), ORANG); expect("set to Nonaktif", (await ubah(ORANG, "nonaktif")).ok, true);
    expect("the open session ends", await until(async () => (await siapa(lama)) === null, true, 9000), true);
    const m = await asisten(ORANG); expect("the right password: refused, and told why", [m.ok, m.kode, m.kue], [false, "nonaktif", ""]);
    expect("a wrong one says nothing about it", (await asisten(ORANG, "bukan-sandinya")).kode, "tidak_cocok");
    for (const [s, masuk] of [["cuti", true], ["alumni", false], ["aktif", true]]) { await ubah(ORANG, s); const r = await asisten(ORANG); expect(`${s}: ${masuk ? "signs in" : "refused, and told why"}`, [r.ok, r.kode], [masuk, masuk ? undefined : "alumni"]); }
    const d = await ubah(ADMIN, "nonaktif"); expect("nobody shuts themselves out", [d.ok, d.kode, sql(`select status from asisten where nim='${ADMIN}'`)], [false, "status_sendiri", "aktif"]);
  },

  async lanjut() {
    fresh(); clock("11:00"); const admin = (await asisten(ADMIN)).kue, lanjut = (sesiId) => minta("session/lanjutkan", { sesiId }, admin), st = (id) => sql(`select status from sesi where id=${id}`);
    sql("update sesi set mulai_pada='2026-12-01T10:00:00+07', status='selesai' where id in (15,18)");
    const a = await lanjut(18); expect("off: a TOT session stays closed", [a.kode, st(18)], ["tot_mati", "selesai"]);
    expect("on", (await tot(admin, true)).ok, true); const b = await lanjut(15); expect("on: a real one stays closed", [b.kode, st(15)], ["mode_tot", "selesai"]);
    expect("on: the TOT session comes back", [(await lanjut(18)).ok, st(18)], [true, "berjalan"]);
    await minta("session/end", { sesiId: 18 }, admin); expect("off again", (await tot(admin, false)).ok, true); expect("and the real one comes back", [(await lanjut(15)).ok, st(15)], [true, "berjalan"]);
  },

  /** A Friday night: TOT is on, and a Praktikan still has a TP to hand in. */
  async tp() {
    fresh(); clock("19:00"); const admin = (await asisten(ADMIN)).kue;
    // Signed in during this afternoon's session, which is over. The other one is only in the group list, not in the weekly schedule.
    sql("update sesi set mulai_pada='2026-12-01T18:00:00+07' where id=15"); expect("this afternoon's session", (await minta("session/lanjutkan", { sesiId: 15 }, admin)).ok, true); const kodeSesi = (await minta("session/now", null, admin)).sesi?.kodeMasuk;
    const sebelum = (await praktikan(SAYA, { tujuan: "praktikum", kodeSesi })).kue; await minta("session/end", { sesiId: 15 }, admin); sql("delete from roster_slot where nim='999100000042'");
    expect("on", (await tot(admin, true)).ok, true); expect("still signed in", await siapa(sebelum), SAYA);
    const saya = await minta("tp/saya", null, sebelum); expect("sees the TP", saya.s, 200);
    const t = await minta("tp/tiket", { modul: 4, ukuran: 1000, sha256: "a".repeat(64), halaman: 1 }, sebelum); expect("and may hand in: nothing about TOT", [t.s, t.kode === "sesi_berganti"], [200, false]);
    expect("somebody only in the group list signs in too", (await praktikan("999100000042")).ok, true);
    const s = (await minta("session", { jenis: "tot", modul: 2, durasiMenit: 120, paksa: "latihan di rig" }, admin)).sesi?.id; expect("a TOT session runs", typeof s, "number");
    const m = await praktikan(SAYA); expect("signs in without a question, to look and hand in", [m.ok, m.lihat], [true, true]);
    const p = await praktikan(SAYA, { tujuan: "praktikum", kodeSesi: "123456" }); expect("never into the TOT session", [p.ok, p.lihat], [true, true]); const kini = await minta("session/now", null, p.kue); expect("nor asked to join it", [kini.sesi?.milikSaya, kini.sesi?.bisaIkut], [false, false]);
    expect("a dummy still goes through the code", (await praktikan("100000")).kode, "perlu_tujuan"); await minta("session/end", { sesiId: s }, admin); await tot(admin, false);
    expect("off: a dummy is out", (await praktikan("100000")).ok, false);
  },
});
