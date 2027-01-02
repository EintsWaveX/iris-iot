/**
 * Open Recruitment S3 (prompt 13): the Penilaian tab. id and en. Title
 * Case on headers, tabs and buttons, sentence case in body text, no em or en
 * dashes, units spelled out. Candidates never see any of this.
 */
import { dict } from "../../../../../lib/app";
import type { FinalBlocker } from "../../../../../lib/recruitment/exam/score-api";

type PartNames = { logika: string; fitb: string; kodingan: string; mikro: string };

export const PN = dict({
    id: {
        title: "Penilaian",
        lede: "Angkanya masih bergerak: bobot soal ikut berubah tiap kali ada peserta yang selesai.",
        tabs: { scores: "Nilai", stats: "Statistik Soal", spread: "Sebaran", aria: "Bagian Penilaian" },
        provisional: "Sementara",
        final: "Final",
        finalBy: (nama: string, tgl: string) => `Difinalkan ${nama}, ${tgl}`,
        unavailable: "Penilaian belum bisa dibuka.",
        empty: "Belum ada peserta yang duduk di ruang tes.",
        search: "Cari nama atau NIM",
        room: "Ruang",
        allRooms: "Semua Ruang",
        shown: (n: number, total: number) => `${n} dari ${total} peserta`,
        col: {
            name: "Peserta",
            logika: "PU & IoT",
            fitb: "FITB",
            debugging: "Code Tracing",
            livecode: "Live Coding",
            phase1: "Tahap 1",
            total: "Total",
        },
        sortBy: (c: string) => `Urutkan menurut ${c}`,
        cutPending: "potongan pelanggaran belum diputuskan",
        cutOf: (pct: number, was: number) => `dipotong ${pct}% dari ${was} karena pelanggaran`,
        flags: {
            absent: "tidak membuka bagian ini",
            empty: "semua soalnya dibatalkan",
            belum: "menunggu judge",
            tanpa: "tidak sampai Live Coding",
            rubrik: "lembar nilai tidak cocok dengan rubrik",
        },
        outOf: (n: number | string) => `dari ${n}`,
        // Finalkan
        finalize: "Finalkan Nilai",
        finalizeTitle: "Finalkan Semua Nilai?",
        finalizeBody:
            "Nilai semua peserta dan statistik soal dibekukan. Papan Cutting memakai angka beku ini. Untuk mengubah kunci atau membatalkan soal, buka bekunya dulu dan tulis catatan.",
        finalizeNote: "Catatan (boleh kosong)",
        finalizeGo: "Finalkan",
        force: "Paksa Finalkan",
        forceTitle: "Paksa Finalkan Nilai?",
        forceBody:
            "Nilai dibekukan walaupun masih ada hal yang menghalangi (daftar di bawah). Nilai yang belum lengkap ikut beku apa adanya. Tulis siapa yang memutuskan dan kenapa; catatan ini tersimpan di jejak audit. Kamu masih bisa membukanya lagi dengan Buka Beku.",
        forceNote: "Alasan (wajib)",
        forceGo: "Paksa Finalkan",
        forceHint: "Masih ada yang menghalangi. Kamu bisa memaksa dengan alasan tertulis.",
        unfreeze: "Buka Beku",
        unfreezeTitle: "Buka Beku Nilai?",
        unfreezeBody:
            "Nilai kembali dihitung ulang dari jawaban, kunci, dan soal yang dibatalkan saat ini. Tulis kenapa perlu dibuka.",
        unfreezeNote: "Alasan",
        unfreezeGo: "Buka Beku",
        cancel: "Batal",
        saving: "Menyimpan...",
        done: "Nilai sudah difinalkan",
        opened: "Beku nilai dibuka",
        blockers: (b: FinalBlocker) =>
            b.kode === "ruang_terbuka"
                ? `${b.rooms} ruang masih berjalan. Tunggu sampai selesai.`
                : b.kode === "ruang_belum_selesai"
                  ? `${b.rooms} ruang belum ditutup dengan Selesai.`
                  : b.kode === "potongan_menunggu"
                    ? `${b.seats} peserta punya potongan nilai pelanggaran yang belum diputuskan. Buka ruangnya, kursi pesertanya, lalu Terapkan atau Bebaskan.`
                    : b.kode === "nilai_lc_kurang"
                      ? `${b.seats} peserta masih menunggu judge untuk Live Coding. Tunggu judge hidup, atau buka ruangnya, bagian Judge, lalu Tutup Antrean.`
                      : b.kode === "slot_tanpa_ruang"
                        ? `${b.slots} malam Tes Tulis punya peserta tapi belum punya ruang.`
                        : b.kode === "peserta_tanpa_kursi"
                          ? `${b.candidates} peserta di jadwal Tes Tulis belum duduk di ruang tes.`
                          : "Belum ada peserta yang duduk di ruang tes.",
        errors: {
            nilai_final: "Nilai sudah dibekukan. Buka beku dulu.",
            sudah_final: "Nilai sudah difinalkan.",
            belum_final: "Nilai belum difinalkan.",
            beku_lain: "Nilai sudah dibuka dan difinalkan lagi oleh orang lain. Tutup ini dan baca dulu yang baru.",
            sudah_batal: "Soal ini sudah dibatalkan oleh orang lain.",
            tidak_batal: "Soal ini sudah dipulihkan oleh orang lain.",
            tidak_ada: "Soal ini sudah tidak ada.",
            perlu_catatan: "Tulis catatannya dulu.",
            tanpa_hak: "Bagian ini untuk Akademik dan Ketua.",
            generic: "Belum berhasil. Coba lagi sebentar lagi.",
        } as Record<string, string>,
        // stats
        statsLede:
            "N = peserta yang membuka bagian dan mendapat soal ini, M = yang benar penuh. p = (M + 1) / (N + 2), bobot w = 2 - p. Cek soal yang p-nya rendah sekali, atau yang pilihan salahnya jauh lebih banyak dipilih daripada kunci.",
        part: {
            logika: "PU dan Dasar IoT",
            fitb: "FITB",
            kodingan: "Code Tracing",
            mikro: "Mikrokontroler",
        } as PartNames,
        allParts: "Semua Bagian",
        statsEmpty: "Belum ada soal yang dibagikan.",
        scol: {
            q: "Soal",
            n: "N",
            m: "M",
            p: "p",
            w: "w",
            wrong: "Salah Terbanyak",
            act: "Aksi",
        },
        wrongLine: (n: string) => `Baris ${n}`,
        wrongBlank: (n: string) => `isian ${n}`,
        wrongCount: (n: number) => `${n} peserta`,
        check: "Cek kunci",
        checkTip: "Banyak peserta menjawab, tetapi hampir semuanya salah.",
        voided: "Dibatalkan",
        voidIt: "Batalkan Soal",
        unvoid: "Pulihkan",
        voidTitle: "Batalkan Soal Ini?",
        voidBody:
            "Soal ini tidak dihitung lagi: nilai dihitung ulang seolah soal ini tidak pernah dibagikan. Peserta yang menerimanya melihat 'Soal ini dibatalkan'.",
        unvoidTitle: "Pulihkan Soal Ini?",
        unvoidBody: "Soal masuk lagi ke nilai semua peserta.",
        voidNote: "Catatan audit",
        voidNotePh: "Misalnya: kunci blank 2 keliru, jawaban 'z' juga benar.",
        voidDone: "Soal dibatalkan",
        unvoidDone: "Soal dipulihkan",
        // spread
        spreadLede: "Berapa peserta di tiap rentang nilai. Yang belum dinilai tidak ikut dihitung.",
        bin: (a: number, b: number, n: number) => `${a} sampai ${b}: ${n} peserta`,
        median: "Median",
        average: "Rata-rata",
        spreadNone: "Belum ada nilai untuk digambar.",
        table: "Tampilkan Tabel",
        hideTable: "Sembunyikan Tabel",
        singkat: {
            absent: "tidak dibuka",
            empty: "soal dibatalkan",
            belum: "menunggu judge",
            tanpa: "tidak ikut",
            rubrik: "perlu dicek",
        } as Record<string, string>,
        perluCek: "Perlu Dicek",
        putuskan: "Putuskan Potongan",
        takCocok: "Tidak ada yang cocok",
        takCocokIsi: "Ubah pencarian atau saringannya.",
        memuat: "Memuat nilai",
        gagal: "Penilaian belum bisa dimuat",
        cobaLagi: "Coba Lagi",
        cekKunci: "Cek Kunci",
        baca: "Cara Membaca Angkanya",
        peserta: (n: number) => `${n} peserta`,
        aturan: {
            judul: "Aturan Penilaian",
            kunci: "Tanda Cek Kunci",
            persen: "Yang benar kurang dari",
            orang: "Paling sedikit yang mendapat soalnya",
            orangSatuan: (n: number) => `${n} peserta`,
            judge: "Menunggu Judge",
            diam: "Dianggap mati setelah diam",
            tutup: "Antrean ditutup sendiri setelah ruang selesai",
            detik: (n: number) => `${n} detik`,
            menit: (n: number) => `${n} menit`,
            disimpan: "Aturan penilaian disimpan.",
        },
    },
    en: {
        title: "Scoring",
        lede: "The numbers still move: question weights change as each candidate finishes.",
        tabs: {
            scores: "Scores",
            stats: "Question Statistics",
            spread: "Distribution",
            aria: "Scoring sections",
        },
        provisional: "Provisional",
        final: "Final",
        finalBy: (nama: string, tgl: string) => `Finalised by ${nama}, ${tgl}`,
        unavailable: "Scoring can't open yet.",
        empty: "No candidate has sat in a test room yet.",
        search: "Search name or NIM",
        room: "Room",
        allRooms: "All Rooms",
        shown: (n: number, total: number) => `${n} of ${total} candidates`,
        col: {
            name: "Candidate",
            logika: "GK & IoT",
            fitb: "FITB",
            debugging: "Code Tracing",
            livecode: "Live Coding",
            phase1: "Phase 1",
            total: "Total",
        },
        sortBy: (c: string) => `Sort by ${c}`,
        cutPending: "violation cut not decided yet",
        cutOf: (pct: number, was: number) => `cut ${pct}% from ${was} for violations`,
        flags: {
            absent: "never opened this part",
            empty: "every question was withdrawn",
            belum: "waiting for the judge",
            tanpa: "never reached Live Coding",
            rubrik: "a sheet no longer fits the rubric",
        },
        outOf: (n: number | string) => `out of ${n}`,
        finalize: "Finalise Scores",
        finalizeTitle: "Finalise All Scores?",
        finalizeBody:
            "Every candidate's scores and the question statistics are frozen. The Cutting board reads the frozen numbers. To fix a key or withdraw a question, unfreeze first and add a note.",
        finalizeNote: "Note (optional)",
        finalizeGo: "Finalise",
        force: "Force Finalise",
        forceTitle: "Force Finalise the Scores?",
        forceBody:
            "The scores are frozen although something still stops it (listed below). Scores that are not complete freeze as they are. Write who decided and why; the note is kept in the audit trail. You can still reopen them with Unfreeze.",
        forceNote: "Reason (required)",
        forceGo: "Force Finalise",
        forceHint: "Something still stops it. You can force it with a written reason.",
        unfreeze: "Unfreeze",
        unfreezeTitle: "Unfreeze the Scores?",
        unfreezeBody:
            "Scores are computed again from the answers, the keys and the withdrawn questions as they stand now. Write why it has to be opened.",
        unfreezeNote: "Reason",
        unfreezeGo: "Unfreeze",
        cancel: "Cancel",
        saving: "Saving...",
        done: "Scores finalised",
        opened: "Scores unfrozen",
        blockers: (b: FinalBlocker) =>
            b.kode === "ruang_terbuka"
                ? `${b.rooms} room(s) still running. Wait for them to finish.`
                : b.kode === "ruang_belum_selesai"
                  ? `${b.rooms} room(s) not closed with Finish yet.`
                  : b.kode === "potongan_menunggu"
                    ? `${b.seats} candidate(s) have a violation cut nobody has decided yet. Open the room, the candidate's seat, then Apply or Waive.`
                    : b.kode === "nilai_lc_kurang"
                      ? `${b.seats} candidate(s) still wait for the judge on Live Coding. Wait for the judge, or open the room, its Judge part, and press Close Queue.`
                      : b.kode === "slot_tanpa_ruang"
                        ? `${b.slots} Written Test evening(s) have candidates but no room yet.`
                        : b.kode === "peserta_tanpa_kursi"
                          ? `${b.candidates} candidate(s) on a Written Test slot have not sat in a test room.`
                          : "No candidate has sat in a test room yet.",
        errors: {
            nilai_final: "The scores are frozen. Unfreeze first.",
            sudah_final: "The scores are already final.",
            belum_final: "The scores are not final.",
            beku_lain: "Somebody unfroze and finalised the scores again. Close this and read the new ones first.",
            sudah_batal: "Somebody already voided this question.",
            tidak_batal: "Somebody already restored this question.",
            tidak_ada: "This question no longer exists.",
            perlu_catatan: "Write the note first.",
            tanpa_hak: "This part is for Akademik and the Ketua.",
            generic: "That did not work. Try again in a moment.",
        },
        statsLede:
            "N = candidates who opened the part and got this question, M = those who got it fully right. p = (M + 1) / (N + 2), weight w = 2 - p. Take a look at a question with a very low p, or a wrong option picked far more often than the key.",
        part: {
            logika: "GK and IoT Basics",
            fitb: "FITB",
            kodingan: "Coding",
            mikro: "Microcontroller",
        },
        allParts: "All Parts",
        statsEmpty: "No question is dealt yet.",
        scol: {
            q: "Question",
            n: "N",
            m: "M",
            p: "p",
            w: "w",
            wrong: "Most Picked Wrong",
            act: "Action",
        },
        wrongLine: (n: string) => `Line ${n}`,
        wrongBlank: (n: string) => `blank ${n}`,
        wrongCount: (n: number) => `${n} candidates`,
        check: "Check key",
        checkTip: "Many candidates answered and almost all got it wrong.",
        voided: "Withdrawn",
        voidIt: "Withdraw Question",
        unvoid: "Restore",
        voidTitle: "Withdraw This Question?",
        voidBody:
            "The question stops counting: scores are recomputed as if it was never dealt. Candidates who got it see 'This question was withdrawn'.",
        unvoidTitle: "Restore This Question?",
        unvoidBody: "The question counts in every candidate's score again.",
        voidNote: "Audit note",
        voidNotePh: "For example: the key for blank 2 is wrong, 'z' is also right.",
        voidDone: "Question withdrawn",
        unvoidDone: "Question restored",
        spreadLede: "How many candidates fall in each score range. Who is not scored yet is left out.",
        bin: (a: number, b: number, n: number) => `${a} to ${b}: ${n} candidates`,
        median: "Median",
        average: "Average",
        spreadNone: "No scores to draw yet.",
        table: "Show Table",
        hideTable: "Hide Table",
        singkat: {
            absent: "not opened",
            empty: "questions withdrawn",
            belum: "waiting for the judge",
            tanpa: "did not take part",
            rubrik: "needs a look",
        },
        perluCek: "Needs a Look",
        putuskan: "Decide the Cut",
        takCocok: "Nothing matches",
        takCocokIsi: "Change the search or the filter.",
        memuat: "Loading the scores",
        gagal: "The scores could not load",
        cobaLagi: "Try Again",
        cekKunci: "Check Key",
        baca: "How to Read the Numbers",
        peserta: (n: number) => `${n} candidates`,
        aturan: {
            judul: "Scoring Rules",
            kunci: "The Check Key Mark",
            persen: "Fewer got it right than",
            orang: "At least this many had the question",
            orangSatuan: (n: number) => `${n} candidates`,
            judge: "Waiting for the Judge",
            diam: "Counts as gone after a silence of",
            tutup: "The queue closes by itself after the room ends",
            detik: (n: number) => `${n} seconds`,
            menit: (n: number) => `${n} minutes`,
            disimpan: "Scoring rules saved.",
        },
    },
});
