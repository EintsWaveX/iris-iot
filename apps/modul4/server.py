"""
PERBURUAN LoRa IRIS — papan skor (Modul 4)
Perangkat: PC Server, di balik Cloudflare Tunnel (hunt.irisiotlab.com)

Satu proses melayani tiga hal sekaligus pada port yang sama:

    GET  /              halaman papan skor (berkas tunggal hasil build.py)
    GET  /roster.json   nama anggota kelompok sesi berjalan (TANPA NIM)
    GET  /jejak.json    jejak 1 Hz tiap kelompok + peristiwa, untuk tayangan ulang
    GET  /jejak.csv     jejak yang sama sebagai CSV, untuk diunduh asisten
    GET  /telemetri.json  baris per kelompok (mentah + RSSI halus, jarak, tren) untuk agent PC (loopback saja)
    GET  /ringkas.json  ringkasan perburuan per kelompok (status, anggota, peristiwa) untuk agent (loopback saja)
    GET  /foto/<berkas> foto klaim yang diunggah sebuah kelompok
    (roster, jejak, dan foto butuh kode papan: ?k=...)
    WS   /beacon        beacon melaporkan tiap nomor paket yang dipancarkan
    WS   /hunter        tiap hunter melaporkan RSSI paket yang tertangkap
    WS   /live          peramban, anggota kelompok, dan asisten

Server ini memakai paket `websockets` yang sama dengan Modul 2, sehingga
lingkungan virtual `~/venv-iris` yang sudah dibuat di sana cukup dipakai ulang:

    source ~/venv-iris/bin/activate
    python modul4/server.py

Keadaan perburuan seluruhnya disimpan di memori. Perburuan berikutnya cukup
dimulai ulang dengan tombol RESET pada papan skor, atau dengan menjalankan
ulang server ini.

Yang menyentuh cakram hanya ini, dan semuanya dibatasi:

    modul4/jadwal.json    rencana satu hari: empat sesi praktikum, tiap sesi
                        berisi kelompok beserta NIM dan nama anggotanya.
                        Selamat dari restart, supaya server yang mati di
                        tengah sesi tidak kehilangan daftarnya.
    modul4/aturan.json    Aturan dan kalibrasi yang disimpan di Ruang Kendali.
                        Bertahan sampai diubah lagi.
    modul4/ronde.json     ronde yang sedang berjalan: kemajuan, klaim, dan siapa
                        memegang NIM mana. Hanya dimuat lagi selama sesinya
                        masih sama, dan dihapus bersama sesinya.
    modul4/kunci.json     berapa kali kunci papan sudah diputar.
    modul4/uploads/       foto klaim ronde itu. Dihapus saat Ronde Baru dan saat
                        sesi berganti atau berakhir.

NIM adalah data pribadi dan diperlakukan sebagai rahasia server. Ia dipakai
untuk satu hal saja -- mencari kelompok seorang praktikan saat ia masuk --
dan tidak pernah ikut keluar lewat /roster.json maupun lewat bingkai 10 Hz.
Satu-satunya NIM yang pernah meninggalkan proses ini adalah NIM yang baru
saja diketik orangnya sendiri, dikembalikan kepada koneksi yang mengetiknya.

Catatan waktu: seluruh durasi di berkas ini memakai time.monotonic(), KECUALI
jadwal sesi, yang memakai time.time(). Monotonic tidak punya arti melintasi
restart, dan justru melintasi restart itulah gunanya berkas jadwal.
"""

from __future__ import annotations

import argparse
import asyncio
import gzip
import hashlib
import hmac
import ipaddress
import json
import math
import os
import pathlib
import re
import secrets
import shutil
import sys
import time
from datetime import datetime
from http import HTTPStatus
from urllib.parse import parse_qs, urlsplit

from websockets.asyncio.server import ServerConnection, serve
from websockets.datastructures import Headers
from websockets.exceptions import ConnectionClosed
from websockets.http11 import Response

HERE = pathlib.Path(__file__).resolve().parent
INDEX_PATH = HERE / "public" / "index.html"
SRC_DIR = HERE / "src"
# What this server writes: in the folder systemd made for the service (StateDirectory=), otherwise next to the code
DATA = pathlib.Path(os.environ.get("STATE_DIRECTORY") or HERE)

sys.path.insert(0, str(HERE))
from build import sidik_sumber  # noqa: E402  (the fingerprint build.py writes into the page)

HOST = "0.0.0.0"
PORT = 8080

# Jaringan perburuan, dipilih lab di situs IRIS (Server > Jaringan Modul 4):
#   internet : hotspot tiap ponsel kelompok, papan di hunt.irisiotlab.com lewat
#              tunnel (server hanya mendengar di 127.0.0.1)
#   iris_iot : PC membuat Wi-Fi IRIS_IOT, papan di http://192.168.4.1:8080
# Server tidak berubah perilaku (kode papan dan kunci kelompok tetap wajib di
# keduanya); mode ini hanya dikabarkan ke klien supaya kata-katanya cocok.
JARINGAN_PILIHAN = ("internet", "iris_iot")
JARINGAN = "internet"

# Papan skor digambar ulang pada laju tetap, terlepas dari seberapa sering
# hunter mengirim. Ingest dan render karena itu tidak saling menyeret.
BROADCAST_HZ = 10

# Sebuah hunter dianggap kehilangan sinyal bila sekian detik tidak ada paket
# beacon yang tertangkap olehnya, dan terputus bila soketnya tertutup.
SILENCE_SEC = 3.0

# Jari-jari arena: kira-kira sejauh mana hunter terjauh berangkat dari
# beacon. Seluruh tangga "panas/dingin" dan ambang pencalonan diturunkan dari
# angka ini, sehingga permainan yang sama berjalan baik di dalam satu ruangan
# maupun di lapangan terbuka selebar ratusan meter. Ubah lewat --arena.
ARENA_RADIUS_M = 300.0

# Batas jari-jari yang boleh diatur dari ruang kendali. Di bawah 10 m tangga
# panas sudah ditentukan lantainya saja; di atas 2000 m melewati MAX_RANGE_M.
ARENA_MIN_M = 10.0
ARENA_MAX_M = 2000.0

# Tangga panas, sebagai pecahan jari-jari arena. Lantai mutlaknya menjaga agar
# arena yang sangat kecil tidak menyusutkan "membara" menjadi setengah meter.
# Apa pun yang di luar anak tangga terakhir terbaca "dingin".
HEAT_LADDER = (
    ("membara", 0.02, 3.0),
    ("panas", 0.08, 8.0),
    ("hangat", 0.25, 20.0),
    ("sejuk", 0.60, 45.0),
)

# Daya pancar beacon, disalin dari BEACON_TX_POWER di dalam beacon.ino. Server
# tidak memakainya untuk berhitung; angka ini hanya ditampilkan pada lapisan
# fisik supaya papan skor dan sketsanya tidak bisa berbeda diam-diam.
BEACON_TX_DBM = 10

# ---------------------------------------------------------------------------
# Perkiraan jarak dari RSSI, memakai model log-distance path loss:
#
#     RSSI(d) = RSSI_1m - 10 * n * log10(d)   =>   d = 10^((RSSI_1m - RSSI)/(10n))
#
# Ini *perkiraan*, bukan pengukuran. Di dalam ruangan, pantulan dinding dan
# badan orang menggeser RSSI sampai belasan dB tanpa jaraknya berubah sedikit
# pun, sehingga angka meter di bawah selalu ditampilkan bersama rentang
# kemungkinannya. Tabel "RSSI versus jarak sebenarnya" pada jurnal ada justru
# untuk menguji seberapa jauh model ini meleset.
#
# RSSI_1m sebaiknya dikalibrasi di ruangan yang sebenarnya: pegang satu hunter
# tepat 1 meter dari beacon, lalu tekan tombol kalibrasi pada papan skor.
RSSI_AT_1M = -40.0
RSSI_1M_BAWAAN = RSSI_AT_1M        # or --rssi1m; what a forgotten calibration goes back to

# Rentang RSSI yang masuk akal untuk pembacaan 1 meter. Kalibrasi di luarnya
# ditolak: di bawah batas bawah hunter-nya pasti jauh, di atas batas atas
# antenanya menempel atau pembacaannya rusak.
RSSI_1M_MIN = -70.0
RSSI_1M_MAX = -15.0

# Eksponen path loss. 2.0 = ruang bebas dan lapangan terbuka; 2.5-3.5 =
# ruangan dengan sekat dan perabot; makin besar berarti sinyal makin cepat
# melemah terhadap jarak.
#
# Menurunkan n MEMPERBESAR jarak yang dilaporkan untuk RSSI yang sama, dan
# tangga panas dinyatakan dalam jarak -- jadi n dan ARENA_RADIUS_M harus
# digeser bersama-sama. Pada -90 dBm: n=2.5 melaporkan 100 m, n=2.0
# melaporkan 316 m. Perburuan ini dimainkan di lapangan terbuka, sehingga
# 2.0 adalah tebakan awal yang benar; ubah lewat --n bila ternyata meleset.
PATH_LOSS_N = 2.0

# Ketidakpastian RSSI yang dipakai untuk melebarkan rentang jaraknya. Karena
# modelnya logaritmik, lebar rentang dalam meter tumbuh sebanding dengan
# jaraknya sendiri: +-6 dB berarti kali 1,7 ke dua arah, jadi "10 m" berarti
# 6-17 m sedangkan "800 m" berarti 460-1390 m. Itu bukan kerusakan, itu memang
# sebanyak itulah yang diketahui RSSI pada jarak sejauh itu.
RSSI_UNCERTAINTY_DB = 6.0

# Batas atas perkiraan jarak, semata-mata supaya satu paket aneh tidak
# melaporkan angka yang mustahil. Batas jangkauan yang sebenarnya ditentukan
# oleh daya pancar beacon dan tembok di antaranya, bukan oleh angka ini.
MAX_RANGE_M = 2000.0

# ---------------------------------------------------------------------------
# Identitas dan wewenang
#
# Sampai revisi ini papan skor sama sekali tidak punya gagasan "siapa yang
# sedang melihat". Siapa pun di hotspot dapat mengakhiri permainan. Sekarang
# ada tiga peran: tamu (hanya menonton), anggota (satu kelompok, boleh
# mengklaim untuk kelompoknya sendiri), dan asisten (memegang token).
# ---------------------------------------------------------------------------

# Abjad token tanpa huruf/angka yang mudah tertukar saat dibacakan di lapangan:
# tanpa 0/O, 1/I/L, 2/Z, 5/S, 8/B.
TOKEN_ALPHABET = "ACDEFGHJKLMNPQRTUVWXY34679"
TOKEN_LEN = 6
MAX_GAGAL_TOKEN = 5      # percobaan token salah per koneksi sebelum ditutup

# Papan ini disajikan lewat internet (hunt.irisiotlab.com, lewat tunnel), bukan
# lagi hotspot tertutup. Tiga pagar menggantikan "hanya yang ada di hotspot":
#   kode papan  delapan huruf yang ikut di tautan dari situs IRIS; tanpanya NIM
#               tidak bisa dicoba dan /roster.json tertutup
#   per IP      kegagalan (token, kode, NIM) dihitung per alamat peramban yang
#               sebenarnya, bukan per koneksi, jadi menyambung ulang tidak
#               mengosongkan hitungannya
#   loopback    rute khusus agent PC hanya dilayani agent itu sendiri
# Kode yang benar selalu diterima, juga dari alamat yang sedang diblokir (satu
# alamat dipakai seluruh kampus), jadi panjangnya sendiri yang menahan tebakan.
KODE_LEN = 8
# Papan Beacon dan Hunter membawa kunci per kelompok di tiap pesannya ("k").
# Kuncinya ditampilkan situs IRIS di langkah Perburuan dan ditempel kelompok ke
# HUNT_KEY di sketsanya, jadi orang luar (dan kelompok lain) tidak bisa
# menyuntikkan pembacaan untuk sebuah kelompok.
KUNCI_LEN = 8
KUNCI_MAKS_GRUP = 10        # kelompok yang kuncinya dilaporkan ke situs
MAX_KUNCI_SALAH = 50        # pesan papan berkunci salah per soket sebelum ditutup
KUNCI_SALAH_DETIK = 10.0    # berapa lama "kunci salah" tampak di papan skor
KUNCI_BALAS_DETIK = 5.0     # jeda antar balasan "kunci salah" ke papan yang sama
WAKTU_MAKS_SOKET = 30       # permintaan waktu yang dilayani per soket papan
PAPAN_SENYAP_SEC = 25.0     # tanpa laporan status selama ini, papan dianggap mati
PAPAN_PERAN = ("hunter", "beacon")
PAPAN_JAM = ("ntp", "papan", "-")   # dari mana jam papan: NTP, papan skor, belum ada
GAGAL_IP_MAKS = 15          # kegagalan per alamat dalam jendelanya sebelum diblokir
GAGAL_IP_JENDELA = 600.0    # detik
KONEKSI_IP_MAKS = 40        # soket penonton terbuka per alamat
LOOPBACK = ("127.0.0.1", "::1")
# Tanda bahwa sebuah permintaan lewat tunnel/proxy, bukan dari agent di PC ini
HEADER_PROXY = ("cf-connecting-ip", "cf-ray", "x-forwarded-for",
                "x-real-ip", "forwarded")

PERAN_TAMU = "tamu"
PERAN_ANGGOTA = "anggota"
PERAN_ASISTEN = "asisten"

# Perintah yang hanya boleh dijalankan asisten.
AKSI_ASISTEN = frozenset({
    "konfirmasi", "tolak", "kalibrasi", "reset",
    # jadwal_baca ikut di sini, bukan karena ia mengubah sesuatu, melainkan
    # karena ia MEMBACA sesuatu: rencana lengkap beserta NIM tiap praktikan.
    # Itu satu-satunya jalan keluar NIM selain balasan "masuk" kepada orang
    # yang baru saja mengetikkan NIM-nya sendiri.
    "jadwal_set", "jadwal_baca", "jadwal_hapus", "sesi_mulai", "sesi_akhiri",
    # Mission control: menutup panggilan sebuah kelompok, mengumumkan ke
    # semua ponsel, dan memutar hitung mundur di proyektor.
    "panggil_selesai", "pengumuman", "aba_aba",
    # Jari-jari arena dari ruang kendali, tanpa menyalakan ulang server.
    "arena",
    # Semua angka perburuan lainnya (ATURAN_BATAS), dan melupakan kalibrasi.
    "aturan",
    # Melepas NIM yang macet di ponsel lain, dan memutar kunci papan semua
    # kelompok (papan harus diunggah ulang sesudahnya).
    "lepas_nim", "kunci_baru",
})

# ---------------------------------------------------------------------------
# Permainan: peran, sinyal tim, sapuan, jejak
# ---------------------------------------------------------------------------

# Peran lunak di dalam satu kelompok. Tidak ada yang dikunci: setiap ponsel
# tetap melihat seluruh perburuan, peran hanya menentukan apa yang tampil
# paling atas. Huruf tunggalnya dipakai di bingkai 10 Hz supaya ringkas.
PERAN_TIM = {"pemandu": "p", "pengintai": "i", "operator": "o"}

# Empat sinyal teks siap pakai. Hanya sampai ke kelompok itu sendiri dan ke
# asisten, tidak pernah ke proyektor maupun kelompok lain.
PING_KODE = frozenset({"ke_sini", "naik", "tunggu", "cek_klaim"})
PING_JEDA_SEC = 3.0            # satu sinyal per koneksi per sekian detik
PING_RIWAYAT = 5               # sinyal terakhir yang disimpan per kelompok

MAX_PENGUMUMAN = 140

# Sapuan 8 arah: RSSI halus per arah. Di luar rentang ini bukan pembacaan
# SX1276 yang sah, dan sapuan dengan kurang dari 4 arah tidak berarti apa-apa.
SAPUAN_ARAH = 8
SAPUAN_MIN_TERISI = 4
SAPUAN_RSSI_MIN = -140.0
SAPUAN_RSSI_MAX = 0.0

# Jejak untuk tayangan ulang: satu cuplikan per detik per kelompok, cukup
# untuk satu sesi penuh (150 menit = 9000 detik).
JEJAK_CAP = 9000
JEJAK_PERISTIWA_CAP = 2000
JEJAK_KIND = frozenset({
    "zona", "klaim", "tolak", "ditemukan", "sapuan", "salip", "panggil",
})

# Titik jangkar kurva logaritmik yang sama dengan reach() di sense.js.
REACH_D0_M = 3.0

# jarak_awal adalah median jarak sepanjang sekian detik pertama sebuah
# kelompok melapor. Kemajuan dihitung terhadapnya, sehingga lima kelompok
# yang berangkat dari lima jarak berbeda tetap dapat dibandingkan secara adil.
AWAL_JENDELA_SEC = 10

# Urutan tangga panas sebagai angka, untuk peristiwa "masuk zona".
HEAT_LEVEL = {"hilang": 0, "dingin": 1, "sejuk": 2, "hangat": 3,
              "panas": 4, "membara": 5}

# Salip: urutan kemajuan (dihaluskan) dibandingkan tiap sekian detik, dan
# pasangan yang sama tidak diumumkan lagi sebelum jedanya lewat.
SALIP_TIAP_SEC = 20
SALIP_JEDA_SEC = 180
SALIP_SELISIH = 0.015

# ---------------------------------------------------------------------------
# Unggahan foto klaim
# ---------------------------------------------------------------------------

UPLOAD_DIR = DATA / "uploads"
MAX_FOTO_BYTES = 512 * 1024        # peramban sudah mengecilkan ke ~300 KB
MAX_FOTO_PER_GRUP = 8
MAX_FOTO_TOTAL = 200               # pagar keras: 200 x 512 KB = 100 MB
UNGGAH_BASI_SEC = 30.0             # header tanpa bingkai biner dianggap batal

MIME_FOTO = {"image/jpeg": ".jpg", "image/webp": ".webp"}
TIPE_FOTO = {".jpg": "image/jpeg", ".webp": "image/webp"}
# Beberapa bait pertama yang harus cocok, supaya berkas yang salah jenis
# tertolak sebelum ditulis.
SNIFF_FOTO = {".jpg": bytes.fromhex("ffd8ff"), ".webp": b"RIFF"}

# Nama berkas dibangkitkan server, jadi daftar putihnya boleh sangat ketat.
# Tidak ada titik selain pemisah ekstensi, tidak ada garis miring, tidak ada
# huruf besar -- sehingga "..", "." dan "%2e%2e" semuanya gagal.
FOTO_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}\.(?:jpg|webp)$")
RONDE_RE = re.compile(r"^\d{8}-\d{6}$")

# Batas ukuran bingkai WebSocket. Ini pagar protokol, bukan batas foto: batas
# foto yang sebenarnya MAX_FOTO_BYTES, ditegakkan di lapisan aplikasi supaya
# pesan galatnya terbaca manusia. Jangan dinaikkan -- nilainya berlaku untuk
# seluruh server, termasuk /hunter dan /beacon yang bingkainya ratusan bait.
WS_MAX_SIZE = 1 << 20

# ---------------------------------------------------------------------------
# Rencana satu hari: empat sesi praktikum
#
# Praktikum berjalan empat sesi sehari dengan praktikan yang berbeda-beda.
# Asisten mengetik keempatnya sekali di pagi hari; server yang memutuskan
# sesi mana yang sedang berjalan, dan membersihkan ronde sebelumnya saat
# giliran berpindah.
#
# Jam mulai bawaan berjarak tiga jam, sedangkan satu sesi dibatasi 150 menit.
# Dua aturan yang diminta -- "bersih 150 menit setelah mulai" dan "bersih 30
# menit sebelum sesi berikutnya" -- karenanya jatuh pada detik yang sama.
# akhir() di bawah memakai min() dari keduanya, sehingga keduanya tetap
# benar seandainya jam mulainya kelak dirapatkan.
# ---------------------------------------------------------------------------

JADWAL_PATH = DATA / "jadwal.json"
# Benih acak kode sesi ini (lihat "kode yang berganti" di bawah). Berkas sendiri,
# bukan bagian jadwal.json, supaya menghapus jadwal tidak menghapus kodenya.
BENIH_PATH = DATA / "benih.json"
ROSTER_PATH = DATA / "roster.json"   # berkas v1; dibuang bila ditemukan
# Ditulis oleh agent PC (Stage 18) dari respons denyut jantungnya
# sendiri -- lihat pc/agent/agent.py dan apps/web/api/agent/index.ts's
# jadwalModul4Hari(). Bukan di bawah /home karena systemd unit agent
# memasang ProtectHome=true.
# What an asisten set (arena, ladder, limits, calibration) and the running round, so
# that a restart in the middle of a session loses neither. ronde.json holds names, so
# it goes with the round: it never outlives the session (see ronde_bersih).
ATURAN_PATH = DATA / "aturan.json"
RONDE_PATH = DATA / "ronde.json"
RONDE_SIMPAN_SEC = 10.0            # a claim or a ruling is written at once
JADWAL_IMPOR_PATH_BAWAAN = pathlib.Path("/var/lib/iris-agent/bagi/jadwal-modul4.json")
JADWAL_IMPOR_PATH = JADWAL_IMPOR_PATH_BAWAAN  # dapat diganti lewat --jadwal-impor
JADWAL_IMPOR_MTIME: float | None = None
IMPOR_ULANG = False                # ada sesi yang ditolak: coba lagi walau berkasnya sama
IMPOR_GALAT: dict = {}             # sesi -> alasan terakhir yang sudah dicatat ke konsol
JADWAL_MULAI = ("06:30", "09:30", "12:30", "15:30")
SESI_DURASI_SEC = 150 * 60         # batas satu sesi praktikum
SESI_JEDA_SEC = 30 * 60            # bersih selambatnya sekian sebelum sesi berikut
SESI_SAPU_SEC = 10.0               # denyut pemeriksa pergantian sesi
JAM_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")

MAX_NAMA_LEN = 40
MAX_ANGGOTA = 12
MAX_GRUP_ID = 99

# NIM dibiarkan alfanumerik, bukan angka saja: kampus lain memakai huruf, dan
# gagal keras di sini akan tampak seperti "papan skornya rusak" di lapangan.
NIM_RE = re.compile(r"^[A-Za-z0-9]{4,20}$")
MAX_GAGAL_MASUK = 12               # percobaan NIM tak dikenal per koneksi
# NIM salah dihitung terpisah dari tebakan token: satu
# hotspot dipakai bersama satu kelompok (bahkan satu kampus), dan satu anggota
# yang salah ketik tidak boleh mengunci semua orang di alamat yang sama.
GAGAL_NIM_IP_MAKS = 60

# ---------------------------------------------------------------------------
# Penghargaan
# ---------------------------------------------------------------------------

# Kelompok yang baru tersambung lima detik tidak boleh memenangkan "tautan
# terandal" dengan 0% kehilangan yang belum teruji. Pada jeda beacon 200 ms,
# 200 paket kira-kira 40 detik penerimaan.
MIN_PAKET_PENGHARGAAN = 200
JENDELA_PENDEKAT_SEC = 8.0         # jendela laju mendekat
JENDELA_PENDEKAT_MAX = 20.0        # di atas ini jendelanya melintasi putusnya sinyal
LAJU_MIN_DB_S = 0.3                # di bawah ini bukan mendekat, hanya derau

# Riwayat RSSI per kelompok. Pada 5 paket/detik, 160 cuplikan ~32 detik --
# cukup panjang untuk menampung jendela laju mendekat di atas dengan sisa.
HISTORY_CAP = 160

# Penapis RSSI di PC (2026-11-13). Hunter lama menghaluskan dengan median lima paket
# lalu EWMA 0,25: sesudah langkah 20 dB, angkanya baru sampai ke nilai baru kira-kira
# delapan paket kemudian, 4 detik pada 2 paket/detik, dan pemain menunggu selama itu
# untuk melihat jarak berubah. Penapis di bawah menerima RSSI mentah dari hunter dan
# sampai dalam sekitar tiga paket, dengan derau dataran yang sama. Angka-angkanya
# dipilih dengan tools/sim_penapis.py (derau 3 dB, 200 percobaan).
PENAPIS_LANTAI = 0.15              # gain saat sinyal diam
PENAPIS_LANGIT = 0.85              # gain tertinggi saat sinyal melompat
PENAPIS_SKALA = 0.05               # tambahan gain per dB selisih di atas 2 dB
PENAPIS_LONCAT_DB = 8.0            # selisih yang dianggap langkah sungguhan, bukan pudar


class PenapisRssi:
    """Menghaluskan RSSI mentah satu hunter: median tiga paket, lalu gain yang naik
    bersama selisihnya.

    Median tiga membuang satu paket yang pudar sendirian. Gain kecil (0,15) meredam
    derau saat orangnya diam; gain naik 0,05 per dB selisih di atas 2 dB sampai 0,85,
    jadi langkah besar cepat terikuti. Dua selisih berturut-turut di atas ambang pada
    arah yang sama dianggap langkah sungguhan (orangnya berjalan), dan taksiran langsung
    pindah ke nilai baru.
    """

    def __init__(self) -> None:
        self.x: float | None = None
        self.jendela: list[float] = []
        self.arah = 0
        self.berturut = 0

    def tambah(self, mentah: float) -> float:
        self.jendela = (self.jendela + [mentah])[-3:]
        tengah = sorted(self.jendela)[len(self.jendela) // 2]
        if self.x is None:
            self.x = float(tengah)
            return self.x
        selisih = tengah - self.x
        if abs(selisih) >= PENAPIS_LONCAT_DB:
            arah = 1 if selisih > 0 else -1
            self.berturut = self.berturut + 1 if arah == self.arah else 1
            self.arah = arah
            if self.berturut >= 2:
                self.x, self.berturut = float(tengah), 0
                return self.x
        else:
            self.arah = self.berturut = 0
        gain = clamp(PENAPIS_LANTAI + PENAPIS_SKALA * (abs(selisih) - 2.0), PENAPIS_LANTAI, PENAPIS_LANGIT)
        self.x += gain * selisih
        return self.x


# Every number an asisten may change in Ruang Kendali. `tangga` (four growing distances
# in metres, from membara to sejuk) is None as long as HEAT_LADDER computes it from the arena.
ATURAN_BAWAAN: dict = {
    "arena_m": ARENA_RADIUS_M,
    "n": PATH_LOSS_N,
    "tangga": None,
    "hening": SILENCE_SEC,
    "paket_min": MIN_PAKET_PENGHARGAAN,
    "sapuan_detik": 4,
    "sapuan_min": SAPUAN_MIN_TERISI,
    "jeda_sinyal": PING_JEDA_SEC,
    "tahan": 1.0,
    "durasi_menit": SESI_DURASI_SEC / 60,
}
# (lowest, highest, step of the stepper)
ATURAN_BATAS = {
    "arena_m": (ARENA_MIN_M, ARENA_MAX_M, 50),
    "n": (1.5, 4.0, 0.1),
    "tangga": (1, ARENA_MAX_M, 1),
    "hening": (2, 15, 1),
    "paket_min": (0, 2000, 50),
    "sapuan_detik": (2, 10, 1),
    "sapuan_min": (3, SAPUAN_ARAH, 1),
    "jeda_sinyal": (0, 30, 1),
    "tahan": (0.5, 3.0, 0.5),
    "durasi_menit": (15, 300, 5),
}


def aturan_bersih(isi) -> dict | None:
    """The rules in `isi`, checked; None when any of them makes no sense."""
    if not isinstance(isi, dict):
        return None
    bersih: dict = {}
    for kunci, nilai in isi.items():
        if kunci not in ATURAN_BATAS:
            return None
        rendah, tinggi, _ = ATURAN_BATAS[kunci]
        try:
            if nilai is None:
                bersih[kunci] = ATURAN_BAWAAN[kunci]
            elif kunci == "tangga":
                bersih[kunci] = [round(_desimal(x, rendah, tinggi), 1) for x in nilai]
                if len(nilai) != len(HEAT_LADDER) or any(a >= b for a, b in zip(bersih[kunci], bersih[kunci][1:])):
                    return None
            else:
                bersih[kunci] = round(_desimal(nilai, rendah, tinggi), 2)
        except (TypeError, ValueError, OverflowError):
            return None
    return bersih


def timestamp() -> str:
    """Jam dinding PC dalam format HH:MM:SS:MS."""
    now = datetime.now()
    return f"{now:%H:%M:%S}:{now.microsecond // 1000:03d}"


def _bulat(nilai, rendah: int, tinggi: int) -> int:
    """Bilangan bulat dari sebuah medan pesan papan, atau ValueError.

    Papan membawa teks dari paket LoRa yang bisa rusak di udara, dan null,
    teks, atau angka tak hingga di sini dulu mematikan koneksi papan itu
    (pengecualian yang lolos dari handle() menutup soket dengan kode 1011).
    Karena itu setiap angka dibaca dan diperiksa lebih dulu, sebelum keadaan
    apa pun berubah.
    """
    if nilai is None or isinstance(nilai, bool):
        raise ValueError("bukan angka")
    angka = int(nilai)   # TypeError/ValueError/OverflowError bila rusak
    if not rendah <= angka <= tinggi:
        raise ValueError("di luar rentang")
    return angka


def _desimal(nilai, rendah: float, tinggi: float) -> float:
    """Seperti _bulat, untuk bilangan desimal; menolak NaN dan tak hingga."""
    if nilai is None or isinstance(nilai, bool):
        raise ValueError("bukan angka")
    angka = float(nilai)
    if not math.isfinite(angka) or not rendah <= angka <= tinggi:
        raise ValueError("di luar rentang")
    return angka


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def ronde_baru() -> str:
    """Penanda ronde untuk folder foto, mis. 20260919-141530."""
    return f"{datetime.now():%Y%m%d-%H%M%S}"


class Hunt:
    """Seluruh keadaan satu ronde perburuan."""

    def __init__(self) -> None:
        # Keduanya adalah sifat ruangan, bukan sifat satu ronde, jadi
        # sengaja tidak disentuh oleh reset(): menekan "Sesi baru" di antara
        # dua ronde tidak boleh membuang kalibrasi 1 meter yang sudah diambil.
        self.aturan = dict(ATURAN_BAWAAN)
        self.rssi_at_1m = RSSI_AT_1M
        # Kesehatan papan (Wi-Fi, jam, soket) menurut laporan status tiap papan.
        # Soketnya hidup melewati "Ronde baru", jadi reset() tidak menyentuhnya.
        self.papan: dict[int, dict[str, dict]] = {}
        # Soket papan yang sedang terbuka per (kelompok, peran). Soket lama yang
        # mati belakangan (ping 40 detik) tidak boleh menandai papan offline selagi
        # soket baru dari papan yang sama sudah mengirim.
        self.soket: dict[tuple[int, str], int] = {}
        # Jam dinding (YYYY-MM-DD HH:MM) kalibrasi terakhir; None = bawaan.
        self.kalibrasi_pada: str | None = None
        self.reset()

    def reset(self) -> None:
        self.groups: dict[int, dict] = {}
        self.started_at: float | None = None
        # Once every group that has ever joined has found its own target
        # (see confirm()), the round is over and round_ended_at freezes
        # elapsed(). There is no single self.found_by any more -- five
        # independent pairs finish independently, at their own times.
        self.round_ended_at: float | None = None
        self.finish_seq = 0
        # Kelompok yang papannya baru saja mengirim kunci salah (waktu monotonic),
        # supaya layar "menunggu hunter" bisa menyebut sebabnya
        self.kunci_salah: dict[int, float] = {}
        self.simpan_segera = False   # a claim or a ruling: ronde.json is written at once
        self.events: list[dict] = []
        self.rev = 0

        # Antrean klaim. Nomor urut naik terus sepanjang ronde, sehingga
        # asisten selalu meninjau menurut urutan pengajuan.
        self.klaim_seq = 0

        # Penghargaan dibekukan begitu pemenang disahkan. confirm() tidak
        # memegang baris yang sudah terurut, jadi ia hanya menaikkan bendera
        # dan snapshot() berikutnya yang membekukan.
        self.penghargaan_beku: dict | None = None
        self.bekukan = False

        # Satu ronde, satu folder foto.
        self.ronde = ronde_baru()

        # Permainan. Semuanya milik satu ronde, jadi "Ronde baru" dan
        # pergantian sesi membuang seluruhnya bersama foto-fotonya.
        self.pings: dict[int, list[dict]] = {}
        self.ping_seq = 0
        self.panggil: dict[int, float] = {}
        self.sapuan: dict[int, dict] = {}
        self.pengumuman: dict | None = None
        self.pengumuman_seq = 0
        self.jejak_peristiwa: list[dict] = []
        self.salip_ema: dict[int, float] = {}
        self.salip_urut: list[int] | None = None
        self.salip_akhir: dict[str, int] = {}
        self.cuplik_terakhir = -1

    # -- catatan peristiwa ------------------------------------------------

    def detik(self) -> int:
        """Detik sejak perburuan dimulai; 0 sebelum ada yang memancar."""
        return self.elapsed() if self.started_at is not None else 0

    def note(self, kind: str, group: int | None = None, **extra) -> None:
        """Satu baris untuk lajur notifikasi pada papan skor.

        "t" adalah detik perburuan, supaya tayangan ulang dapat menaruh
        peristiwa yang sama di sumbu waktunya sendiri. Jam dinding "at"
        tetap ada untuk toast dan untuk kunci penghapus duplikat di klien.
        """
        entry = {"kind": kind, "grup": group, "at": timestamp(),
                 "t": self.detik(), **extra}
        self.events.append(entry)
        del self.events[:-40]
        if kind in JEJAK_KIND:
            self.jejak_peristiwa.append(entry)
            del self.jejak_peristiwa[:-JEJAK_PERISTIWA_CAP]
        if kind in ("klaim", "tolak", "ditemukan"):
            self.simpan_segera = True
        self.rev += 1

    # -- masukan dari perangkat -------------------------------------------

    def group_slot(self, gid: int) -> dict:
        slot = self.groups.get(gid)
        if slot is None:
            slot = {
                "grup": gid,
                "rssi": None,
                "halus": None,
                "snr": None,
                "best": None,
                "trend": 0.0,
                "seq": 0,
                "first_seq": None,
                "diterima": 0,
                "tx": None,
                "rx": None,
                "delay_ms": None,
                "connected": True,
                "last_packet": time.monotonic(),
                "connected_at": time.monotonic(),
                "history": [],

                # Keadaan klaim. "ditolak" diperlakukan persis seperti
                # "memburu" oleh penjaga klaim, sehingga tidak menambah aturan
                # apa pun -- gunanya hanya supaya antarmuka bisa menampilkan
                # alasan penolakan tanpa perlu bendera kedua.
                "status": "memburu",
                "klaim_ke": 0,
                "klaim_urut": None,
                "klaim_at": None,
                "klaim_foto": None,
                "klaim_jarak": None,
                "klaim_rssi": None,
                "tolak_alasan": None,
                "foto_riwayat": [],

                # Laju mendekat terbaik sepanjang ronde, dB/detik.
                "laju_terbaik": 0.0,
                # Delay terbaik (terpendek) sepanjang ronde, milidetik --
                # dipakai penghargaan "tautan_tercepat", lihat penghargaan().
                "delay_terbaik": None,

                # Sisi BEACON pasangan ini. Setiap kelompok memburu targetnya
                # SENDIRI, jadi beacon dan hunter sebuah pasangan berbagi satu
                # slot di sini alih-alih dua struktur paralel.
                "beacon_online": False,
                "beacon_seq": 0,
                "beacon_tx": None,
                "beacon_last": None,

                # Diisi saat confirm() mengesahkan kelompok ini menemukan
                # targetnya sendiri. finish_seq menaik terus sepanjang ronde,
                # jadi ia adalah urutan waktu temu yang dipakai penghargaan()
                # dan HUD -- tidak seperti RSSI, ini sah dibandingkan antar
                # kelompok karena tidak bergantung pada di mana target
                # masing-masing disembunyikan.
                "found_at": None,
                "finish_seq": None,
                "durasi": None,

                # Jejak 1 Hz untuk tayangan ulang: (detik, jarak_m,
                # kemajuan, tingkat panas). Lihat cuplik().
                "jejak": [],
                "awal": [],
                "awal_mulai": None,
                "jarak_awal": None,
                "heat_max": None,
            }
            self.groups[gid] = slot
            self.note("bergabung", gid)
        return slot

    def on_beacon(self, msg: dict) -> None:
        gid = int(msg["grup"])
        seq = _bulat(msg.get("seq", 0), 0, 2 ** 31)   # diperiksa sebelum apa pun berubah
        slot = self.group_slot(gid)
        slot["beacon_online"] = True
        slot["beacon_seq"] = seq
        slot["beacon_tx"] = msg.get("tx")
        slot["beacon_last"] = time.monotonic()

        if self.started_at is None:
            self.started_at = time.monotonic()
            self.note("mulai")
        self.rev += 1

    def on_hunter(self, msg: dict) -> None:
        gid = int(msg["grup"])
        # Semua angka dibaca dan diperiksa DULU. Medan yang rusak (null, teks,
        # NaN) membatalkan seluruh pesan tanpa menyentuh keadaan kelompok.
        seq = _bulat(msg.get("seq", 0), 0, 2 ** 31)
        rssi = _bulat(msg.get("rssi", 0), -200, 50)
        snr = _desimal(msg.get("snr", 0), -100.0, 100.0)
        halus_pesan = _desimal(msg.get("halus", 0), -200.0, 50.0)
        slot = self.group_slot(gid)

        # Hunter yang tersambung lebih dulu daripada beacon-nya (Wi-Fi beacon
        # sedang rewel) tetap memulai jam perburuan. Tanpa ini ronde itu
        # tidak punya jejak sama sekali, karena cuplik() menunggu started_at.
        if self.started_at is None:
            self.started_at = time.monotonic()
            self.note("mulai")

        was_silent = self._silent(slot)

        slot["seq"] = seq
        if slot["first_seq"] is None:
            slot["first_seq"] = slot["seq"]
        slot["rssi"] = rssi
        # RSSI halus dihitung di sini dari RSSI mentah, bukan dipakai dari hunter: penapis
        # hunter lama butuh sekitar 4 detik untuk mengikuti langkah. Sesudah hening panjang
        # taksirannya dimulai lagi dari paket pertama. Tanpa "rssi" (pesan yang tidak biasa)
        # nilai halus kiriman hunter dipakai apa adanya.
        if "rssi" in msg:
            if was_silent or slot.get("penapis") is None:
                slot["penapis"] = PenapisRssi()
            slot["halus"] = round(slot["penapis"].tambah(float(slot["rssi"])), 1)
        else:
            slot["halus"] = halus_pesan
        slot["snr"] = snr
        slot["tx"] = msg.get("tx")
        slot["rx"] = msg.get("rx")
        slot["diterima"] += 1
        slot["last_packet"] = time.monotonic()
        slot["connected"] = True

        slot["delay_ms"] = self._delay_ms(msg.get("tx"), msg.get("rx"))
        if slot["delay_ms"] is not None:
            if slot["delay_terbaik"] is None or slot["delay_ms"] < slot["delay_terbaik"]:
                slot["delay_terbaik"] = slot["delay_ms"]

        if slot["best"] is None or slot["halus"] > slot["best"]:
            slot["best"] = slot["halus"]

        # Kecenderungan dihitung dari beda nilai halus terhadap satu detik
        # yang lalu: itulah yang dipakai pemain, bukan angka mutlaknya.
        history = slot["history"]
        history.append((time.monotonic(), slot["halus"]))
        del history[:-HISTORY_CAP]

        # Laju mendekat dipantau sebagai maksimum berjalan, bukan dihitung
        # ulang di akhir: riwayatnya terpotong, jadi sprint terbaik sebuah
        # kelompok bisa saja sudah keluar dari jendela saat ronde berakhir.
        slot["laju_terbaik"] = max(slot["laju_terbaik"], self._laju(history))
        slot["trend"] = self._trend(history)

        if was_silent:
            self.note("kembali", gid)
        self.rev += 1

    def on_papan(self, peran: str, gid: int, msg: dict) -> None:
        """Laporan kesehatan satu papan (tiap ~10 detik), bukan data permainan.

        Berguna karena sebuah hunter yang tersambung tetapi tidak mendengar
        beacon-nya tampak persis seperti hunter yang mati; dengan laporan ini
        asisten melihat papan mana yang hidup, seberapa kuat Wi-Fi-nya, dari
        mana jamnya, dan berapa kali soketnya putus. Nilai yang rusak
        dibuang satu per satu, tidak membatalkan laporannya.
        """
        if peran not in PAPAN_PERAN:
            return

        def aman(baca, *arg):
            try:
                return baca(*arg)
            except (TypeError, ValueError, OverflowError):
                return None

        jam = msg.get("jam")
        self.papan.setdefault(gid, {})[peran] = {
            "wifi": aman(_bulat, msg.get("wifi"), -127, 0),
            "jam": jam if jam in PAPAN_JAM else None,
            "naik": aman(_bulat, msg.get("naik"), 0, 10 ** 9),
            "mem": aman(_bulat, msg.get("mem"), 0, 10 ** 9),
            "putus": aman(_bulat, msg.get("putus"), 0, 10 ** 9),
            "terlihat": time.monotonic(),
        }
        self.rev += 1

    def papan_ringkas(self) -> dict:
        """Kesehatan papan per kelompok untuk bingkai siaran."""
        now = time.monotonic()
        keluar: dict[str, dict] = {}
        for gid, peran_map in self.papan.items():
            baris = {}
            for peran, info in peran_map.items():
                baris[peran] = {
                    "online": (now - info["terlihat"]) < PAPAN_SENYAP_SEC,
                    **{k: v for k, v in info.items() if k != "terlihat"},
                }
            keluar[str(gid)] = baris
        return keluar

    # -- turunan ----------------------------------------------------------

    @staticmethod
    def _delay_ms(tx: str | None, rx: str | None) -> int | None:
        """Selisih dua cap waktu HH:MM:SS:MS, dalam milidetik."""
        if not tx or not rx:
            return None
        try:
            def ms(stamp: str) -> int:
                h, m, s, milli = (int(part) for part in stamp.split(":"))
                return ((h * 60 + m) * 60 + s) * 1000 + milli

            delta = ms(rx) - ms(tx)
        except (ValueError, TypeError):
            return None

        # Perburuan melewati tengah malam tidak pernah terjadi, tetapi satu
        # baris ini membuat hasilnya tidak pernah menjadi angka raksasa.
        if delta < -43200000:
            delta += 86400000
        return delta

    @staticmethod
    def _trend(history: list[tuple[float, float]]) -> float:
        if len(history) < 2:
            return 0.0
        now = history[-1][0]
        past = [value for stamp, value in history if now - stamp >= 1.0]
        if not past:
            return 0.0
        return round(history[-1][1] - past[-1], 1)

    @staticmethod
    def _laju(history: list[tuple[float, float]]) -> float:
        """Perolehan dB per detik pada jendela ~8 detik terakhir.

        Bukan kecenderungan sesaat. Satu pantulan tanah yang saling meniadakan
        menggeser RSSI belasan dB dalam kurang dari sedetik tanpa siapa pun
        bergerak, sehingga metrik sesaat akan memberi penghargaan kepada
        kelompok yang kebetulan berdiri di tempat paling buruk. Jendela
        delapan detik merata-ratakan beberapa pudaran sekaligus, tetapi masih
        cukup pendek sehingga berjalan mendekat benar-benar mendominasi.

        Jendela yang lebih panjang dari JENDELA_PENDEKAT_MAX dibuang, supaya
        kelompok yang sinyalnya hilang lima belas detik lalu muncul kembali di
        sebelah beacon tidak menang dengan kemiringan yang tidak pernah
        mereka tempuh.
        """
        if len(history) < 2:
            return 0.0
        now, kini = history[-1]
        for stamp, value in history:
            span = now - stamp
            if JENDELA_PENDEKAT_SEC <= span <= JENDELA_PENDEKAT_MAX:
                return (kini - value) / span
        return 0.0

    @property
    def arena_m(self) -> float:
        return self.aturan["arena_m"]

    def _silent(self, slot: dict) -> bool:
        return (time.monotonic() - slot["last_packet"]) > self.aturan["hening"]

    def distance_m(self, rssi: float | None) -> float | None:
        """Jarak perkiraan dalam meter dari sebuah nilai RSSI."""
        if rssi is None:
            return None
        exponent = (self.rssi_at_1m - rssi) / (10.0 * self.aturan["n"])
        # Dibatasi hanya supaya satu paket aneh tidak melaporkan angka yang
        # mustahil; ini bukan batas jangkauan radionya.
        return round(clamp(10.0 ** exponent, 0.1, MAX_RANGE_M), 1)

    def distance_band(self, rssi: float | None) -> tuple[float | None, float | None]:
        """Rentang jarak yang masih masuk akal untuk RSSI sebesar itu."""
        if rssi is None:
            return None, None
        near = self.distance_m(rssi + RSSI_UNCERTAINTY_DB)
        far = self.distance_m(rssi - RSSI_UNCERTAINTY_DB)
        return near, far

    def calibrate(self, gid: int) -> tuple[bool, str]:
        """Menetapkan RSSI acuan 1 meter dari pembacaan sebuah hunter.

        Asisten memegang papan hunter itu tepat satu meter dari beacon, lalu
        menekan tombol kalibrasi. Sesudah ini seluruh perkiraan jarak memakai
        ruangan yang sebenarnya, bukan angka bawaan di dalam kode.

        Angka yang ditolak: hunter yang sedang hening (nilai halusnya sisa
        lama) dan nilai di luar rentang yang masuk akal untuk jarak 1 meter.
        Acuan -98 dBm pernah tersimpan dari hunter yang jauh, dan sejak itu
        semua jarak terbaca 0,1 m karena tersimpan sampai server dimulai ulang.
        """
        slot = self.groups.get(gid)
        if slot is None or slot["halus"] is None:
            return False, "hunter belum melapor"
        if self._silent(slot):
            return False, "hunter sedang tidak mengirim paket"
        halus = round(slot["halus"], 1)
        if not RSSI_1M_MIN <= halus <= RSSI_1M_MAX:
            return False, (f"RSSI {halus} dBm tidak masuk akal untuk jarak "
                           f"1 meter, harusnya antara {RSSI_1M_MIN:g} dan "
                           f"{RSSI_1M_MAX:g} dBm")
        self.rssi_at_1m = halus
        self.kalibrasi_pada = datetime.now().strftime("%Y-%m-%d %H:%M")
        aturan_simpan()
        self.note("kalibrasi", gid, rssi=self.rssi_at_1m)
        return True, ""

    def tangga(self) -> list[float]:
        """The four distances of the heat ladder in metres, membara first."""
        return self.aturan["tangga"] or [
            round(max(lantai, bagian * self.arena_m), 1) for _, bagian, lantai in HEAT_LADDER]

    def heat(self, slot: dict) -> str:
        """Anak tangga panas sebuah kelompok.

        Tangganya dinyatakan dalam *jarak*, bukan dalam dBm tetap. Ambang dBm
        yang dipaku di dalam kode hanya masuk akal untuk satu ukuran ruangan:
        di gedung selebar setengah kilometer seluruh kelompok akan terbaca
        "dingin" sepanjang permainan, dan umpan baliknya mati. Karena
        ambangnya diturunkan dari jari-jari arena lewat model jarak yang sama,
        kalibrasi 1 meter ikut menggeser seluruh tangganya sekaligus.
        """
        if slot["halus"] is None or self._silent(slot):
            return "hilang"
        jarak = self.distance_m(slot["halus"])
        if jarak is None:
            return "hilang"
        for (name, _, _), batas in zip(HEAT_LADDER, self.tangga()):
            if jarak <= batas:
                return name
        return "dingin"

    def progress(self, slot: dict) -> float:
        """Posisi batang jarak, 0..1, dikalibrasi terhadap ronde ini sendiri.

        Rentang RSSI sebuah ruangan tidak pernah sama dua kali, jadi skalanya
        diambil dari nilai terburuk dan terbaik yang benar-benar terlihat
        sepanjang ronde, bukan dari angka tetap di dalam kode.
        """
        if slot["halus"] is None:
            return 0.0

        seen = [g["halus"] for g in self.groups.values() if g["halus"] is not None]
        seen += [g["best"] for g in self.groups.values() if g["best"] is not None]
        if not seen:
            return 0.0

        low, high = min(seen), max(seen)
        if high - low < 12:  # Rentang terlalu sempit untuk dipercaya
            low, high = -100.0, -40.0

        # Disisakan 4% supaya kelompok terlemah tetap menampakkan batang
        # tipis, bukan batang kosong yang terbaca seperti papan rusak.
        span = (slot["halus"] - low) / (high - low)
        return round(0.04 + 0.96 * clamp(span, 0.0, 1.0), 3)

    # -- kemajuan dan jejak -----------------------------------------------

    def kemajuan(self, slot: dict) -> float:
        """Pecahan jarak SENDIRI yang sudah ditutup, 0..1.

        Satu-satunya angka kedekatan yang sah dibandingkan antar kelompok:
        setiap kelompok memburu beacon yang berbeda, jadi RSSI mentah atau
        jarak mentah tidak bisa diadu. Yang diadu adalah seberapa jauh
        masing-masing sudah berjalan dari titik berangkatnya sendiri,
        pada kurva logaritmik yang sama dengan reach() di sense.js, supaya
        tiga meter terakhir tidak hilang di ujung skala.
        """
        if slot["status"] == "menang":
            return 1.0
        awal = slot["jarak_awal"]
        jarak = self.distance_m(slot["halus"])
        if awal is None or jarak is None:
            return 0.0
        # Kelompok yang berangkat sudah di dekat beacon-nya tidak boleh
        # membagi dengan hampir nol. Acuannya paling sedikit dua kali
        # jari-jari "membara".
        acuan = max(awal, 2.0 * self.tangga()[0])
        skala = math.log(1.0 + acuan / REACH_D0_M)
        nilai = 1.0 - math.log(1.0 + jarak / REACH_D0_M) / skala
        return round(clamp(nilai, 0.0, 1.0), 4)

    def cuplik(self) -> None:
        """Satu cuplikan jejak per detik perburuan, dipanggil dari siaran.

        Juga tempat dua peristiwa permainan dihitung, karena keduanya butuh
        irama tetap yang sama: masuk zona yang lebih dekat, dan salip
        (urutan kemajuan yang dihaluskan berubah).
        """
        if self.started_at is None or self.round_ended_at is not None:
            return
        t = self.detik()
        if t == self.cuplik_terakhir:
            return
        self.cuplik_terakhir = t

        for gid, slot in self.groups.items():
            if slot["halus"] is None or self._silent(slot):
                continue
            jarak = self.distance_m(slot["halus"])
            heat = self.heat(slot)
            level = HEAT_LEVEL[heat]

            if slot["jarak_awal"] is None:
                if slot["awal_mulai"] is None:
                    slot["awal_mulai"] = t
                slot["awal"].append(jarak)
                if (t - slot["awal_mulai"] >= AWAL_JENDELA_SEC
                        and len(slot["awal"]) >= 3):
                    urut = sorted(slot["awal"])
                    slot["jarak_awal"] = urut[len(urut) // 2]
                    slot["awal"] = []
                    # Zona awal bukan pencapaian: kelompok yang berangkat
                    # di zona hangat tidak diumumkan "masuk zona hangat".
                    slot["heat_max"] = level

            kem = self.kemajuan(slot)
            slot["jejak"].append((t, jarak, kem, level))
            del slot["jejak"][:-JEJAK_CAP]

            if slot["heat_max"] is not None and level > slot["heat_max"]:
                slot["heat_max"] = level
                if level >= HEAT_LEVEL["hangat"] and slot["status"] != "menang":
                    self.note("zona", gid, heat=heat)

            if slot["jarak_awal"] is not None and slot["status"] != "menang":
                lama = self.salip_ema.get(gid)
                self.salip_ema[gid] = kem if lama is None else lama * 0.9 + kem * 0.1

        if t > 0 and t % SALIP_TIAP_SEC == 0:
            self._periksa_salip(t)

    def _periksa_salip(self, t: int) -> None:
        """Umumkan satu salip bila urutan kemajuan berubah sejak terakhir."""
        hidup = [gid for gid, slot in self.groups.items()
                 if slot["status"] != "menang" and gid in self.salip_ema]
        hidup.sort(key=lambda g: -self.salip_ema[g])
        lalu = self.salip_urut
        self.salip_urut = hidup
        if not lalu:
            return
        for i, gid in enumerate(hidup):
            sebelum = lalu.index(gid) if gid in lalu else -1
            if sebelum <= i:
                continue
            lawan = lalu[i] if i < len(lalu) else None
            if lawan is None or lawan not in hidup or hidup.index(lawan) <= i:
                break
            if self.salip_ema[gid] - self.salip_ema[lawan] <= SALIP_SELISIH:
                break
            kunci = f"{gid}>{lawan}"
            if t - self.salip_akhir.get(kunci, -SALIP_JEDA_SEC) < SALIP_JEDA_SEC:
                break
            self.salip_akhir[kunci] = t
            self.note("salip", gid, lawan=lawan)
            break

    def jejak(self, grup: int | None = None, sejak: int | None = None,
              detik: int | None = None, langkah: int = 1) -> dict:
        """Bentuk publik jejak untuk /jejak.json.

        Hanya nomor kelompok, jarak, kemajuan, tingkat panas dan waktu.
        Tidak ada NIM, dan tidak ada nama selain nama depan pada peristiwa
        sapuan, yang juga ada di /roster.json.
        """
        kini = self.detik()
        batas_bawah = -1
        if sejak is not None:
            batas_bawah = max(batas_bawah, sejak)
        if detik is not None:
            batas_bawah = max(batas_bawah, kini - detik)
        langkah = max(1, langkah)

        keluar: dict[str, dict] = {}
        for gid, slot in sorted(self.groups.items()):
            if grup is not None and gid != grup:
                continue
            baris = [s for s in slot["jejak"] if s[0] > batas_bawah]
            if langkah > 1:
                # Cuplikan terakhir selalu ikut, supaya garisnya berakhir
                # tepat di "sekarang" berapa pun langkahnya.
                terakhir = baris[-1:] if baris else []
                baris = [s for s in baris if s[0] % langkah == 0]
                if terakhir and (not baris or baris[-1] is not terakhir[0]):
                    baris.append(terakhir[0])
            keluar[str(gid)] = {
                "jarak_awal": slot["jarak_awal"],
                "status": slot["status"],
                "durasi": slot["durasi"],
                "s": [[s[0], s[1], s[2], s[3]] for s in baris],
            }

        peristiwa = [
            {k: v for k, v in e.items() if k != "at"}
            for e in self.jejak_peristiwa
            if e["t"] > batas_bawah and (grup is None or e["grup"] == grup)
        ]
        return {
            "ronde": self.ronde,
            "berjalan": kini,
            "selesai": self.round_ended_at is not None,
            "arena_m": self.arena_m,
            "grup": keluar,
            "peristiwa": peristiwa,
        }

    # -- keputusan asisten -------------------------------------------------

    def nominee(self, slot: dict) -> bool:
        """Sudah cukup dekat untuk mengklaim TARGETNYA SENDIRI sekarang?

        Setiap kelompok memburu targetnya sendiri, jadi ini pertanyaan
        per-kelompok -- bukan "siapa yang paling dekat sejagat", yang tidak
        berarti apa-apa ketika kelima target disembunyikan di lima tempat
        yang berbeda.
        """
        if slot["status"] == "menang":
            return False
        if slot["halus"] is None or self._silent(slot):
            return False
        return self.heat(slot) == "membara"

    # -- daur hidup klaim --------------------------------------------------
    #
    #   memburu  --(dekat, kelompok sendiri)-->  menunggu
    #   menunggu --(asisten setuju)----------->  menang    [hanya satu]
    #   menunggu --(asisten tolak + alasan)--->  ditolak    -> boleh ulang
    #
    # Beberapa kelompok boleh berada di "menunggu" sekaligus; asisten
    # meninjau menurut urutan pengajuan.

    def claim_armed(self, gid: int) -> tuple[bool, str]:
        """Boleh mengklaim sekarang? -> (boleh, alasan bila tidak).

        Alasannya ditulis untuk dibaca langsung oleh praktikan, karena
        tombol klaim menampilkannya apa adanya. Tidak ada lagi gerbang
        "perburuan sudah selesai" secara global -- setiap kelompok memburu
        targetnya sendiri, jadi kelompok lain menang atau kalah tidak
        mengubah apa pun di sini; slot["status"] == "menang" di bawah sudah
        menutup jalan bagi kelompok yang sudah menang sendiri.
        """
        slot = self.groups.get(gid)
        if slot is None:
            return False, "kelompok belum mengirim data"
        if slot["status"] == "menunggu":
            return False, "klaim sedang ditinjau"
        if slot["status"] == "menang":
            return False, "sudah menang"
        if slot["halus"] is None or self._silent(slot):
            return False, "sinyal hilang"
        if self.heat(slot) != "membara":
            jarak = self.distance_m(slot["halus"])
            return False, f"belum cukup dekat (perkiraan {jarak} m)"
        return True, ""

    def claim(self, gid: int, foto: str | None) -> tuple[bool, str]:
        """Sebuah kelompok mengajukan bahwa merekalah yang memegang beacon."""
        boleh, alasan = self.claim_armed(gid)
        if not boleh:
            return False, alasan

        slot = self.groups[gid]
        self.klaim_seq += 1
        slot["status"] = "menunggu"
        slot["klaim_urut"] = self.klaim_seq
        slot["klaim_at"] = time.monotonic()
        slot["klaim_foto"] = foto
        slot["klaim_ke"] += 1
        slot["tolak_alasan"] = None
        # Jarak dibekukan pada saat klaim: kalau kelompoknya berjalan lagi
        # sambil menunggu, yang ditinjau asisten tetap keadaan saat mereka
        # menekan tombol.
        slot["klaim_jarak"] = self.distance_m(slot["halus"])
        slot["klaim_rssi"] = slot["halus"]
        self.note("klaim", gid, jarak=slot["klaim_jarak"], foto=bool(foto))
        return True, ""

    def reject(self, gid: int, alasan: str) -> tuple[bool, str]:
        """Asisten menolak sebuah klaim. Kelompok boleh mengklaim lagi."""
        slot = self.groups.get(gid)
        if slot is None:
            return False, "kelompok tidak dikenal"
        if slot["status"] != "menunggu":
            return False, "kelompok tidak sedang menunggu"

        slot["status"] = "ditolak"
        slot["tolak_alasan"] = (alasan or "").strip()[:120] or "tanpa alasan"
        slot["klaim_urut"] = None
        slot["klaim_at"] = None
        # Nama berkasnya tetap ada di foto_riwayat, supaya asisten masih bisa
        # membukanya kembali dan supaya penyapu tahu apa yang harus dihapus.
        slot["klaim_foto"] = None
        self.note("tolak", gid, alasan=slot["tolak_alasan"])
        return True, ""

    def confirm(self, gid: int, paksa: bool = False) -> tuple[bool, str]:
        """Asisten mengesahkan bahwa SEBUAH kelompok menemukan TARGETNYA
        SENDIRI.

        Ini tidak lagi mengakhiri perburuan untuk siapa pun selain kelompok
        itu sendiri: lima pasangan berburu lima target yang berbeda, jadi
        kelompok 3 menang tidak menutup klaim kelompok 1 yang masih
        menunggu. Ronde secara keseluruhan baru berakhir (lihat bekukan di
        bawah) begitu SETIAP kelompok yang pernah bergabung sudah menang.

        `paksa` melewati syarat "harus sudah mengajukan klaim". Itu ada
        supaya baterai habis atau izin kamera ditolak tidak sampai membuat
        permainan tidak bisa diselesaikan; antarmuka menaruhnya di balik
        tekan-lama.
        """
        slot = self.groups.get(gid)
        if slot is None:
            return False, "kelompok tidak dikenal"
        if slot["status"] == "menang":
            return False, "sudah menang"
        if slot["status"] != "menunggu" and not paksa:
            return False, "kelompok belum mengajukan klaim"

        self.finish_seq += 1
        slot["status"] = "menang"
        slot["klaim_urut"] = None
        slot["found_at"] = time.monotonic()
        slot["finish_seq"] = self.finish_seq
        slot["durasi"] = (
            int(slot["found_at"] - self.started_at) if self.started_at else 0
        )

        self.note("ditemukan", gid, durasi=slot["durasi"])

        if self.groups and all(g["status"] == "menang" for g in self.groups.values()):
            self.bekukan = True
            self.round_ended_at = time.monotonic()

        return True, ""

    def antrian(self) -> list[dict]:
        """Klaim yang menunggu tinjauan, menurut urutan pengajuan."""
        now = time.monotonic()
        rows = [
            {
                "grup": slot["grup"],
                "urut": slot["klaim_urut"],
                "sejak": int(now - slot["klaim_at"]) if slot["klaim_at"] else 0,
                "jarak_m": slot["klaim_jarak"],
                "rssi": slot["klaim_rssi"],
                "foto": slot["klaim_foto"],
                "foto_url": f"/foto/{slot['klaim_foto']}" if slot["klaim_foto"] else None,
                "klaim_ke": slot["klaim_ke"],
            }
            for slot in self.groups.values()
            if slot["status"] == "menunggu" and slot["klaim_urut"] is not None
        ]
        rows.sort(key=lambda r: r["urut"])
        return rows

    def elapsed(self) -> int:
        if self.started_at is None:
            return 0
        end = self.round_ended_at if self.round_ended_at is not None else time.monotonic()
        return int(end - self.started_at)

    # -- the round in a file ------------------------------------------------
    #
    # Durations here are time.monotonic(), which starts again with the PC. In the
    # file they are wall clock times, so the hunt's own clock runs on over the gap.

    _SIMPAN = ("finish_seq", "events", "klaim_seq", "penghargaan_beku", "bekukan", "ronde", "pings",
               "ping_seq", "sapuan", "pengumuman", "pengumuman_seq", "jejak_peristiwa", "salip_ema",
               "salip_urut", "salip_akhir", "cuplik_terakhir")
    _PER_GRUP = ("pings", "sapuan", "salip_ema")   # keyed by group: JSON turns the numbers into text
    _WAKTU_SLOT = ("last_packet", "connected_at", "beacon_last", "klaim_at", "found_at")

    def simpanan(self) -> dict:
        """The round as plain values. Copied one level deep, so another thread may write it."""
        geser = time.time() - time.monotonic()

        def dinding(t):
            return None if t is None else t + geser

        salin = {k: (v.copy() if isinstance(v := getattr(self, k), (dict, list)) else v) for k in self._SIMPAN}
        salin["started_at"], salin["round_ended_at"] = dinding(self.started_at), dinding(self.round_ended_at)
        salin["panggil"] = {g: dinding(t) for g, t in self.panggil.items()}
        salin["groups"] = {
            gid: {k: dinding(v) if k in self._WAKTU_SLOT else v.copy() if isinstance(v, list) else v
                  for k, v in slot.items() if k not in ("penapis", "history")}
            for gid, slot in self.groups.items()}
        return salin

    def pulihkan(self, data: dict) -> None:
        """Takes up a round written by simpanan(); raises when it cannot be one."""
        geser = time.time() - time.monotonic()

        def monoton(t):
            return None if t is None else float(t) - geser

        for g, isi in data["groups"].items():
            slot = self.group_slot(int(g))
            slot.update({k: monoton(v) if k in self._WAKTU_SLOT else v for k, v in isi.items() if k in slot})
            slot.update(connected=False, beacon_online=False)   # until its boards speak again
        for k in self._SIMPAN:
            v = data[k]
            setattr(self, k, {int(g): x for g, x in v.items()} if k in self._PER_GRUP else v)
        self.panggil = {int(g): monoton(t) for g, t in data["panggil"].items()}
        self.started_at, self.round_ended_at = monoton(data["started_at"]), monoton(data["round_ended_at"])
        self.simpan_segera = False
        self.snapshot()   # what cannot be shown is not taken up

    # -- bingkai untuk peramban -------------------------------------------

    def snapshot(self) -> dict:
        now = time.monotonic()

        rows = []
        beacons_online = 0
        for slot in self.groups.values():
            silent = self._silent(slot)
            if slot["first_seq"] is None:
                expected = 0
            else:
                newest = max(slot["beacon_seq"], slot["seq"])
                expected = max(0, newest - slot["first_seq"] + 1)
            lost = max(0, expected - slot["diterima"])

            near, far = self.distance_band(slot["halus"])

            beacon_online = (
                slot["beacon_online"]
                and slot["beacon_last"] is not None
                and (now - slot["beacon_last"]) < self.aturan["hening"]
            )
            if beacon_online:
                beacons_online += 1

            rows.append({
                "grup": slot["grup"],
                "rssi": slot["rssi"],
                "halus": None if slot["halus"] is None else round(slot["halus"], 1),
                "jarak_m": self.distance_m(slot["halus"]),
                "jarak_dekat": near,
                "jarak_jauh": far,
                "snr": slot["snr"],
                "best": None if slot["best"] is None else round(slot["best"], 1),
                "trend": slot["trend"],
                "heat": self.heat(slot),
                "progress": self.progress(slot),
                "seq": slot["seq"],
                "diterima": slot["diterima"],
                "hilang": lost,
                "rugi_persen": round(100.0 * lost / expected, 1) if expected else 0.0,
                "tx": slot["tx"],
                "rx": slot["rx"],
                "delay_ms": slot["delay_ms"],
                "online": slot["connected"] and not silent,
                "uptime": int(now - slot["connected_at"]),
                "status": slot["status"],
                "klaim_ke": slot["klaim_ke"],
                "tolak_alasan": slot["tolak_alasan"],
                # Target dan pasangan sendiri, bukan keadaan sejagat: lihat
                # nominee() dan on_beacon().
                "calon": self.nominee(slot),
                "durasi": slot["durasi"],
                "kemajuan": self.kemajuan(slot),
                "jarak_awal": slot["jarak_awal"],
                "beacon": {
                    "online": beacon_online,
                    "seq": slot["beacon_seq"],
                    "tx": slot["beacon_tx"],
                },
            })

        # Yang sudah menemukan targetnya naik ke atas, terurut menurut waktu
        # temu (tercepat dulu) -- inilah satu-satunya perbandingan yang sah
        # antar kelompok, karena tidak bergantung pada di mana target
        # masing-masing disembunyikan. Sisanya, yang masih berburu, terurut
        # menurut nomor kelompok saja: RSSI/jarak SATU kelompok terhadap
        # targetnya sendiri tidak bisa dibandingkan dengan RSSI kelompok lain
        # terhadap target yang berbeda, jadi mengurutkannya berdasarkan itu
        # hanya akan berpura-pura ada makna yang tidak ada.
        def sort_key(row):
            slot = self.groups[row["grup"]]
            found = slot["status"] == "menang"
            return (0 if found else 1, slot["finish_seq"] or 0, row["grup"])

        rows.sort(key=sort_key)
        for rank, row in enumerate(rows, start=1):
            row["rank"] = rank

        # Penghargaan memakai baris yang baru saja diurutkan, bukan menghitung
        # ulang: heat/jarak/rugi_persen semuanya sudah dibayar di atas.
        if self.penghargaan_beku is not None:
            hadiah = self.penghargaan_beku
        else:
            hadiah = self.penghargaan(rows)
            if self.bekukan:
                hadiah["beku"] = True
                self.penghargaan_beku = hadiah
                self.bekukan = False

        return {
            "tipe": "bingkai",
            "rev": self.rev,
            "jaringan": JARINGAN,
            "jam": timestamp(),
            "berjalan": self.elapsed(),
            # Kelompok yang papannya mengirim kunci salah baru-baru ini
            "kunci_salah": sorted(
                g for g, t in self.kunci_salah.items()
                if time.monotonic() - t < KUNCI_SALAH_DETIK),
            # Ringkasan seluruh kelima beacon untuk HUD -- keadaan tiap
            # pasangan sendiri-sendiri ada di baris grup masing-masing di
            # atas (row.beacon), bukan di sini.
            "beacon_ringkas": {
                "online": beacons_online,
                "total": len(self.groups),
            },
            "model": {
                "rssi_1m": self.rssi_at_1m,
                "diukur": self.kalibrasi_pada,
                "n": self.aturan["n"],
                "tak_pasti_db": RSSI_UNCERTAINTY_DB,
                "arena_m": self.arena_m,
                "tangga": self.tangga(),
                "aturan": self.aturan,
                "bawaan": ATURAN_BAWAAN,
                "batas": {k: list(v) for k, v in ATURAN_BATAS.items()},
            },
            "radio": {
                "freq": "920.0 MHz",
                "sf": 7,
                "bw": "250 kHz",
                # Tidak ada "sync" tunggal lagi di sini -- tiap pasangan
                # memakai kata sandi radionya sendiri (lihat
                # scripts/gen_modul4.py's SYNC_WORDS), sesuatu yang hanya
                # hidup di firmware, bukan sesuatu yang dilaporkan server
                # tahu.
                "daya": f"{BEACON_TX_DBM} dBm",
                "periode": "500 ms / 10 slot",
            },
            "grup": rows,
            "peristiwa": self.events[-12:],
            "ronde": self.ronde,
            "kunci_epoch": KUNCI["epoch"],
            "papan": self.papan_ringkas(),
            "antrian": self.antrian(),
            "penghargaan": hadiah,
            # Daftar namanya sendiri TIDAK ikut di sini. Lima kelompok
            # berikut namanya sekitar setengah kilobait; pada 10 Hz itu
            # 5 KB/detik data yang berubah beberapa kali sejam. Klien
            # mengambil ulang /roster.json saat nomor revisinya berubah.
            "roster_rev": JADWAL["rev"],
            # Sesi yang sedang berjalan. Klien yang masuk pada sesi lain
            # melihat nomor ini berubah dan mengeluarkan dirinya sendiri --
            # tidak perlu ada pesan dorong khusus untuk pergantian sesi.
            "sesi": JADWAL["aktif"],
            "sesi_sisa": sesi_sisa(),
            # The hours of the four sessions, for "Mulai Sesi": the PC may be started with others.
            "sesi_mulai": [e["mulai"] for e in JADWAL["sesi"]],
            # Panjang sesi ini dalam detik, untuk bilah "N dari M menit".
            "sesi_total": int(sesi_batas(JADWAL["aktif"])) if JADWAL["aktif"] else None,
            # Permainan. Kunci kelompok berupa string di keempatnya, sama
            # dengan /roster.json. tim memakai huruf per anggota, searah
            # dengan urutan nama di /roster.json, supaya bingkai 10 Hz tidak
            # membawa nama siapa pun: "p" pemandu, "i" pengintai, "o"
            # operator radio, "-" belum memilih; hadir "1" berarti ada
            # ponselnya yang sedang tersambung.
            "tim": tim_bingkai(),
            "panggil": {
                str(g): int(now - at) for g, at in sorted(self.panggil.items())
            },
            "sapuan": {str(g): s for g, s in sorted(self.sapuan.items())},
            "pengumuman": self.pengumuman,
        }

    # -- penghargaan --------------------------------------------------------

    def penghargaan(self, rows: list[dict]) -> dict:
        """Empat penghargaan, dihitung dari baris yang sudah terurut."""
        layak = [r for r in rows if r["diterima"] >= self.aturan["paket_min"]]

        # Podium: peringkat menurut waktu temu, tercepat dulu. Ini
        # menggantikan podium versi lama yang mengurutkan menurut kedekatan
        # RSSI -- sah ketika kelima kelompok berburu SATU beacon yang sama,
        # tidak lagi sah ketika masing-masing berburu targetnya sendiri di
        # tempat yang berbeda-beda; kelompok yang targetnya kebetulan
        # disembunyikan lebih dekat akan selalu menang perbandingan itu,
        # apa pun keterampilan berburunya. Waktu temu tidak punya cacat itu.
        selesai = [r for r in rows if self.groups[r["grup"]]["status"] == "menang"]
        selesai.sort(key=lambda r: self.groups[r["grup"]]["finish_seq"])

        podium = [
            {
                "grup": r["grup"], "posisi": i,
                "durasi": self.groups[r["grup"]]["durasi"],
                "foto_url": (
                    f"/foto/{self.groups[r['grup']]['klaim_foto']}"
                    if self.groups[r["grup"]]["klaim_foto"] else None
                ),
            }
            for i, r in enumerate(selesai[:3], start=1)
        ]

        def terbaik(pool, key, reverse=False):
            if not pool:
                return None
            return min(pool, key=key) if not reverse else max(pool, key=key)

        pendekat = terbaik(
            [r for r in layak
             if self.groups[r["grup"]]["laju_terbaik"] >= LAJU_MIN_DB_S],
            lambda r: self.groups[r["grup"]]["laju_terbaik"], reverse=True)

        # Delay median seluruh hop (papan -> hotspot -> server), bukan
        # kedekatan fisik: dua kelompok yang sama-sama jauh dari targetnya
        # bisa saja punya tautan yang jauh berbeda mutunya, dan sebaliknya.
        cepat = terbaik(
            [r for r in layak if self.groups[r["grup"]]["delay_terbaik"] is not None],
            lambda r: self.groups[r["grup"]]["delay_terbaik"])

        # Seri dipecahkan oleh jumlah paket: pada persentase yang sama,
        # kelompok yang menerima lebih banyak telah membuktikan lebih.
        andal = terbaik(layak, lambda r: (r["rugi_persen"], -r["diterima"]))

        return {
            "beku": False,
            "podium": podium,
            "pendekat_tercepat": None if pendekat is None else {
                "grup": pendekat["grup"],
                "nilai": round(self.groups[pendekat["grup"]]["laju_terbaik"], 2),
                "satuan": "dB/detik",
            },
            "tautan_tercepat": None if cepat is None else {
                "grup": cepat["grup"],
                "nilai": self.groups[cepat["grup"]]["delay_terbaik"],
                "satuan": "ms",
            },
            "tautan_terandal": None if andal is None else {
                "grup": andal["grup"], "nilai": andal["rugi_persen"],
                "satuan": "%", "diterima": andal["diterima"],
            },
        }


# --------------------------------------------------------------------------
# Keadaan tingkat modul
#
# JADWAL sengaja TIDAK disimpan di dalam Hunt. arena_m dan kawan-kawannya
# selamat dari reset() hanya karena reset() kebetulan tidak menyentuhnya --
# yang menjaganya cuma sebuah komentar. Rencana sehari pantas mendapat
# jaminan yang lebih kuat daripada itu, dan ia memang bukan keadaan satu
# ronde: ia hidup melintasi keempat sesi. Di luar Hunt, "RESET tidak boleh
# menghapus nama" menjadi benar secara struktur, bukan secara kebiasaan.
# --------------------------------------------------------------------------

HUNT = Hunt()
HALAMAN_USANG = False              # see halaman_usang(); told to an asisten

# Koneksi -> keterangan peran. Sebuah dict, bukan set: iterasi kuncinya
# tetap bekerja seperti semula, dan tidak ada peluang entri basi yang hidup
# lebih lama daripada koneksinya.
VIEWERS: dict[ServerConnection, dict] = {}

# Tiga kode Modul 4 -- token asisten, kode papan di tautan praktikan, dan kunci
# papan tiap kelompok -- berganti tiap sesi. Semuanya diturunkan dari dua hal:
#   AKAR   rahasia mesin ini (--token, di PC dari /var/lib/iris-modul4/token);
#          tidak pernah ditampilkan dan tidak pernah berganti
#   BENIH  bilangan acak yang dibangkitkan setiap sesi berakhir (putar_benih)
#          dan disimpan di benih.json, jadi server yang dinyalakan ulang di
#          tengah sesi memberi kode yang sama persis
# TOKEN adalah token asisten yang berlaku sekarang.
AKAR: str = ""
BENIH: str = ""
TOKEN: str = ""
# --tetap: tanpa pergantian (uji CI dan pengembangan); TOKEN = AKAR
TETAP: bool = False

# NIM -> peran lunak yang dipilih orangnya. Milik satu sesi, bukan satu
# ronde: "Ronde baru" di tengah sesi tidak membuat orang yang sama harus
# memilih ulang, tetapi pergantian sesi membuangnya bersama orangnya (lihat
# ronde_bersih). Kuncinya NIM supaya peran selamat dari ponsel yang
# menyambung ulang; NIM itu sendiri tidak pernah keluar dari proses ini.
PERAN: dict[str, str] = {}


def nama_depan(nama: str) -> str:
    """Nama depan saja, untuk sinyal tim dan sapuan."""
    bagian = (nama or "").split()
    return bagian[0] if bagian else ""


def tim_bingkai() -> dict:
    """Peran dan kehadiran tiap anggota, per kelompok sesi berjalan.

    Urutannya mengikuti daftar anggota di /roster.json, jadi klien cukup
    menyejajarkan huruf ke-i dengan nama ke-i. Tanpa nama, tanpa NIM.
    """
    hadir_nim: set[str] = set()
    for meta in VIEWERS.values():
        if meta.get("nim") and meta.get("grup") is not None:
            hadir_nim.add(meta["nim"])

    keluar = {}
    for gid, isi in regu_aktif().items():
        huruf = []
        hadir = []
        for anggota in isi.get("anggota", []):
            nim = anggota.get("nim", "")
            huruf.append(PERAN_TIM.get(PERAN.get(nim, ""), "-"))
            hadir.append("1" if nim in hadir_nim else "0")
        keluar[str(gid)] = {"peran": "".join(huruf), "hadir": "".join(hadir)}
    return keluar

# Rencana satu hari. "sesi" selalu berisi empat entri, urut menurut id.
# "aktif" adalah id sesi yang sedang berjalan, atau None di antara sesi.
JADWAL: dict = {
    "versi": 2,
    "rev": 0,
    "hari": None,
    "sesi": [],
    "aktif": None,
    "mulai_pada": None,
    # Sesi yang sudah selesai hari ini. Tanpa catatan ini, sebuah sesi yang
    # diakhiri lebih awal akan dinyalakan lagi oleh penjadwal pada denyut
    # berikutnya, karena jam dindingnya memang masih di dalam jendelanya.
    "selesai": [],
}


# -- token asisten ---------------------------------------------------------

def buat_token() -> str:
    return "".join(secrets.choice(TOKEN_ALPHABET) for _ in range(TOKEN_LEN))


def _sama(candidate, sah: str) -> bool:
    """Perbandingan waktu-tetap; compare_digest hanya menerima teks ASCII."""
    if not sah or not isinstance(candidate, str):
        return False
    candidate = candidate.strip().upper()
    return candidate.isascii() and secrets.compare_digest(candidate, sah)


def token_ok(candidate) -> bool:
    return _sama(candidate, TOKEN)


# -- kode yang berganti tiap sesi -------------------------------------------

def _huruf(label: str, panjang: int) -> str:
    """`panjang` huruf dari AKAR, BENIH, dan label, tanpa bias modulo.

    Byte hasil HMAC yang jatuh di sisa pembagian (256 tidak habis dibagi 26)
    dibuang, supaya tiap huruf abjad token punya peluang yang sama persis.
    """
    kunci = (AKAR or TOKEN).encode()
    batas = 256 - 256 % len(TOKEN_ALPHABET)
    huruf: list[str] = []
    n = 0
    while len(huruf) < panjang:
        mac = hmac.new(kunci, f"{label}|{BENIH}|{n}".encode(), hashlib.sha256).digest()
        n += 1
        for b in mac:
            if b < batas:
                huruf.append(TOKEN_ALPHABET[b % len(TOKEN_ALPHABET)])
                if len(huruf) == panjang:
                    break
    return "".join(huruf)


def pasang_benih(benih: str) -> None:
    """Pakai `benih`: dari sinilah token, kode papan, dan semua kunci berasal."""
    global BENIH, TOKEN
    BENIH = benih
    TOKEN = AKAR if TETAP else _huruf("token", TOKEN_LEN)


def _simpan_benih() -> None:
    tmp = BENIH_PATH.with_suffix(".json.tmp")
    try:
        tmp.write_text(json.dumps({"benih": BENIH, "dibuat": timestamp()}),
                       encoding="utf-8")
        try:
            os.chmod(tmp, 0o600)
        except OSError:
            pass
        os.replace(tmp, BENIH_PATH)
    except OSError as err:
        print(f"[{timestamp()}] benih gagal disimpan: {err}")


def putar_benih(alasan: str) -> None:
    """Ganti seluruh kode sesi: token asisten, kode papan, dan kunci papan.

    Dipanggil ketika sebuah sesi berakhir (jendelanya habis, diakhiri asisten,
    atau situs mengosongkan daftarnya) -- BUKAN ketika sesi dimulai. Praktikan
    mengunggah papannya sebelum Mulai Perburuan ditekan, dan menekan Mulai
    menjalankan sesi_mulai() sekali lagi; kalau kode berganti di sana, papan
    yang baru diunggah langsung ditolak. Dengan berganti di akhir, sesi
    berikutnya (TOT atau sungguhan) sudah punya kode baru sejak awal dan
    memakainya tetap sampai selesai, termasuk ronde yang diulang.
    """
    if TETAP:
        return
    pasang_benih(secrets.token_hex(8))
    _simpan_benih()
    print(f"[{timestamp()}] kode sesi diganti ({alasan}): token asisten, kode "
          "papan, dan kunci papan semua kelompok")
    cetak_token()


def muat_benih() -> None:
    """Saat server dinyalakan: benih yang tersimpan, atau yang baru bila belum ada."""
    if TETAP:
        pasang_benih("")
        return
    try:
        benih = json.loads(BENIH_PATH.read_text(encoding="utf-8")).get("benih")
    except (OSError, json.JSONDecodeError, AttributeError):
        benih = None
    if isinstance(benih, str) and re.fullmatch(r"[0-9a-f]{16}", benih):
        pasang_benih(benih)
        return
    pasang_benih(secrets.token_hex(8))
    _simpan_benih()


def kode_papan() -> str:
    """Kode masuk papan untuk sesi ini.

    Diturunkan dari AKAR dan BENIH, bukan disimpan, jadi server yang
    dinyalakan ulang di tengah sesi memberi kode yang sama dan tautan di
    ponsel praktikan tidak basi. Berganti tiap sesi berakhir.
    """
    if not (AKAR or TOKEN):
        return ""
    return _huruf("papan", KODE_LEN)


def kode_ok(candidate) -> bool:
    return _sama(candidate, kode_papan())


def kunci_grup(gid: int) -> str:
    """Kunci papan satu kelompok.

    Diturunkan dari AKAR, BENIH, dan nomor kelompok. Tetap sepanjang satu sesi
    dan sesudah server dinyalakan ulang di tengahnya, jadi papan yang diunggah
    sebelum Mulai Perburuan tetap sah sampai sesinya berakhir; sesudah itu
    kuncinya berganti dan papan harus diunggah ulang. Kunci satu kelompok
    tidak berlaku untuk kelompok lain dan berbeda dari kode papan dan token.
    """
    if not (AKAR or TOKEN):
        return ""
    # Epoch 0 = the seed alone; "New Board Keys" from an asisten bumps it.
    etiket = f"papan-grup|{gid}" if not KUNCI["epoch"] else f"papan-grup|{gid}|{KUNCI['epoch']}"
    return _huruf(etiket, KUNCI_LEN)


# Putaran kunci papan. Disimpan terpisah dari jadwal.json: jadwal dibuang tiap
# hari, sedangkan papan yang sudah diunggah harus tetap cocok dengan kuncinya.
KUNCI_PATH = DATA / "kunci.json"
KUNCI: dict = {"epoch": 0, "diputar": None}


def kunci_muat() -> None:
    try:
        data = json.loads(KUNCI_PATH.read_text(encoding="utf-8"))
        KUNCI["epoch"] = max(0, int(data.get("epoch", 0)))
        KUNCI["diputar"] = data.get("diputar")
    except (OSError, ValueError, TypeError, AttributeError):
        pass


def kunci_putar() -> None:
    """Putar kunci semua kelompok: papan lama ditolak sampai diunggah ulang."""
    KUNCI["epoch"] += 1
    KUNCI["diputar"] = time.time()
    tmp = KUNCI_PATH.with_suffix(".json.tmp")
    try:
        tmp.write_text(json.dumps(KUNCI), encoding="utf-8")
        os.replace(tmp, KUNCI_PATH)
    except OSError as err:
        print(f"[{timestamp()}] kunci gagal disimpan: {err}")


def kunci_ok(gid: int, candidate) -> bool:
    return _sama(candidate, kunci_grup(gid))


# -- rencana hari dan sesi -------------------------------------------------

def hari_ini() -> str:
    return datetime.now().strftime("%Y-%m-%d")


def _menit(jam: str) -> int:
    """'09:30' -> 570. Dipakai untuk membandingkan jam dalam satu hari."""
    m = JAM_RE.match(jam)
    return int(m.group(1)) * 60 + int(m.group(2)) if m else 0


def sesi_kosong(idx: int, jam: str) -> dict:
    # sumber: None sampai terisi sekali, lalu "web" (impor Stage 18) atau
    # "pc" (tempelan manual asisten) -- lihat jadwal_impor()'s docstring
    # untuk aturan siapa boleh menimpa siapa.
    return {"id": idx, "mulai": jam, "regu": {}, "sumber": None}


def jadwal_awal() -> None:
    """Empat sesi kosong pada jam bawaan."""
    JADWAL["sesi"] = [sesi_kosong(i + 1, jam)
                      for i, jam in enumerate(JADWAL_MULAI)]
    JADWAL["hari"] = hari_ini()
    JADWAL["aktif"] = None
    JADWAL["mulai_pada"] = None
    JADWAL["selesai"] = []
    JADWAL["berburu"] = None


def sesi_oleh_id(sid) -> dict | None:
    for entry in JADWAL["sesi"]:
        if entry["id"] == sid:
            return entry
    return None


def sesi_berjalan() -> dict | None:
    """Sesi yang sedang berjalan, atau None."""
    return sesi_oleh_id(JADWAL["aktif"]) if JADWAL["aktif"] else None


def sesi_batas(sid: int) -> float:
    """Berapa detik satu sesi boleh berjalan sejak dimulai.

    Dua aturan sekaligus: paling lama durasi_menit (ATURAN), dan selesai
    selambatnya SESI_JEDA_SEC sebelum sesi berikutnya dijadwalkan mulai.
    Pada jarak tiga jam keduanya jatuh bersamaan; min() yang membuat
    keduanya tetap benar bila jam mulainya kelak dirapatkan.
    """
    batas = HUNT.aturan["durasi_menit"] * 60.0
    ini = sesi_oleh_id(sid)
    if ini is None:
        return batas
    berikut = sesi_oleh_id(sid + 1)
    if berikut is not None:
        jarak = (_menit(berikut["mulai"]) - _menit(ini["mulai"])) * 60
        if jarak > 0:
            batas = min(batas, float(jarak - SESI_JEDA_SEC))
    return max(60.0, batas)


def sesi_sisa() -> int | None:
    """Detik tersisa pada sesi berjalan, atau None."""
    mulai = JADWAL.get("mulai_pada")
    if not JADWAL["aktif"] or mulai is None:
        return None
    return max(0, int(sesi_batas(JADWAL["aktif"]) - (time.time() - mulai)))


def sesi_jatuh_tempo() -> bool:
    sisa = sesi_sisa()
    return sisa is not None and sisa <= 0


def sesi_terjadwal_sekarang() -> int | None:
    """Sesi mana yang seharusnya berjalan menurut jam dinding.

    Sebuah sesi dianggap terjadwal sejak jam mulainya sampai batasnya
    habis. Di luar itu tidak ada sesi -- jeda antar sesi memang kosong.
    """
    now = datetime.now()
    menit_kini = now.hour * 60 + now.minute
    for entry in JADWAL["sesi"]:
        awal = _menit(entry["mulai"])
        akhir = awal + sesi_batas(entry["id"]) / 60.0
        if awal <= menit_kini < akhir:
            return entry["id"]
    return None


def regu_aktif() -> dict:
    """Kelompok pada sesi yang sedang berjalan. Kosong bila tidak ada."""
    entry = sesi_berjalan()
    return entry["regu"] if entry else {}


def jadwal_publik() -> dict:
    """Bentuk yang boleh dilihat siapa pun.

    Hanya nama, tidak pernah NIM. Bukan karena NIM-nya dibuang di sini,
    melainkan karena tiap anggota disalin bidang demi bidang dan "nim"
    tidak termasuk yang disalin. Menambah bidang baru kelak tidak akan
    diam-diam ikut membocorkannya.
    """
    regu = {}
    for gid, entry in regu_aktif().items():
        regu[gid] = {
            "nama": entry.get("nama", ""),
            "aktif": entry.get("aktif", True),
            "anggota": [a.get("nama", "") for a in entry.get("anggota", [])],
        }
    return {
        "rev": JADWAL["rev"],
        "sesi": JADWAL["aktif"],
        "sisa": sesi_sisa(),
        "regu": regu,
    }


def jadwal_asisten() -> dict:
    """Rencana lengkap, NIM dan semuanya. Hanya untuk koneksi berwenang."""
    return {
        "rev": JADWAL["rev"],
        "hari": JADWAL["hari"],
        "aktif": JADWAL["aktif"],
        "sisa": sesi_sisa(),
        "selesai": JADWAL["selesai"],
        "sesi": JADWAL["sesi"],
    }


def _bersih(text, limit: int = MAX_NAMA_LEN) -> str:
    """Satu baris teks yang aman disimpan: tanpa aksara kendali, terpotong.

    Ini BUKAN pertahanan terhadap XSS. Nama masuk ke DOM pada papan skor dan
    proyektor; yang melindunginya adalah klien yang memakai textContent dan
    tidak pernah innerHTML.
    """
    if not isinstance(text, str):
        return ""
    return "".join(c for c in text if c.isprintable()).strip()[:limit]


def jadwal_simpan() -> None:
    """Tulis rencana ke cakram secara atomik."""
    payload = {
        "versi": 2,
        "rev": JADWAL["rev"],
        "hari": JADWAL["hari"],
        "sesi": JADWAL["sesi"],
        "aktif": JADWAL["aktif"],
        "mulai_pada": JADWAL["mulai_pada"],
        "selesai": JADWAL["selesai"],
        "berburu": JADWAL["berburu"],
    }
    tmp = JADWAL_PATH.with_suffix(".json.tmp")
    try:
        tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2),
                       encoding="utf-8")
        os.replace(tmp, JADWAL_PATH)
    except OSError as err:
        print(f"[{timestamp()}] jadwal gagal disimpan: {err}")


def jadwal_muat() -> None:
    """Baca rencana dari cakram saat server dinyalakan."""
    # roster.json adalah berkas versi lama: satu daftar datar tanpa sesi dan
    # tanpa NIM. Isinya sudah pasti basi, jadi ia dibuang alih-alih diubah.
    if ROSTER_PATH.is_file():
        ROSTER_PATH.unlink(missing_ok=True)
        print(f"[{timestamp()}] roster.json versi lama dibuang")

    jadwal_awal()
    if not JADWAL_PATH.is_file():
        return
    try:
        data = json.loads(JADWAL_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as err:
        print(f"[{timestamp()}] jadwal tidak terbaca, diabaikan: {err}")
        return
    if not isinstance(data, dict) or data.get("versi") != 2:
        print(f"[{timestamp()}] jadwal versi asing, diabaikan")
        return

    # Rencana kemarin bukan rencana hari ini. Nama praktikan tidak boleh
    # menginap semalam di PC tanpa ada yang memintanya.
    if data.get("hari") != hari_ini():
        print(f"[{timestamp()}] jadwal tersimpan dari hari lain, dibuang")
        JADWAL_PATH.unlink(missing_ok=True)
        return

    tersimpan = data.get("sesi")
    if isinstance(tersimpan, list) and tersimpan:
        JADWAL["sesi"] = []
        for i, entry in enumerate(tersimpan[:len(JADWAL_MULAI)]):
            if not isinstance(entry, dict):
                continue
            jam = str(entry.get("mulai", ""))
            sumber = entry.get("sumber")
            JADWAL["sesi"].append({
                "id": i + 1,
                "mulai": jam if JAM_RE.match(jam) else JADWAL_MULAI[i],
                "regu": entry.get("regu") if isinstance(entry.get("regu"), dict) else {},
                "sumber": sumber if sumber in ("web", "pc") else None,
            })
        while len(JADWAL["sesi"]) < len(JADWAL_MULAI):
            n = len(JADWAL["sesi"])
            JADWAL["sesi"].append(sesi_kosong(n + 1, JADWAL_MULAI[n]))

    JADWAL["rev"] = int(data.get("rev", 0))
    JADWAL["aktif"] = data.get("aktif")
    JADWAL["mulai_pada"] = data.get("mulai_pada")
    tercatat = data.get("selesai")
    JADWAL["selesai"] = tercatat if isinstance(tercatat, list) else []
    berburu = data.get("berburu")
    JADWAL["berburu"] = berburu if isinstance(berburu, str) else None

    # Sesi yang batasnya sudah lewat selama server mati tidak dihidupkan lagi.
    if JADWAL["aktif"] and sesi_jatuh_tempo():
        if JADWAL["aktif"] not in JADWAL["selesai"]:
            JADWAL["selesai"].append(JADWAL["aktif"])
        JADWAL["aktif"] = None
        JADWAL["mulai_pada"] = None

    total = sum(len(e["regu"]) for e in JADWAL["sesi"])
    print(f"[{timestamp()}] jadwal dimuat: {total} kelompok di "
          f"{len(JADWAL['sesi'])} sesi, aktif={JADWAL['aktif']}")


def _anggota_bersih(raw) -> tuple[list[dict], str]:
    """Bersihkan satu daftar anggota. Mengembalikan (daftar, galat)."""
    if not isinstance(raw, list):
        return [], "daftar anggota tidak sah"
    keluar = []
    for item in raw[:MAX_ANGGOTA]:
        if not isinstance(item, dict):
            return [], "isian anggota tidak sah"
        nim = _bersih(item.get("nim", ""), 20).upper()
        nama = _bersih(item.get("nama", ""))
        if not nim and not nama:
            continue
        if not NIM_RE.match(nim):
            return [], f"NIM tidak sah: {nim or 'kosong'}"
        keluar.append({"nim": nim, "nama": nama})
    return keluar, ""


def _regu_bersih(patch: dict) -> tuple[dict | None, str]:
    """Validasi satu tempelan dan bangun dict regu-nya, tanpa pengecekan
    lintas sesi. Dipakai jadwal_set() (lewat _bangun_regu) dan jadwal_impor()
    (Stage 18) agar keduanya tunduk pada aturan validasi yang persis sama,
    alih-alih menduplikasi logikanya dengan risiko keduanya diam-diam
    berbeda."""
    if not isinstance(patch, dict):
        return None, "isian sesi tidak sah"

    regu: dict = {}
    for key, value in patch.items():
        try:
            gid = int(key)
        except (TypeError, ValueError):
            return None, f"nomor kelompok tidak sah: {key}"
        if not 1 <= gid <= MAX_GRUP_ID:
            return None, f"nomor kelompok di luar jangkauan: {gid}"
        if not isinstance(value, dict):
            return None, f"isian kelompok {gid} tidak sah"

        anggota, galat = _anggota_bersih(value.get("anggota") or [])
        if galat:
            return None, f"kelompok {gid}: {galat}"

        regu[str(gid)] = {
            "nama": _bersih(value.get("nama", "")),
            # Papan mana yang menjadi beacon berubah tiap sesi, jadi kelompok
            # yang sedang bermain ditentukan asisten, bukan dipaku di kode.
            "aktif": bool(value.get("aktif", True)),
            "anggota": anggota,
        }

    return regu, ""


def _bangun_regu(entry: dict, patch: dict) -> tuple[dict | None, str]:
    """_regu_bersih() ditambah pengecekan NIM ganda terhadap isi sesi-sesi
    lain yang sekarang ada. Untuk tempelan manual (jadwal_set())."""
    regu, galat = _regu_bersih(patch)
    if galat:
        return None, galat

    # Satu orang tidak bisa berada di dua kelompok pada hari yang sama, dan
    # kalau itu terjadi pencarian NIM akan memilih salah satu tanpa bersuara.
    # Lebih baik menolak tempelannya daripada mengarahkan orang ke kelompok
    # yang salah tanpa ada yang tahu.
    terpakai: dict[str, str] = {}
    for lain in JADWAL["sesi"]:
        sumber_regu = regu if lain["id"] == entry["id"] else lain["regu"]
        for gid, isi in sumber_regu.items():
            for anggota in isi.get("anggota", []):
                kunci = anggota["nim"]
                tempat = f"sesi {lain['id']} kelompok {gid}"
                if kunci in terpakai:
                    return None, (f"NIM {kunci} muncul dua kali: "
                                   f"{terpakai[kunci]} dan {tempat}")
                terpakai[kunci] = tempat

    return regu, ""


def jadwal_set(sid, patch: dict) -> tuple[bool, str]:
    """Tulis ulang kelompok satu sesi.

    Berbeda dengan penyuntingan sebaris yang lama, satu sesi disimpan
    sekaligus: asisten menempelkan seluruh daftarnya, jadi tambal sebagian
    per kelompok tidak lagi ada gunanya dan hanya akan menyisakan kelompok
    hantu dari tempelan sebelumnya.
    """
    entry = sesi_oleh_id(sid if isinstance(sid, int) else -1)
    if entry is None:
        return False, f"sesi tidak dikenal: {sid}"

    regu, galat = _bangun_regu(entry, patch)
    if galat:
        return False, galat

    entry["regu"] = regu
    # Tempelan manual selalu menang atas impor web berikutnya -- lihat
    # jadwal_impor()'s docstring.
    entry["sumber"] = "pc"
    JADWAL["rev"] += 1
    JADWAL["hari"] = hari_ini()
    jadwal_simpan()
    HUNT.note("jadwal", None, sesi=entry["id"], regu=len(regu))
    return True, ""


def _ada_anggota(entry: dict) -> bool:
    """Apakah sesi ini berisi paling tidak satu orang."""
    return any(isi.get("anggota") for isi in entry["regu"].values())


def _impor_ditolak(sid, galat: str) -> None:
    """Catat satu sesi yang ditolak impornya, sekali saja per alasan; impor
    yang diulang tiap denyut tidak boleh memenuhi konsol dengan baris sama."""
    if IMPOR_GALAT.get(sid) != galat:
        IMPOR_GALAT[sid] = galat
        print(f"[{timestamp()}] jadwal impor sesi {sid} ditolak: {galat}")


def jadwal_impor(path: pathlib.Path) -> int | None:
    """Tarik jadwal Modul 4 hari ini dari berkas yang ditulis agent PC
    (Stage 18), diisi dari respons denyut jantungnya sendiri
    (jadwalModul4Hari() pada apps/web).

    Sesi yang membawa `berburu` (waktu asisten menekan Mulai Perburuan di
    web, 2026-10-09) harus berjalan sekarang, apa pun jam jendelanya: sesi
    susulan, TOT, atau sesi yang mulai terlambat tidak lagi menunggu jendela
    jam bawaan. Satu tekanan menyalakan satu ronde; tekanan yang sama yang
    datang lagi tiap denyut diabaikan, dan tercatat di jadwal.json supaya
    server yang dinyalakan ulang di tengah perburuan tidak menghapus
    rondenya. Mengembalikan nomor sesi yang harus dimulai, atau None.

    Sebuah sesi yang sumber-nya sudah "pc" -- pernah ditempel manual di
    PC sejak impor terakhir dan masih berisi orang -- DILEWATI, bukan
    ditimpa: kotak tempel tetap menjadi cadangan luring yang berlaku penuh
    begitu asisten menyentuhnya, persis seperti sebelum Stage 18 ada. Sesi
    yang gagal validasi (mis. NIM ganda) dilewati dan dicatat ke konsol tanpa
    menggagalkan sesi lain dalam berkas yang sama -- satu baris rusak tidak
    boleh membuat keempat sesi gagal diimpor.

    Satu NIM hanya boleh ada di satu sesi, dan itu dicek terhadap gambar
    akhir hari ini, bukan menurut urutan tiba: sesi yang dikosongkan atau
    tidak lagi disebut berkas (dibatalkan di situs) melepas orangnya, dan
    sesi yang sedang berburu mendapat orangnya lebih dulu. Sesi yang masih
    bentrok dicoba lagi pada denyut berikutnya (IMPOR_ULANG), karena
    penyebabnya bisa hilang tanpa berkasnya berubah.
    """
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as err:
        print(f"[{timestamp()}] jadwal impor gagal dibaca: {err}")
        return None
    if not isinstance(data, dict) or not isinstance(data.get("sesi"), list):
        print(f"[{timestamp()}] jadwal impor: bentuk tidak dikenal, diabaikan")
        return None

    global IMPOR_ULANG
    diterapkan = 0
    mulai_sekarang: int | None = None
    calon: list[tuple[int, dict, dict]] = []   # (prioritas, sesi, regu bersih)
    disebut: set[int] = set()
    for slot in data["sesi"]:
        if not isinstance(slot, dict):
            continue
        sid = slot.get("id")
        entry = sesi_oleh_id(sid if isinstance(sid, int) else -1)
        if entry is None:
            continue
        disebut.add(entry["id"])
        berburu = slot.get("berburu")
        if isinstance(berburu, str) and berburu and berburu != JADWAL.get("berburu"):
            JADWAL["berburu"] = berburu
            mulai_sekarang = entry["id"]
        # Tempelan manual yang masih berisi orang dilindungi. Yang kosong tidak
        # punya apa-apa untuk dilindungi, dan kalau dibiarkan memblokir impor
        # sesi yang sedang berburu tidak punya daftar sama sekali.
        if entry.get("sumber") == "pc" and _ada_anggota(entry):
            continue

        patch = slot.get("regu") if isinstance(slot.get("regu"), dict) else {}
        regu, galat = _regu_bersih(patch)
        if galat:
            _impor_ditolak(sid, galat)
            continue
        # Sesi yang sedang berburu (atau sedang berjalan) mendapat orangnya lebih dulu.
        utama = (isinstance(berburu, str) and bool(berburu)) or entry["id"] == JADWAL.get("aktif")
        calon.append((0 if utama else 1, entry, regu))

    # Sesi yang dulu diisi situs tetapi kini tidak disebut lagi (dibatalkan,
    # mis. sesi TOT yang diulang) tidak ada di jadwal hari ini. Isinya dilepas;
    # kalau tidak, orang-orang itu tertahan di sana dan sesi yang benar-benar
    # berjalan tidak bisa memakai NIM mereka.
    for entry in JADWAL["sesi"]:
        if (entry["id"] not in disebut and entry.get("sumber") == "web"
                and _ada_anggota(entry)):
            calon.append((1, entry, {}))

    # Satu NIM hanya boleh ada di satu sesi. Dicek terhadap gambar AKHIR, bukan
    # menurut urutan tiba: sesi yang di berkas ini dikosongkan melepas orangnya
    # lebih dulu, jadi urutan nomor sesi tidak lagi menentukan siapa yang
    # ditolak (dulu sesi 4 ditolak karena sesi 5 masih memegang NIM yang sama,
    # lalu tidak pernah dicoba lagi karena berkasnya tidak berubah).
    id_calon = {entry["id"] for _, entry, _ in calon}
    terpakai: dict[str, str] = {}
    for lain in JADWAL["sesi"]:
        if lain["id"] in id_calon:
            continue
        for gid, isi in lain["regu"].items():
            for anggota in isi.get("anggota", []):
                terpakai.setdefault(anggota["nim"], f"sesi {lain['id']} kelompok {gid}")

    bentrok = False
    # Situs mengosongkan daftar sebuah sesi ketika sesi itu berakhir di sana
    # (sesi TOT yang diulang juga begitu). Itu juga pergantian sesi bagi kode
    # papan: sesi berikutnya, dengan orang yang sama sekalipun, mulai dengan
    # kode baru.
    sesi_berakhir = False
    for _, entry, regu in sorted(calon, key=lambda c: (c[0], c[1]["id"])):
        klaim = dict(terpakai)
        galat = ""
        for gid, isi in regu.items():
            for anggota in isi["anggota"]:
                tempat = f"sesi {entry['id']} kelompok {gid}"
                if anggota["nim"] in klaim:
                    galat = (f"NIM {anggota['nim']} muncul dua kali: "
                             f"{klaim[anggota['nim']]} dan {tempat}")
                    break
                klaim[anggota["nim"]] = tempat
            if galat:
                break
        if galat:
            _impor_ditolak(entry["id"], galat)
            bentrok = True
            continue

        IMPOR_GALAT.pop(entry["id"], None)
        terpakai = klaim
        if entry["regu"] != regu or entry.get("sumber") != "web":
            if entry.get("sumber") == "web" and _ada_anggota(entry) and not regu:
                sesi_berakhir = True
            entry["regu"] = regu
            entry["sumber"] = "web"
            diterapkan += 1

    # Bentrok bisa hilang sendiri (tempelan yang menahan NIM itu dikosongkan),
    # padahal berkasnya tidak berubah, jadi dicoba lagi pada denyut berikutnya.
    IMPOR_ULANG = bentrok

    if sesi_berakhir:
        putar_benih("situs mengakhiri sebuah sesi")
    if diterapkan:
        JADWAL["rev"] += 1
        JADWAL["hari"] = hari_ini()
        HUNT.note("jadwal-impor", None, sesi=diterapkan)
        print(f"[{timestamp()}] jadwal diimpor: {diterapkan} sesi dari {path}")
    if diterapkan or mulai_sekarang is not None:
        jadwal_simpan()
    return mulai_sekarang


def jadwal_impor_jika_berubah(path: pathlib.Path) -> int | None:
    """Impor hanya ketika mtime berkas berubah sejak pemeriksaan terakhir --
    dipanggil tiap denyut penjaga_sesi(), sehingga tarikan baru dari web
    sampai dalam SESI_SAPU_SEC detik tanpa membaca ulang berkas yang sama
    berkali-kali per detik untuk apa-apa."""
    global JADWAL_IMPOR_MTIME
    try:
        mtime = path.stat().st_mtime
    except OSError:
        return None
    if mtime == JADWAL_IMPOR_MTIME and not IMPOR_ULANG:
        return None
    JADWAL_IMPOR_MTIME = mtime
    return jadwal_impor(path)


def jadwal_jam(jam_baru) -> tuple[bool, str]:
    """Ubah keempat jam mulai sekaligus."""
    if not isinstance(jam_baru, list) or len(jam_baru) != len(JADWAL["sesi"]):
        return False, "daftar jam tidak sah"
    for jam in jam_baru:
        if not isinstance(jam, str) or not JAM_RE.match(jam):
            return False, f"jam tidak sah: {jam}"
    for entry, jam in zip(JADWAL["sesi"], jam_baru):
        entry["mulai"] = jam
    JADWAL["rev"] += 1
    jadwal_simpan()
    return True, ""


def cari_nim(nim: str) -> dict | None:
    """Cari seorang praktikan di sesi yang sedang berjalan.

    Hanya sesi berjalan yang dicari. Praktikan sesi pagi yang membuka
    kembali halamannya pada sesi siang bukan peserta sesi itu, dan harus
    ditolak, bukan dimasukkan ke kelompok bernomor sama.
    """
    kunci = nim.strip().upper()
    for gid, isi in regu_aktif().items():
        if isi.get("aktif") is False:
            continue
        for anggota in isi.get("anggota", []):
            if anggota["nim"] == kunci:
                return {"grup": int(gid), "nama": anggota.get("nama", "")}
    return None


async def ronde_bersih() -> None:
    """Kembalikan perburuan ke nol dan buang seluruh foto.

    Rencana hari TIDAK ikut terhapus: itulah beda pergantian sesi dengan
    penghapusan rencana. Asisten mengetik daftarnya sekali di pagi hari.
    Peran lunak ikut dibuang, karena orangnya sudah berganti.
    """
    PERAN.clear()
    HUNT.reset()
    await ronde_buang()
    await sapu_unggahan(semua=True)


async def ronde_baru_dari_asisten() -> None:
    """"Ronde Baru": the same people and session, nothing hunted yet."""
    await sapu_unggahan(semua=False)
    HUNT.reset()
    await ronde_buang()
    HUNT.note("reset")


# -- aturan.json and ronde.json ----------------------------------------------

def _tulis_json(path: pathlib.Path, isi: dict) -> bool:
    tmp = path.with_suffix(".json.tmp")
    try:
        tmp.write_text(json.dumps(isi, separators=(",", ":")), encoding="utf-8")
        os.replace(tmp, path)
    except OSError as err:
        print(f"[{timestamp()}] {path.name} gagal disimpan: {err}")
        return False
    return True


def _baca_json(path: pathlib.Path) -> dict | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None
    except (OSError, ValueError) as err:
        print(f"[{timestamp()}] {path.name} tidak terbaca, diabaikan: {err}")
        return None
    return data if isinstance(data, dict) else None


def aturan_simpan() -> bool:
    ubahan = {k: v for k, v in HUNT.aturan.items() if v != ATURAN_BAWAAN[k]}
    return _tulis_json(ATURAN_PATH, {"aturan": ubahan, "rssi_1m": HUNT.rssi_at_1m if HUNT.kalibrasi_pada else None,
                                     "diukur": HUNT.kalibrasi_pada})


def aturan_muat() -> None:
    HUNT.aturan = dict(ATURAN_BAWAAN)
    data = _baca_json(ATURAN_PATH) or {}
    tersimpan = data.get("aturan")
    for k, v in (tersimpan if isinstance(tersimpan, dict) else {}).items():
        HUNT.aturan.update(aturan_bersih({k: v}) or {})
    try:
        rssi = _desimal(data.get("rssi_1m"), RSSI_1M_MIN, RSSI_1M_MAX)
    except (TypeError, ValueError):
        return
    HUNT.rssi_at_1m, HUNT.kalibrasi_pada = rssi, str(data.get("diukur"))


def aturan_ubah(isi) -> tuple[bool, str]:
    """An asisten's changes, all or none. Only the rules named in `isi` change, so two asisten do not
    undo each other; None puts a rule back, and rssi_1m: None forgets the calibration."""
    if not isinstance(isi, dict):
        return False, "aturan tidak sah"
    isi = dict(isi)
    lupa = "rssi_1m" in isi and isi.pop("rssi_1m") is None
    bersih = aturan_bersih(isi)
    if bersih is None:
        return False, "nilai aturan di luar batas"
    lama, HUNT.aturan = HUNT.aturan, {**HUNT.aturan, **bersih}
    if HUNT.aturan["durasi_menit"] != lama["durasi_menit"] and sesi_jatuh_tempo():
        HUNT.aturan = lama   # penjaga_sesi would end the session within seconds and delete its round
        return False, "sesi sudah lebih lama dari itu"
    if lupa:
        HUNT.rssi_at_1m, HUNT.kalibrasi_pada = RSSI_1M_BAWAAN, None
    HUNT.rev += 1
    return (True, "") if aturan_simpan() else (False, "berkas aturan gagal disimpan")


RONDE_KUNCI = asyncio.Lock()   # a write that is under way must not bring a thrown away round back


async def ronde_simpan() -> None:
    """Writes the running round; without a session there is nobody to keep it for."""
    async with RONDE_KUNCI:
        HUNT.simpan_segera = False
        if JADWAL["aktif"] is not None:
            await asyncio.to_thread(_tulis_json, RONDE_PATH, ronde_isi())


def ronde_isi() -> dict:
    return {"versi": 1, "mulai_pada": JADWAL["mulai_pada"], "disimpan": time.time(),
            "peran": dict(PERAN), "hunt": HUNT.simpanan()}


async def ronde_buang() -> None:
    async with RONDE_KUNCI:
        try:
            RONDE_PATH.unlink(missing_ok=True)
        except OSError as err:   # the session ends all the same; another one refuses this file
            print(f"[{timestamp()}] {RONDE_PATH.name} gagal dihapus: {err}")


def ronde_muat() -> bool:
    """Takes the round up again after a restart, only for the very session it was written in."""
    data = _baca_json(RONDE_PATH)
    if data is None:
        return False
    try:
        if data["versi"] != 1 or JADWAL["aktif"] is None or data["mulai_pada"] != JADWAL["mulai_pada"]:
            raise ValueError("bukan sesi ini")
        HUNT.pulihkan(data["hunt"])
        PERAN.update({str(n): p for n, p in data["peran"].items() if p in PERAN_TIM})
    except (KeyError, TypeError, ValueError, AttributeError, IndexError, OverflowError) as err:
        HUNT.reset()
        RONDE_PATH.unlink(missing_ok=True)
        print(f"[{timestamp()}] ronde tersimpan tidak dilanjutkan: {err}")
        return False
    print(f"[{timestamp()}] ronde {HUNT.ronde} dilanjutkan: {len(HUNT.groups)} kelompok, detik ke-{HUNT.detik()}")
    return True


async def penyimpan_ronde() -> None:
    rev, lalu = HUNT.rev, time.monotonic()
    while True:
        await asyncio.sleep(0.5)
        if HUNT.simpan_segera or (HUNT.rev != rev and time.monotonic() - lalu >= RONDE_SIMPAN_SEC):
            rev, lalu = HUNT.rev, time.monotonic()
            await ronde_simpan()


def halaman_usang() -> bool:
    """True when public/index.html was not built from the sources beside it."""
    if not SRC_DIR.is_dir():
        return False
    try:
        kepala = INDEX_PATH.read_text(encoding="utf-8")[:4000]
    except OSError:
        return True
    return f'content="{sidik_sumber(SRC_DIR)}"' not in kepala



async def sesi_mulai(sid: int, alasan: str = "terjadwal") -> None:
    """Jalankan satu sesi: bersihkan ronde sebelumnya, lalu buka yang baru.

    Menjalankan ulang sesi yang tadi sudah ditutup adalah permintaan yang
    sah -- praktikum diulang, atau sesi sebelumnya ditutup karena salah
    pencet -- jadi tanda selesainya dicabut, bukan dipertahankan.
    """
    await ronde_bersih()
    JADWAL["aktif"] = sid
    JADWAL["mulai_pada"] = time.time()
    JADWAL["selesai"] = [x for x in JADWAL["selesai"] if x != sid]
    jadwal_simpan()
    HUNT.note("sesi-mulai", None, sesi=sid)
    print(f"[{timestamp()}] sesi {sid} dimulai ({alasan})")


async def sesi_akhiri(alasan: str = "selesai") -> None:
    """Tutup sesi berjalan dan bersihkan segala jejak rondenya."""
    sid = JADWAL["aktif"]
    if sid is not None and sid not in JADWAL["selesai"]:
        JADWAL["selesai"].append(sid)
    JADWAL["aktif"] = None
    JADWAL["mulai_pada"] = None
    jadwal_simpan()
    await ronde_bersih()
    putar_benih(f"sesi {sid} berakhir")
    HUNT.note("sesi-akhir", None, sesi=sid)
    print(f"[{timestamp()}] sesi {sid} diakhiri ({alasan}), ronde dibersihkan")


async def jadwal_hapus() -> None:
    """Buang rencana sehari penuh beserta seluruh foto."""
    jadwal_awal()
    JADWAL["rev"] += 1
    JADWAL_PATH.unlink(missing_ok=True)
    await ronde_bersih()
    putar_benih("jadwal dihapus")
    HUNT.note("jadwal-hapus")
    print(f"[{timestamp()}] jadwal dihapus, foto dibuang")

# -- foto ------------------------------------------------------------------

def ronde_dir() -> pathlib.Path:
    return UPLOAD_DIR / HUNT.ronde


async def sapu_awal(dilanjutkan: bool) -> None:
    """At a start: only the photos of a round that goes on may stay."""
    if not dilanjutkan:
        await sapu_unggahan(semua=True)
        return
    for lama in UPLOAD_DIR.glob("*"):
        if lama.name != HUNT.ronde:
            await asyncio.to_thread(shutil.rmtree, lama, ignore_errors=True)


async def sapu_unggahan(semua: bool = False) -> None:
    """Hapus foto: seluruh pohonnya, atau hanya ronde yang sedang berjalan.

    rmtree pada dua ratus berkas memakan puluhan milidetik di eMMC, dan
    anggaran satu denyut siaran hanya 100 ms -- jadi dijalankan di utas lain
    supaya papan skor tidak tersendat.
    """
    target = UPLOAD_DIR if semua else ronde_dir()
    try:
        await asyncio.to_thread(shutil.rmtree, target, ignore_errors=True)
        await asyncio.to_thread(UPLOAD_DIR.mkdir, parents=True, exist_ok=True)
    except OSError as err:
        print(f"[{timestamp()}] gagal membuang foto: {err}")


# --------------------------------------------------------------------------
# HTTP: halaman papan skor dilayani dari port yang sama dengan WebSocket-nya,
# sehingga hanya ada satu alamat yang perlu diketik di peramban.
# --------------------------------------------------------------------------

WS_PATHS = ("/hunter", "/beacon", "/live")

# Halaman yang sudah dibaca dan dimampatkan, dipakai ulang selama berkasnya
# tidak berubah (mtime). Dibaca ulang tiap permintaan, 714 KB dari cakram dan
# dimampatkan lagi, adalah kerja sia-sia di papan kecil saat 30 ponsel
# membuka halaman bersamaan.
_HALAMAN: dict = {"mtime": None, "isi": None}


def muat_halaman() -> tuple[str, bytes, bytes] | None:
    try:
        mtime = INDEX_PATH.stat().st_mtime_ns
        if _HALAMAN["mtime"] != mtime:
            mentah = INDEX_PATH.read_bytes()
            etag = '"' + hashlib.sha256(mentah).hexdigest()[:24] + '"'
            _HALAMAN["isi"] = (etag, mentah, gzip.compress(mentah, 6, mtime=0))
            _HALAMAN["mtime"] = mtime
    except OSError:
        return None
    return _HALAMAN["isi"]


def process_request(connection: ServerConnection, request) -> Response | None:
    path = request.path.split("?")[0]
    if path in WS_PATHS:
        return None  # Lanjutkan sebagai koneksi WebSocket

    if path in ("/", "/index.html"):
        halaman = muat_halaman()
        if halaman is None:
            return connection.respond(
                HTTPStatus.SERVICE_UNAVAILABLE,
                "Papan skor belum dibangun. Jalankan: python modul4/build.py\n",
            )
        etag, mentah, gz = halaman
        # no-cache = boleh disimpan, tetapi ditanyakan dulu: halaman yang
        # tidak berubah tidak diunduh ulang (700 KB lewat data seluler), dan
        # halaman yang baru dibangun langsung terambil.
        if request.headers.get("If-None-Match") == etag:
            return Response(HTTPStatus.NOT_MODIFIED, "Not Modified", Headers({
                "ETag": etag, "Cache-Control": "no-cache",
            }), b"")
        body = mentah
        headers = Headers({
            "Content-Type": "text/html; charset=utf-8",
            "ETag": etag,
            "Cache-Control": "no-cache",
            "Vary": "Accept-Encoding",
        })
        if "gzip" in (request.headers.get("Accept-Encoding") or "").lower():
            body = gz
            headers["Content-Encoding"] = "gzip"
        headers["Content-Length"] = str(len(body))
        return Response(HTTPStatus.OK, "OK", headers, body)

    if path in ("/roster.json", "/jejak.json", "/jejak.csv") or path.startswith("/foto/"):
        # Papan ini terbuka di internet, jadi nama praktikan, foto klaim, dan
        # jejak tidak boleh terbaca siapa saja: butuh kode papan (?k=), yang
        # hanya ada di tautan dari situs IRIS dan di layar asisten.
        kunci = parse_qs(urlsplit(request.path).query).get("k", [""])[0]
        if not kode_ok(kunci):
            return connection.respond(HTTPStatus.FORBIDDEN,
                                      "Butuh kode papan dari tautan situs IRIS.\n")

    if path == "/roster.json":
        # Daftarnya berganti tiap sesi. NIM tidak pernah ikut. jadwal_publik() menyalin tiap anggota bidang
        # demi bidang dan hanya mengambil namanya, jadi kebocoran di sini
        # membutuhkan perubahan sengaja, bukan kelalaian.
        body = json.dumps(jadwal_publik(), ensure_ascii=False).encode("utf-8")
        headers = Headers({
            "Content-Type": "application/json; charset=utf-8",
            "Content-Length": str(len(body)),
            "Cache-Control": "no-store",
        })
        return Response(HTTPStatus.OK, "OK", headers, body)

    if path in ("/jejak.json", "/jejak.csv"):
        return sajikan_jejak(connection, request.path, csv=path.endswith(".csv"))

    if path == "/telemetri.json":
        # Stage 20: baris mentah per kelompok (tx/rx/delay_ms/rssi/snr), untuk
        # agent PC sendiri meneruskannya ke situs web lewat denyut
        # jantungnya -- bukan untuk proyektor maupun ponsel di hotspot. Loopback
        # saja: menolak siapa pun selain 127.0.0.1 memastikan itu tetap begitu
        # meski port ini kebetulan tersambung dari luar PC (mis. lewat dongle
        # uplink Stage 19, yang membuat PC ini terjangkau dari Wi-Fi kampus).
        if not dari_loopback_asli(connection):
            return connection.respond(
                HTTPStatus.FORBIDDEN, "Hanya diizinkan dari agent di PC ini.\n",
            )

        ringkas = [
            {
                "grup": baris["grup"],
                "seq": baris["seq"],
                "tx": baris["tx"],
                "rx": baris["rx"],
                "delay_ms": baris["delay_ms"],
                "rssi": baris["rssi"],
                "snr": baris["snr"],
                # Phase 9: kartu nilai Live dan tangkapan jurnal (tabel jarak).
                "halus": baris["halus"],
                "jarak_m": baris["jarak_m"],
                "trend": baris["trend"],
                "hilang": baris["hilang"],
            }
            for baris in HUNT.snapshot()["grup"]
        ]
        body = json.dumps(ringkas, ensure_ascii=False).encode("utf-8")
        headers = Headers({
            "Content-Type": "application/json; charset=utf-8",
            "Content-Length": str(len(body)),
            "Cache-Control": "no-store",
        })
        return Response(HTTPStatus.OK, "OK", headers, body)

    if path == "/ringkas.json":
        # Phase 9: langkah Perburuan di situs web. Agent meneruskannya lewat
        # denyut, dan situs menunjukkan tiap praktikan keadaan kelompoknya
        # sendiri. Loopback saja, sama seperti /telemetri.json, karena di
        # sini NIM ikut keluar.
        if not dari_loopback_asli(connection):
            return connection.respond(
                HTTPStatus.FORBIDDEN, "Hanya diizinkan dari agent di PC ini.\n",
            )
        body = json.dumps(ringkasan_perburuan(), ensure_ascii=False).encode("utf-8")
        headers = Headers({
            "Content-Type": "application/json; charset=utf-8",
            "Content-Length": str(len(body)),
            "Cache-Control": "no-store",
        })
        return Response(HTTPStatus.OK, "OK", headers, body)

    if path.startswith("/foto/"):
        return sajikan_foto(connection, path)

    return connection.respond(HTTPStatus.NOT_FOUND, "Tidak ditemukan\n")


def ringkasan_perburuan() -> dict:
    """Keadaan perburuan per kelompok untuk situs web (lewat agent).

    "sesi" bukan None berarti asisten sudah memulai sesi di ruang kendali,
    jadi langkah Perburuan terbuka. "mulai" berarti beacon sudah memancar,
    "selesai" berarti ronde sudah ditutup. Anggota membawa NIM supaya situs
    bisa mencocokkan praktikan yang masuk; karena itu rute ini loopback saja.
    """
    bingkai = HUNT.snapshot()
    hadir_nim: set[str] = set()
    for meta in VIEWERS.values():
        if meta.get("nim") and meta.get("grup") is not None:
            hadir_nim.add(meta["nim"])
    baris = {r["grup"]: r for r in bingkai["grup"]}
    grup = []
    for gid, isi in sorted(regu_aktif().items(), key=lambda kv: int(kv[0])):
        r = baris.get(int(gid), {})
        grup.append({
            "grup": int(gid),
            "status": r.get("status"),
            "heat": r.get("heat"),
            "rank": r.get("rank"),
            "durasi": r.get("durasi"),
            "klaim_ke": r.get("klaim_ke"),
            "anggota": [
                {
                    "nim": a.get("nim", ""),
                    "peran": PERAN.get(a.get("nim", "")) or None,
                    "hadir": a.get("nim", "") in hadir_nim,
                }
                for a in isi.get("anggota", [])
            ],
        })
    return {
        "versi": 1,
        "jaringan": JARINGAN,
        "jam": bingkai["jam"],
        # Kode masuk papan hari ini; situs menaruhnya di tautan praktikan
        "kode": kode_papan() or None,
        # Token asisten, untuk situs: hanya ditampilkan kepada Asisten yang masuk
        # (bukan Praktikan), supaya tidak perlu dicari di log PC. Rute ini
        # loopback saja, seperti sisanya.
        "token": TOKEN or None,
        # Kunci papan tiap kelompok, untuk situs: ditempel kelompok ke HUNT_KEY
        "kunci": {str(g): kunci_grup(g) for g in range(1, KUNCI_MAKS_GRUP + 1)},
        # Putaran kunci papan dan kapan terakhir diputar (detik epoch, atau
        # None bila belum pernah); situs menunjukkannya di kartu Kode.
        "kunci_epoch": KUNCI["epoch"],
        "kunci_diputar": KUNCI["diputar"],
        "mulai_pada": JADWAL.get("mulai_pada"),
        # Kelompok yang papannya baru saja mengirim kunci lama
        "kunci_salah": bingkai["kunci_salah"],
        "sesi": JADWAL["aktif"],
        "mulai": HUNT.started_at is not None,
        "selesai": HUNT.round_ended_at is not None,
        "berjalan": bingkai["berjalan"],
        "grup": grup,
        "penghargaan": bingkai["penghargaan"],
        "peristiwa": [
            {k: v for k, v in e.items() if k in ("kind", "grup", "at", "t", "durasi", "heat", "alasan")}
            for e in HUNT.jejak_peristiwa[-60:]
        ],
    }


def _angka_kueri(kueri: dict, kunci: str, bawah: int, atas: int) -> int | None:
    """Satu bilangan bulat dari query string, atau None bila tidak ada/cacat."""
    nilai = kueri.get(kunci)
    if not nilai:
        return None
    try:
        return int(clamp(int(nilai[0]), bawah, atas))
    except (TypeError, ValueError):
        return None


def sajikan_jejak(connection: ServerConnection, raw_path: str,
                  csv: bool) -> Response:
    """Jejak ronde berjalan, untuk siapa pun yang membawa kode papan.

    Isinya hanya nomor kelompok, waktu, jarak dan kemajuan.

        ?grup=3       satu kelompok saja
        ?detik=90     hanya 90 detik terakhir (jejak di layar Buru)
        ?sejak=412    hanya yang lebih baru dari detik 412 (pengambilan susulan)
        ?langkah=5    satu cuplikan tiap 5 detik (tayangan panjang di ponsel)
    """
    kueri = parse_qs(urlsplit(raw_path).query)
    data = HUNT.jejak(
        grup=_angka_kueri(kueri, "grup", 1, MAX_GRUP_ID),
        sejak=_angka_kueri(kueri, "sejak", -1, 10 ** 7),
        detik=_angka_kueri(kueri, "detik", 1, JEJAK_CAP),
        langkah=_angka_kueri(kueri, "langkah", 1, 600) or 1,
    )

    if csv:
        baris = ["grup,detik,jarak_m,kemajuan,panas"]
        nama_panas = {v: k for k, v in HEAT_LEVEL.items()}
        for gid, isi in data["grup"].items():
            for t, jarak, kem, level in isi["s"]:
                baris.append(f"{gid},{t},{jarak},{kem},{nama_panas.get(level, '')}")
        body = ("\n".join(baris) + "\n").encode("utf-8")
        headers = Headers({
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Length": str(len(body)),
            "Content-Disposition": f'attachment; filename="jejak-{HUNT.ronde}.csv"',
            "Cache-Control": "no-store",
        })
        return Response(HTTPStatus.OK, "OK", headers, body)

    body = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    headers = Headers({
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": str(len(body)),
        "Cache-Control": "no-store",
    })
    return Response(HTTPStatus.OK, "OK", headers, body)


def sajikan_foto(connection: ServerConnection, path: str) -> Response:
    """Layani satu foto klaim.

    Empat hal yang membuat ini aman tanpa perlu normalisasi jalur:

    1. Daftar putihnya berjangkar penuh dan tidak mengizinkan titik selain
       pemisah ekstensi, sehingga "..", "." dan "%2e%2e" semuanya gagal.
    2. Persentase TIDAK diterjemahkan. Setiap nama berkas yang kita buat
       sudah berada di abjad aman, jadi permintaan yang mengandung escape
       menurut definisi bukan berkas kita dan memang harus 404.
    3. Bagian foldernya tidak pernah berasal dari pengguna -- ia milik
       server, dan masih diperiksa lagi dengan regex.
    4. is_file() sebelum dibaca, sehingga tautan simbolik ke folder 404.
    """
    nama = path.rsplit("/", 1)[-1]
    if not FOTO_RE.fullmatch(nama) or not RONDE_RE.fullmatch(HUNT.ronde):
        return connection.respond(HTTPStatus.NOT_FOUND, "Tidak ditemukan\n")

    berkas = ronde_dir() / nama
    if not berkas.is_file():
        return connection.respond(HTTPStatus.NOT_FOUND, "Tidak ditemukan\n")

    try:
        body = berkas.read_bytes()
    except OSError:
        return connection.respond(HTTPStatus.NOT_FOUND, "Tidak ditemukan\n")

    headers = Headers({
        # Jenisnya diambil dari ekstensi berkas yang kita bangkitkan sendiri,
        # bukan dari mime yang diakui klien saat mengunggah.
        "Content-Type": TIPE_FOTO.get(berkas.suffix, "application/octet-stream"),
        "Content-Length": str(len(body)),
        # Nama berkas memuat akhiran acak dan tidak pernah dipakai ulang,
        # jadi cache agresif gratis dan menahan proyektor mengambil ulang.
        # Peramban saja: Cloudflare tidak boleh menyajikannya tanpa kode.
        "Cache-Control": "private, max-age=3600, immutable",
    })
    return Response(HTTPStatus.OK, "OK", headers, body)


# --------------------------------------------------------------------------
# WebSocket
# --------------------------------------------------------------------------

def peer_ip(connection: ServerConnection) -> str | None:
    try:
        return connection.remote_address[0]
    except (AttributeError, IndexError, TypeError):
        return None


def _header(connection: ServerConnection, nama: str) -> str | None:
    try:
        return connection.request.headers.get(nama)
    except AttributeError:
        return None


def lewat_proxy(connection: ServerConnection) -> bool:
    """Datang lewat tunnel/proxy? Dari sisi soket semuanya tampak 127.0.0.1."""
    return any(_header(connection, h) is not None for h in HEADER_PROXY)


def dari_loopback_asli(connection: ServerConnection) -> bool:
    """Hanya proses di PC ini sendiri (agent), bukan tamu yang lewat tunnel.

    Tunnel menyambung dari 127.0.0.1, jadi alamat soket saja tidak cukup:
    tanpa pemeriksaan header ini /ringkas.json (membawa NIM) akan terbuka
    untuk seluruh internet.
    """
    return peer_ip(connection) in LOOPBACK and not lewat_proxy(connection)


def klien_ip(connection: ServerConnection) -> str | None:
    """Alamat peramban yang sebenarnya.

    Header tunnel hanya dipercaya bila soketnya sendiri dari loopback; dari
    alamat lain header itu bisa dipalsukan siapa saja.

    IPv6 dihitung per /64: satu pelanggan memegang seluruhnya dan bisa
    berganti alamat di dalamnya tiap permintaan.
    """
    ip = peer_ip(connection)
    if ip in LOOPBACK:
        asli = _header(connection, "cf-connecting-ip")
        if asli:
            asli = asli.strip()[:64]
            try:
                if ipaddress.ip_address(asli).version == 6:
                    return str(ipaddress.ip_network(f"{asli}/64", strict=False))
            except ValueError:
                pass
            return asli
    return ip


# -- pagar per alamat -------------------------------------------------------

# Token dan NIM dihitung terpisah: salah yang satu tidak menutup yang lain
# untuk semua orang di alamat yang sama. Kode papan salah tidak dihitung
# (lihat KODE_LEN).
GAGAL_IP: dict[str, list[float]] = {}
GAGAL_NIM_IP: dict[str, list[float]] = {}


def _catat(tabel: dict[str, list[float]], ip: str | None) -> None:
    # Alamat loopback tanpa header tunnel adalah proses di PC ini sendiri
    # (uji, agent): tidak ada yang perlu dibendung, dan satu uji yang sengaja
    # salah tebak tidak boleh mengunci uji berikutnya.
    if not ip or ip in LOOPBACK:
        return
    kini = time.monotonic()
    daftar = [t for t in tabel.get(ip, []) if kini - t < GAGAL_IP_JENDELA]
    daftar.append(kini)
    tabel[ip] = daftar
    # Tabel ini tidak boleh tumbuh tanpa batas oleh alamat yang datang sekali
    if len(tabel) > 5000:
        for kunci in [k for k, v in tabel.items()
                      if not v or kini - v[-1] >= GAGAL_IP_JENDELA]:
            tabel.pop(kunci, None)


def _penuh(tabel: dict[str, list[float]], ip: str | None, maks: int) -> bool:
    kini = time.monotonic()
    return sum(1 for t in tabel.get(ip or "", []) if kini - t < GAGAL_IP_JENDELA) >= maks


def catat_gagal(ip: str | None) -> None:
    _catat(GAGAL_IP, ip)


def terblokir(ip: str | None) -> bool:
    return _penuh(GAGAL_IP, ip, GAGAL_IP_MAKS)


def koneksi_ip(ip: str | None) -> int:
    return sum(1 for m in VIEWERS.values() if m.get("ip") == ip)


def catat_gagal_nim(ip: str | None) -> None:
    _catat(GAGAL_NIM_IP, ip)


def terblokir_nim(ip: str | None) -> bool:
    return _penuh(GAGAL_NIM_IP, ip, GAGAL_NIM_IP_MAKS)


def sisa_blokir_nim(ip: str | None) -> int:
    """Berapa detik lagi sampai satu kegagalan tertua keluar dari jendela."""
    if not ip:
        return 0
    kini = time.monotonic()
    ada = [t for t in GAGAL_NIM_IP.get(ip, []) if kini - t < GAGAL_IP_JENDELA]
    if len(ada) < GAGAL_NIM_IP_MAKS:
        return 0
    return max(1, int(GAGAL_IP_JENDELA - (kini - min(ada))))


# -- satu NIM, satu ponsel -------------------------------------------------

DEV_RE = re.compile(r"^[A-Za-z0-9_-]{8,40}$")


def _dev_bersih(nilai) -> str | None:
    """Nomor perangkat dari klien: rahasia kecil yang menandai satu peramban."""
    if isinstance(nilai, str) and DEV_RE.match(nilai):
        return nilai
    return None


# NIM -> (nomor perangkat, sesi, tanggal) dari terakhir kali NIM itu masuk.
# Kode papan berganti tiap sesi dimulai lagi (rehearsal TOT dan praktikum yang
# diulang), jadi ponsel yang SUDAH masuk di sesi ini tidak boleh dipaksa membuka
# tautan baru hanya karena sambungannya putus: dia dikenali dari NIM dan nomor
# perangkatnya, rahasia yang hanya ada di peramban itu. Ponsel baru tetap
# butuh kode terbaru.
KENAL: dict[str, tuple[str, int | None, str]] = {}


def _catat_kenal(nim: str, dev: str | None) -> None:
    if dev:
        KENAL[nim] = (dev, JADWAL["aktif"], datetime.now().date().isoformat())


def _dikenal(nim, dev: str | None) -> bool:
    if not dev or not isinstance(nim, str):
        return False
    ada = KENAL.get(nim.strip().upper())
    return bool(ada) and ada == (dev, JADWAL["aktif"], datetime.now().date().isoformat())


def _dipakai_ponsel_lain(connection, nim: str, dev: str | None) -> bool:
    """NIM ini sedang dipegang soket hidup dari peramban yang berbeda.

    Peramban yang sama (nomor perangkat sama) boleh membuka tab kedua atau
    menyambung ulang. Klien tanpa nomor perangkat dianggap berbeda dari
    siapa pun yang sudah memegang NIM itu.
    """
    for conn, m in VIEWERS.items():
        if conn is connection or m.get("nim") != nim or m.get("grup") is None:
            continue
        if dev is None or m.get("dev") != dev:
            return True
    return False


def _lepas(meta: dict) -> None:
    meta["grup"] = None
    meta["nim"] = None
    meta["sesi"] = None
    meta["nama"] = ""
    meta["dev"] = None


async def _lepas_nim_semua(nim: str) -> int:
    """Lepas NIM dari setiap soket yang memegangnya dan beri tahu pemiliknya."""
    jumlah = 0
    KENAL.pop(nim, None)
    for conn, m in list(VIEWERS.items()):
        if m.get("nim") != nim:
            continue
        _lepas(m)
        if m["peran"] != PERAN_ASISTEN:
            m["peran"] = PERAN_TAMU
        jumlah += 1
        await kirim(conn, "halo", ok=False, kode="dilepas",
                    alasan="NIM dilepas oleh asisten", peran=m["peran"],
                    grup=None, id=m["id"], ronde=HUNT.ronde,
                    sesi=JADWAL["aktif"], roster_rev=JADWAL["rev"])
    return jumlah


def terikat(meta: dict) -> bool:
    """Soket ini masih sah mewakili anggota sebuah kelompok di sesi sekarang."""
    return (meta.get("grup") is not None and bool(meta.get("nim"))
            and meta.get("sesi") == JADWAL["aktif"])


REVALIDASI_TERAKHIR: tuple | None = None
BENIH_TERKIRIM: str | None = None


async def revalidasi_penonton(paksa: bool = False) -> None:
    """Cocokkan ulang setiap ponsel yang sudah masuk dengan rencana sekarang.

    Dipanggil dari siaran tiap denyut, tetapi hanya bekerja ketika sesi,
    ronde, atau daftar berubah. Sebelumnya hanya klien yang mengecek ini
    (lewat halo ulang), jadi soket yang tidak mau mengecek tetap menjadi
    anggota kelompok lama dan bisa mengklaim, mengunggah, dan memberi sinyal
    di sesi berikutnya.
    """
    global REVALIDASI_TERAKHIR, BENIH_TERKIRIM
    cap = (JADWAL["aktif"], JADWAL["rev"], JADWAL.get("mulai_pada"), BENIH)
    if not paksa and cap == REVALIDASI_TERAKHIR:
        return
    REVALIDASI_TERAKHIR = cap
    for conn, m in list(VIEWERS.items()):
        if not m.get("nim"):
            continue
        orang = cari_nim(m["nim"])
        if orang is not None and orang["grup"] == m["grup"] \
                and m.get("sesi") == JADWAL["aktif"]:
            continue
        if orang is not None:
            # Masih terdaftar di sesi sekarang (kelompoknya mungkin berganti):
            # ikuti rencananya, tidak perlu mengeluarkan siapa pun.
            m["grup"] = orang["grup"]
            m["nama"] = orang["nama"]
            m["sesi"] = JADWAL["aktif"]
            await kirim(conn, "halo", ok=True, peran=m["peran"], grup=m["grup"],
                        id=m["id"], ronde=HUNT.ronde, sesi=JADWAL["aktif"],
                        roster_rev=JADWAL["rev"], nama=m["nama"],
                        peran_tim=PERAN.get(m["nim"]))
            continue
        alasan_kode = "tak_ada_sesi" if JADWAL["aktif"] is None else "tak_terdaftar"
        _lepas(m)
        if m["peran"] != PERAN_ASISTEN:
            m["peran"] = PERAN_TAMU
        await kirim(conn, "halo", ok=False, kode=alasan_kode,
                    alasan="sesi berganti", peran=m["peran"], grup=None,
                    id=m["id"], ronde=HUNT.ronde, sesi=JADWAL["aktif"],
                    roster_rev=JADWAL["rev"])
    if BENIH != BENIH_TERKIRIM:
        # New codes: a Ruang Kendali or projector that stays open needs the new join code, or it loses the names.
        BENIH_TERKIRIM = BENIH
        for conn, m in list(VIEWERS.items()):
            if m["peran"] == PERAN_ASISTEN:
                await kirim(conn, "halo", ok=True, peran=m["peran"], grup=m["grup"], id=m["id"],
                            ronde=HUNT.ronde, nama=m["nama"], peran_tim=PERAN.get(m["nim"]), sesi=JADWAL["aktif"], roster_rev=JADWAL["rev"],
                            kode_papan=kode_papan(), usang=HALAMAN_USANG)


async def handle(connection: ServerConnection) -> None:
    path = connection.request.path.split("?")[0]
    ip = peer_ip(connection)

    if path == "/live":
        await handle_viewer(connection)
        return

    label = "beacon" if path == "/beacon" else "hunter"
    # Papan kini datang lewat internet, dari hotspot ponsel tiap kelompok:
    # alamat soketnya adalah alamat tunnel, dan alamat asli ponsel mahasiswa
    # tidak boleh ikut tersiar ke papan skor. Alamat yang tampil adalah IP
    # hotspot yang dilaporkan papan itu sendiri.
    print(f"[{timestamp()}] {label} tersambung")
    dibuka = time.monotonic()

    owned: int | None = None            # Kelompok yang dilaporkan lewat soket ini
    dihitung: tuple[int, str] | None = None   # kunci hitungan soket terbuka
    salah = 0                           # pesan berkunci salah di soket ini
    pesan_n = 0                         # pesan sah di soket ini
    dibuang = 0                         # pesan sah-kunci yang isinya rusak
    waktu_n = 0                         # permintaan waktu yang sudah dilayani
    balas_kunci_at = 0.0                # kapan balasan "kunci salah" terakhir
    mengaku: int | None = None          # kelompok yang disebut pesan berkunci salah
    ditutup_kita: str | None = None     # alasan bila SERVER yang menutup soket ini

    try:
        async for raw in connection:
            try:
                msg = json.loads(raw)
            except (json.JSONDecodeError, TypeError, UnicodeDecodeError):
                continue
            if not isinstance(msg, dict):
                continue

            # Nomor kelompok dari luar tidak dipercaya: tanpa batas ini satu
            # pesan saja bisa membuat kelompok 10**9 di memori
            try:
                gid = int(msg.get("grup"))
            except (TypeError, ValueError, OverflowError):
                continue
            if not 1 <= gid <= MAX_GRUP_ID:
                continue
            # Kunci per kelompok: tanpanya pesan dibuang. Kegagalan di sini
            # sengaja tidak dihitung ke blokir per alamat, karena alamat itu
            # adalah ponsel hotspot kelompok yang sedang salah menempel kunci,
            # dan ponsel itu juga dipakai anggotanya membuka papan.
            if not kunci_ok(gid, msg.get("k")):
                mengaku = gid
                HUNT.kunci_salah[gid] = time.monotonic()
                HUNT.rev += 1
                salah += 1
                if salah >= MAX_KUNCI_SALAH:
                    ditutup_kita = "kunci salah terus-menerus (1008)"
                    await connection.close(1008, "kunci papan salah")
                    break
                # Papannya diberi tahu, supaya Serial Monitor-nya menyebut
                # sebabnya alih-alih tampak tersambung padahal dibuang.
                if time.monotonic() - balas_kunci_at >= KUNCI_BALAS_DETIK:
                    balas_kunci_at = time.monotonic()
                    await kirim(connection, "galat", kode="kunci",
                                alasan="kunci papan salah: tempel kunci kelompokmu dari "
                                       "langkah Perburuan situs ke HUNT_KEY / wrong board "
                                       "key: paste your group's key from the website's "
                                       "Hunt step into HUNT_KEY")
                continue
            for medan in ("tx", "rx"):
                if medan in msg:
                    msg[medan] = str(msg[medan])[:40]

            if dihitung is None:
                dihitung = (gid, label)
                HUNT.soket[dihitung] = HUNT.soket.get(dihitung, 0) + 1
            owned = gid
            pesan_n += 1
            tipe = msg.get("tipe")

            if tipe == "waktu":
                # Jam lewat soket yang sudah dipakai papan (TCP 443), untuk
                # hotspot yang membuang UDP 123 sehingga NTP tak pernah
                # menjawab. Ketelitiannya separuh waktu pulang-pergi. Dibuat
                # padat tanpa spasi supaya mudah dibaca papan.
                waktu_n += 1
                if waktu_n <= WAKTU_MAKS_SOKET:
                    try:
                        t0 = _bulat(msg.get("t0"), 0, 2 ** 32)
                    except (TypeError, ValueError, OverflowError):
                        t0 = 0
                    await connection.send(
                        '{"tipe":"waktu","t0":%d,"ts":%d}' % (t0, int(time.time() * 1000)))
                continue
            if tipe == "status":
                HUNT.on_papan(label, gid, msg)
                continue

            # Satu pesan rusak tidak boleh mematikan soket papan: sebelum ini
            # pengecualian di sini menutup koneksi dengan kode 1011 dan papan
            # mengulang tersambung-putus sepanjang sesi.
            try:
                if path == "/beacon":
                    HUNT.on_beacon(msg)
                else:
                    HUNT.on_hunter(msg)
            except Exception as err:                       # noqa: BLE001
                dibuang += 1
                if dibuang <= 3 or dibuang % 100 == 0:
                    print(f"[{timestamp()}] {label} kelompok {gid}: pesan dibuang "
                          f"({type(err).__name__}: {err}), ke-{dibuang} di soket ini")

    except ConnectionClosed:
        pass
    finally:
        kode = getattr(connection, "close_code", None)
        # Papan yang hanya pernah mengirim kunci salah tidak punya kelompok
        # yang sah; sebut kelompok yang diakuinya supaya asisten tahu papan
        # kelompok mana yang salah menempel HUNT_KEY.
        siapa = (str(owned) if owned is not None
                 else f"? (mengaku {mengaku})" if mengaku is not None else "?")
        print(f"[{timestamp()}] {label} terputus (kelompok "
              f"{siapa}, hidup "
              f"{time.monotonic() - dibuka:.1f} dtk, {pesan_n} pesan, "
              f"{dibuang} dibuang, {salah} kunci salah, kode "
              f"{kode if kode is not None else '?'}"
              # "kode" adalah yang dikirim papan; papan yang kita tutup membalas 1000
              f"{', ditutup server: ' + ditutup_kita if ditutup_kita else ''})")
        tersisa = 0
        if dihitung is not None:
            tersisa = HUNT.soket.get(dihitung, 1) - 1
            if tersisa > 0:
                HUNT.soket[dihitung] = tersisa
            else:
                HUNT.soket.pop(dihitung, None)
                tersisa = 0
        # Hanya soket terakhir papan itu yang menandainya offline
        if owned is not None and tersisa == 0 and owned in HUNT.groups:
            if path == "/beacon":
                HUNT.groups[owned]["beacon_online"] = False
                HUNT.note("beacon-hening", owned)
            else:
                HUNT.groups[owned]["connected"] = False
                HUNT.note("hilang", owned)
        HUNT.rev += 1


async def kirim(connection: ServerConnection, tipe: str, **fields) -> None:
    """Balasan langsung ke satu klien, di luar siaran 10 Hz.

    Siaran mengirim bingkai yang identik untuk semua orang, jadi balasan
    pribadi dibedakan oleh medan "tipe". Urutan antara balasan ini dan
    bingkai siaran berikutnya TIDAK dijamin -- keduanya ditulis dari tugas
    yang berbeda. Karena itu balasan bersifat pemberitahuan saja; yang
    menggerakkan tampilan tetap bingkai siaran.
    """
    try:
        await connection.send(json.dumps({"tipe": tipe, **fields}))
    except (ConnectionClosed, RuntimeError):
        pass


def _grup_valid(value) -> int | None:
    try:
        gid = int(value)
    except (TypeError, ValueError):
        return None
    return gid if 1 <= gid <= MAX_GRUP_ID else None


def boleh_unggah(meta: dict, gid: int) -> bool:
    """Hanya anggota kelompok itu sendiri (atau asisten) yang boleh."""
    if meta["peran"] == PERAN_ASISTEN:
        return True
    return (meta["peran"] == PERAN_ANGGOTA and meta["grup"] == gid
            and terikat(meta))


async def terima_foto(connection: ServerConnection, meta: dict,
                      data: bytes) -> None:
    """Bingkai biner: badan foto yang headernya sudah diumumkan."""
    unggah = meta.get("unggah")
    meta["unggah"] = None
    if unggah is None:
        await kirim(connection, "galat", alasan="tidak ada unggahan tertunda")
        return

    # Peramban tahu persis ukuran Blob-nya, jadi kesamaan mutlak adalah
    # pemeriksaan yang benar dan sekaligus menangkap kiriman yang terpotong.
    if len(data) != unggah["ukuran"]:
        await kirim(connection, "balas", aksi="foto", ok=False,
                    alasan="ukuran berkas tidak cocok")
        return

    ext = unggah["ext"]
    if not data.startswith(SNIFF_FOTO[ext]):
        await kirim(connection, "balas", aksi="foto", ok=False,
                    alasan="isi berkas bukan gambar")
        return

    gid = unggah["grup"]
    slot = HUNT.groups.get(gid)
    if slot is None:
        await kirim(connection, "balas", aksi="foto", ok=False,
                    alasan="kelompok belum mengirim data")
        return

    nama = f"g{gid:02d}-{slot['klaim_ke'] + 1:04d}-{secrets.token_hex(4)}{ext}"
    folder = ronde_dir()
    try:
        await asyncio.to_thread(folder.mkdir, parents=True, exist_ok=True)
        await asyncio.to_thread((folder / nama).write_bytes, data)
    except OSError as err:
        print(f"[{timestamp()}] foto gagal ditulis: {err}")
        await kirim(connection, "balas", aksi="foto", ok=False,
                    alasan="penyimpanan gagal")
        return

    slot["foto_riwayat"].append(nama)
    del slot["foto_riwayat"][:-MAX_FOTO_PER_GRUP]
    HUNT.rev += 1
    print(f"[{timestamp()}] foto kelompok {gid}: {nama} ({len(data)} bait)")
    await kirim(connection, "balas", aksi="foto", ok=True,
                berkas=nama, url=f"/foto/{nama}")


def _penerima_ping(gid: int) -> list[ServerConnection]:
    """Siapa yang boleh melihat sinyal kelompok ini: anggotanya dan asisten."""
    return [conn for conn, meta in VIEWERS.items()
            if meta["peran"] == PERAN_ASISTEN or meta.get("grup") == gid]


async def kirim_riwayat_ping(connection: ServerConnection, meta: dict) -> None:
    """Lima sinyal terakhir, supaya ponsel yang baru masuk tidak buta."""
    if meta["peran"] == PERAN_ASISTEN:
        daftar = [p for g in sorted(HUNT.pings) for p in HUNT.pings[g]]
        daftar.sort(key=lambda p: p["id"])
    elif meta.get("grup") is not None:
        daftar = list(HUNT.pings.get(meta["grup"], []))
    else:
        return
    await kirim(connection, "ping_riwayat", daftar=daftar)


async def kirim_ping(connection: ServerConnection, meta: dict, kode) -> None:
    """Satu sinyal tim, hanya ke kelompoknya sendiri dan ke asisten."""
    gid = meta.get("grup")
    if gid is None or not meta.get("nim") or not terikat(meta):
        await kirim(connection, "balas", aksi="ping", ok=False,
                    alasan="masuk dengan NIM dulu")
        return
    if kode not in PING_KODE:
        await kirim(connection, "balas", aksi="ping", ok=False,
                    alasan="sinyal tidak dikenal")
        return
    now = time.monotonic()
    if now - meta["ping_at"] < HUNT.aturan["jeda_sinyal"]:
        await kirim(connection, "balas", aksi="ping", ok=False,
                    alasan="tunggu sebentar", kode="terlalu_cepat")
        return
    meta["ping_at"] = now

    HUNT.ping_seq += 1
    ping = {
        "id": HUNT.ping_seq,
        "grup": gid,
        "kode": kode,
        "dari": nama_depan(meta["nama"]),
        # Nomor koneksi pengirim (bukan rahasia; sama dengan yang dicatat
        # log) supaya ponsel pengirim mengenali sinyalnya sendiri.
        "dari_id": meta["id"],
        "at": timestamp(),
        "t": HUNT.detik(),
    }
    riwayat = HUNT.pings.setdefault(gid, [])
    riwayat.append(ping)
    del riwayat[:-PING_RIWAYAT]

    payload = json.dumps({"tipe": "ping", **ping})
    targets = _penerima_ping(gid)
    await asyncio.gather(*(t.send(payload) for t in targets),
                         return_exceptions=True)
    await kirim(connection, "balas", aksi="ping", ok=True)


def simpan_sapuan(meta: dict, msg: dict) -> tuple[bool, str]:
    """Validasi dan simpan satu sapuan 8 arah dari anggota kelompok."""
    gid = meta.get("grup")
    if gid is None or not meta.get("nim") or not terikat(meta):
        return False, "masuk dengan NIM dulu"

    arah = msg.get("arah")
    if not isinstance(arah, list) or len(arah) != SAPUAN_ARAH:
        return False, f"sapuan butuh {SAPUAN_ARAH} arah"
    bersih: list[float | None] = []
    for nilai in arah:
        if nilai is None:
            bersih.append(None)
            continue
        if isinstance(nilai, bool) or not isinstance(nilai, (int, float)):
            return False, "nilai arah tidak sah"
        if not (SAPUAN_RSSI_MIN <= float(nilai) <= SAPUAN_RSSI_MAX):
            return False, "nilai arah di luar rentang RSSI"
        bersih.append(round(float(nilai), 1))
    if sum(1 for v in bersih if v is not None) < HUNT.aturan["sapuan_min"]:
        return False, f"paling sedikit {HUNT.aturan['sapuan_min']:g} arah terekam"

    mode = msg.get("mode", "manual")
    if mode not in ("manual", "kompas"):
        return False, "mode sapuan tidak dikenal"
    awal = msg.get("awal_deg")
    if awal is not None:
        if isinstance(awal, bool) or not isinstance(awal, (int, float)) \
                or not 0 <= float(awal) < 360:
            return False, "arah awal tidak sah"
        awal = round(float(awal), 1)

    terisi = [(i, v) for i, v in enumerate(bersih) if v is not None]
    terkuat = max(terisi, key=lambda p: p[1])[0]
    oleh = nama_depan(meta["nama"])
    HUNT.sapuan[gid] = {
        "arah": bersih, "mode": mode, "awal_deg": awal,
        "terkuat": terkuat, "oleh": oleh, "t": HUNT.detik(),
        "at": timestamp(),
    }
    HUNT.note("sapuan", gid, terkuat=terkuat)
    return True, ""


def tanpa_nama(bingkai: dict) -> dict:
    """Bingkai untuk yang menonton tanpa kode papan: tanpa nama siapa pun."""
    return {**bingkai, "sapuan": {
        g: {k: v for k, v in s.items() if k != "oleh"} for g, s in bingkai["sapuan"].items()}}


async def handle_viewer(connection: ServerConnection) -> None:
    ip = klien_ip(connection)
    # Pagar per alamat, sebelum soket ini didaftarkan sebagai penonton
    if koneksi_ip(ip) >= KONEKSI_IP_MAKS:
        await connection.close(1008, "terlalu banyak percobaan")
        return
    meta = {
        "id": secrets.token_hex(4),   # untuk log, bukan rahasia
        "peran": PERAN_TAMU,
        "grup": None,
        "nim": None,
        "sesi": None,
        "ip": ip,
        "sejak": time.monotonic(),
        "gagal": 0,
        "gagal_masuk": 0,
        "unggah": None,
        "dev": None,
        "nama": "",
        "ping_at": 0.0,
        "berkode": False,
    }
    VIEWERS[connection] = meta
    print(f"[{timestamp()}] papan skor dibuka ({meta['ip']})")

    try:
        await connection.send(json.dumps(tanpa_nama(HUNT.snapshot())))
        async for raw in connection:
            # Bingkai biner HARUS ditangani sebelum json.loads: memanggil
            # json.loads pada bait JPEG memunculkan UnicodeDecodeError, yang
            # merupakan turunan ValueError dan BUKAN JSONDecodeError -- ia
            # akan lolos dari except di bawah dan mematikan korutin ini.
            if isinstance(raw, (bytes, bytearray)):
                await terima_foto(connection, meta, bytes(raw))
                continue

            try:
                msg = json.loads(raw)
            except (json.JSONDecodeError, TypeError, UnicodeDecodeError):
                continue
            if not isinstance(msg, dict):
                continue

            await layani_aksi(connection, meta, msg)

    except ConnectionClosed:
        pass
    finally:
        VIEWERS.pop(connection, None)


async def layani_aksi(connection: ServerConnection, meta: dict,
                      msg: dict) -> None:
    """Satu perintah dari peramban."""
    aksi = msg.get("aksi")

    # Token boleh dibawa per pesan maupun ditetapkan sekali lewat "halo".
    # Pesan yang membawa token sendiri menang; selebihnya peran koneksi yang
    # menentukan. Dengan begitu tab asisten tidak perlu mengirim ulang token
    # tiap tindakan, tetapi satu tindakan lepas dari tab lain tetap bisa.
    berwenang = meta["peran"] == PERAN_ASISTEN or (
        not terblokir(meta["ip"]) and token_ok(msg.get("token")))
    if kode_ok(msg.get("kode_papan")):
        meta["berkode"] = True

    if aksi in AKSI_ASISTEN and not berwenang:
        meta["gagal"] += 1
        # Hanya token yang dicoba dan salah yang dihitung per alamat; tamu
        # yang menekan tombol asisten tanpa token membawa token kosong
        if msg.get("token") is not None:
            catat_gagal(meta["ip"])
        await kirim(connection, "balas", aksi=aksi, ok=False,
                    alasan="butuh token asisten")
        if meta["gagal"] >= MAX_GAGAL_TOKEN or terblokir(meta["ip"]):
            await connection.close(1008, "terlalu banyak percobaan")
        return

    # Keanggotaan kelompok TIDAK lagi datang dari klien. Versi sebelumnya
    # mempercayai "grup" apa pun yang dikirim peramban, sehingga sebuah
    # ponsel dapat mengaku kelompok mana saja hanya dengan menyunting satu
    # medan. Sekarang satu-satunya jalan masuk adalah NIM yang dicocokkan ke
    # sesi yang sedang berjalan, dan hasilnya dihitung ulang di sini pada
    # tiap sambung ulang -- bukan diingat dari yang lalu.
    def terapkan_nim(nim_mentah) -> tuple[int | None, str, str]:
        if not isinstance(nim_mentah, str) or not NIM_RE.match(nim_mentah.strip()):
            return None, "NIM tidak sah", "nim_cacat"
        if JADWAL["aktif"] is None:
            return None, "belum ada sesi yang berjalan", "tak_ada_sesi"
        found = cari_nim(nim_mentah)
        if found is None:
            return None, "NIM tidak terdaftar di sesi ini", "tak_terdaftar"
        return found["grup"], "", ""

    if aksi == "masuk":
        # Pencarian ini terbuka di internet, jadi dua pagar: kode papan dari
        # tautan situs IRIS (tanpanya NIM tidak dicoba sama sekali), dan
        # hitungan kegagalan per alamat peramban. Balasannya tidak pernah
        # memuat lebih dari catatan orang yang baru saja mengetikkan NIM-nya
        # sendiri.
        if meta["gagal_masuk"] >= MAX_GAGAL_MASUK or terblokir_nim(meta["ip"]):
            await kirim(connection, "masuk", ok=False,
                        alasan="terlalu banyak percobaan",
                        kode="terlalu_sering", tunggu=sisa_blokir_nim(meta["ip"]))
            return
        if not (berwenang or kode_ok(msg.get("kode_papan"))
                or _dikenal(msg.get("nim"), _dev_bersih(msg.get("dev")))):
            meta["gagal_masuk"] += 1
            await kirim(connection, "masuk", ok=False,
                        alasan="buka papan lewat tautan dari situs IRIS",
                        kode="kode_papan")
            return
        # Satu koneksi, satu orang. Berganti NIM berarti keluar dulu; tanpa
        # ini sebuah ponsel yang sudah masuk bisa pindah ke kelompok lain
        # hanya dengan mengetikkan NIM lain.
        nim = msg.get("nim")
        if meta["nim"] and isinstance(nim, str) and nim.strip().upper() != meta["nim"]:
            await kirim(connection, "masuk", ok=False,
                        alasan="keluar dulu sebelum masuk dengan NIM lain",
                        kode="sudah_masuk", grup=meta["grup"])
            return
        gid, alasan, kode = terapkan_nim(nim)
        if gid is None:
            meta["gagal_masuk"] += 1
            catat_gagal_nim(meta["ip"])
            await kirim(connection, "masuk", ok=False, alasan=alasan, kode=kode)
            return

        dev = _dev_bersih(msg.get("dev"))
        if _dipakai_ponsel_lain(connection, nim.strip().upper(), dev):
            await kirim(connection, "masuk", ok=False,
                        alasan="NIM ini sedang dipakai di ponsel lain",
                        kode="sedang_dipakai")
            return

        orang = cari_nim(nim)
        meta["grup"] = gid
        meta["nim"] = nim.strip().upper()
        meta["nama"] = orang["nama"]
        meta["sesi"] = JADWAL["aktif"]
        meta["dev"] = dev
        _catat_kenal(meta["nim"], dev)
        if meta["peran"] != PERAN_ASISTEN:
            meta["peran"] = PERAN_ANGGOTA
        print(f"[{timestamp()}] masuk: kelompok {gid} ({meta['ip']})")
        await kirim(connection, "masuk", ok=True, grup=gid,
                    nama=orang["nama"], sesi=JADWAL["aktif"],
                    peran=meta["peran"], id=meta["id"],
                    peran_tim=PERAN.get(meta["nim"]))
        await kirim_riwayat_ping(connection, meta)
        return

    if aksi == "keluar":
        # Keluar sungguhan: NIM dilepas di server (ponsel lain boleh memakainya
        # sekarang), dan peran asisten ikut gugur supaya ponsel yang dipinjam
        # tidak tetap berwenang. Menyambung ulang tidak mengembalikan apa-apa
        # karena klien juga menghapus NIM dan tokennya.
        if meta.get("nim"):
            KENAL.pop(meta["nim"], None)
        _lepas(meta)
        meta["peran"] = PERAN_TAMU
        meta["gagal"] = 0
        print(f"[{timestamp()}] keluar ({meta['ip']})")
        await kirim(connection, "keluar", ok=True, peran=meta["peran"],
                    id=meta["id"], sesi=JADWAL["aktif"])
        return

    if aksi == "lepas_nim":
        # Asisten membebaskan NIM yang macet di ponsel yang hilang atau mati.
        nim = msg.get("nim")
        if not isinstance(nim, str) or not NIM_RE.match(nim.strip()):
            await kirim(connection, "balas", aksi="lepas_nim", ok=False,
                        alasan="NIM tidak sah")
            return
        jumlah = await _lepas_nim_semua(nim.strip().upper())
        await kirim(connection, "balas", aksi="lepas_nim", ok=True, jumlah=jumlah)
        return

    if aksi == "kunci_baru":
        kunci_putar()
        HUNT.note("kunci-baru")
        await kirim(connection, "balas", aksi="kunci_baru", ok=True,
                    epoch=KUNCI["epoch"])
        return

    if aksi == "halo":
        punya_token = msg.get("token") is not None
        if punya_token and (terblokir(meta["ip"]) or not token_ok(msg.get("token"))):
            meta["gagal"] += 1
            catat_gagal(meta["ip"])
            await kirim(connection, "halo", ok=False, alasan="token salah",
                        peran=meta["peran"], grup=meta["grup"],
                        ronde=HUNT.ronde, sesi=JADWAL["aktif"],
                        roster_rev=JADWAL["rev"])
            if meta["gagal"] >= MAX_GAGAL_TOKEN or terblokir(meta["ip"]):
                await connection.close(1008, "terlalu banyak percobaan")
            return

        nim_kirim = msg.get("nim")
        dev = _dev_bersih(msg.get("dev"))

        # Halo bukan jalan untuk berganti orang atau keluar: sebuah halo
        # basi dari tab lain tidak boleh memindahkan ponsel yang sudah masuk,
        # dan tidak boleh mengeluarkannya. Keduanya hanya lewat "masuk" dan
        # "keluar".
        if meta["nim"]:
            if isinstance(nim_kirim, str) and nim_kirim.strip().upper() != meta["nim"]:
                await kirim(connection, "halo", ok=False, kode="sudah_masuk",
                            alasan="keluar dulu sebelum masuk dengan NIM lain",
                            peran=meta["peran"], grup=meta["grup"], id=meta["id"],
                            ronde=HUNT.ronde, sesi=JADWAL["aktif"],
                            roster_rev=JADWAL["rev"], nama=meta["nama"],
                            peran_tim=PERAN.get(meta["nim"]))
                return
            # Tanpa token berarti bukan asisten: tombol "Kunci Ruang Kendali"
            # di klien menjatuhkan tokennya lalu mengirim halo, dan itu harus
            # benar-benar menurunkan wewenangnya.
            meta["peran"] = PERAN_ASISTEN if punya_token else PERAN_ANGGOTA
            await kirim(connection, "halo", ok=True, peran=meta["peran"],
                        grup=meta["grup"], id=meta["id"], ronde=HUNT.ronde,
                        sesi=JADWAL["aktif"], roster_rev=JADWAL["rev"],
                        nama=meta["nama"],
                        kode_papan=kode_papan() if meta["peran"] == PERAN_ASISTEN else None,
                        usang=meta["peran"] == PERAN_ASISTEN and HALAMAN_USANG,
                        peran_tim=PERAN.get(meta["nim"]))
            await kirim_riwayat_ping(connection, meta)
            return

        alasan = ""
        kode = ""
        gid = None
        tunggu = 0
        if nim_kirim is not None:
            if terblokir_nim(meta["ip"]):
                alasan, kode = "terlalu banyak percobaan", "terlalu_sering"
                tunggu = sisa_blokir_nim(meta["ip"])
            elif not (punya_token or kode_ok(msg.get("kode_papan"))
                      or _dikenal(nim_kirim, dev)):
                alasan, kode = "buka papan lewat tautan dari situs IRIS", "kode_papan"
            else:
                gid, alasan, kode = terapkan_nim(nim_kirim)
                if gid is not None and _dipakai_ponsel_lain(
                        connection, nim_kirim.strip().upper(), dev):
                    gid, alasan, kode = None, "NIM ini sedang dipakai di ponsel lain", "sedang_dipakai"
        if gid is not None:
            meta["grup"] = gid
            meta["nim"] = nim_kirim.strip().upper()
            meta["sesi"] = JADWAL["aktif"]
            meta["dev"] = dev
            _catat_kenal(meta["nim"], dev)
        else:
            meta["grup"] = None
            meta["nim"] = None
            meta["sesi"] = None
        orang = cari_nim(meta["nim"]) if meta["nim"] else None
        meta["nama"] = orang["nama"] if orang else ""

        if punya_token:
            meta["peran"] = PERAN_ASISTEN
        elif gid is not None:
            meta["peran"] = PERAN_ANGGOTA
        else:
            meta["peran"] = PERAN_TAMU

        # ok=False dengan peran "tamu" adalah bagaimana sebuah ponsel dari
        # sesi sebelumnya diberi tahu untuk melupakan dirinya sendiri.
        await kirim(connection, "halo", ok=not alasan, alasan=alasan, kode=kode,
                    tunggu=tunggu,
                    peran=meta["peran"], grup=meta["grup"], id=meta["id"],
                    ronde=HUNT.ronde, sesi=JADWAL["aktif"],
                    roster_rev=JADWAL["rev"],
                    nama=meta["nama"],
                    # Asisten membawa kode ke proyektor dan ke tautan
                    kode_papan=kode_papan() if meta["peran"] == PERAN_ASISTEN else None,
                    usang=meta["peran"] == PERAN_ASISTEN and HALAMAN_USANG,
                    peran_tim=PERAN.get(meta["nim"]) if meta["nim"] else None)
        await kirim_riwayat_ping(connection, meta)
        return

    if aksi == "tim_peran":
        if meta["grup"] is None or not meta["nim"] or not terikat(meta):
            await kirim(connection, "balas", aksi="tim_peran", ok=False,
                        alasan="masuk dengan NIM dulu")
            return
        peran = msg.get("peran")
        if peran is not None and peran not in PERAN_TIM:
            await kirim(connection, "balas", aksi="tim_peran", ok=False,
                        alasan="peran tidak dikenal")
            return
        if peran is None:
            PERAN.pop(meta["nim"], None)
        else:
            PERAN[meta["nim"]] = peran
        HUNT.rev += 1
        await kirim(connection, "balas", aksi="tim_peran", ok=True, peran=peran)
        return

    if aksi == "ping":
        await kirim_ping(connection, meta, msg.get("kode"))
        return

    if aksi == "panggil_asisten":
        gid = meta["grup"]
        if gid is None or not terikat(meta):
            await kirim(connection, "balas", aksi="panggil_asisten", ok=False,
                        alasan="masuk dengan NIM dulu")
            return
        if msg.get("batal"):
            HUNT.panggil.pop(gid, None)
            HUNT.rev += 1
        elif gid not in HUNT.panggil:
            HUNT.panggil[gid] = time.monotonic()
            HUNT.note("panggil", gid)
        await kirim(connection, "balas", aksi="panggil_asisten", ok=True,
                    aktif=gid in HUNT.panggil)
        return

    if aksi == "panggil_selesai":
        gid = _grup_valid(msg.get("grup"))
        if gid is None or gid not in HUNT.panggil:
            await kirim(connection, "balas", aksi="panggil_selesai", ok=False,
                        alasan="kelompok itu tidak sedang memanggil")
            return
        HUNT.panggil.pop(gid, None)
        HUNT.rev += 1
        await kirim(connection, "balas", aksi="panggil_selesai", ok=True, grup=gid)
        return

    if aksi == "sapuan":
        ok, alasan = simpan_sapuan(meta, msg)
        await kirim(connection, "balas", aksi="sapuan", ok=ok, alasan=alasan)
        return

    if aksi == "pengumuman":
        teks = msg.get("teks")
        if not isinstance(teks, str):
            teks = ""
        teks = "".join(c for c in teks if c.isprintable()).strip()
        if len(teks) > MAX_PENGUMUMAN:
            await kirim(connection, "balas", aksi="pengumuman", ok=False,
                        alasan=f"paling banyak {MAX_PENGUMUMAN} karakter")
            return
        if teks:
            HUNT.pengumuman_seq += 1
            HUNT.pengumuman = {"id": HUNT.pengumuman_seq, "teks": teks,
                               "at": timestamp(), "t": HUNT.detik()}
            HUNT.note("pengumuman")
        else:
            HUNT.pengumuman = None
            HUNT.rev += 1
        await kirim(connection, "balas", aksi="pengumuman", ok=True,
                    aktif=HUNT.pengumuman is not None)
        return

    if aksi == "aba_aba":
        HUNT.note("aba-aba")
        await kirim(connection, "balas", aksi="aba_aba", ok=True)
        return

    if aksi == "arena":
        # Mengubah jari-jari menggeser seluruh tangga panas seketika, persis
        # seperti --arena, tetapi tanpa menyalakan ulang server (dan karena
        # itu tanpa kehilangan ronde yang sedang berjalan).
        try:
            nilai = float(msg.get("arena_m"))
        except (TypeError, ValueError):
            nilai = float("nan")
        if not ARENA_MIN_M <= nilai <= ARENA_MAX_M:
            await kirim(connection, "balas", aksi="arena", ok=False,
                        alasan=f"jari-jari arena {ARENA_MIN_M:.0f} sampai "
                               f"{ARENA_MAX_M:.0f} m")
            return
        aturan_ubah({"arena_m": nilai})
        HUNT.note("arena", arena_m=HUNT.arena_m)
        await kirim(connection, "balas", aksi="arena", ok=True,
                    arena_m=HUNT.arena_m)
        return

    if aksi == "aturan":
        ok, alasan = aturan_ubah(msg.get("isi"))
        await kirim(connection, "balas", aksi="aturan", ok=ok, alasan=alasan)
        return

    if aksi == "foto_mulai":
        await mulai_unggah(connection, meta, msg)
        return

    if aksi == "klaim":
        gid = _grup_valid(msg.get("grup"))
        if gid is None:
            await kirim(connection, "balas", aksi="klaim", ok=False,
                        alasan="nomor kelompok tidak sah")
            return
        if not boleh_unggah(meta, gid):
            await kirim(connection, "balas", aksi="klaim", ok=False,
                        alasan="hanya kelompok itu sendiri yang boleh mengklaim")
            return
        foto = msg.get("foto")
        if foto is not None:
            slot_foto = HUNT.groups.get(gid)
            if (not isinstance(foto, str) or len(foto) > 80 or slot_foto is None
                    or foto not in slot_foto["foto_riwayat"]):
                await kirim(connection, "balas", aksi="klaim", ok=False,
                            alasan="foto tidak dikenal")
                return
        ok, alasan = HUNT.claim(gid, foto)
        await kirim(connection, "balas", aksi="klaim", ok=ok, alasan=alasan,
                    urut=HUNT.groups[gid]["klaim_urut"] if ok else None)
        return

    if aksi == "konfirmasi":
        gid = _grup_valid(msg.get("grup"))
        if gid is None:
            await kirim(connection, "balas", aksi="konfirmasi", ok=False,
                        alasan="nomor kelompok tidak sah")
            return
        ok, alasan = HUNT.confirm(gid, paksa=bool(msg.get("paksa")))
        await kirim(connection, "balas", aksi="konfirmasi", ok=ok, alasan=alasan)
        return

    if aksi == "tolak":
        gid = _grup_valid(msg.get("grup"))
        if gid is None:
            await kirim(connection, "balas", aksi="tolak", ok=False,
                        alasan="nomor kelompok tidak sah")
            return
        ok, alasan = HUNT.reject(gid, str(msg.get("alasan", "")))
        await kirim(connection, "balas", aksi="tolak", ok=ok, alasan=alasan)
        return

    if aksi == "kalibrasi":
        gid = _grup_valid(msg.get("grup"))
        if gid is None:
            await kirim(connection, "balas", aksi="kalibrasi", ok=False,
                        alasan="nomor kelompok tidak sah")
            return
        ok, alasan = HUNT.calibrate(gid)
        await kirim(connection, "balas", aksi="kalibrasi", ok=ok, alasan=alasan)
        return

    if aksi == "reset":
        await ronde_baru_dari_asisten()
        await kirim(connection, "balas", aksi="reset", ok=True)
        return

    if aksi == "jadwal_set":
        ok, alasan = jadwal_set(msg.get("sesi"), msg.get("regu") or {})
        if ok and isinstance(msg.get("jam"), list):
            ok, alasan = jadwal_jam(msg.get("jam"))
        await kirim(connection, "balas", aksi="jadwal_set", ok=ok,
                    alasan=alasan, rev=JADWAL["rev"],
                    jadwal=jadwal_asisten() if ok else None)
        return

    if aksi == "jadwal_hapus":
        await jadwal_hapus()
        await kirim(connection, "balas", aksi="jadwal_hapus", ok=True,
                    rev=JADWAL["rev"], jadwal=jadwal_asisten())
        return

    if aksi == "jadwal_baca":
        # Satu-satunya jalan keluar NIM selain balasan "masuk", dan ia ada
        # di belakang token karena asisten memang harus melihat daftar yang
        # baru saja diketiknya.
        await kirim(connection, "balas", aksi="jadwal_baca", ok=True,
                    jadwal=jadwal_asisten())
        return

    if aksi == "sesi_mulai":
        sid = msg.get("sesi")
        if sesi_oleh_id(sid) is None:
            await kirim(connection, "balas", aksi="sesi_mulai", ok=False,
                        alasan="sesi tidak dikenal")
            return
        await sesi_mulai(int(sid), "manual")
        await kirim(connection, "balas", aksi="sesi_mulai", ok=True,
                    sesi=sid, jadwal=jadwal_asisten())
        return

    if aksi == "sesi_akhiri":
        if JADWAL["aktif"] is None:
            await kirim(connection, "balas", aksi="sesi_akhiri", ok=False,
                        alasan="tidak ada sesi yang berjalan")
            return
        await sesi_akhiri("manual")
        await kirim(connection, "balas", aksi="sesi_akhiri", ok=True,
                    jadwal=jadwal_asisten())
        return

    if aksi:
        await kirim(connection, "galat", alasan=f"perintah tidak dikenal: {aksi}")


async def mulai_unggah(connection: ServerConnection, meta: dict,
                       msg: dict) -> None:
    """Header foto. Menolak di sini menghemat 300 KB lewat Wi-Fi ramai."""
    def tolak(alasan: str):
        return kirim(connection, "balas", aksi="foto_mulai", ok=False,
                     alasan=alasan)

    gid = _grup_valid(msg.get("grup"))
    if gid is None:
        await tolak("nomor kelompok tidak sah")
        return
    if not boleh_unggah(meta, gid):
        await tolak("hanya anggota kelompok itu yang boleh mengunggah")
        return
    if meta["unggah"] is not None:
        await tolak("unggahan sebelumnya belum selesai")
        return

    mime = msg.get("mime")
    if mime not in MIME_FOTO:
        await tolak("format tidak didukung")
        return

    try:
        ukuran = int(msg.get("ukuran", 0))
    except (TypeError, ValueError):
        ukuran = 0
    if not 0 < ukuran <= MAX_FOTO_BYTES:
        await tolak("berkas terlalu besar")
        return

    slot = HUNT.groups.get(gid)
    if slot is not None and len(slot["foto_riwayat"]) >= MAX_FOTO_PER_GRUP:
        await tolak("batas foto kelompok tercapai")
        return

    try:
        total = sum(1 for _ in ronde_dir().glob("*")) if ronde_dir().is_dir() else 0
    except OSError:
        total = 0
    if total >= MAX_FOTO_TOTAL:
        await tolak("penyimpanan penuh")
        return

    # Penjaga yang sama dengan tombol klaim: menolak unggahan yang klaimnya
    # tidak mungkin diterima, sebelum bitnya menyeberang.
    boleh, alasan = HUNT.claim_armed(gid)
    if not boleh:
        await tolak(alasan)
        return

    meta["unggah"] = {"grup": gid, "ukuran": ukuran, "ext": MIME_FOTO[mime],
                      "at": time.monotonic()}
    await kirim(connection, "balas", aksi="foto_mulai", ok=True)


async def broadcast_loop() -> None:
    """Menggambar ulang pada laju tetap, bukan tiap paket masuk.

    Bingkai hanya dikirim bila ada yang berubah (HUNT.rev naik tiap paket
    radio dan tiap peristiwa) atau detiknya berganti (jam, sisa waktu, tanda
    hening). Di antara ronde, atau saat tidak ada papan yang memancar, itu
    satu bingkai per detik, bukan sepuluh. Blok "model" dan "radio" hampir
    tidak pernah berubah, jadi hanya ikut bila isinya berubah; ponsel yang
    baru tersambung sudah mendapat bingkai penuh dari handle_viewer.
    """
    period = 1.0 / BROADCAST_HZ
    rev_terakhir = -1
    detik_terakhir = -1
    statis_terakhir: str | None = None

    while True:
        await asyncio.sleep(period)
        # Jejak dicuplik SEBELUM pemeriksaan penonton: ronde tetap tercatat
        # utuh walau tidak ada satu tab pun yang terbuka, supaya tayangan
        # ulangnya tidak berlubang. cuplik() sendiri menjaga satu cuplikan
        # per detik perburuan.
        HUNT.cuplik()
        await revalidasi_penonton()
        if not VIEWERS:
            continue

        detik = int(time.monotonic())
        if HUNT.rev == rev_terakhir and detik == detik_terakhir:
            continue
        rev_terakhir, detik_terakhir = HUNT.rev, detik

        bingkai = HUNT.snapshot()
        statis = json.dumps([bingkai["model"], bingkai["radio"]], sort_keys=True)
        if statis == statis_terakhir:
            del bingkai["model"]
            del bingkai["radio"]
        statis_terakhir = statis
        frame = json.dumps(bingkai, separators=(",", ":"))
        frame_tamu = json.dumps(tanpa_nama(bingkai), separators=(",", ":"))
        # Dikirim serentak, bukan satu per satu: sebelumnya satu penonton
        # dengan Wi-Fi lemah menahan denyut untuk semua orang, dan unggahan
        # foto membuat itu lebih mudah terjadi.
        targets = list(VIEWERS.items())
        hasil = await asyncio.gather(
            *(viewer.send(frame if m["berkode"] or m["peran"] != PERAN_TAMU else frame_tamu)
              for viewer, m in targets),
            return_exceptions=True,
        )
        for (viewer, _), outcome in zip(targets, hasil):
            if isinstance(outcome, BaseException):
                VIEWERS.pop(viewer, None)


async def penjaga_sesi() -> None:
    """Denyut lambat: pergantian sesi, dan unggahan tertunda yang basi.

    Pergantian tidak cukup diperiksa saat ada yang membaca. Ia harus
    MENGHAPUS foto dari cakram, sedangkan pembaca alaminya adalah snapshot()
    -- dan siaran melewatkan denyutnya sama sekali ketika tidak ada penonton.
    Kalau tab terakhir ditutup pada menit ke-164, tidak ada lagi yang
    membaca, dan foto lima kelompok praktikan bernama akan tinggal di
    cakram sampai server dijalankan ulang.
    """
    while True:
        await asyncio.sleep(SESI_SAPU_SEC)

        mulai_web = jadwal_impor_jika_berubah(JADWAL_IMPOR_PATH)
        if mulai_web is not None:
            await sesi_mulai(mulai_web, "Mulai Perburuan dari web")

        # Urutannya penting: sesi yang jatuh tempo ditutup lebih dulu,
        # supaya sesi berikutnya yang kebetulan sudah waktunya mulai tidak
        # langsung dibersihkan lagi oleh penutupan yang tertunda.
        if sesi_jatuh_tempo():
            await sesi_akhiri("batas waktu")

        # Jam hanya menyalakan sesi ketika tidak ada yang sedang berjalan.
        # Sebelumnya syaratnya "berbeda dari yang aktif", yang berarti
        # asisten menekan "mulai sesi 2" di tengah jendela sesi 3 akan
        # dibatalkan penjadwal sepuluh detik kemudian -- override yang
        # tidak meng-override apa pun.
        terjadwal = sesi_terjadwal_sekarang()
        if (JADWAL["aktif"] is None and terjadwal is not None
                and terjadwal not in JADWAL["selesai"]):
            await sesi_mulai(terjadwal, "terjadwal")

        now = time.monotonic()
        for meta in list(VIEWERS.values()):
            unggah = meta.get("unggah")
            if unggah and now - unggah["at"] > UNGGAH_BASI_SEC:
                meta["unggah"] = None


def cetak_token() -> None:
    """Token hanya muncul di konsol PC, tempat operator berada."""
    isi = f"  TOKEN ASISTEN:  {' '.join(TOKEN)}  "
    garis = "-" * len(isi)
    print(f"[{timestamp()}] +{garis}+")
    print(f"[{timestamp()}] |{isi}|")
    print(f"[{timestamp()}] +{garis}+")


async def main(host: str, port: int) -> None:
    global HALAMAN_USANG
    HALAMAN_USANG = halaman_usang()
    if HALAMAN_USANG:
        print(f"[{timestamp()}] PERHATIAN: public/index.html bukan hasil dari src/ yang ini. "
              "Jalankan python build.py.")
    kunci_muat()
    aturan_muat()
    jadwal_muat()
    # Only a round that goes on keeps its photos; anything else on the disk is an orphan.
    await sapu_awal(ronde_muat())
    mulai_web = jadwal_impor_jika_berubah(JADWAL_IMPOR_PATH)
    if mulai_web is not None:
        await sesi_mulai(mulai_web, "Mulai Perburuan dari web")

    # Kalau server dinyalakan di tengah jam sebuah sesi, sesi itulah yang
    # berlaku. Tanpa ini asisten harus menekan "mulai" setiap kali PC
    # dinyalakan ulang di tengah praktikum.
    terjadwal = sesi_terjadwal_sekarang()
    if (JADWAL["aktif"] is None and terjadwal is not None
            and terjadwal not in JADWAL["selesai"]):
        await sesi_mulai(terjadwal, "terjadwal saat dinyalakan")

    async with serve(handle, host, port, process_request=process_request,
                     ping_interval=20, ping_timeout=20,
                     max_size=WS_MAX_SIZE,
                     # Tanpa deflate per pesan: tiap bingkai dimampatkan sekali
                     # per ponsel di papan kecil ini, dan Cloudflare sudah
                     # memampatkan lalu lintas ke ponsel di tepinya.
                     compression=None):
        print(f"[{timestamp()}] Papan skor berjalan pada http://{host}:{port} "
              f"(jaringan {JARINGAN})")
        print(f"[{timestamp()}] Arena {HUNT.arena_m:.0f} m: "
              f"membara <= {HUNT.tangga()[0]:.0f} m, "
              f"sejuk <= {HUNT.tangga()[3]:.0f} m "
              f"(n = {HUNT.aturan['n']})")
        print(f"[{timestamp()}] Hunter -> ws://{host}:{port}/hunter")
        print(f"[{timestamp()}] Beacon -> ws://{host}:{port}/beacon")
        jam = " ".join(e["mulai"] for e in JADWAL["sesi"])
        print(f"[{timestamp()}] Sesi {jam} "
              f"(batas {HUNT.aturan['durasi_menit']:.0f} menit, "
              f"aktif={JADWAL['aktif']})")
        cetak_token()
        await asyncio.gather(broadcast_loop(), penjaga_sesi(), penyimpan_ronde())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Papan skor Perburuan LoRa IRIS")
    parser.add_argument("--host", default=HOST)
    parser.add_argument("--port", type=int, default=PORT)
    parser.add_argument(
        "--arena", type=float, default=ARENA_RADIUS_M, metavar="METER",
        help="jari-jari arena dalam meter; menggeser seluruh tangga panas "
             f"(bawaan {ARENA_RADIUS_M:.0f})")
    parser.add_argument(
        "--n", type=float, default=PATH_LOSS_N, dest="path_loss_n",
        help="eksponen path loss: 2.0 lapangan terbuka, 2.5-3.5 dalam "
             f"gedung bersekat (bawaan {PATH_LOSS_N})")
    parser.add_argument(
        "--rssi1m", type=float, default=RSSI_AT_1M, metavar="DBM",
        help="RSSI acuan pada jarak 1 meter; biasanya dikalibrasi dari papan "
             f"skor, bukan dari sini (bawaan {RSSI_AT_1M})")
    parser.add_argument(
        "--token", default=None, metavar="KODE",
        help="rahasia mesin ini (AKAR): dasar token asisten, kode papan, dan "
             "kunci papan, yang berganti tiap sesi berakhir; bila tidak diisi, "
             "sebuah rahasia acak dibangkitkan setiap server dinyalakan")
    parser.add_argument(
        "--tetap", action="store_true",
        help="tanpa pergantian kode: token asisten adalah --token itu sendiri "
             "dan kode papan serta kunci tidak pernah berganti (uji CI dan "
             "pengembangan, bukan PC lab)")
    parser.add_argument(
        "--sesi-durasi", type=float, default=SESI_DURASI_SEC / 60.0,
        metavar="MENIT", dest="sesi_durasi",
        help="berapa lama satu sesi berjalan sebelum rondenya dibersihkan "
             f"bersama seluruh foto (bawaan {SESI_DURASI_SEC // 60:.0f})")
    parser.add_argument(
        "--sesi-jam", default=None, metavar="JJ:MM,...", dest="sesi_jam",
        help="empat jam mulai sesi dipisah koma "
             f"(bawaan {','.join(JADWAL_MULAI)})")
    parser.add_argument(
        "--jadwal-impor", default=None, metavar="PATH", dest="jadwal_impor",
        help="berkas jadwal Modul 4 yang ditulis agent PC "
             f"(bawaan {JADWAL_IMPOR_PATH_BAWAAN})")
    parser.add_argument(
        "--jaringan", choices=JARINGAN_PILIHAN,
        default=os.environ.get("HUNT_NET", "internet"),
        help="jaringan perburuan: internet (hotspot ponsel, lewat tunnel) atau "
             "iris_iot (Wi-Fi IRIS_IOT dari PC); bawaan dari HUNT_NET, lalu internet")
    args = parser.parse_args()
    if args.jaringan not in JARINGAN_PILIHAN:   # nilai HUNT_NET tidak lewat choices
        parser.error(f"--jaringan/HUNT_NET harus salah satu dari {', '.join(JARINGAN_PILIHAN)}")
    JARINGAN = args.jaringan

    if args.jadwal_impor:
        JADWAL_IMPOR_PATH = pathlib.Path(args.jadwal_impor)

    if args.sesi_jam:
        pilihan = [j.strip() for j in args.sesi_jam.split(",") if j.strip()]
        if len(pilihan) != len(JADWAL_MULAI) or not all(
                JAM_RE.match(j) for j in pilihan):
            parser.error(f"--sesi-jam butuh {len(JADWAL_MULAI)} jam JJ:MM")
        JADWAL_MULAI = tuple(pilihan)

    # The options are this machine's defaults; what an asisten set (aturan.json) goes over them
    ATURAN_BAWAAN.update(arena_m=args.arena, n=args.path_loss_n, durasi_menit=max(1.0, args.sesi_durasi))
    HUNT.rssi_at_1m = RSSI_1M_BAWAAN = args.rssi1m
    AKAR = (args.token or buat_token()).strip().upper()
    TETAP = args.tetap
    muat_benih()

    try:
        asyncio.run(main(args.host, args.port))
    except KeyboardInterrupt:
        print("\nPapan skor dihentikan.")
    finally:
        # Tidak meninggalkan jejak: foto praktikan tidak menginap di PC. Di tengah
        # sesi rondenya disimpan, supaya menyalakan ulang server melanjutkannya.
        if JADWAL["aktif"] is not None:
            _tulis_json(RONDE_PATH, ronde_isi())
        else:
            shutil.rmtree(UPLOAD_DIR, ignore_errors=True)
