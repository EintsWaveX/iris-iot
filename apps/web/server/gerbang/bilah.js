/* The bar around SeeLabs: whose turn, how long it still lasts, Selesai. It tells the server that somebody is there, and
   whether a key was pressed or something clicked since the last time; never which key, nor where. */
const kata = JSON.parse(document.body.dataset.teks);
const $ = (id) => document.getElementById(id);
const bingkai = $("seelabs");
const ingat = (ya) => {
    $("bilah").classList.toggle("ingat", ya);
    $("masih").hidden = !ya || tetap;
};

let aktif = true; // opening the page is the first sign
let masuk = false;
let batas = 0; // when the turn ends, on this page's own clock
let ingatMs = 0;
let tetap = false; // the longest a turn can last is near: being there does not move the end
let putus = false;

async function kirim(aksi, isi = {}) {
    const r = await fetch(`/_iris/${aksi}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(isi),
    });
    return { status: r.status, ...(await r.json().catch(() => ({}))) };
}

function akhir(isi, judul = kata.berakhir) {
    masuk = false;
    bingkai.remove();
    ingat(false);
    for (const id of ["buka", "selesai", "siapa", "kabar"]) $(id).hidden = true;
    $("judul").textContent = judul;
    $("isi").textContent = isi;
    $("pesan").hidden = $("judul").hidden = $("isi").hidden = false;
    $("kembali").hidden = window.top !== window; // inside IRIS its own page says the rest
    document.title = "SeeLabs · IRIS";
}

function terima(j) {
    batas = performance.now() + j.sisaMs;
    ingatMs = j.ingatMs;
    tetap = j.tetap;
    const jam = new Date(j.mulai).toLocaleTimeString("en-GB", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
    });
    $("siapa").textContent = `${kata.giliran} ${j.kode} ${kata.sejak} ${jam}`;
}

async function denyut() {
    const tadi = aktif;
    aktif = false;
    try {
        const j = await kirim("denyut", { aktif: tadi });
        putus = false;
        if (!masuk) return;
        if (j.ok) terima(j);
        else if (j.status === 401) akhir(kata.berakhirIsi);
    } catch {
        aktif ||= tadi; // said again once the connection is back
        putus = true;
    }
    gambar();
}

function gambar() {
    if (!masuk) return;
    const sisa = Math.max(0, batas - performance.now());
    const dekat = sisa <= ingatMs;
    const detik = Math.ceil(sisa / 1000);
    const waktu = `${Math.floor(detik / 60)}:${String(detik % 60).padStart(2, "0")}`;
    ingat(dekat);
    $("kabar").textContent = putus ? kata.putus : dekat ? `${kata.habis} ${waktu}` : "";
    document.title = dekat ? `(${waktu}) SeeLabs` : "SeeLabs · IRIS";
    if (sisa === 0 && !putus) void denyut(); // the server decides that it is over
}

/** Called for a real key or click only, not for what SeeLabs' own scripts do. */
function terasa(e) {
    if (!e.isTrusted) return;
    aktif = true;
    if (!$("masih").hidden) void denyut();
}

bingkai.addEventListener("load", () => {
    try {
        for (const apa of ["keydown", "pointerdown", "wheel"])
            bingkai.contentWindow.addEventListener(apa, terasa, { capture: true, passive: true });
    } catch {
        /* a page the browser would not show here */
    }
});
$("masih").addEventListener("click", terasa);
$("selesai").addEventListener("click", async () => {
    $("selesai").disabled = true;
    const j = await kirim("selesai").catch(() => null);
    $("selesai").disabled = false;
    if (!j) putus = true;
    else akhir(j.ok ? kata.selesaiIsi : kata.berakhirIsi);
    gambar();
});
window.addEventListener("pagehide", () => masuk && navigator.sendBeacon("/_iris/tutup"));

const tiket = new URLSearchParams(location.hash.slice(1)).get("t");
if (tiket) history.replaceState(null, "", location.pathname + location.search);
kirim(tiket ? "masuk" : "denyut", tiket ? { tiket, lang: document.body.dataset.lang } : { aktif }).then(
    (j) => {
        if (!j.ok) return akhir(kata.berakhirIsi);
        masuk = true;
        terima(j);
        $("pesan").hidden = true;
        $("selesai").hidden = bingkai.hidden = false;
        bingkai.src = location.pathname === "/_iris/" ? "/" : location.pathname.replace(/^\/+/, "/") + location.search;
        setInterval(gambar, 1000);
        setInterval(denyut, 20_000);
    },
    () => akhir(kata.tak_terjangkau),
);
