// Phase 2, page 02 Penilaian on the rich rig (rig/rig -i N up --from=rich, or restore rich): the mockup suite
// (v2-mockups/penilaian.mjs) rewritten against /grading with real data. Grows with each task of
// docs/superpowers/plans/2026-12-21-v2-phase2-penilaian.md.
// Run: cd rig/e2e && RIG_INSTANCE=N node slices/v2-build/penilaian.mjs
// The clock must be real time (module 4 opens Wed 2 Dec 18:00): after "rig restore rich", which sets 1 Dec 16:27, run "rig -i N clock reset".
import { open, shot, closeBrowser, BASE } from "../../lib.mjs";
import { clock, sql } from "./kit.mjs";

const failures = [];
const expect = (what, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "ok  " : "FAIL"} ${what}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) failures.push(what);
};
const text = (page, sel) => page.$eval(sel, (e) => e.innerText.replace(/\s+/g, " ").trim()).catch(() => "");

const { page, close } = await open("asisten", { w: 1440, h: 900 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(`${BASE}/grading?modul=3`, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);

// Task 2: the frame
expect("title and eyebrow", await text(page, ".ph"), "Penilaian Semester Ganjil 2026/2027 TP dan nilai praktikum, kapan saja dan dari mana saja. Kelola TP");
expect("tabs (SeeLabs for everyone, Periksa SeeLabs for the full right)", await page.$$eval('.gtabs [role="tab"]', (t) => t.map((x) => x.innerText.replace(/\s+/g, " "))), ["Nilai TP 6", "Histori Praktikum", "SeeLabs"]);

// Task 3: the module picker and the overview
expect(
  "module picker lines and tones",
  await page.$$eval(".modpick button", (bs) => bs.map((b) => [b.querySelector(".small").textContent, b.dataset.tone, b.getAttribute("aria-pressed")])),
  [["Ditutup · Semua dinilai", "ok", "false"], ["Ditutup · Semua dinilai", "ok", "false"], ["Ditutup · 6 milikmu belum dinilai", "warn", "true"], ["Ditutup · Belum ada kiriman", "", "false"]],
);
expect("closed overview: the class in one bar", await page.$eval(".tpov .sbar", (s) => s.getAttribute("aria-label")), "120 Praktikan: 55 dinilai, 56 menunggu dinilai, 9 belum mengumpulkan");
expect("the bar's segments lie in a row", await page.$$eval(".tpov .sbar i", (is) => is.map((i) => Math.round(i.getBoundingClientRect().height))), [14, 14, 14]);
expect("legend", await text(page, ".tpov .legend"), "55 dinilai 56 menunggu dinilai, 6 milikmu 9 belum mengumpulkan 120 Praktikan terdaftar");
// The nine who handed in nothing have stored zeros, and those do not count
expect("hardest question", (await text(page, ".tpov__side p")).slice(0, 60), "Soal paling sulit sejauh ini Nomor 5, rata rata 16,7 dari 20");
await shot(page, "v2-build", "pen-overview", { full: false });

// Task 4: session tiles, the filter bar, the group cards
const texts = (sel) => page.$$eval(sel, (xs) => xs.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
expect("a tile per session, files in of its Praktikan", (await texts(".tiles button")).slice(0, 2), ["Senin · Sesi 1 30 Nov 19/20", "Senin · Sesi 2 30 Nov 18/20"]);
expect("by default: Kelompokku and Perlu Dinilai, with counts", await page.$$eval('.fb [aria-pressed="true"]', (bs) => bs.map((b) => b.innerText.replace(/\s+/g, " "))), ["Kelompokku 2", "Perlu Dinilai 6"]);
expect("only my waiting files show", await page.$$eval(".tpm", (bs) => bs.map((b) => b.dataset.st)), ["perlu", "perlu", "perlu", "perlu", "perlu", "perlu"]);
expect("my card's foot", await text(page, ".tpg__foot"), "Dipegang WAS · kamu Nilai Kelompok Ini");
await page.click(".tiles button:nth-child(2)");
expect("a tile narrows to its session and switches to every group", [await text(page, ".tpsaid"), await text(page, '.fb .seg [aria-pressed="true"]')], ["Hanya Senin · Sesi 2. Tekan lagi petaknya untuk semua sesi.", "Semua Kelompok 30"]);
await page.click('.fb .tpf button:nth-child(1)');
expect("another's group is view only", (await texts(".tpg__foot"))[0], "Dipegang KAD · hanya lihat Lihat");
await page.fill('.fb input[type="search"]', "tidak ada orang ini");
expect("nothing found", await text(page, ".tpbody > .sv"), "Tidak ada yang cocok dengan saringan ini. Tampilkan Semua");
await page.click(".tpbody > .sv button");
expect("Tampilkan Semua clears the search, the status and the session", [await page.inputValue('.fb input[type="search"]'), await text(page, ".tpsaid"), (await texts(".tpsess")).length], ["", "", 6]);
// Task 5: the grader, a full-screen workspace over the page
await page.goto(`${BASE}/grading?modul=3`, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.click(".tpg .tpg__foot .btn--primary");
await page.waitForTimeout(2000);
expect("the grader is a modal workspace that fits the screen", await page.evaluate(() => { const d = document.querySelector("dialog.grader:modal"); return d && [d.getBoundingClientRect().height, d.scrollHeight]; }), [900, 900]);
expect("the group's members along the top, the first picked", (await texts('.gstrip__list [aria-current="true"]'))[0], "QC Qori Contoh 97 Perlu Dinilai");
expect("the score head before scoring", await text(page, ".gscore__head"), "0/6 0 dari 6 soal dinilai Sementara 0 dari 100 Kunci");
await page.click("#so-1 .so__score .seg button:nth-child(3)");
await page.waitForTimeout(1200);
expect("Penuh on question 1 adds 10", await text(page, ".gscore__head"), "1/6 1 dari 6 soal dinilai Sementara 10 dari 100 Kunci");
await page.click("#so-1 .so__score .seg button:nth-child(3)");
await page.waitForTimeout(1200);
expect("pressing it again takes the score back", await text(page, ".gscore__head"), "0/6 0 dari 6 soal dinilai Sementara 0 dari 100 Kunci");
await page.click(".grader__msg");
await page.waitForTimeout(800);
expect("Kirim Pesan opens over the grader", [await page.evaluate(() => [...document.querySelectorAll("dialog:modal")].map((d) => d.className)), await text(page, "dialog.dlg:modal h2")], [["ws-dlg grader", "dlg"], "Pesan untuk Qori Contoh 97"]);
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
await page.click(".grader__hist");
await page.waitForTimeout(1500);
expect("Riwayat shows only this Praktikan's history (v1's per-row Riwayat)", [await text(page, "dialog.dlg:modal .small"), [...new Set((await texts("dialog.dlg:modal .tlog li b")))]], ["Riwayat pengumpulan Qori Contoh 97, dari yang terbaru.", ["Qori Contoh 97"]]);
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
await page.keyboard.press("j");
await page.waitForTimeout(1200);
expect("J moves to the next Praktikan", (await texts('.gstrip__list [aria-current="true"]'))[0], "RC Rafi Contoh 98 Perlu Dinilai");
await page.click(".gstrip__list li:nth-child(3) button");
await page.waitForTimeout(1500);
expect("a TP marked as not handed in hides the file but keeps its scores, as v1 did", [await text(page, ".grader .gbanner"), await page.$eval(".grader__body", (e) => e.hidden), await page.$$eval(".grader .gfile", (f) => f.length), (await texts("#so-1 .so__score .seg button")).length], ["Ditandai tidak mengumpulkan Batalkan Tanda", false, 0, 3]);
await page.keyboard.press("Escape");
await page.waitForTimeout(800);
expect("Esc goes back to the groups", [await page.evaluate(() => !!document.querySelector("dialog.grader")), new URL(page.url()).search], [false, "?modul=3"]);

// Task 6: Siapa Sudah dan Belum, Riwayat Pengumpulan
await page.click('button:has-text("Siapa Sudah dan Belum")');
await page.waitForTimeout(500);
expect("who: Belum and Sudah with counts that match the overview", await texts("dialog.dlg:modal .seg button"), ["Belum 9", "Sudah 111"]);
expect("each one not in, with their session and why", (await texts("dialog.dlg:modal .sp li"))[0], "Hana Contoh 999100000008 · Senin · Sesi 1 Ditandai Tidak Mengumpulkan");
await page.click("dialog.dlg:modal .seg button:nth-child(2)");
expect("the ones in are on the group cards", await text(page, "dialog.dlg:modal .sp"), "111 Praktikan sudah mengumpulkan; daftarnya ada di kartu kelompok dengan saringan Semua.");
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
await page.click('button:has-text("Riwayat Pengumpulan")');
await page.waitForTimeout(1500);
expect("history: newest first", [await text(page, "dialog.dlg:modal h2"), (await texts("dialog.dlg:modal .tlog li"))[0], (await texts("dialog.dlg:modal .tlog li")).length], ["Riwayat Pengumpulan", "Sab, 28 Nov 17:01 Farah Contoh mengunggah", 10]);
await page.keyboard.press("Escape");
await page.waitForTimeout(300);

await page.click(".modpick button:nth-child(1)");
await page.waitForTimeout(1500);
expect("a module graded through says so in one line", await text(page, ".tpov--done p"), "TP Modul 1 sudah dinilai semua. 120 dari 120, terkirim ke tabel nilai tiap sesi.");
expect("the module is in the address", new URL(page.url()).searchParams.get("modul"), "1");
await page.click('.gtabs [role="tab"]:nth-child(2)');
expect("Histori Praktikum's hash", await page.evaluate(() => location.hash), "#histori");

// Task 7: Histori Praktikum
await page.waitForTimeout(1500);
expect("my sessions' tally: sessions, sent, ready, not graded", await texts(".tally b"), ["4", "4", "0", "0"]);
expect("Sesiku and Semua by default", await page.$$eval('.hbar .seg [aria-pressed="true"]', (b) => b.map((x) => x.innerText.trim())), ["Sesiku", "Semua"]);
expect("a sent session of mine offers Ubah atau Lihat", (await texts(".hs .hs__act button"))[0], "Sudah Dinilai: Ubah atau Lihat");
await page.click('.hbar .seg button:has-text("Semua Sesi Lab")');
await page.waitForTimeout(1800);
expect("the lab's tally", await texts(".tally b"), ["15", "72", "0", "3"]);
expect("my lab sessions' action follows my groups, not another's", [...new Set(await texts('.hs[data-mine="true"] .hs__act button'))], ["Sudah Dinilai: Ubah atau Lihat"]);
await page.selectOption(".hbar select", "BAR");
expect("one assistant's sessions", (await texts(".hs")).length, 2);
await page.selectOption(".hbar select", "");
await page.click('.hs[data-mine="false"] .hs__act button');
await page.waitForTimeout(2500);
// the sheet is page 03's v2 table since 2026-12-21 (native dialog; its group rows carry Kirim Nilai)
expect("another's session opens view only, without Kirim Nilai", [(await texts("dialog.dlg--sheet[open] .gbanner"))[0], await page.$$eval("dialog.dlg--sheet[open] .grow__acts .btn--primary", (bs) => bs.filter((b) => b.offsetParent !== null).length)], ["Hanya lihat. Sesi ini dipegang asisten lain; nilainya diubah oleh pemegang kelompok.", 0]);
await page.keyboard.press("Escape");
await page.waitForTimeout(400);

// Task 8: Periksa SeeLabs, for full rights only
expect("an Asisten has SeeLabs, not Periksa SeeLabs", await texts('.gtabs [role="tab"]'), ["Nilai TP", "Histori Praktikum", "SeeLabs"]); // on Modul 1 nothing waits, so no count
const adm = await open("admin", { w: 1440, h: 900 });
adm.page.on("pageerror", (e) => errors.push(e.message));
await adm.page.goto(`${BASE}/grading#seelabs`, { waitUntil: "networkidle" });
await adm.page.waitForTimeout(2000);
expect("the robot card says its state", await text(adm.page, ".robot__head h2"), "Robot SeeLabs Nyala · menunggu kunci");
expect("its figures", await adm.page.$$eval(".figs dt", (d) => d.map((x) => x.textContent)), ["Kunci PC Server", "PC Server", "Jangkauan", "Tugas antre"]);
expect("Cocokkan Nilai before any read", [await text(adm.page, ".cmp .card__head p"), await text(adm.page, ".cmp .legend")], ["Nilai yang terkirim di IRIS dibandingkan dengan yang tersimpan di SeeLabs, dibaca ulang oleh robot. Belum pernah dicek.", "0 kelompok cocok 0 beda 0 gagal dikirim 0 belum ada di SeeLabs"]);
expect("accounts, connected or not", await text(adm.page, "#acc-h + p"), "15 dari 20 terhubung ke SeeLabs.");
await adm.page.click(".sl2 .seg button:nth-child(2)");
expect("Belum lists the 5 not connected", await adm.page.$$eval(".acc li", (l) => l.map((x) => x.dataset.on)), ["0", "0", "0", "0", "0"]);

// Pegang Kelompok Ini: two people press it on the same free group at once
sql("update jadwal set asisten='[]' where hari=3");
const ask = (p, url, body) => p.evaluate(([u, b]) => fetch(u, b && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), [url, body]);
const slot3 = (await ask(page, "/api/tp/kelompok?modul=4")).slot.filter((s) => s.hari === 3), seat = (s) => ({ modul: 4, hari: 3, slot: s.slot, nomor: s.kelompok[0].nomor });
for (const s of slot3) {
  const both = await Promise.all([page, adm.page].map((p) => ask(p, "/api/tp/pegang", seat(s))));
  expect(`slot ${s.slot}: one holds it, the other is told`, both.map((r) => (r.ok ? "ok" : r.kode)).sort(), ["ok", "sudah_dipegang"]);
}

// Ingatkan yang Belum, while Modul 4's window is open: once, also after a reload
clock("10:00", "03");
await adm.page.goto(`${BASE}/grading?modul=4`, { waitUntil: "networkidle" });
const remind = adm.page.getByRole("button", { name: "Ingatkan yang Belum" });
await remind.click();
// The database stamps it with the real time, not the clock of the rig
const said = async () => /^Pengingat terkirim \S+, \d+ \S+ \d{4} · \d\d:\d\d\.$/.test(await text(adm.page, ".tpov .fixline"));
await adm.page.waitForSelector(".tpov .fixline");
expect("the reminder went out, and says when", await said(), true);
await adm.page.reload({ waitUntil: "networkidle" });
await adm.page.waitForSelector(".tpov .fixline");
expect("after a reload it is not offered again", [await remind.count(), await said(), sql("select count(*) from tp_kabar where modul=4 and jenis='ingat'")], [0, true, "1"]);
await adm.close();

expect("no script errors", errors, []);
await close();
await closeBrowser();
console.log(failures.length ? `\n${failures.length} FAIL` : "\nall ok");
process.exit(failures.length ? 1 : 0);
