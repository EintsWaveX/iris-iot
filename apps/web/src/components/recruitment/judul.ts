/**
 * The seed calendar's event titles and places are stored in Indonesian (one
 * `title` column). The stock ones read in English here; a title
 * a Panitia member typed is shown as typed. Names only: nothing here decides
 * anything, and an editor always shows the stored title.
 */
import type { Lang } from "../../lib/language";

const TAHAP: Record<string, string> = {
    "Tes Tulis": "Written Test",
    Wawancara: "Interview",
    Tubes: "Project",
    Mengajar: "Teaching Test",
};
const AWAL: Record<string, (stage: string) => string> = {
    Pleno: (stage) => `${stage} Plenary`,
    Susulan: (stage) => `${stage} Makeup`,
    Cutting: (stage) => `${stage} Cutting`,
    Pengumuman: (stage) => `${stage} Results`,
};

const TETAP: Record<string, string> = {
    "Open Recruitment": "Open Recruitment",
    Extend: "Extension",
    "Pengecekan Berkas": "Document Check",
    "Pengumuman Berkas": "Document Screening Results",
    "First Meet": "First Meet",
    "Tes Tulis & Program": "Written and Coding Test",
    "Tes Wawancara": "Interview Test",
    "Tes Mengajar": "Teaching Test",
    "Penerimaan Asisten Baru": "New Assistant Acceptance",
    "Pengumuman Penerimaan": "Acceptance Results",
    "Techmeet Tubes": "Project Techmeet",
    "Pengerjaan Tubes": "Project Work",
    "Presentasi Tubes": "Project Presentation",
};

const TEMPAT: Record<string, string> = {
    "Lab IRIS": "IRIS Lab",
};

function cari(title: string): string | null {
    if (TETAP[title]) return TETAP[title];
    const pilih = /^Pilih Jadwal (.+)$/.exec(title);
    if (pilih && TAHAP[pilih[1]]) return `${TAHAP[pilih[1]]} Slot Picking`;
    const [awal, ...sisa] = title.split(" ");
    const tahap = TAHAP[sisa.join(" ")];
    return AWAL[awal] && tahap ? AWAL[awal](tahap) : null;
}

/** An event's title in the reader's language, as stored when it is not a stock one. */
export function judulAcara(e: { title: string }, lang: Lang): string {
    return lang === "id" ? e.title : (cari(e.title) ?? e.title);
}

export function tempatAcara(place: string | null, lang: Lang): string {
    if (!place) return "";
    return lang === "id" ? place : (TEMPAT[place] ?? place);
}
