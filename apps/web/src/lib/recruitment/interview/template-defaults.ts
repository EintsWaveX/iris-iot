/**
 * The default templates. Wawancara follows the lab's interview workbook: the weights, the 52 and 38 decision lines, the red
 * flag, the question cards with their priority, and the Catatan Khusus checklists. Mengajar starts from the committee's
 * Laporan Teaching (teaching-defaults.ts) and has more to it (teaching.ts); the rows of Tubes are examples until the
 * Akademik edits them.
 */
// ===== Imports =====

import { both as b } from "../../language.js";
import { MENGAJAR } from "./teaching-defaults.js";
import type {
    IV_LISTS,
    Bi,
    IvGroup,
    IvOnly,
    IvParam,
    IvPrio,
    IvQuestion,
    IvStage,
    IvTags,
    IvTemplate,
} from "./template.js";

// ===== Types =====

type Q = [string, number, string, IvPrio, string, string, string?, string?, IvOnly?];

// ===== Constants =====

const LEVELS_DEFAULT: Bi[] = [
    b("Kurang Sekali", "Very Weak"),
    b("Kurang", "Weak"),
    b("Cukup", "Fair"),
    b("Baik", "Good"),
    b("Sangat Baik", "Very Good"),
];

const P = (key: string, label: Bi, ind: Bi[], eg: Bi, example = false, weight = 1): IvParam => ({
    key,
    label,
    ind,
    eg,
    min: 1,
    max: 5,
    weight,
    ...(example ? { example } : {}),
});

const WAW_PARAMS: IvParam[] = [
    P(
        "attitude",
        b("Attitude", "Attitude"),
        [
            b("Disiplin waktu", "Time discipline"),
            b("Cara berpakaian", "Dress"),
            b("Kejujuran", "Honesty"),
            b("Gaya komunikasi dan bahasa tubuh", "Communication and body language"),
            b("Sopan", "Polite"),
        ],
        b(
            "Contoh: tidak telat; jujur karena menjelaskan notifikasi yang terlihat saat tes.",
            "E.g. not late; honest, since they explained a notification seen during the test.",
        ),
        false,
        30,
    ),
    P(
        "komitmen",
        b("Komitmen", "Commitment"),
        [
            b("Niat dan tekad", "Intent and resolve"),
            b("Video komitmen", "Commitment video"),
            b("Khusus yang tidak ikut First Meet atau telat", "Only for those who missed or were late to First Meet"),
        ],
        b(
            "Contoh: berkomitmen karena sudah bernazar, dan tidak ragu saat diberi konsekuensi.",
            "E.g. committed: has made a vow, and didn't hesitate at the consequence.",
        ),
        false,
        25,
    ),
    P(
        "profesional",
        b("Profesionalisme", "Professionalism"),
        [
            b("Problem solving", "Problem solving"),
            b("Tanggung jawab", "Responsibility"),
            b("Manajemen waktu", "Time management"),
            b("Leadership", "Leadership"),
            b("Kerja sama", "Teamwork"),
            b("Skala prioritas dan urgensi", "Priority and urgency"),
        ],
        b(
            "Contoh: manajemen waktu baik antara kuliah dan tugas, taat aturan.",
            "E.g. manages time well between classes and tasks, follows the rules.",
        ),
        false,
        20,
    ),
    P(
        "konsisten",
        b("Konsistensi jawaban", "Consistency of answers"),
        [b("Jawaban cocok dengan data di CV", "Answers match the CV")],
        b(
            "Contoh: jawaban sesuai CV dan berkas yang dikumpulkan.",
            "E.g. answers match the CV and the files handed in.",
        ),
        false,
        15,
    ),
    P(
        "keaktifan",
        b("Keaktifan", "Activeness"),
        [
            b("Soft skill dan hard skill", "Soft and hard skills"),
            b("Pengalaman", "Experience"),
            b("Rasa ingin tahu", "Curiosity"),
        ],
        b(
            "Contoh: aktif di UKM, punya soft skill public speaking.",
            "E.g. active in a club, with public speaking as a soft skill.",
        ),
        false,
        10,
    ),
];

const TUBES_PARAMS: IvParam[] = [
    P(
        "masalah",
        b("Pemahaman Masalah dan Rancangan", "Understanding the Problem and Design"),
        [
            b("Memahami kebutuhan topik", "Understands the topic's needs"),
            b("Rancangan jelas dan masuk akal", "A clear, sensible design"),
        ],
        b(
            "Contoh: rancangan blok jelas, alasan memilih komponen masuk akal.",
            "E.g. a clear block design with sensible reasons for the parts.",
        ),
        true,
    ),
    P(
        "hasil",
        b("Hasil dan Demo", "Result and Demo"),
        [b("Demo berjalan", "The demo runs"), b("Fitur sesuai brief", "Features match the brief")],
        b(
            "Contoh: demo berjalan tanpa bantuan, dua fitur utama jalan.",
            "E.g. the demo runs unaided, both main features work.",
        ),
        true,
    ),
    P(
        "kode",
        b("Kualitas Kode", "Code Quality"),
        [b("Rapi dan terstruktur", "Tidy and structured"), b("Bisa dijalankan ulang", "Can be run again")],
        b(
            "Contoh: kode terbagi per fungsi, ada petunjuk menjalankan.",
            "E.g. code split by function, with run instructions.",
        ),
        true,
    ),
    P(
        "laporan",
        b("Laporan", "Report"),
        [b("Lengkap sesuai format", "Complete in the format"), b("Bahasa jelas", "Clear language")],
        b(
            "Contoh: laporan lengkap dengan diagram dan hasil uji.",
            "E.g. a full report with diagrams and test results.",
        ),
        true,
    ),
    P(
        "bicara",
        b("Presentasi dan Tanya Jawab", "Presentation and Q&A"),
        [
            b("Runtut dan tepat waktu", "In order and on time"),
            b("Menjawab pertanyaan dengan baik", "Answers questions well"),
        ],
        b(
            "Contoh: runtut, menjawab pertanyaan tentang pilihan sensornya.",
            "E.g. in order, answered the question about the sensor choice.",
        ),
        true,
    ),
];

const GROUPS: IvGroup[] = [
    { key: "buka", label: b("Pembuka", "Opening") },
    { key: "diri", label: b("Tentang diri", "About them") },
    { key: "waktu", label: b("Waktu dan kesibukan", "Time and other commitments") },
    { key: "tes", label: b("Tes tulis dan koding", "Written and coding tests") },
    { key: "lab", label: b("Tentang lab", "About the lab") },
    { key: "riset", label: b("Riset", "Research") },
    { key: "kasus", label: b("Studi kasus", "Case study") },
    { key: "iot", label: b("IoT", "IoT") },
    { key: "inggris", label: b("Bahasa Inggris", "In English") },
    { key: "khusus", label: b("Khusus", "Special") },
    { key: "tutup", label: b("Penutup", "Closing") },
];

/** [group, minutes, parameter, priority, id, en, hint id, hint en, only-for] */
const QS: Q[] = [
    [
        "buka",
        3,
        "attitude",
        "penting",
        "Perkenalan dan cerita tentang diri",
        "Introduce yourself",
        "Pertanyaan awal santai. Suasana baru jadi serius mulai pertanyaan tes tulis.",
        "The first questions are relaxed. It turns serious from the test-score questions.",
    ],
    ["buka", 2, "keaktifan", "penting", "Kelebihan (cek CV)", "Strengths (check the CV)"],
    [
        "buka",
        2,
        "profesional",
        "penting",
        "Kekurangan dan cara mengatasinya (cek CV)",
        "Weaknesses and how they cope (check the CV)",
    ],
    [
        "buka",
        1.5,
        "profesional",
        "penting",
        "Sulit bangun pagi?",
        "Hard to wake up early?",
        "Bila menjawab sulit, lanjutkan: bagaimana kalau jadwalnya pagi?",
        "If they say yes, follow up: and if the shift is in the morning?",
    ],
    ["diri", 2, "profesional", "penting", "Arti pemimpin dan gaya kepemimpinannya", "What a leader is and their style"],
    [
        "diri",
        2,
        "profesional",
        "penting",
        "Anggota tim banyak menentang: apa yang dilakukan",
        "Most of the team pushes back: what do they do",
    ],
    [
        "diri",
        1,
        "komitmen",
        "penting",
        "Riwayat kesehatan dan cara menjaganya",
        "Health history and how they manage it",
    ],
    [
        "waktu",
        1.5,
        "komitmen",
        "wajib",
        "Kesibukan lain sekarang",
        "Other commitments now",
        "Kuliah, UKM, organisasi, rekrutmen lain, dan seterusnya.",
        "Classes, clubs, organisations, other recruitments and so on.",
    ],
    ["waktu", 2, "profesional", "penting", "Skala prioritas sekarang, dalam persen", "Priorities today, in percent"],
    ["waktu", 1.5, "komitmen", "wajib", "Kegiatan lain setelah diterima", "Other activities after joining"],
    [
        "waktu",
        2,
        "profesional",
        "wajib",
        "Lebih sibuk bila diterima: bagaimana mengatur waktu",
        "Busier once accepted: how they manage time",
    ],
    [
        "waktu",
        2,
        "profesional",
        "penting",
        "Skala prioritas setelah jadi asisten, dalam persen",
        "Priorities as an assistant, in percent",
        "Bandingkan dengan jawaban skala prioritas sekarang.",
        "Compare with their priorities today.",
    ],
    [
        "tes",
        1,
        "attitude",
        "wajib",
        "Kejujuran saat tes tulis dan tes koding",
        "Honesty during the written and coding tests",
        "Mulai dari sini suasana lebih serius.",
        "From here on, the room is more serious.",
    ],
    [
        "tes",
        1,
        "konsisten",
        "wajib",
        "Tebak nilai tes tulis dan tes koding",
        "Guess the written and coding test scores",
    ],
    [
        "tes",
        1,
        "attitude",
        "wajib",
        "Beri tahu nilai sebenarnya, tanya apakah layak jadi asisten",
        "Tell the real scores; ask if they deserve to be an assistant",
        "Nilai sebenarnya ada di tombol di bawah. Hanya kartu ini yang menampilkannya.",
        "The real scores are behind the button below. Only this card shows them.",
    ],
    [
        "lab",
        3,
        "konsisten",
        "wajib",
        "Tujuan, visi, misi dan motivasi",
        "Goal, vision, mission and motivation",
        "Cocokkan dengan CV: konsisten atau tidak.",
        "Check against the CV: consistent or not.",
    ],
    [
        "lab",
        1.5,
        "komitmen",
        "penting",
        "Kenapa memilih lab ini",
        "Why this lab",
        "Sekitar separuh pertanyaan inti ada di kartu ini.",
        "About half the core questions sit on this card.",
    ],
    [
        "lab",
        2,
        "keaktifan",
        "penting",
        "Yang dia ketahui tentang pekerjaan asisten lab",
        "What they know of an assistant's job",
        "Kalau hanya menjawab mengajar, tanyakan lagi.",
        "If they only say teaching, ask again.",
    ],
    [
        "riset",
        1,
        "komitmen",
        "penting",
        "Bila ada riset di lab IRIS, apakah bersedia ikut",
        "Willing to join research if the IRIS lab runs some",
    ],
    [
        "riset",
        3,
        "komitmen",
        "wajib",
        "Semester depan tidak ada praktikum, hanya riset: apa yang akan dia kerjakan dan riset apa",
        "Next semester has no practicum, only research: what they will do and which research",
        "Semester depan tugas asisten hanya riset, jadi rencana konkretnya menunjukkan kesiapan dan komitmen.",
        "Next semester an assistant only does research, so a concrete plan shows readiness and commitment.",
    ],
    [
        "kasus",
        4,
        "profesional",
        "penting",
        "Studi kasus praktikan (contoh: ada kating yang mengulang praktikum IoT dan bersikap seenaknya: tidak mendengarkan, main HP, dan tidak mengerjakan TP. Apa yang kamu lakukan?)",
        "Praktikan case study (e.g. a senior retaking the IoT practicum behaves as they please: doesn't listen, plays on their phone, skips the TP. What do you do?)",
        "Tidak perlu semuanya. Pilih yang paling relevan dengan jawaban sebelumnya.",
        "Not all of them. Pick what fits their earlier answers.",
    ],
    [
        "iot",
        2,
        "keaktifan",
        "penting",
        "Dasar IoT: apa itu IoT dan contoh penerapannya yang dia ketahui",
        "IoT basics: what IoT is and the uses they know",
    ],
    [
        "iot",
        1.5,
        "keaktifan",
        "penting",
        "Pengalaman atau minat dengan mikrokontroler, sensor, atau proyek IoT",
        "Experience or interest in microcontrollers, sensors or IoT projects",
    ],
    [
        "iot",
        2,
        "profesional",
        "penting",
        "Studi kasus praktikum IoT: rangkaian atau alat praktikan tidak berfungsi, apa langkahnya",
        "IoT practicum case study: a praktikan's circuit or device doesn't work, what are the steps",
    ],
    [
        "inggris",
        3,
        "keaktifan",
        "penting",
        "In English: jelaskan satu materi IoT kepada praktikan baru, pilih salah satu: apa itu IoT, sensor dan aktuator, atau cara mikrokontroler mengirim data ke server",
        "In English: explain one IoT topic to a new praktikan, pick one: what IoT is, sensors and actuators, or how a microcontroller sends data to a server",
        "Dua pertanyaan berikutnya dalam bahasa Inggris. Beri tahu CaAs lebih dulu.",
        "The next two are in English. Tell the CaAs first.",
    ],
    [
        "inggris",
        2,
        "profesional",
        "penting",
        "In English: tanya jawab setelah penjelasan, pewawancara pilih 2 sampai 3: (1) What is the difference between a sensor and an actuator? (2) How does a microcontroller send data to a server? (3) What would you check if a sensor gives no reading? Lalu beri kesempatan CaAs bertanya balik.",
        "In English: Q and A after the explanation, the examiner picks 2 or 3: (1) What is the difference between a sensor and an actuator? (2) How does a microcontroller send data to a server? (3) What would you check if a sensor gives no reading? Then let the CaAs ask back.",
    ],
    [
        "khusus",
        3,
        "komitmen",
        "wajib",
        "Tidak ikut atau telat First Meet: kenapa",
        "Missing or arriving late to First Meet: why",
        "Kartu ini hanya muncul bila CaAs tidak ikut atau telat First Meet.",
        "This card only shows if the CaAs missed or was late to First Meet.",
        "fm",
    ],
    [
        "khusus",
        3,
        "komitmen",
        "wajib",
        "Mendaftar lab lain: mana yang diutamakan",
        "Applying to another lab: which comes first",
        "Hanya untuk CaAs yang juga mendaftar lab lain.",
        "Only for CaAs who also applied to another lab.",
        "lab",
    ],
    [
        "khusus",
        1.5,
        "komitmen",
        "wajib",
        "Khusus angkatan 24, mata kuliah IoT: apakah absensi aman, dan nilainya juga?",
        "Angkatan 24, IoT course: is attendance safe, and the grade too?",
        "Wajib untuk CaAs angkatan 24 yang mengambil mata kuliah IoT. Cek risiko bentrok absensi dan nilai.",
        "Required for angkatan 24 CaAs taking the IoT course. Check the risk of an attendance or grade clash.",
        "a24",
    ],
    [
        "khusus",
        1,
        "komitmen",
        "wajib",
        "Khusus Elektro, praktikum IoT: apakah absensi aman?",
        "Elektro, IoT practicum: is attendance safe?",
        "Wajib untuk CaAs Elektro yang mengambil praktikum IoT. Cek risiko bentrok absensi.",
        "Required for Elektro CaAs taking the IoT practicum. Check the risk of an attendance clash.",
        "te",
    ],
    ["tutup", 1.5, "komitmen", "penting", "Alasan agar kami yakin menerima kamu", "Why we should accept you"],
    ["tutup", 2, "komitmen", "penting", "Nazar bila diterima", "Vow if accepted"],
    [
        "tutup",
        1.5,
        "konsisten",
        "wajib",
        "Pengecekan berkas (tanya alasannya bila ada yang kurang)",
        "File check (ask why if something is missing)",
    ],
];

const WAW_QUESTIONS: IvQuestion[] = QS.map(([g, m, p, prio, id, en, hid, hen, only], i) => ({
    id: `q${i + 1}`,
    g,
    m,
    p,
    prio,
    t: b(id, en),
    h: hid ? b(hid, hen ?? hid) : null,
    only: only ?? null,
    ...(en.startsWith("Tell the real scores") ? { reveal: true } : {}),
}));

/** The red notes and plus points of the workbook's Catatan Khusus sheet, and the counts that name a label. */
const WAW_TAGS: IvTags = {
    red: [
        { key: "jujur", label: b("Tidak jujur", "Not honest") },
        {
            key: "hilang",
            label: b("Hilang-hilangan atau sulit dihubungi", "Goes missing or is hard to reach"),
        },
        { key: "fm", label: b("Telat atau tidak ikut First Meet", "Late to or missed First Meet") },
        { key: "bentrok", label: b("Jadwal bentrok atau terlalu sibuk", "Schedule clash or too busy") },
        { key: "cv", label: b("Jawaban tidak cocok dengan CV", "Answers don't match the CV") },
        {
            key: "sikap",
            label: b("Sikap atau komunikasi bermasalah", "Attitude or communication problem"),
        },
    ],
    plus: [
        { key: "skill", label: b("Portofolio atau skill kuat", "Strong portfolio or skills") },
        { key: "proyek", label: b("Pernah proyek atau riset", "Has done a project or research") },
        { key: "leader", label: b("Leadership kuat", "Strong leadership") },
        { key: "inggris", label: b("Bahasa Inggris bagus", "Good English") },
        {
            key: "sikapbaik",
            label: b("Sikap dan komunikasi sangat baik", "Excellent attitude and communication"),
        },
        { key: "antusias", label: b("Antusias, rasa ingin tahu tinggi", "Enthusiastic, very curious") },
    ],
    many: 3,
    jago: 3,
};

export const WAW_LISTS = {
    siap: [
        b(
            "Datang 15 menit sebelum mulai, briefing 30 menit sebelumnya",
            "Arrive 15 minutes early, briefing 30 minutes before",
        ),
        b(
            "Buka berkas CaAs: form, foto, surat lamaran, CV, KHS, tes tulis",
            "Open the CaAs's files: form, photo, letter, CV, grades, written test",
        ),
        b("Baca CV-nya lebih dulu", "Read their CV first"),
        b("Bawa laptop untuk mencatat semua jawaban", "Bring a laptop to note every answer"),
        b("Siapkan perekam suara (wajib)", "Get the voice recorder ready (required)"),
    ],
    tugasLuar: [
        b("Pastikan semua asisten siap 30 menit sebelum mulai", "Make sure every assistant is ready 30 minutes before"),
        b("Presensi asisten dan CaAs sebelum masuk bilik", "Take attendance of assistants and CaAs before they enter"),
        b("Pimpin briefing singkat dan pastikan ruangan siap", "Lead a short briefing and make sure the room is ready"),
        b("Jadi kontak ke PJ Wawancara", "Be the link to PJ Wawancara"),
    ],
    tugasDalam: [
        b("Ikut briefing 30 menit sebelum mulai", "Join the briefing 30 minutes before"),
        b("Jaga dan awasi wawancara, dokumentasikan", "Watch the interviews and document them"),
        b(
            "Siap menggantikan pewawancara yang mendadak tidak hadir",
            "Ready to stand in for an interviewer who suddenly cannot come",
        ),
    ],
    baChips: [
        b("Tidak membawa nametag", "No name tag"),
        b("Terlambat dalam toleransi", "Late, within the grace period"),
        b("Rekaman suara tidak ada, catatan sudah lengkap", "No recording, notes are complete"),
        b("Berkas ada yang kurang, sudah ditanyakan", "A file was missing, asked about it"),
    ],
    video: 60,
} satisfies Pick<IvTemplate, (typeof IV_LISTS)[number] | "video">;

export const NO_LISTS = { siap: [], tugasLuar: [], tugasDalam: [], baChips: [], video: null };

export const IV_DEFAULT: Record<IvStage, IvTemplate> = {
    wawancara: {
        mode: "booth",
        params: WAW_PARAMS,
        levels: LEVELS_DEFAULT,
        cut: [52, 38],
        wide: 20,
        groups: GROUPS,
        questions: WAW_QUESTIONS,
        per: 2,
        pjOut: 1,
        pjIn: 2,
        minutes: 90,
        maxMinutes: 120,
        gap: 0,
        late: 10,
        excuse: 30,
        makeupDays: 1,
        makeupHour: 12,
        hideLevels: true,
        floor: "zero",
        flag: { keys: ["attitude", "komitmen"], max: 2 },
        tags: WAW_TAGS,
        ...WAW_LISTS,
        rev: 2,
    },
    mengajar: MENGAJAR,
    // Presentasi: a table of two examiners sits every turn of its team (20 minutes: 5 present, 15 demo and Q&A; 22 with overtime); no Susulan, the Ketua decides in the Cutting.
    tubes: {
        mode: "panel",
        params: TUBES_PARAMS,
        levels: LEVELS_DEFAULT,
        cut: [55, 40],
        wide: 20,
        groups: [],
        questions: [],
        per: 2,
        pjOut: 0,
        pjIn: 1,
        minutes: 20,
        maxMinutes: 22,
        gap: 0,
        late: 10,
        excuse: 30,
        makeupDays: 0,
        makeupHour: 12,
        hideLevels: true,
        floor: "min",
        flag: null,
        tags: null,
        ...NO_LISTS,
        rev: 1,
    },
};
