/** The words of the question template tab (mockup r4-template): the cards, the parameters, the rules. */
import { dict } from "../../../../lib/app";

interface TpWords {
    top: string;
    rubric: {
        top: string;
        title: string;
        hint: string;
        confirm: string;
        confirmed: string;
        add: string;
        sample: string;
        weight: string;
    };
    download: string;
    addQuestion: string;
    docTitle: (stage: string) => string;
    docParams: string;
    docQuestions: string;
    docMinutes: (n: number) => string;
    params: {
        title: string;
        hint: string;
        add: string;
        name: string;
        ind: string;
        del: string;
        one: string;
    };
    undo: string;
    rules: { title: string; hint: string };
    late: { name: string; hint: string };
    excuse: { name: string; hint: string };
    makeupDays: { name: string; hint: string };
    makeupHour: { name: string; hint: string };
    limits: { title: string; hint: string };
    cutLolos: { name: string; hint: string };
    cutRagu: { name: string; hint: string };
    wide: { name: string; hint: string };
    hide: { name: string; hint: string };
    minutes: { name: string; hint: string };
    maxMinutes: { name: string; hint: string };
    gap: { name: string; hint: string };
    pjOut: string;
    pjIn: string;
    weight: { name: string; hint: string };
    eg: { name: string; hint: string };
    sum: {
        cards: string;
        planned: string;
        special: string;
        hint: (min: string, max: string) => string;
    };
    other: string;
    up: string;
    down: string;
    edit: string;
    q: {
        text: string;
        hint: string;
        hintPh: string;
        minutes: string;
        param: string;
        group: string;
        shown: string;
        all: string;
        fm: string;
        lab: string;
        del: string;
        special: string;
        reveal: string;
    };
    groups: {
        title: string;
        hint: string;
        add: string;
        name: string;
        cards: (n: number) => string;
        del: string;
        inUse: string;
        full: string;
    };
    /** The interview workbook's additions (22 Nov 2026) */
    wb: {
        prio: string;
        prios: { wajib: string; penting: string; lewat: string };
        noPrio: string;
        a24: string;
        te: string;
        weights: {
            title: string;
            intro: string;
            share: (pct: number) => string;
        };
        outdated: string;
        floor: { name: string; hint: string };
        flag: { title: string; hint: string; on: string; keys: string; max: string };
        many: { name: string; hint: string };
        jago: { name: string; hint: string };
        tags: {
            title: string;
            hint: string;
            red: string;
            plus: string;
            add: string;
            del: string;
            label: string;
        };
    };
    dur: (min: number) => string;
}

export const TP = dict<TpWords>({
    id: {
        top: "Pewawancara memakai daftar ini di lembar mereka. Mereka boleh menambah kartu sendiri, yang tidak mengubah template dan hanya terlihat olehnya.",
        download: "Download Template",
        addQuestion: "Tambah Pertanyaan",
        rubric: {
            top: "Penguji memakai ini di lembar mereka. Perubahan muncul di lembar berikutnya yang dibuka; lembar yang sudah terkirim tidak berubah.",
            title: "Baris Rubrik",
            hint: "Tiap baris punya kesimpulan bersama dan tingkat 1 sampai 5 di lembar. Barisnya masih contoh sampai kamu mengubah atau menetapkannya.",
            confirm: "Tetapkan Rubrik",
            confirmed: "Rubrik ditetapkan. Tanda Contoh hilang dari lembar.",
            add: "Tambah Baris",
            sample: "Contoh",
            weight: "Bobot",
        },
        docTitle: (s) => `Template Pertanyaan ${s}`,
        docParams: "Parameter Penilaian",
        docQuestions: "Daftar Pertanyaan",
        docMinutes: (n) => `${n} menit`,
        params: {
            title: "Parameter Penilaian",
            hint: "Tiap parameter punya kesimpulan bersama dan tingkat 1 sampai 5 di lembar. Yang tampil di sini mengikuti template acuan; ubah sesuai kebutuhan.",
            add: "Tambah Parameter",
            name: "Nama",
            ind: "Indikator, pisahkan dengan koma",
            del: "Hapus",
            one: "Paling sedikit satu parameter",
        },
        undo: "Urungkan",
        rules: {
            title: "Aturan Terlambat dan Susulan",
            hint: "Dipakai oleh Kasus Khusus di lembar. Perubahan muncul di lembar berikutnya yang dibuka.",
        },
        late: { name: "Toleransi terlambat", hint: "menit, tanpa tambahan waktu (bawaan 10)" },
        excuse: { name: "Izin paling lambat", hint: "menit sebelum sesi dimulai" },
        makeupDays: { name: "Jawab Susulan paling lambat", hint: "hari sebelum hari Susulan" },
        makeupHour: { name: "Jam batas jawab Susulan", hint: "WIB, 0 sampai 23" },
        limits: {
            title: "Batas Keputusan dan Waktu",
            hint: "Nilai rata-rata di atas batas ini menjadi usulan Fix Lolos atau Ragu-ragu. Perubahan dicatat.",
        },
        cutLolos: { name: "Fix Lolos mulai", hint: "rata-rata dari 100" },
        cutRagu: { name: "Ragu-ragu mulai", hint: "rata-rata dari 100" },
        wide: {
            name: "Tandai bila nilai dua penguji beda jauh",
            hint: "Selisih skor dua penguji, dari 100. Segini atau lebih, barisnya ditandai selisih besar dan masuk filter Selisih.",
        },
        hide: {
            name: "Sembunyikan nilai teman sampai semua kirim",
            hint: "Nyala: pewawancara tidak bisa melihat tingkat nilai pasangannya sebelum semua lembar terkirim, supaya tidak saling terpengaruh.",
        },
        minutes: { name: "Menit per sesi", hint: "rencana satu sesi" },
        maxMinutes: { name: "Batas maksimal", hint: "menit, sesi dihentikan" },
        gap: { name: "Jeda antar giliran", hint: "menit" },
        pjOut: "PJ luar ruangan",
        pjIn: "PJ dalam ruangan",
        weight: { name: "Bobot", hint: "makin besar, makin berpengaruh ke skor" },
        eg: { name: "Contoh kesimpulan", hint: "tampil sebagai petunjuk di lembar" },
        sum: {
            cards: "kartu",
            planned: "menit rencana, tanpa kartu khusus",
            special: "kartu khusus",
            hint: (a, b) =>
                `Satu shift ${a} dan paling lama ${b}. Kartu khusus hanya muncul untuk CaAs yang tidak ikut atau telat First Meet, mendaftar lab lain, angkatan 24 yang mengambil mata kuliah IoT, atau Elektro yang mengambil praktikum IoT.`,
        },
        other: "Lainnya",
        up: "Naikkan",
        down: "Turunkan",
        edit: "Ubah",
        q: {
            text: "Pertanyaan",
            hint: "Petunjuk untuk pewawancara",
            hintPh: "Boleh kosong",
            minutes: "Menit",
            param: "Parameter",
            group: "Kelompok",
            shown: "Muncul untuk",
            all: "Semua CaAs",
            fm: "Tidak ikut atau telat First Meet",
            lab: "Mendaftar lab lain",
            del: "Hapus",
            special: "Khusus",
            reveal: "Tampilkan nilai tes asli di kartu ini",
        },
        groups: {
            title: "Bagian",
            hint: "Bagian mengelompokkan kartu di lembar pewawancara. Menggeser bagian ikut menggeser kartunya. Bagian baru bisa dipakai lewat menu Kelompok di tiap kartu.",
            add: "Tambah Bagian",
            name: "Nama bagian",
            cards: (n) => `${n} kartu`,
            del: "Hapus",
            inUse: "Pindahkan dulu kartunya ke bagian lain.",
            full: "Jumlah bagian sudah maksimal.",
        },
        wb: {
            prio: "Prioritas",
            prios: { wajib: "Wajib", penting: "Penting", lewat: "Bisa dilewati" },
            noPrio: "Tanpa prioritas",
            a24: "Angkatan 24 yang mengambil mata kuliah IoT",
            te: "Teknik Elektro yang mengambil praktikum IoT",
            weights: {
                title: "Bobot dan contoh kesimpulan",
                intro: "Bobot: seberapa besar parameter ini mempengaruhi skor (makin besar, makin berpengaruh). Contoh kesimpulan: kalimat abu-abu di kotak kesimpulan lembar sebagai petunjuk cara menulis. Hanya contoh, tidak tersimpan sebagai jawaban.",
                share: (pct) => `${pct}% dari skor`,
            },
            outdated:
                "Template yang tersimpan lebih lama dari bawaan terbaru (bobot, red flag, prioritas kartu, catatan khusus). Tekan Kembalikan Bawaan untuk memakai yang terbaru; perubahanmu yang sekarang akan hilang.",
            floor: {
                name: "Skor dihitung dari nol",
                hint: "Nyala: skor = bobot × level ÷ level tertinggi, jadi level 1 dari 5 bernilai 20. Mati: level terendah bernilai 0.",
            },
            flag: {
                title: "Red flag",
                hint: "Kalau salah satu penguji menilai parameter ini rendah, hasil Fix Lolos ditahan di Ragu-ragu supaya dibahas panitia dulu.",
                on: "Pakai red flag",
                keys: "Parameter yang dicek",
                max: "Dianggap rendah bila level sama dengan atau di bawah",
            },
            many: {
                name: "Banyak masalah mulai",
                hint: "Jumlah catatan merah yang membuat label Banyak masalah.",
            },
            jago: {
                name: "Jago mulai",
                hint: "Jumlah nilai plus yang membuat label Jago, bila tidak ada catatan merah.",
            },
            tags: {
                title: "Catatan khusus",
                hint: "Daftar centang yang diisi panitia untuk tiap CaAs. Label Jago, Perlu perhatian, Banyak masalah atau Standar muncul dari jumlah centang.",
                red: "Catatan merah",
                plus: "Nilai plus",
                add: "Tambah",
                del: "Hapus",
                label: "Nama",
            },
        },
        dur: (m) => {
            const h = Math.floor(m / 60);
            const r = Math.round(m % 60);
            return h ? `${h} jam${r ? ` ${r} menit` : ""}` : `${r} menit`;
        },
    },
    en: {
        top: "Interviewers use this list in their sheet. They may add cards of their own, which don't change the template and only they see.",
        download: "Download Template",
        addQuestion: "Add Question",
        rubric: {
            top: "Examiners use this in their sheet. A change shows on the next sheet that opens; sheets already sent don't change.",
            title: "Rubric Rows",
            hint: "Each row gets a shared conclusion and a 1 to 5 level on the sheet. The rows are samples until you change or confirm them.",
            confirm: "Confirm Rubric",
            confirmed: "Rubric confirmed. The Sample tag leaves the sheets.",
            add: "Add Row",
            sample: "Sample",
            weight: "Weight",
        },
        docTitle: (s) => `${s} Question Template`,
        docParams: "Scoring Parameters",
        docQuestions: "Questions",
        docMinutes: (n) => `${n} minutes`,
        params: {
            title: "Scoring Parameters",
            hint: "Each parameter gets a shared conclusion and a 1 to 5 level on the sheet. What shows here follows the reference template; change it to what you need.",
            add: "Add Parameter",
            name: "Name",
            ind: "Indicators, separated by commas",
            del: "Delete",
            one: "At least one parameter",
        },
        undo: "Undo",
        rules: {
            title: "Late and Makeup Rules",
            hint: "Used by Special Case on the sheet. A change shows on the next sheet that opens.",
        },
        late: { name: "Late grace period", hint: "minutes, with no extra time (10 by default)" },
        excuse: { name: "Excuse deadline", hint: "minutes before the session starts" },
        makeupDays: { name: "Answer the makeup by", hint: "days before the makeup day" },
        makeupHour: { name: "Makeup answer hour", hint: "WIB, 0 to 23" },
        limits: {
            title: "Verdict Limits and Time",
            hint: "An average above these limits becomes a suggested Fix Lolos or Undecided. Changes are logged.",
        },
        cutLolos: { name: "Fix Lolos from", hint: "average out of 100" },
        cutRagu: { name: "Undecided from", hint: "average out of 100" },
        wide: {
            name: "Flag when the two examiners' scores are far apart",
            hint: "The gap between the two examiners' scores, out of 100. At this gap or more, the row is marked as a big gap and shows under the Gap filter.",
        },
        hide: {
            name: "Hide a partner's levels until everyone has sent",
            hint: "On: an examiner cannot see their partner's levels before all sheets are sent, so neither is swayed.",
        },
        minutes: { name: "Minutes per session", hint: "plan for one session" },
        maxMinutes: { name: "Maximum time", hint: "minutes, the session is stopped" },
        gap: { name: "Changeover between turns", hint: "minutes" },
        pjOut: "PJ outside the room",
        pjIn: "PJ inside the room",
        weight: { name: "Weight", hint: "the higher, the more it counts in the score" },
        eg: { name: "Example conclusion", hint: "shown as the hint on the sheet" },
        sum: {
            cards: "cards",
            planned: "planned minutes, without special cards",
            special: "special cards",
            hint: (a, b) =>
                `A shift is ${a}, ${b} at most. Special cards only show for CaAs who missed or were late to First Meet, applied to another lab, are angkatan 24 taking the IoT course, or are Elektro taking the IoT practicum.`,
        },
        other: "Other",
        up: "Move up",
        down: "Move down",
        edit: "Edit",
        q: {
            text: "Question",
            hint: "Hint for the interviewer",
            hintPh: "Can be empty",
            minutes: "Minutes",
            param: "Parameter",
            group: "Group",
            shown: "Shown to",
            all: "Every CaAs",
            fm: "Missed or late for First Meet",
            lab: "Applying to another lab",
            del: "Delete",
            special: "Special",
            reveal: "Show the real test scores on this card",
        },
        groups: {
            title: "Sections",
            hint: "Sections group the cards in the interviewer sheet. Moving a section moves its cards. Use the Group menu on each card to put it in a new section.",
            add: "Add Section",
            name: "Section name",
            cards: (n) => `${n} ${n === 1 ? "card" : "cards"}`,
            del: "Delete",
            inUse: "Move its cards to another section first.",
            full: "The section limit is reached.",
        },
        wb: {
            prio: "Priority",
            prios: { wajib: "Must ask", penting: "Important", lewat: "Can skip" },
            noPrio: "No priority",
            a24: "Angkatan 24 taking the IoT course",
            te: "Teknik Elektro taking the IoT practicum",
            weights: {
                title: "Weight and example conclusion",
                intro: "Weight: how much this parameter counts toward the score (bigger counts more). Example conclusion: the grey sentence in the sheet's conclusion box that shows how to write one. It is only a hint and is never saved as an answer.",
                share: (pct) => `${pct}% of the score`,
            },
            outdated:
                "The saved template is older than the latest default (weights, red flag, card priority, special notes). Press Restore Defaults to use the latest; your current changes will be lost.",
            floor: {
                name: "Score counts from zero",
                hint: "On: score = weight × level ÷ top level, so level 1 of 5 is worth 20. Off: the lowest level is worth 0.",
            },
            flag: {
                title: "Red flag",
                hint: "If any examiner rates one of these parameters low, a Fix Pass is held at Undecided so the committee talks about it first.",
                on: "Use a red flag",
                keys: "Parameters checked",
                max: "Counts as low at or below level",
            },
            many: {
                name: "Many problems from",
                hint: "How many red notes make the label Many problems.",
            },
            jago: {
                name: "Standout from",
                hint: "How many plus points make the label Standout, when there is no red note.",
            },
            tags: {
                title: "Special notes",
                hint: "The checklists the committee fills in for each CaAs. The label Standout, Needs attention, Many problems or Standard comes from how many are ticked.",
                red: "Red notes",
                plus: "Plus points",
                add: "Add",
                del: "Delete",
                label: "Name",
            },
        },
        dur: (m) => {
            const h = Math.floor(m / 60);
            const r = Math.round(m % 60);
            return h ? `${h} hour${h > 1 ? "s" : ""}${r ? ` ${r} minutes` : ""}` : `${r} minutes`;
        },
    },
});
