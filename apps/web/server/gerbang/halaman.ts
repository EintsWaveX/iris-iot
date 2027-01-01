/** The gate's own pages: the bar around SeeLabs, the sign-in, and the page that says what went wrong. */
import type { Lang } from "../../src/lib/kelas.js";
import { TEKS, type TeksGerbang } from "./teks.js";

const aman = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const rangka = (lang: Lang, judul: string, isi: string, atribut = "", skrip = "") =>
    `<!doctype html><html lang="${TEKS[lang].html}"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1"><title>${aman(judul)}</title>` +
    `<link rel="stylesheet" href="/_iris/gaya.css">${skrip && `<script src="/_iris/${skrip}" defer></script>`}</head>` +
    `<body${atribut}>${isi}</body></html>`;

/** Says nothing about the turn: its script asks, and only the turn's own browser gets an answer. */
export function halamanBilah(lang: Lang): string {
    const t = TEKS[lang];
    const kata: (keyof TeksGerbang)[] = [
        "giliran",
        "sejak",
        "habis",
        "putus",
        "berakhir",
        "berakhirIsi",
        "selesaiIsi",
        "tak_terjangkau",
    ];
    const pakai = Object.fromEntries(kata.map((k) => [k, t[k]]));
    return rangka(
        lang,
        "SeeLabs · IRIS",
        `<header id="bilah"><b>SeeLabs</b><span id="siapa"></span><span id="kabar" role="status"></span>` +
            `<button id="masih" type="button" class="utama" hidden>${t.masih}</button>` +
            `<button id="selesai" type="button" hidden>${t.selesai}</button></header>` +
            `<main id="pesan"><p id="buka">${t.membuka}</p><h1 id="judul" hidden></h1><p id="isi" hidden></p>` +
            `<a id="kembali" class="tombol" href="https://irisiotlab.com/${lang === "id" ? "" : `${lang}/`}grading#seelabs" hidden>${t.kembali}</a></main>` +
            `<iframe id="seelabs" title="SeeLabs" hidden></iframe>`,
        ` class="bilah" data-lang="${lang}" data-teks="${aman(JSON.stringify(pakai))}"`,
        "bilah.js",
    );
}

export function halamanMasuk(lang: Lang, nim: string, kunci: { pub: string; segel: string }): string {
    const t = TEKS[lang];
    const galat = Object.fromEntries(
        (["ditolak", "kedaluwarsa", "terlalu_sering", "tak_terjangkau", "galat", "tunggu"] as const).map((k) => [
            k,
            t[k],
        ]),
    );
    return rangka(
        lang,
        t.masukJudul,
        `<main><h1>${t.masukJudul}</h1><p>${t.masukIsi}</p><form id="masuk">` +
            `<label>${t.nim}<input id="nim" inputmode="numeric" autocomplete="off" required maxlength="200" value="${aman(nim)}"></label>` +
            `<label>${t.sandi}<input id="sandi" type="password" autocomplete="off" required maxlength="200" autofocus></label>` +
            `<p id="kabar" role="alert"></p><button class="utama">${t.masuk}</button></form></main>`,
        ` data-pub="${kunci.pub}" data-segel="${kunci.segel}" data-teks="${aman(JSON.stringify(galat))}"`,
        "masuk.js",
    );
}

export function halamanPesan(lang: Lang, judul: string, isi: string, alamat = ""): string {
    return rangka(
        lang,
        judul,
        `<main><h1>${aman(judul)}</h1><p>${aman(isi)}</p>${alamat && `<p><code>${aman(alamat)}</code></p>`}</main>`,
    );
}
