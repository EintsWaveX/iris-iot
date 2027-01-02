// Phase 2, page 12a: Tim (/team), docs/superpowers/plans/2026-12-23-v2-phase2-tim.md.
//   cd rig/e2e && RIG_INSTANCE=1 RIG_DIST=… node slices/v2-build/tim.mjs [scenario…]
// Every scenario starts from the rich snapshot, Tuesday 1 December 2026.
import { all, click, clock, dlg, expect, failures, fresh, n, rig, run, sleep, sql, start, toast, txt, until, wide } from "./kit.mjs";

const SHOT = "../../.rig/shots/audit/v2-build/";
const foto = (p, nama, fullPage = true) => p.screenshot({ path: `${SHOT}tim-${nama}.png`, fullPage });
const kirim = (p, aksi, body) => p.evaluate(([a, b]) => fetch(`/api/session/${a}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ http: r.status, ...(await r.json()) })), [aksi, body]);
const ambil = (p, jalur) => p.evaluate((j) => fetch(`/api/session/${j}`).then(async (r) => ({ http: r.status, ...(await r.json()) })), jalur);
const NIM = (kode) => sql(`select nim from asisten where kode='${kode}'`);
const baris = (kode) => `.t11 tr[data-kode="${kode}"]`;
const buka = async (p, kode) => { await click(p, `${baris(kode)} button`); await p.waitForSelector("dialog.dlg--side[open]", { timeout: 4000 }).catch(() => {}); await sleep(500); };
const sheet = (p) => p.locator("dialog.dlg--side[open]");
const terbuka = (p) => n(p, "dialog.dlg--side[open]");
const pilih = (p, label, v) => sheet(p).getByLabel(label, { exact: true }).selectOption(v, { timeout: 3000 }).catch((e) => failures.push(`select ${label}: ${e.message.split("\n")[0]}`));
const saklar = (p, k) => click(p, `dialog.dlg--side[open] li[data-hak="${k}"] .switch`);
const orang = (kode, kolom) => sql(`select ${kolom} from asisten where kode='${kode}'`);
const KARTU = (x) => `.atur__s[data-slot="${x}"]`;
const KURSI = (x, g) => `${KARTU(x)} li[data-g="${g}"] .kursi`;
const kursi = async (p, x, g) => { await click(p, KURSI(x, g)); await sleep(250); };
const orangDi = async (p, kode) => { await p.locator(".atur__o", { hasText: kode }).click(); await sleep(120); };

await run({
  /** The server's own rules, asked straight through the API. */
  async aturan() {
    fresh(); clock("12:30");
    const { p, close } = await start("admin", "/privacy");
    const was = NIM("WAS"), kac = NIM("KAC"), rko = NIM("RKO"), pct = NIM("PCT");
    const ubah = (nim, isi) => kirim(p, "tim", { aksi: "ubah", nim, ...isi });
    // rights are sent one by one, so two Admins never undo each other
    expect("one right on", (await ubah(was, { hak: { tp: false } })).ok, true);
    await ubah(was, { hak: { audit: true } });
    expect("the second right leaves the first alone", JSON.parse(orang("WAS", "hak_override")), { tp: false, audit: true });
    await ubah(was, { hak: { tp: null } });
    expect("null drops the exception", JSON.parse(orang("WAS", "hak_override")), { audit: true });
    expect("the whole map at once is refused (an old open tab)", (await ubah(was, { hakOverride: {} })).kode, "format_salah");
    expect("an unknown right is refused", (await ubah(was, { hak: { semua: true } })).kode, "format_salah");
    // the DEV badge and the position's words follow the division
    await ubah(kac, { jabatan: "anggota" }); expect("a head steps down: a member of the same division", orang("KAC", "divisi||'|'||divisi_id||'|'||badges::text"), "ADC|Anggota Divisi ADC|[]");
    await ubah(kac, { divisi: "ARM" }); expect("ADC to ARM: DEV", orang("KAC", "divisi||'|'||divisi_en||'|'||badges::text"), 'ARM|Member of ARM Division|["dev"]');
    await ubah(kac, { divisi: "ADC" }); expect("and back: no DEV", orang("KAC", "badges::text"), "[]");
    await ubah(kac, { status: "cuti" }); expect("a status alone touches neither", orang("KAC", "divisi_id||badges::text"), "Anggota Divisi ADC[]");
    await ubah(kac, { jabatan: "kepala-ADC" }); expect("head again, in words too", orang("KAC", "divisi_id||'|'||divisi_en||'|'||tier"), "Kepala Divisi ADC|Chief of ADC Division|pengelola");
    // the Pencipta, and the last one who can edit the Team
    expect("the Pencipta's position is theirs", [(await ubah(pct, { jabatan: "anggota" })).kode, (await ubah(pct, { divisi: "ARD" })).kode, (await ubah(pct, { status: "alumni" })).kode], ["tanpa_hak", "tanpa_hak", "tanpa_hak"]);
    sql("update asisten set status='alumni' where kode in ('PCT','DWK','SSK','BBN')");
    expect("the last Admin cannot leave", [(await ubah(rko, { jabatan: "anggota" })).kode, (await ubah(rko, { status: "nonaktif" })).kode, orang("RKO", "tier||status")], ["admin_terakhir", "status_sendiri", "adminaktif"]);
    // someone who left keeps their cookie, not their rights
    const b = await start("asisten", "/privacy"); sql(`update asisten set hak_override='{"tim":true}' where kode='WAS'`);
    expect("with the right", (await ambil(b.p, "tim")).http, 200);
    sql("update asisten set status='alumni' where kode='WAS'");
    expect("an alumnus is refused everywhere in the Team", [(await ambil(b.p, "tim")).http, (await ambil(b.p, `tim?nim=${rko}`)).http, (await kirim(b.p, "tim", { aksi: "sandi_reset", nim: kac })).http, (await kirim(b.p, "schedule", { semester: "2026-ganjil", hari: 1, slot: 1, ubah: {} })).http, (await kirim(b.p, "penugasan", { aksi: "bantu" })).http], [403, 403, 403, 403, 403]);
    const by = await ambil(b.p, "bayar"); expect("their own pay stays readable, not everyone's", [by.http, by.admin, by.units.every((u) => u.nimPenilai === was)], [200, false, true]);
    await b.close();
    // the trail is this person's newest, however busy the others were
    sql(`insert into audit (aktor_nim, aksi, detail) select '${rko}', 'tim_ubah', '{"nim":"${rko}","status":"aktif"}' from generate_series(1,320)`);
    expect("KAC's trail survives 320 newer lines of others", (await ambil(p, `tim?nim=${kac}`)).jejak.length, 5);
    await close();
  },

  /** Penugasan Slot's rules on the server: a volunteer who covers someone on leave stays a volunteer. */
  async papanaturan() {
    fresh(); clock("12:30");
    const { p, close } = await start("admin", "/privacy");
    const id = sql("select id from jadwal where semester='2026-ganjil' and hari=2 and slot=2");
    const satu = JSON.parse(sql(`select asisten from jadwal where id=${id}`))[0];
    const simpan = (k) => kirim(p, "schedule", { semester: "2026-ganjil", hari: 2, slot: 2, geser: 1, ubah: { minggu: { kursi: [{ nomor: 1, jenis: "izin", kode: "BAR", ...k }], bantu: [] } } });
    const tugas = () => sql(`select kelompok_nomor||jenis||status from penugasan_slot where jadwal_id=${id} and nim='${NIM("BAR")}'`);
    expect("the kind can be said for a cover of someone on leave", [(await simpan({ ganti: "sukarela" })).ok, tugas()], [true, "1sukareladiterima"]);
    expect("the leave knows who covers it", sql(`select status||'|'||pengganti_nim from izin where jadwal_id=${id} and nim='${NIM(satu)}'`), `aktif|${NIM("BAR")}`);
    expect("not said: it stays as it was", [(await simpan({})).ok, tugas()], [true, "1sukareladiterima"]);
    expect("back to Pengganti", [(await simpan({ ganti: "pengganti" })).ok, tugas()], [true, "1penggantiditerima"]);
    expect("a made-up kind is refused", (await simpan({ ganti: "bos" })).kode, "format_salah");
    await close();
  },

  /** Penugasan Slot: pick a person, press a group; menus, the save bar, undo. */
  async papan() {
    fresh(); clock("12:30");
    const { p, close } = await start("admin", "/team?tab=slot");
    await p.waitForSelector(KARTU("2-2")); await wide(p, "papan"); await foto(p, "papan");
    expect("every running slot, its week named, nothing to save", [await n(p, ".atur__s"), await n(p, ".savebar"), (await txt(p, ".papan .pick11 b")).startsWith("Modul ")], [6, 0, true]);
    expect("yesterday is shown, not edited", [await n(p, `${KARTU("1-1")} button`), (await txt(p, `${KARTU("1-1")} .papan__when`)).includes("Sudah Lewat")], [0, true]);
    await kursi(p, "2-2", 1);
    expect("an empty hand opens the seat's menu", (await all(p, ".menu11__i")).map((x) => x.split("\n")[0]), ["Tandai Izin"]);
    await click(p, ".menu11__i"); await sleep(250);
    const satu = (await txt(p, `${KURSI("2-2", 1)} s`));
    expect("on leave: struck through, and the card asks", [satu.length, (await txt(p, `${KARTU("2-2")} .papan__butuh`))], [3, "Kelompok 1 butuh pengganti"]);
    await orangDi(p, "BAR"); expect("holding: the list says so", (await txt(p, ".atur__pool .small")).includes("BAR"), true);
    await kursi(p, "2-2", 1);
    expect("covered", [(await txt(p, KURSI("2-2", 1))).replace(/\s+/g, " ").startsWith("BAR"), await n(p, `${KARTU("2-2")} .papan__butuh`)], [true, 0]);
    await orangDi(p, "SSK"); await click(p, `${KARTU("2-2")} .papan__plus`); await sleep(200);
    expect("a helper beside the groups", (await all(p, `${KARTU("2-2")} .papan__bantu .kursi`)).map((x) => x.slice(0, 3)), ["SSK"]);
    await orangDi(p, "SSK"); // put down
    await p.locator(`${KARTU("2-2")} .papan__bantu .kursi`).first().click(); await sleep(250); await click(p, ".menu11__i:has-text('Jadikan Sukarela')"); await sleep(200);
    expect("its kind turns over", (await txt(p, `${KARTU("2-2")} .papan__bantu .badge`)), "Sukarela");
    await foto(p, "papan-ubah");
    expect("one slot in the bar", await txt(p, ".savebar b"), "1 slot berubah");
    await click(p, ".savebar .btn:has-text('Urungkan')"); await sleep(150);
    expect("undo takes the last step back", (await txt(p, `${KARTU("2-2")} .papan__bantu .badge`)), "Pengganti");
    await click(p, ".savebar .btn--primary"); await until(() => n(p, ".savebar"), 0);
    const id = sql("select id from jadwal where semester='2026-ganjil' and hari=2 and slot=2");
    expect("saved: the leave, the cover, the helper", [sql(`select status from izin where jadwal_id=${id} and nim='${NIM(satu)}'`), sql(`select string_agg(a.kode||coalesce(kelompok_nomor::text,'-')||jenis, ' ' order by a.kode) from penugasan_slot t join asisten a using (nim) where jadwal_id=${id} and tanggal>='2026-12-01'`)], ["aktif", "BAR1pengganti SSK-pengganti"]);
    // the keyboard alone: pick, place, take out
    await p.locator(".atur__o", { hasText: "GAC" }).focus(); await p.keyboard.press("Enter");
    await p.locator(KURSI("3-1", 1)).focus(); await p.keyboard.press("Enter"); await sleep(200);
    expect("by keyboard, and the focus stays on the seat", [(await txt(p, KURSI("3-1", 1))).slice(0, 3), await p.evaluate(() => document.activeElement?.className)], ["GAC", "kursi"]);
    // dragged from the list, across, and back to the list
    await p.locator(".atur__o", { hasText: "GAC" }).click();
    await p.locator(".atur__o", { hasText: "DWK" }).dragTo(p.locator(KURSI("3-2", 2))); await sleep(200);
    expect("dragged onto a group", (await txt(p, KURSI("3-2", 2))).slice(0, 3), "DWK");
    await p.locator(KURSI("3-2", 2)).dragTo(p.locator(`${KARTU("3-1")} .papan__when`)); await sleep(200);
    expect("dragged to another slot: a helper there, gone here", [(await txt(p, `${KARTU("3-1")} .papan__bantu .kursi`)).slice(0, 3), (await txt(p, KURSI("3-2", 2))).startsWith("DWK")], ["DWK", false]);
    await p.locator(`${KARTU("3-1")} .papan__bantu .kursi`).first().dragTo(p.locator(".atur__pool h2")); await sleep(200);
    expect("dragged back to the list: out", await n(p, `${KARTU("3-1")} .papan__bantu .kursi`), 0);
    expect("nobody on leave can be picked", await p.locator(".atur__o:disabled").count(), Number(sql("select count(*) from asisten where status in ('cuti','nonaktif')")));
    await close();
  },

  /** What must never be lost or half done on the board. */
  async papanjaga() {
    fresh(); clock("12:30");
    const j22 = sql("select id from jadwal where semester='2026-ganjil' and hari=2 and slot=2"), j31 = sql("select id from jadwal where semester='2026-ganjil' and hari=3 and slot=1");
    sql(`insert into penugasan_slot (jadwal_id, tanggal, nim, jenis, status, diminta_oleh) values (${j31}, '2026-12-02', '${NIM("CAD")}', 'sukarela', 'diminta', '${NIM("CAD")}')`);
    const { p, close } = await start("admin", "/team?tab=slot");
    await p.waitForSelector(KARTU("2-2"));
    await orangDi(p, "BAR"); await kursi(p, "2-2", 2);
    expect("the request is at the top", (await txt(p, ".papan__minta li")).includes("Citra Anggota ADS (CAD)"), true);
    await foto(p, "papan-minta");
    await click(p, ".papan__minta .btn--primary"); await until(() => n(p, ".papan__minta li"), 0);
    expect("answered, and my move is still there", [sql(`select status from penugasan_slot where jadwal_id=${j31} and nim='${NIM("CAD")}'`), (await txt(p, KURSI("2-2", 2))).slice(0, 3), await txt(p, ".savebar b")], ["diterima", "BAR", "1 slot berubah"]);
    expect("the volunteer shows on the board", await until(async () => (await all(p, `${KARTU("3-1")} .kursi`)).some((x) => x.startsWith("CAD")), true), true);
    // another week, another tab, a slot's sheet: each asks
    await click(p, ".papan .pick11"); await click(p, ".menu11__i[aria-pressed='false']"); await sleep(300);
    expect("another week asks", await n(p, "dialog[open]"), 1);
    await click(p, "dialog[open] .dlg__left"); await sleep(300);
    await click(p, "#t-orang"); await sleep(300);
    expect("another tab asks", [await n(p, "dialog[open]"), await n(p, ".atur")], [1, 1]);
    await foto(p, "papan-tanya", false);
    await click(p, "dialog[open] .dlg__left"); await sleep(300);
    expect("staying keeps it", (await txt(p, KURSI("2-2", 2))).slice(0, 3), "BAR");
    // one refused, the other saved
    await orangDi(p, "BAR"); await orangDi(p, "LAD"); await kursi(p, "3-2", 1);
    await p.route("**/api/session/schedule", (r) => (r.request().method() === "POST" && r.request().postDataJSON().hari === 2 ? r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false,"kode":"orang_tidak_aktif"}' }) : r.continue()));
    await click(p, ".savebar .btn--primary");
    expect("says how many went in and why not", (await until(async () => (await all(p, ".toast__msg")).some((x) => x.includes("1 slot tersimpan, 1 belum") && x.includes("cuti atau nonaktif")), true)), true);
    expect("the refused move waits, the other is in", [await until(() => txt(p, ".savebar b"), "1 slot berubah"), (await txt(p, KURSI("2-2", 2))).slice(0, 3), sql(`select count(*) from penugasan_slot where nim='${NIM("LAD")}' and jenis='pengganti'`), sql(`select count(*) from penugasan_slot where jadwal_id=${j22} and nim='${NIM("BAR")}'`)], ["1 slot berubah", "BAR", "1", "0"]);
    await p.unroute("**/api/session/schedule");
    await close();
    // the first load fails: a way out
    const g = await start("admin", "/team?tab=slot", { before: (pg) => pg.route("**/api/session/schedule?**", (r) => r.fulfill({ status: 500, body: "{}" })) });
    await g.p.waitForSelector(".sv", { timeout: 8000 }).catch(() => {});
    expect("failed: says so, with a button", await n(g.p, ".gpanel :is(.sv, .errview) .btn"), 1);
    await g.p.unroute("**/api/session/schedule?**"); await click(g.p, ".gpanel :is(.sv, .errview) .btn");
    expect("and it recovers", await until(() => n(g.p, ".atur__s"), 6), 6);
    await g.close();
  },

  /** Tambah Slot, Ubah Slot and moving one. */
  async papanslot() {
    fresh(); clock("12:30");
    const { p, close } = await start("admin", "/team?tab=slot");
    await p.waitForSelector(KARTU("2-2"));
    const cell = (h, s) => sql(`select id from jadwal where semester='2026-ganjil' and hari=${h} and slot=${s} and status<>'kosong'`);
    await click(p, ".papan__add"); await p.waitForSelector("dialog.dlg--side[open]"); await sleep(400);
    expect("only free cells, and it starts Active", [await sheet(p).locator("select").first().inputValue(), await sheet(p).locator(".seg button[aria-pressed=true]", { hasText: "Aktif" }).count()], ["1", 1]);
    await foto(p, "papan-tambah", false);
    await pilih(p, "Hari", "4"); await pilih(p, "Sesi", "2");
    await click(p, "dialog.dlg--side[open] .btn--primary"); await until(() => n(p, "dialog.dlg--side[open]"), 0);
    expect("added", [cell(4, 2) !== "", await until(() => n(p, KARTU("4-2")), 1)], [true, 1]);
    // moved, and the second half refused: the retry starts from the new cell
    const lama = cell(3, 1);
    await click(p, `${KARTU("3-1")} .papan__edit`); await p.waitForSelector("dialog.dlg--side[open]"); await sleep(400);
    expect("a taken cell cannot be chosen", await sheet(p).locator("select").nth(1).locator("option:disabled").count() > 0, true);
    await pilih(p, "Hari", "5"); await pilih(p, "Sesi", "3");
    await sheet(p).locator(".seg button", { hasText: "Internasional" }).click();
    let tolak = true;
    await p.route("**/api/session/schedule", (r) => (tolak && r.request().method() === "POST" && r.request().postDataJSON().ubah ? r.fulfill({ status: 500, body: "{}" }) : r.continue()));
    await click(p, "dialog.dlg--side[open] .btn--primary"); await sleep(900);
    expect("moved, the rest still waits", [cell(5, 3), await n(p, "dialog.dlg--side[open]"), await n(p, "dialog.dlg--side[open] .badge--warn")], [lama, 1, 1]);
    tolak = false;
    await click(p, "dialog.dlg--side[open] .btn--primary"); await until(() => n(p, "dialog.dlg--side[open]"), 0);
    expect("the retry only saves the rest", [cell(5, 3), sql(`select kelas from jadwal where id=${lama}`), cell(3, 1)], [lama, "internasional", ""]);
    await close();
  },

  /** Who may change it: Pengelola and DEV yes, others read. And one week is one week. */
  async papanperan() {
    fresh(); clock("12:30");
    for (const role of ["kepalaARM", "devARM"]) {
      const { p, close } = await start(role, "/team?tab=slot"); await p.waitForSelector(KARTU("2-2"));
      expect(`${role} edits`, [await n(p, ".atur__pool"), await n(p, ".papan__add")], [1, 1]);
      await close();
    }
    const a = await start("asisten", "/team?tab=slot"); await a.p.waitForSelector(KARTU("2-2"));
    expect("an asisten reads, and is told why", [await n(a.p, ".atur__pool"), await n(a.p, ".papan button.kursi"), await n(a.p, ".papan__add"), (await txt(a.p, ".papan__ro")).includes("hak Jadwal")], [0, 0, 0, true]);
    await foto(a.p, "papan-asisten"); await a.close();
    const h = await start("admin", "/team?tab=slot", { w: 390, h: 844 }); await h.p.waitForSelector(KARTU("2-2")); await wide(h.p, "papan 390"); await foto(h.p, "papan-hp");
    await orangDi(h.p, "BAR"); await kursi(h.p, "2-2", 1); await wide(h.p, "papan 390 changed"); await foto(h.p, "papan-hp-ubah", false); await h.close();
    // the week after the next one alone
    const { p, close } = await start("admin", "/team?tab=slot"); await p.waitForSelector(KARTU("2-2"));
    await click(p, ".papan .pick11"); const minggu = p.locator(".menu11__i[aria-pressed='false']:not(:disabled)").last(); await minggu.click(); await sleep(900); await p.waitForSelector(KARTU("2-2"));
    const tgl = await p.locator(KARTU("2-2")).getAttribute("data-tanggal");
    if (tgl > "2026-12-01") {
      await orangDi(p, "SSK"); await kursi(p, "2-2", 1); await click(p, ".savebar .btn--primary"); await until(() => n(p, ".savebar"), 0);
      expect("only that date", sql(`select string_agg(distinct tanggal::text, ' ') from penugasan_slot where nim='${NIM("SSK")}'`), tgl);
    } else expect("a later module week exists on the rig", tgl, "later");
    await close();
  },

  /** Pembayaran: what waits, what is done, and taking a mark back. */
  async bayar() {
    fresh(); clock("12:30");
    const { p, close } = await start("admin", "/team?tab=bayar");
    await p.waitForSelector(".byr-tr"); await wide(p, "bayar"); await foto(p, "bayar");
    const api = await ambil(p, "bayar"); const tunggu = api.sisa.length, sudah = api.transfer.length;
    expect("the counts on the switch", (await all(p, ".byr-pil button")).map((x) => x.replace(/\s+/g, " ")), [`Menunggu ${tunggu}`, `Sudah Ditransfer ${sudah}`]);
    expect("a short list first", [await n(p, ".byr-tr li"), await n(p, ".byr-tr + .pager")], [Math.min(12, tunggu), tunggu > 12 ? 1 : 0]);
    const s0 = api.sisa[0];
    // pressed twice while the first is on its way: one transfer
    await p.route("**/api/session/bayar", async (r) => { if (r.request().method() === "POST") await sleep(500); await r.continue(); });
    const b = p.locator(".byr-tr li").first().locator("button"); await b.click(); await b.click({ timeout: 300 }).catch(() => {});
    expect("locked while it is sent", await b.isDisabled(), true);
    expect("one line less", await until(async () => (await all(p, ".byr-pil button")).map((x) => x.replace(/\s+/g, " "))[0], `Menunggu ${tunggu - 1}`), `Menunggu ${tunggu - 1}`);
    expect("recorded once", sql(`select count(*) from transfer where periode='${s0.periode}' and nim='${s0.nim}' and jenis='${s0.jenis}'`), "1");
    await click(p, ".toast .btn, .toast button:has-text('Urungkan')"); 
    expect("the toast takes it back", await until(async () => Number(sql(`select count(*) from transfer`)), sudah), sudah);
    await until(async () => (await all(p, ".byr-pil button")).map((x) => x.replace(/\s+/g, " "))[0], `Menunggu ${tunggu}`);
    await p.locator(".byr-tr li").first().locator("button").click(); await until(async () => Number(sql("select count(*) from transfer")), sudah + 1);
    await click(p, ".byr-pil button:nth-child(2)"); await sleep(300); await foto(p, "bayar-sudah");
    const ada = await until(async () => (await all(p, ".byr-tr li")).some((x) => x.includes("Urungkan")), true); expect("the done list can take it back too", ada, true);
    const baru = sql("select id from transfer order by id desc limit 1"); await p.locator(`.byr-tr li[data-id="${baru}"] button`).click();
    expect("gone again", await until(async () => Number(sql("select count(*) from transfer")), sudah), sudah);
    // marked by somebody else first
    await click(p, ".byr-pil button:nth-child(1)"); await p.unroute("**/api/session/bayar");
    await p.route("**/api/session/bayar", (r) => (r.request().method() === "POST" ? r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false,"kode":"sudah_ditandai"}' }) : r.continue()));
    await p.locator(".byr-tr li").first().locator("button").click();
    expect("already marked: says so", await until(async () => (await all(p, ".toast__msg")).some((x) => x.includes("sudah ditandai")), true), true);
    await p.unroute("**/api/session/bayar");
    expect("the ledger: seven columns, one row a scorer", [await n(p, ".byr-buku th"), await n(p, ".byr-buku tbody tr")], [7, new Set(api.units.map((u) => u.nimPenilai)).size]);
    expect("the SeeLabs checks are folded while they agree", [await n(p, ".byr-cek details"), await n(p, ".byr-cek details[open]")], [2, 0]);
    await close();
  },

  /** Rates, cuts and the uang kas: my draft and a colleague's change live together. */
  async bayartarif() {
    fresh(); clock("12:30"); const { p, close } = await start("admin", "/team?tab=bayar");
    await p.waitForSelector(".byr-tarif"); const unit = () => JSON.parse(sql("select nilai from pengaturan where kunci='tarif_unit'"));
    const isi = (i) => p.locator(".byr-tarif input").nth(i);
    expect("nothing to save at first", await p.locator(".byr-tarif .btn--primary").isDisabled(), true);
    await isi(0).fill("40000");
    // somebody else sets the other rate meanwhile
    await kirim(p, "bayar", { aksi: "tarif", internasional: 70000 });
    expect("their rate arrives, mine stays", [await until(() => isi(1).inputValue(), "70.000"), await isi(0).inputValue()], ["70.000", "40.000"]);
    await click(p, "#t-orang"); await sleep(300); expect("leaving asks", await n(p, "dialog[open]"), 1); await click(p, "dialog[open] .dlg__left"); await sleep(300);
    await p.locator(".byr-tarif .stepper button").nth(1).click();
    expect("the most per session follows", (await txt(p, ".byr-tarif .byr-maks")).includes("Rp"), true);
    await click(p, ".byr-tarif .btn--primary");
    expect("saved: mine, and theirs kept", await until(async () => JSON.stringify([unit().reguler, unit().internasional]), "[40000,70000]"), "[40000,70000]");
    expect("the cut too", sql("select nilai::text from pengaturan where kunci='potongan_telat'").includes("2500"), true);
    expect("nothing left to save", await until(() => p.locator(".byr-tarif .btn--primary").isDisabled(), true), true);
    await isi(0).fill(""); expect("an empty rate cannot be saved", await p.locator(".byr-tarif .btn--primary").isDisabled(), true); await click(p, ".byr-tarif .btn:has-text('Batal')");
    // kas: from a later date it is announced, not current
    const kini = await txt(p, ".byr-kas .byr-besar");
    await click(p, ".byr-kas .card__head .btn"); await sleep(400); await p.locator("dialog[open] .stepper button").nth(1).click(); await p.locator("dialog[open] input[type=date]").fill("2026-12-14"); await p.locator("dialog[open] input:not([type=date])").fill("kabel jumper");
    await foto(p, "bayar-kas", false); await click(p, "dialog[open] .btn--primary"); await until(() => n(p, "dialog[open]"), 0);
    expect("a later rate is not today's", [await txt(p, ".byr-kas .byr-besar"), await until(async () => (await txt(p, ".byr-kas")).includes("14 Desember 2026"), true)], [kini, true]);
    // an exception, in and out, and back
    await click(p, ".byr-kas .byr-tambah"); await sleep(400); await p.locator("dialog[open] select").selectOption(NIM("WAS")); await click(p, "dialog[open] .btn--primary"); await until(() => n(p, "dialog[open]"), 0);
    expect("exception saved", [await until(() => n(p, ".byr-kas > .byr-exc li"), 1), sql(`select persen from kas_pengecualian where nim='${NIM("WAS")}'`)], [1, "5"]);
    await foto(p, "bayar-ubah"); await click(p, ".byr-kas > .byr-exc button"); expect("taken out", await until(() => n(p, ".byr-kas > .byr-exc li"), 0), 0);
    await click(p, ".toast button:has-text('Urungkan')"); expect("and undone", await until(() => n(p, ".byr-kas > .byr-exc li"), 1), 1);
    await close();
    const h = await start("admin", "/team?tab=bayar", { w: 390, h: 844 }); await h.p.waitForSelector(".byr-tr"); await wide(h.p, "bayar 390"); await foto(h.p, "bayar-hp"); await h.close();
    const l = await start("admin", "/team?tab=bayar", { theme: "light" }); await l.p.waitForSelector(".byr-tr"); await foto(l.p, "bayar-terang"); await l.close();
    const a = await start("asisten", "/team?tab=bayar"); await a.p.waitForSelector(".t11"); expect("no pay tab for others: Orang opens", await n(a.p, "#t-bayar"), 0); await a.close();
  },

  /** Impor: only who is chosen, and a new code follows everywhere. */
  async imporaturan() {
    fresh(); clock("12:30");
    const { p, close } = await start("admin", "/privacy");
    const lap = await kirim(p, "tim", { aksi: "impor" });
    expect("the check alone changes nothing", [lap.ok, lap.diterapkan, lap.baru.length > 1], [true, false, true]);
    const awal = Number(sql("select count(*) from asisten"));
    expect("nobody chosen is refused", (await kirim(p, "tim", { aksi: "impor", terapkan: [] })).kode, "tidak_ada_pilihan");
    const satu = lap.baru[0].nim;
    const r = await kirim(p, "tim", { aksi: "impor", terapkan: [satu, "123456789"] });
    expect("one chosen, one added", [r.baru.length, r.ubah.length, Number(sql("select count(*) from asisten")) - awal], [1, 0, 1]);
    // give the new person another code and seats under it, then take the module data's code
    const kode = sql(`select kode from asisten where nim='${satu}'`);
    sql(`update asisten set kode='QQQ' where nim='${satu}'`);
    sql(`update jadwal set asisten='["QQQ","WAS"]', asisten_modul='{"2":["WAS","QQQ"],"3":[]}', pj='QQQ' where id=(select min(id) from jadwal)`);
    const l2 = await kirim(p, "tim", { aksi: "impor" });
    expect("a different code is offered", l2.ubah.some((u) => u.nim === satu && u.kodeBaru?.join() === `QQQ,${kode}`), true);
    await kirim(p, "tim", { aksi: "impor", terapkan: [satu] });
    expect("the code changed in the seats, the module lists and the PJ", JSON.parse(sql("select json_build_array(asisten, asisten_modul, pj) from jadwal where id=(select min(id) from jadwal)").replaceAll(kode, "BRU")), [["BRU", "WAS"], { 2: ["WAS", "BRU"], 3: [] }, "BRU"]);
    await close();
  },

  /** Money: a transfer counts once, a rate that starts later is not today's, one rate at a time. */
  async bayaraturan() {
    fresh(); clock("12:30");
    const { p, close } = await start("admin", "/privacy");
    const d = await ambil(p, "bayar"), x = d.sisa[0], tandai = (jumlah) => kirim(p, "bayar", { aksi: "tandai", periode: x.periode, jenis: x.jenis, nim: x.nim, jumlah });
    expect("more than is owed is refused", (await tandai(x.jumlah + 1)).kode, "sudah_ditandai");
    const dua = await Promise.all([tandai(x.jumlah), tandai(x.jumlah)]);
    expect("two presses at once: one transfer", [dua.filter((r) => r.ok).length, dua.find((r) => !r.ok)?.kode, Number(sql(`select count(*) from transfer where nim='${x.nim}' and periode='${x.periode}' and jenis='${x.jenis}' and jumlah=${x.jumlah}`))], [1, "sudah_ditandai", 1]);
    await kirim(p, "bayar", { aksi: "batal", id: dua.find((r) => r.ok).id });
    expect("part of it may be marked, then the rest", [(await tandai(x.jumlah - 1000)).ok, (await tandai(1000)).ok, (await tandai(1)).kode], [true, true, "sudah_ditandai"]);
    await kirim(p, "bayar", { aksi: "kas", persen: 20, berlakuMulai: "2026-12-20", alasan: "" });
    expect("today's rate, not the one that starts on the 20th", (await ambil(p, "bayar")).kas.persen, 12);
    const { reguler, internasional } = d.tarifUnit;
    await kirim(p, "bayar", { aksi: "tarif", reguler: reguler + 500 });
    expect("one unit rate leaves the other alone", (await ambil(p, "bayar")).tarifUnit, { reguler: reguler + 500, internasional });
    expect("no rate at all is refused", (await kirim(p, "bayar", { aksi: "tarif" })).kode, "format_salah");
    await close();
  },

  /** Final review: a role held by the Pencipta, and somebody who left, are not handed over behind their back. */
  async serahaturan() {
    fresh(); clock("12:30");
    const { p, close } = await start("admin", "/privacy"), t = (isi) => kirim(p, "tim", isi);
    const pegang = (k) => sql(`select a.kode from jabatan_pemegang j join asisten a using (nim) where kategori='${k}' and selesai is null`);
    const id = () => Number(sql("select max(id) from serah_terima"));
    sql(`update jabatan_pemegang set nim='${NIM("PCT")}' where kategori='sekretaris' and selesai is null`);
    await t({ aksi: "serah_minta", kategori: "sekretaris", keNim: NIM("WAS") });
    expect("an Admin may ask the Pencipta, not answer for them", [(await t({ aksi: "serah_putus", id: id(), terima: true })).kode, pegang("sekretaris")], ["tanpa_hak", "PCT"]);
    await p.goto(p.url().replace("/privacy", "/team")); await p.waitForSelector(".org-serah");
    expect("so no Terima either", await n(p, ".org-serah .btn--primary"), 0);
    const b = await start("pencipta", "/privacy");
    expect("the Pencipta answers", [(await kirim(b.p, "tim", { aksi: "serah_putus", id: id(), terima: true })).ok, pegang("sekretaris")], [true, "WAS"]); await b.close();
    sql("update asisten set status='alumni' where kode='SSK'");
    expect("nobody who left is asked", (await t({ aksi: "serah_minta", kategori: "kepala-ARM", keNim: NIM("SSK") })).kode, "orang_tidak_aktif");
    await t({ aksi: "serah_minta", kategori: "kepala-ARM", keNim: NIM("SAR") }); sql("update asisten set status='alumni' where kode='SAR'");
    expect("or receives it after leaving", [(await t({ aksi: "serah_putus", id: id(), terima: true })).kode, pegang("kepala-ARM")], ["orang_tidak_aktif", "KRM"]);
    await close();
  },

  /** Final review: a slot moved to another day keeps each date in its own week. */
  async pindahminggu() {
    fresh(); clock("12:30", "10"); // a Thursday
    const { p, close } = await start("admin", "/privacy"), id = 9;
    const pindah = (dari, ke) => kirim(p, "schedule", { semester: "2026-ganjil", pindah: { dari, ke } });
    expect("to Friday", (await pindah({ hari: 3, slot: 1 }, { hari: 5, slot: 1 })).ok, true);
    sql(`delete from izin where jadwal_id=${id}; delete from penugasan_slot where jadwal_id=${id}`);
    for (const [k, t] of [["LAD", "2026-12-11"], ["LAD", "2026-12-18"], ["GAC", "2026-12-25"]]) sql(`insert into izin (nim, jadwal_id, tanggal, status, dibuat_oleh) values ('${NIM(k)}', ${id}, '${t}', 'aktif', '${NIM(k)}')`);
    sql(`insert into penugasan_slot (jadwal_id, tanggal, kelompok_nomor, nim, jenis, status, diminta_oleh) values (${id}, '2026-12-18', 1, '${NIM("BAR")}', 'pengganti', 'diterima', '${NIM("BAR")}')`);
    sql(`update jadwal set libur_tanggal='2026-12-25' where id=${id}`);
    expect("and back to Wednesday", (await pindah({ hari: 5, slot: 1 }, { hari: 3, slot: 1 })).ok, true);
    expect("each in its week; this week's Wednesday is gone", [sql(`select string_agg(tanggal::text, ',' order by tanggal) from izin where jadwal_id=${id}`), sql(`select tanggal from penugasan_slot where jadwal_id=${id}`), sql(`select libur_tanggal from jadwal where id=${id}`)], ["2026-12-16,2026-12-23", "2026-12-16", "2026-12-23"]);
    await close();
  },

  /** Final review: somebody else saved the slot meanwhile, and lifting a holiday is that date's only. */
  async papansaling() {
    fresh(); clock("12:30");
    sql("update jadwal set status='segera', libur_tanggal='2026-12-09,2026-12-02' where id=10");
    const { p, close } = await start("admin", "/team?tab=slot"); await p.waitForSelector(KARTU("2-2"));
    const kode = (g) => txt(p, KURSI("2-2", g)).then((x) => x.slice(0, 3));
    const tanggal = await p.getAttribute(KARTU("2-2"), "data-tanggal");
    sql(`insert into penugasan_slot (jadwal_id, tanggal, kelompok_nomor, nim, jenis, status, diminta_oleh) values (7, '${tanggal}', 1, '${NIM("CAD")}', 'pengganti', 'diterima', '${NIM("CAD")}')`);
    await orangDi(p, "BAR"); await kursi(p, "2-2", 2); await click(p, ".savebar .btn--primary");
    expect("refused, and says why", await until(async () => (await all(p, ".toast__msg")).some((x) => x.includes("baru saja diubah orang lain")), true), true);
    expect("theirs is on the board, mine still waits", [await until(() => kode(1), "CAD"), await kode(2), sql(`select count(*) from penugasan_slot where jadwal_id=7 and tanggal='${tanggal}'`)], ["CAD", "BAR", "1"]);
    await click(p, ".savebar .btn--primary");
    expect("the second press keeps both", await until(() => sql(`select string_agg(a.kode, ',' order by a.kode) from penugasan_slot join asisten a using (nim) where jadwal_id=7 and tanggal='${tanggal}'`), "BAR,CAD"), "BAR,CAD");
    // the slot's sheet holds the same line
    await click(p, `${KARTU("2-2")} .papan__edit`); await p.waitForSelector("dialog.dlg--side[open]"); await sleep(400);
    sql(`delete from penugasan_slot where jadwal_id=7 and nim='${NIM("CAD")}'`);
    await click(p, "dialog.dlg--side[open] [data-g='2'] .seg button, dialog.dlg--side[open] .pair:nth-child(2) .seg button", { hasText: "Izin" }); await click(p, "dialog.dlg--side[open] .btn--primary");
    expect("the sheet refuses the same way", await until(async () => (await all(p, ".toast__msg")).some((x) => x.includes("baru saja diubah orang lain")), true), true);
    await sleep(800); await click(p, "dialog.dlg--side[open] .btn--primary");
    expect("and saves once it has caught up", [await until(() => n(p, "dialog.dlg--side[open]"), 0), sql(`select count(*) from izin where jadwal_id=7 and tanggal='${tanggal}' and status<>'dibatalkan'`)], [0, "1"]);
    // a holiday lifted
    const libur = await p.getAttribute(KARTU("3-2"), "data-tanggal");
    sql(`update jadwal set libur_tanggal='${libur}' where id=10`); await p.reload(); await p.waitForSelector(`${KARTU("3-2")}[data-st="libur"]`);
    await click(p, `${KARTU("3-2")} .papan__st`); await sleep(300); await foto(p, "papan-libur", false);
    await click(p, ".menu11__i", { hasText: "Batalkan Libur" }); await click(p, ".savebar .btn--primary");
    expect("lifted for the date; the semester stays Segera", await until(() => sql("select status||'|'||coalesce(libur_tanggal,'') from jadwal where id=10"), "segera|"), "segera|");
    await close();
  },

  /** Final review: a scheduled rate can be taken back, and the end of the semester is announced while money is owed. */
  async bayarlalu() {
    fresh(); clock("12:30");
    const { p, close } = await start("admin", "/team?tab=bayar"); await p.waitForSelector(".byr-kas");
    const kini = Number((await txt(p, ".byr-kas .byr-besar")).replace("%", ""));
    const kas = async (langkah, mulai) => {
      await click(p, ".byr-kas .card__head .btn"); await sleep(400);
      await p.locator("dialog[open] input[type=date]").fill(mulai);
      for (let i = 0; i < langkah; i++) await p.locator("dialog[open] .stepper button").nth(1).click();
    };
    await kas(1, "2026-12-14"); await click(p, "dialog[open] .btn--primary"); await until(() => n(p, "dialog[open]"), 0);
    await kas(0, "2026-12-14");
    expect("back to today's rate on that date can be saved", await p.locator("dialog[open] .btn--primary").isDisabled(), false);
    await click(p, "dialog[open] .btn--primary"); await until(() => n(p, "dialog[open]"), 0);
    expect("and is what counts from then", [Number(sql("select persen from kas_tarif where berlaku_mulai='2026-12-14' order by id desc limit 1")), await until(async () => /14 Desember 2026/.test((await txt(p, ".byr-kas > p b").catch(() => "")) ?? ""), false)], [kini, false]);
    await kas(2, "2027-02-08");
    expect("a date in the next semester says so", (await txt(p, "dialog[open]")).includes("Genap 2026/2027"), true);
    await click(p, "dialog[open] .btn--primary"); await until(() => n(p, "dialog[open]"), 0);
    expect("and is announced", await until(async () => (await txt(p, ".byr-kas")).includes("8 Februari 2027"), true), true);
    expect("nothing to hurry for in December", await n(p, ".byr-tr"), 1); expect("no notice", (await txt(p, ".gpanel")).includes("semester berganti"), false); await close();
    // the retention rule deletes a semester at its end, unpaid transfers too
    rig("clock", "2027-01-05T12:30:00+07:00");
    const f = await start("admin", "/team?tab=bayar"); await f.p.waitForSelector(".byr-tr li");
    expect("said in the last month", await until(async () => (await txt(f.p, ".gpanel")).includes("Tandai sebelum") && (await txt(f.p, ".gpanel")).includes("1 Februari 2027"), true), true);
    await foto(f.p, "bayar-akhir"); await f.close(); clock("12:30");
  },

  /** The list as an Admin: heads, filters, the table, the addresses of the tabs. */
  async orang() {
    fresh(); clock("12:30");
    sql(`update jabatan_pemegang set selesai=now() where kategori='kepala-ADC' and selesai is null`);
    const { p, close } = await start("admin", "/team", { wait: ".t11 tbody tr" });
    const total = Number(sql("select count(*) from asisten"));
    expect("title and context", await txt(p, ".ph"), new RegExp(`Tim Asisten ${total} orang · semester Ganjil 2026/2027`));
    expect("three tabs, the first with its count", await all(p, '[role="tab"]'), [`Orang ${total}`, "Penugasan Slot", "Pembayaran"]);
    expect("a head with code, name and since", await txt(p, '.org-jab [data-jab="kepala-ASO"]'), /Kepala Divisi ASO KAS Kirana Kepala ASO sejak .*20\d\d/);
    expect("the vacant one is folded", [await txt(p, ".org-kosong summary"), await n(p, '.org-jab [data-jab="kepala-ADC"]')], ["1 Jabatan Kosong", 0]);
    await click(p, ".org-kosong summary");
    expect("and says which", await txt(p, ".org-kosong"), /Kepala Divisi ADC/);
    expect("columns", await all(p, ".t11 thead th"), ["Asisten", "Peran", "Lencana", "Status", "Slot minggu ini", "Hak semester ini"]);
    expect("handbook order", (await p.$$eval(".t11 tbody tr", (x) => x.map((e) => e.dataset.kode))).slice(0, 6), ["RKO", "DWK", "SSK", "BBN", "KAS", "KAR"]);
    expect("a row", await txt(p, baris("NAS")), /NAS.* Nadia Anggota ASO Anggota Divisi ASO Asisten DEV .*Aktif \d Rp[\d.]+,00/);
    await foto(p, "orang");
    await p.fill('input[type="search"]', "kepala a"); await sleep(200);
    expect("search by name", await n(p, ".t11 tbody tr"), 6);
    await click(p, '.fbar11 .seg button', { hasText: "Pengelola" });
    expect("and by role", await n(p, ".t11 tbody tr"), 6);
    await click(p, ".fbar11 .seg button", { hasText: "Admin" }); expect("the two together", await n(p, ".t11 tbody tr"), 0);
    await p.fill('input[type="search"]', ""); await click(p, ".fbar11 .seg button", { hasText: "Semua" });
    await click(p, ".pick11", { hasText: "Divisi" }); await click(p, ".menu11__i", { hasText: "ARM" });
    expect("by division", await p.$$eval(".t11 tbody tr", (x) => x.map((e) => e.dataset.kode)).then((x) => x.includes("KRM") && x.includes("SAR") && !x.includes("NAS")), true);
    await click(p, ".pick11", { hasText: "Status" }); await click(p, ".menu11__i", { hasText: "Alumni" });
    expect("nobody left says so", await txt(p, ".sv"), /Tidak ada yang cocok dengan filter ini/);
    await click(p, ":is(.sv, .errview) .btn", { hasText: "Hapus Filter" });
    expect("one press back to everyone", await n(p, ".t11 tbody tr"), total);
    for (const [t, q] of [["Penugasan Slot", "?tab=slot"], ["Pembayaran", "?tab=bayar"], ["Orang", ""]]) { await click(p, '[role="tab"]', { hasText: t }); expect(`address of ${t}`, await p.evaluate(() => location.search + location.hash), q); }
    expect("nothing sticks out", await wide(p), 0);
    await close();
    for (const [q, t] of [["#penugasan", "Penugasan Slot"], ["#pembayaran", "Pembayaran"], ["?tab=slot", "Penugasan Slot"]]) { const b = await start("admin", `/team${q}`, { wait: '[role="tab"]' }); expect(`/team${q} opens`, await txt(b.p, '[role="tab"][aria-selected="true"]'), t); await b.close(); }
    const hp = await start("admin", "/team", { w: 390, h: 844, wait: ".t11 tbody tr" });
    expect("the phone does not scroll sideways", await wide(hp.p), 0); await foto(hp.p, "orang-hp"); await hp.close();
  },

  /** Who sees what: an Admin, a Pengelola, a plain asisten, and someone signed out. */
  async peran() {
    fresh(); clock("12:30");
    for (const [role, saya] of [["kepalaARM", "KRM"], ["asisten", "WAS"]]) {
      const { p, close } = await start(role, "/team", { wait: ".t11 tbody tr" });
      expect(`${role}: two tabs, no money column, no buttons`, [await n(p, '[role="tab"]'), (await all(p, ".t11 thead th")).includes("Hak semester ini"), await n(p, ".ph .btn")], [2, false, 0]);
      expect(`${role}: told who edits`, await txt(p, ".ph"), /Orang hanya bisa diubah oleh pemegang hak Tim/);
      await buka(p, "NAS");
      expect(`${role}: a colleague is read only, without rights or trail`, [await n(p, "dialog[open] select"), await n(p, "dialog[open] input"), await n(p, "dialog[open] [data-hak]"), /Jejak|Hak akses/i.test(await txt(p, "dialog[open]"))], [0, 0, 0, false]);
      expect(`${role}: but position, status, slots and attendance`, await txt(p, "dialog[open]"), /Nadia Anggota ASO.*Anggota Divisi ASO.*Aktif.*Slot minggu ini.*Kehadiran Mengajar/i);
      await dlg(p, "Tutup"); await buka(p, saya);
      expect(`${role}: own rights are shown, not switched`, [await n(p, "dialog[open] [data-hak]"), await n(p, 'dialog[open] [role="switch"]')], [11, 0]);
      await sheet(p).getByLabel("Akun SeeLabs").fill(`akun${saya}`); await dlg(p, "Simpan");
      expect(`${role}: own SeeLabs account saved`, [await toast(p, "Perubahan disimpan dan dicatat di Audit."), orang(saya, "seelabs_akun")], ["Perubahan disimpan dan dicatat di Audit.", `akun${saya}`]);
      if (role === "asisten") await foto(p, "orang-asisten");
      await close();
    }
    for (const role of ["guest", "praktikanLihat"]) { const { p, close } = await start(role, "/team"); expect(`${role} sees no names`, [await n(p, ".t11"), /Rina|Kirana/.test((await txt(p, "main")) ?? "")], [0, false]); await close(); }
  },

  /** One person: everything an Admin changes there, and nothing lost on the way out. */
  async simpan() {
    fresh(); clock("12:30");
    sql("update asisten set password_hash='x', password_diatur_pada='2026-11-03T03:00:00Z' where kode='WAS'");
    const { p, close } = await start("admin", "/team", { wait: ".t11 tbody tr" });
    await buka(p, "WAS"); await foto(p, "sheet", false);
    expect("nothing to save yet", await sheet(p).locator(".btn", { hasText: "Simpan" }).isDisabled(), true);
    await pilih(p, "Divisi", "ADS"); await click(p, "dialog[open] .seg button", { hasText: "Cuti" });
    await sheet(p).getByLabel("Akun SeeLabs").fill("wulan.baru"); await saklar(p, "audit"); await saklar(p, "own");
    expect("rights set by hand are marked", [/Pengecualian Admin/.test(await txt(p, '[data-hak="audit"]')), await n(p, "dialog[open] [data-hak] .badge")], [true, 2]);
    await p.keyboard.press("Escape"); await sleep(400);
    expect("Esc asks", [await txt(p, "dialog.dlg[open]:not(.dlg--side) h2"), await terbuka(p)], ["Perubahan Belum Disimpan", 1]);
    await click(p, "dialog.dlg[open]:not(.dlg--side) .dlg__left");
    expect("and staying keeps it all", [await sheet(p).getByLabel("Divisi", { exact: true }).inputValue(), await sheet(p).getByLabel("Akun SeeLabs").inputValue()], ["ADS", "wulan.baru"]);
    await click(p, "dialog.dlg--side[open] .btn", { hasText: "Simpan" });
    expect("saved", await toast(p, "Perubahan disimpan dan dicatat di Audit."), "Perubahan disimpan dan dicatat di Audit.");
    expect("in the table", orang("WAS", "divisi||'|'||status||'|'||seelabs_akun"), "ADS|cuti|wulan.baru");
    expect("both rights", JSON.parse(orang("WAS", "hak_override")), { own: false, audit: true });
    expect("closed, and the row follows", [await until(() => terbuka(p), 0), /Anggota Divisi ADS.*Cuti/.test(await until(async () => { const x = await txt(p, baris("WAS")); return /Cuti/.test(x) && x; }))], [0, true]);
    await buka(p, "WAS");
    expect("the trail tells it", await txt(p, ".org-jejak"), /Divisi jadi ADS, Status jadi Cuti, Akun SeeLabs diubah, Hak akses diubah, oleh Rina Koordinator \(RKO\)/);
    await click(p, "dialog[open] .btn", { hasText: "Reset Sandi" });
    expect("the reset asks first", await txt(p, "dialog.dlg[open]:not(.dlg--side)"), /Sandi buatan Wulan Anggota ASO \(WAS\) dihapus/);
    await click(p, "dialog.dlg[open]:not(.dlg--side) .btn--danger");
    expect("and takes effect at once", [await toast(p, "Sandi Wulan Anggota ASO (WAS) direset. Dia bisa masuk dengan sandi awal sekarang."), orang("WAS", "password_hash is null"), await until(async () => /Masih memakai sandi awal/.test(await txt(p, "dialog.dlg--side[open]")))], ["Sandi Wulan Anggota ASO (WAS) direset. Dia bisa masuk dengan sandi awal sekarang.", "t", true]);
    await click(p, "dialog.dlg--side[open] .seg button", { hasText: "Alumni" }); await dlg(p, "Tutup");
    await click(p, "dialog.dlg[open]:not(.dlg--side) .btn--danger");
    expect("Tutup asks too, and dropping it drops it", [await terbuka(p), orang("WAS", "status")], [0, "cuti"]);
    await buka(p, "PCT");
    expect("the Pencipta's place is not offered", [await n(p, "dialog[open] select:not([disabled])"), await n(p, "dialog[open] .seg button:not([disabled])"), await n(p, 'dialog[open] [role="switch"]')], [0, 0, 0]);
    await dlg(p, "Tutup"); await buka(p, "RKO");
    expect("one's own password is not reset here", await n(p, "dialog[open] .btn--danger"), 0);
    await close();
  },

  /** Two Admins with the same person open: neither undoes the other. */
  async berdua() {
    fresh(); clock("12:30");
    const { p, close } = await start("admin", "/team", { wait: ".t11 tbody tr" });
    const b = await start("pencipta", "/team", { wait: ".t11 tbody tr" });
    await buka(p, "WAS"); await buka(b.p, "WAS");
    await click(p, "dialog[open] .seg button", { hasText: "Cuti" }); await saklar(p, "audit");
    await pilih(b.p, "Divisi", "ARD"); await saklar(b.p, "hadir"); await click(b.p, "dialog.dlg--side[open] .btn", { hasText: "Simpan" });
    expect("the colleague's division arrives in my open sheet", await until(() => sheet(p).getByLabel("Divisi", { exact: true }).inputValue(), "ARD", 9000), "ARD");
    expect("and their right, beside mine", [await p.isChecked('[data-hak="hadir"] input'), await p.isChecked('[data-hak="audit"] input'), await txt(p, 'dialog[open] .seg [aria-pressed="true"]')], [true, true, "Cuti"]);
    await click(p, "dialog.dlg--side[open] .btn", { hasText: "Simpan" }); await toast(p, "Perubahan disimpan dan dicatat di Audit.");
    expect("both stay", [orang("WAS", "divisi||status"), JSON.parse(orang("WAS", "hak_override"))], ["ARDcuti", { audit: true, hadir: true }]);
    await b.close(); await close();
  },

  /** A held role moves only by a handover: asked, declined, withdrawn, accepted. */
  async serah() {
    fresh(); clock("12:30");
    const { p, close } = await start("admin", "/team", { wait: ".t11 tbody tr" });
    const minta = async (kode, jab) => { await buka(p, kode); await pilih(p, "Jabatan", jab); await sleep(200); };
    const pegang = (jab) => sql(`select a.kode from jabatan_pemegang j join asisten a using (nim) where kategori='${jab}' and selesai is null`);
    await minta("WAS", "kepala-ASO");
    expect("a held role offers no save", await sheet(p).locator(".btn", { hasText: "Simpan" }).count(), 0);
    expect("by whom", await txt(p, "dialog[open] .gbanner"), /Kepala Divisi ASO sudah dipegang Kirana Kepala ASO \(KAS\)/);
    await foto(p, "serah-bentrok", false);
    await click(p, "dialog[open] .btn", { hasText: "Jadikan Anggota" });
    expect("back to a member: nothing to save", [await n(p, "dialog[open] .gbanner"), await sheet(p).locator(".btn", { hasText: "Simpan" }).isDisabled()], [0, true]);
    await pilih(p, "Jabatan", "kepala-ASO"); await sheet(p).getByLabel("Akun SeeLabs").fill("wulan.dua"); await click(p, "dialog[open] .btn", { hasText: "Minta Serah Terima" });
    expect("asked, the other edit saved, the holder still holds", [await toast(p, "Permintaan serah terima terkirim. Pemegang sekarang tetap memegang sampai diterima."), orang("WAS", "seelabs_akun"), pegang("kepala-ASO")], ["Permintaan serah terima terkirim. Pemegang sekarang tetap memegang sampai diterima.", "wulan.dua", "KAS"]);
    expect("the waiting request is a card, and marked at the role", [await until(async () => /Rina Koordinator \(RKO\) meminta Kepala Divisi ASO pindah dari Kirana Kepala ASO \(KAS\) ke Wulan Anggota ASO \(WAS\)/.test((await txt(p, ".org-serah")) ?? "")), /ke WAS/.test(await txt(p, '[data-jab="kepala-ASO"]'))], [true, true]);
    await foto(p, "serah");
    await minta("NAS", "kepala-ASO"); await click(p, "dialog[open] .btn", { hasText: "Minta Serah Terima" });
    expect("a second request for it waits its turn", [await toast(p, "Jabatan ini sudah punya permintaan serah terima yang menunggu."), await terbuka(p)], ["Jabatan ini sudah punya permintaan serah terima yang menunggu.", 1]);
    await dlg(p, "Batal"); if (await n(p, "dialog.dlg[open]:not(.dlg--side)")) await click(p, "dialog.dlg[open]:not(.dlg--side) .btn--danger");
    await click(p, ".org-serah .btn", { hasText: "Tarik Permintaan" });
    expect("withdrawn by who asked", [await toast(p, "Permintaan serah terima ditarik."), await until(() => n(p, ".org-serah"), 0), pegang("kepala-ASO")], ["Permintaan serah terima ditarik.", 0, "KAS"]);
    // the holder decides from their own page
    const minta2 = () => kirim(p, "tim", { aksi: "serah_minta", kategori: "kepala-ARM", keNim: NIM("SAR") });
    await minta2();
    const w = await start("asisten", "/team", { wait: ".org-serah" });
    expect("others only see that it waits", [await n(w.p, ".org-serah .btn"), /Menunggu KRM atau Admin/.test(await txt(w.p, ".org-serah"))], [0, true]); await w.close();
    const k = await start("kepalaARM", "/team", { wait: ".org-serah" });
    await click(k.p, ".org-serah .btn", { hasText: "Tolak" });
    expect("declined by the holder", [await toast(k.p, "Serah terima ditolak."), pegang("kepala-ARM")], ["Serah terima ditolak.", "KRM"]);
    await minta2(); await k.p.reload(); await k.p.waitForSelector(".org-serah"); await sleep(600);
    await click(k.p, ".org-serah .btn", { hasText: "Terima" });
    expect("accepted by the holder", [await toast(k.p, "Kepala Divisi ARM sekarang dipegang Satria Anggota ARM (SAR). Yoga Kepala ARM (KRM) jadi Anggota. Tercatat di Audit."), pegang("kepala-ARM"), orang("KRM", "tier"), orang("SAR", "tier")], ["Kepala Divisi ARM sekarang dipegang Satria Anggota ARM (SAR). Yoga Kepala ARM (KRM) jadi Anggota. Tercatat di Audit.", "SAR", "asisten", "pengelola"]);
    await k.close(); await close();
  },

  /** What fails says so and offers a way out. */
  async galat() {
    fresh(); clock("12:30");
    let mati = true;
    const { p, close } = await start("admin", "/team", { before: (x) => x.route(/\/api\/session\/tim(\?|$)/, (r) => (mati ? r.fulfill({ status: 500, body: "{}" }) : r.fallback())), wait: ":is(.sv--error, .errview)" });
    expect("the list says it failed", await txt(p, ":is(.sv--error, .errview)"), /Tim belum bisa dimuat.*Coba Lagi/);
    mati = false; await click(p, ":is(.sv--error, .errview) .btn"); await p.waitForSelector(".t11 tbody tr", { timeout: 6000 }).catch(() => {});
    expect("and comes back", (await n(p, ".t11 tbody tr")) > 10, true);
    await p.route(/\/api\/session\/(tim\?nim|hadirrekap)/, (r) => r.fulfill({ status: 500, body: "{}" }));
    await buka(p, "WAS");
    expect("a trail that failed is not an empty trail", await until(async () => { const x = await txt(p, "dialog[open]"); return /Jejak belum bisa dimuat/.test(x) && /Gagal memuat kehadiran/.test(x) && !/Belum ada perubahan/.test(x); }), true);
    await p.route(/\/api\/session\/tim$/, (r) => (r.request().method() === "POST" ? r.abort() : r.fallback()));
    await sheet(p).getByLabel("Akun SeeLabs").fill("putus"); await click(p, "dialog.dlg--side[open] .btn", { hasText: "Simpan" });
    expect("a save that failed keeps what was typed", [await toast(p, "Gagal menyimpan. Coba lagi."), await sheet(p).getByLabel("Akun SeeLabs").inputValue()], ["Gagal menyimpan. Coba lagi.", "putus"]);
    await close();
  },

  /** Tambah Asisten: what is wrong is said while typing; a held role becomes a request. */
  async tambah() {
    fresh(); clock("12:30");
    const { p, close } = await start("admin", "/team", { wait: ".t11 tbody tr" });
    const d = p.locator("dialog.dlg[open]"), isi = (l, v) => d.getByLabel(l, { exact: true }).fill(v), go = () => d.locator(".btn--primary");
    await click(p, ".ph .btn", { hasText: "Tambah Asisten" });
    await isi("Nama lengkap", "Contoh Baru"); await isi("NIM", "9990abc"); await isi("Kode asisten (3 huruf)", "w1a");
    expect("digits only, letters only", [await d.getByLabel("NIM", { exact: true }).inputValue(), await d.getByLabel("Kode asisten (3 huruf)").inputValue()], ["9990", "WA"]);
    await isi("Kode asisten (3 huruf)", "was");
    expect("a taken code is said at once", [await txt(p, "dialog[open] .fld__error"), await go().isDisabled()], ["Kode ini sudah dipakai.", true]);
    await isi("Kode asisten (3 huruf)", "CNB"); await isi("NIM", NIM("KAS"));
    expect("so is a taken NIM", [await txt(p, "dialog[open] .fld__error"), await go().isDisabled()], ["NIM ini sudah terdaftar.", true]);
    await isi("NIM", "999000000777");
    expect("then it may go", [await n(p, "dialog[open] .fld__error"), await go().isDisabled()], [0, false]);
    await p.keyboard.press("Escape"); await sleep(400);
    expect("Esc asks before it drops the form", await p.locator("dialog.dlg[open]").nth(1).innerText(), /Perubahan Belum Disimpan/);
    await click(p, "dialog[open] .dlg__left");
    await foto(p, "tambah", false);
    await d.getByLabel("Jabatan", { exact: true }).selectOption("kepala-ARD");
    expect("the division follows a head role", [await d.getByLabel("Divisi", { exact: true }).inputValue(), await d.getByLabel("Divisi", { exact: true }).isDisabled(), await txt(p, "dialog[open] .gbanner")].slice(0, 2), ["ARD", true]);
    expect("who holds it", await txt(p, "dialog[open] .gbanner"), /Kepala Divisi ARD sudah dipegang Raka Kepala ARD \(KAR\)/);
    await dlg(p, "Minta Serah Terima");
    expect("added as a member, the role asked for", [await toast(p, "Permintaan serah terima terkirim. Pemegang sekarang tetap memegang sampai diterima."), orang("CNB", "nama||'|'||divisi||'|'||tier"), await until(() => n(p, ".org-serah"), 1), await until(() => n(p, baris("CNB")), 1)], ["Permintaan serah terima terkirim. Pemegang sekarang tetap memegang sampai diterima.", "Contoh Baru|ARD|asisten", 1, 1]);
    await click(p, ".ph .btn", { hasText: "Tambah Asisten" });
    await isi("Nama lengkap", "Contoh Dua"); await isi("NIM", "999000000778"); await isi("Kode asisten (3 huruf)", "CND"); await d.getByLabel("Divisi", { exact: true }).selectOption("ARM"); await dlg(p, "Tambahkan");
    expect("a plain member of ARM, DEV with it", [await toast(p, "Asisten ditambahkan. Dia membuat kata sandi saat pertama masuk."), orang("CND", "divisi||badges::text||seelabs_akun")], ["Asisten ditambahkan. Dia membuat kata sandi saat pertama masuk.", 'ARM["dev"]999000000778']);
    await close();
  },

  /** The code of somebody who left may go to somebody new (DECISIONS 55, 10); coming back they get another one. */
  async kodebekas() {
    fresh(); clock("12:30"); const L = "999000000779"; sql(`insert into asisten (nim,nama,kode,divisi_id,divisi_en,status) values ('${L}','Orang Lama','OLD','Inti','Core','alumni')`);
    const { p, close } = await start("admin", "/team", { wait: ".t11 tbody tr" }), d = p.locator("dialog.dlg[open]"), isi = (l, v) => d.getByLabel(l, { exact: true }).fill(v), lama = (x) => sql(`select ${x} from asisten where nim='${L}'`);
    await click(p, ".ph .btn", { hasText: "Tambah Asisten" }); await isi("Nama lengkap", "Contoh Baru"); await isi("NIM", "999000000777"); await isi("Kode asisten (3 huruf)", "old");
    expect("said whose it was, and it may go", [await n(p, "dialog[open] .fld__error"), await p.locator("dialog[open]", { hasText: "Kode Orang Lama, yang sudah tidak di lab. Kodenya menjadi OLD-1 dan tidak bisa dipakai masuk lagi." }).count(), await d.locator(".btn--primary").isDisabled()], [0, 1, false]); await foto(p, "tambah-bekas", false);
    await dlg(p, "Tambahkan"); expect("it went over", [await until(() => orang("OLD", "nama"), "Contoh Baru"), lama("kode")], ["Contoh Baru", "OLD-1"]); await until(() => n(p, "dialog[open]"), 0);
    await until(() => n(p, baris("OLD-1")), 1); await buka(p, "OLD-1"); await click(p, "dialog[open] .seg button", { hasText: "Aktif" }); const janji = (await txt(p, "dialog[open] .ed__sec >> nth=0")).match(/jadi kodenya menjadi ([A-Z]{3})\./)?.[1]; expect("coming back: another code, named before saving", !!janji && janji !== "OLD", true);
    await click(p, "dialog.dlg--side[open] .btn", { hasText: "Simpan" }); expect("that one", await until(() => lama("kode||':'||status"), `${janji}:aktif`), `${janji}:aktif`);
    sql(`update asisten set kode='WAS', status='alumni' where nim='${L}'`); await kirim(p, "tim", { aksi: "ubah", nim: L, kode: "WAS", status: "aktif" });
    expect("back with the letters somebody else has now: never the same twice", [lama("status"), sql("select count(*) from asisten where kode='WAS'")], ["aktif", "1"]); await close();
  },

  /** Another name and another code for somebody: the seats in the schedule follow the code. */
  async namakode() {
    fresh(); clock("12:30");
    const was = NIM("WAS"), kursi = (kode) => Number(sql(`select count(*) from jadwal where asisten ? '${kode}'`)), semula = kursi("WAS");
    const { p, close } = await start("admin", "/team", { wait: ".t11 tbody tr" });
    const ubah = (isi) => kirim(p, "tim", { aksi: "ubah", nim: was, ...isi });
    expect("what the server refuses", [(await ubah({ nama: "W" })).kode, (await ubah({ kode: "W1" })).kode, (await ubah({ kode: "KAS" })).kode, (await kirim(p, "tim", { aksi: "ubah", nim: NIM("PCT"), nama: "Bukan Namanya" })).kode], ["format_salah", "format_salah", "kode_dipakai", "tanpa_hak"]);
    await buka(p, "WAS");
    const isi = (l, v) => sheet(p).getByLabel(l, { exact: true }).fill(v), simpan = sheet(p).locator(".btn--primary");
    await isi("Kode asisten (3 huruf)", "kas");
    expect("a taken code is said at once", [await txt(p, "dialog[open] .fld__error"), await simpan.isDisabled()], ["Kode ini sudah dipakai.", true]);
    await isi("Kode asisten (3 huruf)", "wul"); await isi("Nama lengkap", "Wulan  Baru"); await foto(p, "orang-nama", false); await dlg(p, "Simpan");
    expect("saved", await until(() => sql(`select nama||':'||kode from asisten where nim='${was}'`), "Wulan Baru:WUL"), "Wulan Baru:WUL");
    expect("every seat went along", [semula > 0, kursi("WUL") === semula, kursi("WAS")], [true, true, 0]);
    await until(() => n(p, baris("WUL")), 1); await buka(p, "WUL");
    expect("in the trail", await until(async () => /Nama jadi Wulan Baru, Kode jadi WUL/.test(await txt(p, ".org-jejak")), true), true); await close();
  },

  /** Deleting: only somebody nothing is kept under; everybody else is told what stands in the way. */
  async hapus() {
    fresh(); clock("12:30");
    const L = "999000000779", B = "999000000777", was = NIM("WAS"), ada = (nim) => sql(`select count(*) from asisten where nim='${nim}'`);
    sql(`insert into asisten (nim,nama,kode,divisi_id,divisi_en,status) values ('${L}','Orang Lama','OLD','Inti','Core','alumni')`);
    const { p, close } = await start("admin", "/team", { wait: ".t11 tbody tr" }), hapus = (nim, x = {}) => kirim(p, "tim", { aksi: "hapus", nim, ...x });
    await kirim(p, "tim", { aksi: "tambah", nim: B, nama: "Salah Ketik", kode: "OLD", divisi: "ASO", jabatan: "kepala-ARD", mintaSerah: true });
    expect("never oneself, nor the Pencipta", [(await hapus(NIM("RKO"), { yakin: true })).kode, (await hapus(NIM("PCT"), { yakin: true })).kode], ["tanpa_hak", "tanpa_hak"]);
    const w = await hapus(was, { yakin: true });
    expect("somebody with a past stays, whatever is sent", [w.kode, w.terkait.jadwal > 0, ada(was)], ["ada_riwayat", true, "1"]);
    await buka(p, "WAS"); await click(p, "dialog[open] .btn", { hasText: "Hapus dari Tim" });
    const tanya = p.locator("dialog.dlg[open]").nth(1);
    expect("says what is kept, and offers alumni instead", [await until(async () => /tidak bisa dihapus/i.test(await tanya.innerText()), true), /\d+ slot di Jadwal/.test(await tanya.innerText()), await tanya.locator(".btn--danger").count()], [true, true, 0]); await foto(p, "hapus-riwayat", false);
    await tanya.locator(".btn", { hasText: "Jadikan Alumni" }).click(); await until(() => p.locator("dialog.dlg[open]").count(), 1);
    expect("chosen in the sheet, not saved yet", [await txt(p, 'dialog[open] .seg button[aria-pressed="true"]'), orang("WAS", "status")], ["Alumni", "aktif"]);
    await click(p, "dialog[open] .seg button", { hasText: "Aktif" }); await dlg(p, "Tutup"); await until(() => n(p, "dialog[open]"), 0);
    await buka(p, "OLD"); await click(p, "dialog[open] .btn", { hasText: "Hapus dari Tim" }); await p.waitForSelector("dialog[open] .btn--danger >> text=Hapus"); await foto(p, "hapus", false);
    await p.locator("dialog.dlg[open]").nth(1).locator(".btn--danger").click();
    expect("gone, the handover too, and the code is back with its owner", [await until(() => ada(B), "0"), sql(`select count(*) from serah_terima where ke_nim='${B}' and status='menunggu'`), sql(`select kode from asisten where nim='${L}'`)], ["0", "0", "OLD"]);
    expect("written down, with the name", sql("select detail::jsonb->>'nama' from audit where aksi='tim_hapus'"), "Salah Ketik"); await until(() => n(p, "dialog[open]"), 0); await close();
    const g = await start("asisten", "/team", { wait: ".t11 tbody tr" }); expect("needs the Tim right", (await kirim(g.p, "tim", { aksi: "hapus", nim: L, yakin: true })).kode, "tanpa_hak"); await g.close();
  },

  /** Impor: chosen one by one. The rig's roster holds real names, so only counts are printed. */
  async impor() {
    fresh(); clock("12:30");
    const { p, close } = await start("admin", "/team", { wait: ".t11 tbody tr" });
    const awal = Number(sql("select count(*) from asisten"));
    await click(p, ".ph .btn", { hasText: "Impor" }); await p.waitForSelector("dialog.dlg--wide[open]");
    const sk = await n(p, 'dialog[open] [role="switch"]'), tombol = () => txt(p, "dialog[open] .btn--primary");
    expect("everyone offered is chosen, the button counts", [sk > 1, await tombol()], [true, `Terapkan untuk ${sk} Orang`]);
    await p.$$eval('dialog[open] [role="switch"]', (x) => x.forEach((e) => e.click())); await sleep(200);
    expect("nobody chosen: nothing to press", await p.locator("dialog[open] .btn--primary").isDisabled(), true);
    await p.$eval('dialog[open] [role="switch"]', (e) => e.click()); await sleep(200);
    expect("one", await tombol(), "Terapkan untuk 1 Orang");
    await click(p, "dialog[open] .btn--primary");
    expect("one added", [await toast(p, "Dari data modul: 1 orang ditambahkan, 0 orang diperbarui. Tercatat di Audit."), Number(sql("select count(*) from asisten")) - awal, await until(() => n(p, "dialog[open]"), 0)], ["Dari data modul: 1 orang ditambahkan, 0 orang diperbarui. Tercatat di Audit.", 1, 0]);
    await close();
    const lap = { ok: true, total: 24, baru: [{ nim: "1", nama: "Bayu Contoh", kode: "BYC", jabatan: "Anggota Divisi ARD" }, { nim: "2", nama: "Dewi Contoh", kode: "DWC", jabatan: "Anggota Divisi ADS" }], ubah: [{ nim: NIM("WAS"), kode: "WAS", sekarang: "Wulan Anggota ASO", nama: ["Wulan Anggota ASO", "Wulan Contoh"], kodeBaru: ["WAS", "WLN"] }], bentrok: [{ nim: "3", nama: "Bima Contoh", kode: "BAR", dipakai: NIM("BAR") }], diluar: [{ nim: "4", nama: "Pencipta Contoh", kode: "PCT" }] };
    let jawab = lap;
    const b = await start("admin", "/team", { wait: ".t11 tbody tr", before: (x) => x.route(/\/api\/session\/tim$/, (r) => (r.request().method() === "POST" ? r.fulfill({ json: jawab }) : r.fallback())) });
    await click(b.p, ".ph .btn", { hasText: "Impor" });
    expect("the four groups", await all(b.p, "dialog[open] h3"), ["Belum Ada di Tim 2", "Berbeda dari Data Modul 1", "Kodenya Dipakai Orang Lain 1", "Ada di Tim, Tidak Ada di Data Modul 1"]);
    expect("what would change, and who is in the way", await txt(b.p, "dialog[open]"), /Nama Wulan Anggota ASO jadi Wulan Contoh\. Kode WAS jadi WLN, jadwal ikut berubah.*Kode BAR sudah dipakai Bima Anggota ARD \(BAR\)/);
    await foto(b.p, "impor", false); await dlg(b.p, "Batal");
    jawab = { ...lap, baru: [], ubah: [], bentrok: [], diluar: [] }; await click(b.p, ".ph .btn", { hasText: "Impor" });
    expect("nothing different is a toast", [await toast(b.p, "Data dari modul dicocokkan: 24 orang, tidak ada perubahan."), await n(b.p, "dialog[open]")], ["Data dari modul dicocokkan: 24 orang, tidak ada perubahan.", 0]);
    await b.close();
  },
});
