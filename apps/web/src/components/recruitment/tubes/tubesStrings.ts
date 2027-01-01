/**
 * Tubes (R5) words, Indonesian and English. One dict for the CaAs's
 * cards and one for the Panitia's tab. Plain everyday copy; tech words stay
 * English (zip, link, upload).
 */
import { dict } from "../../../lib/app";
import type { TubesGalat } from "../../../lib/recruitment/tubes-api";

type Err = Partial<
    Record<
        | TubesGalat
        | "offline"
        | "lain"
        | "tanpa_hak"
        | "data_salah"
        | "sudah_ada"
        | "sudah_diurutkan"
        | "sudah_diganti"
        | "tidak_ditemukan",
        string
    >
>;

interface TubesWords {
    err: Err;
    /** The Techmeet rundown, shown to the CaAs and to Panitia (the step lengths are in tubes.ts) */
    run: { title: string; overtime: string; steps: { t: string; n: string }[] };
    caas: {
        title: string;
        lede: string;
        step: { team: string; topic: string; submit: string; turn: string };
        you: string;
        cancel: string;
        close: string;
        // topic
        topicSoon: (when: string) => string;
        topicWait: string;
        // submit
        submitTitle: string;
        submitNotYet: (when: string) => string;
        closesIn: string;
        closedLate: string;
        overridden: (until: string) => string;
        overrideNote: string;
        partNeeded: string;
        partOptional: string;
        sendFile: string;
        replace: string;
        remove: string;
        open: string;
        limit: (ext: string, mb: number) => string;
        pickFile: string;
        uploading: (p: number) => string;
        sentOk: string;
        removedOk: string;
        asLink: string;
        asFile: string;
        linkLabel: string;
        linkHint: string;
        linkSave: string;
        status: { none: string; partial: string; complete: string; late: string; over: string };
        by: (n: string) => string;
        // turn
        turnTitle: string;
        turnNone: string;
        turnBody: (table: string, at: string) => string;
        next: {
            team: string;
            topic: string;
            submit: string;
            turn: string;
            done: string;
        };
        loading: string;
        waitTitle: string;
        waitBody: string;
        memberCount: (n: number) => string;
        mentor: (m: string) => string;
        rules: {
            title: string;
            iotTitle: string;
            iot: string[];
            slidesTitle: string;
            slides: string[];
            format: string;
        };
    };
    panel: {
        title: string;
        sections: { topik: string; tim: string; kumpul: string; presentasi: string };
        sub: { order: string; mine: string; nilai: string; template: string };
        locked: string;
        open: string;
        teamMin: string;
        teamMax: string;
        drawDone: string;
        spin: string;
        spinning: string;
        drawn: (n: number, total: number) => string;
        // teams and evenings
        teams: string;
        makeTeams: string;
        makeTeamsBody: (n: number, min: number, max: number) => string;
        makeLeader: string;
        disband: string;
        mentorSet: string;
        mentorNone: string;
        size: (n: number) => string;
        tooMany: string;
        noTeamYet: string;
        // submissions
        kumpul: string;
        parts: string;
        status: { none: string; partial: string; complete: string; late: string; over: string };
        view: string;
        closeAt: (when: string) => string;
        openFile: string;
        override: string;
        overrideNote: string;
        overrideUntil: string;
        overrideBy: (by: string) => string;
        noFiles: string;
        // presentasi
        order: string;
        tables: string;
        deal: string;
        table: (n: string) => string;
        turn: (n: number) => string;
        up: string;
        down: string;
        unplaced: (n: number) => string;
        place: string;
        examiners: string;
        save: string;
        cancel: string;
        close: string;
        done: string;
    };
}

const ID: TubesWords = {
    run: {
        title: "Susunan Techmeet",
        overtime: "Jika molor",
        steps: [
            { t: "Open Gate", n: "Peserta dan asisten masuk ruangan dan registrasi kehadiran." },
            { t: "Pembukaan", n: "Sambutan MC dan pengenalan singkat agenda Techmeet Tubes." },
            {
                t: "Penjelasan Aturan dan Pengerjaan Tubes",
                n: "Tata tertib, etika, mekanisme Techmeet, ketentuan Tubes, alur pengerjaan, milestone, kriteria penilaian, dan tanya jawab.",
            },
            {
                t: "Pembagian Kelompok, Mentor, dan Judul",
                n: "Pengumuman kelompok dan mentor, penentuan ketua, pemilihan judul atau topik.",
            },
            {
                t: "Diskusi Pengerjaan Tubes",
                n: "Diskusi kelompok bersama mentor: konsep dan pembagian tugas awal.",
            },
            {
                t: "Presentasi Hasil Diskusi",
                n: "Pemaparan singkat hasil diskusi tentang topik atau judul, dengan umpan balik mentor.",
            },
            { t: "Penutup", n: "Kesimpulan, pengingat jadwal berikutnya, doa, dan foto bersama." },
        ],
    },
    err: {
        bukan_tahap: "Kamu belum sampai tahap Tubes.",
        sudah_punya_tim: "Orang ini sudah punya tim.",
        belum_punya_tim: "Grupmu belum ditetapkan oleh asisten.",
        bukan_pemimpin: "Cuma pemimpin tim yang bisa.",
        penuh: "Sudah penuh.",
        belum_buka: "Belum dibuka. Pengumpulan mulai di hari pertama pengerjaan.",
        tutup: "Pengumpulan sudah ditutup.",
        bagian_salah: "Bagian ini tidak ada.",
        ekstensi: "Jenis file ini tidak diterima untuk bagian ini.",
        terlalu_besar: "File terlalu besar.",
        kosong: "File kosong.",
        link_salah: "Link harus diawali https:// dan tanpa spasi.",
        sudah_diganti: "Temanmu baru saja mengubah file ini. Lihat lagi sebelum menghapusnya.",
        berkas_hilang: "File belum sampai di server. Coba kirim lagi.",
        berkas_beda: "File yang sampai tidak sama. Coba kirim lagi.",
        belum_diatur: "Penyimpanan file belum diatur. Hubungi Panitia.",
        tidak_ada: "Tidak ditemukan.",
        offline: "Tidak tersambung. Coba lagi.",
        lain: "Gagal. Coba lagi.",
        tanpa_hak: "Kamu belum bisa melakukan ini.",
        data_salah: "Isiannya belum benar.",
        sudah_ada: "Sudah ada.",
        sudah_diurutkan: "Tim ini sudah punya giliran presentasi.",
        tidak_ditemukan: "Tidak ditemukan.",
    },
    caas: {
        title: "Tubes",
        lede: "Kerjakan satu proyek bersama grupmu, kumpulkan dalam lima hari, lalu presentasikan.",
        step: { team: "Grup", topic: "Topik", submit: "Pengumpulan", turn: "Presentasi" },
        you: "Kamu",
        cancel: "Batal",
        close: "Tutup",
        topicSoon: (w) => `Topik dibagikan lewat roulette saat Techmeet, ${w}.`,
        topicWait: "Roulette belum sampai ke grupmu. Topiknya muncul di sini begitu keluar.",
        submitTitle: "Pengumpulan",
        submitNotYet: (w) => `Pengumpulan dibuka di hari pertama pengerjaan, ${w}.`,
        closesIn: "Ditutup di akhir hari kelima pengerjaan",
        closedLate: "Pengumpulan sudah ditutup. Yang telat tidak diterima, kecuali Ketua mengizinkan.",
        overridden: (u) => `Ketua mengizinkan tim ini mengirim${u ? ` sampai ${u}` : ""}.`,
        overrideNote: "Catatan Ketua",
        partNeeded: "Wajib",
        partOptional: "Boleh dikosongkan",
        sendFile: "Kirim",
        replace: "Ganti",
        remove: "Hapus",
        open: "Buka",
        limit: (e, mb) => `${e}, paling besar ${mb} MB`,
        pickFile: "Pilih file",
        uploading: (p) => `Mengirim ${p}%`,
        sentOk: "Terkirim.",
        removedOk: "Dihapus.",
        asLink: "Pakai link",
        asFile: "Upload file",
        linkLabel: "Link video",
        linkHint: "https://... (YouTube, Drive, dan sejenisnya, pastikan bisa dibuka Panitia)",
        linkSave: "Simpan Link",
        status: {
            none: "Belum ada",
            partial: "Sebagian",
            complete: "Lengkap",
            late: "Telat, ditolak",
            over: "Izin Ketua",
        },
        by: (n) => `oleh ${n}`,
        turnTitle: "Presentasi",
        turnNone: "Giliran presentasi timmu belum diatur. Panitia akan membagikannya.",
        turnBody: (t, a) => `${t}, mulai sekitar ${a}`,
        next: {
            team: "Tunggu asisten menetapkan grupmu.",
            topic: "Tunggu roulette di Techmeet membagikan topik grupmu.",
            submit: "Kerjakan dan kumpulkan sebelum batas lima hari.",
            turn: "Siapkan presentasimu.",
            done: "Semua sudah beres. Tinggal presentasi.",
        },
        loading: "Memuat",
        waitTitle: "Menunggu grupmu ditetapkan",
        waitBody:
            "Asisten yang membagi grup Tubes, kamu tidak perlu memilih apa pun. Begitu grup ditetapkan, anggotanya muncul di sini.",
        memberCount: (n) => `${n} anggota`,
        mentor: (m) => `Mentor: ${m}`,
        rules: {
            title: "Ketentuan",
            iotTitle: "Internet of Things",
            iot: [
                "Membuat prototype berdasarkan solusi yang telah dirancang.",
                "Platform IoT lain tidak dibatasi, misalnya Firebase atau Antares.",
                "Protokol komunikasi lain tidak dibatasi, misalnya HTTP, MQTT, atau WiFi.",
                "Interface boleh berupa aplikasi mobile (Kodular, MIT App Inventor, Flutter, Kotlin, dan sebagainya) atau website.",
                "Dilarang memakai Blynk dan Thingsboard sebagai interface.",
                "Penggunaan AI boleh untuk membantu pekerjaan, tetapi CaAs harus bisa mempertanggungjawabkan hasilnya.",
            ],
            slidesTitle: "Isi Slide PPT",
            slides: [
                "Penjelasan sistem IoT dan SOI yang telah dibuat",
                "Penjelasan komponen yang digunakan untuk setiap sistem",
                "Blok diagram IoT",
                "Flowchart IoT",
                "Wiring komponen IoT",
            ],
            format: "Presentasi 5 menit, lalu demo alat dan tanya jawab 15 menit.",
        },
    },
    panel: {
        title: "Tubes",
        sections: {
            topik: "Topik dan Brief",
            tim: "Grup",
            kumpul: "Pengumpulan",
            presentasi: "Presentasi",
        },
        sub: { order: "Urutan", mine: "Mejaku", nilai: "Penilaian", template: "Rubrik" },
        locked: "Dikunci",
        open: "Terbuka",
        teamMin: "Minimal",
        teamMax: "Paling banyak",
        drawDone: "Semua grup sudah diundi",
        spin: "Putar",
        spinning: "Berputar",
        drawn: (n, t) => `${n} dari ${t} grup sudah diundi`,
        teams: "Tim",
        makeTeams: "Bagi Otomatis",
        makeTeamsBody: (n, min, max) =>
            `${n} CaAs yang belum punya tim dikelompokkan acak menjadi tim ${min} sampai ${max} orang.`,
        makeLeader: "Jadikan Pemimpin",
        disband: "Bubarkan",
        mentorSet: "Atur Mentor",
        mentorNone: "Belum ada mentor",
        size: (n) => `${n} orang`,
        tooMany: "Melebihi batas",
        noTeamYet: "Belum ada tim.",
        kumpul: "Pengumpulan",
        parts: "Bagian pengumpulan",
        status: {
            none: "Belum ada",
            partial: "Sebagian",
            complete: "Lengkap",
            late: "Telat, ditolak",
            over: "Izin Ketua",
        },
        view: "Lihat",
        closeAt: (w) => `Ditutup ${w}`,
        openFile: "Download",
        override: "Izinkan Kirim Telat",
        overrideNote: "Alasan",
        overrideUntil: "Boleh sampai",
        overrideBy: (b) => `Izin dari ${b}`,
        noFiles: "Belum ada yang dikirim.",
        order: "Urutan Presentasi",
        tables: "Meja",
        deal: "Bagi Urutan",
        table: (n) => n,
        turn: (n) => `Giliran ${n}`,
        up: "Naikkan",
        down: "Turunkan",
        unplaced: (n) => `${n} tim belum punya meja`,
        place: "Taruh di meja",
        examiners: "Penguji meja",
        save: "Simpan",
        cancel: "Batal",
        close: "Tutup",
        done: "Selesai",
    },
};

const EN: TubesWords = {
    run: {
        title: "Techmeet Rundown",
        overtime: "If it runs over",
        steps: [
            { t: "Open Gate", n: "Participants and assistants enter and register their attendance." },
            { t: "Opening", n: "The MC's welcome and a short intro to the Techmeet agenda." },
            {
                t: "Tubes Rules and How to Work on It",
                n: "House rules, etiquette, how the Techmeet runs, the Tubes rules, workflow, milestones, grading criteria and Q&A.",
            },
            {
                t: "Groups, Mentors and Titles",
                n: "Groups and mentors announced, group leaders chosen, titles or topics picked.",
            },
            {
                t: "Tubes Discussion",
                n: "Each group talks with its mentor: the concept and the first split of tasks.",
            },
            {
                t: "Presenting the Discussion",
                n: "A short talk on the chosen topic or title, with feedback from the mentor.",
            },
            { t: "Closing", n: "Summary, reminder of the next dates, prayer and a group photo." },
        ],
    },
    err: {
        bukan_tahap: "You have not reached the Tubes stage.",
        sudah_punya_tim: "That person already has a team.",
        belum_punya_tim: "The assistants have not set your group yet.",
        bukan_pemimpin: "Only the team leader can do this.",
        penuh: "It is full.",
        belum_buka: "Not open yet. Submissions start on the first day of the Pengerjaan.",
        tutup: "The submission is closed.",
        bagian_salah: "There is no such part.",
        ekstensi: "This kind of file is not accepted for this part.",
        terlalu_besar: "The file is too big.",
        kosong: "The file is empty.",
        link_salah: "A link must start with https:// and have no spaces.",
        sudah_diganti: "A teammate just changed this file. Look again before you delete it.",
        berkas_hilang: "The file did not reach the server. Send it again.",
        berkas_beda: "The file that arrived is not the same. Send it again.",
        belum_diatur: "File storage is not set up. Ask Panitia.",
        tidak_ada: "Not found.",
        offline: "No connection. Try again.",
        lain: "Failed. Try again.",
        tanpa_hak: "You can't do this.",
        data_salah: "Something in the form is not right.",
        sudah_ada: "It already exists.",
        sudah_diurutkan: "This team already has a presentation turn.",
        tidak_ditemukan: "Not found.",
    },
    caas: {
        title: "Tubes",
        lede: "Do one project with your group, hand it in within five days, then present it.",
        step: { team: "Group", topic: "Topic", submit: "Submission", turn: "Presentation" },
        you: "You",
        cancel: "Cancel",
        close: "Close",
        topicSoon: (w) => `Topics are handed out by roulette at the Techmeet, ${w}.`,
        topicWait: "The roulette has not reached your group yet. The topic shows up here once it does.",
        submitTitle: "Submission",
        submitNotYet: (w) => `Submissions open on the first day of the Pengerjaan, ${w}.`,
        closesIn: "Closes at the end of the fifth day",
        closedLate: "The submission is closed. Late files are refused unless the Ketua allows it.",
        overridden: (u) => `The Ketua lets this team send${u ? ` until ${u}` : ""}.`,
        overrideNote: "The Ketua's note",
        partNeeded: "Required",
        partOptional: "May stay empty",
        sendFile: "Send",
        replace: "Replace",
        remove: "Remove",
        open: "Open",
        limit: (e, mb) => `${e}, up to ${mb} MB`,
        pickFile: "Pick a file",
        uploading: (p) => `Sending ${p}%`,
        sentOk: "Sent.",
        removedOk: "Removed.",
        asLink: "Use a link",
        asFile: "Upload a file",
        linkLabel: "Video link",
        linkHint: "https://... (YouTube, Drive and so on; make sure Panitia can open it)",
        linkSave: "Save Link",
        status: {
            none: "Nothing yet",
            partial: "Partial",
            complete: "Complete",
            late: "Late, refused",
            over: "Ketua's OK",
        },
        by: (n) => `by ${n}`,
        turnTitle: "Presentation",
        turnNone: "Your team's presentation turn is not set yet. Panitia will hand them out.",
        turnBody: (t, a) => `${t}, starting around ${a}`,
        next: {
            team: "Wait for the assistants to set your group.",
            topic: "Wait for the Techmeet roulette to hand out your group's topic.",
            submit: "Work on it and hand it in before the five-day limit.",
            turn: "Get your presentation ready.",
            done: "All set. Only the presentation is left.",
        },
        loading: "Loading",
        waitTitle: "Waiting for your group to be set",
        waitBody:
            "The assistants form the Tubes groups, so you pick nothing. Once the groups are final, your members show up here.",
        memberCount: (n) => `${n} ${n === 1 ? "member" : "members"}`,
        mentor: (m) => `Mentor: ${m}`,
        rules: {
            title: "Rules",
            iotTitle: "Internet of Things",
            iot: [
                "Build a prototype based on the solution you designed.",
                "Other IoT platforms are allowed, such as Firebase or Antares.",
                "Other communication protocols are allowed, such as HTTP, MQTT or WiFi.",
                "The interface can be a mobile app (Kodular, MIT App Inventor, Flutter, Kotlin and so on) or a website.",
                "Blynk and Thingsboard are not allowed as the interface.",
                "You may use AI to help, but you must be able to answer for the result.",
            ],
            slidesTitle: "What the slides cover",
            slides: [
                "The IoT system you built and its SOI",
                "The components used in each system",
                "The IoT block diagram",
                "The IoT flowchart",
                "The IoT component wiring",
            ],
            format: "5 minutes of presentation, then 15 minutes of device demo and Q&A.",
        },
    },
    panel: {
        title: "Tubes",
        sections: {
            topik: "Topics and Brief",
            tim: "Groups",
            kumpul: "Submissions",
            presentasi: "Presentation",
        },
        sub: { order: "Order", mine: "My Table", nilai: "Scoring", template: "Rubric" },
        locked: "Locked",
        open: "Open",
        teamMin: "At least",
        teamMax: "At most",
        drawDone: "Every group has been drawn",
        spin: "Spin",
        spinning: "Spinning",
        drawn: (n, t) => `${n} of ${t} groups drawn`,
        teams: "Teams",
        makeTeams: "Group Automatically",
        makeTeamsBody: (n, min, max) =>
            `The ${n} CaAs with no team are grouped at random into teams of ${min} to ${max}.`,
        makeLeader: "Make Leader",
        disband: "Disband",
        mentorSet: "Set Mentor",
        mentorNone: "No mentor yet",
        size: (n) => `${n} people`,
        tooMany: "Over the limit",
        noTeamYet: "No teams yet.",
        kumpul: "Submissions",
        parts: "Parts of the submission",
        status: {
            none: "Nothing yet",
            partial: "Partial",
            complete: "Complete",
            late: "Late, refused",
            over: "Ketua's OK",
        },
        view: "View",
        closeAt: (w) => `Closes ${w}`,
        openFile: "Download",
        override: "Allow Late Submission",
        overrideNote: "Reason",
        overrideUntil: "Allowed until",
        overrideBy: (b) => `Allowed by ${b}`,
        noFiles: "Nothing sent yet.",
        order: "Presentation Order",
        tables: "Tables",
        deal: "Deal the Order",
        table: (n) => n,
        turn: (n) => `Turn ${n}`,
        up: "Move up",
        down: "Move down",
        unplaced: (n) => `${n} teams have no table`,
        place: "Put on a table",
        examiners: "Table examiners",
        save: "Save",
        cancel: "Cancel",
        close: "Close",
        done: "Done",
    },
};

export const TUBES = dict({ id: ID, en: EN });
