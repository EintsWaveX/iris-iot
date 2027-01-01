/**
 * What the score of Tubes starts with, until Akademik changes it: the committee's workbook "Penilaian Tubes IRIS" and its
 * question sheet (Oprec 2026). Questions about one group's own topic are written with that group, never here.
 */
import type { Bi } from "./interview.js";
import type { AturTubes } from "./tubes-nilai.js";

const b = (id: string, en: string): Bi => ({ id, en });

export const TUBES_NILAI: AturTubes = {
    bobot: { p: 30, k: 30, s: 40, b: 10 },
    tingkat: [0, 45, 65, 80, 90],
    tingkatBonus: [0, 25, 50, 75, 100],
    rubrik: {
        pemahaman: [
            b(
                "Tidak hadir presentasi atau tidak memahami sama sekali konsep sistem maupun bagian yang dikerjakan.",
                "Was not at the presentation, or does not understand the system or their own part at all.",
            ),
            b(
                "Hanya menghafal teks slide; kesulitan menjelaskan alur 4 Layer IoT, protokol komunikasi, dan gagal menjawab pertanyaan dasar penguji.",
                "Only recites the slides; struggles to explain the 4 IoT layers and the protocol, and cannot answer basic questions.",
            ),
            b(
                "Memahami gambaran umum sistem dan peran sendiri, tetapi masih ragu saat ditanya detail teknis kode, rangkaian, atau komunikasi data.",
                "Understands the system in outline and their own role, but hesitates on the details of code, wiring or data communication.",
            ),
            b(
                "Menguasai alur sistem, arsitektur 4 Layer IoT, dan protokol komunikasi dengan baik serta mampu menjawab sebagian besar pertanyaan penguji dengan tepat.",
                "Has a good command of the system's flow, the 4 IoT layers and the protocol, and answers most questions correctly.",
            ),
            b(
                "Menguasai sistem secara menyeluruh hingga detail teknis (hardware, firmware, jaringan, dashboard) dan mampu menganalisis kendala/solusi dengan sangat tajam saat Q&A.",
                "Masters the whole system down to the technical details (hardware, firmware, network, dashboard) and analyses problems and solutions sharply during the Q&A.",
            ),
        ],
        pengerjaan: [
            b(
                "Tidak berkontribusi dalam pengerjaan tugas besar atau terbukti melakukan plagiarisme/joki.",
                "Did not contribute to the project, or was shown to have plagiarised or had it made by somebody else.",
            ),
            b(
                "Kontribusi sangat minim; hanya mengerjakan bagian kecil tanpa memahami keterkaitannya dengan keseluruhan sistem kelompok.",
                "Contributed very little; did a small part without understanding how it fits the group's system.",
            ),
            b(
                "Berkontribusi pada pembagian tugas dasar, namun hasil pengerjaan masih kurang rapi atau belum terintegrasi optimal dengan bagian anggota lain.",
                "Contributed to the basic split of work, but the result is still untidy or not yet well integrated with the other members' parts.",
            ),
            b(
                "Berkontribusi aktif sesuai pembagian peran (hardware, firmware, atau dashboard) dengan hasil kerja yang rapi dan terintegrasi baik.",
                "Contributed actively in their role (hardware, firmware or dashboard), with tidy work that integrates well.",
            ),
            b(
                "Menjadi penggerak utama teknis dalam kelompok, menyelesaikan bagiannya dengan tuntas, serta membantu integrasi dan troubleshooting lintas bagian.",
                "Was the group's main technical driver, finished their part completely, and helped with integration and troubleshooting across parts.",
            ),
        ],
        bonus: [
            b(
                "Tidak ada nilai tambah; sistem hanya memenuhi spesifikasi dasar tanpa penerapan AIoT, IIoT, pengembangan arsitektur, maupun realisasi request fitur dari asisten.",
                "No added value; the system only meets the basic specification, without AIoT, IIoT, a developed architecture or the features the assistants asked for.",
            ),
            b(
                "Menambahkan pengembangan minor di luar studi kasus dasar (misal: sensor/aktuator ekstra atau notifikasi sederhana), namun belum menyentuh konsep AIoT, IIoT, maupun multi-node.",
                "Adds a minor development beyond the basic case (for example an extra sensor or actuator, or simple notifications), but does not touch AIoT, IIoT or multi-node.",
            ),
            b(
                "Menerapkan pengembangan teknis menengah yang fungsional (misal: arsitektur multi-node antar-ESP, kombinasi lebih dari 1 protokol, atau realisasi request fitur tambahan dari asisten), namun belum menerapkan AIoT/IIoT.",
                "Applies a working development of medium difficulty (for example a multi-node setup between ESPs, more than one protocol, or an extra feature the assistants asked for), but not yet AIoT or IIoT.",
            ),
            b(
                "Berhasil menyematkan konsep AIoT (prediksi/klasifikasi berbasis data sensor) atau pendekatan IIoT (manajemen perangkat, logging historis, atau mekanisme fail-safe skala industri) yang berjalan saat demo, meski masih bersifat dasar.",
                "Successfully adds AIoT (prediction or classification from sensor data) or an IIoT approach (device management, historical logging, or an industrial fail-safe) that works in the demo, though still basic.",
            ),
            b(
                "Berhasil mengimplementasikan AIoT dan/atau IIoT secara matang, akurat, dan terintegrasi penuh dari perangkat keras hingga dashboard (misal: model AI aktif memicu aktuator real-time atau arsitektur IIoT multi-node lengkap dengan analitik), serta dipaparkan jelas pada slide Bonus.",
                "Successfully implements AIoT or IIoT in a mature, accurate way, fully integrated from the hardware to the dashboard (for example an active AI model that triggers actuators in real time, or a complete multi-node IIoT architecture with analytics), and explains it clearly on the Bonus slide.",
            ),
        ],
    },
    kriteria: [
        {
            key: "kreativitas",
            label: b("Kreativitas", "Creativity"),
            ciri: [
                b(
                    "Tidak ada rancangan sistem atau hanya menyalin mentah contoh tanpa pengembangan apa pun.",
                    "There is no system design, or an example was copied as it is without any development.",
                ),
                b(
                    "Rancangan sangat kaku/seadanya; hanya memakai komponen minimal dengan tampilan dashboard dan mekanisme kerja yang sangat sederhana.",
                    "The design is rigid and bare; only minimal components, with a very simple dashboard and mechanism.",
                ),
                b(
                    "Memenuhi studi kasus dasar dengan sedikit variasi pada pemilihan sensor/aktuator atau tampilan dashboard, namun fitur masih standar.",
                    "Meets the basic case with a little variation in sensors, actuators or dashboard, but the features are still standard.",
                ),
                b(
                    "Mengembangkan solusi yang menarik dan relevan dengan studi kasus (misal: kombinasi sensor/aktuator efektif, casing prototipe rapi, atau dashboard informatif).",
                    "Develops an attractive solution that fits the case (for example an effective mix of sensors and actuators, a neat prototype casing, or an informative dashboard).",
                ),
                b(
                    "Menghadirkan inovasi menonjol di luar ekspektasi dasar (misal: arsitektur multi-node, fitur otomatisasi/notifikasi cerdas, atau desain prototipe & UX dashboard yang matang).",
                    "Brings an innovation well beyond what was expected (for example a multi-node architecture, smart automation or notifications, or a mature prototype and dashboard design).",
                ),
            ],
        },
        {
            key: "flowchart",
            label: b("Flowchart", "Flowchart"),
            ciri: [
                b(
                    "Tidak melampirkan flowchart pada slide presentasi maupun dokumentasi.",
                    "No flowchart in the slides or the documentation.",
                ),
                b(
                    "Flowchart tidak lengkap, simbol tidak sesuai standar, dan alur logika tidak nyambung dengan cara kerja alat.",
                    "The flowchart is incomplete, its symbols do not follow the standard, and its logic does not match how the device works.",
                ),
                b(
                    "Flowchart menggambarkan alur umum sistem, tetapi melewatkan detail kondisi percabangan (threshold sensor) atau alur komunikasi ke server/dashboard.",
                    "The flowchart shows the general flow, but leaves out the branches (sensor thresholds) or the communication with the server or dashboard.",
                ),
                b(
                    "Flowchart disusun sistematis dengan simbol yang tepat serta mencakup pembacaan sensor, logika trigger aktuator, dan pengiriman data ke dashboard.",
                    "The flowchart is systematic with the right symbols, and covers reading the sensors, the logic that triggers the actuators and sending data to the dashboard.",
                ),
                b(
                    "Flowchart sangat rapi, detail, akurat mencerminkan source code aktual, serta memuat alur penanganan kondisi khusus (override/error/komunikasi dua arah).",
                    "The flowchart is very tidy, detailed and true to the actual source code, and covers special conditions (override, errors, two-way communication).",
                ),
            ],
        },
        {
            key: "kesesuaian",
            label: b("Kesesuaian", "Fit with the case"),
            ciri: [
                b(
                    "Sistem tidak sesuai topik studi kasus, menyimpang sepenuhnya dari rancangan pada sheet Deskripsi Tubes (Usulan Solusi & Request Fitur), tidak menerapkan 4 Layer IoT, atau tidak memakai komponen/protokol wajib.",
                    "The system does not fit the topic, departs completely from the plan in the Tubes description (proposed solution and requested features), does not apply the 4 IoT layers, or leaves out required components or protocols.",
                ),
                b(
                    "Hanya sebagian kecil fitur yang sesuai studi kasus maupun rancangan pada sheet Deskripsi Tubes; banyak poin pada Usulan Solusi tidak terealisasi serta penerapan 4 Layer IoT dan protokol IRIS belum lengkap.",
                    "Only a small part of the features fits the case or the plan in the description; many proposed points were not built, and the 4 IoT layers and the IRIS protocol are incomplete.",
                ),
                b(
                    "Sesuai topik studi kasus dan memenuhi syarat minimal (ESP, sensor, aktuator, protokol IRIS), namun baru merealisasikan sebagian rancangan di sheet Deskripsi Tubes (sebagian Request Fitur atau catatan QnA belum terpenuhi) atau salah satu layer kurang optimal.",
                    "Fits the topic and meets the minimum (ESP, sensor, actuator, IRIS protocol), but only part of the plan was built (some requested features or Q&A notes are missing) or one layer is weak.",
                ),
                b(
                    "Seluruh fungsi utama sesuai studi kasus, spesifikasi minimal, 4 Layer IoT, protokol IRIS, serta merealisasikan rancangan alat pada sheet Deskripsi Tubes (Usulan Solusi, Request Fitur, dan tindak lanjut QnA) dengan baik.",
                    "All main functions fit the case, the minimum specification, the 4 IoT layers and the IRIS protocol, and the plan in the description (proposed solution, requested features and Q&A follow-up) was built well.",
                ),
                b(
                    "Sistem menjawab seluruh kebutuhan studi kasus secara tepat guna, seluruh 4 Layer IoT terpetakan jelas, protokol diterapkan optimal, serta tuntas merealisasikan seluruh kesepakatan rancangan pada sheet Deskripsi Tubes (Usulan Solusi, Request Fitur, dan hasil QnA).",
                    "The system answers every need of the case, all 4 IoT layers are clearly mapped, the protocol is used at its best, and everything agreed in the description was completed (proposed solution, requested features and Q&A results).",
                ),
            ],
        },
        {
            key: "alat",
            label: b("Alat & Program", "Device & Program"),
            ciri: [
                b(
                    "Program tidak berjalan sama sekali, error saat kompilasi/eksekusi, atau tidak ada logika kontrol/komunikasi yang berfungsi.",
                    "The program does not run at all, fails to compile or run, or has no working control or communication logic.",
                ),
                b(
                    "Program berjalan tidak stabil; pembacaan sensor sering keliru, aktuator gagal merespons kondisi trigger, atau komunikasi data sering putus.",
                    "The program is unstable; sensor readings are often wrong, actuators do not respond to their trigger, or the data connection often drops.",
                ),
                b(
                    "Logika dasar pembacaan sensor, kontrol aktuator, dan pengiriman data ke dashboard berjalan, namun masih terdapat bug minor atau delay respons yang cukup terasa.",
                    "The basic logic of reading sensors, controlling actuators and sending data to the dashboard works, but there are minor bugs or a noticeable delay.",
                ),
                b(
                    "Algoritma berjalan stabil dan akurat; trigger aktuator merespons kondisi sensor dengan tepat dan pertukaran data ke server/dashboard berlangsung real-time.",
                    "The algorithm is stable and accurate; actuators respond correctly to the sensors and data is exchanged with the server or dashboard in real time.",
                ),
                b(
                    "Algoritma efisien, terstruktur rapi, bebas bug saat live demo, respons aktuator sangat presisi, serta mampu menangani edge case atau sinkronisasi kontrol manual (override) dengan mulus.",
                    "The algorithm is efficient, well structured and free of bugs in the live demo, actuators respond very precisely, and edge cases or manual override are handled smoothly.",
                ),
            ],
        },
    ],
    bank: {
        a: [
            {
                id: "a1",
                prio: "wajib",
                text: b(
                    "Ikuti satu data dari sensor sampai tampil di dashboard, lalu sebutkan komponen kalian di tiap layer: Perception, Network, Middleware/Pengolahan Data, dan Application.",
                    "Follow one reading from the sensor until it shows on the dashboard, then name your components in each layer: Perception, Network, Middleware/Data Processing and Application.",
                ),
                cari: b(
                    "Urutan benar dan konkret dan tiap layer punya komponen bernama.",
                    "The order is right and concrete, and every layer has a named component.",
                ),
            },
            {
                id: "a2",
                prio: "wajib",
                text: b(
                    "Tunjukkan di flowchart: kondisi apa yang menyalakan aktuator, berapa nilai ambangnya, dan dari mana angka itu didapat?",
                    "Show in the flowchart: which condition switches the actuator on, what is its threshold, and where does that number come from?",
                ),
                cari: b(
                    "Ambang dari pengukuran atau kalibrasi sendiri; flowchart cocok dengan kode.",
                    "A threshold from their own measurement or calibration; the flowchart matches the code.",
                ),
            },
            {
                id: "a3",
                prio: "penting",
                text: b(
                    "Protokol apa yang dipakai dan kenapa itu? Tunjukkan contoh topic/payload atau endpoint-nya.",
                    "Which protocol do you use, and why that one? Show an example of its topic and payload, or its endpoint.",
                ),
                cari: b(
                    "Format nyata, peran pengirim dan penerima jelas, alasan masuk akal.",
                    "A real format, clear roles of sender and receiver, a sensible reason.",
                ),
            },
            {
                id: "a5",
                prio: "penting",
                text: b(
                    "Kalau perintah manual dari dashboard bertentangan dengan pembacaan sensor, mana yang menang? Tunjukkan sekarang.",
                    "If a manual command from the dashboard contradicts the sensor reading, which one wins? Show it now.",
                ),
                cari: b("Aturan prioritas jelas dan terbukti di demo.", "A clear priority rule, proven in the demo."),
            },
            {
                id: "a6",
                prio: "penting",
                text: b(
                    "Buka kodenya: jelaskan fungsi ini. Kalau ambang ini kami ganti, bagian mana yang ikut berubah?",
                    "Open the code: explain this function. If we change this threshold, which other parts change with it?",
                ),
                cari: b(
                    "Bisa menunjuk baris dan variabel dengan tenang dan memperkirakan akibatnya.",
                    "Can calmly point at the lines and variables and predict the effect.",
                ),
            },
        ],
        b: [
            {
                id: "b1",
                prio: "wajib",
                text: b(
                    "Hardware: jelaskan wiring. Pin mana ke mana, tegangan tiap sensor, dan dari mana daya aktuator?",
                    "Hardware: explain the wiring. Which pin goes where, what voltage does each sensor use, and where does the actuator's power come from?",
                ),
                cari: b(
                    "Tahu 3,3 V dan 5 V; aktuator berarus besar lewat driver, ground bersama.",
                    "Knows 3.3 V and 5 V; a high-current actuator runs through a driver, with common ground.",
                ),
            },
            {
                id: "b2",
                prio: "wajib",
                text: b(
                    "Firmware: ceritakan isi setup() dan loop() tanpa melihat kode. Bagaimana ESP tersambung ulang?",
                    "Firmware: tell us what setup() and loop() do without looking at the code. How does the ESP reconnect?",
                ),
                cari: b(
                    "Alur bisa dilisankan; pembacaan tidak memblokir.",
                    "Can tell the flow by heart; readings do not block.",
                ),
            },
            {
                id: "b3",
                prio: "wajib",
                text: b(
                    "Backend/Dashboard: bagaimana dashboard menerima data real-time, dan bagaimana tombol kontrol sampai ke aktuator?",
                    "Backend/Dashboard: how does the dashboard receive data in real time, and how does a control button reach the actuator?",
                ),
                cari: b(
                    "Jalur dua arah jelas dan tahu tempat simpan riwayat.",
                    "The two-way path is clear, and they know where the history is stored.",
                ),
            },
            {
                id: "b4",
                prio: "wajib",
                text: b(
                    "Lintas peran: apa yang dikerjakan anggota lain, dan bagianmu terhubung ke bagian itu lewat apa?",
                    "Across roles: what did the other members do, and through what is your part connected to theirs?",
                ),
                cari: b(
                    "Yang hanya tahu bagiannya sendiri cenderung 65 di Pengerjaan.",
                    "Whoever only knows their own part tends to 65 in Pengerjaan.",
                ),
            },
        ],
    },
    ambil: { a: 2, b: 1, c: 2 },
    selisih: 20,
    penguji: 2,
    minutes: 20,
    henti: 22,
    jeda: 0,
    rencana: [
        { label: b("Presentasi", "Presentation"), menit: 5 },
        { label: b("Demo", "Demo"), menit: 5 },
        { label: b("Pertanyaan A, B, C", "Questions A, B, C"), menit: 6 },
        { label: b("Personal", "Personal"), menit: 4 },
    ],
};
