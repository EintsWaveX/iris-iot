// The accepted CaAs on /recruitment: their code, choosing it, and their account (Penerimaan).
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/caas-terima.mjs [scenario ...]
import { click, expect, kue, n, run, sql, start, toast, txt, until, wide } from "./kit.mjs";
import { aktifkan, baris, jan, kunci, mulai, satu, senior, umumkan } from "./terima-kit.mjs";

const K = ".rk-terima", D = "dialog[open]";
const masuk = (c, x = {}) => start("guest", "/recruitment", { ...x, wait: ".rk [role=tab]", before: async (p) => { await p.context().addCookies(kue(c.cookie)); } });
const akhir = async (c) => (await c.ke("me")).akhir;
const pilih = (c, kode) => c.ke("code-choose", { kode });

await run({
  /** Nothing before the envelope is opened, nothing for who was not accepted. */
  async rahasia() {
    const { admin, k } = await mulai(2); expect("before the list is confirmed", await akhir(k[0]), null); await admin("pn-decide", { id: k[1].id, decision: "tolak", reason: "Kuota", dari: "terima" }); await kunci(admin); expect("confirmed, not announced", [await akhir(k[0]), (await pilih(k[0], "ZED")).kode], [null, "usul_ditutup"]);
    jan("06T12:05"); expect("announced, still sealed", [await akhir(k[0]), (await pilih(k[0], "ZED")).kode], [null, "usul_ditutup"]); sql("update rec_stage_result set opened_at='2027-01-06T12:04+07' where stage in ('mengajar','penerimaan')"); expect("opened", (({ wanted, chosen, sampai, aktif }) => [wanted, chosen, sampai, aktif])(await akhir(k[0])), [[], false, "2027-01-13T05:00:00.000Z", false]); expect("not accepted: nothing, and nothing to ask", [await akhir(k[1]), (await pilih(k[1], "ZED")).kode], [null, "usul_ditutup"]);
  },
  /** What may be chosen: a free code, at once; who is first has it. */
  async aturan() {
    const { admin, k } = await mulai(3);
    senior(1, "SNA");
    await admin("pn-wanted", { id: k[0].id, wanted: ["ZED", "SNA", "WAS"] });
    const a = await umumkan(admin);
    const [satuku, duanya] = [(await akhir(k[0])).kode, (await akhir(k[1])).kode];
    expect("what they asked for, and whether they can have it", (await akhir(k[0])).wanted, [{ kode: "ZED", state: "free" }, { kode: "SNA", state: "graduate" }, { kode: "WAS", state: "taken" }]);
    const salah = async (x) => { const r = await pilih(k[0], x); return [r.kode, r.masalah]; };
    expect("what is wrong with it", [await salah("AB"), await salah("A1B"), await salah("WAS"), await salah(duanya)], [["kode_bermasalah", "format"], ["kode_bermasalah", "format"], ["kode_bermasalah", "dipakai"], ["kode_bermasalah", "dipakai"]]);
    expect("theirs as it is", [(await pilih(k[0], satuku)).s, (await akhir(k[0])).chosen], [200, true]);
    expect("and another one after all", [(await pilih(k[0], "zed")).s, (await akhir(k[0])).kode, (await baris(a, k[0])).chosen], [200, "ZED", true]);
    const [x, y] = await Promise.all([pilih(k[1], "ZEE"), pilih(k[2], "ZEE")]);
    expect("two at once: one has it", [[x.s, y.s].sort(), [x, y].find((r) => r.s !== 200).masalah], [[200, 409], "dipakai"]);
    expect("the code they let go is free", (await pilih(k[1], satuku)).s, 200);
    await a("pn-codes", { items: [{ id: k[0].id, code: "ZEG", dari: "ZED" }] });
    expect("the committee has the last word", (({ kode, chosen }) => [kode, chosen])(await akhir(k[0])), ["ZEG", false]);
    await aktifkan(a);
    expect("an account: the code stands", [(await akhir(k[0])).sampai, (await akhir(k[0])).aktif, (await pilih(k[0], "ZEF")).kode], [null, true, "usul_ditutup"]);
  },
  /** The days run out, the setting offers none, or the edition is closed. */
  async tutup() {
    const { admin, k } = await mulai(1); const a = await umumkan(admin), atur = (h) => sql(`insert into pengaturan (kunci,nilai) values ('rec_cfg_penerimaan','{"quota":24,"closeDays":14,"retentionMonths":6,"autoClose":true,"proposeDays":${h}}') on conflict (kunci) do update set nilai=excluded.nilai`); atur(0); expect("not offered", [(await akhir(k[0])).sampai, (await pilih(k[0], "ZED")).kode], [null, "usul_ditutup"]); atur(3); expect("three days", (await akhir(k[0])).sampai, "2027-01-09T05:00:00.000Z"); atur(60); expect("never past the closing", (await akhir(k[0])).sampai, "2027-01-20T05:00:00.000Z");
    await a("pn-close", { confirm: true }); expect("closed", [(await akhir(k[0])).sampai, (await pilih(k[0], "ZED")).kode, !!(await akhir(k[0])).kode], [null, "usul_ditutup", true]);
  },
  /** The page: from the code to the account, live. */
  async halaman() {
    const { admin, k } = await mulai(2); const a = await umumkan(admin); sql(`update rec_acceptance set code='AYC' where candidate_id=${k[0].id}`); const { p, close } = await masuk(k[0]);
    expect("welcome, by name, with the code", [await txt(p, `${K} h2`), await txt(p, `${K} .rk-terima__kode dd`)], ["Selamat datang di IRIS, Ayu", "AYC"]); expect("the account is not claimed to exist", [await n(p, `${K} a[href*="login"]`), (await txt(p, K)).includes("Akun asistenmu dibuat Panitia sesudah ini")], [0, true]);
    await click(p, `${K} button:has-text("Pilih Kode Lain")`); await p.fill(`${D} input`, "was"); expect("large letters", await p.inputValue(`${D} input`), "WAS"); await click(p, `${D} .btn--primary`); await until(() => txt(p, `${D} .fld__error`), "Kode itu sudah dipakai asisten lain."); await p.fill(`${D} input`, "ab"); await click(p, `${D} .btn--primary`); await until(() => txt(p, `${D} .fld__error`), "Kode terdiri dari tiga huruf.");
    await p.fill(`${D} input`, "dka"); await click(p, `${D} .btn--primary`); await toast(p, "Kodemu DKA."); await until(() => txt(p, `${K} .rk-terima__kode dd`), "DKA"); expect("chosen, and still can change", (await txt(p, K)).includes("Kamu memilih DKA. Masih bisa diganti sebelum"), true);
    await a("pn-wanted", { id: k[0].id, wanted: ["AYC", "WAS"] }); await until(() => n(p, `${K} li button`), 2, 15000); expect("one that is taken cannot be pressed", [await p.isDisabled(`${K} li button:has-text("WAS")`), (await txt(p, `${K} li:has-text("WAS")`)).includes("sudah dipakai")], [true, true]); await p.screenshot({ path: "../../.rig/shots/audit/v2-build/caas-pilih-kode.png" }); await click(p, `${K} li button:has-text("AYC")`); await until(() => txt(p, `${K} .rk-terima__kode dd`), "AYC");
    await a("pn-codes", { items: [{ id: k[0].id, code: "AYO", dari: "AYC" }] }); await until(() => txt(p, `${K} .rk-terima__kode dd`), "AYO", 15000); await aktifkan(a); await until(() => n(p, `${K} a.btn--primary`), 1, 15000); expect("an account: sign in, nothing more to ask", [await txt(p, `${K} a.btn--primary`), (await txt(p, K)).includes("Akun asistenmu sudah aktif."), await n(p, `${K} button:has-text("Pilih Kode Lain")`)], ["Masuk sebagai Asisten", true, 0]);
    await click(p, `${K} a.btn--primary`); await p.waitForSelector("#login-nim"); expect("the sign-in page", new URL(p.url()).pathname, "/login"); await close();
  },
  /** Lost connection while sending, and a phone. */
  async ponsel() {
    const { admin, k } = await mulai(1); await umumkan(admin); const { p, close } = await masuk(k[0], { w: 390, h: 844 }); expect("no sideways scroll", await wide(p), 0); await click(p, `${K} button:has-text("Pilih Kode Lain")`); await p.fill(`${D} input`, "DKA"); await p.route("**/code-choose", (r) => r.abort()); await click(p, `${D} .btn--primary`); await until(() => n(p, `${D} .fld__error`), 1); expect("the letters stay", await p.inputValue(`${D} input`), "DKA"); await close(); expect("nothing was chosen", satu(`select coalesce(usul_at::text,'-') from rec_acceptance where candidate_id=${k[0].id}`), "-");
  },
  /** The codes they asked for were refused: the reason, and nothing to press. */
  async ditolak() {
    const { admin, k } = await mulai(1); await admin("pn-wanted", { id: k[0].id, wanted: ["ZED", "ZEE"] }); await admin("pn-refuse", { id: k[0].id, reason: "Mirip kode lain" }); await umumkan(admin); const { p, close } = await masuk(k[0]); expect("said", [(await txt(p, K)).includes("Panitia menolaknya: Mirip kode lain"), await p.isDisabled(`${K} li button:has-text("ZED")`)], [true, true]); await p.screenshot({ path: "../../.rig/shots/audit/v2-build/caas-kode-ditolak.png" }); await close();
  },
});
