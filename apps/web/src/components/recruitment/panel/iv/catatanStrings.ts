/**
 * The words of Catatan Khusus (the interview workbook, 22 Nov 2026): the red notes and plus points a committee
 * member ticks about a CaAs, the label that follows, and the notes and conclusion. Casual Indonesian, tech words
 * in English, CaAs never CaA.
 */
import { dict } from "../../../../lib/app";
import type { Label } from "../../../../lib/recruitment/interview/interview";

interface Words {
    title: string;
    hint: string;
    red: string;
    plus: string;
    counts: (r: number, p: number) => string;
    label: string;
    labelPick: string;
    labelAuto: string;
    labels: Record<Label, string>;
    myNote: string;
    myNotePh: string;
    otherNotes: string;
    /** Read-only view: every note, the reader's own among them */
    allNotes: string;
    noNotes: string;
    roles: Record<string, string>;
    final: string;
    finalPh: string;
    saving: string;
    saved: string;
    failed: string;
    loading: string;
    refused: string;
    /** The button and dialog title for a PJ opening it from their room list */
    open: string;
    close: string;
    /** Penilaian: the column and the filter */
    col: string;
    flagChip: string;
    none: string;
}

export const CK = dict<Words>({
    id: {
        title: "Catatan khusus",
        hint: "Centang yang kamu lihat dari CaAs ini. Label muncul sendiri dari jumlah centang.",
        red: "Catatan merah",
        plus: "Nilai plus",
        counts: (r, p) => `${r} catatan merah, ${p} nilai plus`,
        label: "Label",
        labelPick: "Label manual",
        labelAuto: "Otomatis (ikut centang)",
        labels: {
            jago: "Jago",
            perhatian: "Perlu perhatian",
            banyak: "Banyak masalah",
            standar: "Standar",
        },
        myNote: "Catatanmu",
        myNotePh: "Hal yang menurutmu perlu diketahui panitia soal CaAs ini.",
        otherNotes: "Catatan dari yang lain",
        allNotes: "Semua catatan",
        noNotes: "Belum ada catatan.",
        roles: { pjDalam: "PJ dalam ruangan", pjLuar: "PJ luar ruangan", lain: "Panitia lain" },
        final: "Kesimpulan akhir panitia",
        finalPh: "Contoh: disarankan lolos, cocok diarahkan ke tim riset.",
        saving: "Menyimpan",
        saved: "Tersimpan",
        failed: "Belum tersimpan, coba lagi.",
        loading: "Memuat catatan",
        refused: "Kamu belum boleh membuka catatan ini.",
        open: "Catatan khusus",
        close: "Tutup",
        col: "Label",
        flagChip: "Red flag",
        none: "Belum ada catatan.",
    },
    en: {
        title: "Special notes",
        hint: "Tick what you saw in this CaAs. The label comes from how many you tick.",
        red: "Red notes",
        plus: "Plus points",
        counts: (r, p) => `${r} red note${r === 1 ? "" : "s"}, ${p} plus point${p === 1 ? "" : "s"}`,
        label: "Label",
        labelPick: "Label by hand",
        labelAuto: "Automatic (follows the ticks)",
        labels: {
            jago: "Standout",
            perhatian: "Needs attention",
            banyak: "Many problems",
            standar: "Standard",
        },
        myNote: "Your note",
        myNotePh: "What you think the committee should know about this CaAs.",
        otherNotes: "Notes from others",
        allNotes: "All notes",
        noNotes: "No notes yet.",
        roles: {
            pjDalam: "PJ inside the room",
            pjLuar: "PJ outside the room",
            lain: "Other committee",
        },
        final: "Committee conclusion",
        finalPh: "E.g. recommended to pass, a good fit for the research team.",
        saving: "Saving",
        saved: "Saved",
        failed: "Not saved yet, try again.",
        loading: "Loading notes",
        refused: "You cannot open these notes.",
        open: "Special notes",
        close: "Close",
        col: "Label",
        flagChip: "Red flag",
        none: "No notes yet.",
    },
});
