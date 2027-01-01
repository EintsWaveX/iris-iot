/** The Kandidat list's own words, and where a CaAs stands in it. */
import { dict } from "../../../../lib/app";
import type { CandidateRow } from "../../../../lib/recruitment/types";

export type Antre = "menunggu" | "revisi" | "disetujui" | "aktif" | "berhenti" | "mundur";
export const URUT: Antre[] = ["menunggu", "revisi", "disetujui", "aktif", "berhenti", "mundur"];
/** Those no longer in the selection. */
export const HENTI: Antre[] = ["berhenti", "mundur"];
export const NADA = {
    menunggu: "accent",
    revisi: "warn",
    disetujui: "ok",
    aktif: "ok",
    berhenti: "muted",
    mundur: "muted",
} as const;

/** The document check while they are still at Berkas, the road after it. */
export function antreOf(c: CandidateRow): Antre {
    if (c.status === "withdrawn") return "mundur";
    if (c.status === "out") return "berhenti";
    if (c.status === "applied") return "menunggu";
    if (c.status === "revision") return "revisi";
    return c.stage === "berkas" ? "disetujui" : "aktif";
}

export const KS = dict({
    id: {
        all: "Semua",
        still: "Masih ikut",
        stopped: "Berhenti",
        stoppedAt: (s: string) => `Berhenti di ${s}`,
        search: "Cari nama, NIM atau kode",
        more: "Lainnya",
        setDocs: "Atur Berkas",
        checkNext: "Periksa Berikutnya",
        download: "Unduh XLSX",
        backTo: (tab: string) => `Kembali ke ${tab}`,
        docsOf: (n: number, total: number) => `${n} dari ${total} berkas`,
        count: (n: number, total: number) => `${n} dari ${total} kandidat`,
        none: "Tidak ada kandidat yang cocok.",
        noneHint: "Ubah kata kunci atau saringannya.",
        emptyHint: "Mereka muncul di sini begitu mendaftar atau ditambahkan Panitia.",
        filterStatus: "Saring status",
        heads: ["Kandidat", "Tahap", "Berkas", "Terdaftar"],
        q: {
            menunggu: "Menunggu Verifikasi",
            revisi: "Perlu Perbaikan",
            disetujui: "Terverifikasi",
            aktif: "Berjalan",
            berhenti: "Tidak lolos",
            mundur: "Mundur",
        } as Record<Antre, string>,
        resent: "Perbaikan masuk",
        cols: [
            "NIM",
            "Nama",
            "Kelas",
            "Angkatan",
            "Berkas",
            "Daftar",
            "Tahap",
            "Status",
            "Prodi",
            "IPK",
            "Potensi Cut",
            "Revisi",
            "Kode CaAs",
        ],
        cutChip: "Potensi Cut",
        ipkOf: (n: string) => `IPK ${n}`,
        byProdi: "Hitungan per Prodi",
        prodiSub: "Sama dengan tab SUMMARY di sheet, selalu yang terbaru.",
        prodiCols: ["Prodi", "Daftar", "Menunggu", "Perbaikan", "Lolos Berkas", "Potensi Cut", "Keluar"],
        prodiNone: "Belum diisi",
        total: "Total",
    },
    en: {
        all: "All",
        still: "Still in",
        stopped: "Stopped",
        stoppedAt: (s: string) => `Stopped at ${s}`,
        search: "Search name, NIM or code",
        more: "More",
        setDocs: "Set Documents",
        checkNext: "Check the Next One",
        download: "Download XLSX",
        backTo: (tab: string) => `Back to ${tab}`,
        docsOf: (n: number, total: number) => `${n} of ${total} documents`,
        count: (n: number, total: number) => `${n} of ${total} candidates`,
        none: "No candidate matches.",
        noneHint: "Change the search or the filter.",
        emptyHint: "They appear here once they apply or the committee adds them.",
        filterStatus: "Filter status",
        heads: ["Candidate", "Stage", "Documents", "Applied"],
        q: {
            menunggu: "Awaiting Checks",
            revisi: "Needs a Fix",
            disetujui: "Verified",
            aktif: "In progress",
            berhenti: "Not selected",
            mundur: "Withdrawn",
        } as Record<Antre, string>,
        resent: "Fix received",
        cols: [
            "NIM",
            "Name",
            "Class",
            "Year",
            "Documents",
            "Applied",
            "Stage",
            "Status",
            "Programme",
            "GPA",
            "Likely Cut",
            "Revisions",
            "CaAs Code",
        ],
        cutChip: "Likely Cut",
        ipkOf: (n: string) => `GPA ${n}`,
        byProdi: "Counts by Programme",
        prodiSub: "The same as the SUMMARY tab in the sheet, always up to date.",
        prodiCols: ["Programme", "Applied", "Waiting", "Fix asked", "Past Documents", "Likely Cut", "Out"],
        prodiNone: "Not filled in",
        total: "Total",
    },
});
