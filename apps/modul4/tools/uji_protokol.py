"""
Uji protokol papan skor Perburuan LoRa IRIS.

Menjalankan seluruh perintah baru terhadap server yang sedang hidup, termasuk
yang HARUS ditolak. Sebelum revisi ini tidak ada satu pun perintah /live yang
teruji otomatis, sehingga perubahan skema hanya ketahuan di lapangan.

    python modul4/server.py --token UJICOBA --tetap &
    python modul4/tools/uji_protokol.py --token UJICOBA

(--tetap: tanpa pergantian kode tiap sesi, supaya token uji tetap UJICOBA)

Keluar dengan status bukan-nol bila ada satu saja yang gagal.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import pathlib
import sys
import time
import urllib.request

from websockets.asyncio.client import ClientConnection, connect

MAX_GAGAL_TOKEN = 5      # cermin nilai di server.py
MAX_GAGAL_MASUK = 12
MAX_KUNCI_SALAH = 50     # cermin nilai di server.py

LULUS: list[str] = []
GAGAL: list[str] = []

# Papan ini terbuka di internet: "masuk" dan "halo" dengan NIM butuh kode
# papan dari tautan situs. Uji ini mengambilnya dari /ringkas.json (rute
# agent di PC) dan menyisipkannya sendiri, kecuali sebuah uji sengaja
# mematikannya.
HTTP_DASAR = ["http://127.0.0.1:8080"]
TANPA_KODE = [False]
TANPA_KUNCI = [False]


def kode_sekarang() -> str:
    with urllib.request.urlopen(f"{HTTP_DASAR[0]}/ringkas.json") as resp:
        return json.loads(resp.read())["kode"]


def kunci_grup(gid: int) -> str:
    """Kunci papan satu kelompok; kosong untuk nomor di luar yang dilaporkan."""
    with urllib.request.urlopen(f"{HTTP_DASAR[0]}/ringkas.json") as resp:
        return json.loads(resp.read())["kunci"].get(str(gid), "")


_kirim_asli = ClientConnection.send


async def _kirim_dengan_kode(self, pesan, *args, **kw):
    if isinstance(pesan, str):
        try:
            isi = json.loads(pesan)
        except ValueError:
            isi = None
        if isinstance(isi, dict):
            if (not TANPA_KODE[0] and isi.get("aksi") in ("masuk", "halo")
                    and "nim" in isi and "kode_papan" not in isi):
                isi["kode_papan"] = kode_sekarang()
                pesan = json.dumps(isi)
            # Satu peramban uji: semua soket yang tidak menyebut "dev" sendiri
            # dianggap datang dari perangkat yang sama, seperti dua tab satu
            # ponsel. Uji takeover menyebut "dev" berbeda dengan sengaja.
            if (isi.get("aksi") in ("masuk", "halo") and "nim" in isi
                    and "dev" not in isi):
                isi["dev"] = "UJIPERANGKAT01"
                pesan = json.dumps(isi)
            # Pesan papan (Beacon/Hunter) membawa kunci kelompoknya, seperti
            # sketsa yang sudah diisi HUNT_KEY
            elif (not TANPA_KUNCI[0] and "aksi" not in isi and "grup" in isi
                    and "k" not in isi):
                isi["k"] = kunci_grup(int(isi["grup"]))
                pesan = json.dumps(isi)
    return await _kirim_asli(self, pesan, *args, **kw)


ClientConnection.send = _kirim_dengan_kode


def cek(nama: str, syarat: bool, catatan: str = "") -> None:
    (LULUS if syarat else GAGAL).append(nama)
    tanda = "  ok  " if syarat else " GAGAL"
    print(f"[{tanda}] {nama}{('  -- ' + catatan) if catatan else ''}")


async def balas(ws, aksi: str, timeout: float = 3.0) -> dict | None:
    """Tunggu balasan langsung untuk satu aksi, abaikan bingkai siaran."""
    async def cari():
        async for raw in ws:
            if isinstance(raw, (bytes, bytearray)):
                continue
            msg = json.loads(raw)
            if msg.get("tipe") in ("balas", "halo", "masuk", "galat") and \
               (msg.get("aksi") == aksi
                    or msg.get("tipe") in ("halo", "masuk", "galat")):
                return msg
        return None
    try:
        return await asyncio.wait_for(cari(), timeout)
    except asyncio.TimeoutError:
        return None


async def bingkai(ws, timeout: float = 3.0) -> dict | None:
    """Bingkai siaran berikutnya."""
    async def cari():
        async for raw in ws:
            if isinstance(raw, (bytes, bytearray)):
                continue
            msg = json.loads(raw)
            if msg.get("tipe", "bingkai") == "bingkai":
                return msg
        return None
    try:
        return await asyncio.wait_for(cari(), timeout)
    except asyncio.TimeoutError:
        return None


def jpeg(nbytes: int = 4096) -> bytes:
    """JPEG sintetis: magic bytes yang benar, diisi sampai panjangnya pas."""
    head = bytes.fromhex("ffd8ff") + b"\xe0\x00\x10JFIF\x00"
    return head + bytes((i * 7) % 251 for i in range(nbytes - len(head)))


async def kirim_hunter(url: str, gid: int, rssi: float, seq: int) -> None:
    """Satu paket hunter, supaya kelompok itu punya slot dan jarak."""
    async with connect(url + "/hunter") as ws:
        for i in range(seq):
            await ws.send(json.dumps({
                "grup": gid, "seq": i + 1, "rssi": int(rssi), "halus": rssi,
                "snr": 8.0, "tx": "10:00:00:000", "rx": "10:00:00:012",
            }))
        await asyncio.sleep(0.15)


async def bingkai_sampai(ws, syarat, timeout: float = 3.0) -> dict | None:
    """Bingkai pertama yang memenuhi syarat, atau bingkai terakhir yang dilihat.

    Bingkai siaran yang sudah diserialisasi sebelum sebuah aksi diproses
    bisa saja tiba sesudah balasannya, jadi memeriksa "bingkai berikutnya"
    saja adalah balapan. Ini menunggu sampai keadaan barunya terlihat.
    """
    terakhir = None
    batas = asyncio.get_event_loop().time() + timeout
    while True:
        sisa = batas - asyncio.get_event_loop().time()
        if sisa <= 0:
            return terakhir
        f = await bingkai(ws, timeout=sisa)
        if f is None:
            return terakhir
        terakhir = f
        try:
            if syarat(f):
                return f
        except (KeyError, TypeError, AttributeError):
            pass


async def tunggu_tipe(ws, tipe: str, timeout: float = 2.0) -> dict | None:
    """Pesan langsung pertama bertipe `tipe`, atau None bila tidak datang."""
    async def cari():
        async for raw in ws:
            if isinstance(raw, (bytes, bytearray)):
                continue
            msg = json.loads(raw)
            if msg.get("tipe") == tipe:
                return msg
        return None
    try:
        return await asyncio.wait_for(cari(), timeout)
    except asyncio.TimeoutError:
        return None


def status_http(url: str) -> int:
    try:
        with urllib.request.urlopen(url) as resp:
            return resp.status
    except urllib.error.HTTPError as err:
        return err.code


def ambil_json(url: str):
    with urllib.request.urlopen(url) as resp:
        return resp.status, resp.headers.get("Content-Type", ""), resp.read()


async def uji_permainan(args, T: str) -> None:
    """Peran, sinyal tim, panggilan, sapuan, pengumuman, jejak.

    Dijalankan saat sesi 1 berjalan: kelompok 1 (Ani, Budi) sudah menang,
    kelompok 2 (Cici) masih berburu. Setiap perintah yang harus ditolak
    memakai koneksinya sendiri, supaya penjaga token tidak menutup koneksi
    di tengah daftar dan membuat perintah berikutnya tampak lulus.
    """
    # Dua ponsel kelompok 1, satu ponsel kelompok 2, satu asisten.
    ani = await connect(args.url + "/live")
    budi = await connect(args.url + "/live")
    cici = await connect(args.url + "/live")
    asisten = await connect(args.url + "/live")
    try:
        await ani.send(json.dumps({"aksi": "halo", "nim": "2311102001"}))
        r = await balas(ani, "halo")
        cek("halo membawa nama sendiri", (r or {}).get("nama") == "Ani",
            str((r or {}).get("nama")))
        await budi.send(json.dumps({"aksi": "halo", "nim": "2311102002"}))
        await balas(budi, "halo")
        await cici.send(json.dumps({"aksi": "halo", "nim": "2311102010"}))
        await balas(cici, "halo")
        await asisten.send(json.dumps({"aksi": "halo", "token": T}))
        await balas(asisten, "halo")

        # ---- peran lunak --------------------------------------------------
        await ani.send(json.dumps({"aksi": "tim_peran", "peran": "pemandu"}))
        r = await balas(ani, "tim_peran")
        cek("tim_peran sah diterima", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))

        await budi.send(json.dumps({"aksi": "tim_peran", "peran": "kapten"}))
        r = await balas(budi, "tim_peran")
        cek("tim_peran asing ditolak", r is not None and r.get("ok") is False,
            (r or {}).get("alasan", ""))

        async with connect(args.url + "/live") as tamu:
            await tamu.send(json.dumps({"aksi": "tim_peran", "peran": "operator"}))
            r = await balas(tamu, "tim_peran")
            cek("tamu tak bisa memilih peran",
                r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        f = await bingkai_sampai(asisten, lambda f: f["tim"]["1"]["peran"] == "p-")
        tim1 = ((f or {}).get("tim") or {}).get("1", {})
        cek("bingkai membawa peran per anggota", tim1.get("peran") == "p-",
            json.dumps(tim1))
        cek("bingkai membawa kehadiran per anggota", tim1.get("hadir") == "11",
            json.dumps(tim1))
        cek("bingkai tim tanpa nama maupun NIM",
            "Ani" not in json.dumps(f.get("tim")) and "2311102001" not in json.dumps(f),
            "hanya huruf peran dan kehadiran")

        # ---- sinyal tim ---------------------------------------------------
        await ani.send(json.dumps({"aksi": "ping", "kode": "naik"}))
        r = await balas(ani, "ping")
        cek("ping diterima", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))
        p = await tunggu_tipe(budi, "ping")
        cek("ping sampai ke kelompoknya sendiri",
            p is not None and p.get("grup") == 1 and p.get("kode") == "naik"
            and p.get("dari") == "Ani", json.dumps(p)[:80])
        p = await tunggu_tipe(asisten, "ping")
        cek("ping sampai ke asisten", p is not None and p.get("grup") == 1,
            json.dumps(p)[:60])
        p = await tunggu_tipe(cici, "ping", timeout=1.0)
        cek("ping TIDAK sampai ke kelompok lain", p is None, json.dumps(p)[:60])

        await ani.send(json.dumps({"aksi": "ping", "kode": "tunggu"}))
        r = await balas(ani, "ping")
        cek("ping beruntun dibatasi", r is not None and r.get("ok") is False,
            (r or {}).get("alasan", ""))

        await budi.send(json.dumps({"aksi": "ping", "kode": "halo-semua"}))
        r = await balas(budi, "ping")
        cek("kode ping asing ditolak", r is not None and r.get("ok") is False,
            (r or {}).get("alasan", ""))

        async with connect(args.url + "/live") as tamu:
            await tamu.send(json.dumps({"aksi": "ping", "kode": "naik"}))
            r = await balas(tamu, "ping")
            cek("tamu tak bisa mengirim ping",
                r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        async with connect(args.url + "/live") as baru:
            await baru.send(json.dumps({"aksi": "halo", "nim": "2311102002"}))
            await balas(baru, "halo")
            rw = await tunggu_tipe(baru, "ping_riwayat")
            daftar = (rw or {}).get("daftar", [])
            cek("riwayat ping dikirim sesudah halo",
                len(daftar) == 1 and daftar[0]["kode"] == "naik", json.dumps(daftar)[:70])

        # ---- panggilan ----------------------------------------------------
        await cici.send(json.dumps({"aksi": "panggil_asisten"}))
        r = await balas(cici, "panggil_asisten")
        cek("panggil asisten diterima", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))
        f = await bingkai_sampai(asisten, lambda f: "2" in f["panggil"])
        cek("bingkai menandai kelompok yang memanggil",
            "2" in ((f or {}).get("panggil") or {}), json.dumps((f or {}).get("panggil")))

        async with connect(args.url + "/live") as tamu:
            await tamu.send(json.dumps({"aksi": "panggil_selesai", "grup": 2}))
            r = await balas(tamu, "panggil_selesai")
            cek("tamu tak bisa menutup panggilan",
                r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        await asisten.send(json.dumps({"aksi": "panggil_selesai", "grup": 2}))
        r = await balas(asisten, "panggil_selesai")
        cek("asisten menutup panggilan", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))
        f = await bingkai_sampai(asisten, lambda f: "2" not in f["panggil"])
        cek("panggilan hilang dari bingkai",
            "2" not in ((f or {}).get("panggil") or {}), json.dumps((f or {}).get("panggil")))

        # ---- sapuan -------------------------------------------------------
        for nama, isi in [
            ("sapuan 7 arah ditolak", {"arah": [-70] * 7}),
            ("sapuan di luar rentang ditolak", {"arah": [-70] * 7 + [12]}),
            ("sapuan terlalu sedikit arah ditolak",
             {"arah": [-70, -72, None, None, None, None, None, -80]}),
            ("sapuan bukan angka ditolak", {"arah": ["x"] * 8}),
            ("mode sapuan asing ditolak", {"arah": [-70] * 8, "mode": "gps"}),
        ]:
            await ani.send(json.dumps({"aksi": "sapuan", **isi}))
            r = await balas(ani, "sapuan")
            cek(nama, r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        arah = [-71, -64, -69, -78, -84, -86, -82, -76]
        await ani.send(json.dumps({"aksi": "sapuan", "arah": arah, "mode": "manual"}))
        r = await balas(ani, "sapuan")
        cek("sapuan sah diterima", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))
        f = await bingkai_sampai(asisten, lambda f: "1" in f["sapuan"])
        sw = ((f or {}).get("sapuan") or {}).get("1", {})
        cek("sapuan tersimpan dengan arah terkuat",
            sw.get("terkuat") == 1 and sw.get("oleh") == "Ani", json.dumps(sw)[:80])

        # Papan boleh ditonton tanpa kode, tetapi tanpa nama siapa pun dan tanpa alamat ponsel siapa pun
        def bernama(b) -> bool:
            return any(s.get("oleh") for s in ((b or {}).get("sapuan") or {}).values())
        async with connect(args.url + "/live") as tamu, connect(args.url + "/live") as berkode:
            await berkode.send(json.dumps({"aksi": "halo", "kode_papan": kode_sekarang()}))
            await balas(berkode, "halo")
            lihat = [await bingkai(tamu), await bingkai(tamu)]
            cek("tamu tanpa kode tidak mendapat nama",
                all(b and b["sapuan"].get("1") and not bernama(b)
                    and all("dari" not in e for e in b["peristiwa"]) for b in lihat),
                json.dumps((lihat[-1] or {}).get("sapuan"))[:80])
            cek("tamu tidak mendapat alamat ponsel yang memancar",
                all(b and all("ip" not in g and "ip" not in g["beacon"] for g in b["grup"])
                    for b in lihat), "tanpa ip")
            b = await bingkai_sampai(berkode, bernama)
            cek("yang membawa kode papan tetap melihat siapa yang menyapu", bernama(b),
                "nama depan ada")

        # ---- pengumuman ---------------------------------------------------
        async with connect(args.url + "/live") as tamu:
            await tamu.send(json.dumps({"aksi": "pengumuman", "teks": "halo"}))
            r = await balas(tamu, "pengumuman")
            cek("tamu tak bisa mengumumkan",
                r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        await asisten.send(json.dumps({"aksi": "pengumuman", "teks": "x" * 141}))
        r = await balas(asisten, "pengumuman")
        cek("pengumuman lebih dari 140 karakter ditolak",
            r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        await asisten.send(json.dumps({"aksi": "pengumuman",
                                       "teks": "Sisa 30 menit."}))
        r = await balas(asisten, "pengumuman")
        cek("pengumuman diterima", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))
        f = await bingkai_sampai(cici, lambda f: f["pengumuman"] is not None)
        cek("pengumuman sampai di bingkai",
            ((f or {}).get("pengumuman") or {}).get("teks") == "Sisa 30 menit.",
            json.dumps((f or {}).get("pengumuman")))

        await asisten.send(json.dumps({"aksi": "pengumuman", "teks": ""}))
        await balas(asisten, "pengumuman")
        f = await bingkai_sampai(cici, lambda f: f["pengumuman"] is None)
        cek("pengumuman kosong menghapusnya", (f or {}).get("pengumuman") is None,
            json.dumps((f or {}).get("pengumuman")))

        async with connect(args.url + "/live") as tamu:
            await tamu.send(json.dumps({"aksi": "aba_aba"}))
            r = await balas(tamu, "aba_aba")
            cek("tamu tak bisa memutar hitung mundur",
                r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))
        await asisten.send(json.dumps({"aksi": "aba_aba"}))
        r = await balas(asisten, "aba_aba")
        cek("asisten memutar hitung mundur", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))

        # ---- jari-jari arena dari ruang kendali ----------------------------
        semula = ((await bingkai(asisten)) or {}).get("model", {}).get("arena_m", 300)
        for nama, nilai in [("arena terlalu kecil ditolak", 5),
                            ("arena terlalu besar ditolak", 5000),
                            ("arena bukan angka ditolak", "luas")]:
            await asisten.send(json.dumps({"aksi": "arena", "arena_m": nilai}))
            r = await balas(asisten, "arena")
            cek(nama, r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))
        await asisten.send(json.dumps({"aksi": "arena", "arena_m": 150}))
        r = await balas(asisten, "arena")
        cek("asisten mengubah arena", r is not None and r.get("ok") is True
            and r.get("arena_m") == 150, json.dumps(r)[:80])
        f = await bingkai_sampai(asisten, lambda b: b.get("model", {}).get("arena_m") == 150)
        cek("arena baru sampai di bingkai", f is not None, "model.arena_m")
        await asisten.send(json.dumps({"aksi": "arena", "arena_m": semula}))
        await balas(asisten, "arena")

        # ---- kemajuan dan jejak --------------------------------------------
        f = await bingkai(asisten)
        nilai = [g.get("kemajuan") for g in (f or {}).get("grup", [])]
        cek("kemajuan selalu di antara 0 dan 1",
            bool(nilai) and all(isinstance(k, (int, float)) and 0 <= k <= 1 for k in nilai),
            json.dumps(nilai))
        menang = [g for g in (f or {}).get("grup", []) if g["status"] == "menang"]
        cek("kelompok yang menang berkemajuan 1",
            bool(menang) and all(g["kemajuan"] == 1 for g in menang),
            json.dumps([g["kemajuan"] for g in menang]))

        status, tipe, body = ambil_json(f"{args.http}/jejak.json?k={kode_sekarang()}")
        data = json.loads(body)
        mentah = body.decode("utf-8")
        cek("GET /jejak.json", status == 200 and "json" in tipe
            and isinstance(data.get("grup"), dict) and isinstance(data.get("peristiwa"), list),
            f"{status} {tipe}")
        cek("/jejak.json tanpa NIM",
            "nim" not in mentah.lower() and "2311102001" not in mentah, mentah[:60])
        cuplikan = [s for isi in data["grup"].values() for s in isi["s"]]
        cek("/jejak.json memuat cuplikan", len(cuplikan) > 0, str(len(cuplikan)))
        cek("kemajuan di jejak selalu di antara 0 dan 1",
            all(0 <= s[2] <= 1 for s in cuplikan), str(len(cuplikan)))
        jenis = {e["kind"] for e in data["peristiwa"]}
        cek("/jejak.json memuat peristiwa klaim, tolak, temuan dan sapuan",
            {"klaim", "tolak", "ditemukan", "sapuan"} <= jenis, json.dumps(sorted(jenis)))

        status, _, body = ambil_json(f"{args.http}/jejak.json?grup=2&detik=90&k={kode_sekarang()}")
        satu = json.loads(body)
        cek("/jejak.json?grup=2 hanya kelompok 2",
            list(satu["grup"].keys()) in ([], ["2"]), json.dumps(list(satu["grup"].keys())))

        status, tipe, body = ambil_json(f"{args.http}/jejak.csv?k={kode_sekarang()}")
        cek("GET /jejak.csv", status == 200 and tipe.startswith("text/csv")
            and body.decode("utf-8").startswith("grup,detik,jarak_m,kemajuan,panas"),
            f"{status} {tipe}")

        # ---- ronde baru membersihkan permainan -----------------------------
        await ani.send(json.dumps({"aksi": "panggil_asisten"}))
        await balas(ani, "panggil_asisten")
        await asisten.send(json.dumps({"aksi": "pengumuman", "teks": "tes"}))
        await balas(asisten, "pengumuman")
        await asisten.send(json.dumps({"aksi": "reset"}))
        r = await balas(asisten, "reset")
        f = await bingkai_sampai(asisten, lambda f: f["panggil"] == {} and f["pengumuman"] is None)
        cek("ronde baru membuang panggilan, sapuan dan pengumuman",
            (f or {}).get("panggil") == {} and (f or {}).get("sapuan") == {}
            and (f or {}).get("pengumuman") is None,
            json.dumps({k: (f or {}).get(k) for k in ("panggil", "sapuan", "pengumuman")}))
        _, _, body = ambil_json(f"{args.http}/jejak.json?k={kode_sekarang()}")
        cek("ronde baru membuang jejak", json.loads(body)["grup"] == {},
            body.decode("utf-8")[:60])
        f = await bingkai(asisten)
        cek("peran selamat dari ronde baru dalam sesi yang sama",
            ((f or {}).get("tim") or {}).get("1", {}).get("peran") == "p-",
            json.dumps((f or {}).get("tim")))
    finally:
        for ws in (ani, budi, cici, asisten):
            await ws.close()


async def uji_login(args, T: str) -> None:
    """Satu NIM satu ponsel, keluar sungguhan, tanpa ganti-ganti orang diam-diam.

    Berdiri sendiri: memasang regu dan sesinya sendiri (NIM UJILOGIN*), lalu
    membersihkannya. Setiap soket punya nama sendiri supaya kegagalan mudah
    ditelusuri.
    """
    DEV_A, DEV_B = "UJIPERANGKATAAA", "UJIPERANGKATBBB"

    async def masuk(ws, nim: str, dev: str = DEV_A) -> dict | None:
        await ws.send(json.dumps({"aksi": "masuk", "nim": nim, "dev": dev}))
        return await tunggu_tipe(ws, "masuk")

    async def aksi_balas(ws, aksi: str, **extra) -> dict | None:
        await ws.send(json.dumps({"aksi": aksi, **extra}))
        return await tunggu_tipe(ws, "balas")

    asisten = await connect(args.url + "/live")
    soket = [asisten]
    try:
        await asisten.send(json.dumps({"aksi": "halo", "token": T}))
        await balas(asisten, "halo")

        await asisten.send(json.dumps({"aksi": "jadwal_set", "sesi": 3, "regu": {
            "1": {"nama": "Regu Uji", "aktif": True, "anggota": [
                {"nim": "UJILOGIN01", "nama": "Rina"},
                {"nim": "UJILOGIN02", "nama": "Sam"}]},
            "2": {"nama": "Regu Dua", "aktif": True, "anggota": [
                {"nim": "UJILOGIN03", "nama": "Tono"}]},
        }}))
        r = await balas(asisten, "jadwal_set")
        cek("login: regu uji terpasang", bool(r) and r.get("ok") is True,
            (r or {}).get("alasan", ""))
        await asisten.send(json.dumps({"aksi": "sesi_mulai", "sesi": 3}))
        r = await balas(asisten, "sesi_mulai")
        cek("login: sesi uji berjalan", bool(r) and r.get("ok") is True,
            (r or {}).get("alasan", ""))

        # ---- satu NIM, satu ponsel ----------------------------------------
        rina_a = await connect(args.url + "/live")
        soket.append(rina_a)
        r = await masuk(rina_a, "UJILOGIN01")
        cek("login: masuk pertama diterima", bool(r) and r.get("ok") is True,
            json.dumps(r)[:80])

        rina_b = await connect(args.url + "/live")
        soket.append(rina_b)
        r = await masuk(rina_b, "UJILOGIN01", dev=DEV_B)
        cek("login: NIM yang sedang dipakai ponsel lain ditolak",
            bool(r) and r.get("ok") is False and r.get("kode") == "sedang_dipakai",
            json.dumps(r)[:90])

        tab = await connect(args.url + "/live")
        soket.append(tab)
        r = await masuk(tab, "UJILOGIN01", dev=DEV_A)
        cek("login: tab kedua dari peramban yang sama diterima",
            bool(r) and r.get("ok") is True, json.dumps(r)[:80])

        await rina_b.send(json.dumps({"aksi": "halo", "nim": "UJILOGIN01", "dev": DEV_B}))
        r = await tunggu_tipe(rina_b, "halo")
        cek("login: halo dari ponsel lain tidak merebut NIM",
            bool(r) and r.get("ok") is False and r.get("grup") is None
            and r.get("kode") == "sedang_dipakai", json.dumps(r)[:90])

        # ---- tidak ganti orang diam-diam ----------------------------------
        r = await masuk(rina_a, "UJILOGIN03")
        cek("login: soket yang sudah masuk tidak bisa pindah NIM",
            bool(r) and r.get("ok") is False and r.get("kode") == "sudah_masuk"
            and r.get("grup") == 1, json.dumps(r)[:90])
        await rina_a.send(json.dumps({"aksi": "halo", "nim": "UJILOGIN03", "dev": DEV_A}))
        r = await tunggu_tipe(rina_a, "halo")
        cek("login: halo dengan NIM lain tidak memindahkan kelompok",
            bool(r) and r.get("kode") == "sudah_masuk" and r.get("grup") == 1,
            json.dumps(r)[:90])
        await rina_a.send(json.dumps({"aksi": "halo"}))
        r = await tunggu_tipe(rina_a, "halo")
        cek("login: halo basi tanpa NIM tidak mengeluarkan",
            bool(r) and r.get("grup") == 1, json.dumps(r)[:90])

        # ---- keluar sungguhan ---------------------------------------------
        await rina_a.send(json.dumps({"aksi": "keluar"}))
        r = await tunggu_tipe(rina_a, "keluar")
        cek("login: keluar dijawab", bool(r) and r.get("ok") is True
            and r.get("peran") == "tamu", json.dumps(r)[:80])
        r = await aksi_balas(rina_a, "ping", kode="naik")
        cek("login: sesudah keluar tidak bisa memberi sinyal",
            bool(r) and r.get("ok") is False, (r or {}).get("alasan", ""))
        # tab yang sama masih memegang NIM, jadi ponsel lain belum boleh
        r = await masuk(rina_b, "UJILOGIN01", dev=DEV_B)
        cek("login: NIM masih dipegang tab lain, belum bebas",
            bool(r) and r.get("kode") == "sedang_dipakai", json.dumps(r)[:80])
        await tab.send(json.dumps({"aksi": "keluar"}))
        await tunggu_tipe(tab, "keluar")
        r = await masuk(rina_b, "UJILOGIN01", dev=DEV_B)
        cek("login: sesudah semua keluar NIM bebas untuk ponsel lain",
            bool(r) and r.get("ok") is True, json.dumps(r)[:80])

        # keluar juga melepas peran asisten
        pinjam = await connect(args.url + "/live")
        soket.append(pinjam)
        await pinjam.send(json.dumps({"aksi": "halo", "token": T}))
        r = await tunggu_tipe(pinjam, "halo")
        cek("login: ponsel pinjaman menjadi asisten", (r or {}).get("peran") == "asisten",
            json.dumps(r)[:60])
        await pinjam.send(json.dumps({"aksi": "keluar"}))
        await tunggu_tipe(pinjam, "keluar")
        r = await aksi_balas(pinjam, "arena", arena_m=120)
        cek("login: keluar melepas wewenang asisten",
            bool(r) and r.get("ok") is False, (r or {}).get("alasan", ""))

        # ---- asisten melepas NIM macet ------------------------------------
        async with connect(args.url + "/live") as tamu:
            r = await aksi_balas(tamu, "lepas_nim", nim="UJILOGIN01")
            cek("login: tamu tak bisa melepas NIM",
                bool(r) and r.get("ok") is False, (r or {}).get("alasan", ""))
        r = await aksi_balas(asisten, "lepas_nim", nim="UJILOGIN01")
        cek("login: asisten melepas NIM macet",
            bool(r) and r.get("ok") is True and r.get("jumlah") == 1,
            json.dumps(r)[:80])
        r = await tunggu_tipe(rina_b, "halo")
        cek("login: ponsel yang dilepas diberi tahu",
            bool(r) and r.get("ok") is False and r.get("kode") == "dilepas"
            and r.get("grup") is None, json.dumps(r)[:90])
        r = await aksi_balas(rina_b, "ping", kode="naik")
        cek("login: ponsel yang dilepas tak bisa memberi sinyal",
            bool(r) and r.get("ok") is False, (r or {}).get("alasan", ""))

        # ---- klaim dengan foto yang bukan miliknya ------------------------
        sam = await connect(args.url + "/live")
        soket.append(sam)
        r = await masuk(sam, "UJILOGIN02")
        await sam.send(json.dumps({"aksi": "klaim", "grup": 1,
                                   "foto": "g02-0001-aaaaaaaa.jpg"}))
        r = await tunggu_tipe(sam, "balas")
        cek("login: klaim dengan foto yang tidak dikenal ditolak",
            bool(r) and r.get("ok") is False and "foto" in (r.get("alasan") or ""),
            json.dumps(r)[:90])
        await sam.send(json.dumps({"aksi": "klaim", "grup": 1, "foto": "x" * 5000}))
        r = await tunggu_tipe(sam, "balas")
        cek("login: nama foto terlalu panjang ditolak",
            bool(r) and r.get("ok") is False, json.dumps(r)[:80])

        # ---- daftar berubah di tengah sesi: server yang mengecek ----------
        tono = await connect(args.url + "/live")
        soket.append(tono)
        r = await masuk(tono, "UJILOGIN03")
        cek("login: Tono masuk kelompok 2", bool(r) and r.get("grup") == 2,
            json.dumps(r)[:60])
        r = await masuk(rina_b, "UJILOGIN01", dev=DEV_B)
        cek("login: Rina masuk lagi sesudah dilepas",
            bool(r) and r.get("ok") is True and r.get("grup") == 1, json.dumps(r)[:60])

        await asisten.send(json.dumps({"aksi": "jadwal_set", "sesi": 3, "regu": {
            "1": {"nama": "Regu Uji", "aktif": True, "anggota": [
                {"nim": "UJILOGIN02", "nama": "Sam"}]},
            "2": {"nama": "Regu Dua", "aktif": True, "anggota": [
                {"nim": "UJILOGIN01", "nama": "Rina"}]},
        }}))
        r = await balas(asisten, "jadwal_set")
        cek("login: daftar diubah di tengah sesi", bool(r) and r.get("ok") is True,
            (r or {}).get("alasan", ""))
        r = await tunggu_tipe(rina_b, "halo", timeout=3.0)
        cek("login: Rina yang pindah kelompok diikuti server tanpa halo ulang",
            bool(r) and r.get("ok") is True and r.get("grup") == 2, json.dumps(r)[:80])
        r = await tunggu_tipe(tono, "halo", timeout=3.0)
        cek("login: Tono yang tidak lagi terdaftar dikeluarkan server",
            bool(r) and r.get("ok") is False and r.get("grup") is None
            and r.get("kode") == "tak_terdaftar", json.dumps(r)[:90])
        r = await aksi_balas(tono, "ping", kode="naik")
        cek("login: Tono tak bisa memberi sinyal sesudah dikeluarkan",
            bool(r) and r.get("ok") is False, (r or {}).get("alasan", ""))

        # ---- sesi berakhir: semua keluar ----------------------------------
        await asisten.send(json.dumps({"aksi": "sesi_akhiri"}))
        r = await balas(asisten, "sesi_akhiri")
        r = await tunggu_tipe(sam, "halo", timeout=3.0)
        cek("login: sesi berakhir mengeluarkan anggota tanpa halo ulang",
            bool(r) and r.get("ok") is False and r.get("grup") is None
            and r.get("kode") == "tak_ada_sesi", json.dumps(r)[:90])
        r = await aksi_balas(sam, "sapuan", arah=[-70] * 8)
        cek("login: sesudah sesi berakhir sapuan ditolak",
            bool(r) and r.get("ok") is False, (r or {}).get("alasan", ""))

        # ---- kode masuk tetap saat sesi dijalankan ulang (berganti di akhir) --
        await asisten.send(json.dumps({"aksi": "sesi_mulai", "sesi": 3}))
        await balas(asisten, "sesi_mulai")
        kode1 = kode_sekarang()
        await asyncio.sleep(0.05)
        await asisten.send(json.dumps({"aksi": "sesi_mulai", "sesi": 3}))
        await balas(asisten, "sesi_mulai")
        kode2 = kode_sekarang()
        cek("kode masuk tidak berubah saat sesi yang sama dijalankan ulang",
            bool(kode1) and kode1 == kode2, f"{kode1} -> {kode2}")

        # ---- kunci papan bisa diputar -------------------------------------
        with urllib.request.urlopen(f"{args.http}/ringkas.json") as resp:
            sebelum = json.loads(resp.read())
        async with connect(args.url + "/live") as tamu:
            r = await aksi_balas(tamu, "kunci_baru")
            cek("kunci: tamu tak bisa memutar kunci",
                bool(r) and r.get("ok") is False, (r or {}).get("alasan", ""))
        r = await aksi_balas(asisten, "kunci_baru")
        with urllib.request.urlopen(f"{args.http}/ringkas.json") as resp:
            sesudah = json.loads(resp.read())
        cek("kunci: asisten memutar kunci semua kelompok",
            bool(r) and r.get("ok") is True
            and sesudah["kunci_epoch"] == sebelum["kunci_epoch"] + 1
            and all(sesudah["kunci"][g] != sebelum["kunci"][g] for g in sebelum["kunci"]),
            f"epoch {sebelum['kunci_epoch']} -> {sesudah['kunci_epoch']}")
        cek("kunci: waktu putar tercatat", bool(sesudah.get("kunci_diputar")),
            str(sesudah.get("kunci_diputar")))

        await asisten.send(json.dumps({"aksi": "sesi_akhiri"}))
        await balas(asisten, "sesi_akhiri")
        await asisten.send(json.dumps({"aksi": "jadwal_hapus"}))
        await balas(asisten, "jadwal_hapus")
    finally:
        for ws in soket:
            try:
                await ws.close()
            except Exception:                              # noqa: BLE001
                pass


async def uji_tot(args, T: str) -> None:
    """Mode TOT: 60 peserta bayangan, rehearsal yang diulang, daftar yang berganti.

    Bentuk datanya sama dengan yang dikirim situs saat Mode TOT menyala: enam
    divisi, tiap kelompok sepuluh NIM bayangan (100000..100009, 200000.., dst.)
    bernama "TOT ASO 01". Berdiri sendiri, memasang dan membersihkan sesinya.
    """
    DEV_A, DEV_B = "UJITOTPERANGKATAA", "UJITOTPERANGKATBB"
    DIVISI = ["ASO", "ARD", "ADS", "ADC", "AER", "ARM"]
    tot = {str(i + 1): {"nama": f"Kelompok {i + 1}", "aktif": True,
                        "anggota": [{"nim": f"{i + 1}0000{n}", "nama": f"TOT {d} {n + 1:02d}"}
                                    for n in range(10)]}
           for i, d in enumerate(DIVISI)}
    nyata = {"1": {"nama": "Regu Nyata", "aktif": True,
                   "anggota": [{"nim": "UJINYATA01", "nama": "Mahasiswa Nyata"}]}}

    async def masuk(ws, nim: str, dev: str = DEV_A, **extra) -> dict | None:
        await ws.send(json.dumps({"aksi": "masuk", "nim": nim, "dev": dev, **extra}))
        return await tunggu_tipe(ws, "masuk")

    soket: list = []

    async def buka():
        ws = await connect(args.url + "/live")
        soket.append(ws)
        return ws

    asisten = await buka()
    try:
        await asisten.send(json.dumps({"aksi": "halo", "token": T}))
        await balas(asisten, "halo")

        # Sebelum TOT menyala: mahasiswa nyata sedang main di sesi 3.
        await asisten.send(json.dumps({"aksi": "jadwal_set", "sesi": 3, "regu": nyata}))
        await balas(asisten, "jadwal_set")
        await asisten.send(json.dumps({"aksi": "sesi_mulai", "sesi": 3}))
        await balas(asisten, "sesi_mulai")
        nyata_ws = await buka()
        r = await masuk(nyata_ws, "UJINYATA01", dev=DEV_B)
        cek("tot: mahasiswa nyata masuk sebelum Mode TOT", bool(r) and r.get("ok") is True,
            json.dumps(r)[:80])

        # Mode TOT menyala: daftar hidup diganti peserta bayangan.
        await asisten.send(json.dumps({"aksi": "jadwal_set", "sesi": 3, "regu": tot}))
        r = await balas(asisten, "jadwal_set")
        cek("tot: 60 peserta bayangan diterima sebagai daftar", bool(r) and r.get("ok") is True,
            (r or {}).get("alasan", ""))
        r = await tunggu_tipe(nyata_ws, "halo", timeout=3.0)
        cek("tot: mahasiswa nyata dikeluarkan saat daftar berganti ke bayangan",
            bool(r) and r.get("ok") is False and r.get("grup") is None
            and r.get("kode") == "tak_terdaftar", json.dumps(r)[:90])
        r = await masuk(nyata_ws, "UJINYATA01", dev=DEV_B)
        cek("tot: mahasiswa nyata tidak bisa masuk selama TOT",
            bool(r) and r.get("ok") is False and r.get("kode") == "tak_terdaftar",
            json.dumps(r)[:80])

        # Peserta bayangan dari setiap divisi bisa masuk ke kelompoknya.
        benar = True
        catatan = ""
        for i, d in enumerate(DIVISI):
            ws = await buka()
            r = await masuk(ws, f"{i + 1}00003", dev=f"UJITOTDEV{i:04d}XX")
            if not (r and r.get("ok") is True and r.get("grup") == i + 1
                    and r.get("nama") == f"TOT {d} 04"):
                benar, catatan = False, json.dumps(r)[:90]
                break
        cek("tot: satu peserta tiap divisi masuk ke kelompok dan nama yang benar", benar, catatan)

        # Dua trainer memilih bayangan yang sama di dua ponsel.
        pertama = await buka()
        r = await masuk(pertama, "100000", dev=DEV_A)
        cek("tot: bayangan pertama masuk", bool(r) and r.get("ok") is True, json.dumps(r)[:80])
        kedua = await buka()
        r = await masuk(kedua, "100000", dev=DEV_B)
        cek("tot: bayangan yang sama di ponsel kedua ditolak dengan alasan jelas",
            bool(r) and r.get("ok") is False and r.get("kode") == "sedang_dipakai",
            json.dumps(r)[:80])
        r = await masuk(kedua, "100001", dev=DEV_B)
        cek("tot: ponsel kedua cukup memilih bayangan lain",
            bool(r) and r.get("ok") is True and r.get("grup") == 1, json.dumps(r)[:80])

        # Rehearsal diulang: kode papan hanya berganti saat sesi BERAKHIR (benih
        # acak), jadi mengulang Mulai tidak mengubahnya. Kode dari sesi lain
        # diwakili kode lama yang basi: ponsel yang sudah masuk tetap
        # boleh tersambung ulang, ponsel baru tidak.
        kode_baru = kode_sekarang()
        await asyncio.sleep(0.05)
        await asisten.send(json.dumps({"aksi": "sesi_mulai", "sesi": 3}))
        await balas(asisten, "sesi_mulai")
        cek("tot: mengulang Mulai tidak mengubah kode (hanya akhir sesi)",
            kode_sekarang() == kode_baru, f"{kode_baru} -> {kode_sekarang()}")
        kode_lama = "QQQQQQ" if kode_baru != "QQQQQQ" else "WWWWWW"
        await pertama.close()
        pertama = await buka()
        await pertama.send(json.dumps({"aksi": "halo", "nim": "100000", "dev": DEV_A,
                                       "kode_papan": kode_lama}))
        r = await tunggu_tipe(pertama, "halo")
        cek("tot: ponsel yang sudah masuk tersambung ulang dengan kode lama",
            bool(r) and r.get("ok") is True and r.get("grup") == 1, json.dumps(r)[:90])
        asing = await buka()
        r = await masuk(asing, "100005", dev="UJITOTORANGASING", kode_papan=kode_lama)
        cek("tot: ponsel baru dengan kode lama ditolak",
            bool(r) and r.get("ok") is False and r.get("kode") == "kode_papan", json.dumps(r)[:80])
        r = await masuk(asing, "100005", dev="UJITOTORANGASING", kode_papan=kode_baru)
        cek("tot: ponsel baru dengan kode baru diterima",
            bool(r) and r.get("ok") is True and r.get("grup") == 1, json.dumps(r)[:80])

        # Sesudah keluar, ponsel itu dianggap baru lagi.
        await pertama.send(json.dumps({"aksi": "keluar"}))
        await tunggu_tipe(pertama, "keluar")
        await pertama.close()
        pertama = await buka()
        await pertama.send(json.dumps({"aksi": "halo", "nim": "100000", "dev": DEV_A,
                                       "kode_papan": kode_lama}))
        r = await tunggu_tipe(pertama, "halo")
        cek("tot: sesudah keluar, kode lama tidak lagi cukup",
            bool(r) and r.get("ok") is False and r.get("kode") == "kode_papan",
            json.dumps(r)[:90])

        # Asisten melepas bayangan yang macet, lalu trainer lain memakainya.
        await asisten.send(json.dumps({"aksi": "lepas_nim", "nim": "100001"}))
        await tunggu_tipe(asisten, "balas")
        r = await tunggu_tipe(kedua, "halo", timeout=3.0)
        cek("tot: bayangan yang dilepas asisten dikeluarkan dari ponselnya",
            bool(r) and r.get("ok") is False and r.get("kode") == "dilepas", json.dumps(r)[:80])
        baru = await buka()
        r = await masuk(baru, "100001", dev="UJITOTPERANGKATCC", kode_papan=kode_baru)
        cek("tot: bayangan yang dilepas bisa dipakai ponsel lain",
            bool(r) and r.get("ok") is True, json.dumps(r)[:80])

        # TOT selesai: semua keluar.
        await asisten.send(json.dumps({"aksi": "sesi_akhiri"}))
        await balas(asisten, "sesi_akhiri")
        r = await tunggu_tipe(baru, "halo", timeout=3.0)
        cek("tot: sesi TOT berakhir mengeluarkan semua bayangan",
            bool(r) and r.get("ok") is False and r.get("kode") == "tak_ada_sesi",
            json.dumps(r)[:80])
        await asisten.send(json.dumps({"aksi": "jadwal_hapus"}))
        await balas(asisten, "jadwal_hapus")
    finally:
        for ws in soket:
            try:
                await ws.close()
            except Exception:                              # noqa: BLE001
                pass


async def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--url", default="ws://127.0.0.1:8080")
    ap.add_argument("--http", default="http://127.0.0.1:8080")
    ap.add_argument("--token", required=True)
    ap.add_argument("--jaringan", choices=("internet", "iris_iot"), default="internet",
                    help="jaringan yang dipakai server yang diuji (server.py --jaringan)")
    args = ap.parse_args()
    T = args.token
    HTTP_DASAR[0] = args.http

    # Beacon harus hidup, kalau tidak started_at tidak pernah diisi. Kelompok
    # 1 dipakai sebagai satu-satunya pasangan yang diuji di sini -- lihat
    # bagian "penemuan per kelompok" di bawah untuk kenapa kelompok 2 tidak
    # perlu beacon-nya sendiri untuk membuktikan konfirmasinya ditolak.
    beacon = await connect(args.url + "/beacon")
    await beacon.send(json.dumps({"grup": 1, "seq": 1, "tx": "10:00:00:000"}))

    # Kelompok 1 sangat dekat (membara), kelompok 2 jauh.
    # RSSI_AT_1M -40, n=2.0 -> -50 dBm ~ 3.2 m, dalam membara (<= 6 m).
    await kirim_hunter(args.url, 1, -50.0, 5)
    await kirim_hunter(args.url, 2, -95.0, 5)

    # ---- asisten menyiapkan hari ---------------------------------------
    # Tidak ada yang bisa masuk sebelum ini: keanggotaan kelompok kini
    # berasal dari daftar NIM, bukan dari nomor yang dikirim peramban.
    async with connect(args.url + "/live") as siap:
        await siap.send(json.dumps({"aksi": "halo", "token": T}))
        await balas(siap, "halo")

        await siap.send(json.dumps({"aksi": "jadwal_set", "sesi": 1, "regu": {
            "1": {"nama": "Regu Cakra", "aktif": True, "anggota": [
                {"nim": "2311102001", "nama": "Ani"},
                {"nim": "2311102002", "nama": "Budi"}]},
            "2": {"nama": "Regu Bayu", "aktif": True, "anggota": [
                {"nim": "2311102010", "nama": "Cici"}]},
            "3": {"nama": "Regu Nala", "aktif": False, "anggota": [
                {"nim": "2311102020", "nama": "Dedi"}]},
        }}))
        r = await balas(siap, "jadwal_set")
        cek("jadwal sesi 1 tersimpan", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))

        # Sesi 2 memakai NIM yang sama: satu orang tidak boleh ada di dua
        # kelompok pada hari yang sama, dan pencarian NIM akan memilih salah
        # satu tanpa bersuara kalau ini lolos.
        await siap.send(json.dumps({"aksi": "jadwal_set", "sesi": 2, "regu": {
            "1": {"anggota": [{"nim": "2311102001", "nama": "Ani"}]},
        }}))
        r = await balas(siap, "jadwal_set")
        cek("NIM kembar antar sesi ditolak",
            r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        await siap.send(json.dumps({"aksi": "jadwal_set", "sesi": 1, "regu": {
            "1": {"anggota": [{"nim": "tidak-sah!", "nama": "X"}]},
        }}))
        r = await balas(siap, "jadwal_set")
        cek("NIM tidak sah ditolak",
            r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        await siap.send(json.dumps({"aksi": "jadwal_set", "sesi": 9, "regu": {}}))
        r = await balas(siap, "jadwal_set")
        cek("sesi asing ditolak",
            r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        await siap.send(json.dumps({"aksi": "sesi_mulai", "sesi": 1}))
        r = await balas(siap, "sesi_mulai")
        cek("sesi 1 dijalankan", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))

        await siap.send(json.dumps({"aksi": "jadwal_baca"}))
        r = await balas(siap, "jadwal_baca")
        cek("asisten melihat NIM",
            bool(r) and "2311102001" in json.dumps(r.get("jadwal", {})),
            "jadwal_baca membawa NIM")

    # sesi_mulai menghapus ronde, jadi hunter harus melapor ulang.
    await beacon.send(json.dumps({"grup": 1, "seq": 2, "tx": "10:00:01:000"}))
    await kirim_hunter(args.url, 1, -50.0, 5)
    await kirim_hunter(args.url, 2, -95.0, 5)

    # ---- kalibrasi 1 m: angka yang mustahil ditolak --------------------
    async with connect(args.url + "/live") as kal:
        await kal.send(json.dumps({"aksi": "halo", "token": T}))
        await balas(kal, "halo")
        # Hunter jauh (-95 dBm) bukan hunter 1 meter dari beacon
        await kal.send(json.dumps({"aksi": "kalibrasi", "grup": 2}))
        r = await balas(kal, "kalibrasi")
        cek("kalibrasi dari hunter jauh ditolak",
            bool(r) and r.get("ok") is False, (r or {}).get("alasan", ""))
        # Kelompok yang belum pernah melapor
        await kal.send(json.dumps({"aksi": "kalibrasi", "grup": 9}))
        r = await balas(kal, "kalibrasi")
        cek("kalibrasi tanpa laporan hunter ditolak",
            bool(r) and r.get("ok") is False, (r or {}).get("alasan", ""))
        # Hunter masuk akal (-40 dBm) diterima, dan acuannya terpakai
        await kirim_hunter(args.url, 4, -40.0, 5)
        await kal.send(json.dumps({"aksi": "kalibrasi", "grup": 4}))
        r = await balas(kal, "kalibrasi")
        cek("kalibrasi dari hunter 1 meter diterima",
            bool(r) and r.get("ok") is True, (r or {}).get("alasan", ""))

    # ---- tamu: tidak boleh apa-apa -------------------------------------
    # Satu koneksi per perintah. Menumpuknya pada satu koneksi akan memicu
    # penjaga MAX_GAGAL_TOKEN di tengah daftar, dan perintah sesudahnya
    # akan tampak "lulus" hanya karena soketnya sudah ditutup.
    for aksi, extra in [("konfirmasi", {"grup": 1}), ("tolak", {"grup": 1}),
                        ("kalibrasi", {"grup": 1}), ("reset", {}),
                        ("jadwal_set", {"sesi": 1, "regu": {}}),
                        ("jadwal_baca", {}),
                        ("jadwal_hapus", {}),
                        ("sesi_mulai", {"sesi": 2}),
                        ("sesi_akhiri", {}),
                        ("arena", {"arena_m": 100})]:
        async with connect(args.url + "/live") as tamu:
            await tamu.send(json.dumps({"aksi": aksi, **extra}))
            r = await balas(tamu, aksi)
            cek(f"tamu ditolak: {aksi}",
                r is not None and r.get("ok") is False,
                (r or {}).get("alasan", "tidak ada balasan"))

    # Penjaga tebak-token: koneksi ditutup, bukan sekadar ditolak berulang.
    async with connect(args.url + "/live") as brute:
        tertutup = False
        try:
            for _ in range(MAX_GAGAL_TOKEN + 2):
                await brute.send(json.dumps({"aksi": "reset"}))
                await balas(brute, "reset", timeout=1.5)
        except Exception:                      # noqa: BLE001
            tertutup = True
        cek("percobaan token berulang menutup koneksi", tertutup,
            f"ditutup sebelum {MAX_GAGAL_TOKEN + 2} percobaan")

    # Penjaga tebak-NIM: sama, tetapi batasnya sendiri dan tidak menutup
    # koneksi -- seorang praktikan yang salah ketik tidak boleh terlempar.
    async with connect(args.url + "/live") as tebak:
        for i in range(MAX_GAGAL_MASUK + 1):
            await tebak.send(json.dumps({"aksi": "masuk",
                                         "nim": f"999900{i:04d}"}))
            r = await balas(tebak, "masuk")
        cek("tebakan NIM berlebih dihentikan",
            r is not None and r.get("ok") is False
            and "percobaan" in (r.get("alasan") or ""),
            (r or {}).get("alasan", ""))

    # ---- masuk dengan NIM ----------------------------------------------
    async with connect(args.url + "/live") as pintu:
        await pintu.send(json.dumps({"aksi": "masuk", "nim": "2311109999"}))
        r = await balas(pintu, "masuk")
        cek("NIM tak dikenal ditolak",
            r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        await pintu.send(json.dumps({"aksi": "masuk", "nim": "x!"}))
        r = await balas(pintu, "masuk")
        cek("NIM cacat ditolak",
            r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        # Kelompok 3 ditandai tidak aktif: papannya menjadi beacon, jadi
        # anggotanya tidak punya perburuan untuk dimasuki.
        await pintu.send(json.dumps({"aksi": "masuk", "nim": "2311102020"}))
        r = await balas(pintu, "masuk")
        cek("NIM kelompok nonaktif ditolak",
            r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        await pintu.send(json.dumps({"aksi": "masuk", "nim": "2311102001"}))
        r = await balas(pintu, "masuk")
        cek("NIM dikenal memberi kelompok",
            r is not None and r.get("ok") is True and r.get("grup") == 1,
            str((r or {}).get("grup")))
        cek("masuk mengembalikan nama",
            (r or {}).get("nama") == "Ani", str((r or {}).get("nama")))

        await pintu.send(json.dumps({"aksi": "masuk", "nim": "2311102001".lower()}))
        r = await balas(pintu, "masuk")
        cek("NIM tidak peka huruf besar",
            r is not None and r.get("ok") is True, (r or {}).get("alasan", ""))

    # ---- halo tidak lagi bisa mengaku kelompok --------------------------
    async with connect(args.url + "/live") as palsu:
        await palsu.send(json.dumps({"aksi": "halo", "grup": 1}))
        r = await balas(palsu, "halo")
        cek("halo dengan grup saja tetap tamu",
            r is not None and r.get("peran") == "tamu"
            and r.get("grup") is None,
            str((r or {}).get("peran")))

        await palsu.send(json.dumps({"aksi": "klaim", "grup": 1}))
        r = await balas(palsu, "klaim")
        cek("tamu tak bisa mengklaim",
            r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

    # ---- anggota kelompok 2 tidak boleh mengklaim untuk kelompok 1 ------
    async with connect(args.url + "/live") as dua:
        await dua.send(json.dumps({"aksi": "halo", "nim": "2311102010"}))
        r = await balas(dua, "halo")
        cek("halo anggota", r is not None and r.get("peran") == "anggota"
            and r.get("grup") == 2, str((r or {}).get("peran")))

        await dua.send(json.dumps({"aksi": "klaim", "grup": 1}))
        r = await balas(dua, "klaim")
        cek("anggota tak bisa klaim kelompok lain",
            r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        # Kelompok 2 jauh, jadi klaim untuk dirinya sendiri pun ditolak.
        await dua.send(json.dumps({"aksi": "klaim", "grup": 2}))
        r = await balas(dua, "klaim")
        cek("klaim dari luar jangkauan ditolak",
            r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

    # ---- anggota kelompok 1: unggah lalu klaim --------------------------
    berkas = None
    async with connect(args.url + "/live") as satu:
        await satu.send(json.dumps({"aksi": "halo", "nim": "2311102001"}))
        await balas(satu, "halo")

        blob = jpeg(4096)
        await satu.send(json.dumps({"aksi": "foto_mulai", "grup": 1,
                                    "ukuran": len(blob), "mime": "image/jpeg"}))
        r = await balas(satu, "foto_mulai")
        cek("foto_mulai diterima", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))

        await satu.send(blob)
        r = await balas(satu, "foto")
        cek("foto tersimpan", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))
        berkas = (r or {}).get("berkas")

        # Kasus buruk diuji SEBELUM klaim: sesudah klaim, claim_armed
        # menolak unggahan baru dengan benar ("klaim sedang ditinjau"),
        # sehingga tidak ada unggahan tertunda untuk diuji.
        await satu.send(json.dumps({"aksi": "foto_mulai", "grup": 1,
                                    "ukuran": 4096, "mime": "image/jpeg"}))
        await balas(satu, "foto_mulai")
        await satu.send(jpeg(2048))
        r = await balas(satu, "foto")
        cek("ukuran tidak cocok ditolak",
            r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        palsu = b"X" * 4096
        await satu.send(json.dumps({"aksi": "foto_mulai", "grup": 1,
                                    "ukuran": len(palsu), "mime": "image/jpeg"}))
        await balas(satu, "foto_mulai")
        await satu.send(palsu)
        r = await balas(satu, "foto")
        cek("bukan gambar ditolak",
            r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        await satu.send(json.dumps({"aksi": "foto_mulai", "grup": 1,
                                    "ukuran": 9, "mime": "image/gif"}))
        r = await balas(satu, "foto_mulai")
        cek("mime asing ditolak", r is not None and r.get("ok") is False,
            (r or {}).get("alasan", ""))

        await satu.send(json.dumps({"aksi": "foto_mulai", "grup": 1,
                                    "ukuran": 900000, "mime": "image/jpeg"}))
        r = await balas(satu, "foto_mulai")
        cek("foto kebesaran ditolak", r is not None and r.get("ok") is False,
            (r or {}).get("alasan", ""))

        await satu.send(json.dumps({"aksi": "klaim", "grup": 1,
                                    "foto": berkas}))
        r = await balas(satu, "klaim")
        cek("klaim diterima", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))

        await satu.send(json.dumps({"aksi": "klaim", "grup": 1}))
        r = await balas(satu, "klaim")
        cek("klaim ganda ditolak", r is not None and r.get("ok") is False,
            (r or {}).get("alasan", ""))

    # ---- HTTP: foto dan lintas jalur ------------------------------------
    if berkas:
        with urllib.request.urlopen(f"{args.http}/foto/{berkas}?k={kode_sekarang()}") as resp:
            body = resp.read()
            cek("GET /foto mengembalikan gambar",
                resp.status == 200
                and resp.headers.get("Content-Type") == "image/jpeg"
                and body.startswith(bytes.fromhex("ffd8ff")),
                f"{resp.status} {len(body)} bait")
            cek("foto tidak boleh disimpan perantara",
                "private" in (resp.headers.get("Cache-Control") or ""),
                resp.headers.get("Cache-Control") or "")
        for kueri in ("", "?k=AAAAAA"):
            cek(f"GET /foto{kueri or ' tanpa kode'} ditolak",
                status_http(f"{args.http}/foto/{berkas}{kueri}") == 403)

    for jahat in ["../server.py", "..%2Fserver.py", "../../etc/passwd",
                  "GRUP1.JPG", "a.php", "%2e%2e%2fserver.py"]:
        try:
            with urllib.request.urlopen(f"{args.http}/foto/{jahat}?k={kode_sekarang()}") as resp:
                ok = False
                catatan = f"status {resp.status}"
        except urllib.error.HTTPError as err:
            ok = err.code == 404
            catatan = f"404"
        except Exception as err:               # noqa: BLE001
            ok, catatan = True, type(err).__name__
        cek(f"lintas jalur ditolak: {jahat}", ok, catatan)

    # ---- asisten --------------------------------------------------------
    async with connect(args.url + "/live") as asisten:
        await asisten.send(json.dumps({"aksi": "halo", "token": "SALAH1"}))
        r = await balas(asisten, "halo")
        cek("token salah ditolak", r is not None and r.get("ok") is False,
            (r or {}).get("alasan", ""))

        await asisten.send(json.dumps({"aksi": "halo", "token": T}))
        r = await balas(asisten, "halo")
        cek("token benar diterima",
            r is not None and r.get("peran") == "asisten",
            str((r or {}).get("peran")))

        # Antrean harus memuat kelompok 1.
        f = await bingkai(asisten)
        antre = (f or {}).get("antrian", [])
        cek("antrean memuat klaim", len(antre) == 1 and antre[0]["grup"] == 1,
            json.dumps(antre))
        cek("antrean membawa url foto",
            bool(antre and antre[0].get("foto_url")),
            str(antre[0].get("foto_url") if antre else None))

        # /roster.json: yang paling penting di sini bukan apa yang ada,
        # melainkan apa yang TIDAK ada. NIM adalah data pribadi dan rutenya
        # sengaja tanpa token supaya proyektor dapat membacanya.
        with urllib.request.urlopen(f"{args.http}/roster.json?k={kode_sekarang()}") as resp:
            roster = json.loads(resp.read())
        mentah = json.dumps(roster)
        cek("GET /roster.json", roster.get("regu", {}).get("1", {}).get("nama")
            == "Regu Cakra", json.dumps(roster.get("regu", {}))[:80])
        cek("/roster.json tidak memuat NIM",
            "2311102001" not in mentah and "nim" not in mentah.lower(),
            mentah[:90])
        cek("/roster.json membawa nama anggota",
            roster["regu"]["1"]["anggota"] == ["Ani", "Budi"],
            json.dumps(roster["regu"]["1"]["anggota"]))
        cek("roster tidak membocorkan token",
            "token" not in mentah.lower(), "tidak ada medan token")
        cek("tanda aktif tersimpan",
            roster["regu"]["3"]["aktif"] is False, "kelompok 3 nonaktif")
        cek("/roster.json menyebut sesi berjalan",
            roster.get("sesi") == 1, str(roster.get("sesi")))

        # /telemetri.json (Stage 20): loopback saja -- diakses di sini lewat
        # localhost/127.0.0.1, seperti agent PC sendiri akan
        # melakukannya, sehingga jalur diterima yang teruji. Jalur ditolak
        # (permintaan dari IP selain loopback) tidak dapat diuji jujur dari
        # skrip yang berjalan di mesin yang sama dengan servernya -- koneksi
        # ke localhost secara nyata datang dari 127.0.0.1, bukan sesuatu yang
        # dapat dipalsukan lewat urllib.request begitu saja.
        with urllib.request.urlopen(f"{args.http}/telemetri.json") as resp:
            telemetri = json.loads(resp.read())
        cek("GET /telemetri.json mengembalikan daftar", isinstance(telemetri, list),
            str(type(telemetri)))
        if telemetri:
            baris = telemetri[0]
            cek("/telemetri.json baris punya bidang yang diharapkan",
                set(baris.keys()) == {"grup", "seq", "tx", "rx", "delay_ms", "rssi", "snr",
                                   "halus", "jarak_m", "trend", "hilang"},
                json.dumps(list(baris.keys())))

        # /ringkas.json (Phase 9): langkah Perburuan di situs web. Loopback
        # saja, sama seperti /telemetri.json, dan membawa NIM anggota.
        with urllib.request.urlopen(f"{args.http}/ringkas.json") as resp:
            ringkas = json.loads(resp.read())
        cek("GET /ringkas.json punya bidang yang diharapkan",
            {"versi", "jam", "sesi", "mulai", "selesai", "berjalan", "grup",
             "penghargaan", "peristiwa"} <= set(ringkas.keys()),
            json.dumps(sorted(ringkas.keys())))
        cek("/ringkas.json membawa token asisten untuk situs",
            ringkas.get("token") == T, "token cocok dengan yang dipakai server")
        cek("/ringkas.json menyebut sesi berjalan", ringkas.get("sesi") == 1,
            str(ringkas.get("sesi")))
        cek(f"/ringkas.json menyebut jaringan {args.jaringan}",
            ringkas.get("jaringan") == args.jaringan, str(ringkas.get("jaringan")))
        siaran = await bingkai(asisten)
        cek(f"bingkai siaran menyebut jaringan {args.jaringan}",
            (siaran or {}).get("jaringan") == args.jaringan,
            str((siaran or {}).get("jaringan")))
        satu = [g for g in ringkas.get("grup", []) if g.get("grup") == 1]
        cek("/ringkas.json kelompok 1 membawa anggota ber-NIM",
            bool(satu) and all("nim" in a and "hadir" in a for a in satu[0]["anggota"])
            and len(satu[0]["anggota"]) > 0,
            json.dumps(satu[0] if satu else None)[:160])

        # Tolak, lalu klaim ulang harus boleh.
        await asisten.send(json.dumps({"aksi": "tolak", "grup": 1,
                                       "alasan": "itu kotak sekring"}))
        r = await balas(asisten, "tolak")
        cek("tolak diterima", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))

        f = await bingkai(asisten)
        baris = [g for g in (f or {}).get("grup", []) if g["grup"] == 1]
        cek("status jadi ditolak dengan alasan",
            bool(baris) and baris[0]["status"] == "ditolak"
            and baris[0]["tolak_alasan"] == "itu kotak sekring",
            str(baris[0].get("tolak_alasan") if baris else None))
        cek("antrean kosong setelah ditolak",
            (f or {}).get("antrian") == [], str((f or {}).get("antrian")))

    async with connect(args.url + "/live") as satu:
        await satu.send(json.dumps({"aksi": "halo", "nim": "2311102001"}))
        await balas(satu, "halo")
        await satu.send(json.dumps({"aksi": "klaim", "grup": 1}))
        r = await balas(satu, "klaim")
        cek("boleh klaim ulang setelah ditolak",
            r is not None and r.get("ok") is True, (r or {}).get("alasan", ""))

    async with connect(args.url + "/live") as asisten:
        await asisten.send(json.dumps({"aksi": "halo", "token": T}))
        await balas(asisten, "halo")

        await asisten.send(json.dumps({"aksi": "konfirmasi", "grup": 99}))
        r = await balas(asisten, "konfirmasi")
        cek("konfirmasi kelompok asing ditolak",
            r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        await asisten.send(json.dumps({"aksi": "konfirmasi", "grup": 1}))
        r = await balas(asisten, "konfirmasi")
        cek("konfirmasi diterima", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))

        # Kelompok 2 tidak pernah mengajukan klaim (klaimnya sendiri ditolak
        # lebih awal karena masih jauh), jadi konfirmasinya ditolak untuk
        # alasan itu -- BUKAN lagi karena "kelompok lain sudah menang":
        # kelima pasangan berburu targetnya sendiri-sendiri, jadi kelompok 1
        # menang tidak menutup jalan kelompok 2 sama sekali.
        await asisten.send(json.dumps({"aksi": "konfirmasi", "grup": 2}))
        r = await balas(asisten, "konfirmasi")
        cek("konfirmasi tanpa klaim ditolak",
            r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        f = await bingkai(asisten)
        baris1 = [g for g in (f or {}).get("grup", []) if g["grup"] == 1]
        cek("kelompok 1 berstatus menang",
            bool(baris1) and baris1[0]["status"] == "menang",
            str(baris1[0].get("status") if baris1 else None))
        hadiah = (f or {}).get("penghargaan", {})
        cek("juara adalah kelompok 1",
            bool(hadiah.get("podium")) and hadiah["podium"][0]["grup"] == 1,
            json.dumps(hadiah.get("podium", []))[:70])
        # Belum semua kelompok yang bergabung (1 dan 2) sudah menang, jadi
        # ronde belum dibekukan -- lihat confirm()'s all(...) check.
        cek("penghargaan belum dibekukan (kelompok 2 belum menang)",
            hadiah.get("beku") is False,
            json.dumps(hadiah.get("podium", []))[:70])

    await uji_permainan(args, T)

    # ---- pergantian sesi -------------------------------------------------
    async with connect(args.url + "/live") as asisten:
        await asisten.send(json.dumps({"aksi": "halo", "token": T}))
        await balas(asisten, "halo")

        await asisten.send(json.dumps({"aksi": "sesi_mulai", "sesi": 2}))
        r = await balas(asisten, "sesi_mulai")
        cek("sesi 2 dijalankan", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))

        f = await bingkai(asisten)
        cek("bingkai menyebut sesi baru", (f or {}).get("sesi") == 2,
            str((f or {}).get("sesi")))
        cek("pergantian sesi menghapus seluruh kelompok (dan pemenangnya)",
            (f or {}).get("grup") == [], str((f or {}).get("grup")))

    # NIM sesi 1 tidak lagi berlaku: inilah yang mengeluarkan ponsel sesi
    # sebelumnya tanpa perlu pesan dorong apa pun.
    async with connect(args.url + "/live") as basi:
        await basi.send(json.dumps({"aksi": "halo", "nim": "2311102001"}))
        r = await balas(basi, "halo")
        cek("NIM sesi lalu dikeluarkan",
            r is not None and r.get("peran") == "tamu"
            and r.get("grup") is None, str((r or {}).get("alasan")))

    with urllib.request.urlopen(f"{args.http}/roster.json?k={kode_sekarang()}") as resp:
        roster = json.loads(resp.read())
    cek("roster ikut berganti sesi", roster.get("regu") == {},
        json.dumps(roster.get("regu"))[:60])

    if berkas:
        try:
            with urllib.request.urlopen(f"{args.http}/foto/{berkas}?k={kode_sekarang()}") as resp:
                ok, catatan = False, f"status {resp.status}"
        except urllib.error.HTTPError as err:
            ok, catatan = err.code == 404, "404"
        except Exception as err:               # noqa: BLE001
            ok, catatan = True, type(err).__name__
        cek("foto ronde lalu ikut terhapus", ok, catatan)

    async with connect(args.url + "/live") as asisten:
        await asisten.send(json.dumps({"aksi": "halo", "token": T}))
        await balas(asisten, "halo")
        await asisten.send(json.dumps({"aksi": "sesi_akhiri"}))
        r = await balas(asisten, "sesi_akhiri")
        cek("sesi ditutup", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))

        await asisten.send(json.dumps({"aksi": "sesi_akhiri"}))
        r = await balas(asisten, "sesi_akhiri")
        cek("menutup dua kali ditolak",
            r is not None and r.get("ok") is False, (r or {}).get("alasan", ""))

        # Jadwal harus selamat dari pergantian sesi: itulah gunanya asisten
        # mengetik empat sesi sekali di pagi hari.
        await asisten.send(json.dumps({"aksi": "jadwal_baca"}))
        r = await balas(asisten, "jadwal_baca")
        isi = json.dumps((r or {}).get("jadwal", {}))
        cek("jadwal selamat dari pergantian sesi", "2311102001" in isi,
            "NIM sesi 1 masih tersimpan")

        await asisten.send(json.dumps({"aksi": "jadwal_hapus"}))
        r = await balas(asisten, "jadwal_hapus")
        cek("jadwal dihapus", r is not None and r.get("ok") is True,
            (r or {}).get("alasan", ""))

        await asisten.send(json.dumps({"aksi": "jadwal_baca"}))
        r = await balas(asisten, "jadwal_baca")
        cek("jadwal benar-benar kosong",
            "2311102001" not in json.dumps((r or {}).get("jadwal", {})),
            "tidak ada NIM tersisa")

    # ---- papan di internet: kode papan, tunnel, dan blokir per alamat --------
    # Tanpa kode papan NIM tidak dicoba sama sekali
    TANPA_KODE[0] = True
    async with connect(args.url + "/live") as tamu:
        await tamu.send(json.dumps({"aksi": "masuk", "nim": "2311102001"}))
        r = await balas(tamu, "masuk")
        cek("masuk tanpa kode papan ditolak",
            r is not None and r.get("ok") is False and r.get("kode") == "kode_papan",
            str(r))
        await tamu.send(json.dumps({"aksi": "masuk", "nim": "2311102001",
                                    "kode_papan": "AAAAAA"}))
        r = await balas(tamu, "masuk")
        cek("masuk dengan kode papan salah ditolak",
            r is not None and r.get("ok") is False and r.get("kode") == "kode_papan",
            str(r))
        await tamu.send(json.dumps({"aksi": "halo", "nim": "2311102001"}))
        r = await balas(tamu, "halo")
        cek("halo ber-NIM tanpa kode papan tetap tamu",
            r is not None and r.get("peran") == "tamu" and r.get("grup") is None,
            str(r))
    TANPA_KODE[0] = False

    # Nama praktikan, jejak, dan foto hanya untuk yang membawa kode
    for rute in ("/roster.json", "/jejak.json", "/jejak.csv", "/foto/g01-0001-aaaaaaaa.jpg"):
        for nama, kueri in [("tanpa kode", ""), ("dengan kode salah", "?k=AAAAAA")]:
            status = status_http(f"{args.http}{rute}{kueri}")
            cek(f"{rute} {nama} ditolak", status == 403, str(status))

    # Lewat tunnel semuanya tampak datang dari 127.0.0.1; header tunnel yang
    # membedakan agent di PC ini dari tamu di internet
    for rute in ("/ringkas.json", "/telemetri.json"):
        for header in ("CF-Connecting-IP", "X-Forwarded-For", "CF-Ray"):
            req = urllib.request.Request(f"{args.http}{rute}",
                                         headers={header: "203.0.113.5"})
            try:
                with urllib.request.urlopen(req) as resp:
                    status = resp.status
            except urllib.error.HTTPError as err:
                status = err.code
            cek(f"{rute} lewat tunnel ({header}) ditolak", status == 403, str(status))
        with urllib.request.urlopen(f"{args.http}{rute}") as resp:
            cek(f"{rute} dari agent lokal tetap terbuka", resp.status == 200,
                str(resp.status))

    # Gagal diblokir per alamat peramban yang sebenarnya, bukan per koneksi:
    # menyambung ulang tidak mengosongkan hitungannya
    penyerang = {"CF-Connecting-IP": "203.0.113.77"}
    for _ in range(4):
        async with connect(args.url + "/live", additional_headers=penyerang) as ws:
            for _ in range(MAX_GAGAL_TOKEN):
                try:
                    await ws.send(json.dumps({"aksi": "halo", "token": "SALAHX"}))
                    await balas(ws, "halo", timeout=1.0)
                except Exception:                  # noqa: BLE001
                    break
    async with connect(args.url + "/live", additional_headers=penyerang) as ws:
        try:
            await ws.send(json.dumps({"aksi": "halo", "token": T}))
            r = await balas(ws, "halo", timeout=1.5)
            diblokir = r is None or r.get("peran") != "asisten"
        except Exception:                          # noqa: BLE001
            diblokir = True
    cek("alamat yang berulang salah token diblokir, token benar pun",
        diblokir, "tidak bisa menjadi asisten dari alamat itu")
    async with connect(args.url + "/live",
                       additional_headers={"CF-Connecting-IP": "203.0.113.78"}) as ws:
        await ws.send(json.dumps({"aksi": "halo", "token": T}))
        r = await balas(ws, "halo")
        cek("alamat lain tidak ikut terblokir",
            r is not None and r.get("peran") == "asisten", str((r or {}).get("peran")))
        cek("halo asisten membawa kode papan",
            bool((r or {}).get("kode_papan")), "kode_papan ada")

    # Satu alamat dipakai bersama (hotspot, seluruh kampus): tautan basi di satu ponsel tidak menutup papan untuk
    # yang membawa kode yang benar.
    def status_dari(ip: str, rute: str) -> int:
        req = urllib.request.Request(f"{args.http}{rute}", headers={"CF-Connecting-IP": ip})
        try:
            with urllib.request.urlopen(req) as resp:
                return resp.status
        except urllib.error.HTTPError as err:
            return err.code

    for kueri in ("?k=", "?k=AAAAAA") * 35:
        status_dari("203.0.113.91", f"/roster.json{kueri}")
    status = status_dari("203.0.113.91", f"/roster.json?k={kode_sekarang()}")
    cek("kode yang benar tetap terbuka dari alamat itu", status == 200, str(status))
    async with connect(args.url + "/live",
                       additional_headers={"CF-Connecting-IP": "203.0.113.91"}) as ws:
        await ws.send(json.dumps({"aksi": "masuk", "nim": "0000", "dev": "UJIALAMATBERSAMA"}))
        r = await balas(ws, "masuk")
        cek("dan NIM dari alamat itu tetap dicoba dengan kode yang benar",
            (r or {}).get("kode") != "terlalu_sering", str(r))

    # Blokir token tidak menutup papan untuk orang lain di alamat yang sama
    async with connect(args.url + "/live", additional_headers=penyerang) as ws:
        r = await bingkai(ws)
        cek("alamat yang salah token tetap boleh menonton", r is not None, str(ws.close_code))

    # Satu pelanggan IPv6 memegang seluruh /64, jadi alamatnya dihitung per /64
    async def token_dari(ip: str, *token: str) -> str | None:
        async with connect(args.url + "/live", additional_headers={"CF-Connecting-IP": ip}) as ws:
            r = None
            try:
                for t in token:
                    await ws.send(json.dumps({"aksi": "halo", "token": t}))
                    r = await balas(ws, "halo", timeout=1.5)
            except Exception:                      # noqa: BLE001  (ditutup server)
                pass
            return (r or {}).get("peran")
    for i in range(4):
        await token_dari(f"2001:db8:7:1::{i + 1:x}", *["SALAHX"] * (MAX_GAGAL_TOKEN - 1))
    cek("berganti alamat di satu /64 tidak menolong penebak token",
        await token_dari("2001:db8:7:1:ffff::1", T) != "asisten", "tetap diblokir")
    cek("/64 lain tidak ikut diblokir",
        await token_dari("2001:db8:7:2::1", T) == "asisten", "asisten")

    status = status_http(f"{args.http}/roster.json?k=%C3%A9%C3%A9%C3%A9%C3%A9%C3%A9%C3%A9")
    cek("kode papan dengan huruf aneh ditolak biasa", status == 403, str(status))
    async with connect(args.url + "/live") as ws:
        await ws.send(json.dumps({"aksi": "halo", "token": "ééééé"}))
        r = await balas(ws, "halo")
        cek("token dengan huruf aneh ditolak biasa",
            r is not None and r.get("ok") is False, str(r))

    cek("kode papan delapan huruf", len(kode_sekarang()) == 8, str(len(kode_sekarang())))

    # ---- kunci papan: tiap pesan Beacon/Hunter membawa kunci kelompoknya ----
    async def kelompok_di_papan() -> tuple[list, list]:
        async with connect(args.url + "/live") as tamu:
            isi = await bingkai(tamu)
        return ([g.get("grup") for g in (isi or {}).get("grup", [])],
                (isi or {}).get("kunci_salah", []))

    TANPA_KUNCI[0] = True
    await kirim_hunter(args.url, 7, -60.0, 3)
    nomor, salah = await kelompok_di_papan()
    cek("pesan hunter tanpa kunci dibuang", 7 not in nomor, str(nomor))
    cek("papan skor menyebut kelompok 7 mengirim kunci salah", 7 in salah, str(salah))
    TANPA_KUNCI[0] = False

    async with connect(args.url + "/hunter") as ws:
        await ws.send(json.dumps({"grup": 7, "k": "AAAAAAAA", "seq": 1, "rssi": -60,
                                  "halus": -60, "snr": 8, "tx": "10:00:00:000",
                                  "rx": "10:00:00:010"}))
        await ws.send(json.dumps({"grup": 7, "k": kunci_grup(1), "seq": 2, "rssi": -60,
                                  "halus": -60, "snr": 8, "tx": "10:00:00:000",
                                  "rx": "10:00:00:010"}))
        await asyncio.sleep(0.2)
    nomor, _ = await kelompok_di_papan()
    cek("kunci salah dan kunci kelompok lain ditolak", 7 not in nomor, str(nomor))

    TANPA_KUNCI[0] = True
    async with connect(args.url + "/beacon") as ws:
        await ws.send(json.dumps({"grup": 9, "seq": 1, "tx": "10:00:00:000"}))
        await asyncio.sleep(0.2)
    TANPA_KUNCI[0] = False
    nomor, _ = await kelompok_di_papan()
    cek("pesan beacon tanpa kunci dibuang", 9 not in nomor, str(nomor))

    await kirim_hunter(args.url, 7, -60.0, 3)
    nomor, _ = await kelompok_di_papan()
    cek("pesan hunter dengan kunci kelompoknya diterima", 7 in nomor, str(nomor))
    cek("kunci tiap kelompok berbeda dan 8 huruf",
        len({kunci_grup(g) for g in range(1, 11)}) == 10
        and all(len(kunci_grup(g)) == 8 for g in range(1, 11)),
        kunci_grup(1))

    # Soket yang terus mengirim kunci salah ditutup
    TANPA_KUNCI[0] = True
    tertutup = False
    async with connect(args.url + "/hunter") as ws:
        try:
            for i in range(MAX_KUNCI_SALAH + 20):
                await ws.send(json.dumps({"grup": 8, "seq": i, "rssi": -60}))
                await asyncio.sleep(0.005)
            await asyncio.wait_for(ws.wait_closed(), 2)
        except Exception:                              # noqa: BLE001
            pass
        tertutup = ws.close_code == 1008
    TANPA_KUNCI[0] = False
    cek("soket papan berkunci salah terus-menerus ditutup", tertutup, "kode 1008")

    # Papan dari luar tidak boleh membuat kelompok liar di memori
    await kirim_hunter(args.url, 10 ** 9, -60.0, 3)
    async with connect(args.url + "/live") as tamu:
        isi = await bingkai(tamu)
    nomor = [g.get("grup") for g in (isi or {}).get("grup", [])]
    cek("kelompok 10**9 dari papan palsu diabaikan", 10 ** 9 not in nomor, str(nomor))

    # ---- beacon tersembunyi di luar jangkauan Wi-Fi: hanya Hunter yang melapor ----
    # Beacon hanya butuh Wi-Fi saat menyala; sesudah disembunyikan ia memancar
    # sendiri dan tidak pernah membuka soket /beacon. Semua yang dipakai
    # permainan harus tetap datang dari laporan Hunter (nomor urut dan jam
    # kirim ikut di paket LoRa), dan paket hilang dihitung dari selisih nomor
    # urut yang terdengar.
    async with connect(args.url + "/hunter") as ws:
        for seq in (1, 2, 3, 6):                    # 4 dan 5 tidak pernah terdengar
            await ws.send(json.dumps({
                "grup": 5, "seq": seq, "rssi": -50, "halus": -50.0, "snr": 8.0,
                "tx": "10:00:00:000", "rx": "10:00:00:012",
            }))
        await asyncio.sleep(0.2)
        # dibaca selagi soket Hunter masih terbuka; sesudah ditutup grupnya offline
        async with connect(args.url + "/live") as tamu:
            isi = await bingkai(tamu)
    baris = next((g for g in (isi or {}).get("grup", []) if g.get("grup") == 5), None)
    cek("grup tanpa beacon tetap muncul dengan sinyal dan jarak dari Hunter",
        baris is not None and baris.get("rssi") == -50
        and baris.get("jarak_m") is not None and baris.get("online") is True,
        str(baris and {k: baris.get(k) for k in ("rssi", "jarak_m", "online")}))
    cek("jeda dihitung dari jam kirim yang terbawa di paket LoRa",
        baris is not None and baris.get("delay_ms") == 12, str(baris and baris.get("delay_ms")))
    cek("paket hilang dihitung dari selisih nomor urut yang didengar Hunter",
        baris is not None and baris.get("diterima") == 4 and baris.get("hilang") == 2,
        str(baris and (baris.get("diterima"), baris.get("hilang"))))
    cek("beacon yang tidak pernah melapor terbaca offline, tanpa mengganggu kelompoknya",
        baris is not None and (baris.get("beacon") or {}).get("online") is False
        and baris.get("heat") not in (None, "hilang"),
        str(baris and (baris.get("beacon"), baris.get("heat"))))

    # ---- papan tahan banting: satu pesan rusak tidak mematikan soketnya ----
    # Paket LoRa bisa rusak di udara. Dulu null/teks/NaN di seq, rssi atau snr
    # melempar pengecualian yang menutup soket dengan kode 1011, dan papan itu
    # mengulang tersambung-putus sepanjang sesi tanpa satu baris pun di log.
    async with connect(args.url + "/hunter") as ws:
        dasar = {"grup": 6, "seq": 1, "rssi": -60, "halus": -60.0, "snr": 8.0,
                 "tx": "10:00:00:000", "rx": "10:00:00:010"}
        rusak = [
            {**dasar, "seq": None}, {**dasar, "seq": "abc"}, {**dasar, "seq": -5},
            {**dasar, "rssi": None}, {**dasar, "rssi": 999}, {**dasar, "rssi": "x"},
            {**dasar, "snr": None}, {**dasar, "snr": "bad"}, {**dasar, "halus": None},
            {**dasar, "seq": True},
        ]
        for pesan in rusak:
            await ws.send(json.dumps(pesan))
        await ws.send('{"grup": 6, "seq": 1, "rssi": -60, "snr": NaN}')
        await ws.send('{"grup": 6, "seq": Infinity, "rssi": -60}')
        await ws.send('{"grup": Infinity, "k": "AAAAAAAA", "seq": 1, "rssi": -60}')
        await asyncio.sleep(0.3)
        nomor, _ = await kelompok_di_papan()
        cek("pesan hunter yang rusak tidak membuat kelompok dan tidak menutup soket",
            6 not in nomor and ws.close_code is None, f"{nomor} kode={ws.close_code}")
        await ws.send(json.dumps({**dasar, "seq": 2, "rssi": -55, "halus": -55.0}))
        await asyncio.sleep(0.3)
        nomor, _ = await kelompok_di_papan()
        cek("soket yang sama tetap melayani pesan sah sesudah yang rusak",
            6 in nomor and ws.close_code is None, f"{nomor}")

    async with connect(args.url + "/beacon") as ws:
        await ws.send(json.dumps({"grup": 6, "seq": None, "tx": "10:00:00:000"}))
        await ws.send(json.dumps({"grup": 6, "seq": "x", "tx": "10:00:00:000"}))
        await ws.send(json.dumps({"grup": 6, "seq": 3, "tx": "10:00:00:000"}))
        await asyncio.sleep(0.3)
        cek("pesan beacon yang rusak tidak menutup soket beacon", ws.close_code is None,
            f"kode={ws.close_code}")

    # ---- papan dengan kunci salah diberi tahu, bukan dibiarkan mengira berhasil ----
    TANPA_KUNCI[0] = True
    async with connect(args.url + "/hunter") as ws:
        await ws.send(json.dumps({"grup": 6, "seq": 1, "rssi": -60}))
        try:
            balasan = json.loads(await asyncio.wait_for(ws.recv(), 2))
        except (asyncio.TimeoutError, ValueError):
            balasan = {}
        await ws.send(json.dumps({"grup": 6, "seq": 2, "rssi": -60}))
        try:
            await asyncio.wait_for(ws.recv(), 0.5)
            kedua = True
        except asyncio.TimeoutError:
            kedua = False
    TANPA_KUNCI[0] = False
    cek("papan berkunci salah menerima balasan galat yang menyebut HUNT_KEY",
        balasan.get("tipe") == "galat" and balasan.get("kode") == "kunci"
        and "HUNT_KEY" in balasan.get("alasan", ""), str(balasan))
    cek("balasan kunci salah dibatasi, tidak membanjiri papan", kedua is False)

    # ---- jam lewat soket papan: untuk hotspot yang membuang UDP 123 (NTP) ----
    async with connect(args.url + "/hunter") as ws:
        await ws.send(json.dumps({"tipe": "waktu", "grup": 10, "t0": 12345}))
        mentah = await asyncio.wait_for(ws.recv(), 2)
        balasan = json.loads(mentah)
        cek("permintaan waktu dibalas dengan t0 yang sama dan jam server",
            balasan.get("tipe") == "waktu" and balasan.get("t0") == 12345
            and abs(balasan.get("ts", 0) - time.time() * 1000) < 5000, mentah)
        cek("balasan waktu padat tanpa spasi, supaya mudah dibaca papan",
            '"t0":12345' in mentah and '"ts":' in mentah, mentah)
        await ws.send(json.dumps({"tipe": "waktu", "grup": 10, "t0": "bukan angka"}))
        balasan = json.loads(await asyncio.wait_for(ws.recv(), 2))
        cek("t0 yang rusak tidak mematikan soket, dibalas dengan 0",
            balasan.get("t0") == 0 and ws.close_code is None, str(balasan))
        for _ in range(60):
            await ws.send(json.dumps({"tipe": "waktu", "grup": 10, "t0": 1}))
        await asyncio.sleep(0.4)
        diterima = 0
        try:
            while True:
                await asyncio.wait_for(ws.recv(), 0.2)
                diterima += 1
        except asyncio.TimeoutError:
            pass
        cek("permintaan waktu dibatasi per soket", diterima <= 30, f"{diterima} balasan")
    nomor, _ = await kelompok_di_papan()
    cek("permintaan waktu tidak membuat kelompok di papan skor", 10 not in nomor, str(nomor))
    TANPA_KUNCI[0] = True
    async with connect(args.url + "/hunter") as ws:
        await ws.send(json.dumps({"tipe": "waktu", "grup": 10, "t0": 1}))
        balasan = json.loads(await asyncio.wait_for(ws.recv(), 2))
    TANPA_KUNCI[0] = False
    cek("permintaan waktu tanpa kunci tidak dilayani", balasan.get("tipe") == "galat", str(balasan))

    # ---- laporan status papan: hunter hidup tapi tak mendengar beacon terlihat ----
    async with connect(args.url + "/hunter") as ws, connect(args.url + "/beacon") as wb:
        await ws.send(json.dumps({"tipe": "status", "grup": 10, "peran": "hunter", "wifi": -58,
                                  "jam": "ntp", "naik": 125, "mem": 150000, "putus": 2}))
        await wb.send(json.dumps({"tipe": "status", "grup": 10, "peran": "hunter", "wifi": 5,
                                  "jam": "ngawur", "naik": "x", "mem": None, "putus": -1}))
        await asyncio.sleep(0.3)
        async with connect(args.url + "/live") as tamu:
            isi = await bingkai(tamu)
    papan = ((isi or {}).get("papan") or {}).get("10", {})
    cek("laporan status hunter tampil di bingkai dengan nilainya",
        papan.get("hunter", {}).get("online") is True and papan["hunter"].get("wifi") == -58
        and papan["hunter"].get("jam") == "ntp" and papan["hunter"].get("putus") == 2,
        str(papan.get("hunter")))
    cek("peran status mengikuti jalur soket, bukan medan peran di pesan",
        "beacon" in papan and "hunter" in papan, str(list(papan)))
    cek("nilai status yang rusak dibuang satu per satu",
        papan.get("beacon", {}).get("wifi") is None and papan["beacon"].get("jam") is None
        and papan["beacon"].get("naik") is None and papan["beacon"].get("putus") is None,
        str(papan.get("beacon")))
    nomor = [g.get("grup") for g in (isi or {}).get("grup", [])]
    cek("laporan status tidak membuat baris kelompok dan tidak dihitung permainan",
        10 not in nomor, str(nomor))

    # ---- soket lama yang mati belakangan tidak menandai papan offline ----
    async with connect(args.url + "/hunter") as lama:
        await lama.send(json.dumps({**dasar, "seq": 10}))
        async with connect(args.url + "/hunter") as baru:
            await baru.send(json.dumps({**dasar, "seq": 11}))
            await asyncio.sleep(0.2)
            await lama.close()
            await asyncio.sleep(0.3)
            async with connect(args.url + "/live") as tamu:
                isi = await bingkai(tamu)
    baris = next((g for g in (isi or {}).get("grup", []) if g.get("grup") == 6), None)
    cek("hunter yang masih punya soket aktif tetap online saat soket lamanya ditutup",
        baris is not None and baris.get("online") is True,
        f"baris={baris and baris.get('online')} kelompok={[g.get('grup') for g in (isi or {}).get('grup', [])]} "
        f"bingkai={'ada' if isi else 'tidak ada'}")

    await uji_login(args, T)
    await uji_tot(args, T)

    await beacon.close()

    print(f"\n{len(LULUS)} lulus, {len(GAGAL)} gagal")
    for nama in GAGAL:
        print(f"  gagal: {nama}")
    return 1 if GAGAL else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
