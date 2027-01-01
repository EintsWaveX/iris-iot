/** The words of the console that v1's `RG[lang].con` does not have (phase 3i). */
import { dict } from "../../../../../lib/app";

/** What a line of the activity may name. */
interface IsiBaris {
    caas: string;
    part: string;
    /** null: a violation that is not over */
    ms: number | null;
    /** The seat is out on this violation now */
    masih: boolean;
    /** `ms` as whole minutes, and as a clock */
    menit: number;
    lama: string;
    pct: number;
    putusan: unknown;
    ya: boolean;
    jenis: string;
    tingkat: number;
}

const ID = {
    tahan: (x: string) => `Tahan untuk ${x}`,
    jam: {
        belum: "Belum dimulai",
        belumIsi: "Kandidat bisa check-in setelah ruang dibuka.",
        siapIsi: (n: number, dari: number) => `${n} dari ${dari} sudah masuk.`,
        berikut: (p: string) => `Berikutnya ${p}`,
        sampai: (j: string) => `Selesai sekitar ${j}`,
        lewat: (m: number) => `Lewat ${m} menit dari anggaran`,
        habis: "Menunggu kursi yang masih punya waktu.",
        undian: "Kursi yang belum memutar diundi otomatis saat dimulai.",
        selesai: "Selesai",
        lewati: "Lewati",
    },
    judge: {
        siap: "Judge siap",
        belum: "Judge belum siap",
        belumIsi: "PC Lab belum menjawab. Kiriman peserta menunggu dan dinilai begitu judge hidup lagi. Cek PC Lab.",
        tutup: "Tutup Antrean",
        tutupTanya: "Tutup antrean judge?",
        tutupIsi: (n: number) =>
            `${n} kiriman di ruang ini masih menunggu judge. Kalau ditutup, kiriman itu bernilai 0 supaya Finalkan tidak tertahan. Selama nilai belum difinalkan, kamu masih bisa menilainya ulang.`,
        sendiri: (m: number) =>
            `Yang masih menunggu ditutup sendiri ${m} menit setelah ruang selesai atau dinilai ulang.`,
        ditutup: (n: number) => `${n} kiriman ditutup.`,
        macet: (n: number) => `${n} kiriman tidak dinilai karena judge tidak menjawab.`,
        ulang: "Nilai Ulang",
        diulang: (n: number) => `${n} kiriman masuk antrean lagi.`,
        peserta: "Peserta",
        soal: "Test lolos per soal",
        nilai: (cap: string) => `Nilai, dari ${cap}`,
        kursi: (n: number) => `Kursi ${n}`,
        draf: (n: number) => `${n} kode belum dikirim`,
        menunggu: "menunggu judge",
        tanpaSoal: "belum dapat soal",
        tanpaKirim: "belum ada kiriman",
        hilang: (n: number) => `${n} tidak dinilai`,
        potong: (pct: number, kali: number) => `dipotong ${pct}% karena ${kali} Submit gagal`,
        kosong: "Belum ada kursi di ruang ini",
        memuat: "Memuat Judge",
        gagal: "Judge belum bisa dimuat",
        cobaLagi: "Coba Lagi",
    },
    waktu: {
        tombol: "Ubah Waktu",
        judul: "Ubah Waktu Ruang",
        sub: "Berlaku untuk semua kursi di bagian ini.",
        kini: "Sisa sekarang",
        baru: "Menjadi",
        sendiri: "Atur sendiri, dalam detik",
        kurang: "Kurangi",
        tambah: "Tambah",
        simpan: "Simpan",
        detik: "detik",
        selesai: "Waktu ruang diubah.",
    },
    /** Refusals this screen words better than the Master's own list */
    tolak: {
        nilai_final: "Nilai Tes Tulis sudah difinalkan. Buka kembali dulu di Penilaian.",
        ruang_ada_jawaban: "Kursi ini sudah menyimpan jawaban, jadi tidak bisa direset setelah tes selesai.",
        jendela_tutup: "Acaranya belum mulai, jadi belum bisa sign in.",
    } as Record<string, string>,
    kursi: {
        judul: "Kursi",
        masuk: "Sudah masuk",
        menunggu: "Menunggu",
        ikut: "Mengikuti tes",
        absen: "Tidak hadir",
        belum: (x: string) => `Belum: ${x}`,
        langkah: ["layar penuh", "sambungan", "nama"],
        ringkas: (masuk: number, dari: number) => `${masuk} dari ${dari} masuk`,
        kerja: (n: number) => `${n} mengerjakan`,
        kumpul: (n: number) => `${n} sudah mengumpulkan`,
        tambah: (m: number, sisa: string | null) => `+${m} menit${sisa ? `, sisa ${sisa}` : ""}`,
        putuskan: "Perlu keputusan",
        maju: (a: number, n: number) => `${a} dari ${n} terjawab`,
    },
    panggil: {
        judul: (n: string) => `${n} memanggil Asisten`,
        isi: (no: number, d: string) => `Kursi ${no}, ${d} yang lalu.`,
        lihat: "Lihat Kursi",
        datang: "Aku Datang",
    },
    akt: {
        judul: "Aktivitas",
        kosong: "Belum ada aktivitas.",
        semua: "Tampilkan Semua",
        ringkas: "Tampilkan Sedikit",
        dibaca: "Tandai Dibaca",
        baru: "Baru",
        lain: (o: string) => `${o} mengubah ruang`,
        baris: {
            open: (o) => `${o} membuka ruang`,
            start: (o, x) => `${o} memulai ${x.part}`,
            pause: (o, x) => `${o} menjeda ${x.part}`,
            resume: (o, x) => `${o} melanjutkan ${x.part}`,
            skip: (o, x) => `${o} mengakhiri ${x.part}`,
            reopen: (o, x) => `${o} membuka ulang ${x.part}, +${x.menit} menit`,
            time: (o, x) => `${o} ${(x.ms ?? 0) < 0 ? "mengurangi" : "menambah"} waktu ruang ${x.lama}`,
            "seat-time": (o, x) => `${o} memberi ${x.caas} ${x.menit} menit`,
            finish: (o) => `${o} menyelesaikan ruang`,
            reroll: (o, x) => `${o} mengundi ulang soal ${x.caas}`,
            claim: (o) => `${o} jadi Master`,
            ask: (o) => `${o} minta jadi Master`,
            give: (o) => `${o} menyerahkan Master`,
            decline: (o) => `${o} menolak permintaan Master`,
            release: (o) => `${o} melepas Master`,
            panggil: (_, x) => `${x.caas} memanggil Asisten`,
            datang: (o, x) => `${o} mendatangi ${x.caas}`,
            tahan: (o, x) => `${o} menahan ${x.caas}`,
            lepas: (o, x) => `${o} melepas ${x.caas}${x.menit ? `, ${x.menit} menit dikembalikan` : ""}`,
            maafkan: (o, x) =>
                `${o} ${x.ya ? "memaafkan satu pelanggaran" : "menghitung lagi satu pelanggaran"} ${x.caas}`,
            potongan: (o, x) =>
                x.putusan === "applied"
                    ? `${o} memotong ${x.part} ${x.caas} ${x.pct}%`
                    : x.putusan === "waived"
                      ? `${o} membebaskan ${x.caas} dari potongan ${x.part}`
                      : `${o} membatalkan keputusan potongan ${x.part} ${x.caas}`,
            kejadian: (_, x) =>
                `${x.caas}: ${x.jenis}, ${x.ms === null ? (x.masih ? "masih keluar" : "tidak tercatat kembali") : `keluar ${x.lama}`}`,
            peringatan: (_, x) => `${x.caas} mendapat peringatan tingkat ${x.tingkat}`,
            pesan: (o, x) => `${o} mengirim pesan ke ${x.caas}`,
        } as Record<string, (oleh: string, x: IsiBaris) => string>,
    },
    lembar: {
        tab: { kursi: "Kursi", langgar: "Pelanggaran", catatan: "Catatan" },
        tabs: "Bagian lembar kursi",
        tutup: "Tutup",
        beri: (m: number) => `Beri +${m} Menit`,
        pesan: "Kirim Pesan",
        pesanIsi: "Pesan untuk kursi ini",
        terkirim: "Pesan terkirim.",
        alasan: "Alasan, boleh kosong",
        lainnya: "Lainnya",
        kosong: "Belum ada pelanggaran.",
        ulang: (pct: number, saran: number) =>
            `Sudah diputuskan ${pct}% saat sarannya ${saran}%. Ada pelanggaran baru, jadi putuskan lagi.`,
        takKembali: "tidak tercatat kembali",
        catatanKu: "Catatanku",
        simpanSendiri: "Tersimpan sendiri saat kamu pindah dari kotak ini.",
        belum: "Belum tersimpan",
        tersimpan: "Tersimpan",
        sepi: "Belum ada catatan dari pengawas lain.",
    },
    usai: {
        judul: "Ruang Selesai",
        hadir: "Hadir",
        absen: "Tidak hadir",
        kejadian: "Kejadian",
        sisa: "Sisa waktu rata-rata",
        menit: (n: number) => `${n} menit`,
    },
    atur: {
        judul: "Atur Konsol",
        sub: "Pilihan cepat di Konsol, untuk semua ruang tes.",
        pisah: (maks: number) => `Pisahkan dengan koma. 1 sampai ${maks}, paling banyak 6 angka.`,
        kursiMenit: "Tambahan waktu satu kursi, dalam menit",
        ulangMenit: "Tambahan waktu saat Buka Ulang, dalam menit",
        ruangDetik: "Langkah waktu ruang, dalam detik",
        pesan: "Pesan siap pakai",
        pesanIsi: "Satu pesan per baris, paling banyak 8. Kosong berarti pesan bawaan.",
        salah: (maks: number) => `Isi dengan angka 1 sampai ${maks}, paling banyak 6, tidak ada yang sama.`,
        pesanSalah: "Paling banyak 8 pesan, masing-masing 300 karakter.",
        alasan: "Alasan undi ulang soal",
        alasanIsi: "Satu alasan per baris, paling banyak 8. Kosong berarti alasan bawaan.",
        alasanSalah: "Paling banyak 8 alasan, masing-masing 100 karakter.",
        disimpan: "Pilihan Konsol disimpan.",
        cek: "Belum disimpan. Perbaiki isian yang ditandai.",
    },
};
type KonsolT = typeof ID;

const EN: KonsolT = {
    tahan: (x) => `Hold to ${x}`,
    jam: {
        belum: "Not started",
        belumIsi: "Candidates can check in once the room is open.",
        siapIsi: (n, dari) => `${n} of ${dari} are in.`,
        berikut: (p) => `Next: ${p}`,
        sampai: (j) => `Ends around ${j}`,
        lewat: (m) => `${m} minutes over the budget`,
        habis: "Waiting for the seats that still have time.",
        undian: "Seats that did not spin are drawn when it starts.",
        selesai: "Finish",
        lewati: "Skip",
    },
    judge: {
        siap: "Judge ready",
        belum: "Judge not ready",
        belumIsi:
            "The lab PC does not answer. What candidates send waits and is judged as soon as the judge is back. Check the lab PC.",
        tutup: "Close Queue",
        tutupTanya: "Close the judge queue?",
        tutupIsi: (n) =>
            `${n} submission(s) in this room still wait for the judge. Closing them makes them worth 0, so finalising is not held up. Until the scores are final you can still judge them again.`,
        sendiri: (m) =>
            `What still waits is closed by itself ${m} minutes after the room ends or it was sent to be judged again.`,
        ditutup: (n) => `${n} submission(s) closed.`,
        macet: (n) => `${n} submission(s) were not judged because the judge did not answer.`,
        ulang: "Judge Again",
        diulang: (n) => `${n} submission(s) wait in the queue again.`,
        peserta: "Candidate",
        soal: "Tests passed per problem",
        nilai: (cap) => `Score, out of ${cap}`,
        kursi: (n) => `Seat ${n}`,
        draf: (n) => `${n} program(s) not sent`,
        menunggu: "waiting for the judge",
        tanpaSoal: "no problems dealt yet",
        tanpaKirim: "nothing sent yet",
        hilang: (n) => `${n} not judged`,
        potong: (pct, kali) => `${pct}% off for ${kali} failed Submit(s)`,
        kosong: "No seats in this room yet",
        memuat: "Loading the judge",
        gagal: "The judge could not load",
        cobaLagi: "Try Again",
    },
    waktu: {
        tombol: "Change the Time",
        judul: "Change the Room's Time",
        sub: "For every seat in this part.",
        kini: "Left now",
        baru: "Becomes",
        sendiri: "Your own number, in seconds",
        kurang: "Take Off",
        tambah: "Add",
        simpan: "Save",
        detik: "seconds",
        selesai: "The room's time was changed.",
    },
    tolak: {
        nilai_final: "The Tes Tulis scores are final. Reopen them in Scores first.",
        ruang_ada_jawaban: "This seat holds answers, so it cannot be reset after the test.",
        jendela_tutup: "The event has not started, so nobody can sign in yet.",
    },
    kursi: {
        judul: "Seats",
        masuk: "Checked in",
        menunggu: "Waiting",
        ikut: "Took the test",
        absen: "Absent",
        belum: (x) => `Missing: ${x}`,
        langkah: ["full screen", "connection", "name"],
        ringkas: (masuk, dari) => `${masuk} of ${dari} are in`,
        kerja: (n) => `${n} working`,
        kumpul: (n) => `${n} handed in`,
        tambah: (m, sisa) => `+${m} minutes${sisa ? `, ${sisa} left` : ""}`,
        putuskan: "Needs a decision",
        maju: (a, n) => `${a} of ${n} answered`,
    },
    panggil: {
        judul: (n) => `${n} is calling an Assistant`,
        isi: (no, d) => `Seat ${no}, ${d} ago.`,
        lihat: "Show Seat",
        datang: "I'm on My Way",
    },
    akt: {
        judul: "Activity",
        kosong: "Nothing has happened yet.",
        semua: "Show All",
        ringkas: "Show Fewer",
        dibaca: "Mark as Read",
        baru: "New",
        lain: (o) => `${o} changed the room`,
        baris: {
            open: (o) => `${o} opened the room`,
            start: (o, x) => `${o} started ${x.part}`,
            pause: (o, x) => `${o} paused ${x.part}`,
            resume: (o, x) => `${o} resumed ${x.part}`,
            skip: (o, x) => `${o} ended ${x.part}`,
            reopen: (o, x) => `${o} reopened ${x.part}, +${x.menit} minutes`,
            time: (o, x) =>
                `${o} ${(x.ms ?? 0) < 0 ? "took" : "added"} ${x.lama} ${(x.ms ?? 0) < 0 ? "off" : "to"} the room's time`,
            "seat-time": (o, x) => `${o} gave ${x.caas} ${x.menit} minutes`,
            finish: (o) => `${o} finished the room`,
            reroll: (o, x) => `${o} dealt ${x.caas} another problem`,
            claim: (o) => `${o} became Master`,
            ask: (o) => `${o} asked to be Master`,
            give: (o) => `${o} handed over Master`,
            decline: (o) => `${o} declined the Master request`,
            release: (o) => `${o} let go of Master`,
            panggil: (_, x) => `${x.caas} called an Assistant`,
            datang: (o, x) => `${o} went to ${x.caas}`,
            tahan: (o, x) => `${o} held ${x.caas}`,
            lepas: (o, x) => `${o} released ${x.caas}${x.menit ? `, ${x.menit} minutes given back` : ""}`,
            maafkan: (o, x) => `${o} ${x.ya ? "forgave" : "counted again"} a violation of ${x.caas}`,
            potongan: (o, x) =>
                x.putusan === "applied"
                    ? `${o} cut ${x.caas}'s ${x.part} by ${x.pct}%`
                    : x.putusan === "waived"
                      ? `${o} waived the ${x.part} cut of ${x.caas}`
                      : `${o} took back the decision on ${x.caas}'s ${x.part} cut`,
            kejadian: (_, x) =>
                `${x.caas}: ${x.jenis}, ${x.ms === null ? (x.masih ? "still away" : "not seen coming back") : `away ${x.lama}`}`,
            peringatan: (_, x) => `${x.caas} got a level ${x.tingkat} warning`,
            pesan: (o, x) => `${o} sent ${x.caas} a message`,
        },
    },
    lembar: {
        tab: { kursi: "Seat", langgar: "Violations", catatan: "Notes" },
        tabs: "Parts of the seat sheet",
        tutup: "Close",
        beri: (m) => `Give +${m} Minutes`,
        pesan: "Send a Message",
        pesanIsi: "A message for this seat",
        terkirim: "Message sent.",
        alasan: "Reason, may be empty",
        lainnya: "More",
        kosong: "No violations yet.",
        ulang: (pct, saran) =>
            `Decided at ${pct}% when ${saran}% was suggested. There are new violations, so decide again.`,
        takKembali: "not seen coming back",
        catatanKu: "My note",
        simpanSendiri: "Saves itself when you leave this box.",
        belum: "Not saved yet",
        tersimpan: "Saved",
        sepi: "No notes from other proctors yet.",
    },
    usai: {
        judul: "Room Finished",
        hadir: "Present",
        absen: "Absent",
        kejadian: "Violations",
        sisa: "Average time left",
        menit: (n) => `${n} minutes`,
    },
    atur: {
        judul: "Set Up the Console",
        sub: "The console's quick choices, for every test room.",
        pisah: (maks) => `Separate them with commas. 1 to ${maks}, at most 6 numbers.`,
        kursiMenit: "Extra time for one seat, in minutes",
        ulangMenit: "Extra time when a part is reopened, in minutes",
        ruangDetik: "Steps of the room's time, in seconds",
        pesan: "Ready-made messages",
        pesanIsi: "One message per line, at most 8. Empty means the built-in ones.",
        salah: (maks) => `Use numbers from 1 to ${maks}, at most 6, none twice.`,
        pesanSalah: "At most 8 messages of 300 characters each.",
        alasan: "Reasons to deal another problem",
        alasanIsi: "One reason per line, at most 8. Empty means the built-in ones.",
        alasanSalah: "At most 8 reasons of 100 characters each.",
        disimpan: "The console's choices were saved.",
        cek: "Not saved. Correct the marked fields.",
    },
};

export const KO = dict({ id: ID, en: EN });
