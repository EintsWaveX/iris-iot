/**
 * Words of the Susulan offer: the card on the CaAs page and the Susulan card
 * under the Papan in Plotting (Wawancara and Mengajar). Plain wording, same
 * in the three languages.
 */
import type { Lang } from "../../lib/language";
import type { MakeupStage, MakeupState } from "../../lib/recruitment/interview/makeup";

interface MkWords {
    stage: Record<MakeupStage, string>;
    via: Record<"web" | "line" | "wa" | "telp" | "langsung" | "lain", string>;
    state: Record<MakeupState, string>;
    caas: {
        eyebrow: (stage: string) => string;
        offerTitle: string;
        offerBody: (day: string, from: string, to: string, by: string) => string;
        join: string;
        decline: string;
        askTitle: (stage: string) => string;
        askBody: string;
        askYes: string;
        cancel: string;
        joinedTitle: string;
        joinedBody: string;
        seatTitle: string;
        seatBody: string;
        hours: (a: string, b: string) => string;
        byPanitia: (via: string) => string;
        outTitle: string;
        outDeclined: string;
        outLate: string;
        outBody: string;
        sent: string;
        fail: string;
        late: string;
        done: string;
    };
    papan: {
        title: (stage: string) => string;
        lede: (day: string, from: string, to: string) => string;
        noDay: string;
        due: (when: string) => string;
        empty: string;
        emptyHint: string;
        /** Tes Tulis: who is listed is whoever never came to a finished room, not a sheet's case */
        emptyHintTulis: string;
        absentIn: (room: string, day: string) => string;
        why: Record<string, string>;
        offer: string;
        record: string;
        edit: string;
        reinstate: string;
        place: string;
        release: string;
        retract: string;
        retractTitle: (name: string) => string;
        retractBody: string;
        retractYes: string;
        placeTitle: string;
        placeDesc: (name: string) => string;
        slotLine: (room: string, when: string, taken: number, cap: number) => string;
        noSlots: string;
        trailUnanswered: (when: string) => string;
        trailDeclinedWeb: string;
        trailAnsweredWeb: string;
        trailRecorded: (via: string, by: string) => string;
        dlg: {
            catat: string;
            ubah: string;
            pulihkan: string;
            descRecord: (first: string) => string;
            descReinstate: (name: string, unanswered: boolean) => string;
            who: string;
            answer: string;
            join: string;
            cant: string;
            viaLabel: string;
            noteReq: string;
            noteOpt: string;
            noteReinstate: string;
            noteMin: string;
            logged: string;
            save: string;
            reinstateBtn: string;
            cancel: string;
        };
        toast: {
            offered: (name: string) => string;
            recorded: (name: string) => string;
            reinstated: (name: string) => string;
            placed: (name: string) => string;
            released: (name: string) => string;
            retracted: (name: string) => string;
            fail: string;
            err: Record<string, string>;
        };
    };
}

const ID: MkWords = {
    stage: { wawancara: "Wawancara", mengajar: "Tes Mengajar", tes_tulis: "Tes Tulis" },
    via: {
        web: "halamannya",
        line: "LINE",
        wa: "WhatsApp",
        telp: "telepon",
        langsung: "bertemu langsung",
        lain: "cara lain",
    },
    state: {
        tunggu: "Menunggu dikonfirmasi",
        tawar: "Ditawari, belum menjawab",
        ya: "Mau ikut, belum ditempatkan",
        ditempatkan: "Ditempatkan",
        mundur: "Mundur, Gugur",
    },
    caas: {
        eyebrow: (s) => `Susulan ${s}`,
        offerTitle: "Kamu ditawari Susulan",
        offerBody: (day, from, to, by) =>
            `Kamu belum bisa ikut di sesimu. Susulannya ${day}, ${from} sampai ${to} WIB. Panitia akan menempatkanmu dan memberi tahu jamnya di sini. Jawab sebelum ${by}.`,
        join: "Ikut Susulan",
        decline: "Tidak bisa ikut",
        askTitle: (s) => `Mundur dari ${s}?`,
        askBody:
            "Kalau kamu tidak ikut Susulan, perjalananmu berhenti di sini. Kamu tidak bisa membatalkannya sendiri.",
        askYes: "Ya, mundur",
        cancel: "Batal",
        joinedTitle: "Kamu ikut Susulan",
        joinedBody: "Jawabanmu diterima. Panitia akan menempatkanmu dan memberi tahu jamnya di sini.",
        seatTitle: "Jadwal Susulanmu",
        seatBody: "Datang tepat waktu dan bawa kartu mahasiswa.",
        hours: (a, b) => `${a} sampai ${b} WIB`,
        byPanitia: (via) => `Panitia mencatat jawabanmu lewat ${via}.`,
        outTitle: "Kamu tidak ikut Susulan",
        outDeclined: "Kamu mundur dari Susulan.",
        outLate: "Batas jawab sudah lewat dan kami belum menerima jawabanmu.",
        outBody: "Perjalananmu di tahap ini berhenti. Kalau ini keliru, hubungi Panitia lewat grup LINE.",
        sent: "Jawabanmu terkirim.",
        fail: "Jawabanmu belum terkirim. Coba lagi.",
        late: "Batas jawab sudah lewat. Hubungi Panitia.",
        done: "Kamu sudah menjawab.",
    },
    papan: {
        title: (s) => `Susulan ${s}`,
        lede: (day, from, to) =>
            `${day}, ${from} sampai ${to}. Panitia yang menempatkan. Yang absen ditawari setelah kamu mengonfirmasi alasannya.`,
        noDay: "Belum ada hari Susulan di Kalender, jadi belum ada yang bisa ditawari. Tambah acara Susulan dulu.",
        due: (when) =>
            `Jawaban paling lambat ${when} WIB (dari Template). Yang belum menjawab dianggap mundur, tapi kamu bisa mencatat jawaban dari chat atau memulihkannya.`,
        empty: "Tidak ada yang perlu Susulan",
        emptyHint: "CaAs yang tidak hadir dan punya izin muncul di sini setelah lembarnya mencatat kasus khusus.",
        emptyHintTulis: "CaAs yang punya kursi di ruang Tes Tulis yang sudah selesai tapi tidak masuk muncul di sini.",
        absentIn: (room, day) => `Absen di ${room}, ${day}`,
        why: {
            kuliah: "kuliah",
            rohani: "kegiatan rohani",
            sehat: "sakit",
            malang: "musibah",
            keluarga: "keluarga",
            tanpa: "tanpa alasan",
        },
        offer: "Konfirmasi dan Tawarkan",
        record: "Catat Jawaban",
        edit: "Ubah Jawaban",
        reinstate: "Pulihkan",
        place: "Tempatkan",
        release: "Lepas",
        retract: "Tarik Tawaran",
        retractTitle: (n) => `Tarik tawaran Susulan untuk ${n}?`,
        retractBody:
            "Tawaran, jawaban dan kursi Susulannya dihapus; dia kembali seperti sebelum ditawari dan bisa ditawari lagi. Kalau dia sudah melihat tawarannya, kabari dia.",
        retractYes: "Tarik Tawaran",
        placeTitle: "Tempatkan di Susulan",
        placeDesc: (name) => `Pilih slot Susulan untuk ${name}. Dia diberi tahu di halamannya.`,
        slotLine: (room, when, taken, cap) => `${room} · ${when} · ${taken}/${cap}`,
        noSlots: "Belum ada slot di hari Susulan. Buat dulu di tab Ruang.",
        trailUnanswered: (when) => `Tidak menjawab sampai ${when}: dianggap mundur.`,
        trailDeclinedWeb: "Menolak di halamannya.",
        trailAnsweredWeb: "Menjawab di halamannya.",
        trailRecorded: (via, by) => `Jawaban lewat ${via}, dicatat ${by}.`,
        dlg: {
            catat: "Catat Jawaban Susulan",
            ubah: "Ubah Jawaban Susulan",
            pulihkan: "Pulihkan CaAs ke Susulan",
            descRecord: (first) =>
                `Untuk CaAs yang menjawab lewat chat atau telepon, bukan lewat halamannya. ${first} ikut diberi tahu di halamannya.`,
            descReinstate: (name, unanswered) =>
                `${name} dianggap mundur ${unanswered ? "karena tidak menjawab sampai batas" : "setelah menolak"}. Memulihkan membuka Susulan lagi untuknya; tulis alasannya supaya tercatat.`,
            who: "Siapa",
            answer: "Jawabannya",
            join: "Ikut Susulan",
            cant: "Tidak bisa",
            viaLabel: "Lewat apa jawabannya masuk",
            noteReq: "Catatan (wajib)",
            noteOpt: "Catatan (boleh kosong)",
            noteReinstate: "Alasan memulihkan (wajib)",
            noteMin: "Tulis paling sedikit 8 karakter.",
            logged: "Tercatat: siapa yang mencatat, kapan, lewat apa, dan catatannya.",
            save: "Simpan Jawaban",
            reinstateBtn: "Pulihkan",
            cancel: "Batal",
        },
        toast: {
            offered: (n) => `Susulan ditawarkan ke ${n}.`,
            recorded: (n) => `Jawaban ${n} dicatat.`,
            reinstated: (n) => `${n} dipulihkan ke Susulan. Dia diberi tahu.`,
            placed: (n) => `${n} ditempatkan di Susulan. Dia diberi tahu.`,
            released: (n) => `${n} dilepas dari Susulan.`,
            retracted: (n) => `Tawaran untuk ${n} ditarik.`,
            fail: "Belum tersimpan. Coba lagi.",
            err: {
                bukan_susulan: "Lembarnya belum mencatat Susulan.",
                tanpa_hari_susulan: "Belum ada hari Susulan di Kalender.",
                sudah_ditawari: "CaAs ini sudah ditawari.",
                belum_ditawari: "CaAs ini belum ditawari.",
                tanpa_kursi: "CaAs ini tidak punya kursi di Susulan.",
                terkunci: "Hasil tahap ini sudah dikunci.",
                edisi_ditutup: "Edisi sudah ditutup.",
                penuh: "Slot itu penuh.",
                data_salah: "Isiannya belum lengkap.",
            },
        },
    },
};

const EN: MkWords = {
    stage: { wawancara: "Interview", mengajar: "Teaching Test", tes_tulis: "Written Test" },
    via: {
        web: "their page",
        line: "LINE",
        wa: "WhatsApp",
        telp: "phone call",
        langsung: "in person",
        lain: "another way",
    },
    state: {
        tunggu: "Waiting to be confirmed",
        tawar: "Offered, no answer yet",
        ya: "Wants it, not placed yet",
        ditempatkan: "Placed",
        mundur: "Declined, Gugur",
    },
    caas: {
        eyebrow: (s) => `${s} Makeup`,
        offerTitle: "You're offered the makeup",
        offerBody: (day, from, to, by) =>
            `You couldn't take your session. The makeup is ${day}, ${from} to ${to} WIB. Panitia will place you and tell you the time here. Answer before ${by}.`,
        join: "Join the Makeup",
        decline: "Can't come",
        askTitle: (s) => `Withdraw from the ${s}?`,
        askBody: "If you skip the makeup, your journey stops here. You can't undo this yourself.",
        askYes: "Yes, withdraw",
        cancel: "Cancel",
        joinedTitle: "You're in the makeup",
        joinedBody: "Your answer is in. Panitia will place you and tell you the time here.",
        seatTitle: "Your makeup slot",
        seatBody: "Come on time and bring your student card.",
        hours: (a, b) => `${a} to ${b} WIB`,
        byPanitia: (via) => `Panitia recorded your answer through ${via}.`,
        outTitle: "You're not in the makeup",
        outDeclined: "You withdrew from the makeup.",
        outLate: "The deadline passed and we didn't get an answer from you.",
        outBody: "Your journey in this stage stops here. If this is a mistake, talk to Panitia in the LINE group.",
        sent: "Your answer is sent.",
        fail: "Your answer didn't go through. Try again.",
        late: "The deadline passed. Talk to Panitia.",
        done: "You've already answered.",
    },
    papan: {
        title: (s) => `${s} Makeup`,
        lede: (day, from, to) =>
            `${day}, ${from} to ${to}. Panitia place people. An absentee is offered it once you confirm the reason.`,
        noDay: "There's no makeup day in the Calendar yet, so nobody can be offered it. Add a makeup event first.",
        due: (when) =>
            `Answers are due ${when} WIB (from the Template). Anyone who hasn't answered counts as withdrawn, but you can record an answer from a chat or reinstate them.`,
        empty: "Nobody needs the makeup",
        emptyHint: "Absentees with a valid reason show up here once their sheet records a special case.",
        emptyHintTulis: "Anyone with a seat in a finished Written Test room who never came shows up here.",
        absentIn: (room, day) => `Absent in ${room}, ${day}`,
        why: {
            kuliah: "class",
            rohani: "religious event",
            sehat: "ill",
            malang: "misfortune",
            keluarga: "family",
            tanpa: "no reason",
        },
        offer: "Confirm and Offer",
        record: "Record Answer",
        edit: "Edit Answer",
        reinstate: "Reinstate",
        place: "Place",
        release: "Release",
        retract: "Withdraw Offer",
        retractTitle: (n) => `Withdraw the makeup offer for ${n}?`,
        retractBody:
            "Their offer, answer and makeup seat are removed; they go back to how they were before the offer and can be offered again. If they already saw it, tell them.",
        retractYes: "Withdraw Offer",
        placeTitle: "Place in the Makeup",
        placeDesc: (name) => `Pick a makeup slot for ${name}. They're told on their page.`,
        slotLine: (room, when, taken, cap) => `${room} · ${when} · ${taken}/${cap}`,
        noSlots: "There's no slot on the makeup day yet. Make one in the Rooms tab first.",
        trailUnanswered: (when) => `Nobody answered by ${when}: counted as withdrawn.`,
        trailDeclinedWeb: "Declined on their page.",
        trailAnsweredWeb: "Answered on their page.",
        trailRecorded: (via, by) => `Answer through ${via}, recorded by ${by}.`,
        dlg: {
            catat: "Record the Makeup Answer",
            ubah: "Edit the Makeup Answer",
            pulihkan: "Reinstate the CaAs for the Makeup",
            descRecord: (first) =>
                `For a CaAs who answered through a chat app or a call instead of their page. ${first} is also told on their page.`,
            descReinstate: (name, unanswered) =>
                `${name} counts as withdrawn ${unanswered ? "because nobody answered by the deadline" : "after declining"}. Reinstating opens the makeup for them again; write why so it is logged.`,
            who: "Who",
            answer: "The answer",
            join: "Joins the Makeup",
            cant: "Can't come",
            viaLabel: "How the answer came in",
            noteReq: "Note (required)",
            noteOpt: "Note (optional)",
            noteReinstate: "Why you reinstate (required)",
            noteMin: "Write at least 8 characters.",
            logged: "Logged: who recorded it, when, through what, and the note.",
            save: "Save the Answer",
            reinstateBtn: "Reinstate",
            cancel: "Cancel",
        },
        toast: {
            offered: (n) => `Makeup offered to ${n}.`,
            recorded: (n) => `${n}'s answer is recorded.`,
            reinstated: (n) => `${n} was reinstated for the makeup. They're told.`,
            placed: (n) => `${n} placed in the makeup. They're told.`,
            released: (n) => `${n} released from the makeup.`,
            retracted: (n) => `The offer to ${n} is withdrawn.`,
            fail: "Not saved. Try again.",
            err: {
                bukan_susulan: "Their sheet doesn't say makeup.",
                tanpa_hari_susulan: "There's no makeup day in the Calendar yet.",
                sudah_ditawari: "This CaAs was already offered.",
                belum_ditawari: "This CaAs wasn't offered yet.",
                tanpa_kursi: "This CaAs has no seat in the makeup.",
                terkunci: "This stage's result is locked.",
                edisi_ditutup: "The edition is closed.",
                penuh: "That slot is full.",
                data_salah: "Something is missing.",
            },
        },
    },
};

export const MK = (lang: Lang): MkWords => (lang === "id" ? ID : EN);
