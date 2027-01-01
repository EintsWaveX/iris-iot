/** The words of Penilaian and Lembarku (mockup r4-nilai): the tally, the table, the Rincian, Rata-Rata per Penguji. */
import { dict } from "../../../../lib/app";

interface PnWords {
    /** What differs per stage: the tally sentence, the absent label, the last sort tab, the context column */
    stage: Record<"mengajar" | "tubes", { hint: string; absent: string; ctx: string | null }>;
    sample: string;
    cuttingOf: { wawancara: string; mengajar: string; tubes: string };
    tally: {
        sheetsIn: string;
        wide: (n: number) => string;
        ragu: string;
        waiting: string;
        absent: string;
        hint: string;
    };
    search: string;
    searchAria: string;
    filterLabel: string;
    filters: {
        all: string;
        wide: (n: number) => string;
        ragu: (n: number) => string;
        waiting: (n: number) => string;
        absent: (n: number) => string;
    };
    sorts: { rata: string; sebar: string; slot: string };
    count: (a: number, b: number) => string;
    xlsx: string;
    empty: string;
    cols: {
        cand: string;
        sheets: string;
        mean: string;
        spread: string;
        gap: string;
        verdict: string;
        tes: string;
        details: string;
    };
    notYet: string;
    openSheet: (n: string) => string;
    pdfBusy: string;
    pdfFail: string;
    bd: {
        param: string;
        gap: string;
        concl: string;
        total: string;
        worst: (p: string) => string;
    };
    per: { title: string; hint: (avg: string) => string; tip: (who: string, n: number) => string };
    mine: {
        title: string;
        body: string;
        cols: { cand: string; slot: string; sheet: string; verdict: string; partner: string };
        sent: (who: string) => string;
        none: string;
        empty: string;
    };
}

export const PN = dict<PnWords>({
    id: {
        stage: {
            mengajar: {
                hint: "Satu lembar untuk satu kandidat, diisi satu panel. Tiap lembar bernilai 100, dihitung dari tingkat 1 sampai 5 di tiap baris rubrik. Nilai Mengajar adalah rata-rata semua lembarnya. Cutting memakainya bersama nilai Wawancara dan Tubes.",
                absent: "tidak hadir, Susulan",
                ctx: "Wawancara · Tubes",
            },
            tubes: {
                hint: "Satu lembar untuk satu kandidat, diisi sepasang penguji. Tiap lembar bernilai 100, dihitung dari tingkat 1 sampai 5 di tiap baris rubrik. Nilai Presentasi adalah rata-rata semua lembarnya. Cutting memakainya bersama kelengkapan pengumpulan dan kehadiran.",
                absent: "tidak hadir, ditawari Susulan",
                ctx: null,
            },
        },
        sample: "Rubrik Contoh",
        cuttingOf: { wawancara: "Wawancara", mengajar: "Mengajar", tubes: "Tubes" },
        tally: {
            sheetsIn: "lembar masuk",
            wide: (n) => `selisih ${n} poin atau lebih`,
            ragu: "Ragu-ragu",
            waiting: "menunggu lembar",
            absent: "tidak hadir, ditawari Susulan",
            hint: "Satu lembar untuk satu CaAs, diisi sepasang pewawancara. Tiap lembar bernilai 100, dihitung dari tingkat 1 sampai 5 di lima parameter. Nilai Wawancara adalah rata-rata semua lembarnya. Cutting memakainya bersama total Tes Tulis.",
        },
        search: "Cari nama",
        searchAria: "Cari kandidat",
        filterLabel: "Saring",
        filters: {
            all: "Semua kandidat",
            wide: (n) => `Selisih besar (${n})`,
            ragu: (n) => `Ragu-ragu (${n})`,
            waiting: (n) => `Menunggu lembar (${n})`,
            absent: (n) => `Tidak hadir (${n})`,
        },
        sorts: { rata: "Rata-Rata", sebar: "Selisih", slot: "Slot" },
        count: (a, b) => `${a} dari ${b}`,
        xlsx: "Download XLSX",
        empty: "Belum ada kandidat yang cocok.",
        cols: {
            cand: "Kandidat",
            sheets: "Lembar per penguji",
            mean: "Rata-rata",
            spread: "Sebaran, 0 sampai 100",
            gap: "Selisih",
            verdict: "Keputusan",
            tes: "Tes Tulis",
            details: "Rincian",
        },
        notYet: "belum",
        openSheet: (n) => `Lihat lembar ${n}`,
        pdfBusy: "Menyusun PDF...",
        pdfFail: "Lembar belum bisa dibuat jadi PDF. Coba lagi.",
        bd: {
            param: "Parameter",
            gap: "Selisih",
            concl: "Kesimpulan bersama",
            total: "Skor lembar",
            worst: (p) => `Paling berbeda di ${p}. Bahas di Pleno sebelum Cutting kalau selisihnya besar.`,
        },
        per: {
            title: "Rata-Rata per Penguji",
            hint: (a) =>
                `Dibanding rata-rata semua lembar, ${a}. Penguji yang jauh di atas atau di bawah garis ini menilai lebih longgar atau lebih ketat.`,
            tip: (w, n) => `${w} · ${n} lembar`,
        },
        mine: {
            title: "Kamu melihat lembarmu sendiri",
            body: "Rata-rata, sebaran, dan tingkat pewawancara lain terbuka untuk Ketua, Akademik dan Admin. Panitia lain melihat rata-ratanya di Cutting.",
            cols: {
                cand: "Kandidat",
                slot: "Slot",
                sheet: "Lembarmu",
                verdict: "Keputusan",
                partner: "Pewawancara lain",
            },
            sent: (w) => `${w} sudah mengirim, tingkatnya tersembunyi`,
            none: "Belum ada",
            empty: "Belum ada lembar yang kamu kirim.",
        },
    },
    en: {
        stage: {
            mengajar: {
                hint: "One sheet per candidate, filled in by one panel. Each sheet is scored out of 100 from the 1 to 5 levels on each rubric row. The Teaching score is the average of all their sheets. Cutting uses it together with the Interview and Tubes scores.",
                absent: "absent, makeup",
                ctx: "Interview · Tubes",
            },
            tubes: {
                hint: "One sheet per candidate, filled in by a pair of examiners. Each sheet is scored out of 100 from the 1 to 5 levels on each rubric row. The Presentation score is the average of all their sheets. Cutting uses it together with submission completeness and attendance.",
                absent: "absent, offered the makeup",
                ctx: null,
            },
        },
        sample: "Sample Rubric",
        cuttingOf: { wawancara: "Interview", mengajar: "Teaching", tubes: "Tubes" },
        tally: {
            sheetsIn: "sheets in",
            wide: (n) => `${n} points apart or more`,
            ragu: "Undecided",
            waiting: "waiting for a sheet",
            absent: "absent, offered the makeup",
            hint: "One sheet per CaAs, filled in by a pair of interviewers. Each sheet is scored out of 100 from the 1 to 5 levels on the five parameters. The Interview score is the average of all their sheets. Cutting uses it together with the Written Test total.",
        },
        search: "Search name",
        searchAria: "Search candidates",
        filterLabel: "Filter",
        filters: {
            all: "Every candidate",
            wide: (n) => `Wide gap (${n})`,
            ragu: (n) => `Undecided (${n})`,
            waiting: (n) => `Waiting for a sheet (${n})`,
            absent: (n) => `Absent (${n})`,
        },
        sorts: { rata: "Average", sebar: "Gap", slot: "Slot" },
        count: (a, b) => `${a} of ${b}`,
        xlsx: "Download XLSX",
        empty: "No candidate matches yet.",
        cols: {
            cand: "Candidate",
            sheets: "Sheets per examiner",
            mean: "Average",
            spread: "Spread, 0 to 100",
            gap: "Gap",
            verdict: "Verdict",
            tes: "Written Test",
            details: "Details",
        },
        notYet: "not yet",
        openSheet: (n) => `View ${n}'s sheet`,
        pdfBusy: "Building the PDF...",
        pdfFail: "The sheet could not be made into a PDF. Try again.",
        bd: {
            param: "Parameter",
            gap: "Gap",
            concl: "Shared conclusion",
            total: "Sheet score",
            worst: (p) => `Furthest apart on ${p}. Talk it through at the Pleno before Cutting if the gap is wide.`,
        },
        per: {
            title: "Average per Examiner",
            hint: (a) =>
                `Against the average of every sheet, ${a}. Examiners far above or below this line grade looser or stricter.`,
            tip: (w, n) => `${w} · ${n} sheets`,
        },
        mine: {
            title: "You see your own sheets",
            body: "Averages, spreads and other interviewers' levels are open to the Ketua, Akademik and Admin. Other Panitia see the averages in the Cutting.",
            cols: {
                cand: "Candidate",
                slot: "Slot",
                sheet: "Your sheet",
                verdict: "Verdict",
                partner: "Your partner",
            },
            sent: (w) => `${w} sent, levels hidden`,
            none: "None yet",
            empty: "You have not sent a sheet yet.",
        },
    },
});
