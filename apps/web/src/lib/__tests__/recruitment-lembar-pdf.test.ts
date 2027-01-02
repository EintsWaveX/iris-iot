/**
 * The Lembar PDF of Penilaian: it builds a real PDF from a full sheet and from
 * a thin one, keeps the file name safe, and survives long answers over several
 * pages. Set LEMBAR_PDF_OUT=/some/dir to keep the files for a look.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buatPdfLembar } from "../recruitment/interview/sheet-pdf";
import { namaBerkasLembar, type LembarPdfIsi } from "../recruitment/interview/sheet-pdf-words";

const LOGO = readFileSync(join(__dirname, "../../../public/brand/iris-logo-mark.png"));

const PARAMS = [
    ["attitude", "Attitude", 5],
    ["komitmen", "Komitmen dan manajemen waktu", 5],
    ["teknis", "Pengetahuan teknis dasar", 5],
    ["komunikasi", "Komunikasi", 5],
    ["problem", "Pemecahan masalah", 5],
] as const;

function isi(over: Partial<LembarPdfIsi> = {}): LembarPdfIsi {
    return {
        lang: "id",
        stage: "wawancara",
        stageNama: "Wawancara",
        nama: "Muhammad Rizky Ramadhan Wijaya Kusuma",
        nim: "1302230001",
        kelas: "TE-47-02",
        room: "TULT 0602",
        when: "Senin, 30 November 2026 · 09:40 WIB",
        booth: 3,
        penguji: ["AKR", "BTA", "CNS"],
        params: PARAMS.map(([key, label, max], i) => ({ key, label, min: 1, max, weight: 10 + i * 5 })),
        levels: ["Kurang", "Cukup", "Baik", "Sangat baik", "Istimewa"],
        cut: [52, 38],
        wideAt: 12,
        sheets: [
            {
                by: "AKR",
                score: 71.2,
                levels: { attitude: 5, komitmen: 4, teknis: 3, komunikasi: 4, problem: 3 },
                sentAt: "Senin 09:58",
                edited: null,
            },
            {
                by: "BTA",
                score: 48,
                levels: { attitude: 3, komitmen: 4, teknis: 2, komunikasi: 3, problem: 1 },
                sentAt: "Senin 10:03",
                edited: "Senin 10:20 (2x)",
            },
        ],
        expected: 2,
        mean: 59.6,
        spread: 23.2,
        wide: true,
        flag: true,
        verdict: "ragu",
        verdictText: "Ragu-ragu",
        tes: { total: 84, rank: 12, of: 78 },
        concl: {
            attitude: "Sopan, tetapi menjawab sambil melihat ponsel.",
            teknis: "Paham GPIO, bingung interrupt.",
        },
        ba: "Terlambat 8 menit karena kelas bentrok, sudah izin lewat PJ luar.",
        other: "Ingin masuk divisi riset.",
        catatan: {
            label: "Perlu perhatian",
            red: ["Terlambat tanpa kabar"],
            plus: ["Pernah ikut lomba robot"],
            final: "Ambil bila kuota ada.",
            notes: [{ who: "PJ luar", text: "Datang tepat waktu setelah izin." }],
        },
        groups: [
            {
                label: "Pembuka",
                items: [
                    {
                        no: 1,
                        text: "Ceritakan dirimu singkat.",
                        prio: "wajib",
                        answer: "Anak kos, hobi elektronik.",
                        skipped: false,
                    },
                    { no: 2, text: "Kenapa IRIS?", prio: "penting", answer: "", skipped: true },
                ],
            },
            {
                label: "Teknis",
                items: Array.from({ length: 14 }, (_, k) => ({
                    no: 3 + k,
                    text: `Pertanyaan teknis nomor ${k + 1} yang cukup panjang supaya membungkus ke baris kedua di halaman.`,
                    prio: k % 3 === 0 ? "wajib" : null,
                    answer: `Jawaban ${k + 1}. `.repeat(18) + "\nBaris baru setelah enter.",
                    skipped: false,
                })),
            },
        ],
        cards: { total: 33, answered: 15, skipped: 1 },
        madeAt: "2026-11-29T10:00:00.000Z",
        ...over,
    };
}

beforeEach(() => {
    vi.stubGlobal("fetch", async () => ({ arrayBuffer: async () => LOGO }));
});
afterEach(() => vi.unstubAllGlobals());

const head = (b: Uint8Array) => new TextDecoder().decode(b.slice(0, 5));
/** Every piece of text on the paper, as it was drawn. */
const teks = (b: Uint8Array): string[] => {
    const isi = Buffer.from(b).toString("latin1");
    return [...isi.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)].flatMap((m) => {
        try {
            const s = inflateSync(Buffer.from(m[1]!, "latin1")).toString("latin1");
            return [...s.matchAll(/<([0-9A-F]+)> Tj/g)].map((x) => Buffer.from(x[1]!, "hex").toString("latin1"));
        } catch {
            return [];
        }
    });
};
const keep = (name: string, b: Uint8Array) => {
    if (process.env.LEMBAR_PDF_OUT) writeFileSync(join(process.env.LEMBAR_PDF_OUT, name), b);
};

describe("buatPdfLembar", () => {
    it("builds a PDF from a full Wawancara sheet", async () => {
        const b = await buatPdfLembar(isi());
        expect(head(b)).toBe("%PDF-");
        keep("lembar-wawancara.pdf", b);
    });
    it("builds the English paper for a thin sheet with one examiner", async () => {
        const b = await buatPdfLembar(
            isi({
                lang: "en",
                stage: "mengajar",
                stageNama: "Teaching",
                sheets: isi().sheets.slice(0, 1),
                expected: 2,
                spread: null,
                wide: false,
                flag: false,
                tes: null,
                catatan: null,
                ba: "",
                other: "",
                groups: [],
                penguji: ["AKR"],
                verdict: null,
                verdictText: null,
            }),
        );
        expect(head(b)).toBe("%PDF-");
        keep("lembar-mengajar-en.pdf", b);
    });
    it("builds Mengajar's paper from what the pair wrote, without a figure out of 100", async () => {
        const b = await buatPdfLembar(
            isi({
                stage: "mengajar",
                stageNama: "Mengajar",
                params: [],
                levels: [],
                sheets: [],
                mean: null,
                spread: null,
                flag: false,
                wide: false,
                tes: null,
                catatan: null,
                concl: {},
                ba: "",
                other: "",
                groups: [],
                ajar: {
                    varian: "B",
                    kesimpulan: "Penjelasannya runtut.",
                    tambahan: "",
                    info: "Datang paling awal",
                    baris: [
                        { label: "Interaksi", skor: "4 Baik", teks: "Bertanya balik ke praktikan" },
                        { label: "Modul 1", skor: null, teks: "" },
                    ],
                    catatan: [{ t: "03:10", text: "Runtut dan jelas" }],
                    kedua: [{ label: "Hardware", tanya: ["Apa itu brownout?"], jawab: "Tegangan turun." }],
                },
            }),
        );
        keep("lembar-mengajar.pdf", b);
        const t = teks(b).join("\n");
        for (const x of [
            "B",
            "Penjelasannya runtut.",
            "Datang paling awal",
            "4 Baik",
            "Bertanya balik ke praktikan",
            "03:10",
            "Apa itu brownout?",
            "Tegangan turun.",
        ])
            expect(t).toContain(x);
        expect(t).not.toMatch(/100|Rata-rata|RATA-RATA/);
    });
    it("still builds when the logo cannot be fetched and a text has characters Helvetica lacks", async () => {
        vi.stubGlobal("fetch", async () => {
            throw new Error("offline");
        });
        const b = await buatPdfLembar(isi({ ba: "emoji 😀 dan 中文 dan “kutip”" }));
        expect(head(b)).toBe("%PDF-");
    });
});

describe("namaBerkasLembar", () => {
    it("is ASCII, with the stage, the NIM and the name", () => {
        expect(namaBerkasLembar({ stage: "wawancara", nim: "1302230001", nama: "Élan Müller / Putra" })).toBe(
            "Lembar_Wawancara_1302230001_Elan-Muller-Putra.pdf",
        );
        expect(namaBerkasLembar({ stage: "tubes", nim: "1", nama: "😀" })).toBe("Lembar_Tubes_1.pdf");
    });
});
