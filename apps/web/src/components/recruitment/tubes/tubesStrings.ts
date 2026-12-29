/**
 * Tubes (R5) words, Indonesian, English and Mandarin. One dict for the CaAs's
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

export interface TubesWords {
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
    topicNone: string;
    topicBrief: string;
    // submit
    submitTitle: string;
    submitBody: string;
    submitNotYet: (when: string) => string;
    closesIn: string;
    closedLate: string;
    overridden: (until: string) => string;
    overrideNote: string;
    partEmpty: string;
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
    teamSize: string;
    teamMin: string;
    teamMax: string;
    addTopic: string;
    editTopic: string;
    topicExample: string;
    topicExampleTag: string;
    topicTitle: string;
    topicBrief: string;
    topicCap: string;
    topicSave: string;
    topicDelete: string;
    topicTeams: (n: number, cap: number) => string;
    topicWho: string;
    topicNone: string;
    topicSet: string;
    drawScreen: string;
    drawTitle: string;
    drawLede: string;
    drawNext: string;
    drawNow: string;
    drawDone: string;
    spin: string;
    spinning: string;
    drawAll: string;
    drawRestart: string;
    drawn: (n: number, total: number) => string;
    noTopics: string;
    topicsHint: string;
    // teams and evenings
    teams: string;
    teamsOf: (n: number) => string;
    unteamed: (n: number) => string;
    sumIn: string;
    sumFree: string;
    sumNone: string;
    makeTeams: string;
    makeTeamsBody: (n: number, min: number, max: number) => string;
    lockTeams: string;
    unlockTeams: string;
    addMember: string;
    removeMember: string;
    makeLeader: string;
    disband: string;
    disbandAsk: string;
    newTeam: string;
    renameTeam: string;
    mentorSet: string;
    mentorNone: string;
    size: (n: number) => string;
    tooFew: string;
    tooMany: string;
    noTeamYet: string;
    // submissions
    kumpul: string;
    parts: string;
    partsEdit: string;
    partsHint: string;
    partLabel: string;
    partExt: string;
    partMb: string;
    partReq: string;
    partLink: string;
    partAdd: string;
    partCap: (mb: number) => string;
    allowedFiles: string;
    status: { none: string; partial: string; complete: string; late: string; over: string };
    view: string;
    closeAt: (when: string) => string;
    openFile: string;
    openLink: string;
    override: string;
    overrideTitle: string;
    overrideBody: string;
    overrideNote: string;
    overrideNoteHint: string;
    overrideUntil: string;
    overrideNone: string;
    overrideSave: string;
    overrideClear: string;
    overrideBy: (by: string) => string;
    overrideOnly: string;
    noFiles: string;
    // presentasi
    order: string;
    tables: string;
    tablesMake: string;
    tablesCount: string;
    tablesWarn: string;
    deal: string;
    dealAsk: string;
    table: (n: string) => string;
    turn: (n: number) => string;
    up: string;
    down: string;
    toTable: string;
    unplaced: (n: number) => string;
    place: string;
    emptyTable: string;
    examiners: string;
    examinersHint: string;
    rubricNote: string;
    noTables: string;
    save: string;
    cancel: string;
    close: string;
    done: string;
    lockInfo: string;
    lockedNow: string;
    groupSize: string;
    groupSizeAuto: string;
    drawGroup: string;
    drawTopicLabel: string;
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
    topicNone: "Belum ada topik untuk grupmu.",
    topicBrief: "Brief",
    submitTitle: "Pengumpulan",
    submitBody:
      "Satu pengumpulan untuk seluruh tim. Siapa saja di tim boleh mengirim atau mengganti.",
    submitNotYet: (w) => `Pengumpulan dibuka di hari pertama pengerjaan, ${w}.`,
    closesIn: "Ditutup di akhir hari kelima pengerjaan",
    closedLate: "Pengumpulan sudah ditutup. Yang telat tidak diterima, kecuali Ketua mengizinkan.",
    overridden: (u) => `Ketua mengizinkan tim ini mengirim${u ? ` sampai ${u}` : ""}.`,
    overrideNote: "Catatan Ketua",
    partEmpty: "Belum ada",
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
    teamSize: "Anggota per tim",
    teamMin: "Minimal",
    teamMax: "Paling banyak",
    addTopic: "Tambah Topik",
    editTopic: "Ubah Topik",
    topicExample: "Topik di bawah adalah contoh bila belum kamu ganti.",
    topicExampleTag: "Contoh",
    topicTitle: "Judul",
    topicBrief: "Brief untuk tim",
    topicCap: "Paling banyak berapa tim",
    topicSave: "Simpan Topik",
    topicDelete: "Hapus",
    topicTeams: (n, c) => `${n} dari ${c} tim`,
    topicWho: "Siapa yang Mendapat",
    topicNone: "Tanpa topik",
    topicSet: "Topik",
    drawScreen: "Layar Roulette",
    drawTitle: "Roulette Penugasan Tubes",
    drawLede:
      "Dipakai di Techmeet. Roda pertama memilih grup, roda kedua memilih penugasannya. Penugasan baru muncul di akun anggota setelah kedua roda berhenti.",
    drawNext: "Giliran berikutnya",
    drawNow: "Sedang diundi",
    drawDone: "Semua grup sudah diundi",
    spin: "Putar",
    spinning: "Berputar",
    drawAll: "Undi Semua Sekaligus",
    drawRestart: "Ulangi Undian",
    drawn: (n, t) => `${n} dari ${t} grup sudah diundi`,
    noTopics: "Belum ada topik. Tambahkan dulu.",
    topicsHint: "Hanya Akademik yang mengubah topik. Kamu bisa membacanya.",
    teams: "Tim",
    teamsOf: (n) => `${n} tim`,
    unteamed: (n) => `${n} CaAs belum punya tim`,
    sumIn: "CaAs di dalam tim",
    sumFree: "Belum punya tim",
    sumNone: "Belum ada",
    makeTeams: "Bagi Otomatis",
    makeTeamsBody: (n, min, max) =>
      `${n} CaAs yang belum punya tim dikelompokkan acak menjadi tim ${min} sampai ${max} orang.`,
    lockTeams: "Tetapkan Grup",
    unlockTeams: "Buka Kembali",
    addMember: "Tambah Anggota",
    removeMember: "Keluarkan",
    makeLeader: "Jadikan Pemimpin",
    disband: "Bubarkan",
    disbandAsk: "Bubarkan tim ini? Anggotanya jadi tanpa tim.",
    newTeam: "Tim Baru",
    renameTeam: "Ganti Nama",
    mentorSet: "Atur Mentor",
    mentorNone: "Belum ada mentor",
    size: (n) => `${n} orang`,
    tooFew: "Kurang dari minimal",
    tooMany: "Melebihi batas",
    noTeamYet: "Belum ada tim.",
    kumpul: "Pengumpulan",
    parts: "Bagian pengumpulan",
    partsEdit: "Atur Bagian",
    partsHint: "Jenis file dan batas ukurannya. Batas paling besar mengikuti penyimpanan.",
    partLabel: "Nama bagian",
    partExt: "Jenis file (pisahkan koma)",
    partMb: "Batas (MB)",
    partReq: "Wajib",
    partLink: "Boleh pakai link",
    partAdd: "Tambah Bagian",
    partCap: (mb) => `Paling besar ${mb} MB`,
    allowedFiles: "File",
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
    openLink: "Buka Link",
    override: "Izinkan Kirim Telat",
    overrideTitle: "Izinkan Pengumpulan Telat",
    overrideBody:
      "Tim ini boleh mengirim walau pengumpulan sudah ditutup. Alasannya wajib dan tercatat atas namamu.",
    overrideNote: "Alasan",
    overrideNoteHint: "Contoh: laptop rusak dua hari, servis resmi.",
    overrideUntil: "Boleh sampai",
    overrideNone: "Tanpa batas waktu",
    overrideSave: "Izinkan",
    overrideClear: "Cabut Izin",
    overrideBy: (b) => `Izin dari ${b}`,
    overrideOnly: "Hanya Ketua, Akademik, dan Admin yang memberi izin.",
    noFiles: "Belum ada yang dikirim.",
    order: "Urutan Presentasi",
    tables: "Meja",
    tablesMake: "Buat Meja",
    tablesCount: "Jumlah meja",
    tablesWarn: "Membuat ulang meja menghapus pembagian dan penguji di meja lama.",
    deal: "Bagi Urutan",
    dealAsk: "Bagi ulang semua tim secara acak? Urutan sekarang diganti.",
    table: (n) => n,
    turn: (n) => `Giliran ${n}`,
    up: "Naikkan",
    down: "Turunkan",
    toTable: "Pindah ke meja",
    unplaced: (n) => `${n} tim belum punya meja`,
    place: "Taruh di meja",
    emptyTable: "Belum ada tim di meja ini.",
    examiners: "Penguji meja",
    examinersHint: "Atur penguji tiap meja di bagian Urutan ini lewat Plotting penguji di bawah.",
    rubricNote: "Baris rubrik adalah contoh sampai Akademik menggantinya di tab Rubrik.",
    noTables: "Belum ada meja. Buat dulu.",
    save: "Simpan",
    cancel: "Batal",
    close: "Tutup",
    done: "Selesai",
    lockInfo:
      'Sebelum ditetapkan, CaAs hanya melihat "menunggu". Sesudahnya tiap CaAs melihat anggota grupnya.',
    lockedNow: "Grup sudah ditetapkan",
    groupSize: "Anggota grup ini",
    groupSizeAuto: "Ikut rentang umum",
    drawGroup: "Grup",
    drawTopicLabel: "Penugasan",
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
    topicNone: "No topic for your group yet.",
    topicBrief: "Brief",
    submitTitle: "Submission",
    submitBody: "One submission for the whole team. Anyone on the team may send or replace a part.",
    submitNotYet: (w) => `Submissions open on the first day of the Pengerjaan, ${w}.`,
    closesIn: "Closes at the end of the fifth day",
    closedLate: "The submission is closed. Late files are refused unless the Ketua allows it.",
    overridden: (u) => `The Ketua lets this team send${u ? ` until ${u}` : ""}.`,
    overrideNote: "The Ketua's note",
    partEmpty: "Nothing yet",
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
    teamSize: "Members per team",
    teamMin: "At least",
    teamMax: "At most",
    addTopic: "Add Topic",
    editTopic: "Edit Topic",
    topicExample: "The topics below are examples until you replace them.",
    topicExampleTag: "Example",
    topicTitle: "Title",
    topicBrief: "Brief for the teams",
    topicCap: "Most teams for this topic",
    topicSave: "Save Topic",
    topicDelete: "Delete",
    topicTeams: (n, c) => `${n} of ${c} teams`,
    topicWho: "Who Gets It",
    topicNone: "No topic",
    topicSet: "Topic",
    drawScreen: "Roulette Screen",
    drawTitle: "Tubes Assignment Roulette",
    drawLede:
      "Used at the Techmeet. The first wheel picks a group, the second picks its assignment. Members only see it once both wheels stop.",
    drawNext: "Up next",
    drawNow: "Drawing now",
    drawDone: "Every group has been drawn",
    spin: "Spin",
    spinning: "Spinning",
    drawAll: "Draw Everyone at Once",
    drawRestart: "Restart the Draw",
    drawn: (n, t) => `${n} of ${t} groups drawn`,
    noTopics: "No topics yet. Add some first.",
    topicsHint: "Only Akademik edits topics. You can read them.",
    teams: "Teams",
    teamsOf: (n) => `${n} teams`,
    unteamed: (n) => `${n} CaAs have no team`,
    sumIn: "CaAs in a team",
    sumFree: "Without a team",
    sumNone: "None yet",
    makeTeams: "Group Automatically",
    makeTeamsBody: (n, min, max) =>
      `The ${n} CaAs with no team are grouped at random into teams of ${min} to ${max}.`,
    lockTeams: "Finalize Groups",
    unlockTeams: "Reopen",
    addMember: "Add Member",
    removeMember: "Remove",
    makeLeader: "Make Leader",
    disband: "Disband",
    disbandAsk: "Disband this team? Its members end up without a team.",
    newTeam: "New Team",
    renameTeam: "Rename",
    mentorSet: "Set Mentor",
    mentorNone: "No mentor yet",
    size: (n) => `${n} people`,
    tooFew: "Below the minimum",
    tooMany: "Over the limit",
    noTeamYet: "No teams yet.",
    kumpul: "Submissions",
    parts: "Parts of the submission",
    partsEdit: "Edit Parts",
    partsHint: "File types and size limits. The biggest limit follows the file store.",
    partLabel: "Part name",
    partExt: "File types (comma separated)",
    partMb: "Limit (MB)",
    partReq: "Required",
    partLink: "A link may stand in",
    partAdd: "Add Part",
    partCap: (mb) => `Up to ${mb} MB`,
    allowedFiles: "File",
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
    openLink: "Open Link",
    override: "Allow Late Submission",
    overrideTitle: "Allow a Late Submission",
    overrideBody:
      "This team may send even though the submission is closed. The reason is required and logged under your name.",
    overrideNote: "Reason",
    overrideNoteHint: "E.g. laptop broken for two days, official repair.",
    overrideUntil: "Allowed until",
    overrideNone: "No time limit",
    overrideSave: "Allow",
    overrideClear: "Remove Permission",
    overrideBy: (b) => `Allowed by ${b}`,
    overrideOnly: "Only the Ketua, Akademik and Admin can allow this.",
    noFiles: "Nothing sent yet.",
    order: "Presentation Order",
    tables: "Tables",
    tablesMake: "Make Tables",
    tablesCount: "Number of tables",
    tablesWarn: "Making the tables again removes the order and the examiners of the old ones.",
    deal: "Deal the Order",
    dealAsk: "Deal every team again at random? The current order is replaced.",
    table: (n) => n,
    turn: (n) => `Turn ${n}`,
    up: "Move up",
    down: "Move down",
    toTable: "Move to table",
    unplaced: (n) => `${n} teams have no table`,
    place: "Put on a table",
    emptyTable: "No team on this table yet.",
    examiners: "Table examiners",
    examinersHint: "Set the examiners of each table with the examiner Plotting below.",
    rubricNote: "The rubric rows are examples until the Akademik replaces them in the Rubric tab.",
    noTables: "No tables yet. Make them first.",
    save: "Save",
    cancel: "Cancel",
    close: "Close",
    done: "Done",
    lockInfo: 'Before this, CaAs only see "waiting". After, each CaAs sees their group\'s members.',
    lockedNow: "Groups are final",
    groupSize: "Members in this group",
    groupSizeAuto: "Follow the general range",
    drawGroup: "Group",
    drawTopicLabel: "Assignment",
  },
};

const ZH: TubesWords = {
  run: {
    title: "Techmeet 流程",
    overtime: "若超时",
    steps: [
      { t: "入场", n: "参与者和助理入场并登记出席。" },
      { t: "开场", n: "主持人致辞并简要介绍 Techmeet Tubes 的议程。" },
      {
        t: "Tubes 规则与做法说明",
        n: "总体纪律、礼仪、Techmeet 进行方式、Tubes 要求、工作流程、里程碑、评分标准与问答。",
      },
      { t: "分组、导师与题目", n: "公布分组与导师，确定组长，选定题目或主题。" },
      { t: "Tubes 讨论", n: "各组与导师讨论：构思与最初的任务分工。" },
      { t: "讨论成果展示", n: "简要展示所选主题或题目的讨论成果，并听取导师反馈。" },
      { t: "闭幕", n: "总结、提醒后续日程、祈祷与合影。" },
    ],
  },
  err: {
    bukan_tahap: "你还没有进入 Tubes 阶段。",
    sudah_punya_tim: "这个人已经有小组了。",
    belum_punya_tim: "助教还没有确定你的小组。",
    bukan_pemimpin: "只有组长可以这样做。",
    penuh: "已满。",
    belum_buka: "尚未开放。提交从开发期第一天开始。",
    tutup: "提交已截止。",
    bagian_salah: "没有这个部分。",
    ekstensi: "这个部分不接受这种文件。",
    terlalu_besar: "文件太大。",
    kosong: "文件是空的。",
    link_salah: "链接必须以 https:// 开头且不含空格。",
    sudah_diganti: "队友刚刚更改了这个文件，请看过之后再删除。",
    berkas_hilang: "文件没有到达服务器，请重新发送。",
    berkas_beda: "到达的文件不一致，请重新发送。",
    belum_diatur: "文件存储尚未设置，请联系 Panitia。",
    tidak_ada: "找不到。",
    offline: "没有连接，请重试。",
    lain: "失败，请重试。",
    tanpa_hak: "你没有这个权限。",
    data_salah: "填写有误。",
    sudah_ada: "已经存在。",
    sudah_diurutkan: "这个小组已有答辩顺序。",
    tidak_ditemukan: "找不到。",
  },
  caas: {
    title: "Tubes",
    lede: "和你的小组一起完成一个项目，五天内提交，然后答辩。",
    step: { team: "小组", topic: "题目", submit: "提交", turn: "答辩" },
    you: "你",
    cancel: "取消",
    close: "关闭",
    topicSoon: (w) => `题目将在 Techmeet（${w}）通过轮盘抽取。`,
    topicWait: "轮盘还没有抽到你的小组。抽到后题目会显示在这里。",
    topicNone: "你的小组还没有题目。",
    topicBrief: "说明",
    submitTitle: "提交",
    submitBody: "整个小组共用一份提交。小组任何人都可以发送或替换。",
    submitNotYet: (w) => `提交从开发期第一天（${w}）开放。`,
    closesIn: "第五天结束时截止",
    closedLate: "提交已截止。逾期文件不接受，除非 Ketua 允许。",
    overridden: (u) => `Ketua 允许这个小组提交${u ? `，直到 ${u}` : ""}。`,
    overrideNote: "Ketua 的备注",
    partEmpty: "还没有",
    partNeeded: "必填",
    partOptional: "可以留空",
    sendFile: "发送",
    replace: "替换",
    remove: "删除",
    open: "打开",
    limit: (e, mb) => `${e}，最大 ${mb} MB`,
    pickFile: "选择文件",
    uploading: (p) => `发送中 ${p}%`,
    sentOk: "已发送。",
    removedOk: "已删除。",
    asLink: "用链接",
    asFile: "上传文件",
    linkLabel: "视频链接",
    linkHint: "https://...（YouTube、Drive 等，请确认 Panitia 能打开）",
    linkSave: "保存链接",
    status: {
      none: "还没有",
      partial: "部分",
      complete: "完整",
      late: "逾期，被拒",
      over: "Ketua 许可",
    },
    by: (n) => `由 ${n}`,
    turnTitle: "答辩",
    turnNone: "你们小组的答辩顺序还没有安排，Panitia 会分配。",
    turnBody: (t, a) => `${t}，大约 ${a} 开始`,
    next: {
      team: "等待助教确定你的小组。",
      topic: "等待 Techmeet 轮盘抽出你们小组的题目。",
      submit: "在五天期限内完成并提交。",
      turn: "准备好你的答辩。",
      done: "全部完成，只剩答辩。",
    },
    loading: "加载中",
    waitTitle: "等待你的小组确定",
    waitBody: "Tubes 的小组由助教分配，你不需要选择任何东西。小组确定后，成员会显示在这里。",
    memberCount: (n) => `${n} 人`,
    mentor: (m) => `导师：${m}`,
    rules: {
      title: "规则",
      iotTitle: "物联网 (IoT)",
      iot: [
        "根据已设计的方案制作原型。",
        "不限制使用其他 IoT 平台，例如 Firebase 或 Antares。",
        "不限制使用其他通信协议，例如 HTTP、MQTT 或 WiFi。",
        "界面可以是手机应用（Kodular、MIT App Inventor、Flutter、Kotlin 等）或网站。",
        "禁止使用 Blynk 和 Thingsboard 作为界面。",
        "可以使用 AI 辅助，但 CaAs 必须能为成果负责。",
      ],
      slidesTitle: "幻灯片内容",
      slides: [
        "所做 IoT 系统及 SOI 的说明",
        "每个系统所用组件的说明",
        "IoT 框图",
        "IoT 流程图",
        "IoT 组件接线",
      ],
      format: "演示 5 分钟，之后 15 分钟设备演示与问答。",
    },
  },
  panel: {
    title: "Tubes",
    sections: { topik: "题目与说明", tim: "小组", kumpul: "提交", presentasi: "答辩" },
    sub: { order: "顺序", mine: "我的桌", nilai: "成绩", template: "评分标准" },
    locked: "已锁定",
    open: "开放",
    teamSize: "每组人数",
    teamMin: "至少",
    teamMax: "最多",
    addTopic: "添加题目",
    editTopic: "修改题目",
    topicExample: "未替换前，下面的题目只是示例。",
    topicExampleTag: "示例",
    topicTitle: "标题",
    topicBrief: "给小组的说明",
    topicCap: "此题目最多几组",
    topicSave: "保存题目",
    topicDelete: "删除",
    topicTeams: (n, c) => `${n}/${c} 组`,
    topicWho: "谁得到这个题目",
    topicNone: "没有题目",
    topicSet: "题目",
    drawScreen: "轮盘界面",
    drawTitle: "Tubes 任务轮盘",
    drawLede:
      "在 Techmeet 使用。第一个轮盘抽小组，第二个轮盘抽任务。两个轮盘停下后，成员才会看到。",
    drawNext: "下一个",
    drawNow: "正在抽签",
    drawDone: "所有小组已抽完",
    spin: "转动",
    spinning: "转动中",
    drawAll: "一次全部抽完",
    drawRestart: "重新抽签",
    drawn: (n, t) => `已抽 ${n}/${t} 个小组`,
    noTopics: "还没有题目，请先添加。",
    topicsHint: "只有 Akademik 能修改题目，你可以阅读。",
    teams: "小组",
    teamsOf: (n) => `${n} 组`,
    unteamed: (n) => `${n} 位 CaAs 没有小组`,
    sumIn: "已入组的 CaAs",
    sumFree: "未分组",
    sumNone: "暂无",
    makeTeams: "自动分组",
    makeTeamsBody: (n, min, max) =>
      `把 ${n} 位没有小组的 CaAs 随机分成 ${min} 到 ${max} 人的小组。`,
    lockTeams: "确定分组",
    unlockTeams: "重新开放",
    addMember: "添加成员",
    removeMember: "移出",
    makeLeader: "设为组长",
    disband: "解散",
    disbandAsk: "解散这个小组？成员会变成没有小组。",
    newTeam: "新小组",
    renameTeam: "改名",
    mentorSet: "设置导师",
    mentorNone: "尚无导师",
    size: (n) => `${n} 人`,
    tooFew: "低于最低人数",
    tooMany: "超过上限",
    noTeamYet: "还没有小组。",
    kumpul: "提交",
    parts: "提交的部分",
    partsEdit: "设置部分",
    partsHint: "文件类型和大小上限。最大上限取决于文件存储。",
    partLabel: "部分名称",
    partExt: "文件类型（逗号分隔）",
    partMb: "上限（MB）",
    partReq: "必填",
    partLink: "可用链接代替",
    partAdd: "添加部分",
    partCap: (mb) => `最大 ${mb} MB`,
    allowedFiles: "文件",
    status: {
      none: "还没有",
      partial: "部分",
      complete: "完整",
      late: "逾期，被拒",
      over: "Ketua 许可",
    },
    view: "查看",
    closeAt: (w) => `${w} 截止`,
    openFile: "下载",
    openLink: "打开链接",
    override: "允许补交",
    overrideTitle: "允许逾期提交",
    overrideBody: "即使提交已截止，这个小组也可以发送。必须写原因，并记在你的名下。",
    overrideNote: "原因",
    overrideNoteHint: "例如：笔记本坏了两天，官方维修。",
    overrideUntil: "允许到",
    overrideNone: "不限时间",
    overrideSave: "允许",
    overrideClear: "撤销许可",
    overrideBy: (b) => `由 ${b} 许可`,
    overrideOnly: "只有 Ketua、Akademik 和 Admin 能给出许可。",
    noFiles: "还没有发送任何内容。",
    order: "答辩顺序",
    tables: "桌",
    tablesMake: "建立桌",
    tablesCount: "桌数",
    tablesWarn: "重新建立桌会删除旧桌的顺序和考官。",
    deal: "分配顺序",
    dealAsk: "把所有小组重新随机分配？当前顺序会被取代。",
    table: (n) => n,
    turn: (n) => `第 ${n} 位`,
    up: "上移",
    down: "下移",
    toTable: "移到桌",
    unplaced: (n) => `${n} 个小组还没有桌`,
    place: "放到桌上",
    emptyTable: "这张桌还没有小组。",
    examiners: "桌的考官",
    examinersHint: "在下方的考官安排中设置每张桌的考官。",
    rubricNote: "评分行在 Akademik 替换前只是示例，可在“评分标准”页签修改。",
    noTables: "还没有桌，请先建立。",
    save: "保存",
    cancel: "取消",
    close: "关闭",
    done: "完成",
    lockInfo: "确定前，CaAs 只会看到“等待中”。确定后，每位 CaAs 都能看到自己小组的成员。",
    lockedNow: "分组已确定",
    groupSize: "本组人数",
    groupSizeAuto: "沿用通用范围",
    drawGroup: "小组",
    drawTopicLabel: "任务",
  },
};

export const TUBES = dict({ id: ID, en: EN, zh: ZH });
