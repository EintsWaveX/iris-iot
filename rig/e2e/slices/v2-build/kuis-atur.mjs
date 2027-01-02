// The Module 4 quiz's numbers in Kelola TP, Pengaturan: read by every Asisten, changed by the TP right, only what was touched is saved.
import { asisten } from "./kuis-kit.mjs";
import { BASE } from "../../lib.mjs";
import { clean, dlg, expect, fresh, n, run, sql, start, toast, txt, until, wide } from "./kit.mjs";

const simpanan = () => JSON.parse(sql("select coalesce((select nilai from pengaturan where kunci='kuis_aturan'), 'null'::jsonb)"));
const buka = async (peran, o) => { const s = await start(peran, "/tp?tab=pengaturan", { wait: ".ktp18__kuis", ...o }); return s; };
const tekan = (p, label, tombol, kali = 1) => (async () => { for (let i = 0; i < kali; i++) await p.locator("dialog[open]").getByRole("group", { name: label, exact: true }).getByRole("button", { name: tombol, exact: true }).click(); })();
const nilai = async (p, label) => clean(await p.locator("dialog[open]").getByRole("group", { name: label, exact: true }).locator(".stepper b").innerText());

await run({
  async ubah() {
    fresh();
    const { p, close } = await buka("admin");
    expect("the numbers in one line", await txt(p, ".ktp18__kuis .ktp18__big"), "15 soal · 20 detik · Semua Tipe · acak");
    await p.locator(".ktp18__kuis").scrollIntoViewIfNeeded(); await p.screenshot({ path: "../../.rig/shots/audit/v2-build/kuis/atur-kartu.png" });
    await p.locator(".ktp18__kuis").getByRole("button", { name: "Ubah Angka Kuis" }).click();
    await until(() => n(p, "dialog[open]"), 1);
    await p.screenshot({ path: "../../.rig/shots/audit/v2-build/kuis/atur-dialog.png" });
    await tekan(p, "Waktu Tiap Soal", "Tambah", 2);
    // Meanwhile a colleague changes another number: neither save may undo the other.
    const kue = await asisten("999000000001", BASE);
    await fetch(`${BASE}/api/tp/kuis-aturan`, { method: "POST", headers: { origin: BASE, "content-type": "application/json", cookie: kue }, body: JSON.stringify({ ubah: { pemain: 200 } }) });
    await dlg(p, "Simpan"); await toast(p, "Angka kuis disimpan.");
    expect("only the touched number, and the colleague's kept", simpanan(), { detik: 30, pemain: 200 });
    expect("the card follows", await until(() => txt(p, ".ktp18__kuis .ktp18__big"), "15 soal · 30 detik · Semua Tipe · acak", 4000), "15 soal · 30 detik · Semua Tipe · acak");
    await p.locator(".ktp18__kuis").getByRole("button", { name: "Ubah Angka Kuis" }).click();
    await p.locator("dialog[open]").getByRole("button", { name: "C", exact: true }).click();
    expect("one Tipe holds five questions", await nilai(p, "Jumlah Soal"), "5 soal");
    await tekan(p, "Poin Terendah", "Tambah", 5);
    expect("the lowest never passes the highest", [await nilai(p, "Poin Terendah"), await p.locator("dialog[open]").getByRole("group", { name: "Poin Terendah" }).getByRole("button", { name: "Tambah" }).getAttribute("aria-disabled")], ["1.000", "true"]);
    await dlg(p, "Kembalikan Bawaan");
    expect("the defaults fill the form", [await nilai(p, "Waktu Tiap Soal"), await nilai(p, "Jumlah Soal"), await nilai(p, "Poin Terendah")], ["20 detik", "15 soal", "500"]);
    expect("nothing saved yet", simpanan().detik, 30);
    await dlg(p, "Simpan");
    expect("saved", await until(() => simpanan().detik, 20, 4000), 20);
    await close();
  },
  async baca() {
    fresh();
    const { p, close } = await buka("devARM");
    expect("no TP right: read only", [await n(p, ".ktp18__kuis .ktp18__big"), await n(p, ".ktp18__kuis button")], [1, 0]);
    await close();
    const s = await buka("admin", { w: 390, h: 844 });
    await s.p.locator(".ktp18__kuis button").click(); await until(() => n(s.p, "dialog[open]"), 1);
    expect("fits a phone", [await wide(s.p), await s.p.evaluate(() => { const d = document.querySelector("dialog[open]"); return Math.max(0, d.scrollWidth - d.clientWidth); })], [0, 0]);
    await s.p.screenshot({ path: "../../.rig/shots/audit/v2-build/kuis/atur-ponsel.png" });
    await s.close();
  },
});
