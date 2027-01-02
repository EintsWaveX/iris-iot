// The panel's Tubes, one examiner's sheet (phase 3k): levels by a tap, each with its meaning, saved by themselves, sent once.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-tblembar.mjs [scenario ...]
import { all, click, dlg, expect, n, run, sleep, sql, start, txt, until, wide } from "./kit.mjs";
import { BAR, orang, papan, presentasi, satu, WAS, ya } from "./tubes-kit.mjs";

const P = ".pan-lw", G = "dialog.dlg[open]", KRIT = ["kreativitas", "flowchart", "kesesuaian", "alat"];
const rapi = (x) => (x ?? "").replace(/\s+/g, " ").trim();
/** Presentasi, WAS and BAR on the first group, a description and a question for it; Asisten WAS on their sheet. */
const mulai = async (hadir = true) => {
  const m = await presentasi(), { admin, g } = m; await ya(admin, "tubes-penguji", { teamId: g[0], nims: [WAS, BAR], dari: [] }); if (hadir) sql("update rec_team_member set hadir='hadir'");
  await ya(admin, "tubes-desk", { teamId: g[0], bagian: "deskripsi", isi: { deskripsi: "Jemuran pintar", usulan: ["Sensor hujan"], request: ["Notifikasi"], qna: ["Tanpa prakiraan"] }, dari: null }); const q = { id: "Encoder menghitung apa?", en: "Encoder menghitung apa?" }; await ya(admin, "tubes-desk", { teamId: g[0], bagian: "tanya", isi: [{ id: "c1", prio: "wajib", text: q, cari: { id: "Panjang tali", en: "Panjang tali" } }], dari: null }); return m;
};
const buka = async (g, x = {}, role = "asisten", q = "") => { const s = await start(role, `/recruitment/panel?bagian=tubes&tb=presentasi&lembar=${g}${q}`, x); await until(() => n(s.p, `${P} > header h2, .pan-kosong`), 1, 9000); await until(() => n(s.p, `.v2 .sv--loading`), 0, 9000); await sleep(300); return s; };
const baris = (p, key) => p.locator(`${P} [data-nilai="${key}"]`), tap = (p, key, v) => baris(p, key).locator(`button[data-v="${v}"]`).click(), dipilih = (p, key) => baris(p, key).locator("button[aria-pressed=true]").allInnerTexts();
const arti = async (p, key) => rapi(await baris(p, key).locator("[data-arti][data-tampil]").innerText().catch(() => ""));
const total = (p, id) => p.locator(`${P} [data-anggota="${id}"] [data-total]`).innerText().then(rapi);
const isi = (g, nim = WAS) => JSON.parse(satu(`select coalesce((select isi::text from rec_team_sheet where team_id=${g} and grader_nim='${nim}'),'{}')`));
const penuh = (ks, p = 65, k = 80) => ({ g: { kreativitas: 90, flowchart: 45, kesesuaian: 80, alat: 80 }, b: 0, m: Object.fromEntries(ks.map((x) => [x.id, { p, k }])) });
const kirimDulu = async (nim, g, x) => { const ke = await orang(nim); await ya(ke, "tubes-lembar-simpan", { team: g, isi: x }); await ya(ke, "tubes-lembar-kirim", { team: g }); };
const status = (p) => p.locator(`${P} [data-simpan]`).innerText().then(rapi);

await run({
  /** From the turn to the sheet, a level per tap, the total as soon as it can be told, and back. */
  async tulis() {
    const { g, k } = await mulai(), { p, close } = await start("asisten", "/recruitment/panel?bagian=tubes", {}); await click(p, `[data-grup="${g[0]}"] button`, { hasText: "Nilai Kelompok" }); await until(() => n(p, `${P} h2`), 1, 9000); expect("the group and the time", [await txt(p, `${P} h2`), /18.30 sampai 18.50|18:30 sampai 18:50/.test(rapi(await txt(p, `${P} header`)))], ["Kelompok 1", true]); expect("a page of its own in the address", new URL(p.url()).searchParams.get("lembar"), String(g[0]));
    expect("nothing chosen", [await n(p, `${P} button[data-v][aria-pressed=true]`), await total(p, k[0].id)], [0, "Belum"]); await tap(p, `p:${k[0].id}`, 65); await tap(p, `k:${k[0].id}`, 80); for (const [i, v] of [90, 45, 80, 80].entries()) await tap(p, `g:${KRIT[i]}`, v); expect("not yet: the Bonus is open", await total(p, k[0].id), "Belum"); await tap(p, "b", 0); expect("their total", await until(() => total(p, k[0].id), "73"), "73"); expect("the group's own", rapi(await p.locator(`${P} [data-sistem]`).innerText()), "73,75");
    await p.locator(`${P} textarea`).fill("Kabelnya rapi."); expect("saved by itself", await until(async () => { const x = isi(g[0]); return [x.b, x.g?.flowchart, x.m?.[k[0].id], x.note]; }, [0, 45, { k: 80, p: 65 }, "Kabelnya rapi."]), [0, 45, { k: 80, p: 65 }, "Kabelnya rapi."]); expect("and said so", await until(async () => /^Tersimpan/.test(await status(p)), true), true);
    await tap(p, "b", 0); expect("the same again takes it back", await until(async () => isi(g[0]).b, null), null); await click(p, `${P} .pan-ivbalik`); expect("back at the turns", await until(() => n(p, `[data-grup="${g[0]}"]`), 1), 1); expect("where it was left", await txt(p, `[data-grup="${g[0]}"] .btn--primary`), "Lanjutkan Penilaian"); await close();
  },
  /** What a level means stands under it: the chosen one, or the one the pointer or the keyboard is on. */
  async rubrik() {
    const { g, k } = await mulai(), { p, close } = await buka(g[0]), key = `p:${k[0].id}`; expect("nothing chosen, nothing said", await arti(p, key), ""); await tap(p, key, 65); await p.mouse.move(5, 5); expect("the chosen one", (await arti(p, key)).startsWith("Memahami gambaran umum"), true); const tinggi = () => baris(p, key).evaluate((e) => Math.round(e.getBoundingClientRect().height)), a = await tinggi(); await baris(p, key).locator('button[data-v="0"]').hover(); expect("another under the pointer", (await arti(p, key)).startsWith("Tidak hadir presentasi"), true); expect("and nothing jumps", await tinggi(), a); await p.mouse.move(5, 5); await baris(p, key).locator('button[data-v="80"]').focus(); expect("and by keyboard", (await arti(p, key)).startsWith("Menguasai alur sistem"), true); expect("read out with each level", await baris(p, key).locator('button[data-v="45"]').evaluate((e) => document.getElementById(e.getAttribute("aria-describedby"))?.textContent.startsWith("Hanya menghafal")), true); await close();
  },
  /** Whoever is away has no Pemahaman; Pengerjaan still counts. */
  async izin() {
    const { g, k, admin } = await mulai(false), { p, close } = await buka(g[0]); const h = p.locator(`${P} [data-anggota="${k[1].id}"]`); await h.locator("button", { hasText: "Izin" }).click(); expect("noted for everybody", await until(async () => (await papan(admin)).teams.find((t) => t.id === g[0]).members.find((x) => x.candidateId === k[1].id).hadir, "izin"), "izin"); expect("nothing to choose for Pemahaman", [await until(() => n(p, `${P} [data-nilai="p:${k[1].id}"] button`), 0), rapi(await baris(p, `p:${k[1].id}`).innerText()).includes("0")], [0, true]); await tap(p, `k:${k[1].id}`, 80); for (const x of KRIT) await tap(p, `g:${x}`, 80); await tap(p, "b", 0); expect("0.3 x 80 + 0.4 x 80", await until(() => total(p, k[1].id), "56"), "56"); expect("whoever nobody noted has no total", await total(p, k[0].id), "Belum"); await close();
  },
  /** The demo's list and the questions, ticked beside the levels. */
  async cek() {
    const { g } = await mulai(), { p, close } = await buka(g[0]), A = `${P} .pan-lmacuan`; expect("from Usulan and Request", await all(p, `${A} [data-cek] li`), ["Sensor hujan", "Notifikasi"]); await p.locator(`${A} [data-cek] input`).first().check(); await p.locator(`${A} [role=tabpanel]:not([hidden]) input`).first().check(); expect("kept", await until(async () => [isi(g[0]).cek, isi(g[0]).tanya?.length], [["Sensor hujan"], 1]), [["Sensor hujan"], 1]); expect("how many of each to ask", /2 dari A.*1 dari B.*2 dari C/.test(rapi(await txt(p, `${A} [data-bank]`))), true);
    await p.locator(`${A} [role=tab]`, { hasText: "Kelompok" }).click(); expect("the group's own questions", rapi(await p.locator(`${A} [role=tabpanel]:not([hidden])`).innerText()).includes("Encoder menghitung apa?"), true); await p.reload(); await until(() => n(p, `${P} h2`), 1, 9000); expect("still ticked", await until(() => p.locator(`${A} [data-cek] input`).first().isChecked(), true), true); await close();
  },
  /** Sending names what is open and goes to the first of it. */
  async kurang() {
    const { g, k } = await mulai(), { p, close } = await buka(g[0]); await tap(p, `p:${k[0].id}`, 65); await click(p, `${P} button`, { hasText: "Kirim Penilaian" }); expect("how many", rapi(await txt(p, `${P} [data-kurang]`)).includes("12 nilai belum diisi"), true); expect("each one marked", await n(p, `${P} [data-nilai][data-kosong]`), 12); expect("at the first of them", await p.evaluate(() => document.activeElement?.closest("[data-nilai]")?.dataset.nilai), `k:${k[0].id}`); await tap(p, `k:${k[0].id}`, 80); expect("one less", await until(() => n(p, `${P} [data-nilai][data-kosong]`), 11), 11); expect("not sent", satu("select count(*) from rec_team_sheet where sent_at is not null"), "0"); await close();
  },
  /** Sent: the other's levels open, a change still counts, and nothing can be emptied. */
  async kirim() {
    const { g, k } = await mulai(), ks = k.slice(0, 4), was = await orang(WAS); await ya(was, "tubes-lembar-simpan", { team: g[0], isi: penuh(ks) }); await kirimDulu(BAR, g[0], { ...penuh(ks), m: { ...penuh(ks).m, [k[0].id]: { p: 90, k: 80 } } }); const { p, close } = await buka(g[0]); expect("the other has sent, no more is told", [rapi(await txt(p, `${P} header`)).includes("BAR sudah mengirim"), await n(p, `${P} [data-lain]`)], [true, 0]);
    await click(p, `${P} button`, { hasText: "Kirim Penilaian" }); expect("sent", await until(() => satu(`select sent_at is not null from rec_team_sheet where grader_nim='${WAS}'`), "t"), "t"); expect("now the other's show, the far one in red", [await until(() => n(p, `${P} [data-lain]`), 13), await all(p, `${P} [data-lain][data-jauh]`)], [13, ["BAR memberi 90, selisih 25"]]); await tap(p, `p:${k[0].id}`, 80); expect("settled by a change", await until(() => n(p, `${P} [data-lain][data-jauh]`), 0), 0); expect("counted and marked", await until(() => satu(`select edited_at is not null from rec_team_sheet where grader_nim='${WAS}'`), "t"), "t"); await tap(p, `p:${k[0].id}`, 80); await sleep(700); expect("a sent level is not emptied", isi(g[0]).m[k[0].id].p, 80);
    sql("insert into rec_stage_sent (edition_id,stage,sent_by) values (1,'tubes','999000000001')"); await p.reload(); await until(() => n(p, `${P} h2`), 1, 9000); expect("with the Cutting: to read", [await until(() => p.locator(`${P} button[data-v]:not([disabled])`).count(), 0), rapi(await txt(p, `${P} [data-terkirim]`)).includes("Cutting")], [0, true]); await close();
  },
  /** No connection: the levels stay, the page says so, and they go out when it is back. */
  async putus() {
    const { g, k } = await mulai(), { p, close } = await buka(g[0]); await p.context().setOffline(true); await tap(p, `p:${k[0].id}`, 65); await tap(p, "b", 25); expect("said", await until(async () => /Belum tersimpan|belum tersimpan/.test(await status(p)), true, 9000), true); expect("still on the screen", await dipilih(p, "b"), ["25"]); await p.context().setOffline(false); expect("sent when it is back", await until(async () => [isi(g[0]).b, isi(g[0]).m?.[k[0].id]?.p], [25, 65], 15000), [25, 65]); await close();
  },
  /** Signed out while scoring: nothing is dropped, and after signing in it goes on. */
  async habis() {
    const { g, k } = await mulai(), { p, close } = await buka(g[0]), kue = await p.context().cookies(); await p.context().clearCookies(); await tap(p, `p:${k[0].id}`, 65); expect("told", await until(async () => (await p.locator("body").innerText()).includes("Kamu sudah keluar"), true, 9000), true); expect("the level stays", await dipilih(p, `p:${k[0].id}`), ["65"]); await p.context().addCookies(kue); expect("and goes out", await until(async () => isi(g[0]).m?.[k[0].id]?.p, 65, 15000), 65); await close();
  },
  /** Signed out while something of Tubes changes elsewhere: the sheet and the level on it stay until they are back. */
  async habisLangsung() {
    const { g, k, admin } = await mulai(), { p, close } = await buka(g[0]), kue = await p.context().cookies(); await sleep(1500); await p.context().clearCookies(); await tap(p, `p:${k[0].id}`, 65); await ya(admin, "tubes-hadir", { teamId: g[1], id: k[4].id, hadir: "hadir", dari: "hadir" }); await ya(admin, "tubes-team-admin", { op: "rename", teamId: g[1], name: "Kelompok Dua" }); await sleep(3000); expect("the level is still there", await dipilih(p, `p:${k[0].id}`), ["65"]);
    await p.context().addCookies(kue); expect("and goes out", await until(async () => isi(g[0]).m?.[k[0].id]?.p, 65, 15000), 65); await close();
  },
  /** Reading: a control seat sees a draft and may empty it; a stranger sees none; a refused change can be let go. */
  async baca() {
    const { g, k } = await mulai(), was = await orang(WAS); await ya(was, "tubes-lembar-simpan", { team: g[0], isi: { b: 50, note: "Cepat." } }); const a = await buka(g[0], {}, "admin", `&oleh=${WAS}`); expect("whose it is, read only", [rapi(await txt(a.p, `${P} header`)).includes("Lembar WAS"), await dipilih(a.p, "b"), await a.p.locator(`${P} button[data-v]:not([disabled])`).count(), await n(a.p, `${P} button:text("Kirim Penilaian")`)], [true, ["50"], 0, 0]); await click(a.p, `${P} button`, { hasText: "Kosongkan Lembar" }); await dlg(a.p, "Kosongkan"); expect("emptied after a question", await until(() => satu("select count(*) from rec_team_sheet"), "0"), "0"); await a.close();
    const b = await buka(g[1]); expect("not their group", rapi(await b.p.locator(".pan-kosong").innerText()).includes("Lembar ini bukan bagianmu"), true); await b.close(); const c = await buka(g[0]); sql(`delete from rec_team_examiner where team_id=${g[0]} and asisten_nim='${WAS}'`); await tap(c.p, `p:${k[0].id}`, 65); expect("refused, and why", await until(async () => rapi(await c.p.locator(`${P} [role=alert]`).innerText().catch(() => "")).includes("bukan lagi penguji"), true), true); await c.close();
  },
  /** On a phone: the levels first, the reference one tab away, nothing sideways. */
  async ponsel() {
    const { g, k } = await mulai(), { p, close } = await buka(g[0], { w: 390, h: 844 }); expect("fits", await wide(p), 0); expect("levels large enough to tap", await baris(p, `p:${k[0].id}`).locator("button").evaluateAll((x) => x.every((e) => e.getBoundingClientRect().height >= 44 && e.getBoundingClientRect().width >= 44)), true); await p.locator(`${P} [role=tab]`, { hasText: "Acuan" }).click(); expect("the reference", await until(() => n(p, `${P} [data-cek] li`), 2), 2); expect("fits as well", await wide(p), 0); await close();
  },
});
