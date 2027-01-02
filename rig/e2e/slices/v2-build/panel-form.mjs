// The form of Wawancara (phase 3k C): the questions by group, and the rules, each saved by itself.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/panel-form.mjs [scenario ...]
import { all, click, dlg, expect, n, run, sleep, sql, start, txt, until, wide } from "./kit.mjs";
import { BAR, IV, PARAM, WAS, lembar, malam, nilai, pasang } from "./iv-kit.mjs";

const T = ".pan-tny", A = ".pan-atr", D = "dialog.dlg[open]";
const buka = async (b, role = "admin", x = {}) => { const s = await start(role, `/recruitment/panel?bagian=wawancara&iv=${b}`, x); await until(() => n(s.p, `${b === "aturan" ? A : T} button`).then((a) => a > 3), true, 9000); return s; };
const form = async (admin) => (await admin("settings")).settings.find((x) => x.key === IV).value, taruh = (admin, f) => form(admin).then((v) => admin("setting-save", { key: IV, value: f(v) }));
const bilang = (p, teks) => until(() => p.$$eval(".toast__msg", (x) => x.map((e) => e.innerText).join(" | ")).then((x) => x.includes(teks)), true), galat = (p) => until(() => txt(p, `${D} .fld__error`).then((x) => !!x), true).then(() => txt(p, `${D} .fld__error`));
const kelompok = (p, t) => click(p, `${T} .pan-lwdaf button`, { hasText: t }), soal = (p) => all(p, `${T} .pan-tny__s b`), isi = (p, label, v, i = 0) => p.locator(`${D} .fld`, { hasText: label }).nth(i).locator("input, textarea").first().fill(v), pilih = (p, label, v) => p.locator(`${D} .fld`, { hasText: label }).locator("select").selectOption({ label: v });
/** One rule of the list by its name: opens its dialog. */
const atur = async (p, nama) => { await p.locator(`${A} li`, { has: p.locator("b", { hasText: nama }) }).first().locator("button", { hasText: "Ubah" }).click(); await until(() => n(p, D), 1); }, ringkas = (p, nama) => p.locator(`${A} li`, { has: p.locator("b", { hasText: nama }) }).first().locator(".small").first().innerText();
const plus = (p, i = 0, k = 1) => (async () => { for (let j = 0; j < k; j++) await p.locator(`${D} .stepper`).nth(i).locator('button[aria-label="Tambah"]').click(); })();
/** Three groups with five questions of our own, so nothing here depends on the lab's list. */
const kecil = (v) => ({ ...v, groups: [["satu", "Pembuka uji"], ["dua", "Isi uji"], ["tiga", "Kosong uji"]].map(([key, x]) => ({ key, label: { id: x, en: `${x} en` } })), questions: [["a", "satu", 2, "wajib"], ["b", "satu", 3, "penting"], ["c", "satu", 1.5], ["d", "dua", 50, "lewat"], ["e", "dua", 5, , "fm"]].map(([id, g, m, prio, only]) => ({ id, g, m, p: v.params[id === "d" ? 1 : 0].key, ...(prio && { prio }), t: { id: `Soal uji ${id}`, en: `Test question ${id}` }, h: null, only: only ?? null })) });
const siap = async () => { const m = await malam(1); await taruh(m.admin, kecil); return m; };

await run({
  /** The totals, the groups and one group's questions. */
  async lihat() {
    await siap(); const { p, close } = await buka("template");
    expect("the totals", (await all(p, `${T} .figs dd`)).map((x) => x.replace(/\s/g, "")), ["5", "56,5/90", "1"]); expect("minutes per priority", (await txt(p, T)).includes("Wajib 2, Penting 3, Bisa dilewati 50"), true);
    expect("the groups with their count", (await all(p, `${T} .pan-lwdaf button`)).map((x) => x.replace(/\s+/g, " ")), ["Pembuka uji 3", "Isi uji 2", "Kosong uji 0"]); expect("the first one open", await soal(p), ["Soal uji a", "Soal uji b", "Soal uji c"]);
    await kelompok(p, "Isi uji"); expect("another", [await soal(p), new URL(p.url()).searchParams.get("kelompok"), (await txt(p, `${T} .pan-tny__s:last-child`)).includes("Tidak ikut atau telat First Meet")], [["Soal uji d", "Soal uji e"], "dua", true]); await kelompok(p, "Kosong uji"); expect("an empty one: said", await n(p, `${T} .sv`), 1);
    const turun = p.waitForEvent("download", { timeout: 15000 }); await click(p, `${T} .btn`, { hasText: "Unduh DOCX" }); expect("on paper", (await turun).suggestedFilename(), "template-wawancara.docx"); expect("nothing sideways", await wide(p), 0); await close();
  },
  /** Adding, changing and moving; what is wrong is said; the old ids are never used again. */
  async tulis() {
    const { admin } = await siap(), { p, close } = await buka("template"); await kelompok(p, "Isi uji"); await click(p, `${T} .btn`, { hasText: "Tambah Pertanyaan" }); expect("in the group that is open", await p.locator(`${D} select`).first().evaluate((e) => e.selectedOptions[0].text), "Isi uji");
    await isi(p, "Pertanyaan", "Soal baru"); await dlg(p, "Simpan"); expect("the English one is missing: said", (await galat(p)).includes("kedua bahasa"), true); await isi(p, "Pertanyaan (Inggris)", "New question"); await plus(p, 0, 3); await pilih(p, "Prioritas", "Penting"); await dlg(p, "Simpan");
    expect("added at the end", [await until(() => soal(p).then((x) => x.length), 3), (await soal(p)).at(-1)], [3, "Soal baru"]); let f = await form(admin); const baru = f.questions.find((q) => q.t.id === "Soal baru"); expect("as typed", [baru.g, baru.t.en, baru.prio, baru.h, /^q[a-z0-9]{4,}$/.test(baru.id)], ["dua", "New question", "penting", null, true]);
    await click(p, `${T} .pan-tny__s button.row11`, { hasText: "Soal uji d" }); await isi(p, "Petunjuk", "Tanyakan pelan"); await dlg(p, "Simpan"); expect("a hint in one language only: said", (await galat(p)).includes("Petunjuk"), true); await isi(p, "penguji (Inggris)", "Ask slowly"); await pilih(p, "Kelompok", "Pembuka uji"); await dlg(p, "Simpan");
    await until(() => soal(p).then((x) => x.length), 2); await kelompok(p, "Pembuka uji"); expect("moved to the other group, at its end", (await soal(p)).at(-1), "Soal uji d");
    await p.locator(`${T} .pan-tny__s`, { hasText: "Soal uji c" }).locator('button[aria-label^="Naikkan"]').click(); await until(() => soal(p).then((x) => x[1]), "Soal uji c"); expect("one up", await soal(p), ["Soal uji a", "Soal uji c", "Soal uji b", "Soal uji d"]); expect("the first cannot go higher", await p.locator(`${T} .pan-tny__s`).first().locator('button[aria-label^="Naikkan"]').isDisabled(), true);
    f = await form(admin); expect("kept that way", f.questions.map((q) => q.id === baru.id ? "baru" : q.id), ["a", "c", "b", "d", "e", "baru"]); await close();
  },
  /** Only one question shows the real test scores; one is deleted and brought back. */
  async hapus() {
    const { admin } = await siap(), { p, close } = await buka("template"), ubah = async (t) => { await click(p, `${T} .pan-tny__s button.row11`, { hasText: t }); await until(() => n(p, D), 1); };
    for (const t of ["Soal uji a", "Soal uji b"]) { await ubah(t); await p.locator(`${D} .switch input`).check(); await dlg(p, "Simpan"); await until(() => n(p, D), 0); } expect("one card with the scores", (await form(admin)).questions.filter((q) => q.reveal).map((q) => q.id), ["b"]);
    await ubah("Soal uji b"); await click(p, `${D} .btn`, { hasText: "Hapus Pertanyaan" }); expect("gone", await until(() => soal(p).then((x) => x.join()), "Soal uji a,Soal uji c"), "Soal uji a,Soal uji c"); await click(p, ".toast button", { hasText: "Urungkan" }); expect("back where it was, with its flag", [await until(() => soal(p).then((x) => x.length), 3), await soal(p), (await form(admin)).questions[1]?.reveal], [3, ["Soal uji a", "Soal uji b", "Soal uji c"], true]); await close();
  },
  /** Groups: named, added, moved, and removed only when empty. */
  async kelompok() {
    const { admin } = await siap(), { p, close } = await buka("template"); await click(p, `${T} .btn`, { hasText: "Atur Kelompok" }); const h = p.locator(`${D} button[aria-label^="Hapus"]`); expect("only an empty one can go", [await h.nth(0).isDisabled(), await h.nth(2).isDisabled()], [true, false]);
    await h.nth(2).click(); await click(p, `${D} .btn`, { hasText: "Tambah Kelompok" }); await p.locator(`${D} .pan-dwi li`).last().locator("input").nth(0).fill("Penutup uji"); await dlg(p, "Simpan"); expect("both languages asked for", (await galat(p)).includes("kedua bahasa"), true); await p.locator(`${D} .pan-dwi li`).last().locator("input").nth(1).fill("Closing"); await p.locator(`${D} .pan-dwi li`).nth(1).locator('button[aria-label^="Naikkan"]').click(); await dlg(p, "Simpan");
    expect("in the new order", await until(() => all(p, `${T} .pan-lwdaf b`).then((x) => x.join()), "Isi uji,Pembuka uji,Penutup uji"), "Isi uji,Pembuka uji,Penutup uji"); expect("their questions with them", (await form(admin)).questions.map((q) => q.id), ["d", "e", "a", "b", "c"]); await close();
  },
  /** Two people: on two questions both stay, on one the second is told and nothing is overwritten. */
  async berdua() {
    const { admin } = await siap(), { p, close } = await buka("template"), lain = (id, teks) => taruh(admin, (v) => ({ ...v, questions: v.questions.map((q) => (q.id === id ? { ...q, t: { id: teks, en: teks } } : q)) }));
    await click(p, `${T} .pan-tny__s button.row11`, { hasText: "Soal uji a" }); await isi(p, "Pertanyaan", "Versiku"); await lain("b", "Versi teman b"); await dlg(p, "Simpan"); await until(() => n(p, D), 0); let q = (await form(admin)).questions; expect("both", [q[0].t.id, q[1].t.id], ["Versiku", "Versi teman b"]);
    await click(p, `${T} .pan-tny__s button.row11`, { hasText: "Soal uji c" }); await isi(p, "Pertanyaan", "Versiku c"); await lain("c", "Versi teman c"); await dlg(p, "Simpan"); expect("told", (await galat(p)).includes("orang lain"), true); q = (await form(admin)).questions; expect("theirs stays, mine is still on screen", [q[2].t.id, await p.locator(`${D} textarea`).first().inputValue()], ["Versi teman c", "Versiku c"]); await close();
  },
  /** The rules in one list, and a few of them changed. */
  async aturan() {
    const { admin } = await malam(1), { p, close } = await buka("aturan"); expect("each with what holds now", [await ringkas(p, "Batas keputusan"), await ringkas(p, "Terlambat dan Susulan")].map((x) => /52.*38.*20|10 menit/.test(x)), [true, true]);
    await atur(p, "Batas keputusan"); await plus(p, 0, 3); await dlg(p, "Simpan"); expect("saved, and shown", [await until(() => ringkas(p, "Batas keputusan").then((x) => x.includes("55")), true), (await form(admin)).cut], [true, [55, 38]]);
    await atur(p, "Terlambat dan Susulan"); await plus(p, 0, 5); await dlg(p, "Simpan"); await until(() => n(p, D), 0); await atur(p, "Waktu"); await plus(p, 0, 1); await dlg(p, "Simpan"); await until(() => n(p, D), 0); const f = await form(admin); expect("the others keep theirs", [f.late > 10, f.minutes > 90, f.cut[0], f.questions.length > 5], [true, true, 55, true]);
    await atur(p, "Batas keputusan"); await taruh(admin, (v) => ({ ...v, wide: 33 })); await plus(p, 0, 1); await dlg(p, "Simpan"); expect("the same rule changed by somebody else: told", [(await galat(p)).includes("orang lain"), (await form(admin)).cut[0]], [true, 55]); await click(p, `${D} .btn`, { hasText: "Batal" }); await click(p, "dialog.dlg[open] .btn", { hasText: "Buang" }).catch(() => null); await close();
  },
  /** Parameters: changed, added, moved, removed with their questions kept; red flag follows; the last one stays. */
  async parameter() {
    const { admin, k: [a], slot } = await siap(); await pasang(admin, slot, a, [WAS, BAR]); lembar(a, BAR, PARAM, 4); const T0 = await form(admin); sql(`insert into rec_sheet_shared (candidate_id,stage,form) values (${a.id},'${IV}','${JSON.stringify({ params: T0.params, levels: T0.levels, groups: T0.groups, questions: T0.questions, floor: T0.floor, flag: T0.flag }).replace(/'/g, "''")}')`); const { p, close } = await buka("aturan"), kartu = () => all(p, `${A} .pan-atr__par b`); expect("five, with their share", [(await kartu()).length, (await txt(p, `${A} .pan-atr__par li`)).includes("30%")], [5, true]);
    await p.locator(`${A} .pan-atr__par li`).first().locator("button", { hasText: "Ubah" }).click(); await isi(p, "Nama", "Sikap uji"); await isi(p, "Nama (Inggris)", "Attitude test"); await plus(p, 0, 1); await click(p, `${D} .btn`, { hasText: "Tambah Indikator" }); const b = p.locator(`${D} .pan-dwi li`).last().locator("input"); await b.nth(0).fill("Ramah"); await b.nth(1).fill("Friendly"); await dlg(p, "Simpan"); await until(() => n(p, D), 0);
    let f = await form(admin); expect("changed, the key stays", [f.params[0].key, f.params[0].label.id, f.params[0].ind.at(-1).en, f.params[0].weight > 30], ["attitude", "Sikap uji", "Friendly", true]);
    await click(p, `${A} .btn`, { hasText: "Tambah Parameter" }); await isi(p, "Nama", "Baru uji"); await isi(p, "Nama (Inggris)", "New test"); await dlg(p, "Simpan"); expect("a sixth, its example left empty", [await until(() => kartu().then((x) => x.length), 6), (await kartu()).at(-1)], [6, "Baru uji"]);
    await p.locator(`${A} .pan-atr__par li`).nth(1).locator("button", { hasText: "Ubah" }).click(); await click(p, `${D} .btn`, { hasText: "Hapus Parameter" }); expect("asked first, with what happens to its questions", (await all(p, "dialog[open]")).at(-1).includes("1 pertanyaan"), true); await click(p, "dialog[open] .btn--danger", { hasText: "Hapus" }); await until(() => kartu().then((x) => x.length), 5);
    f = await form(admin); expect("its question counts for the first, the flag loses it", [f.questions.length, f.questions.find((q) => q.id === "d").p, f.flag.keys], [5, "attitude", ["attitude"]]); expect("a sheet scored before still counts", (await nilai(admin, a)).mean, 80); await close();
  },
  /** Red flag, notes, the lists, the video: each reaches the page that shows it. */
  async daftar() {
    const { admin, k: [a], slot } = await malam(1); await pasang(admin, slot, a, [WAS]); const { p, close } = await buka("aturan");
    await atur(p, "Red flag"); await p.locator(`${D} .switch input`).first().uncheck(); await dlg(p, "Simpan"); await until(() => n(p, D), 0); expect("no red flag", (await form(admin)).flag, null);
    await atur(p, "Catatan Khusus"); await click(p, `${D} .btn`, { hasText: "Tambah" }); let b = p.locator(`${D} .pan-dwi`).first().locator("li").last().locator("input"); await b.nth(0).fill("Uji merah"); await b.nth(1).fill("Red test"); await dlg(p, "Simpan"); await until(() => n(p, D), 0); expect("a note of our own", (await form(admin)).tags.red.at(-1).label, { id: "Uji merah", en: "Red test" });
    await atur(p, "Persiapan penguji"); await p.locator(`${D} button[aria-label^="Hapus"]`).first().click(); await dlg(p, "Simpan"); await until(() => n(p, D), 0); await atur(p, "Berita acara"); while (await n(p, `${D} button[aria-label^="Hapus"]`)) await p.locator(`${D} button[aria-label^="Hapus"]`).first().click(); await dlg(p, "Simpan"); await until(() => n(p, D), 0); await atur(p, "Video komitmen"); await p.locator(`${D} .switch input`).uncheck(); await dlg(p, "Simpan"); await until(() => n(p, D), 0);
    const f = await form(admin); expect("kept", [f.siap.length, f.baChips, f.video], [4, [], null]); await close(); const s = await start("asisten", `/recruitment/panel?bagian=wawancara&lembar=${a.id}&langkah=putus`); await until(() => n(s.p, ".pan-lwputus, .pan-lwkol").then((x) => x > 0), true, 9000); expect("the sheet offers no ready lines", await n(s.p, ".pan-lwchip"), 0); await s.close();
  },
  /** Back to the built-in form, an older form that says so, and nobody without the right. */
  async bawaan() {
    const { admin } = await siap(); sql("update pengaturan set nilai=(nilai::jsonb - 'rev' - 'siap' - 'video') where kunci='rec_cfg_wawancara'"); let s = await buka("aturan"); const { p } = s; expect("older than the newest: said; the missing lists are the built-in ones", [await n(p, `${A} .pan-catat`), (await ringkas(p, "Persiapan penguji")).startsWith("5")], [1, true]);
    await click(p, `${A} .btn`, { hasText: "Kembalikan Bawaan" }); expect("asked first", await n(p, "dialog[open]"), 1); await click(p, "dialog[open] .btn--danger", { hasText: "Kembalikan" }); expect("done", [await bilang(p, "bawaan"), await until(() => n(p, `${A} .pan-catat`), 0), (await form(admin)).questions.length > 5], [true, 0, true]); await s.close();
    s = await start("asisten", "/recruitment/panel?bagian=wawancara&iv=aturan"); await sleep(1500); expect("without the right: neither part", [await n(s.p, A), (await all(s.p, ".pan-plot [role=tab]")).filter((x) => /Pertanyaan|Aturan/.test(x))], [0, []]); await s.close();
  },
  /** On a phone. */
  async kecil() {
    await siap(); let s = await buka("template", "admin", { w: 390, h: 844 }); expect("the questions", [await wide(s.p), await soal(s.p).then((x) => x.length)], [0, 3]); await click(s.p, `${T} .pan-tny__s button.row11`, { hasText: "Soal uji a" }); await sleep(400); expect("its dialog", [await wide(s.p), await s.p.locator(D).evaluate((e) => e.scrollWidth - e.clientWidth)], [0, 0]); await s.close(); s = await buka("aturan", "admin", { w: 390, h: 844 }); expect("the rules", await wide(s.p), 0); expect("its tab in sight, also once the count is there", await until(() => s.p.locator(".pan-plot [role=tab][aria-selected=true]").evaluate((e) => e.getBoundingClientRect().right <= e.parentElement.getBoundingClientRect().right + 1), true), true); await s.close();
  },

  /** The sign-in runs out while a dialog is open: what is typed stays. */
  async habis() {
    const { admin } = await siap(), { p, close } = await buka("template", "admin"); await click(p, `${T} .pan-tny__s button.row11`, { hasText: "Soal uji a" }); await until(() => n(p, D), 1); await p.locator(`${D} :is(input:not([type=checkbox]), textarea)`).first().fill("Soal yang sedang diketik"); await p.context().clearCookies(); await admin("setting-save", { key: IV, value: await form(admin) }); await sleep(5000);
    expect("the dialog and its text", [await n(p, `${D} .fld`).then((x) => x > 0), await p.locator(`${D} :is(input, textarea)`).evaluateAll((x) => x.some((e) => e.value === "Soal yang sedang diketik"))], [true, true]); await close();
  },
  /** A colleague's save lands between my read and my write: both stay. */
  async serentak() {
    const { admin } = await siap(), { p, close } = await buka("template"); let sekali = true; await p.route("**/api/recruitment/setting-save**", async (r) => { if (sekali) { sekali = false; await taruh(admin, (v) => ({ ...v, questions: v.questions.map((q) => (q.id === "d" ? { ...q, m: 7 } : q)) })); } await r.continue(); });
    await click(p, `${T} .pan-tny__s button.row11`, { hasText: "Soal uji a" }); await until(() => n(p, D), 1); await plus(p); await click(p, `${D} .btn--primary`); await until(() => n(p, D), 0); const q = (await form(admin)).questions; expect("both", ["a", "d"].map((x) => q.find((y) => y.id === x).m), [2.5, 7]); await close();
  },
});
