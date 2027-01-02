// Every page and tab on small and low screens: what sticks out, is cut off, is covered, or is too tall to reach.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/layar-kecil.mjs <group> [dialog]   (groups: see HALAMAN)
import fs from "node:fs";
import { BASE, closeBrowser, open } from "../../lib.mjs";

const UKURAN = [[1920, 950], [1366, 650], [1280, 560], [1024, 700], [820, 1100], [600, 900], [390, 664], [360, 560], [320, 560], [844, 390]];
const KOTAK = "dialog[open],[role=dialog],[role=alertdialog]";
const DIALOG = [[1366, 560], [390, 600], [844, 390]];
const panel = (...b) => b.map((x) => ["admin", `/recruitment/panel?bagian=${x}`]);
const HALAMAN = {
    praktikum: ["/", "/session", "/preparation", "/grading", "/schedule"].map((x) => ["admin", x]),
    lab: ["/team", "/reports", "/servers", "/account", "/lab-profile", "/tot"].map((x) => ["admin", x]),
    panelA: panel("ringkasan", "kalender", "kandidat", "berkas", "firstmeet", "plotting", "tes"),
    panelB: panel("wawancara", "tubes", "mengajar", "penerimaan", "bank", "panitia"),
    tamu: [...["/", "/login", "/modules", "/modules/1", "/modules/4", "/recruitment", "/recruitment/qr", "/recruitment/hadir", "/recruitment/test", "/privacy", "/terms", "/lab-profile", "/session", "/tidak-ada"].map((x) => ["guest", x])],
    praktikan: [...["/", "/dashboard", "/modules/1", "/modules/2", "/modules/3", "/modules/4", "/account", "/tp"].map((x) => ["praktikan", x]), ["latihanCaas", "/recruitment"], ["latihanCaas", "/recruitment/test"], ["latihanCaas", "/recruitment/hadir"], ["asisten", "/session"], ["asisten", "/"]],
};

/** Runs in the page: the faults of what is on the screen now. */
function ukur(akar) {
    const W = document.documentElement.clientWidth, H = innerHeight, hasil = [];
    const root = akar ? document.querySelector(akar) : document.body;
    if (!root) return hasil;
    const nama = (e) => `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).trim().split(/\s+/).slice(0, 2).join(".")} "${(e.innerText ?? "").trim().replace(/\s+/g, " ").slice(0, 32)}"`;
    const gulir = (e) => { for (let p = e.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowX)) return "scroll"; if (/(hidden|clip)/.test(s.overflowX)) return p.clientWidth >= W - 40 ? null : "cut"; } return null; };
    if (!akar && document.documentElement.scrollWidth > W + 1) hasil.push(`PAGE ${document.documentElement.scrollWidth - W}px wider than the screen`);
    let keluar = 0;
    for (const e of root.querySelectorAll("*")) {
        if (!e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) || e.closest("svg") !== null && e.tagName !== "svg") continue;
        const r = e.getBoundingClientRect(), s = getComputedStyle(e);
        if (r.width < 2 || r.height < 2 || s.clipPath !== "none" && r.width < 3) continue;
        if (e.closest(".sr-only, .sr, [aria-hidden=true], .lewati, .skip")) continue;
        if (r.right > W + 1 && r.left < W + 400 && !gulir(e) && keluar++ < 4) hasil.push(`OUT ${Math.round(r.right - W)}px ${nama(e)}`);
        // Out of its own card: past the edge of the nearest box with a border, with nothing between that scrolls or cuts.
        if (!/(absolute|fixed)/.test(s.position)) for (let k = e.parentElement; k && k !== document.body; k = k.parentElement) {
            const q = getComputedStyle(k);
            if (q.overflowX !== "visible" || /(absolute|fixed)/.test(q.position)) break;
            if (parseFloat(q.borderRightWidth) > 0 && q.borderRightStyle !== "none") { const q2 = k.getBoundingClientRect(), over = Math.max(r.right - q2.right, r.bottom - q2.bottom, q2.left - r.left); if (over > 1) hasil.push(`BURST ${Math.round(over)}px ${nama(e)} out of ${nama(k).split(" ")[0]}`); break; }
        }
        if (e.matches(".badge, [class*=chip], .btn") && e.children.length < 4 && r.height > parseFloat(s.lineHeight || 20) * 1.8 + parseFloat(s.paddingTop) * 2 && r.width < 160) hasil.push(`WRAPPED ${Math.round(r.width)}x${Math.round(r.height)} ${nama(e)}`);
        const teks = [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
        if (teks && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && s.display !== "inline" && !/(auto|scroll)/.test(s.overflowX)) hasil.push(`${s.textOverflow === "ellipsis" ? (e.clientWidth < 48 ? "CUT" : "ELLIPSIS") : "SPILL"} ${e.scrollWidth - e.clientWidth}px ${nama(e)}`);
        if (/(fixed|sticky)/.test(s.position) && r.height > H * 0.4 && r.width > W * 0.5 && !e.closest("[role=dialog]") && r.top < H && r.bottom > 0) hasil.push(`TALL ${s.position} ${Math.round((r.height / H) * 100)}% ${nama(e)}`);
        if (/^(BUTTON|A|INPUT|SELECT)$/.test(e.tagName) && W < 700 && s.display !== "inline" && (r.height < 24 || r.width < 24)) hasil.push(`SMALL ${Math.round(r.width)}x${Math.round(r.height)} ${nama(e)}`);
        if (teks && parseFloat(s.fontSize) < 11 && !e.closest(".textLayer, .pdf, [class*=pdf]")) hasil.push(`TINY ${s.fontSize} ${nama(e)}`);
    }
    // Two things on top of each other: controls and words that share ground without one holding the other.
    const isi = [...root.querySelectorAll("button, a, input, select, textarea, h1, h2, h3, p, b, strong, dt, dd, label, .badge, .small, .mono")].filter((e) => e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) && getComputedStyle(e).display !== "inline" && !e.closest("svg, .sr, .sr-only, [aria-hidden=true], .pan-kal")).slice(0, 700);
    const melayang = (e) => { for (let p = e; p && p !== root; p = p.parentElement) if (/(absolute|fixed|sticky)/.test(getComputedStyle(p).position)) return true; return false; };
    // What is left of it inside the lists and boxes that scroll or cut it
    const tampak = (e) => { const r = e.getBoundingClientRect(), k = { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.overflowX === "visible" && s.overflowY === "visible") continue; const q = p.getBoundingClientRect(); k.left = Math.max(k.left, q.left); k.right = Math.min(k.right, q.right); k.top = Math.max(k.top, q.top); k.bottom = Math.min(k.bottom, q.bottom); } return k; };
    const kotak = isi.filter((e) => !melayang(e)).map((e) => [e, tampak(e)]).filter(([, r]) => r.right - r.left > 3 && r.bottom - r.top > 3);
    let tindih = 0;
    for (let i = 0; i < kotak.length && tindih < 6; i++) for (let j = i + 1; j < Math.min(kotak.length, i + 40); j++) {
        const [a, x] = kotak[i], [b, y] = kotak[j];
        const w = Math.min(x.right, y.right) - Math.max(x.left, y.left), h = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
        if (w > 3 && h > 5 && !a.contains(b) && !b.contains(a)) { hasil.push(`OVERLAP ${Math.round(w)}x${Math.round(h)} ${nama(a)} with ${nama(b)}`); if (++tindih >= 6) break; }
    }
    // The browser's own 3 px border: the dialog stands outside the block that carries the site's styles.
    if (root.tagName === "DIALOG" && getComputedStyle(root).borderTopWidth === "3px") hasil.push("DIALOG without any style");
    // A dialog scrolls by itself, so what is too wide for it only shows here.
    if (akar && root.scrollWidth > root.clientWidth + 1) hasil.push(`DIALOG content ${root.scrollWidth - root.clientWidth}px wider than the dialog`);
    if (akar) { const r = root.getBoundingClientRect(); if (r.bottom > H + 1 || r.top < -1 || r.right > W + 1 || r.left < -1) hasil.push(`DIALOG off screen: top ${Math.round(r.top)} bottom ${Math.round(r.bottom - H)} right ${Math.round(r.right - W)}`); const gul = [...root.querySelectorAll("*")].filter((x) => /(auto|scroll)/.test(getComputedStyle(x).overflowY) && x.clientHeight > 0).map((x) => x.clientHeight); const butuh = [...root.querySelectorAll("*"), root].some((x) => x.scrollHeight > x.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(x).overflowY)); if (butuh && gul.length && Math.max(...gul, root.clientHeight && /(auto|scroll)/.test(getComputedStyle(root).overflowY) ? root.clientHeight : 0) < 120) hasil.push(`DIALOG body only ${Math.max(...gul)}px high`); }
    return [...new Set(hasil)].slice(0, 30);
}

const [grup = "praktikum", mode] = process.argv.slice(2);
const dir = new URL(`../../../../.rig/shots/audit/layar-kecil/${grup}/`, import.meta.url).pathname;
fs.mkdirSync(dir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const temuan = new Map();
const catat = (apa, di) => temuan.set(apa, [...(temuan.get(apa) ?? []), di]);
let foto = 0;
const buka = {};
const aman = (s) => s.replace(/[^a-z0-9]+/gi, "-").slice(0, 60);
for (const [peran, url] of HALAMAN[grup]) {
    buka[peran] ??= await open(peran, { w: 1366, h: 650 });
    const p = buka[peran].page;
    const ke = async () => { await p.setViewportSize({ width: 1366, height: 650 }); await p.goto(BASE + url, { waitUntil: "domcontentloaded" }); await sleep(1100); };
    await ke();
    const periksa = async (label) => {
        for (const [w, h] of UKURAN) {
            await p.setViewportSize({ width: w, height: h });
            await sleep(160);
            for (const x of await p.evaluate(ukur, null)) catat(`${peran} ${url} ${label} | ${x}`, `${w}x${h}`);
            if ([1920, 1366, 390, 844].includes(w)) { await p.screenshot({ path: `${dir}${aman(`${peran}${url}-${label}`)}-${w}.jpg`, type: "jpeg", quality: 70, fullPage: w !== 844 }); foto++; }
        }
        await p.setViewportSize({ width: 1366, height: 650 });
    };
    const tab = async () => p.$$eval("main [role=tab]", (x) => x.filter((e) => e.checkVisibility()).map((e) => e.innerText.trim().split("\n")[0]));
    if (mode !== "dialog") {
        await periksa("");
        const lihat = new Set(await p.$$eval("main [role=tab][aria-selected=true]", (x) => x.map((e) => e.innerText.trim().split("\n")[0])));
        for (let putar = 0; putar < 24; putar++) {
            const t = (await tab()).find((x) => x && !lihat.has(x));
            if (!t) break;
            lihat.add(t);
            await p.locator("main [role=tab]", { hasText: t }).first().click({ timeout: 2500 }).catch(() => {});
            await sleep(700);
            await periksa(t);
        }
    } else {
        // Every button that opens a dialog, a drawer or a menu, on the screens that leave it the least room.
        const tekan = async (label) => {
            const isi = await p.$$eval("main button:not([role=tab]), header button", (x) => x.map((e, i) => [i, (e.getAttribute("aria-label") ?? e.innerText).trim().replace(/\s+/g, " "), e.checkVisibility() && !e.disabled]).filter((e) => e[2] && e[1]));
            const pernah = new Set();
            for (const [i, nm] of isi) {
                const jenis = nm.replace(/\d+/g, "#").split(" ").slice(0, 2).join(" ");
                if (pernah.has(jenis) || pernah.size > 26 || /^Keluar|Tahan/.test(nm)) continue;
                pernah.add(jenis);
                const b = p.locator("main button:not([role=tab]), header button").nth(i);
                await b.click({ timeout: 900 }).catch(() => {});
                await sleep(350);
                const D = await p.$$eval(KOTAK, (x) => x.filter((e) => e.checkVisibility()).length);
                if (D) {
                    await p.evaluate(() => { const x = [...document.querySelectorAll("dialog[open],[role=dialog],[role=alertdialog]")].filter((e) => e.checkVisibility()).at(-1); document.querySelectorAll("[data-ukur]").forEach((e) => e.removeAttribute("data-ukur")); x.setAttribute("data-ukur", ""); });
                    for (const [w, h] of DIALOG) {
                        await p.setViewportSize({ width: w, height: h });
                        await sleep(220);
                        for (const x of await p.evaluate(ukur, "[data-ukur]")) catat(`${peran} ${url} ${label} [${nm.slice(0, 30)}] | ${x}`, `${w}x${h}`);
                        await p.screenshot({ path: `${dir}d-${aman(`${url}-${label}-${nm}`)}-${w}.jpg`, type: "jpeg", quality: 70 });
                        foto++;
                    }
                    await p.setViewportSize({ width: 1366, height: 650 });
                }
                else await p.keyboard.press("Escape"); // an open menu would cover every button after it
                for (let k = 0; k < 3 && (await p.$$eval(`${KOTAK},[role=menu],[role=listbox]`, (x) => x.filter((e) => e.checkVisibility()).length)); k++) { await p.keyboard.press("Escape"); await sleep(200); }
                if (!p.url().startsWith(BASE + url.split("?")[0]) || (await p.$$eval(KOTAK, (x) => x.filter((e) => e.checkVisibility()).length))) { await ke(); if (label) { await p.locator("main [role=tab]", { hasText: label }).first().click({ timeout: 2000 }).catch(() => {}); await sleep(500); } }
            }
        };
        await tekan("");
        const mula = new Set(await p.$$eval("main [role=tab][aria-selected=true]", (x) => x.map((e) => e.innerText.trim().split("\n")[0])));
        for (const t of (await tab()).filter((x) => x && !mula.has(x))) { await ke(); await p.locator("main [role=tab]", { hasText: t }).first().click({ timeout: 2500 }).catch(() => {}); await sleep(700); await tekan(t); }
    }
}
for (const [a, b] of temuan) console.log(`${a}  @ ${[...new Set(b)].join(" ")}`);
console.log(`${grup}: ${temuan.size} findings, ${foto} captures in ${dir}`);
await closeBrowser();
