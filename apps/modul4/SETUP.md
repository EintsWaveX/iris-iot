> **Where this lives.** This directory is `apps/modul4` in the `iris-iot`
> repository, moved here from `IRIS ASO/modul4/` with its git history
> preserved (see that stage's commit for how). Every path below is written
> relative to the PC's install root (`/home/orangepi/IRIS-ASO`), not
> relative to this repo checkout — `modul4/server.py` here means
> `/home/orangepi/IRIS-ASO/modul4/server.py` on the PC. The PC never clones
> either repo directly; it receives a generated bundle built by
> `IRIS ASO/pc/build_bundle.py`, which pulls this directory's built
> output straight from a local `iris-iot` checkout. See that script and
> `IRIS ASO/pc/README.md` for the actual deploy path.

# Perburuan LoRa IRIS — papan skor (Modul 4)

Papan skor web untuk permainan berburu beacon LoRa. Berjalan pada PC Server
dan dibuka dari internet di **https://hunt.irisiotlab.com** (lewat Cloudflare
Tunnel; lihat `apps/web/deploy/DEPLOY.md` bagian 2a). Ponsel memakai data
selulernya sendiri, jadi bisa dibawa berkeliling gedung; hotspot Wi-Fi tidak
lagi dibuat oleh PC, melainkan oleh **satu ponsel tiap kelompok**.

```
Beacon 1 ─┐  hotspot ponsel     ┌── papan skor (proyektor)
Hunter 1 ─┤  kelompok 1 (IRIS-G1)│── ponsel tiap kelompok (data seluler)
Beacon 2 ─┤                      ├── ponsel/laptop asisten
Hunter 2 ─┤  LoRa 920 MHz,       │
   ...    ├── 5 pasang ──────────┼─ internet ─→ Cloudflare Tunnel ─→ PC Server
Beacon 5 ─┤  (sync word + slot   │              https://hunt.irisiotlab.com
Hunter 5 ─┘   sendiri per pasangan)              (modul4.service, 127.0.0.1:8080)
```

Satu alamat untuk semua orang. Peran dibedakan di dalam halamannya, bukan
oleh alamat yang berbeda: praktikan memasukkan NIM-nya sekali, asisten
mengetikkan token satu kali, proyektor memakai `?stage=1`.

---

## 1. Jaringan: dua pilihan, dipilih lab di situs

Papan ini bisa berjalan di dua jaringan. Lab memilihnya di situs IRIS
(Server > Jaringan Modul 4); PC meneruskannya ke `modul4.service` lewat
`--jaringan` (atau variabel `HUNT_NET`). Server berperilaku sama di keduanya:
kode papan dan kunci kelompok tetap wajib. Mode itu hanya dikabarkan ke klien
(`jaringan` di tiap bingkai dan di `/ringkas.json`) supaya kata-katanya cocok.

| | `internet` | `iris_iot` |
|---|---|---|
| Wi-Fi papan | hotspot ponsel `IRIS-G<n>` | `IRIS_IOT`, dibuat PC |
| Papan skor | `https://hunt.irisiotlab.com` (tunnel) | `http://192.168.4.1:8080` |
| Alamat dengar server | `127.0.0.1` | `0.0.0.0` |
| Ponsel anggota | data seluler | menyambung ke `IRIS_IOT` |
| Jam papan | `time.cloudflare.com` | NTP dari PC (chrony) |
| Layar tetap menyala | Wake Lock | video cadangan (http tidak punya Wake Lock) |

Bagian di bawah menguraikan mode `internet`.

### Mode internet: hotspot ponsel tiap kelompok

Di mode ini PC bukan access point: ponsel harus bisa dibawa berburu di
lapangan, dan jangkauan Wi-Fi PC tidak menjangkau arena ratusan meter.

- Satu ponsel tiap kelompok menyalakan hotspot bernama **`IRIS-G<n>`** (n =
  nomor kelompok) dengan kata sandi yang tertulis di sketsa dan di langkah
  Perburuan situs. Nama dan sandinya ditampilkan di langkah itu.
- **Beacon dan Hunter** kelompok itu menyambung ke hotspot tersebut dan
  menjangkau `hunt.irisiotlab.com:443` lewat WebSocket aman (`wss://`).
- **Beacon dinyalakan dan disambungkan dulu selagi dekat ponsel itu**, baru
  disembunyikan. Di luar jangkauan hotspot, Wi-Fi-nya lepas; radio LoRa-nya
  tetap memancar, hanya laporan ke papan skor yang berhenti, dan paket yang
  hilang dihitung dari selisih nomor urut yang dilaporkan Hunter.
- Ponsel anggota lain **tidak** menyambung ke mana pun; cukup data seluler.
- Jam papan berasal dari `time.cloudflare.com` (SNTP), bukan lagi dari PC.
  Beacon dan Hunter satu kelompok memakai sumber dan hotspot yang sama, jadi
  selisih keduanya tetap sahih; ketelitiannya puluhan milidetik, tidak lagi
  di bawah satu milidetik seperti NTP lokal, dan jurnal menyebutnya.
- Sebagian ponsel dan operator membuang UDP port 123, sehingga NTP tidak pernah
  menjawab. Papan lalu meminta waktu lewat soketnya sendiri (`tipe: "waktu"`,
  TCP 443, yang tidak bisa diblokir hotspot). Ketelitiannya separuh waktu
  pulang-pergi, jadi papan menandai jamnya `jam: "papan"` di laporan statusnya,
  dan ruang kendali menulis bahwa kolom delay kelompok itu kurang teliti.

| Parameter | Nilai |
|---|---|
| Nama hotspot | `IRIS-G1` sampai `IRIS-G5` |
| Papan skor | `https://hunt.irisiotlab.com` |
| Proyektor | `https://hunt.irisiotlab.com/?stage=1` (asisten masuk dengan token) |
| Soket papan | `wss://hunt.irisiotlab.com/beacon` dan `/hunter` |

Nilai-nilai ini juga tertulis di dalam `hunter.ino` dan `beacon.ino`. Kalau
salah satunya diubah, ubah pula templatnya di `scripts/gen_modul4.py` lalu
jalankan ulang generatornya — jangan menyunting berkas hasil bangkitan.

### Pagar karena papan ini terbuka di internet

Dulu papan hanya terjangkau dari hotspot tertutup. Sekarang tiga pagar
menggantikannya (`server.py`, diuji `tools/uji_protokol.py`):

- **Kode papan**: delapan huruf yang diturunkan dari rahasia mesin PC dan benih
  acak sesi (lihat "Kode yang berganti tiap sesi" di bawah): berganti setiap
  sesi berakhir, dan tetap sama bila server dinyalakan ulang di tengah sesi.
  Kodenya ikut di tautan yang ditampilkan situs IRIS di
  langkah Perburuan (`#k=...`, di fragmen, jadi tidak pernah dikirim ke server
  atau tercatat). Tanpanya NIM tidak dicoba sama sekali dan `/roster.json`
  menjawab 403. Asisten yang memasukkan token menerima kodenya di jawaban
  `halo`, untuk proyektor.
  Tanpa kode, papan tetap bisa ditonton, tetapi tanpa nama siapa pun. Kode yang
  benar selalu diterima dan yang salah tidak dihitung per alamat; panjangnya
  sendiri yang menahan tebakan.
- **Per alamat**: kegagalan (token, NIM) dihitung per alamat peramban
  sebenarnya (`CF-Connecting-IP`, hanya dipercaya bila soketnya sendiri
  loopback; IPv6 per /64). Lima belas tebakan token dalam sepuluh menit
  memblokir token dari alamat itu; papannya tetap terbuka.
  NIM yang salah dihitung terpisah (enam puluh dalam sepuluh
  menit), supaya satu hotspot bersama tidak terkunci oleh satu salah ketik;
  ponsel yang kena batas ini diberi tahu berapa lama menunggu dan NIM-nya
  tidak dihapus.
  Sekitar empat puluh soket terbuka per alamat paling banyak.
- **Rute khusus agent** (`/ringkas.json`, `/telemetri.json`, yang membawa NIM)
  hanya dilayani untuk proses di PC ini. Karena tunnel menyambung dari
  `127.0.0.1`, server memeriksa header tunnel (`CF-Connecting-IP`, `CF-Ray`,
  `X-Forwarded-For`, ...) dan menolak yang datang lewat tunnel.

- **Kunci papan per kelompok**: tiap pesan Beacon dan Hunter membawa kunci
  delapan huruf (`"k"`) milik kelompoknya, diturunkan dari rahasia mesin PC,
  benih acak sesi, dan nomor kelompok. Situs IRIS menampilkannya di langkah Perburuan
  (hanya kunci kelompok itu sendiri) dan kelompok menempelkannya ke `HUNT_KEY`
  di `hunter.ino` dan `beacon.ino` sebelum mengunggah. Pesan tanpa kunci yang
  benar dibuang; kunci satu kelompok tidak berlaku untuk kelompok lain, dan
  orang luar tidak bisa menyuntikkan RSSI palsu. Papan skor menunjukkan
  "Kunci papan kelompokmu salah" selagi papan sebuah kelompok masih
  mengirim kunci yang salah, dan soket yang terus salah (50 pesan) ditutup.
  Kunci tetap sama sepanjang satu sesi (termasuk ronde yang diulang dan server
  yang dinyalakan ulang di tengahnya), jadi papan yang diunggah sebelum Mulai
  Perburuan tetap sah. Begitu sesi berakhir kuncinya berganti, dan papan harus
  diunggah ulang dengan kunci sesi berikutnya. Kegagalan kunci tidak dihitung
  ke blokir per alamat,
  karena alamat itu adalah ponsel hotspot kelompok yang juga dipakai
  anggotanya membuka papan.
  Asisten juga bisa menekan **Kunci Papan Baru** (`kunci_baru`; putarannya
  disimpan di `modul4/kunci.json`) untuk memutar semua kunci di tengah sesi;
  situs menampilkan putaran kunci dan memberi peringatan bila papan
  kelompok masih mengirim kunci lama.

Sisa risiko yang diketahui: kelompok yang menyunting sketsanya sendiri tetap
bisa memalsukan pembacaan **kelompoknya sendiri** (kuncinya ada di tangan
mereka); kunci hanya menutup orang luar dan kelompok lain. Nomor kelompok
dibatasi 1 sampai 99 dan bidang teksnya dipotong.

## 2. Membangun dan menjalankan papan skor

Di PC papan skor berjalan sebagai `modul4.service` dan dikirim lewat
`IRIS ASO/pc/deploy.sh --modul 4`; perintah di bawah ini untuk
menjalankannya dengan tangan.

### Sumber berkas (klien v2)

Kliennya Preact + htm (`src/vendor/`, tanpa CDN), memakai tiga bahasa
(`?lang=id|en|zh`) dan tampilan v2 yang sama dengan situs web. Berkas hasil alat
(semuanya di-commit, sehingga PC lab cukup menjalankan `build.py`):

- `src/style/hunt.built.css`: `node tools/gaya.mjs`, dari `src/style/hunt.css` dan
  lembar gaya v2 milik `apps/web`. Jalankan ulang setelah mengubah salah satunya atau
  memakai kelas baru di skrip; `python tools/uji_kelas.py` menolak kelas yang tidak dikenal.
- `src/icons.js`: `node tools/sync_icons.mjs`, setelah memakai nama ikon baru.
- `src/i18n/zh.json`: ditulis langsung. `python tools/zh_sync.py --check` menyebut yang
  masih kurang; `build.py` menolak membangun bila ada kunci yang hilang.
- `src/fonts/noto-sans-sc-hunt-*.woff2`: `python tools/subset_cjk.py` (fontnya dari
  `apps/web/node_modules`, OFL), wajib dijalankan ulang bila `zh.json` memakai aksara baru.

```bash
python modul4/build.py                    # menghasilkan modul4/public/index.html
source ~/venv-iris/bin/activate         # venv yang sama dengan Modul 2
python modul4/server.py --arena 300
```

### Ukuran arena

Semua angka permainan (jari-jari arena, tangga panas, eksponen n, lama menahan
tombol klaim, lama sesi, dan seterusnya) diubah di **Ruang Kendali, tab Aturan**.
Yang disimpan di sana ditulis ke `aturan.json`, berlaku saat itu juga di semua
ponsel, tetap dipakai setelah server dinyalakan ulang, dan mengalahkan opsi baris
perintah di bawah ini. **Kembalikan Bawaan** mengembalikannya ke opsi tersebut.

`--arena` adalah jari-jari ruang bermain dalam meter, dan hanya itu yang perlu
diubah ketika pindah tempat. Seluruh tangga panas-dingin diturunkan dari angka
ini, sehingga permainan yang sama berjalan baik di satu ruangan maupun di
gedung yang lebarnya ratusan meter. Pasangkan dengan `BEACON_TX_POWER` di
dalam `beacon.ino`:

| Tempat | `--arena` | `--n` | `BEACON_TX_POWER` | "Membara" kira-kira |
|---|---|---|---|---|
| Satu ruangan kelas | `30` | `2.5` | `2` | dalam 3 m |
| Satu lantai gedung | `150` | `2.5` | `10` | dalam 3 m |
| **Lapangan terbuka** | `300` (bawaan) | `2.0` (bawaan) | `10` (bawaan) | dalam 6 m |
| Lapangan sangat luas | `500` | `2.0` | `14` | dalam 10 m |

`--n` adalah eksponen path loss. Bawaannya **2,0** karena perburuan ini
dimainkan di lapangan terbuka di sekeliling gedung, yang mendekati ruang
bebas. Di dalam gedung bersekat naikkan ke 2,5-3,5. Menurunkan `n`
*memperbesar* jarak yang dilaporkan untuk RSSI yang sama, jadi `--n` dan
`--arena` selalu digeser bersama-sama.

Server menuliskan tangga panasnya saat dinyalakan, jadi arena yang salah setel
terlihat sebelum ronde dimulai, bukan sesudahnya.

### Jangkauan yang masuk akal

Pada SF7, lebar pita 250 kHz, dan daya 10 dBm, batas sensitivitas radionya
sekitar -120 dBm. Yang sampai ke sana bergantung sepenuhnya pada apa yang
menghalangi:

| Lingkungan | n | Jangkauan nyata |
|---|---|---|
| Lapangan terbuka, garis pandang | 2,0-2,5 | 1-3 km |
| Gedung besar, dinding sekat | 3,0 | ~800 m |
| Beton tebal, beberapa lantai | 3,5 | ~325 m |

Tidak ada ambang "terdeteksi" yang perlu disetel: hunter selalu dalam mode
terima, dan sebuah paket entah berhasil didemodulasi atau tidak ada sama
sekali. Karena itu ada tiga keadaan yang jelas — sunyi total (di luar
jangkauan), paket putus-putus dengan RSSI liar (tepat di tepi), lalu paket
rapat dengan RSSI yang mengikuti jarak (di dalam jangkauan). Peralihan dari
"tidak ada apa-apa" ke "ada sesuatu" itulah pendeteksi otomatisnya.

### Kode yang berganti tiap sesi

Tiga kode Modul 4, yaitu token asisten, kode papan di tautan praktikan, dan kunci
papan tiap kelompok, berganti **setiap sesi berakhir**. Ketiganya diturunkan dari
dua hal: *rahasia mesin* (`--token`; di PC isi `/var/lib/iris-modul4/token`, dibuat
sekali oleh `opi_provision.sh`, mode 0600, tidak pernah ditampilkan) dan *benih*
acak yang disimpan di `benih.json` di samping `jadwal.json` (mode 0600). Benihnya
diganti ketika:

- jendela sebuah sesi habis atau asisten mengakhirinya,
- situs mengosongkan daftar sebuah sesi (sesi itu berakhir di situs, termasuk sesi
  TOT yang diulang dengan orang yang sama),
- jadwal dihapus.

Benih **tidak** diganti ketika sesi dimulai atau Mulai Perburuan ditekan: papan
diunggah sebelum tombol itu ditekan, dan tekanannya menjalankan sesi sekali lagi.
Karena itu sesi berikutnya sudah punya kode baru sejak sesi sebelumnya berakhir,
dan kode itu tetap sampai sesi itu sendiri berakhir, juga bila server dinyalakan
ulang atau satu sesi menjalankan beberapa ronde. Sesudah pergantian, papan yang
diunggah dengan kunci lama ditolak ("Kunci papan kelompokmu salah") dan harus
diunggah ulang dengan kunci baru (situs mengisinya otomatis di langkah Perburuan
dan di Unggah). Pergantian tercetak di konsol PC bersama token barunya.
`--tetap` mematikan pergantian (uji CI dan pengembangan): token = `--token`.

### Token asisten

Tokennya berganti tiap sesi, dan situs menampilkannya kepada Asisten di langkah
Perburuan (tombol Salin). Dijalankan dengan
tangan tanpa `--token`, server membangkitkan rahasia mesin acak dan mencetak token enam huruf:

```
[13:02:52:686] +-----------------------------+
[13:02:52:686] |  TOKEN ASISTEN:  K J 7 R Q 4  |
[13:02:52:686] +-----------------------------+
```

Asisten membuka alamat yang sama dengan praktikan, mengetuk **Saya Asisten** di layar masuk NIM (atau **Menu**, lalu **Buka Ruang Kendali Asisten**, di ponsel yang sudah masuk sebagai praktikan), lalu mengetikkan token itu. Tokennya tersimpan di
peramban asisten; sesudah sesi berakhir token lama tidak dikenal lagi, peramban
melupakannya sendiri, dan token baru diketik sekali.

Abjadnya sengaja tanpa huruf dan angka yang mudah tertukar saat dibacakan
(tanpa 0/O, 1/I/L, 2/Z, 5/S, 8/B), dan salah ketik lima kali menutup koneksi.
Pakai `--token KODE --tetap` untuk token yang tidak berganti saat menjalankan server dengan tangan.

> Tanpa token, tidak ada yang bisa mengesahkan pemenang, menolak klaim,
> mengkalibrasi, memulai sesi baru, atau menyunting nama. Sebelum revisi ini
> **setiap ponsel di hotspot dapat melakukan semuanya.**

`modul4/server.py` memakai paket `websockets` yang sama dengan Modul 2, jadi
lingkungan virtual `~/venv-iris` cukup dipakai ulang. Tidak ada dependensi lain.

Satu proses melayani semuanya pada port 8080:

| Alamat | Dipakai oleh |
|---|---|
| `GET /` | peramban asisten dan proyektor |
| `WS /beacon` | papan Beacon |
| `WS /hunter` | keenam papan Hunter |
| `WS /live` | papan skor di peramban |

Buka `https://hunt.irisiotlab.com` untuk papan skor, dan
`https://hunt.irisiotlab.com/?stage=1` untuk mode proyektor.

---

## 2b. Pesan papan dan cek hotspot sebelum sesi

Selain data permainan (`/hunter`: `seq`, `rssi`, `halus`, `snr`, `tx`, `rx`;
`/beacon`: `seq`, `tx`), papan mengirim dua pesan lain, keduanya berkunci
kelompok seperti pesan lainnya dan tidak menjadi data permainan:

| Pesan | Dari | Gunanya |
|---|---|---|
| `{"tipe":"status","grup":N,"k":..,"peran":..,"wifi":dBm,"jam":"ntp"/"papan"/"-","naik":detik,"mem":bait,"putus":n}` | tiap papan, tiap ~10 detik | kartu **Papan kelompok** di ruang kendali: papan mana yang hidup, seberapa kuat Wi-Fi-nya, dari mana jamnya, berapa kali soketnya putus. Peran diambil dari jalur soket (`/hunter` atau `/beacon`), bukan dari medan `peran`. |
| `{"tipe":"waktu","grup":N,"k":..,"t0":ms}` | papan yang NTP-nya tidak menjawab | dibalas `{"tipe":"waktu","t0":..,"ts":epoch_ms}`; dibatasi 30 permintaan per soket |

Server mengirim satu pesan balik ke papan: `{"tipe":"galat","kode":"kunci",..}`,
paling sering sekali tiap 5 detik, bila kunci papannya salah. Sebelumnya pesan
berkunci salah dibuang dalam diam dan papan tampak tersambung di Serial
Monitor padahal tidak muncul di papan skor; kini Serial Monitor-nya mencetak
`[papan skor berkata] ... HUNT_KEY`.

Satu pesan rusak tidak lagi menutup soket papan. Nilai `seq`, `rssi`, `snr`,
atau `halus` yang kosong, berupa teks, NaN, atau di luar rentang membatalkan
pesan itu saja (paket LoRa yang rusak di udara bisa membawa apa saja); dulu
pengecualian yang lolos menutup soket dengan kode 1011 dan papan mengulang
tersambung-putus tanpa satu baris pun di log.

Log kini menyebut siapa: `hunter terputus (kelompok 2, hidup 3.4 dtk, 120
pesan, 0 dibuang, 0 kunci salah, kode 1006)`. Papan yang hanya pernah mengirim
kunci salah dicatat sebagai `kelompok ? (mengaku 2)`, yaitu papan kelompok 2
yang salah menempel `HUNT_KEY`. Kode 1000/1001 penutupan biasa, 1006 putus
tanpa salam (hotspot hilang), 1011 pengecualian di server atau ping 40 detik
tanpa jawaban. `kode` adalah yang dikirim papan: soket yang server tutup karena
kunci salah terus-menerus dibalas papan dengan 1000, jadi log menambahkan
`ditutup server: kunci salah terus-menerus (1008)` supaya jelas siapa yang menutup. Soket lama yang baru ketahuan mati
tidak menandai papan offline selagi soket barunya dari papan yang sama sudah
mengirim.

### Cek hotspot sebelum sesi (3 menit, tiap ponsel)

Sesi pertama kehilangan beberapa kelompok bukan karena kodenya, melainkan
karena hotspot ponsel. ESP32 hanya bisa **2,4 GHz**, dan ponsel baru
memberi hotspot pita 5 GHz atau otomatis. Minta tiap kelompok memeriksa:

1. **iPhone**: Pengaturan > Hotspot Pribadi > nyalakan **Maksimalkan
   Kompatibilitas**; nama hotspot adalah nama ponselnya (Pengaturan > Umum >
   Tentang > Nama: ubah jadi `IRIS-G<n>`); tetap di layar Hotspot Pribadi
   selagi papan menyambung pertama kali.
2. **Android** (Pixel, Samsung, Xiaomi, dan lainnya): Hotspot > **Pita 2,4 GHz**
   (bukan 5 GHz atau Otomatis), Keamanan **WPA2-Personal** (bukan WPA3 saja),
   matikan **Matikan hotspot otomatis** dan Penghemat Data/Baterai untuk
   hotspot, dan nama persis `IRIS-G<n>`.
3. Data seluler **menyala dan benar-benar punya paket**. Hotspot tanpa data
   membuat papan masuk Wi-Fi tetapi tidak menjangkau apa pun.
4. Uji dari laptop yang tersambung ke hotspot itu: `sntp time.cloudflare.com`
   (atau `ntpdate -q time.cloudflare.com`). Tidak ada jawaban berarti UDP 123
   diblokir di hotspot itu; papan akan memakai jam papan skor, dan kolom delay
   kelompok itu kurang teliti. Kalau soal delay penting, pindahkan kelompok itu
   ke ponsel lain.
5. Serial Monitor papan mencetak `[status]` tiap 5 detik dan `[saran]` untuk
   hal pertama yang salah. Beacon mencetak **SIAP DISEMBUNYIKAN** hanya bila
   Wi-Fi, jam, dan papan skor semuanya naik; jangan sembunyikan sebelum itu.
   Beacon yang dimatikan lalu dinyalakan saat tersembunyi tetap memancar LoRa
   (radionya didahulukan), hanya laporannya ke papan skor yang menunggu Wi-Fi.

## 3. Menjalankan permainan

Lima kelompok, lima pasangan Beacon/Hunter, lima beacon tersembunyi. Tiap
kelompok memburu **beacon-nya sendiri**; pasangan-pasangan itu tidak saling
mendengar karena kata sinkron radionya berbeda.

1. Jalankan server (`modul4.service`, dinyalakan oleh Mulai Perburuan di
   situs). Catat tokennya.
2. Tiap kelompok menyalakan hotspot `IRIS-G<n>` di satu ponselnya, lalu
   mengunggah `beacon.ino` **dan** `hunter.ino` dari foldernya sendiri
   (`grupN/`). Tidak ada baris yang perlu disunting. Beacon disambungkan ke
   hotspot dulu, baru asisten **menyembunyikan** kelima beacon di sekitar
   gedung.
3. **Asisten masuk ke Ruang Kendali.** Buka `https://hunt.irisiotlab.com/#asisten`
   (atau ketuk **Saya Asisten** di layar masuk NIM) dan masukkan token. Tab
   **Ruang Kendali** terbuka sendiri. Daftar
   kelompok hari itu tidak diketik di sini: ia datang dari situs IRIS lewat agen
   PC (bagian 4). Sesi dimulai dari tombol **Mulai Perburuan** di situs; Ruang
   Kendali punya **Mulai Sesi** sebagai cadangan selama belum ada sesi yang berjalan.
4. **Tiap praktikan membuka tautan dari situs IRIS** (langkah Perburuan; QR
   atau salin tautan, karena kode papan ikut di dalamnya) dan mengetikkan
   **NIM**-nya. Papan menampilkan kelompoknya sebagai rasi bintang beserta
   nama anggotanya untuk dipastikan, lalu tombol **Mulai Berburu**. Tidak ada
   langkah memilih peran: peran boleh dipilih nanti di tab **Tim**.
5. **Kalibrasi acuan jarak.** Pegang satu papan Hunter tepat **1 meter** dari
   beacon-nya, lalu di Ruang Kendali, tab **Aturan**, tekan **Ukur Ulang di 1 m**
   dan pilih kelompok itu. Kalibrasi berlaku untuk semua kelompok dan bertahan
   melewati **Ronde baru** dan pergantian sesi, jadi cukup sekali per lokasi.
6. Proyektor membuka `https://hunt.irisiotlab.com/?stage=1`; layar itu tidak
   butuh token. Tombol **Hitung Mundur 10 Detik** di Ruang Kendali memutar
   hitung mundur di layar besar; memulai sesi **tidak** memutarnya.
7. **Perburuan.** Layar **Buru** di tiap ponsel hanya memuat yang dibutuhkan
   untuk menemukan beacon: tingkat panas (Dingin sampai Membara) dengan rentang
   jarak perkiraannya, perlombaan antarkelompok, tombol **Sapu 8 Arah**, dan
   tombol klaim. Tombol
   **Detail** membuka angka tautan radio, tren 10 detik, dan sapuan terakhir.
   Sinyal tim dan **Panggil Asisten** ada di tab **Tim**.
8. **Mengklaim.** Di zona **Membara**, tombol klaim menyala. Tahan 1 detik
   (lamanya ada di Aturan), ambil foto beacon (boleh tanpa foto), kirim. Ponsel
   memberi tahu bahwa klaimnya sedang ditinjau.
9. **Asisten meninjau di Ruang Kendali.** Klaim masuk ke antrean di sisi
   kanan menurut urutan pengajuan, dengan foto (ketuk untuk memperbesar)
   dan jarak saat mengklaim. **Konfirmasi** menerimanya;
   **Tolak** membuka pilihan alasan (Foto buram, Bukan beacon kalian, Beacon
   tidak terlihat, atau alasan lain). Klaim yang ditolak mengembalikan
   kelompok itu ke perburuan tanpa penalti.
10. **Tiap kelompok selesai sendiri-sendiri.** Kelompok yang diterima
    melihat kartu kemenangannya, dan proyektor menayangkan kemenangan itu
    beserta waktunya selama beberapa detik.
    Kelompok lain terus berburu. Ronde baru benar-benar selesai begitu
    **semua** kelompok ditemukan: penghargaan membeku dan proyektor pindah ke
    podium.
11. **Ronde Baru** (di menu **Lainnya** Ruang Kendali) mengosongkan waktu temu,
    klaim, jejak, dan foto untuk ronde berikutnya di dalam sesi yang sama.
    Jadwal, peran tim, dan kalibrasi tetap tersimpan. Unduh **jejak CSV**
    atau **JSON** lebih dulu kalau datanya ingin disimpan.

Kalau papan sebuah kelompok mati di tengah perburuan padahal beacon-nya
sudah di tangan, buka menu kelompok itu di **Jalur kelompok** (tombol
"...") dan pilih **Paksa Konfirmasi**. Ada dialog konfirmasi karena
tindakannya tidak bisa dibatalkan.

### Peran, sinyal tim, dan sapuan

- **Peran** (Pemandu, Pengintai, Operator radio) hanya pembagian tugas di
  dalam kelompok dan **boleh dilewati**: layar Buru sama untuk semua. Peran
  dipilih dari tab **Tim**, dan namanya tampil di samping anggota kelompok.
- **Sinyal tim** (Ke sini, Sinyal naik, Tunggu, Cek klaim) hanya sampai ke
  ponsel satu kelompok dan ke asisten, tidak pernah ke proyektor. Jedanya
  tiga detik per ponsel.
- **Sapu 8 arah**: tubuh pemegang papan menghalangi sinyal dari belakang,
  jadi berputar di tempat menunjukkan arah terkuat. Ponsel merekam beberapa
  detik per arah, diatur di tab **Aturan** (jam 12, 1.30, 3, dan seterusnya searah jarum jam), lalu
  hasilnya dikirim ke seluruh tim sebagai mawar arah.
- **Panggil asisten** di tab Tim membuat lajur kelompok itu berdenyut merah
  di Ruang Kendali sampai asisten menekan **Tutup Panggilan** di menu lajur itu.
- **Pengumuman** dari Ruang Kendali (maksimal 140 huruf) tampil di semua
  ponsel dan di proyektor sampai dihapus.

### Detak jarak: berburu tanpa melihat layar

Tombol pengeras suara di bilah atas (juga **Suara Geiger** di Menu) **mati
secara bawaan**. Dinyalakan, ponsel berdetak seperti pencacah Geiger: makin
dekat beacon, makin rapat detaknya. Ponsel bergetar setiap kali kelompok naik
tingkat, mulai dari **HANGAT**; **Getar** punya saklarnya sendiri di Menu.

Ini bukan hiasan. Perburuan berlangsung di lapangan terbuka sambil berjalan,
dan angka yang hanya ada di layar adalah angka yang tidak ada yang baca.
Dengan detak, ponsel boleh tetap di tangan sementara mata melihat jalan.

Beberapa hal yang perlu diketahui asisten:

- Saklarnya **per ponsel**, tersimpan di ponsel itu, dan tidak memengaruhi
  siapa pun. Satu ruang berisi dua puluh ponsel yang berdetak bersamaan
  adalah keputusan kalian, bukan keputusan papan skor.
- Bunyi hanya boleh dimulai oleh sentuhan penggunanya sendiri — itu aturan
  perambannya, bukan pilihan kami. Karena itu ia berupa tombol.
- Getaran tidak ada pada iPhone mana pun. Bunyinya tetap jalan.
- Detaknya **berhenti** bila papan kelompok itu kehilangan sinyal, bila
  beacon sudah ditemukan, atau bila layarnya berpindah ke aplikasi lain.
  Diam berarti "tidak ada kabar", dan itu sendiri sebuah kabar.
- Lajunya dihitung dari **jarak kelompok itu sendiri** terhadap ukuran
  arena, bukan dari peringkat. Kelompok yang berdiri diam tidak akan
  mendengar detaknya berubah hanya karena kelompok lain bergerak.

### Layar yang tertidur di tengah perburuan

Di mode `internet` papan disajikan lewat `https://`, yang termasuk *secure
context*, jadi penahan layar (**Screen Wake Lock**) bekerja di peramban yang
mendukungnya. Di mode `iris_iot` papan memakai `http://`, tanpa Wake Lock; di
sana papan memutar video satu piksel tanpa suara dari kanvas (cara NoSleep)
begitu anggota mengetuk "Nyalakan suara". Peramban mana yang menghormatinya
belum teruji di ponsel sungguhan, jadi **Menu** menyebutnya cara
cadangan.
Untuk jaga-jaga (peramban lama, mode hemat daya), minta tiap kelompok menyetel
batas tidur layar ponselnya ke 5 menit atau "tidak pernah" sebelum sesi
dimulai.

### Kalau kamera atau baterai bermasalah

Klaim boleh dikirim tanpa foto — tombol *Kirim klaim* tetap bekerja meski
tidak ada gambar yang dipilih, dan antrean asisten akan menuliskan "tanpa
foto". Pipeline foto tidak boleh menjadi hal yang membuat permainan tidak
bisa diselesaikan.

---

## 4. Jadwal sehari, NIM, dan pergantian sesi

Praktikum berjalan **empat sesi sehari** dengan praktikan yang berbeda-beda.
Asisten mengetik keempatnya **sekali di pagi hari**; sesudah itu server yang
mengurus sisanya.

### Dari mana daftarnya datang

Mission control **tidak** punya kotak tempel. Daftar kelompok dan NIM ditulis
oleh situs IRIS dan agen PC ke `/var/lib/iris-agent/bagi/jadwal-modul4.json`;
server membacanya tiap detak agen (`jadwal_impor`). Sesi yang membawa
`berburu` (waktu asisten menekan **Mulai Perburuan** di situs) mendapat
orangnya lebih dulu. Server masih menerima pesan `jadwal_set` untuk skrip
dan pengujian, dengan format di bawah, tetapi tidak ada layar yang
mengirimnya.

Format yang diterima, sengaja selonggar mungkin:

```
#1 Kelompok Cakra
2311102001, Alya Rahmawati
2311102014	Bagus Prasetyo
2311102027;Citra Dewi Lestari

#2 Kelompok Bayu
2311102033 Dimas Aditya
```

- Baris berawalan `#` membuka sebuah kelompok. Nama regu di belakangnya
  opsional.
- Baris lain adalah satu anggota: **NIM**, lalu koma / titik koma / tab /
  spasi, lalu namanya.
- **Satu NIM hanya boleh muncul sekali dalam sehari.** Kalau tidak, pencarian
  NIM akan memilih salah satu kelompok tanpa bersuara, dan seseorang akan
  berburu untuk kelompok yang salah tanpa ada yang tahu.

### Jam dan pergantian

Jam mulai bawaan **06:30, 09:30, 12:30, 15:30**, dan satu sesi dibatasi
**150 menit**. Pada jarak tiga jam kedua aturan itu jatuh bersamaan: sesi
dibersihkan tepat **30 menit sebelum** sesi berikutnya dijadwalkan mulai.
Kalau jamnya kelak dirapatkan, yang berlaku tetap yang lebih cepat dari
keduanya.

Ruang Kendali punya **Mulai Sesi** (saat belum ada sesi) dan **Akhiri Sesi**
(di menu **Lainnya**) untuk praktikum yang meleset dari jadwal, dan
keputusan manual itu **tidak** dibatalkan lagi oleh jam: sesi yang dimulai
manual berjalan sampai batasnya habis atau sampai diakhiri manual.

Saat sesi berganti, yang dihapus adalah:

- perburuan, peringkat, riwayat RSSI;
- seluruh klaim dan foto klaim;
- penghargaan yang sudah dibekukan;
- **sesi login tiap ponsel** — server sendiri mencocokkan ulang setiap ponsel
  yang sudah masuk (`revalidasi_penonton`) begitu sesi, ronde, atau daftar
  berubah. Yang tidak lagi terdaftar langsung dikeluarkan dan menerima `halo`
  dengan alasannya, yang pindah kelompok diikuti, tanpa menunggu ponselnya
  bertanya. Klaim, foto, sinyal, dan sapuan juga menolak soket yang sesinya
  sudah lewat.

Yang **tetap**: jadwal sehari penuh, ukuran arena, dan kalibrasi 1 meter.
Hanya pergantian hari (atau pesan `jadwal_hapus` dari skrip) yang membuang keempat sesi sekaligus.

`--sesi-jam 07:00,10:00,13:00,16:00` mengubah jam mulainya dan
`--sesi-durasi MENIT` mengubah batasnya.

### Masuk, keluar, dan satu NIM satu ponsel

- Tiap peramban membuat nomor perangkat acak sekali (`iris_hunt_dev`) dan
  mengirimnya (`dev`) bersama `masuk`/`halo`. Satu NIM hanya boleh dipegang
  satu peramban pada satu waktu: tab kedua di peramban yang sama boleh, ponsel
  lain ditolak dengan `sedang_dipakai` selama soket pemegangnya masih hidup.
  Soket yang mati melepas NIM-nya sendiri.
- Satu koneksi, satu orang. `masuk` atau `halo` dengan NIM lain pada koneksi
  yang sudah masuk dijawab `sudah_masuk`; `halo` basi tanpa NIM tidak
  mengeluarkan siapa pun. Berganti orang berarti `keluar` dulu.
- `keluar` melepas NIM di server dan menjatuhkan peran asisten koneksi itu.
  Tombolnya **Keluar** ada di Menu (Akun) dan di tab Tim; tab lain di peramban
  yang sama ikut keluar.
- Asisten bisa **Lepas NIM** (`lepas_nim`, di menu **Lainnya** Ruang Kendali) untuk NIM
  yang macet di ponsel mati atau hilang; ponsel yang dilepas diberi tahu
  (`dilepas`).
- Alasan gagal masuk tidak lagi disamarkan sebagai "sesi berganti": kode papan
  hilang atau basi (`kode_papan`) dan batas alamat (`terlalu_sering`) menjaga
  NIM tersimpan dan menjelaskan sebabnya.
- Foto klaim harus salah satu foto kelompok itu sendiri (`foto tidak dikenal`
  bila bukan).

### NIM adalah data pribadi

NIM dipakai untuk satu hal saja: mencari kelompok seseorang saat ia masuk.

- NIM **tidak pernah** keluar lewat `GET /roster.json`, yang membutuhkan kode
  papan (`?k=`) dan hanya membawa nama.
- Satu-satunya NIM yang pernah meninggalkan server adalah NIM yang baru saja
  diketik orangnya sendiri, dikembalikan kepada koneksi yang mengetiknya.
- Daftar lengkap beserta NIM hanya terbaca lewat perintah `jadwal_baca`, yang
  **memerlukan token asisten**.
- Nama anggota (bukan NIM) hanya terbaca oleh yang membawa kode papan: ponsel
  yang membuka tautan dari situs IRIS, dan asisten yang sudah memasukkan token
  (untuk proyektor).
- Pencarian NIM butuh kode papan dan dibatasi per alamat peramban (bagian 1),
  jadi menebak seluruh angkatan dari luar tidak mungkin dan tidak murah. Tetap
  **bukan** otentikasi penuh, dan itu alasan jadwalnya tidak menginap semalam.

**Kode masuk berputar, ponsel yang sudah masuk tidak ikut repot.** Kode papan
(`#k=` di tautan) berganti tiap sesi berakhir. Ponsel yang sudah masuk di
sesi itu dikenali dari NIM dan nomor perangkatnya, jadi kalau sambungannya
putus ia tersambung lagi tanpa tautan baru, bahkan bila kodenya sempat
diputar. Ponsel baru tetap butuh kode
terbaru, dan sesudah **Keluar** ponsel itu dianggap baru lagi. Tautan baru yang
dibuka di tab yang sudah berjalan dipakai langsung, tanpa muat ulang.

**Mode TOT.** Situs mengirim 60 peserta bayangan (NIM `100000`..`100009` untuk
ASO, `200000`.. untuk ARD, dan seterusnya sampai `600009` untuk ARM) lewat
jadwal yang sama dengan mahasiswa nyata, jadi semua aturan di atas berlaku
tanpa pengecualian: satu bayangan satu ponsel, keluar sungguhan, dan asisten
bisa melepas bayangan yang macet lewat **Lepas NIM**. Satu peramban
memegang satu NIM; trainer yang mau memainkan beberapa bayangan sekaligus
memakai ponsel atau profil peramban yang berbeda. Saat Mode TOT menyala atau
mati, daftar berganti dan setiap ponsel yang NIM-nya tidak ada lagi dikeluarkan
dengan alasan "tidak terdaftar". `tools/uji_protokol.py` menguji ini (`uji_tot`).

Rencana tersimpan di `modul4/jadwal.json`, supaya server yang mati di tengah
sesi tidak memaksa asisten mengetik ulang. Dua berkas lain juga selamat dari
restart: `aturan.json` (Aturan dan kalibrasi) dan `ronde.json` (kemajuan, klaim,
dan siapa memegang NIM mana di ronde yang sedang berjalan; hanya dipakai lagi
selama sesinya masih sama). Rencana dari **hari lain dibuang saat dimuat**.

### Foto klaim

Peramban mengecilkan foto ke sisi panjang 1280 px dan mutu 0,72 **sebelum**
mengirim, sehingga foto ponsel 4 MB menjadi sekitar 300 KB. Foto disimpan di
`modul4/uploads/<ronde>/` dan dihapus saat **Ronde Baru** dan saat sesi
berganti atau berakhir. Server yang dinyalakan ulang di tengah sesi memakai lagi
foto ronde yang dipulihkannya dari `ronde.json` dan menghapus sisanya.

Foto klaim yang masih ditinjau hanya tampil di antrean asisten. Foto kelompok
yang **menang** menjadi terbuka di tab Hasil.

---

## 5. Menguji tanpa perangkat keras

Papan skor dapat dikembangkan dan diperiksa tanpa sepuluh papan ESP32:

```bash
python modul4/server.py                       # satu terminal
python modul4/tools/fake_hunt.py              # terminal lain
```

Skrip itu memalsukan kelima pasangan Beacon/Hunter independen sekaligus,
lengkap dengan derau multipath dan paket yang hilang. Beberapa pilihan yang
berguna:

```bash
python modul4/tools/fake_hunt.py --drop 5     # kelompok 5 hilang setelah 10 detik
python modul4/tools/fake_hunt.py --winner 3   # kelompok 3 mendekat sampai dicalonkan
python modul4/tools/fake_hunt.py --seconds 30 # berhenti sendiri setelah 30 detik
python modul4/tools/fake_hunt.py --arena 300  # sebar kelompok di lapangan 300 m
```

Hunter berjalan dengan laju kaki manusia, sekitar 1,4 m/detik, dan laju itu
**tidak** ikut membesar bersama `--arena`. Orang menyeberangi lapangan yang
luas dengan berjalan lebih lama, bukan dengan bergerak lebih cepat, dan
simulator yang curang di sini akan membuat arena 300 m terlihat bisa
diselesaikan dalam lima belas detik.

Untuk melihat seluruh permainan tanpa satu orang pun di lapangan:

```bash
python modul4/server.py --token UJICOBA --tetap
python modul4/tools/fake_hunt.py --jalur --bot --token UJICOBA --tempo 3
```

`--jalur` membuat kelima hunter berjalan mendekati beacon masing-masing
dengan dua kemunduran di tengah jalan, `--bot` mengisi jadwal contoh dan
memainkan satu anggota per kelompok (memilih peran, mengirim sinyal, menyapu,
mengklaim di Membara) serta seorang asisten tiruan yang menolak klaim pertama
kelompok 3 dan menerima sisanya. Masuk di ponsel dengan NIM **D0300** untuk
bergabung dengan kelompok 3 di samping bot-nya, atau buka `?nim=D0300`.
`--tempo 3` menjalankan waktunya tiga kali lebih cepat.

### Menguji protokolnya

`fake_hunt.py` hanya memalsukan radio. Seluruh perintah dari peramban —
termasuk yang **harus ditolak** — diuji terpisah:

```bash
python modul4/server.py --token UJICOBA --tetap &
python modul4/tools/uji_protokol.py --token UJICOBA
```

Seratus dua puluh delapan pemeriksaan: tamu ditolak pada tiap perintah asisten,
anggota tidak bisa mengklaim untuk kelompok lain, klaim dari luar jangkauan
ditolak, foto yang ukurannya tidak cocok atau bukan gambar ditolak, lintas
jalur pada `/foto/` ditolak, `/roster.json` dan `/jejak.json` tidak
membocorkan NIM, peran tim, sinyal tim yang tidak menyeberang ke kelompok
lain, panggilan asisten, sapuan, pengumuman, kemajuan tiap kelompok, dan
bentuk `/jejak.json` serta `/jejak.csv`. Keluar dengan status bukan-nol bila
ada satu saja yang gagal. Jalankan ini setiap kali skema pesannya diubah.

---

## 6. Hal yang paling sering salah

- **Papan skor kosong padahal hunter menyala.** Papan itu belum bergabung ke
  hotspot `IRIS-G<n>` kelompoknya (nama atau sandi beda), atau hotspot
  ponselnya tidak punya data seluler, sehingga `hunt.irisiotlab.com` tidak
  terjangkau. Serial Monitor hunter akan menggantung pada titik-titik
  "Menyambung ke hotspot", atau berulang kali mencoba menyambung soket.
- **"Buka papan ini dari tautan di langkah Perburuan situs IRIS".** Ponsel itu
  membuka alamat tanpa kode papan. Kode ikut di tautan/QR dari situs, berganti
  tiap sesi berakhir; buka ulang tautannya dari situs.
- **Satu alamat tiba-tiba ditolak ("terlalu banyak percobaan").** Lima belas
  tebakan token dalam sepuluh menit memblokir alamat itu selama sisa
  jendelanya (NIM dan kode salah: enam puluh). Pada jaringan seluler yang berbagi satu alamat, salah ketik
  banyak orang dapat menjumlah; tunggu sepuluh menit, atau nyalakan ulang
  `modul4.service` untuk mengosongkan hitungannya.
- **Semua kelompok terbaca "MEMBARA" sekaligus.** `BEACON_TX_POWER` terisi 20,
  bukan 2. Pada daya penuh gradien sinyalnya rata dan permainannya mustahil.
- **Beacon tidak lagi melapor ke papan skor.** Itu wajar setelah Beacon
  disembunyikan di luar jangkauan hotspot: Wi-Fi hanya dipakai saat Beacon
  menyala (menyambung dan menyinkronkan jam), sesudahnya ia memancar sendiri
  dan Hunter-lah yang melapor, termasuk nomor urut dan jam kirim yang terbawa
  di paket LoRa. Permainannya (panas, jarak, jeda, peringkat, klaim) tidak
  terpengaruh. Yang berkurang hanya hitungan paket hilang, yang kini berasal
  dari selisih nomor urut yang didengar Hunter (paket di ujung yang tak pernah
  terdengar tidak terhitung), dan jam Beacon berjalan sendiri sehingga
  selisihnya melebar sekitar 40--70 ms per jam. Yang benar-benar merusak:
  Beacon mati lalu menyala lagi saat sudah tersembunyi. `setup()` menunggu
  Wi-Fi tanpa batas, jadi ia tidak memancar lagi sampai dibawa mendekati
  hotspot. Pakai power bank yang cukup dan periksa Beacon sudah memancar
  sebelum meninggalkannya.
- **Perkiraan meter jelas meleset.** Itu memang sifatnya, bukan kerusakan.
  Angka meter dihitung dari RSSI dengan model log-distance
  (`d = 10^((P_1m - RSSI) / (10n))`), dan modelnya mengandaikan sinyal
  melemah mulus terhadap jarak — andaian yang runtuh begitu ada tembok.
  Kalibrasi 1 m memperbaiki titik acuannya, tetapi tidak memperbaiki
  andaiannya; itulah sebabnya papan skor selalu menampilkan rentang, dan
  soal 3 pada jurnal memang meminta praktikan mengukur selisihnya sendiri.
  Untuk lapangan terbuka pakai `--n 2.0` (bawaan); untuk ruangan bersekat
  rapat naikkan mendekati 3,5. Ingat pula bahwa
  rentangnya melebar sebanding dengan jaraknya: "10 m" berarti 6--17 m,
  sedangkan "800 m" berarti 460--1390 m. Di atas 1 km papan skor beralih
  menulis kilometer.
- **Seluruh kelompok terbaca "DINGIN" sepanjang permainan.** `--arena` disetel
  jauh lebih kecil daripada gedungnya yang sebenarnya, sehingga seluruh anak
  tangga panas jatuh di dalam beberapa meter pertama. Naikkan `--arena`, dan
  naikkan pula `BEACON_TX_POWER` bila kelompok terjauh memang tidak menerima
  apa pun.
- **Serial Monitor hunter berhenti di "Terhubung".** Dulu jawabannya: jam tidak
  pernah tersinkron (UDP 123 diblokir), dan papan menunggu selamanya. Sketsa kini
  menyerah setelah 20 detik, mencoba server NTP cadangan, lalu meminta jam dari
  papan skor lewat soketnya. Bila masih terjebak, baca baris `[saran]`-nya dan
  jalankan cek hotspot di bagian 2b.
- **Kartu Papan kelompok: hunter online tetapi tidak mendengar beacon.** Papan
  hunter-nya sehat; yang salah ada di sisi LoRa: beacon belum menyala atau tidak
  di slotnya, `LORA_SYNC_WORD` beda antara beacon dan hunter, beacon dan hunter
  bukan dari folder kelompok yang sama, atau jaraknya terlalu jauh.
- **Papan tersambung di Serial Monitor tetapi tidak muncul.** Hampir pasti
  `HUNT_KEY` salah atau basi (kunci berganti tiap sesi berakhir). Serial
  Monitor-nya mencetak `[papan skor berkata] ... HUNT_KEY`, dan log PC menulis
  `kelompok ? (mengaku N)` untuk soket itu.
- **Kolom delay kosong.** Salah satu papan gagal menyelaraskan jam ke PC.
  Di mode `iris_iot`, periksa bahwa PC benar-benar melayani NTP (chrony) dan
  jamnya sudah disetel; di mode `internet`, bahwa Wi-Fi hotspot ponselnya
  punya data dan menjangkau `time.cloudflare.com`. Kolom yang terisi tetapi
  melompat-lompat puluhan milidetik berarti salah satu papan kelompok itu memakai
  jam papan skor (NTP diblokir); ruang kendali menulisnya di kartu Papan kelompok.
- **Halaman menampilkan "Papan skor belum dibangun".** `modul4/build.py` belum
  dijalankan, sehingga `modul4/public/index.html` belum ada.
- **"NIM ini tidak terdaftar di sesi yang sedang berjalan".** Tiga sebab, dan
  layar NIM menyebutkan sesi mana yang berjalan supaya ketiganya mudah
  dibedakan: NIM-nya salah ketik; orangnya terdaftar di sesi lain hari itu;
  atau kelompoknya dihapus dari sesi ini karena papannya menjadi beacon.
  Periksa daftar sesi itu di situs IRIS (langkah Perburuan).
- **"Belum ada sesi yang berjalan".** Jam dinding sedang berada di jeda antar
  sesi, atau sesi terakhir sudah diakhiri. Tekan **Mulai Sesi** di Ruang Kendali dan pilih
  sesinya.
- **Tombol "Kami menemukannya" tidak bisa ditekan.** Itu memang perilakunya:
  tombol terbuka sendiri hanya ketika keadaan kelompok itu MEMBARA. Baris di
  bawahnya menuliskan alasannya, lengkap dengan perkiraan jaraknya. Kalau
  seluruh kelompok tidak pernah sampai MEMBARA, `--arena` terlalu besar untuk
  lapangannya.
- **Detak jarak dinyalakan tetapi tidak ada bunyinya.** Peramban hanya
  mengizinkan bunyi dimulai oleh sentuhan; kalau saklarnya menyala karena
  diingat dari kunjungan sebelumnya, bunyinya baru muncul setelah layarnya
  disentuh sekali. Kalau tetap sunyi, periksa sakelar senyap ponselnya —
  pada iPhone sakelar itu membungkam halaman web juga. Getarannya tetap
  bekerja tanpa bunyi, dan sebaliknya.
- **Detak jarak diam sama sekali.** Papan kelompok itu sedang tidak
  mengirim, atau beacon-nya sudah ditemukan. Keduanya memang membuatnya
  diam; lihat baris keadaan di atas tombol klaim.
- **Layar ponsel tertidur di tengah perburuan.** Papan disajikan lewat
  `https://`, jadi penahan layar semestinya bekerja; peramban yang tidak
  mendukungnya tetap tidur. Setel batas tidur layar tiap ponsel ke 5 menit
  sebelum sesi dimulai; lihat bagian 3.
- **Asisten menekan Sahkan tetapi tidak terjadi apa-apa.** Tokennya sudah
  kedaluwarsa karena server dijalankan ulang, dan token berganti setiap kali.
  Tab Asisten akan mengunci diri sendiri; masukkan token yang baru.
- **Foto tidak terkirim.** Ukuran setelah dikecilkan masih di atas 512 KB
  (sangat jarang), atau ponselnya menolak izin kamera. Klaim tanpa foto tetap
  boleh dikirim dan tetap masuk antrean asisten.
- **Semua ponsel tiba-tiba kembali ke layar NIM.** Sesi berganti — entah
  karena batas 150 menitnya habis, entah karena jam sesi berikutnya tiba.
  Perburuan, klaim, dan foto ikut terhapus; jadwal sehari tidak. Kalau itu
  terjadi terlalu cepat, jalankan server dengan `--sesi-durasi` yang lebih
  panjang atau rapatkan jamnya lewat `--sesi-jam`.
- **Jadwal kosong padahal kemarin sudah diisi.** Rencana dari hari lain
  sengaja dibuang saat server dimuat: nama praktikan tidak menginap semalam
  di PC.
- **Fonta terlihat berbeda dari `games/`.** Instrument Serif dan IBM Plex
  diambil dari Google Fonts, yang tidak dapat dijangkau dari hotspot tanpa
  Internet, sehingga halaman jatuh ke Georgia/system-ui/Consolas. Tata
  letaknya tidak berubah. Untuk memakai fonta aslinya, unduh berkas woff2-nya
  ke `modul4/src/vendor/` dan sisipkan sebagai `@font-face` data URI.
