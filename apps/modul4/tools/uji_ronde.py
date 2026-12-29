"""Checks for what the hunt server keeps in files (server.py: aturan.json, ronde.json), run in CI.

A restart in the middle of a session used to erase every position, claim and photo while the page said they
were safe, and the arena and the 1 metre calibration went with them. What these protect:

  - the rules an asisten sets hold after a restart, are saved field by field and refuse what makes no sense;
  - the round comes back after a restart in the SAME session, and only then: names and photos never outlive it;
  - a page built from older sources is noticed.

    python tools/uji_ronde.py
"""
from __future__ import annotations

import asyncio
import importlib
import json
import os
import pathlib
import sys
import tempfile
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from uji_kode_sesi import GAGAL, LULUS, cek, diam, muat_server  # noqa: E402


def muat(folder: pathlib.Path):
    """The server as it stands right after a start, writing only inside `folder`."""
    srv = muat_server(folder)
    srv.ATURAN_PATH = folder / "aturan.json"
    srv.RONDE_PATH = folder / "ronde.json"
    diam(srv.aturan_muat)
    diam(srv.jadwal_muat)
    return srv


def paket(srv, gid: int, rssi: int, seq: int = 1) -> None:
    srv.HUNT.on_beacon({"grup": gid, "seq": seq, "tx": "10:00:00:100"})
    srv.HUNT.on_hunter({"grup": gid, "seq": seq, "rssi": rssi, "snr": 9, "tx": "10:00:00:100",
                        "rx": "10:00:00:130"})


def aturan(folder: pathlib.Path) -> None:
    srv = muat(folder)
    h = srv.HUNT
    awal = dict(h.aturan)
    for nama, isi in [("di luar rentang", {"hening": 99}), ("bukan angka", {"tahan": "lama"}),
                      ("tak dikenal", {"apa": 1}), ("benar dan salah bersama", {"tahan": 1.5, "hening": 0}),
                      ("NaN", {"n": float("nan")}), ("bool", {"paket_min": True}), ("bukan objek", [1])]:
        ok, alasan = srv.aturan_ubah(isi)
        cek(f"aturan {nama}: ditolak, tidak ada yang berubah", not ok and bool(alasan) and h.aturan == awal)
    for nama, tangga in [("tidak menaik", [6, 6, 75, 180]), ("tiga angka", [6, 24, 75]), ("teks", "dekat"),
                         ("di luar rentang", [0, 24, 75, 180])]:
        cek(f"tangga {nama}: ditolak", not srv.aturan_ubah({"tangga": tangga})[0] and h.aturan == awal)

    cek("tangga mengikuti arena selama belum diatur", h.tangga() == [6, 24, 75, 180])
    srv.aturan_ubah({"arena_m": 100})
    cek("tangga arena 100 m", h.tangga() == [3, 8, 25, 60], str(h.tangga()))
    cek("tangga sendiri", srv.aturan_ubah({"tangga": [2, 5, 9, 20]})[0] and h.tangga() == [2, 5, 9, 20])
    srv.aturan_ubah({"hening": 6})
    cek("dua aturan yang disimpan terpisah sama-sama tersimpan",
        h.aturan["hening"] == 6 and h.aturan["tangga"] == [2, 5, 9, 20] and h.aturan["arena_m"] == 100)
    paket(srv, 1, -52)          # 4 m from -40 dBm at 1 m, n = 2
    cek("panas menurut tangga sendiri", h.heat(h.groups[1]) == "panas", h.heat(h.groups[1]))
    h.groups[1]["last_packet"] -= 5
    cek("hening 6 detik: 5 detik diam belum hilang", h.heat(h.groups[1]) == "panas")
    h.groups[1]["last_packet"] -= 2
    cek("hening 6 detik: 7 detik diam hilang", h.heat(h.groups[1]) == "hilang")

    paket(srv, 2, -45)
    h.calibrate(2)
    srv2 = muat(folder)
    cek("arena, aturan dan kalibrasi selamat dari restart",
        srv2.HUNT.aturan == h.aturan and srv2.HUNT.rssi_at_1m == h.rssi_at_1m == -45
        and srv2.HUNT.kalibrasi_pada == h.kalibrasi_pada is not None)
    srv2.aturan_ubah({"tangga": None, "hening": None})
    cek("null mengembalikan satu aturan ke bawaan",
        srv2.HUNT.aturan == {**srv2.ATURAN_BAWAAN, "arena_m": 100} and srv2.HUNT.tangga() == [3, 8, 25, 60])
    srv2.aturan_ubah({"rssi_1m": None})
    cek("kalibrasi bisa dikembalikan", srv2.HUNT.rssi_at_1m == srv2.RSSI_AT_1M and srv2.HUNT.kalibrasi_pada is None)
    srv2.aturan_ubah({"durasi_menit": 60})
    cek("panjang sesi ikut aturan", srv2.sesi_batas(4) == 3600, str(srv2.sesi_batas(4)))
    diam(lambda: asyncio.run(srv2.sesi_mulai(4)))
    srv2.JADWAL["mulai_pada"] -= 40 * 60
    ok, alasan = srv2.aturan_ubah({"durasi_menit": 30, "hening": 9})
    cek("sesi yang sudah 40 menit tidak bisa dipendekkan jadi 30: rondenya akan terhapus",
        not ok and alasan == "sesi sudah lebih lama dari itu" and srv2.HUNT.aturan["durasi_menit"] == 60
        and srv2.HUNT.aturan["hening"] != 9 and not srv2.sesi_jatuh_tempo(), str(srv2.HUNT.aturan))
    cek("45 menit masih boleh", srv2.aturan_ubah({"durasi_menit": 45})[0] and not srv2.sesi_jatuh_tempo())
    srv2.JADWAL["mulai_pada"] -= 60 * 60
    cek("aturan lain tetap bisa disimpan saat sesi sudah lewat waktunya", srv2.aturan_ubah({"hening": 9})[0])
    srv2.aturan_ubah({"sapuan_min": 6})
    cek("bingkai membawa aturan, bawaan, batas dan tangga",
        (m := srv2.HUNT.snapshot()["model"])["aturan"]["sapuan_min"] == 6 and m["bawaan"]["sapuan_min"] == 4
        and m["batas"]["sapuan_min"] == [3, 8, 1] and m["tangga"] == [3, 8, 25, 60])

    (folder / "aturan.json").write_text('{"aturan": {"hening": 99, "tahan": 2}, "rssi_1m": "x"}')
    srv3 = muat(folder)
    cek("berkas aturan yang rusak sebagian: yang sah dipakai, sisanya bawaan",
        srv3.HUNT.aturan == {**srv3.ATURAN_BAWAAN, "tahan": 2} and srv3.HUNT.rssi_at_1m == srv3.RSSI_AT_1M)
    (folder / "aturan.json").write_text("{")
    cek("berkas aturan rusak diabaikan", (s := muat(folder)).HUNT.aturan == s.ATURAN_BAWAAN)


def main_ronde(folder: pathlib.Path) -> None:
    srv = muat(folder)
    diam(lambda: asyncio.run(srv.sesi_mulai(4)))
    h = srv.HUNT
    for gid, rssi in [(1, -42), (2, -45), (3, -80)]:
        for seq in range(1, 6):
            paket(srv, gid, rssi, seq)
    h.started_at -= 600
    h.cuplik()
    srv.ronde_dir().mkdir(parents=True, exist_ok=True)
    (srv.ronde_dir() / "a.jpg").write_bytes(b"x")
    h.groups[2]["foto_riwayat"].append(f"{h.ronde}/a.jpg")
    h.confirm(1, paksa=True)
    h.claim(2, f"{h.ronde}/a.jpg")
    h.panggil[3] = time.monotonic() - 30
    h.sapuan[3] = {"arah": [-80.0] * 8, "terkuat": 2}
    h.pengumuman = {"id": 1, "teks": "Kumpul", "at": "x", "t": 1}
    srv.PERAN["999100000070"] = "pemandu"
    lama = h.snapshot()
    asyncio.run(srv.ronde_simpan())
    isi = (folder / "ronde.json").read_text()

    srv2 = muat(folder)
    cek("sesi yang sama: ronde dilanjutkan", diam(srv2.ronde_muat) is True)
    h2 = srv2.HUNT
    baru = h2.snapshot()
    pilih = lambda f, g: next(r for r in f["grup"] if r["grup"] == g)  # noqa: E731
    cek("yang sudah menang tetap menang", all(pilih(baru, 1)[k] == pilih(lama, 1)[k] for k in ("status", "durasi", "rank")))
    cek("klaim yang menunggu kembali beserta fotonya",
        [(k["grup"], k["foto"]) for k in baru["antrian"]] == [(2, f"{h.ronde}/a.jpg")] and h2.ronde == h.ronde)
    cek("kemajuan, sapuan, pengumuman, jejak dan podium kembali",
        baru["sapuan"] == json.loads(json.dumps(lama["sapuan"])) and baru["pengumuman"] == lama["pengumuman"]
        and h2.groups[3]["jejak"][0][0] == h.groups[3]["jejak"][0][0]
        and baru["penghargaan"]["podium"] == lama["penghargaan"]["podium"])
    cek("panggilan asisten tetap terbuka", 29 <= baru["panggil"].get("3", 0) <= 33, str(baru["panggil"]))
    cek("peran kembali", srv2.PERAN == {"999100000070": "pemandu"})
    cek("jam perburuan berjalan terus", 599 <= baru["berjalan"] <= 604, str(baru["berjalan"]))
    cek("papan dianggap terputus sampai mengirim lagi", not any(r["online"] or r["beacon"]["online"] for r in baru["grup"]))
    paket(srv2, 3, -80, 6)
    cek("papan yang mengirim lagi langsung berlanjut",
        (r := pilih(h2.snapshot(), 3))["online"] and r["diterima"] == 6 and r["hilang"] == 0)
    h2.confirm(2)
    cek("urutan temu berlanjut", h2.groups[2]["finish_seq"] == 2)
    cek("folder foto ronde lain disapu, ronde ini tinggal",
        (srv2.UPLOAD_DIR / "20200101-000000").mkdir(parents=True) is None
        and diam(lambda: asyncio.run(srv2.sapu_awal(True))) is None
        and [p.name for p in srv2.UPLOAD_DIR.iterdir()] == [h.ronde])

    # a gap measured by the wall clock: the PC itself restarted, so monotonic starts again
    data = json.loads(isi)
    data["disimpan"] -= 120
    for kunci in ("started_at",):
        data["hunt"][kunci] -= 120
    (folder / "ronde.json").write_text(json.dumps(data))
    srv3 = muat(folder)
    diam(srv3.ronde_muat)
    cek("jeda mati dua menit ikut terhitung", 719 <= srv3.HUNT.detik() <= 725, str(srv3.HUNT.detik()))

    for nama, ubah in [("sesi lain", lambda d: d.update(mulai_pada=1)), ("versi lain", lambda d: d.update(versi=0)),
                       ("rusak di dalam", lambda d: d["hunt"].update(groups={"x": 1}))]:
        data = json.loads(isi)
        ubah(data)
        (folder / "ronde.json").write_text(json.dumps(data))
        s = muat(folder)
        cek(f"{nama}: tidak dilanjutkan, berkasnya dibuang",
            diam(s.ronde_muat) is False and not s.HUNT.groups and not (folder / "ronde.json").exists())
    rusak = json.loads(isi)
    rusak["hunt"]["started_at"] = float("inf")
    (folder / "ronde.json").write_text(json.dumps(rusak))
    s = muat(folder)
    cek("angka tak hingga di berkas tidak menggagalkan server", diam(s.ronde_muat) is False)

    (folder / "ronde.json").write_text("{")
    s = muat(folder)
    cek("berkas rusak diabaikan", diam(s.ronde_muat) is False and not s.HUNT.groups)

    (folder / "ronde.json").write_text(isi)
    s = muat(folder)
    diam(s.ronde_muat)
    diam(lambda: asyncio.run(s.ronde_baru_dari_asisten()))
    cek("Ronde Baru membuang berkas dan foto", not (folder / "ronde.json").exists() and not s.HUNT.groups
        and not list((folder / "uploads").glob("*/*")))
    (folder / "ronde.json").write_text(isi)
    diam(lambda: asyncio.run(s.sesi_akhiri()))
    cek("sesi berakhir: berkasnya ikut hilang", not (folder / "ronde.json").exists())
    asyncio.run(s.ronde_simpan())
    cek("tanpa sesi tidak ada yang disimpan", not (folder / "ronde.json").exists())

    # a board may send any text as its hour
    s = muat(folder)
    diam(lambda: asyncio.run(s.sesi_mulai(4)))
    s.HUNT.on_beacon({"grup": 1, "seq": 1, "tx": "\ud800"})
    s.HUNT.on_hunter({"grup": 1, "seq": 1, "rssi": -50, "snr": 9, "tx": "\ud800", "rx": "\ud800"})
    asyncio.run(s.ronde_simpan())
    cek("teks yang tidak bisa ditulis utf-8 tetap tersimpan dan terbaca", (folder / "ronde.json").exists()
        and diam(muat(folder).ronde_muat) is True)
    folder.chmod(0o500)
    try:
        diam(lambda: asyncio.run(s.sesi_akhiri()))
        cek("folder yang tidak bisa ditulis: sesinya tetap berakhir", s.JADWAL["aktif"] is None)
        ok, alasan = diam(lambda: s.aturan_ubah({"hening": 7}))
        cek("aturan yang tidak tersimpan ke berkas tidak mengaku tersimpan", not ok and alasan == "berkas aturan gagal disimpan")
    finally:
        folder.chmod(0o700)


def usang(folder: pathlib.Path) -> None:
    srv = muat(folder)
    (folder / "src").mkdir()
    (folder / "src" / "a.js").write_text("1")
    srv.SRC_DIR = folder / "src"
    srv.INDEX_PATH = folder / "index.html"
    cek("tanpa halaman: usang", srv.halaman_usang())
    srv.INDEX_PATH.write_text(f'<meta name="hunt-src" content="{srv.sidik_sumber(srv.SRC_DIR)}">')
    cek("halaman dari sumber yang sama: tidak usang", not srv.halaman_usang())
    (folder / "src" / "a.js").write_text("2")
    cek("sumber berubah: usang", srv.halaman_usang())
    srv.SRC_DIR = folder / "tidak-ada"
    cek("tanpa folder sumber tidak ada yang bisa dibandingkan", not srv.halaman_usang())


def tempat(folder: pathlib.Path) -> None:
    """The PC's service gets a folder of its own from systemd; its user cannot write next to the code."""
    berkas = ("UPLOAD_DIR", "JADWAL_PATH", "BENIH_PATH", "ROSTER_PATH", "ATURAN_PATH", "RONDE_PATH", "KUNCI_PATH")
    kode = pathlib.Path(__file__).resolve().parent.parent
    for nama, isi, mau in (("diberi folder", str(folder), folder), ("tanpa folder", "", kode)):
        os.environ["STATE_DIRECTORY"] = isi
        srv = importlib.reload(importlib.import_module("server"))
        cek(f"{nama}: semua yang ditulis ada di sana", {getattr(srv, b).parent for b in berkas} == {mau})
        cek(f"{nama}: halaman tetap di samping kodenya", srv.SRC_DIR.parent == srv.INDEX_PATH.parent.parent == kode)
    del os.environ["STATE_DIRECTORY"]


if __name__ == "__main__":
    for uji in (aturan, main_ronde, usang, tempat):
        with tempfile.TemporaryDirectory() as tmp:
            uji(pathlib.Path(tmp))
    print(f"\n{len(LULUS)} lulus, {len(GAGAL)} gagal")
    for nama in GAGAL:
        print(f"  GAGAL: {nama}")
    sys.exit(1 if GAGAL else 0)
