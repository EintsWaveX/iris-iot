/**
 * The words of Mode Latihan: the bar under the nav, the Ringkasan card and the
 * Account menu entry. Everyday wording, "CaAs" always (plain-english-copy).
 */
import { dict } from "../../lib/app";

export const LAT = dict({
    id: {
        title: "Mode Latihan",
        bar: "Data contoh. Tidak ada batas waktu, tidak ada skor yang dikirim.",
        menu: "Latihan",
        actAs: "Lihat sebagai",
        asAsisten: "Panitia",
        asCaas: "CaAs",
        ulang: "Mulai Ulang",
        samakan: "Samakan dengan Oprec Asli",
        jump: "Lompat ke Tahap",
        jumpTitle: "Lompat ke Tahap Mana?",
        jumpBody:
            "Lompat memindahkan semua CaAs contoh ke tahap pilihanmu dan menyiapkan amplop yang sudah terbuka untuk tahap-tahap sebelumnya, jadi ada yang bisa dibaca. Kalender tidak berubah. Maju ke tahap berikutnya menjaga semua yang sudah kamu kerjakan. Mundur ke tahap sebelumnya mengulang latihan, sama seperti Mulai Ulang.",
        jumpHint: "Berlaku untuk semua Asisten yang sedang berlatih.",
        jumpPick: "Tahap",
        jumpYes: "Lompat",
        ulangTitle: "Mulai Ulang Latihan?",
        ulangBody:
            "Semua yang sudah dikerjakan di latihan dihapus: kemajuan CaAs, pilihan jadwal, kehadiran, berkas, ruang tes, jawaban, skor, tim Tubes, dan nilai wawancara. CaAs contoh kembali ke tahap hari ini. Yang kamu atur di latihan tetap ada: kalender, slot, rubrik, pengaturan, dan bank soal.",
        ulangYes: "Mulai Ulang",
        samakanTitle: "Samakan dengan Oprec Asli?",
        samakanBody:
            "Kalender, slot jadwal, rubrik, sesi dan topik Tubes, pengaturan tes, referensi, dan susunan Panitia disalin lagi dari Oprec sungguhan. Kalender kembali ke tanggal asli. CaAs contoh tetap ada, lengkap dengan berkas dan hasilnya. Yang menempel di jadwal lama ikut hilang: kehadiran, pilihan slot, ruang tes, dan nilai wawancara. Bank soal tidak berubah.",
        samakanYes: "Samakan",
        resetHint: "Berlaku untuk semua Asisten yang sedang berlatih. Data kandidat sungguhan tidak pernah disalin.",
        cancel: "Batal",
        enterMenu: "Masuk Mode Latihan",
        leaveMenu: "Keluar Mode Latihan",
        prepare: "Siapkan dari Daftar Asisten",
        prepared: (n: number) => `${n} Asisten dari database disiapkan sebagai CaAs contoh.`,
        noEdition: "Belum ada edisi sungguhan, jadi belum ada yang bisa dilatih.",
        failed: "Gagal membuka Mode Latihan. Coba lagi.",
        hidden: "Tombol ini tidak berlaku di Mode Latihan.",
    },
    en: {
        title: "Practice Mode",
        bar: "Sample data. No time limits, and no score is sent.",
        menu: "Practice",
        actAs: "View as",
        asAsisten: "Committee",
        asCaas: "CaAs",
        ulang: "Start Over",
        samakan: "Match the Real Oprec",
        jump: "Jump to a Stage",
        jumpTitle: "Jump to Which Stage?",
        jumpBody:
            "Jumping moves every sample CaAs to the stage you pick and sets up already-opened envelopes for the stages before it, so there is something to read. The calendar does not change. Going forward keeps everything you have done. Going back restarts practice, the same as Start Over.",
        jumpHint: "This applies to every Asisten who is practicing.",
        jumpPick: "Stage",
        jumpYes: "Jump",
        ulangTitle: "Start Practice Over?",
        ulangBody:
            "Everything done in practice is wiped: CaAs progress, schedule picks, attendance, files, exam rooms, answers, scores, Tubes teams and interview scores. The sample CaAs go back to today's stage. What you set up in practice stays: calendar, slots, rubrics, settings and the question bank.",
        ulangYes: "Start Over",
        samakanTitle: "Match the Real Oprec?",
        samakanBody:
            "The calendar, schedule slots, rubrics, Tubes sessions and topics, exam settings, references and the Panitia roster are copied from the real Oprec again. The calendar goes back to the real dates. The sample CaAs stay, with their files and results. Whatever hangs on the old schedule goes too: attendance, slot picks, exam rooms and interview scores. The question bank is unchanged.",
        samakanYes: "Match",
        resetHint: "This applies to every Asisten who is practicing. Real candidate data is never copied.",
        cancel: "Cancel",
        enterMenu: "Enter Practice Mode",
        leaveMenu: "Leave Practice Mode",
        prepare: "Prepare From the Asisten List",
        prepared: (n: number) => `${n} Asisten from the database were prepared as sample CaAs.`,
        noEdition: "There is no live edition yet, so there is nothing to practice on.",
        failed: "Couldn't open Practice Mode. Try again.",
        hidden: "This switch does not apply in Practice Mode.",
    },
});
