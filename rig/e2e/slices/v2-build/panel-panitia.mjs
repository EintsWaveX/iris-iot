// Panitia in the panel: the seats of the divisions, Hak Akses, and what registration uses (phase 3l).
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-panitia.mjs [scenario ...]
import { all, click, expect, fresh, n, rig, run, sql, start, toast, txt, until, wide } from "./kit.mjs";
import { caasBaru, sebagai } from "./caas-kit.mjs";

const WAS = "999000000027", BAR = "999000000028", CAD = "999000000029", RKO = "999000000001";
const P = ".pan-dv", D = "dialog[open]", kotak = (d) => `${P} [data-div=${d}]`, orang = (nim) => `${P} #orang-${nim}`, SIMPAN = `${P} .savebar .btn--primary`;
const kursi = (nim, d, koor = false, judul = null) => { sql(`delete from rec_committee where edition_id=1 and asisten_nim='${nim}'`); if (d) sql(`insert into rec_committee (edition_id,asisten_nim,division,is_koor,title,seated_by) values (1,'${nim}','${d}',${koor},${judul ? `'${judul}'` : "null"},'uji')`); };
const di = (nim) => sql(`select division||':'||is_koor||':'||coalesce(title,'') from rec_committee where edition_id=1 and asisten_nim='${nim}'`);
const isi = async (p, d) => (await all(p, `${kotak(d)} li b`)).sort();
const hal = (pt = "", x = {}, role = "admin") => start(role, `/recruitment/panel?bagian=panitia${pt && `&pt=${pt}`}`, { wait: `${P} [role=tab]`, ...x });
const pilih = async (p, nim) => { await click(p, orang(nim)); await until(() => p.$eval(orang(nim), (e) => e.getAttribute("aria-pressed")), "true"); };
const taruh = (p, d, teks) => click(p, `${kotak(d)} [data-taruh]`, teks ? { hasText: teks } : undefined);
const urung = (p) => click(p, ".toast button:has-text('Urungkan')");
const SW = `${P} [data-hak]`, sw = (k) => `${P} [data-hak=${k}]`, SEMUA = `${P} [data-semua]`, LENCANA = `${P} .badge`;
const J = (k) => `${P} [data-jurusan=${k}]`, set = async (key) => (await (await sebagai("admin"))("settings")).settings.find((x) => x.key === key).value;
const nyala = (p) => p.$$eval(SW, (x) => x.filter((e) => e.checked).map((e) => e.dataset.hak));
const hak = async () => (await (await sebagai("pencipta"))("rights-config")).config;
const fokus = (p) => p.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);

await run({
  /** Final review 4: in Mode Latihan the table is there to look at, with a line saying so. */
  async hakLatihan() {
    fresh(); const { p, close } = await hal("hak", { wait: null }, "latihanPanel"); await until(() => n(p, SW), 14); expect("nothing to press", [await p.$$eval(`${SW}, ${SEMUA}`, (x) => x.filter((e) => !e.disabled).length), (await txt(p, `${P} .pan-hkatas`)).startsWith("Di Mode Latihan hak akses hanya bisa dilihat.")], [0, true]); await close();
  },
  /** Pick somebody without a seat, then their division; Urungkan. */
  async duduk() {
    fresh(); const { p, close } = await hal(); await p.waitForSelector(orang(BAR)); expect("six divisions", await n(p, `${P} [data-div]`), 6); expect("nothing to press before somebody is picked", await n(p, `${P} [data-taruh]`), 0); await pilih(p, BAR); expect("each division offers itself", await n(p, `${P} [data-taruh]`), 7); expect("who is picked stays in view", await txt(p, `${P} .savebar b`), "Bima Anggota ARD");
    await taruh(p, "acara"); await toast(p, "Bima Anggota ARD masuk Acara."); expect("seated", [di(BAR), await isi(p, "acara"), await n(p, `${P} .pan-dvpool #orang-${BAR}`)], ["acara:false:", ["Bima Anggota ARD"], 0]); expect("the focus goes along", await fokus(p), `orang-${BAR}`); expect("the choice is over", await n(p, `${P} [data-taruh]`), 0); await urung(p); await until(() => di(BAR), ""); await p.waitForSelector(`${P} .pan-dvpool #orang-${BAR}`);
    await pilih(p, BAR); await p.keyboard.press("Escape"); await until(() => n(p, `${P} [data-taruh]`), 0); await close();
  },
  /** From one division to another; a star and a title come back with Urungkan. */
  async pindah() {
    fresh(); kursi(BAR, "acara", true, "Sekretaris"); const { p, close } = await hal(); await p.waitForSelector(orang(BAR)); expect("title and star in words", (await txt(p, orang(BAR))).includes("Koordinator") && (await txt(p, orang(BAR))).includes("Sekretaris"), true); await pilih(p, BAR); expect("not to where they are", await n(p, `${kotak("acara")} [data-taruh]`), 0); await taruh(p, "pdd"); await toast(p, "Bima Anggota ARD pindah ke PDD."); expect("moved", di(BAR), "pdd:false:"); await urung(p); await until(() => di(BAR), "acara:true:Sekretaris"); await close();
  },
  /** One Koordinator; undoing gives the former one back. */
  async bintang() {
    fresh(); kursi(BAR, "acara", true); kursi(CAD, "acara"); const { p, close } = await hal(); const b = (nim) => `${kotak("acara")} li:has(#orang-${nim}) [data-bintang]`; await p.waitForSelector(b(CAD)); expect("said to a screen reader", await p.$eval(b(BAR), (e) => [e.getAttribute("aria-pressed"), e.getAttribute("aria-label")]), ["true", "Lepas Bima Anggota ARD dari koordinator"]); await click(p, b(CAD)); await toast(p, "Citra Anggota ADS jadi koordinator Acara."); expect("the star moved", [di(BAR), di(CAD)], ["acara:false:", "acara:true:"]); await urung(p); await until(() => [di(BAR), di(CAD)], ["acara:true:", "acara:false:"]);
    await until(() => p.$eval(b(BAR), (e) => e.getAttribute("aria-pressed")), "true"); await click(p, b(BAR)); await toast(p, "Bima Anggota ARD bukan koordinator lagi."); expect("no star", di(BAR), "acara:false:"); await close();
  },
  async lepas() {
    fresh(); kursi(BAR, "logistik", true, "Bendahara"); const { p, close } = await hal(); await click(p, `${kotak("logistik")} li:has(#orang-${BAR}) [data-lepas]`); await toast(p, "Bima Anggota ARD dilepas dari Panitia."); expect("gone, back in the list", [di(BAR), await n(p, `${P} .pan-dvpool #orang-${BAR}`)], ["", 1]); expect("the focus is with them", await fokus(p), `orang-${BAR}`); await urung(p); await until(() => di(BAR), "logistik:true:Bendahara"); expect("an empty division says so", await txt(p, `${kotak("pdd")} .small[data-kosong]`), "Belum ada orang."); await close();
  },
  /** The Ketua's chair: offered while it is empty, and moved only by who has that right. */
  async ketua() {
    fresh(); { const { p, close } = await hal(); await p.waitForSelector(orang(BAR)); await pilih(p, BAR); expect("two chairs in Inti", await all(p, `${kotak("inti")} [data-taruh]`), ["Jadikan Ketua", "Jadikan Wakil"]); await taruh(p, "inti", "Jadikan Ketua"); await toast(p, "Bima Anggota ARD jadi Ketua."); await pilih(p, CAD); expect("the chair is taken", await all(p, `${kotak("inti")} [data-taruh]`), ["Jadikan Wakil"]); await taruh(p, "inti"); await toast(p, "Citra Anggota ADS jadi Wakil Ketua."); expect("both sit", [di(BAR), di(CAD)], ["ketua:false:", "wakil:false:"]); await close(); }
    kursi(WAS, "admin"); { const { p, close } = await hal("", {}, "asisten"); await p.waitForSelector(orang(BAR)); expect("a control seat cannot move the Ketua", [await p.$eval(orang(BAR), (e) => e.tagName), await n(p, `${kotak("inti")} li:has(#orang-${BAR}) [data-lepas]`), await n(p, `${kotak("inti")} li:has(#orang-${CAD}) [data-lepas]`)], ["SPAN", 0, 1]); expect("and it says why", await txt(p, `${kotak("inti")} [data-kunci]`), "Kursi Ketua diatur Pencipta atau Admin."); await close(); }
  },
  async cari() {
    fresh(); const { p, close } = await hal(); await p.waitForSelector(orang(BAR)); expect("everybody waits", [await txt(p, `${P} .pan-dvpool .n`), await n(p, `${P} .pan-dvpool li`)], ["20", 20]); await p.fill(`${P} input[type=search]`, "bar"); await until(() => n(p, `${P} .pan-dvpool li`), 1); await p.fill(`${P} input[type=search]`, "zzz"); await until(() => n(p, `${P} .pan-dvpool li`), 0); expect("nobody: said", await txt(p, `${P} .pan-dvpool [data-kosong]`), "Tidak ada yang cocok."); await close();
    sql("insert into rec_committee (edition_id,asisten_nim,division,seated_by) select 1,nim,'pdd','uji' from asisten"); const b = await hal(); await until(() => txt(b.p, `${P} .pan-dvpool [data-kosong]`), "Semua asisten sudah punya kursi."); await b.close();
  },
  /** One's own seat asks first, and the page closes after it. */
  async diriSendiri() {
    fresh(); kursi(WAS, "admin"); const { p, close } = await hal("", {}, "asisten"); const x = `${kotak("admin")} li:has(#orang-${WAS}) [data-lepas]`; await click(p, x); expect("asks", await txt(p, `${D} h2`), "Lepas kursimu sendiri?"); await click(p, `${D} .btn:has-text("Batal")`); expect("still seated", di(WAS), "admin:false:"); await click(p, x); await click(p, `${D} .btn--danger`); await until(() => di(WAS), ""); await until(() => n(p, P), 0, 9000); expect("the panel went on to what is left", (await n(p, ".pan-rel a")) > 0, true); await close();
    fresh(); const a = await hal(); await a.p.waitForSelector(orang(RKO)); await pilih(a.p, RKO); await taruh(a.p, "acara"); await toast(a.p, "Rina Koordinator masuk Acara."); await click(a.p, `${kotak("acara")} [data-lepas]`); await toast(a.p, "Rina Koordinator dilepas dari Panitia."); expect("who keeps the panel anyway is not asked", await n(a.p, D), 0); await a.close();
  },
  /** A colleague moved them in the meantime. */
  async basi() {
    fresh(); kursi(BAR, "acara"); const { p, close } = await hal(); await p.waitForSelector(orang(BAR)); kursi(BAR, "logistik"); await click(p, `${kotak("acara")} li:has(#orang-${BAR}) [data-lepas]`); await toast(p, "Rekanmu baru saja mengubah kursi itu. Lihat lagi, lalu ulangi bila perlu."); expect("theirs stands", di(BAR), "logistik:false:"); await until(() => isi(p, "logistik"), ["Bima Anggota ARD"]); await close();
    const l = await hal(""), admin = await sebagai("admin"); await l.p.waitForSelector(orang(CAD)); await admin("seat", { nim: CAD, division: "pdd", dari: null }); await until(() => isi(l.p, "pdd"), ["Citra Anggota ADS"], 9000); await l.close();
  },
  async hanyaBaca() {
    fresh(); kursi(WAS, "pdd"); kursi(BAR, "acara", true); const { p, close } = await hal("", {}, "asisten"); await p.waitForSelector(orang(BAR)); expect("nothing to press, no list", [await n(p, `${P} .pan-dvpool`), await n(p, `${P} [data-div] button`)], [0, 0]); expect("said", (await txt(p, P)).includes("Kamu hanya bisa melihat kursinya."), true); expect("the star is said", (await txt(p, orang(BAR))).includes("Koordinator"), true); await close();
  },
  async ponsel() {
    fresh(); kursi(BAR, "acara", true, "Penanggung Jawab Acara dan Ruangan"); const { p, close } = await hal("", { w: 390, h: 844 }); await p.waitForSelector(orang(CAD)); expect("no sideways page", await wide(p), 0); expect("the list comes first", await p.evaluate(() => document.querySelector(".pan-dvpool").getBoundingClientRect().top < document.querySelector("[data-div=inti]").getBoundingClientRect().top), true); await pilih(p, CAD); await taruh(p, "pdd"); await toast(p, "Citra Anggota ADS masuk PDD."); const k = await p.$$eval(`${P} button`, (x) => x.filter((e) => e.getClientRects().length).map((e) => Math.round(e.getBoundingClientRect().height)).filter((h) => h < 40)); expect("tap targets", k, []); await close();
  },
  /** Hak Akses: one seat at a time, saved together. */
  async ubah() {
    fresh(); const { p, close } = await hal("hak", {}, "pencipta"); await p.waitForSelector(SW); expect("eight seats, fourteen rights", [await n(p, `${P} .seg button`), await n(p, SW)], [8, 14]); expect("the Ketua first, the default", [await txt(p, `${P} .seg [aria-pressed=true]`), await txt(p, LENCANA), await n(p, SIMPAN)], ["Ketua", "Bawaan", 0]);
    await click(p, `${P} .seg button:has-text("Acara")`); expect("Acara by default", await nyala(p), ["calendar", "candidates", "cuttingPropose", "attendance"]); await click(p, sw("bank")); await until(() => txt(p, LENCANA), "Belum Disimpan"); expect("nothing sent yet", (await hak()).peran.bank.includes("acara"), false); await click(p, SIMPAN); await toast(p, "Hak akses tersimpan."); expect("saved", (await hak()).peran.bank.includes("acara"), true); await until(() => txt(p, LENCANA), "Diubah"); expect("by whom", /PCT/.test(await txt(p, `${P} [data-oleh]`)), true);
    await click(p, sw("bank")); await click(p, sw("bank")); await until(() => txt(p, LENCANA), "Diubah"); expect("there and back is no change", await n(p, SIMPAN), 0); await close();
  },
  /** A right brings what it needs, and takes along what needs it. */
  async ikut() {
    fresh(); const { p, close } = await hal("hak", {}, "pencipta"); await click(p, `${P} .seg button:has-text("PDD")`); await click(p, sw("approve")); expect("reading comes along", await nyala(p), ["candidates", "documents", "approve", "cuttingPropose"]); await click(p, sw("candidates")); expect("and goes with it", await nyala(p), ["cuttingPropose"]); await click(p, `${P} .savebar .btn:has-text("Batalkan")`); expect("back to what stands", [await nyala(p), await n(p, SIMPAN)], [["candidates", "cuttingPropose"], 0]); await close();
  },
  /** Full access asks, and saves at once. */
  async semua() {
    fresh(); kursi(WAS, "pdd"); const { p, close } = await hal("hak", {}, "pencipta"); await click(p, SEMUA); expect("asks", await txt(p, `${D} h2`), "Nyalakan akses penuh untuk semua asisten?"); await click(p, `${D} .btn:has-text("Batal")`); expect("still off", (await hak()).semua, false); await click(p, SEMUA); await click(p, `${D} .btn:has-text("Nyalakan")`); await until(async () => (await hak()).semua, true); await until(() => p.$eval(SEMUA, (e) => e.checked), true); expect("said by the table", (await txt(p, P)).includes("Belum dipakai selama akses penuh menyala."), true); const was = await sebagai("asisten"); expect("an Asisten has it all", (await was("edition")).rights.accept, true); await click(p, SEMUA); await click(p, `${D} .btn:has-text("Matikan")`); await until(async () => (await hak()).semua, false); await close();
  },
  /** Turning it on leaves switches that wait for Simpan alone. */
  async semuaDraf() {
    fresh(); const { p, close } = await hal("hak", {}, "pencipta"); await click(p, `${P} .seg button:has-text("PDD")`); await click(p, sw("bank")); await click(p, SEMUA); await click(p, `${D} .btn:has-text("Nyalakan")`); await until(async () => (await hak()).semua, true); expect("not saved with it, still here", [(await hak()).peran.bank.includes("pdd"), await p.$eval(sw("bank"), (e) => e.checked), await n(p, SIMPAN)], [false, true, 1]); await click(p, SIMPAN); await until(async () => (await hak()).peran.bank.includes("pdd"), true); expect("and it stays on", (await hak()).semua, true); await close();
  },
  /** A colleague changed something else meanwhile: both stand. */
  async dua() {
    fresh(); kursi(WAS, "ketua"); const { p, close } = await hal("hak", {}, "pencipta"); await click(p, `${P} .seg button:has-text("PDD")`); await click(p, sw("bank")); const was = await sebagai("asisten"), c = await was("rights-config"); expect("the Ketua saves", (await was("rights-save", { ...c.config, peran: { ...c.config.peran, kitLoans: [...c.config.peran.kitLoans, "acara"] }, at: c.at })).s, 200); await click(p, SIMPAN); await toast(p, "Hak akses tersimpan."); const h = await hak(); expect("both", [h.peran.bank.includes("pdd"), h.peran.kitLoans.includes("acara")], [true, true]); await close();
  },
  async reset() {
    fresh(); const pct = await sebagai("pencipta"), c = await pct("rights-config"); await pct("rights-save", { semua: true, peran: { ...c.config.peran, bank: [] }, at: c.at }); const { p, close } = await hal("hak", {}, "pencipta"); await until(() => txt(p, LENCANA), "Diubah"); await click(p, `${P} .btn:has-text("Kembalikan ke Bawaan")`); expect("asks", await txt(p, `${D} h2`), "Kembalikan ke bawaan?"); await click(p, `${D} .btn:has-text("Kembalikan")`); await until(() => txt(p, LENCANA), "Bawaan"); const h = await hak(); expect("the default", [h.semua, h.peran.bank], [false, ["ketua", "akademik"]]); expect("nothing left to restore", await n(p, `${P} .btn:has-text("Kembalikan ke Bawaan")`), 0); await close();
  },
  async bukanKetua() {
    fresh(); const { p, close } = await hal("hak"); await p.waitForSelector(SW); expect("read only", [await p.$$eval(SW, (x) => x.every((e) => e.disabled)), await p.$eval(SEMUA, (e) => e.disabled), await n(p, SIMPAN)], [true, true, 0]); expect("said", (await txt(p, P)).includes("Hanya Ketua dan Pencipta yang bisa mengubahnya."), true); await click(p, `${P} .seg button:has-text("PDD")`); expect("still to be read", await nyala(p), ["candidates", "cuttingPropose"]); await close();
  },
  /** Unsaved switches: another tab of the page keeps them, another part asks. */
  async tinggalkan() {
    fresh(); const { p, close } = await hal("hak", {}, "pencipta"); await click(p, sw("seatKetua")); await click(p, "#t-divisi"); await p.waitForSelector(orang(BAR)); await click(p, "#t-hak"); await p.waitForSelector(SW); expect("kept", [await p.$eval(sw("seatKetua"), (e) => e.checked), await n(p, SIMPAN)], [true, 1]); await click(p, ".pan-rel a:has-text('Kalender')"); expect("asks", await txt(p, `${D} h2`), "Perubahan Belum Disimpan"); await click(p, `${D} .btn:has-text("Tetap")`); expect("still here", await n(p, SIMPAN), 1); await close();
  },
  async hakPonsel() {
    fresh(); const { p, close } = await hal("hak", { w: 390, h: 844 }, "pencipta"); await click(p, sw("seatKetua")); expect("no sideways page", await wide(p), 0); const k = await p.$$eval(`${P} button, ${P} label.switch`, (x) => x.filter((e) => e.getClientRects().length).map((e) => [e.innerText.slice(0, 20), Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 40)); expect("tap targets", k, []); await close();
  },
  /** Kode CaAs: letters, a new jurusan, and how many digits. */
  async huruf() {
    fresh(); const { p, close } = await hal("daftar"); await p.waitForSelector(J("te")); expect("three jurusan, nothing to save", [await n(p, `${P} [data-jurusan]`), await n(p, SIMPAN)], [3, 0]); await p.fill(`${J("te")} input[name=huruf]`, "t"); await click(p, SIMPAN); expect("a letter twice", (await all(p, `${P} .fld__error`)).length >= 1, true); expect("nothing sent", (await set("kodeCaas")).jurusan[0].huruf, "E"); await p.fill(`${J("te")} input[name=huruf]`, "l"); expect("capitals", await p.inputValue(`${J("te")} input[name=huruf]`), "L"); expect("no error left", await n(p, `${P} .fld__error`), 0);
    await click(p, `${P} .btn:has-text("Tambah Jurusan")`); await until(() => n(p, `${P} [data-jurusan]`), 4); const baru = `${P} [data-jurusan]:last-child`; await click(p, SIMPAN); expect("an empty row is not sent", (await set("kodeCaas")).jurusan.length, 3); await p.fill(`${baru} input[name=huruf]`, "K"); await p.fill(`${baru} input[name=singkatan]`, "TK"); await p.fill(`${baru} input[name=nama]`, "Teknik Komputer"); await click(p, `${P} [data-kartu=kode] .stepper [aria-label=Tambah]`); expect("said with an example", (await txt(p, `${P} [data-contoh]`)).includes("L000 sampai L999"), true); await click(p, SIMPAN); await toast(p, "Pendaftaran tersimpan.");
    const k = await set("kodeCaas"); expect("saved", [k.digit, k.jurusan.map((j) => `${j.huruf}${j.prodi}`)], [3, ["Lte", "Ttt", "Btb", "Ktk"]]); await until(() => n(p, SIMPAN), 0); expect("what a jurusan is called inside stays", await p.$eval(`${J("tk")} input[name=singkatan]`, (e) => e.readOnly), true); await close();
  },
  /** A jurusan somebody belongs to cannot go; one nobody has can, and Batalkan brings it back. */
  async jurusanDipakai() {
    fresh(); const admin = await sebagai("admin"); await caasBaru(admin, "101012300902", { prodi: "tb" }); const { p, close } = await hal("daftar"); await click(p, `${J("tb")} [data-buang]`); await until(() => n(p, `${P} [data-jurusan]`), 2); await click(p, SIMPAN); await until(async () => (await all(p, `${P} .savebar [role=alert]`)).join(), "Teknik Biomedis masih dipakai 1 CaAs, jadi tidak bisa dihapus."); expect("still there on the server", (await set("kodeCaas")).jurusan.length, 3); await click(p, `${P} .savebar .btn:has-text("Batalkan")`); await until(() => n(p, `${P} [data-jurusan]`), 3); await close();
  },
  async buatKode() {
    fresh(); const admin = await sebagai("admin"); const a = await caasBaru(admin, "101012300902", { prodi: "tb" }); sql(`update rec_candidate set kode=null where nim='101012300902'`); const { p, close } = await hal("daftar"); await until(() => n(p, `${P} [data-tanpa]`), 1); expect("how many are without", await txt(p, `${P} [data-tanpa] p`), "1 CaAs belum punya kode."); await click(p, `${P} [data-tanpa] .btn`); await toast(p, "1 kode dibuat."); expect("made", /^B\d\d$/.test(sql("select kode from rec_candidate where nim='101012300902'")), true); await until(() => n(p, `${P} [data-tanpa]`), 0); await close(); void a;
  },
  /** The links, the batches and the target; a colleague's change to another field stays. */
  async formulir() {
    fresh(); const admin = await sebagai("admin"); const { p, close } = await hal("daftar"); await p.fill(`${P} input[name=formulir]`, "forms.gle/contoh"); await click(p, SIMPAN); expect("not a link", await txt(p, `${P} .fld__error`), "Tulis tautan lengkap yang diawali https://, atau kosongkan."); await p.fill(`${P} input[name=formulir]`, "https://forms.gle/contoh"); await p.fill(`${P} input[name=target]`, "80"); const s = (await admin("settings")).settings.find((x) => x.key === "pendaftaran"); expect("a colleague", (await admin("setting-save", { key: "pendaftaran", value: { ...s.value, sampai: 2027 }, at: s.at })).s, 200);
    await click(p, SIMPAN); await toast(p, "Pendaftaran tersimpan."); const v = await set("pendaftaran"); expect("both stand", [v.formulir, v.target, v.dari, v.sampai], ["https://forms.gle/contoh", 80, 2024, 2027]); await click(p, `${P} [data-angkatan=dari] [aria-label=Tambah]`); await click(p, SIMPAN); await until(async () => (await set("pendaftaran")).dari, 2025); await p.fill(`${P} input[name=target]`, "0"); await click(p, SIMPAN); expect("a target has to be a number", await txt(p, `${P} .fld__error`), "Isi angka 1 sampai 2000."); await close();
  },
  /** The guest page follows the setting; an empty link is no button. */
  async tamu() {
    fresh(); const admin = await sebagai("admin"); const ubah = async (x) => { const s = (await admin("settings")).settings.find((y) => y.key === "pendaftaran"); return admin("setting-save", { key: "pendaftaran", value: { ...s.value, ...x }, at: s.at }); }; await ubah({ formulir: "https://forms.gle/contoh", grupLine: "" }); rig("clock", "2026-11-05T05:00:00.000Z"); sql("update rec_event set starts_on='2026-11-01', ends_on='2026-11-10' where edition_id=1 and gates::text like '%daftar%'"); const buka = () => start("guest", "/recruitment", { wait: ".rk-daftar" });
    { const { p, close } = await buka(); expect("the form, no group", await p.$$eval(".rk-daftar .acts a", (x) => x.map((e) => e.href)), ["https://forms.gle/contoh"]); await close(); } await ubah({ formulir: "", grupLine: "https://line.me/contoh" }); { const { p, close } = await buka(); expect("the group, no form", await p.$$eval(".rk-daftar .acts a", (x) => x.map((e) => e.href)), ["https://line.me/contoh"]); expect("no sentence about a form", (await txt(p, ".rk-daftar")).includes("Google Form"), false); await close(); }
  },
  /** Tambah CaAs offers the batches of the setting, and keeps a batch somebody already has. */
  async angkatan() {
    fresh(); const admin = await sebagai("admin"); await caasBaru(admin, "101012300903", { nama: "Zaki Contoh" }); const s = (await admin("settings")).settings.find((x) => x.key === "pendaftaran"); await admin("setting-save", { key: "pendaftaran", value: { ...s.value, dari: 2026, sampai: 2028 }, at: s.at }); const { p, close } = await start("admin", "/recruitment/panel?bagian=kandidat", { wait: ".pan-kand" }); await click(p, ".pan-kand .btn:has-text('Tambah')"); expect("the batches", (await p.$$eval(`${D} select`, (x) => [...x.at(1).options].map((o) => o.value))), ["", "2026", "2027", "2028"]); await close();
    const b = (await admin("candidates")).candidates.find((c) => c.nim === "101012300903"); expect("an old batch can still be corrected", (await admin("candidate-add", { nim: b.nim, nama: "Zaki Contoh Baru", ubah: true, biodata: { angkatan: 2025, prodi: "te", kelas: "TE-49-02", phone: "081200000000", lineId: "contoh", mkIot: false, praktikumIot: false } })).s, 200);
  },
  /** From when First Meet takes its attendance. */
  async absen() {
    fresh(); const { p, close } = await start("admin", "/recruitment/panel?bagian=firstmeet", { wait: ".pan-hadir" }); const at = "[data-absen]"; await until(() => txt(p, `${at} .small`), "Absensi dibuka 30 menit sebelum First Meet selesai."); await click(p, `${at} .btn`); await click(p, `${D} .stepper [aria-label=Tambah]`); await click(p, `${D} .btn--primary`); await toast(p, "Aturan kehadiran tersimpan."); expect("saved", await set("kehadiran"), { menit: 35 }); await until(() => txt(p, `${at} .small`), "Absensi dibuka 35 menit sebelum First Meet selesai."); await close();
  },
  /** Seen without the right to change it. */
  async daftarBaca() {
    fresh(); kursi(WAS, "pdd"); const { p, close } = await hal("daftar", {}, "asisten"); await p.waitForSelector(J("te")); expect("nothing to press or type", [await n(p, `${P} [data-kartu] button`), await n(p, `${P} input:not([readonly])`)], [0, 0]); expect("the values", await p.$eval(`${J("te")} input[name=huruf]`, (e) => e.value), "E"); await close();
  },
  async daftarPonsel() {
    fresh(); const { p, close } = await hal("daftar", { w: 390, h: 844 }); await p.waitForSelector(J("te")); await p.fill(`${J("te")} input[name=huruf]`, "L"); expect("no sideways page", await wide(p), 0); const k = await p.$$eval(`${P} button, ${P} input`, (x) => x.filter((e) => e.getClientRects().length).map((e) => [e.name || e.innerText.slice(0, 20), Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 38)); expect("tap targets", k, []); await close();
  },
});
