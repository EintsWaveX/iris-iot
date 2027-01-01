/**
 * What Mengajar starts with, until Akademik changes it: the rows, questions and rules of the committee's Laporan Teaching
 * (Oprec 2026). The variants' configuration is an answer key and is never written here.
 */
import type { Bi, IvGroup, IvParam, IvQuestion, IvTemplate } from "./interview.js";

const b = (id: string, en: string): Bi => ({ id, en });

const params: IvParam[] = (
    [
        [
            "n1",
            "metode",
            b("Cara memanfaatkan sarana penyampaian materi", "How they use the means to deliver the lesson"),
        ],
        [
            "n2",
            "metode",
            b("Pengelolaan waktu dalam penyampaian materi", "Time management while delivering the lesson"),
        ],
        ["n3", "metode", b("Interaksi", "Interaction")],
        [
            "n4",
            "metode",
            b(
                "Penggunaan suara, intonasi, gaya bahasa (penyampaian materi)",
                "Voice, intonation and style (delivering the lesson)",
            ),
        ],
        ["n5", "metode", b("Kreativitas media ajar", "Creative teaching material")],
        ["n6", "materi", b("Modul 1 (Bluetooth/BLE)", "Module 1 (Bluetooth/BLE)")],
        ["n7", "materi", b("Modul 2 (WebSocket)", "Module 2 (WebSocket)")],
        ["n8", "materi", b("Modul 3 (MQTT/Pico W)", "Module 3 (MQTT/Pico W)")],
        [
            "n9",
            "solusi",
            b(
                "Penanganan situasi dan kondisi saat proses mengajar",
                "Handling situations and conditions while teaching",
            ),
        ],
        [
            "n10",
            "solusi",
            b(
                "Respon dia saat mendapati modul bahasa Inggris secara acak",
                "Their response when given a module in English at random",
            ),
        ],
        [
            "n11",
            "solusi",
            b(
                "Alur troubleshooting hardware/jaringan saat diberi kendala praktikan",
                "Troubleshooting hardware/network when a praktikan has a problem",
            ),
        ],
    ] as [string, string, Bi][]
).map(([key, g, label]) => ({ key, label, g, ind: [], eg: b("", ""), min: 1, max: 5, weight: 1 }));

const groups: IvGroup[] = [
    {
        key: "hardware",
        label: b("Hardware", "Hardware"),
        aturan: 2,
        catatan: b("Waktu max 1 menit per sub pertanyaan", "At most 1 minute per question"),
    },
    {
        key: "software",
        label: b("Software", "Software"),
        aturan: 2,
        catatan: b("Waktu max 1 menit per sub pertanyaan", "At most 1 minute per question"),
    },
    {
        key: "jaringan",
        label: b("Jaringan", "Network"),
        aturan: 2,
        catatan: b("Waktu max 1 menit per sub pertanyaan", "At most 1 minute per question"),
    },
    {
        key: "tubes",
        label: b("Tubes", "Tubes"),
        aturan: "semua",
        catatan: b(
            "Sangat diharapkan CaAs untuk jujur dan terbuka karena bukan jawaban ideal yang diharapkan. Waktu fleksibel karena yang dibutuhkan adalah jawaban yang jujur.\nAsisten yang nanya-nanya pertanyaan di bawah ini sambil membuka spreadsheet penilaian TUBES di Indikator Penilaian CaAs untuk memvalidasi marking scheme yang telah dinilai saat TUBES kemarin.",
            "We hope the CaAs is honest and open, since we are not after an ideal answer. The time is flexible, because an honest answer is what matters.\nThe assistants who ask the questions below keep the TUBES grading spreadsheet open, to check the marking scheme that was graded then.",
        ),
    },
    {
        key: "soft",
        label: b("Soft skill dan hard skill", "Soft skills and hard skills"),
        aturan: "semua",
        catatan: b(
            "*Sangat diharapkan CaAs untuk jujur dan terbuka\n*1 pertanyaan tambahan jika diperlukan: (jika ada yang ingin digali lebih dalam dari CaAs tersebut pewawancara diperbolehkan bertanya hal yang terkait dengan parameter dan diminta portofolionya/bukti).",
            "*We hope the CaAs is honest and open\n*1 extra question if needed: (if there is something to dig deeper into, the interviewer may ask about it as long as it relates to the parameters, and ask for the portfolio/proof).",
        ),
    },
    {
        key: "kelas",
        label: b("Manajemen kelas dan ketegasan", "Class management and firmness"),
        aturan: "diamati",
        amati: [
            b(
                "Menguji CaAs apabila asisten mengganggu CaAs ketika sedang menyampaikan materi, CaAs akan langsung menegurnya.",
                "Test the CaAs: when an assistant disturbs them while they deliver the material, does the CaAs warn them right away.",
            ),
            b(
                "Ketika lab berisik dan tidak kondusif sikap apa yang dia ambil.",
                "What they do when the lab is noisy and not conducive.",
            ),
            b(
                "Menguji CaAs apabila ada praktikan yang telat apa yang akan dia lakukan (sesuai aturan keterlambatan max 20 menit).",
                "Test the CaAs: what will they do when a praktikan is late (by the lateness rule, 20 minutes at most).",
            ),
            b(
                "Sikap yang diambil CaAs ketika ada praktikan yang ingin izin minum atau pergi ke WC.",
                "What the CaAs does when a praktikan asks to leave for a drink or the restroom.",
            ),
            b(
                "Sikap CaAs apabila ada praktikan yang bermain HP ketika praktikum.",
                "What the CaAs does when a praktikan plays on the phone during the session.",
            ),
        ],
        contoh: b(
            "Jawaban: (Contoh: CaAs menegur praktikan yang sedang tidak kondusif dll, pokoknya jelasin semuanya)",
            "Answer: (For example: the CaAs warns a praktikan who is not conducive, etc. Just explain everything)",
        ),
    },
    {
        key: "a24",
        label: b("Tambahan untuk Angkatan 24", "Extra for class of 24"),
        aturan: "semua",
        only: "a24",
    },
];

const questions: IvQuestion[] = (
    [
        [
            "hw1",
            "hardware",
            1,
            b(
                "Dua board ESP32 digunakan untuk mengirimkan pembacaan sensor melalui BLE. Tetapi pada saat yang bersamaan, ada koneksi WiFi yang terhubung secara bersamaan di ruangan yang sama. Apa yang akan terjadi pada jaringan BLE tersebut?",
                "Two ESP32 boards send sensor readings over BLE. At the same time a WiFi connection is active in the same room. What happens to that BLE network?",
            ),
        ],
        [
            "hw2",
            "hardware",
            1,
            b(
                "Saat ESP32 mulai terhubung ke Wi-Fi, board tiba-tiba restart dan Serial Monitor menampilkan pesan Brownout detector was triggered. Apa arti pesan tersebut? Sebutkan tiga pengecekan hardware yang akan kamu lakukan secara berurutan, lalu jelaskan bagaimana kamu memastikan masalahnya sudah teratasi.",
                "When the ESP32 starts to connect to Wi-Fi, the board suddenly restarts and the Serial Monitor prints Brownout detector was triggered. What does that message mean? Name three hardware checks you would do in order, then explain how you make sure the problem is solved.",
            ),
        ],
        [
            "hw3",
            "hardware",
            1,
            b(
                "Apa yang terjadi bila kita memasukkan sinyal data 5V ke dalam ESP32? Apa yang harus diperhatikan bila ingin menggunakan sensor hanya bisa mengeluarkan sinyal 5V?",
                "What happens if we feed a 5V data signal into the ESP32? What must be considered when a sensor can only output a 5V signal?",
            ),
        ],
        [
            "hw4",
            "hardware",
            1,
            b(
                "Kalau saat praktikum board ESP32/Pico W sering reboot sendiri atau tidak terdeteksi, langkah pengecekan hardware apa yang kamu lakukan?",
                "If an ESP32/Pico W board keeps rebooting or is not detected during a session, which hardware checks do you do?",
            ),
        ],
        [
            "sw1",
            "software",
            1,
            b(
                "Apa perbedaan antara Arduino IDE dengan PlatformIO?",
                "What is the difference between Arduino IDE and PlatformIO?",
            ),
        ],
        [
            "sw2",
            "software",
            1,
            b(
                "Jelaskan perbedaan eksekusi blocking (seperti delay() atau wait_msg()) dan non-blocking (seperti millis() atau asyncio) dalam pemrograman tertanam!",
                "Explain the difference between blocking execution (such as delay() or wait_msg()) and non-blocking execution (such as millis() or asyncio) in embedded programming!",
            ),
        ],
        [
            "sw3",
            "software",
            1,
            b(
                "Pada Modul 1–2, ESP32 diprogram dengan C/C++, sedangkan pada Modul 3, Pico W diprogram dengan MicroPython. Apa perbedaan alur kerja dari menulis kode hingga menjalankannya di board menggunakan Arduino IDE atau PlatformIO dibandingkan dengan Thonny? Berikan satu contoh situasi yang cocok untuk masing-masing pendekatan.",
                "In Modules 1–2 the ESP32 is programmed in C/C++, while in Module 3 the Pico W is programmed in MicroPython. How does the workflow from writing code to running it on the board differ between Arduino IDE or PlatformIO and Thonny? Give one situation that fits each approach.",
            ),
        ],
        [
            "sw4",
            "software",
            1,
            b(
                "Punya pengalaman di dunia IoT atau pemrograman (embedded/webdev/mobile/debugging/dll)? Kalau ada minta portofolionya!",
                "Do you have experience in IoT or programming (embedded/webdev/mobile/debugging/etc.)? If so, ask for the portfolio!",
            ),
        ],
        [
            "jr1",
            "jaringan",
            1,
            b(
                "Jelaskan secara singkat 3 layer arsitektur IoT (Physical/Perception, Network, Application) serta perbedaan TCP dan UDP pada lapisan Transport!",
                "Explain briefly the 3 layers of the IoT architecture (Physical/Perception, Network, Application) and the difference between TCP and UDP at the Transport layer!",
            ),
        ],
        [
            "jr2",
            "jaringan",
            1,
            b(
                "Apa yang dimaksud dengan IP Address (IPv4 lokal) dan Port (contoh: 8765 untuk WebSocket, 1883 untuk MQTT)?",
                "What are an IP Address (local IPv4) and a Port (for example 8765 for WebSocket, 1883 for MQTT)?",
            ),
        ],
        [
            "jr3",
            "jaringan",
            1,
            b(
                "Jelaskan perbedaan pola komunikasi Peer-to-Peer (Bluetooth/LoRa P2P), Client-Server (HTTP/WebSocket), dan Publish-Subscribe (MQTT)!",
                "Explain the difference between Peer-to-Peer (Bluetooth/LoRa P2P), Client-Server (HTTP/WebSocket) and Publish-Subscribe (MQTT) communication!",
            ),
        ],
        [
            "jr4",
            "jaringan",
            1,
            b(
                "Sebutkan 1 gangguan jaringan lokal yang sering terjadi saat praktikum IoT (misal beda jaringan/subnet, pita 5 GHz, IP berubah karena DHCP, atau port diblokir) dan cara troubleshooting-nya!",
                "Name 1 local network problem that often happens in an IoT session (another network/subnet, the 5 GHz band, an IP changed by DHCP, or a blocked port) and how to troubleshoot it!",
            ),
        ],
        [
            "tb1",
            "tubes",
            0,
            b(
                "Anggota kelompok kamu siapa aja? Sebutkan nama dan jurusan anggota kelompok TUBES!",
                "Who is in your group? Name the members of your TUBES group and their majors!",
            ),
        ],
        [
            "tb2",
            "tubes",
            0,
            b(
                "Judul program/proyek TUBES beserta fitur utama, protokol IoT yang dipakai, dan fitur tambahannya?",
                "The title of your TUBES program/project with its main features, the IoT protocol it uses and its extra features?",
            ),
        ],
        [
            "tb3",
            "tubes",
            0,
            b(
                "TUBES kemarin apakah menggunakan referensi dari ChatGPT atau AI lainnya? Jika iya apa alasannya, dan apakah benar-benar paham cara kerjanya?",
                "Did your TUBES use ChatGPT or another AI as a reference? If so, why, and do you really understand how it works?",
            ),
        ],
        [
            "tb4",
            "tubes",
            0,
            b(
                "Kontribusi kamu dan teman kelompok kamu di TUBES? Dalam 100% kontribusi untuk kelompok? Apakah yakin dengan kontribusi teman tersebut? Siapa anggota kelompok yang tidak layak menjadi asisten? Jika teman kelompokmu yang berkontribusi sedikit tetapi lolos ke tahap berikutnya sedangkan kamu tidak, bagaimana respon kamu?",
                "What did you and your group mates contribute to the TUBES? Out of 100% for the group? Are you sure about their contribution? Which member is not fit to be an assistant? If a group mate who contributed little passes to the next stage and you do not, how do you respond?",
            ),
        ],
        [
            "tb5",
            "tubes",
            0,
            b(
                "Saat pemberian tugas kecil kemarin pasti kan kalian hectic karena tugas yang lain dan deadline yang singkat pula, bagaimana kamu bisa bagi waktunya atau bagaimana cara kamu membagi skala prioritasnya?",
                "When the small assignment was given you were surely hectic with other assignments and a short deadline. How did you divide your time, or how did you set your priorities?",
            ),
        ],
        [
            "tb6",
            "tubes",
            0,
            b(
                "(Pertanyaan Khusus untuk yang tidak hadir tanpa izin): Kemarin saat wawancara kamu sudah berkomitmen untuk tidak hilang-hilangan, kemarin kamu hilang? Berarti kamu tidak profesional orangnya ya? (Jika sudah menjelaskan kronologinya boleh diakhiri atau ditanya lebih lanjut bebas asisten jaga).",
                "(Special question for whoever was absent without leave): In the interview you committed not to disappear, and then you disappeared? So you are not a professional person? (Once they have explained what happened, end it or ask further, up to the assistants on duty).",
            ),
            true,
        ],
        [
            "ss1",
            "soft",
            0,
            b(
                "Sekarang kamu posisi sebagai CaAs, ada alasan khusus ga sih yang membuat kita harus meloloskan kamu? (Diharapkan CaAs menjawab apa kelebihan/keahlian dia, jika berkaitan dengan keahlian diharap diminta portofolionya: design dan kreatif (foto, gambar, editing video) atau portofolio proyek teknis (link Drive/GitHub/media sosial).",
                "You are a CaAs now. Is there a special reason why we have to let you pass? (The CaAs is expected to name their strengths/skills. If it is about a skill, ask for the portfolio: design and creative (photo, drawing, video editing) or technical projects (Drive/GitHub/social media links).",
            ),
        ],
        [
            "ss2",
            "soft",
            0,
            b(
                "Hobi atau passion kamu apa? Ada kegiatan kampus yang kamu ikuti selain rekrutmen IRIS Lab?",
                "What is your hobby or passion? Do you take part in campus activities besides the IRIS Lab recruitment?",
            ),
        ],
        [
            "ss3",
            "soft",
            0,
            b(
                "Jika nanti kamu ditunjuk sebagai koordinator/ketua dalam suatu event atau proyek lab, apa saja yang harus disiapkan untuk mensukseskan acara tersebut?",
                "If you are appointed coordinator/head of an event or a lab project, what has to be prepared to make it succeed?",
            ),
        ],
        [
            "ss4",
            "soft",
            0,
            b(
                "Dari 6 divisi yang ada di IRIS Laboratory (ASO, ARD, ADS, ADC, AER, ARM), kamu merasa paling cocok di divisi mana dan kenapa?",
                "Of the 6 divisions of the IRIS Laboratory (ASO, ARD, ADS, ADC, AER, ARM), which one suits you best and why?",
            ),
        ],
        [
            "ss5",
            "soft",
            0,
            b(
                "Bila diterima, kamu mau memiliki kode asisten apa?",
                "If you are accepted, which assistant code do you want?",
            ),
        ],
        [
            "ss6",
            "soft",
            0,
            b(
                "Apa janji (nazar) kamu bila keterima di lab IRIS:",
                "What is your promise (vow) if you get into the IRIS lab:",
            ),
        ],
        [
            "ss7",
            "soft",
            0,
            b(
                "Bagaimana semangat kamu dari awal sampai proses rekrutmen ini? Apakah masih semangat mengikuti proses rekrutmen atau mau menyerah?",
                "How has your spirit been from the start until this recruitment? Are you still keen to follow it or do you want to give up?",
            ),
        ],
        [
            "kl1",
            "kelas",
            0,
            b(
                "Apabila ada asisten yang melanggar aturan, apa yang akan kamu lakukan? Jika asisten ini tetap saja cuek bagaimana kamu meng-handle asisten tersebut?",
                "If an assistant breaks the rules, what will you do? If that assistant still does not care, how do you handle them?",
            ),
        ],
        [
            "kl2",
            "kelas",
            0,
            b(
                "Sikap kamu terhadap asisten yang hilang-hilangan bagaimana?",
                "What is your attitude towards assistants who keep disappearing?",
            ),
        ],
        [
            "a24_1",
            "a24",
            0,
            b(
                "WAJIB DITANYAKAN: Tanyakan tentang kondisi praktikum dia seperti apa. Tanya mengenai nilai-nilai dia dan absensi dia selama praktikan. (Cari tahu apakah dia praktikum ALFA lebih dari 1x. Jika iya, tanyakan apakah dia sudah mengajukan praktikum susulan melalui OA Seelabs).",
                "MUST BE ASKED: Ask how their own lab course went. Ask about their scores and attendance as a praktikan. (Find out whether they were absent without leave more than once. If so, ask whether they have applied for a makeup session through the Seelabs OA).",
            ),
        ],
    ] as [string, string, number, Bi, boolean?][]
)
    // "lewat": only for some CaAs, so it is never owed.
    .map(([id, g, m, t, lewat]) => ({
        id,
        g,
        m,
        p: "n1",
        ...(lewat && { prio: "lewat" as const }),
        t,
        h: null,
        only: null,
    }));

const SIAP: Bi[] = [
    b("Datang 15 menit sebelum sesi dan ikut briefing", "Come 15 minutes before the session and join the briefing"),
    b("Baca aturan teaching dan daftar pertanyaannya", "Read the teaching rules and the questions"),
    b("Sepakati dengan pasanganmu siapa yang memegang waktu", "Agree with your partner who keeps the time"),
    b("Cocokkan varian kode CaAs dengan lembarnya", "Match the CaAs's code variant with the sheet"),
    b("Pastikan proyektor dan papan tulis siap", "Make sure the projector and the whiteboard are ready"),
];
const LUAR: Bi[] = [
    b(
        "Hadir 30 menit sebelum sesi mulai dan pastikan semua penguji siap",
        "Be there 30 minutes before the session and make sure every examiner is ready",
    ),
    b(
        "Presensi penguji dan CaAs, buka ruangan, pimpin briefing singkat",
        "Take attendance of examiners and CaAs, open the room, lead a short briefing",
    ),
    b("Pegang layar QR sesi ini dan catat yang terlambat", "Hold this session's QR screen and record who is late"),
];
const DALAM: Bi[] = [
    b(
        "Hadir 30 menit sebelum sesi mulai dan ikut briefing",
        "Be there 30 minutes before the session and join the briefing",
    ),
    b(
        "Siap menggantikan penguji yang mendadak tidak datang",
        "Ready to stand in for an examiner who suddenly does not come",
    ),
];

export const MENGAJAR: IvTemplate = {
    mode: "booth",
    params,
    levels: [
        b("Sangat buruk", "Very poor"),
        b("Buruk", "Poor"),
        b("Cukup", "Fair"),
        b("Baik", "Good"),
        b("Sangat baik", "Very good"),
    ],
    // No score out of 100 in this stage: these three are read by nothing.
    cut: [52, 38],
    wide: 20,
    floor: "min",
    groups,
    questions,
    per: 2,
    pjOut: 1,
    pjIn: 1,
    minutes: 60,
    maxMinutes: 75,
    gap: 0,
    late: 5,
    excuse: 30,
    makeupDays: 1,
    makeupHour: 12,
    hideLevels: false,
    flag: null,
    tags: null,
    siap: SIAP,
    tugasLuar: LUAR,
    tugasDalam: DALAM,
    baChips: [],
    video: null,
    rev: 2,
    ajar: {
        rubrik: [
            { key: "metode", label: b("Metode mengajar", "Teaching method") },
            {
                key: "materi",
                label: b("Menguasai materi saat presentasi", "Command of the material while presenting"),
            },
            { key: "solusi", label: b("Problem solving", "Problem solving") },
        ],
        wajibNilai: false,
        hasil: [b("Lolos", "Pass"), b("Ragu-ragu", "Unsure"), b("Cut", "Cut")],
        rencana: [
            { label: b("Presentasi dan jurnal", "Presentation and journal"), menit: 40 },
            { label: b("Bahasa Inggris", "English"), menit: 20 },
            { label: b("Tahap Kedua", "Second part"), menit: 15 },
        ],
        datang: 15,
        varian: "ABCDEFGHIJ",
        acak: true,
        alasan: [
            { key: "kuliah", label: b("Kuliah", "Classes") },
            { key: "rohani", label: b("Kerohanian", "Religious duty") },
            { key: "sehat", label: b("Kesehatan", "Health") },
            { key: "malang", label: b("Kemalangan", "Misfortune") },
            { key: "keluarga", label: b("Keluarga", "Family") },
        ],
        bukti: true,
        peran: [
            { key: "pj_luar", label: b("PJ Shift", "Shift PJ"), n: 1 },
            { key: "pj_dalam", label: b("Backup", "Backup"), n: 1 },
            { key: "pdd", label: b("PDD", "PDD"), n: 1 },
        ],
        modul: [
            {
                key: "m1",
                judul: b("Modul 1 — Konektivitas Bluetooth Low Energy", "Module 1 — Bluetooth Low Energy Connectivity"),
                isi: [
                    {
                        teks: b(
                            "Pertanyaan di bawah ini terkait kodingan BLE (Peripheral/Server & Central/Client) pada modul:",
                            "The questions below are about the BLE code (Peripheral/Server & Central/Client) of the module:",
                        ),
                    },
                    {
                        kode: "// BLE Peripheral/Server\npCharacteristic = pService->createCharacteristic(\n  BLEUUID(CHARACTERISTIC_UUID),\n  BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY\n);\npCharacteristic->addDescriptor(new BLE2902());\n...\nif (deviceConnected && millis() - previousSendTime >= sendInterval) {\n  previousSendTime = millis();\n  String value = String(random(0, 101));\n  pCharacteristic->setValue(value.c_str());\n  pCharacteristic->notify();\n}",
                    },
                    {
                        tanya: b(
                            "Kalau SERVICE_UUID di Central dan Peripheral sama, tapi CHARACTERISTIC_UUID-nya dibedakan, di tahap mana proses connectToServer() pada Central akan gagal?",
                            "If SERVICE_UUID is the same on the Central and the Peripheral but CHARACTERISTIC_UUID differs, at which step does connectToServer() on the Central fail?",
                        ),
                    },
                    {
                        tanya: b(
                            "Apa yang terjadi jika baris pCharacteristic->addDescriptor(new BLE2902()); dihapus dari kode Peripheral? Apakah Central tetap bisa menerima notifikasi otomatis?",
                            "What happens if the line pCharacteristic->addDescriptor(new BLE2902()); is removed from the Peripheral? Can the Central still receive notifications by itself?",
                        ),
                    },
                    {
                        tanya: b(
                            "Jika di createCharacteristic() kita hanya pakai PROPERTY_READ (tanpa PROPERTY_NOTIFY), apa efeknya saat Central mencoba mendaftar notifikasi?",
                            "If createCharacteristic() only uses PROPERTY_READ (without PROPERTY_NOTIFY), what is the effect when the Central tries to register for notifications?",
                        ),
                    },
                    {
                        tanya: b(
                            "Pada BLE Peripheral, saat Central terputus ada pengecekan if (!deviceConnected && oldDeviceConnected) untuk menjalankan pServer->startAdvertising(). Apa yang terjadi kalau blok itu dihapus lalu Central mau konek ulang?",
                            "On the BLE Peripheral, when the Central disconnects, if (!deviceConnected && oldDeviceConnected) runs pServer->startAdvertising(). What happens if that block is removed and the Central wants to connect again?",
                        ),
                    },
                    {
                        tanya: b(
                            "Kenapa di loop() BLE Peripheral pengiriman datanya pakai millis() - previousSendTime >= sendInterval, bukan pakai delay(1000)? Apa bedanya ke performa alat kalau diganti delay() yang panjang?",
                            "Why does loop() on the BLE Peripheral send its data with millis() - previousSendTime >= sendInterval and not delay(1000)? What changes for the device with a long delay()?",
                        ),
                    },
                ],
            },
            {
                key: "m2",
                judul: b(
                    "Modul 2 — Komunikasi WebSocket dengan Server Lokal (Raspberry Pi & ESP32)",
                    "Module 2 — WebSocket with a Local Server (Raspberry Pi & ESP32)",
                ),
                isi: [
                    {
                        teks: b(
                            "Pertanyaan di bawah ini terkait kodingan Server Python Raspberry Pi pada modul:",
                            "The questions below are about the Python server on the Raspberry Pi of the module:",
                        ),
                    },
                    {
                        kode: 'HOST: str = "0.0.0.0"\nPORT: int = 8765\n\nasync def handle_client(websocket: ServerConnection) -> None:\n    path: str = websocket.request.path\n    if path == "/esp32":\n        async for message in websocket:\n            response: str = (f"ACK from Raspberry Pi: {message}")\n            await websocket.send(response)\n    else:\n        print(f"Unknown path: {path}")',
                    },
                    {
                        tanya: b(
                            'Di server Python, HOST diatur ke "0.0.0.0". Apa yang terjadi kalau diganti jadi "127.0.0.1" atau "localhost" lalu ESP32 mencoba konek dari jaringan Wi-Fi yang sama?',
                            'In the Python server HOST is set to "0.0.0.0". What happens if it is changed to "127.0.0.1" or "localhost" and the ESP32 connects from the same Wi-Fi network?',
                        ),
                    },
                    {
                        tanya: b(
                            "Kalau ada 3 ESP32 yang terkoneksi secara bersamaan ke server Python Raspberry Pi di atas, apakah ketiganya bisa dilayani berbarengan atau harus antre satu-satu? Kenapa?",
                            "If 3 ESP32 boards are connected to the Python server above at once, are they served together or one by one? Why?",
                        ),
                    },
                    {
                        tanya: b(
                            'Jika di ESP32 nilai WS_PATH diganti menjadi "/sensor1" tanpa mengubah kode Python, apakah koneksi berhasil diterima atau masuk kondisi lain? Output apa yang tampil di terminal Raspberry Pi?',
                            'If WS_PATH on the ESP32 is changed to "/sensor1" without changing the Python code, is the connection accepted or does it take another branch? What is printed in the Raspberry Pi terminal?',
                        ),
                    },
                    {
                        teks: b(
                            "Pertanyaan di bawah ini terkait kodingan ESP32 WebSocket Client pada modul:",
                            "The questions below are about the ESP32 WebSocket Client code of the module:",
                        ),
                    },
                    {
                        kode: 'void loop() {\n  webSocket.loop();\n  unsigned long currentTime = millis();\n  if (webSocketConnected && currentTime - previousSendTime >= SEND_INTERVAL) {\n    previousSendTime = currentTime;\n    String message = "{\\"counter\\":" + String(counter) + "}";\n    webSocket.sendTXT(message);\n    counter++;\n  }\n}',
                    },
                    {
                        tanya: b(
                            "Kalau praktikan mengganti mekanisme millis() di atas pakai delay(10000); lalu webSocket.sendTXT(message);, apa dampaknya terhadap koneksi WebSocket dan penerimaan pesan balik (ACK) dari server?",
                            "If a praktikan replaces the millis() mechanism above with delay(10000); and then webSocket.sendTXT(message);, what is the effect on the WebSocket connection and on receiving the reply (ACK) from the server?",
                        ),
                    },
                    {
                        tanya: b(
                            "Misal Raspberry Pi tersambung ke Wi-Fi Lab, sementara ESP32 tersambung ke hotspot HP (atau hotspot HP-nya memakai pita 5 GHz), apa yang akan terjadi di Serial Monitor ESP32?",
                            "Say the Raspberry Pi is on the Lab Wi-Fi while the ESP32 is on a phone hotspot (or that hotspot uses the 5 GHz band). What happens in the ESP32 Serial Monitor?",
                        ),
                    },
                    {
                        tanya: b(
                            "Jika server Python di Raspberry Pi tiba-tiba dimatikan lalu dinyalakan lagi 10 detik kemudian, apakah ESP32 harus di-reset manual supaya bisa kirim data lagi? Jelaskan alasannya dari kode setup()!",
                            "If the Python server on the Raspberry Pi is stopped and started again 10 seconds later, must the ESP32 be reset by hand to send data again? Explain why from the code in setup()!",
                        ),
                    },
                    {
                        tanya: b(
                            "Menurut kamu, kapan sistem IoT lebih tepat memakai HTTP biasa dibanding WebSocket? Apa risikonya ke server jika 1.000 perangkat IoT dipaksa memakai koneksi WebSocket terus-menerus padahal cuma kirim data 1 jam sekali?",
                            "In your view, when does plain HTTP fit an IoT system better than WebSocket? What is the risk for the server if 1,000 IoT devices are forced to keep a WebSocket open while they send data once an hour?",
                        ),
                    },
                ],
            },
            {
                key: "m3",
                judul: b(
                    "Modul 3 — Konektivitas MQTT (MicroPython, Raspberry Pi Pico W & Mosquitto)",
                    "Module 3 — MQTT Connectivity (MicroPython, Raspberry Pi Pico W & Mosquitto)",
                ),
                isi: [
                    {
                        teks: b(
                            "Pertanyaan di bawah ini terkait konfigurasi Mosquitto & kode MicroPython Pico W pada modul:",
                            "The questions below are about the Mosquitto configuration and the MicroPython code on the Pico W of the module:",
                        ),
                    },
                    {
                        kode: "# /etc/mosquitto/mosquitto.conf\nlistener 1883\nallow_anonymous true\n\n# Pico W (Subscribe)\nmqtt_client = MQTTClient(client_id=mqtt_client_id, server=mqtt_host,\n                         user=mqtt_username, password=mqtt_password)\nmqtt_client.set_callback(mqtt_subscription_callback)\nmqtt_client.connect()\nmqtt_client.subscribe(mqtt_receive_topic)\nwhile True:\n    mqtt_client.wait_msg()",
                    },
                    {
                        tanya: b(
                            "Kalau baris listener 1883 tidak ditambahkan pada mosquitto.conf, apakah Raspberry Pi Pico W di jaringan lokal bisa terhubung ke broker Mosquitto di Raspberry Pi? Kenapa?",
                            "If the line listener 1883 is not added to mosquitto.conf, can a Raspberry Pi Pico W on the local network connect to the Mosquitto broker on the Raspberry Pi? Why?",
                        ),
                    },
                    {
                        tanya: b(
                            "Kalau kita pakai autentikasi (allow_anonymous false + password_file), tapi lupa mengubah izin file /etc/mosquitto/passwd dengan chown mosquitto:mosquitto, apa yang terjadi saat service Mosquitto di-restart?",
                            "If we use authentication (allow_anonymous false + password_file) but forget to change the file /etc/mosquitto/passwd with chown mosquitto:mosquitto, what happens when the Mosquitto service restarts?",
                        ),
                    },
                    {
                        tanya: b(
                            "Misalkan Publisher kirim ke topic rumah/Lantai1/suhu (L besar), sementara Subscriber langganan ke rumah/lantai1/suhu (l kecil). Apakah pesannya masuk? Bagaimana bedanya kalau Subscriber pakai wildcard rumah/+/suhu dibanding rumah/#?",
                            "Say the Publisher sends to the topic rumah/Lantai1/suhu (capital L) while the Subscriber listens to rumah/lantai1/suhu (small l). Does the message arrive? What is the difference if the Subscriber uses the wildcard rumah/+/suhu compared with rumah/#?",
                        ),
                    },
                    {
                        tanya: b(
                            "Kalau ada 2 kelompok praktikan yang konek ke broker Raspberry Pi yang sama dan lupa mengganti mqtt_client_id (jadi nilainya sama persis), apa yang bakal terjadi pada koneksi kedua Pico W tersebut?",
                            "If 2 groups connect to the same Raspberry Pi broker and forget to change mqtt_client_id (so it is exactly the same), what happens to the connections of both Pico W boards?",
                        ),
                    },
                    {
                        tanya: b(
                            "Di kode Publish ada baris mqtt_client.publish(mqtt_publish_topic, str(counter)). Apa yang terjadi kalau str() dihapus jadi langsung kirim angka counter? Dan di sisi Subscribe, kenapa pesan yang diterima biasanya berawalan huruf b (misal b'3')?",
                            "The Publish code has the line mqtt_client.publish(mqtt_publish_topic, str(counter)). What happens if str() is removed and the number counter is sent as it is? And on the Subscribe side, why does the message usually start with the letter b (say b'3')?",
                        ),
                    },
                    {
                        tanya: b(
                            "Pada kode Subscribe, mqtt_client.wait_msg() bersifat blocking. Misal Pico W yang sama diminta baca sensor suhu tiap 2 detik sambil tetap standby nerima pesan MQTT, apakah struktur while True di atas masih bisa dipakai? Bagaimana solusinya?",
                            "In the Subscribe code, mqtt_client.wait_msg() is blocking. Say the same Pico W must read a temperature sensor every 2 seconds while it stays ready for MQTT messages. Does the while True above still work? What is the solution?",
                        ),
                    },
                    {
                        tanya: b(
                            "Untuk sistem alarm kebocoran gas dibanding monitoring suhu ruangan tiap detik, level QoS (0, 1, atau 2) mana yang sebaiknya dipilih dan apa konsekuensi overhead-nya?",
                            "For a gas leak alarm compared with monitoring room temperature every second, which QoS level (0, 1 or 2) should be chosen, and what overhead does it cost?",
                        ),
                    },
                    {
                        tanya: b(
                            "Kalau Pico W dicolok ke laptop tapi tidak kebaca di Thonny, atau program error saat memanggil network.WLAN(), hal fisik/hardware apa saja yang harus dicek pertama kali?",
                            "If the Pico W is plugged into the laptop but Thonny does not see it, or the program fails when it calls network.WLAN(), which physical or hardware things must be checked first?",
                        ),
                    },
                ],
            },
        ],
        aturan: [
            b(
                "Dimulai dari sesi presentasi, lalu dilanjutkan ke jurnal seperti biasa.",
                "It starts with the presentation, then the journal as usual.",
            ),
            b(
                "Modul mencakup Modul 1 (Bluetooth & BLE), Modul 2 (WebSocket Server Lokal) dan Modul 3 (MQTT Pico W & Mosquitto)",
                "The modules are Module 1 (Bluetooth & BLE), Module 2 (Local WebSocket Server) and Module 3 (MQTT Pico W & Mosquitto)",
            ),
            b(
                "CaAs bisa bahasa Inggris itu nilai tambahan, tidak semua CaAs harus bisa bahasa Inggris, jangan dijadikan nilai utama.",
                "A CaAs who speaks English is a bonus. Not every CaAs has to, so do not make it the main score.",
            ),
            b(
                "Selama proses teaching asisten boleh memberikan gangguan terhadap CaAs selama dalam batas wajar (jadi praktikan berisik / main HP / telat / gak sopan / lapor error alat). Pada saat sesi Gimik berlangsung, lakukan gimik SEWAJARNYA.",
                "While they teach, assistants may disturb the CaAs within reason (a noisy praktikan, on the phone, late, impolite, reporting a tool error). During the gimmick part, keep it REASONABLE.",
            ),
            b(
                "List pertanyaan analisa teknis di bawah ditanyakan ketika CaAs menjelaskan materi atau ketika peralihan modul berikutnya.",
                "The technical questions below are asked while the CaAs explains the material or between two modules.",
            ),
            b(
                "CaAs diarahkan untuk menyiapkan terlebih dahulu PPT dan sarana yang akan digunakan ketika proses teaching berlangsung.",
                "The CaAs prepares the slides and everything they will use before the teaching starts.",
            ),
            b(
                "Teaching berjalan selama kurang lebih 60 menit; jika CaAs menjelaskan terlalu cepat sebisa mungkin diberi gangguan atau diberikan pertanyaan analisa teknis yang ada di bawah.",
                "Teaching takes about 60 minutes. If the CaAs explains too fast, disturb them or ask the technical questions below.",
            ),
            b(
                "Untuk bagian bahasa inggris, Asisten bebas untuk memulai bridging pada bagian tes teaching. Tetapi DISARANKAN setelah sesi gimik selesai.",
                "For the English part, assistants may bridge into it at any time during the teaching test. It is RECOMMENDED after the gimmick part.",
            ),
            b(
                "Oleh karena kodingan akan dibagikan secara acak sesuai dengan asisten yang menguji, maka sesuaikan pertanyaan dengan kodingan yang diberikan!",
                "The code is dealt at random by the assistants who examine, so fit your questions to the code that was given!",
            ),
            b(
                "Note untuk asisten: langsung ditanyain aja pertanyaan analisa teknis di bawah ini saat CaAs mengajar. Pertanyaan di bawah merupakan CONTOH yang bisa ditanyaakan oleh CaAs. Anda bebas untuk mengganti pertanyaan sesuai dengan modul yang diajarkan oleh mereka.",
                "Note for assistants: ask the technical questions right away while the CaAs teaches. The questions below are EXAMPLES. You may replace them to fit the module they teach.",
            ),
        ],
        catatanKedua: b(
            "UNTUK TAHAP KEDUA INI, TANYAKAN MINIMAL 2 PERTANYAAN PADA TIAP TIPE BILA WAKTU TIDAK MEMADAI!!!",
            "IN THIS SECOND PART, ASK AT LEAST 2 QUESTIONS OF EACH TYPE IF TIME IS SHORT!!!",
        ),
        pesan: b(
            "Untuk CaAs tidak diperbolehkan memberitahu isi kegiatan selama teaching berlangsung, dimohon untuk asisten memberi pemberitahuan ini kepada CaAs.",
            "A CaAs may not tell others what happened during the teaching. Please remind the CaAs of this.",
        ),
    },
};
