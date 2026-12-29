/** The page everybody but ZSH sees while Mode Perawatan is on. It stands alone: the site's own files may be changing. */
const aman = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function halamanPerawatan(pesan: string, jalur: string): string {
  const en = /^\/(en|zh)(\/|$)/.test(jalur);
  const judul = en ? "IRIS is being maintained" : "IRIS sedang dirawat";
  const isi = en
    ? "Your work is saved. This page opens again by itself."
    : "Pekerjaanmu aman. Halaman ini terbuka lagi sendiri.";
  return (
    `<!doctype html><html lang="${en ? "en" : "id"}"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="60">` +
    `<title>${judul}</title><style>` +
    `:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-content:center;gap:12px;padding:24px;` +
    `text-align:center;font:18px/1.5 system-ui,sans-serif;background:light-dark(#f4f7fb,#0b1220);color:light-dark(#101c30,#e6edf7)}` +
    `h1{margin:0;font-size:32px;line-height:1.2}p{margin:0;max-width:52ch}` +
    `</style></head><body><h1>${judul}</h1>${pesan ? `<p>${aman(pesan)}</p>` : ""}<p>${isi}</p></body></html>`
  );
}
