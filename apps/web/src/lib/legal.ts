/**
 * The privacy notice and terms of use, in the three site languages. Plain
 * words, one idea per paragraph; the view renders sections in order.
 */
import type { Lang } from "./language.js";
import { BACKUP_DAYS, LAB_CONTACT, RETENTION_MONTHS } from "./contact.js";
import { ACCEPT_DEFAULT } from "./recruitment/settings.js";

type LegalSection = { title: string; body: string[]; list?: string[] };
type LegalDoc = { title: string; lede: string; since: string; sections: LegalSection[] };

// ---------- Shared Facts ----------

/** Months that recruitment data is kept. The setting may be shorter; Panitia is warned before a longer one (Tutup.tsx). */
const REC_MONTHS = ACCEPT_DEFAULT.keep;

const SINCE: Record<"privacy" | "terms", Record<Lang, string>> = {
    privacy: {
        id: "Berlaku sejak Selasa, 29 Desember 2026.",
        en: "In effect since Tuesday, 29 December 2026.",
    },
    terms: {
        id: "Berlaku sejak Sabtu, 10 Oktober 2026.",
        en: "In effect since Saturday, 10 October 2026.",
    },
};

function reach(lang: Lang): string {
    const mail = LAB_CONTACT.email;
    const insta = LAB_CONTACT.instagram;
    const extra = [mail, insta && `Instagram @${insta}`].filter(Boolean).join(", ");
    if (lang === "en")
        return `Tell the Assistant Coordinator at the Assistant Room, P303, Building P (Deli), or any assistant during your session${extra ? `, or write to ${extra}` : ""}.`;
    return `Sampaikan ke Koordinator Asisten di Ruang Asisten P303, Gedung P (Deli), atau ke asisten mana pun saat sesimu${extra ? `, atau lewat ${extra}` : ""}.`;
}

// ---------- Shared Facts ----------

// ---------- Privacy Notice ----------

export function privacy(lang: Lang): LegalDoc {
    if (lang === "en")
        return {
            title: "Privacy Notice",
            lede: "This site runs the IRIS Laboratory IoT practicum. This page explains what we keep, why, who can see it, how long it stays, and how to ask for a copy or a deletion. We follow Indonesia's Personal Data Protection Law (Law No. 27 of 2022).",
            since: SINCE.privacy.en,
            sections: [
                {
                    title: "Who Runs It",
                    body: [
                        "IRIS Laboratory, ASIC Division, Electrical Engineering, School of Electrical Engineering, Telkom University, Practicum Room P313 and Assistant Room P303, Building P (Deli). The Assistant Coordinator answers for the practicum data.",
                    ],
                },
                {
                    title: "What We Keep",
                    body: ["Only what the practicum needs:"],
                    list: [
                        "Who you are: NIM, name, class and group, taken from SeeLabs and the lab schedule.",
                        "Attendance: when you signed in to a session, the session code used, and the IP address of each sign in attempt. The attempts stop code guessing and are the proof that you attended.",
                        "Your work: blank answers and how many tries they took, hint requests, data captured from your board, and your preparation checklist.",
                        "Scores and the assistant's notes on your group.",
                        "Your prelab assignment (TP): the PDF you upload, when you uploaded it, every earlier version, and its scores per question. IRIS keeps the files in Cloudflare R2 storage and opens them only for you and the assistants.",
                        "Feedback: stored with your NIM so each session gets one feedback per person. Assistants see it without your name or NIM.",
                        "For assistants: name, NIM, assistant code, teaching slots, SeeLabs user name and pay records. A SeeLabs password is kept only when an assistant connects the SeeLabs robot, sealed so that only the robot's PC can open it. When an assistant uses SeeLabs through the lab, IRIS records who and from when to when, never the password or what they did there.",
                        "If you apply to be an assistant: your recruitment account, the documents you upload, your test answers, your interview recordings and the committee's scores. Only the recruitment committee and the assistants it gives access use them.",
                    ],
                },
                {
                    title: "Why",
                    body: [
                        "To run sessions, score your work, count attendance, pay assistants and improve the modules. Nothing is sold or used for advertising.",
                    ],
                },
                {
                    title: "Who Sees It",
                    body: [
                        "You see your own records. Every assistant can open the scores and reports of a session, and lab admins see everything they need to run the semester. Assistants enter your final scores into Telkom University's SeeLabs.",
                    ],
                },
                {
                    title: "Cookies and Browser Storage",
                    body: [
                        "The site sets at most four cookies, all only to make it work: your sign in session, your language, your recruitment account if you apply to be an assistant, and the recruitment practice mode for assistants. Your display choices (theme, detail, clock) stay in your browser's local storage. There are no advertising cookies, no trackers and no third party analytics, so there is no cookie banner.",
                    ],
                },
                {
                    title: "Services We Use",
                    body: [
                        "The site and its database run on the lab's own PC Server. Cloudflare connects that PC to the internet, carries the live console, and stores the TP files, the recruitment files and the encrypted nightly backups. Pages that show a presentation or a circuit simulation embed Canva, Wokwi or Tinkercad, which may set their own cookies when you open them.",
                    ],
                },
                {
                    title: "How Long",
                    body: [
                        `Practicum records are kept for one semester, ${RETENTION_MONTHS} months. Odd semesters run August to January and even ones February to July. On the first day of each new semester, the practicum records of the previous one are deleted automatically: sessions, attendance, sign in records, answers, captures, scores, TP files, feedback, pay records, written reports, the schedule and the logs. A lab admin may delete a finished semester earlier.`,
                        "Assistant accounts and connected SeeLabs accounts are not tied to a semester. They stay until the lab deletes them, and you can ask for that at any time.",
                        `Recruitment data (your account, documents, answers, recordings and scores) is kept for up to ${REC_MONTHS} months after that recruitment closes, then the committee deletes it. You can ask for yours to be deleted sooner. If you were accepted, your assistant account stays.`,
                        `The nightly backups, on the lab's PC and encrypted in Cloudflare, keep a copy for at most ${BACKUP_DAYS} more days, then they expire on their own. Scores already entered into SeeLabs follow Telkom University's own rules.`,
                    ],
                },
                {
                    title: "Your Rights",
                    body: [
                        "You can ask for a copy of your data, ask us to correct it, ask us to delete it (except what must stay to keep a score valid), and withdraw consent for anything optional.",
                        `${reach("en")} We answer within 3 × 24 hours of your request, as the Personal Data Protection Law requires.`,
                    ],
                },
                {
                    title: "Changes",
                    body: [
                        "When this notice changes, the date at the top changes too, and a real change is announced in the practicum.",
                    ],
                },
            ],
        };

    return {
        title: "Kebijakan Privasi",
        lede: "Situs ini dipakai untuk praktikum IoT Laboratorium IRIS. Halaman ini menjelaskan data apa yang kami simpan, untuk apa, siapa yang bisa melihatnya, berapa lama disimpan, dan cara meminta salinan atau penghapusan. Kami mengikuti Undang Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi.",
        since: SINCE.privacy.id,
        sections: [
            {
                title: "Siapa Pengelolanya",
                body: [
                    "Laboratorium IRIS, Divisi ASIC, S1 Teknik Elektro, Fakultas Teknik Elektro, Telkom University, Ruang Praktikum P313 dan Ruang Asisten P303, Gedung P (Deli). Koordinator Asisten bertanggung jawab atas data praktikum.",
                ],
            },
            {
                title: "Data yang Kami Simpan",
                body: ["Hanya yang dibutuhkan praktikum:"],
                list: [
                    "Identitas: NIM, nama, kelas dan kelompok, diambil dari SeeLabs dan jadwal lab.",
                    "Kehadiran: waktu kamu masuk ke sesi, kode sesi yang dipakai, dan alamat IP tiap percobaan masuk. Catatan ini mencegah tebak kode dan menjadi bukti kehadiranmu.",
                    "Pekerjaanmu: jawaban blank kode beserta jumlah percobaannya, permintaan petunjuk, data tangkapan dari papanmu, dan daftar persiapan.",
                    "Nilai dan catatan asisten untuk kelompokmu.",
                    "Tugas Pendahuluan (TP): PDF yang kamu unggah, kapan kamu mengunggahnya, setiap versi sebelumnya, dan nilai tiap soalnya. IRIS menyimpan berkasnya di penyimpanan Cloudflare R2 dan hanya membukanya untukmu dan asisten.",
                    "Umpan balik: disimpan bersama NIM supaya satu orang hanya memberi satu umpan balik per sesi. Asisten melihatnya tanpa nama dan NIM.",
                    "Untuk asisten: nama, NIM, kode asisten, slot mengajar, nama akun SeeLabs dan catatan honor. Kata sandi SeeLabs hanya tersimpan kalau asisten menyambungkan robot SeeLabs, dalam bentuk terkunci yang cuma bisa dibuka PC robotnya. Kalau asisten memakai SeeLabs lewat lab, IRIS mencatat siapa dan dari kapan sampai kapan, bukan kata sandi atau yang dilakukan di sana.",
                    "Kalau kamu mendaftar jadi asisten: akun rekrutmenmu, berkas yang kamu unggah, jawaban tesmu, rekaman wawancaramu dan nilai dari Panitia. Hanya dipakai Panitia rekrutmen dan asisten yang diberi akses.",
                ],
            },
            {
                title: "Untuk Apa",
                body: [
                    "Untuk menjalankan sesi, menilai pekerjaanmu, menghitung kehadiran, membayar asisten dan memperbaiki modul. Data tidak dijual dan tidak dipakai untuk iklan.",
                ],
            },
            {
                title: "Siapa yang Bisa Melihat",
                body: [
                    "Kamu melihat catatanmu sendiri. Semua asisten bisa membuka nilai dan laporan sesi, dan admin lab melihat yang dibutuhkan untuk menjalankan semester. Asisten memasukkan nilai akhirmu ke SeeLabs Telkom University.",
                ],
            },
            {
                title: "Cookie dan Penyimpanan di Peramban",
                body: [
                    "Situs ini memakai paling banyak empat cookie, semuanya hanya supaya situs berjalan: sesi masukmu, bahasamu, akun rekrutmenmu kalau kamu mendaftar jadi asisten, dan mode latihan rekrutmen untuk asisten. Pilihan tampilan (tema, detail latar, jam) disimpan di penyimpanan lokal peramban. Tidak ada cookie iklan, pelacak atau analitik pihak ketiga, jadi tidak ada spanduk cookie.",
                ],
            },
            {
                title: "Layanan yang Kami Pakai",
                body: [
                    "Situs dan basis datanya berjalan di PC Server lab sendiri. Cloudflare menghubungkan PC itu ke internet, meneruskan konsol langsung, dan menyimpan berkas TP, berkas rekrutmen serta cadangan malam yang terenkripsi. Halaman yang menampilkan presentasi atau simulasi rangkaian memuat Canva, Wokwi atau Tinkercad, yang bisa memasang cookie sendiri saat kamu membukanya.",
                ],
            },
            {
                title: "Berapa Lama Disimpan",
                body: [
                    `Catatan praktikum disimpan satu semester, yaitu ${RETENTION_MONTHS} bulan. Semester ganjil berjalan Agustus sampai Januari dan semester genap Februari sampai Juli. Pada hari pertama semester baru, catatan praktikum semester sebelumnya terhapus otomatis: sesi, kehadiran, catatan masuk, jawaban, data tangkapan, nilai, berkas TP, umpan balik, catatan honor, laporan tertulis, jadwal dan log. Admin lab boleh menghapus semester yang sudah selesai lebih awal.`,
                    "Akun asisten dan akun SeeLabs yang tersambung tidak ikut semester. Semuanya tersimpan sampai lab menghapusnya, dan kamu boleh memintanya kapan saja.",
                    `Data rekrutmen (akun, berkas, jawaban, rekaman dan nilaimu) disimpan paling lama ${REC_MONTHS} bulan sesudah rekrutmennya ditutup, lalu Panitia menghapusnya. Kamu boleh meminta datamu dihapus lebih awal. Kalau kamu diterima, akun asistenmu tetap ada.`,
                    `Cadangan malam, di PC lab dan terenkripsi di Cloudflare, menyimpan salinan paling lama ${BACKUP_DAYS} hari lagi, lalu kedaluwarsa sendiri. Nilai yang sudah masuk SeeLabs mengikuti aturan Telkom University.`,
                ],
            },
            {
                title: "Hakmu",
                body: [
                    "Kamu boleh meminta salinan datamu, meminta perbaikan, meminta penghapusan (kecuali yang wajib disimpan supaya nilaimu tetap sah), dan menarik persetujuan untuk hal yang tidak wajib.",
                    `${reach("id")} Kami jawab paling lambat 3 × 24 jam sejak permintaanmu diterima, sesuai UU Pelindungan Data Pribadi.`,
                ],
            },
            {
                title: "Perubahan",
                body: [
                    "Kalau kebijakan ini berubah, tanggal di atas ikut berubah, dan perubahan penting diumumkan saat praktikum.",
                ],
            },
        ],
    };
}

// ---------- Privacy Notice ----------

// ---------- Terms of Use ----------

export function terms(lang: Lang): LegalDoc {
    if (lang === "en")
        return {
            title: "Terms of Use",
            lede: "These terms cover everyone who uses this site: practicum students, assistants and visitors reading the modules.",
            since: SINCE.terms.en,
            sections: [
                {
                    title: "What the Site Is For",
                    body: [
                        "This site runs the IRIS Laboratory IoT practicum at Telkom University: the modules, the session journal, live board data and scoring. The modules and the handbook are open to everyone; the journal is for students who attend the practicum.",
                    ],
                },
                {
                    title: "Your Account",
                    body: [
                        "Sign in only with your own NIM. Don't sign in as someone else and don't pass a session code to anyone who isn't in the room. Assistants keep their password to themselves.",
                    ],
                },
                {
                    title: "Academic Integrity",
                    body: [
                        "Blank answers and captured data must come from your own group's work. Copying answers, faking board data or signing in for an absent friend is reported to the Assistant Coordinator and handled under the lab's practicum rules in the handbook.",
                    ],
                },
                {
                    title: "Lab Equipment",
                    body: [
                        "Use the PC Server, the routers and the boards as the assistants direct. Report damage or a fault to the assistant on duty right away.",
                    ],
                },
                {
                    title: "For Assistants",
                    body: [
                        "Use students' data only for the practicum. Don't share scores, NIMs or feedback outside the lab team, and send scores through the steps the site provides.",
                    ],
                },
                {
                    title: "When Something Goes Wrong",
                    body: [
                        "If the site or a lab service stops during a session, follow the assistant's instructions. Each blank answer is saved when you check it; an assistant can extend the session or mark you present by hand.",
                    ],
                },
                {
                    title: "Content",
                    body: [
                        "The modules, journals, slides and schematics belong to IRIS Laboratory. Use them for learning; ask the lab before publishing them elsewhere. Typefaces and icons keep their own open licences, listed behind the version number at the bottom of the page.",
                    ],
                },
                { title: "Questions", body: [reach("en")] },
            ],
        };

    return {
        title: "Ketentuan Penggunaan",
        lede: "Ketentuan ini berlaku untuk semua yang memakai situs ini: praktikan, asisten, dan pengunjung yang membaca modul.",
        since: SINCE.terms.id,
        sections: [
            {
                title: "Situs Ini untuk Apa",
                body: [
                    "Situs ini menjalankan praktikum IoT Laboratorium IRIS, Telkom University: modul, jurnal sesi, data papan secara langsung dan penilaian. Modul dan handbook terbuka untuk semua; jurnal untuk praktikan yang mengikuti praktikum.",
                ],
            },
            {
                title: "Akunmu",
                body: [
                    "Masuk hanya dengan NIM milikmu sendiri. Jangan masuk sebagai orang lain dan jangan memberikan kode sesi ke orang yang tidak ada di ruangan. Asisten menjaga kata sandinya sendiri.",
                ],
            },
            {
                title: "Integritas Akademik",
                body: [
                    "Jawaban blank dan data tangkapan harus hasil kerja kelompokmu sendiri. Menyalin jawaban, memalsukan data papan, atau masuk untuk teman yang tidak hadir dilaporkan ke Koordinator Asisten dan ditangani menurut aturan praktikum lab di handbook.",
                ],
            },
            {
                title: "Perangkat Lab",
                body: [
                    "Pakai PC Server, router dan papan sesuai arahan asisten. Laporkan kerusakan atau gangguan ke asisten yang bertugas saat itu juga.",
                ],
            },
            {
                title: "Untuk Asisten",
                body: [
                    "Pakai data praktikan hanya untuk praktikum. Jangan menyebarkan nilai, NIM atau umpan balik di luar tim lab, dan kirim nilai lewat langkah yang disediakan situs.",
                ],
            },
            {
                title: "Kalau Ada Gangguan",
                body: [
                    "Kalau situs atau layanan lab berhenti saat sesi, ikuti arahan asisten. Jawabanmu tersimpan setiap kali dicek; asisten bisa memperpanjang sesi atau menandai hadir secara manual.",
                ],
            },
            {
                title: "Konten",
                body: [
                    "Modul, jurnal, slide dan skema milik Laboratorium IRIS. Silakan dipakai untuk belajar; minta izin lab sebelum menerbitkannya di tempat lain. Huruf dan ikon mengikuti lisensi terbukanya masing masing, tercantum di balik nomor versi di bagian bawah halaman.",
                ],
            },
            { title: "Pertanyaan", body: [reach("id")] },
        ],
    };
}

// ---------- Terms of Use ----------
