/* Signs in to SeeLabs. The NIM and password are sealed here, for a key made for this one page, because Cloudflare can
   read what passes. The other half is bukaLogin in api/_lib/seelabs/gate-crypto.ts. */
const { teks, ...awal } = document.body.dataset;
let kunci = { pub: awal.pub, segel: awal.segel };
const kata = JSON.parse(teks);
const form = document.getElementById("masuk");
const kabar = document.getElementById("kabar");
const tombol = form.querySelector("button");
const label = tombol.textContent;

const dari64 = (s) => Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
const ke64 = (b) =>
    btoa(String.fromCharCode(...new Uint8Array(b)))
        .replaceAll("+", "-")
        .replaceAll("/", "_")
        .replaceAll("=", "");

async function sandikan(isi) {
    const s = crypto.subtle;
    const ec = { name: "ECDH", namedCurve: "P-256" };
    const milikGerbang = dari64(kunci.pub);
    const aku = await s.generateKey(ec, false, ["deriveBits"]);
    const epk = new Uint8Array(await s.exportKey("raw", aku.publicKey));
    const lawan = await s.importKey("raw", milikGerbang, ec, false, []);
    const bersama = await s.deriveBits({ name: "ECDH", public: lawan }, aku.privateKey, 256);
    const rahasia = await s.deriveKey(
        {
            name: "HKDF",
            hash: "SHA-256",
            salt: new Uint8Array([...milikGerbang, ...epk]),
            info: new TextEncoder().encode("iris seelabs login"),
        },
        await s.importKey("raw", bersama, "HKDF", false, ["deriveKey"]),
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt"],
    );
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const teksnya = new TextEncoder().encode(JSON.stringify(isi));
    const tutup = await s.encrypt({ name: "AES-GCM", iv }, rahasia, teksnya);
    return { segel: kunci.segel, epk: ke64(epk), iv: ke64(iv), isi: ke64(tutup) };
}

form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const sandi = document.getElementById("sandi");
    tombol.disabled = true;
    tombol.textContent = kata.tunggu;
    kabar.textContent = "";
    let kode = "galat";
    try {
        const r = await fetch("/_iris/login", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(
                await sandikan({ nim: document.getElementById("nim").value.trim(), sandi: sandi.value }),
            ),
        });
        const j = await r.json();
        if (j.ok) return location.replace(j.ke);
        if (r.status === 401) return location.reload(); // the turn is over
        kode = j.kode;
        if (j.kunci) kunci = j.kunci; // each key works once
    } catch {
        /* no connection */
    }
    kabar.textContent = kata[kode] ?? kata.galat;
    sandi.value = "";
    tombol.disabled = false;
    tombol.textContent = label;
    sandi.focus();
});
