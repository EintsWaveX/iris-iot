/** The page everybody but ZSH sees while Mode Perawatan is on, or in a part of the site that is closed. Its text and styles stand alone, because the site's own files may
 *  be changing; the logo, the letters and the theme choice come from files the guard always lets through, and it reads without them. */
import { readdirSync } from "node:fs";
import { PARTS, whenWords } from "../src/lib/site-state.js";
import type { Putusan } from "./zsh-jaga.js";

export const aman = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const TEKS = {
    id: {
        judul: "IRIS sedang dirawat",
        isi: "Pekerjaanmu aman. Halaman ini terbuka lagi sendiri.",
        cek: "Dicek lagi setiap menit",
        tutup: "sedang ditutup",
        lain: "Bagian lain IRIS tetap jalan.",
        sampai: "Dibuka lagi",
        beranda: "Ke Beranda",
    },
    en: {
        judul: "IRIS is being maintained",
        isi: "Your work is saved. This page opens again by itself.",
        cek: "Checked again every minute",
        tutup: "is closed for now",
        lain: "The rest of IRIS keeps running.",
        sampai: "Opens again",
        beranda: "Go to Home",
    },
};

/** The site's two typefaces, under the names this build gave them. */
export function hurufPerawatan(dist: string): string {
    let ada: string[] = [];
    try {
        ada = readdirSync(`${dist}/_astro`);
    } catch {
        // Without them the page uses the reader's own letters.
    }
    const muka = (nama: string, awal: string) => {
        const f = ada.find((x) => x.startsWith(awal) && x.endsWith(".woff2"));
        return f ? `@font-face{font-family:${nama};src:url(/_astro/${f}) format("woff2");font-display:swap}` : "";
    };
    return muka("Judul", "plus-jakarta-sans-latin-800-") + muka("Isi", "inter-latin-400-normal");
}

const GAYA = `
:root{color-scheme:dark;--bg:#0a0c14;--teks:#eef1f6;--redup:#b0b8c8;--garis:rgba(142,208,255,.16);--halus:rgba(142,208,255,.055);--aksen:#40b0ff;--terang:#8ed0ff}
:root[data-theme=light]{color-scheme:light;--bg:#eef3fa;--teks:#0e1626;--redup:#3d4a63;--garis:rgba(7,91,159,.24);--halus:rgba(7,91,159,.07);--aksen:#0b7fd6;--terang:#075b9f}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:grid;align-items:center;overflow-x:hidden;background:var(--bg);color:var(--teks);font:1.25rem/1.6 Isi,system-ui,sans-serif}
body::before{content:"";position:fixed;inset:0;background:linear-gradient(var(--halus) 1px,transparent 1px) 0 0/100% 32px,linear-gradient(90deg,var(--halus) 1px,transparent 1px) 0 0/32px 100%,linear-gradient(var(--halus) 1px,transparent 1px) 0 0/100% 160px,linear-gradient(90deg,var(--halus) 1px,transparent 1px) 0 0/160px 100%,radial-gradient(50% 60% at 72% 50%,color-mix(in srgb,var(--aksen) 16%,transparent),transparent)}
main{position:relative;width:min(100% - 3rem,1500px);margin:auto;padding:2rem 0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(2rem,6vw,7rem);align-items:center}
h1{margin:0 0 1.4rem;font:800 clamp(2.4rem,4.6vw,5rem)/1.05 Judul,system-ui,sans-serif;letter-spacing:-.025em;text-wrap:balance}
p{margin:0 0 .5rem;max-width:44ch;text-wrap:balance;overflow-wrap:anywhere}
.redup{color:var(--redup)}
a{color:var(--terang)}
.cek{margin-top:2.6rem;max-width:26rem;font-size:1rem}
.cek i{display:block;height:3px;margin-bottom:.7rem;border-radius:2px;background:linear-gradient(var(--aksen),var(--aksen)) 0/0 100% no-repeat var(--garis);animation:isi 60s linear forwards}
.gambar{position:relative;justify-self:center;width:min(100%,620px);aspect-ratio:1}
svg{position:absolute;inset:0;width:100%;height:100%;fill:none;stroke:var(--garis);overflow:visible}
svg .a{stroke:var(--aksen)}
svg g{transform-origin:300px 300px;animation:putar 90s linear infinite}
svg g+g{animation-duration:60s;animation-direction:reverse}
svg g+g+g{animation-duration:24s;animation-direction:normal}
svg circle.t{fill:var(--terang);stroke:none}
img{position:absolute;inset:0;margin:auto;width:50%;height:auto}
@keyframes putar{to{transform:rotate(1turn)}}
@keyframes isi{to{background-size:100% 100%}}
@media(max-width:800px){body{font-size:1.1rem}main{grid-template-columns:minmax(0,1fr);gap:1.5rem}.gambar{order:-1;justify-self:start;width:min(78%,300px)}.cek{margin-top:1.8rem}}
@media(prefers-reduced-motion:reduce){svg g{animation:none}}
`;

const GAMBAR =
    `<svg viewBox="0 0 600 600"><path d="M300 0v600M0 300h600"/><circle cx="300" cy="300" r="176"/>` +
    `<g><circle cx="300" cy="300" r="286" stroke-width="12" stroke-dasharray="1.5 13.475"/><circle cx="300" cy="300" r="268"/></g>` +
    `<g><circle class="a" cx="300" cy="300" r="236" stroke-width="2" stroke-dasharray="150 97.1 40 207.3"/></g>` +
    `<g><circle cx="300" cy="300" r="206" stroke-dasharray="4 8"/><circle class="t" cx="300" cy="94" r="6"/></g></svg>`;

export function halamanTutup(t: NonNullable<Putusan["tolak"]>, jalur: string, huruf = ""): string {
    const bahasa = (/^\/(en)(\/|$)/.exec(jalur)?.[1] ?? "id") as keyof typeof TEKS;
    const k = TEKS[bahasa];
    const judul = t.bagian ? `${PARTS[t.bagian].name[bahasa]} ${k.tutup}` : k.judul;
    const baris = [
        t.pesan && `<p>${aman(t.pesan)}</p>`,
        t.sampai && `<p>${k.sampai} ${whenWords(t.sampai, Date.now(), bahasa)}.</p>`,
        `<p class="redup">${t.bagian ? k.lain : k.isi}</p>`,
        // The quiz is on a host of its own, where "/" is the quiz again.
        t.bagian && t.bagian !== "kuis" && `<p><a href="${bahasa === "en" ? "/en/" : "/"}">${k.beranda}</a></p>`,
    ];
    return (
        `<!doctype html><html lang="${bahasa}"><head><meta charset="utf-8">` +
        `<meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="60">` +
        `<title>${judul}</title><script src="/theme-init.js"></script><style>${huruf}${GAYA}</style></head><body><main>` +
        `<div><h1>${judul}</h1>${baris.filter(Boolean).join("")}` +
        `<div class="cek redup"><i></i>${k.cek}</div></div>` +
        `<div class="gambar" aria-hidden="true">${GAMBAR}<img src="/brand/iris-logo-640.webp" alt="" width="640" height="302"></div>` +
        `</main></body></html>`
    );
}
