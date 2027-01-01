/** The words of the interview sheet as the mockup writes them (r4-lembar): header, cards, steps, sent view, foot. */
import { dict } from "../../../../lib/app";

interface LmWords {
    title: { wawancara: string; mengajar: string; tubes: string };
    sub: (d: string, a: string, b: string) => string;
    eyebrow: (booth: number, room: string, a: string, b: string, stage: string) => string;
    here: (t: string) => string;
    files: string;
    filesNone: string;
    recOn: string;
    recOff: string;
    recTip: string;
    clockOf: (m: string) => string;
    clockMax: (m: string) => string;
    overMax: string;
    unsavedTitle: string;
    viewOnly: string;
    unsavedBody: string;
    closeAnyway: string;
    clock: string;
    start: string;
    stepsAria: string;
    steps: [string, string, string];
    notYet: string;
    rail: string;
    mine: string;
    planned: (a: number, b: number) => string;
    own: string;
    ownAria: string;
    special: string;
    en: string;
    about: (m: number) => string;
    shownBecause: (c: string) => string;
    cond: { fm: string; lab: string; a24: string; te: string };
    /** Wajib, Penting, Bisa dilewati: how much a card matters when time is short */
    prio: { wajib: string; penting: string; lewat: string };
    /** A special card shown because the form did not say whether it applies */
    checkData: string;
    revealBtn: string;
    revealHint: string;
    answer: string;
    answerPh: string;
    skippedPh: string;
    mate: (m: string) => string;
    mateLive: (m: string) => string;
    /** The Keputusan step: the verdict, Catatan Khusus and berita acara are shared and live too */
    mateEnd: (m: string) => string;
    mateEndLive: (m: string) => string;
    levelHint: (m: string) => string;
    myLevel: string;
    unsent: string;
    sharedConcl: string;
    other: string;
    otherPh: string;
    verdictTitle: string;
    ba: string;
    baChips: string[];
    baPh: string;
    caseBtn: string;
    before: string;
    chkQ: (n: number) => string;
    chkAll: string;
    chkConcl: (n: number) => string;
    chkConclOk: string;
    chkVerdict: (v: string) => string;
    chkNoVerdict: string;
    chkRecOff: string;
    sentTitle: (n: string) => string;
    sentBody: (v: string, s: number, stage: string, date: string | null) => string;
    vidTitle: string;
    vidBody: string;
    vidClass: string;
    no: string;
    yes: string;
    vidDeadline: string;
    vidAdjust: string;
    vidTell: string;
    vidDone: string;
    vidToast: (t: string, n: string) => string;
    vidBa: (t: string) => string;
    nextEyebrow: string;
    backSlots: string;
    saved: (t: string) => string;
    sentAt: (t: string) => string;
    empty: string;
    offline: string;
    skip: string;
    unskip: string;
    prev: string;
    next: string;
    toConcl: string;
    toVerdict: string;
    back: string;
    send: string;
    sendLeft: (n: number) => string;
    /** The held send button: pressing it is not enough */
    sendHold: string;
    withdraw: string;
    withdrawn: (m: string) => string;
    close: string;
    mySheet: string;
    caseGugur: (n: string) => string;
    caseSusulan: (n: string) => string;
    caseConfirm: string;
    caseUndo: string;
    caseNoted: string;
    labToggle: string;
}

export const LM = dict<LmWords>({
    id: {
        title: {
            wawancara: "Lembar Wawancara",
            mengajar: "Lembar Mengajar",
            tubes: "Lembar Presentasi",
        },
        sub: (d, a, b) => `${d} · ${a} sampai ${b} WIB`,
        eyebrow: (n, r, a, b, st) => `${st === "wawancara" ? `Bilik ${n} · ` : ""}${r} · ${a} sampai ${b}`,
        here: (t) => `Hadir ${t}`,
        files: "Berkas",
        filesNone: "CaAs ini belum punya berkas.",
        recOn: "Rekaman suara: nyala",
        recOff: "Rekaman suara: mati",
        recTip: "Status rekaman suara, hanya penanda (rekaman bersifat opsional). Menyala selama mikrofon sedang direkam lewat Mulai rekam suara, dan mati bila tidak.",
        clockOf: (m) => `dari ${m}`,
        clockMax: (m) => `maks ${m}`,
        overMax: "Batas waktu lewat",
        unsavedTitle: "Belum tersimpan",
        viewOnly: "Hanya dilihat",
        unsavedBody:
            "Perubahan terakhir belum terkirim ke server. Kalau ditutup sekarang, ketikan terakhir bisa hilang.",
        closeAnyway: "Tutup Saja",
        clock: "Lama wawancara",
        start: "Mulai Wawancara",
        stepsAria: "Langkah lembar",
        steps: ["Pertanyaan", "Kesimpulan", "Keputusan"],
        notYet: "belum",
        rail: "Daftar pertanyaan",
        mine: "Kartuku",
        planned: (a, b) => `${a} dari ${b} menit rencana`,
        own: "Tambah pertanyaanku sendiri",
        ownAria: "Pertanyaan tambahan",
        special: "Khusus",
        en: "EN",
        about: (m) => `sekitar ${m} menit`,
        shownBecause: (c) => `Muncul karena: ${c}. Datanya dari kehadiran First Meet dan data pendaftaran.`,
        cond: {
            fm: "tidak ikut atau telat First Meet",
            lab: "mendaftar lab lain",
            a24: "angkatan 24 yang mengambil mata kuliah IoT",
            te: "Teknik Elektro yang mengambil praktikum IoT",
        },
        prio: { wajib: "Wajib", penting: "Penting", lewat: "Bisa dilewati" },
        checkData: "Formulirnya tidak bilang apakah ini berlaku. Tanyakan langsung.",
        revealBtn: "Tampilkan Nilai Sebenarnya",
        revealHint: "Hanya kartu ini yang menampilkan nilai, supaya wawancaranya tidak terpengaruh di bagian lain.",
        answer: "Jawaban CaAs (catat selengkap mungkin)",
        answerPh: "Ketik di sini. Tersimpan sendiri dan terbaca oleh pewawancara satunya.",
        skippedPh: "Kartu ini dilewati.",
        mate: (m) => `${m} mengisi dokumen yang sama. Jawaban dan kesimpulan dibagi berdua.`,
        mateLive: (m) => `${m} baru saja menulis di dokumen yang sama. Jawaban dan kesimpulan dibagi berdua.`,
        mateEnd: (m) => `Keputusan, catatan khusus, dan berita acara dibagi dengan ${m}, langsung.`,
        mateEndLive: (m) =>
            `${m} baru saja mengubah sesuatu di sini. Keputusan, catatan khusus, dan berita acara dibagi berdua.`,
        levelHint: (m) =>
            `Tingkat 1 sampai 5 hanya terlihat olehmu sampai ${m} dan kamu sama-sama mengirim, supaya tidak saling memengaruhi. Kesimpulan dan keputusan ditulis berdua.`,
        myLevel: "Tingkatmu (privat)",
        unsent: "belum dikirim",
        sharedConcl: "Kesimpulan bersama",
        other: "Kesimpulan Lainnya",
        otherPh: "Contoh: direkomendasikan lolos karena hasil wawancaranya menjanjikan di kelima parameter.",
        verdictTitle: "Kesimpulan Wawancara",
        ba: "Berita Acara",
        baChips: [
            "Tidak membawa nametag",
            "Terlambat dalam toleransi",
            "Rekaman suara tidak ada, catatan sudah lengkap",
            "Berkas ada yang kurang, sudah ditanyakan",
        ],
        baPh: "Kejadian khusus selama wawancara. Kosongkan bila tidak ada.",
        caseBtn: "Catat Kasus Khusus",
        before: "Sebelum Mengirim",
        chkQ: (n) => `${n} pertanyaan belum dicatat. Boleh dikirim, tetapi Pleno akan melihat kosongnya.`,
        chkAll: "Semua pertanyaan dicatat atau dilewati.",
        chkConcl: (n) => `${n} isian di Kesimpulan masih kosong.`,
        chkConclOk: "Semua parameter lengkap.",
        chkVerdict: (v) => `Keputusan: ${v}.`,
        chkNoVerdict: "Keputusan belum dipilih.",
        chkRecOff: "Rekaman suara mati. Pastikan catatan jawaban lengkap.",
        sentTitle: (n) => `Lembar ${n} terkirim`,
        sentBody: (v, s) => `Keputusan ${v}, skor lembarmu ${s} dari 100. Bisa diubah sampai Cutting dimulai.`,
        vidTitle: "Video komitmen",
        vidBody:
            "Minta CaAs membuat video komitmen (landscape): nama lengkap, NIM, kelas, jurusan, pernyataan komitmen, dan nazar. Tanyakan dulu jadwalnya setelah ini sebelum memberi tenggat.",
        vidClass: "Ada kelas setelah ini?",
        no: "Tidak",
        yes: "Ya",
        vidDeadline: "Tenggat",
        vidAdjust: "Sesuaikan dengan kelasnya",
        vidTell: "Catat Tenggat",
        vidDone: "Tercatat",
        vidToast: (t, n) => `Tenggat ${t} WIB dicatat di berita acara. Sampaikan ke ${n}.`,
        vidBa: (t) => `Video komitmen: tenggat ${t} WIB.`,
        nextEyebrow: "Slotmu berikutnya",
        backSlots: "Kembali ke Slotku",
        saved: (t) => `Draf tersimpan ${t}`,
        sentAt: (t) => `Terkirim ${t}`,
        empty: "Belum diisi",
        offline: "Sinyal putus. Draf aman di laptop ini.",
        skip: "Lewati",
        unskip: "Jangan Lewati",
        prev: "Sebelumnya",
        next: "Berikutnya",
        toConcl: "Ke Kesimpulan",
        toVerdict: "Ke Keputusan",
        back: "Kembali",
        send: "Kirim Lembar",
        sendHold: "Tahan untuk Kirim Lembar",
        sendLeft: (n) => `Lengkapi dulu · ${n} lagi`,
        withdraw: "Tarik Lembar",
        withdrawn: (m) => `Lembarmu ditarik. ${m} melihat Belum.`,
        close: "Tutup",
        mySheet: "Lembarmu",
        caseGugur: (n) => `${n} dicatat Gugur (menunggu konfirmasi)`,
        caseSusulan: (n) => `${n} ditawari Susulan Wawancara`,
        caseConfirm:
            "Status akhirnya baru berlaku setelah PJ Wawancara mengonfirmasi. Sampai saat itu, CaAs belum diberi tahu.",
        caseUndo: "Batalkan Catatan",
        caseNoted: "Dicatat di berita acara.",
        labToggle: "CaAs ini mendaftar lab lain",
    },
    en: {
        title: {
            wawancara: "Interview Sheet",
            mengajar: "Teaching Sheet",
            tubes: "Presentation Sheet",
        },
        sub: (d, a, b) => `${d} · ${a} to ${b} WIB`,
        eyebrow: (n, r, a, b, st) => `${st === "wawancara" ? `Booth ${n} · ` : ""}${r} · ${a} to ${b}`,
        here: (t) => `Here ${t}`,
        files: "Files",
        filesNone: "This CaAs has no files yet.",
        recOn: "Voice recording: on",
        recOff: "Voice recording: off",
        recTip: "Voice recording status, display only (recording is optional). It is on while the microphone is being recorded through Start voice recording, and off when it is not.",
        clockOf: (m) => `of ${m}`,
        clockMax: (m) => `max ${m}`,
        overMax: "Time limit passed",
        unsavedTitle: "Not saved yet",
        viewOnly: "View only",
        unsavedBody: "The last changes did not reach the server. Closing now may lose what you just typed.",
        closeAnyway: "Close Anyway",
        clock: "Interview time",
        start: "Start Interview",
        stepsAria: "Sheet steps",
        steps: ["Questions", "Conclusions", "Verdict"],
        notYet: "not yet",
        rail: "Question list",
        mine: "My cards",
        planned: (a, b) => `${a} of ${b} planned minutes`,
        own: "Add a question of my own",
        ownAria: "Extra question",
        special: "Special",
        en: "EN",
        about: (m) => `about ${m} minutes`,
        shownBecause: (c) => `Shown because: ${c}. From First Meet attendance and the application form.`,
        cond: {
            fm: "missed or late for First Meet",
            lab: "applying to another lab",
            a24: "angkatan 24 taking the IoT course",
            te: "Teknik Elektro taking the IoT practicum",
        },
        prio: { wajib: "Must ask", penting: "Important", lewat: "Can skip" },
        checkData: "The form did not say whether this applies. Ask them directly.",
        revealBtn: "Show the Real Scores",
        revealHint: "Only this card shows scores, so the rest of the interview isn't swayed.",
        answer: "The CaAs's answer (note as fully as you can)",
        answerPh: "Type here. It saves itself and your partner can read it.",
        skippedPh: "This card is skipped.",
        mate: (m) => `${m} is in the same document. Answers and conclusions are shared.`,
        mateLive: (m) => `${m} just wrote in the same document. Answers and conclusions are shared.`,
        mateEnd: (m) => `The verdict, special notes and berita acara are shared with ${m}, live.`,
        mateEndLive: (m) => `${m} just changed something here. The verdict, special notes and berita acara are shared.`,
        levelHint: (m) =>
            `Levels stay hidden from ${m} until you both send, so you don't sway each other. Conclusions and the verdict are written together.`,
        myLevel: "Your level (private)",
        unsent: "not sent yet",
        sharedConcl: "Shared conclusion",
        other: "Other Conclusions",
        otherPh: "E.g. recommended to pass because the interview looks promising across the five parameters.",
        verdictTitle: "Interview Verdict",
        ba: "Incident report (Berita Acara)",
        baChips: [
            "No name tag",
            "Late, within the grace period",
            "No recording, notes are complete",
            "A file was missing, asked about it",
        ],
        baPh: "Anything unusual during the interview. Leave empty if nothing.",
        caseBtn: "Record a Special Case",
        before: "Before You Send",
        chkQ: (n) => `${n} questions are not noted. You may send, but the Pleno will see the gaps.`,
        chkAll: "Every question is noted or skipped.",
        chkConcl: (n) => `${n} fields in Conclusions are still empty.`,
        chkConclOk: "All five parameters are complete.",
        chkVerdict: (v) => `Verdict: ${v}.`,
        chkNoVerdict: "No verdict yet.",
        chkRecOff: "Recording is off. Make sure the answers are fully noted.",
        sentTitle: (n) => `${n}'s sheet is sent`,
        sentBody: (v, s) => `Verdict ${v}, your sheet scores ${s} of 100. You can change it until Cutting starts.`,
        vidTitle: "Commitment video",
        vidBody:
            "Ask the CaAs to make the commitment video (landscape): full name, NIM, class, major, the commitment statement and the vow. Ask about their schedule first, before giving a deadline.",
        vidClass: "Any class after this?",
        no: "No",
        yes: "Yes",
        vidDeadline: "Deadline",
        vidAdjust: "Adjust around their class",
        vidTell: "Note the Deadline",
        vidDone: "Noted",
        vidToast: (t, n) => `The ${t} WIB deadline is noted in the berita acara. Tell ${n}.`,
        vidBa: (t) => `Commitment video: deadline ${t} WIB.`,
        nextEyebrow: "Your next slot",
        backSlots: "Back to My Slots",
        saved: (t) => `Draft saved ${t}`,
        sentAt: (t) => `Sent ${t}`,
        empty: "Nothing filled in",
        offline: "No signal. The draft is safe on this laptop.",
        skip: "Skip",
        unskip: "Don't Skip",
        prev: "Back",
        next: "Next",
        toConcl: "To Conclusions",
        toVerdict: "To the Verdict",
        back: "Back",
        send: "Send Sheet",
        sendHold: "Hold to Send Sheet",
        sendLeft: (n) => `Finish first · ${n} to go`,
        withdraw: "Withdraw Sheet",
        withdrawn: (m) => `Your sheet was withdrawn. ${m} sees Not yet.`,
        close: "Close",
        mySheet: "Your sheet",
        caseGugur: (n) => `${n} noted as Gugur (awaiting confirmation)`,
        caseSusulan: (n) => `${n} is offered the Interview makeup`,
        caseConfirm: "The final status only applies once PJ Wawancara confirms. Until then the CaAs isn't told.",
        caseUndo: "Undo the Record",
        caseNoted: "Noted in the berita acara.",
        labToggle: "This CaAs applied to another lab",
    },
});
