// The quiz's rules and TA on a real server and database.
import { BASE } from "../../lib.mjs";
import { asisten, pemain, roster, sambung, sesiEmpat } from "./kuis-kit.mjs";
import { expect, fresh, run, sql, until } from "./kit.mjs";

const pos = async (cookie, body) => {
  const r = await fetch(`${BASE}/api/tp/kuis-aturan`, { method: "POST", headers: { origin: BASE, "content-type": "application/json", cookie }, body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
const baca = async (cookie) => (await (await fetch(`${BASE}/api/tp/pengaturan`, { headers: { cookie } })).json()).kuis;
const simpanan = () => JSON.parse(sql("select coalesce((select nilai from pengaturan where kunci='kuis_aturan'), 'null'::jsonb)"));

await run({
  async aturan() {
    fresh();
    const admin = await asisten("999000000001", BASE), biasa = await asisten("999000000026", BASE);
    const awal = await baca(admin);
    expect("the defaults are read before anybody saved", [awal.detik, awal.poin, awal.taCepat], [20, 1000, 20]);
    const tolak = await pos(biasa, { ubah: { detik: 30 } });
    expect("without the TP right nothing is saved", [tolak.status, simpanan()], [403, null]);
    expect("a number out of bounds, or fewer points than the lowest, is refused", [(await pos(admin, { ubah: { detik: 3 } })).ok, (await pos(admin, { ubah: { poin: 400 } })).ok, simpanan()], [false, false, null]);
    const dua = await Promise.all([pos(admin, { ubah: { detik: 30 } }), pos(admin, { ubah: { jumlah: 10 } })]);
    expect("two people saving different fields keep both", [dua.every((r) => r.ok), simpanan()], [true, { detik: 30, jumlah: 10 }]);
  },
  async ta() {
    fresh();
    const admin = await asisten("999000000001", BASE);
    await pos(admin, { ubah: { detik: 40, jumlah: 1, acak: false } });
    const kode = await sesiEmpat(), [a, b] = roster(2);
    const h = await sambung(await asisten(), "999000000001");
    expect("the lobby starts from the saved numbers", [h.lihat.pengaturan.detik, h.lihat.pengaturan.jumlah], [40, 1]);
    const p = await pemain(a, kode), q = await pemain(b, kode);
    const sesi = Number(sql("select id from sesi where status='berjalan'"));
    sql(`insert into nilai(sesi_id,nim,komponen,skor,diubah_oleh) values(${sesi},'${b}','TA',55,'999000000027')`);
    const maju = async (t, fase) => { h.kirim({ t, di: h.lihat.posisi }); await until(() => h.lihat.fase === fase, true, 4000); };
    await until(() => h.lihat.jumlahPemain, 2, 4000);
    await maju("mulai", "hitung");
    await maju("lanjut", "soal");
    p.kirim({ t: "jawab", pilih: 0 });
    q.kirim({ t: "jawab", pilih: 0 });
    await until(() => h.lihat.fase, "buka", 4000);
    await maju("lanjut", "podium");
    h.kirim({ t: "isi-ta" });
    h.kirim({ t: "isi-ta" });
    await until(() => !!p.lihat.ta, true, 5000);
    const ta = p.lihat.saya.ta;
    expect("one filled, one was there", h.lihat.ta, { masuk: 1, sudah: 1 });
    expect("only the empty cell was written", sql(`select nim||':'||skor||':'||diubah_oleh from nilai where sesi_id=${sesi} and komponen='TA' order by nim`), [`${a}:${ta}:999000000001`, `${b}:55:999000000027`].join("\n"));
    expect("one line in the score history", sql(`select count(*) from audit where aksi='nilai_set' and detail like '%"sumber":"kuis"%'`), "1");
    for (const x of [h, p, q]) x.putus();
  },
});
