/**
 * The Lembar PDF of Penilaian (Wawancara, Mengajar, Tubes): one CaAs's whole
 * sheet as a formal interview report in the IRIS blueprint style, made in
 * the browser with pdf-lib like the other exports (src/lib/pdf.ts,
 * src/lib/tp-pdf.ts) and loaded only when one is made.
 *
 * A4, white paper, IRIS blue ink, hairlines, figures in a mono face. Every
 * page has the head (the IRIS mark, the lab, the document code, a ruled
 * dimension line) and the foot (internal note, "page n of m"). Page one holds
 * the CaAs, the slot and the verdict; then the numbers (mean, gap, the
 * 0 to 100 strip against the two decision lines), each parameter against
 * each examiner, the Catatan Khusus, the notes, and the interview answers by
 * group. The last block is the sign-off line per examiner.
 *
 * This file only lays out what it is given (LembarPdfIsi); the screen's words,
 * the sheet fetch and the download live in panel/iv/lembarPdf.ts.
 */
import type { IvStage, Verdict } from "./interview";
import { embedLogo, winAnsi, wrapText } from "../pdf";

export interface LembarPdfIsi {
    /** The language of the paper. */
    lang: "id" | "en";
    stage: IvStage;
    /** "Wawancara", "Tes Mengajar", "Presentasi Tubes" in the paper's language */
    stageNama: string;
    nama: string;
    nim: string;
    kelas: string | null;
    /** Where and when the CaAs sat (already formatted), or null */
    room: string | null;
    when: string | null;
    booth: number | null;
    /** Examiners and PJ of the booth, by code */
    penguji: string[];
    params: { key: string; label: string; min: number; max: number; weight: number }[];
    /** The name of each level, lowest first */
    levels: string[];
    /** Mean at or above the first is Fix Lolos, at or above the second Ragu-ragu (out of 100) */
    cut: [number, number];
    wideAt: number;
    sheets: {
        by: string;
        score: number;
        levels: Record<string, number>;
        /** Already formatted: "Senin 24 Nov · 09:41" */
        sentAt: string | null;
        /** Already formatted: "Selasa 25 Nov · 10:02 (2x)" */
        edited: string | null;
    }[];
    expected: number;
    mean: number | null;
    spread: number | null;
    wide: boolean;
    flag: boolean;
    verdict: Verdict | null;
    /** The verdict, or the case (Susulan or Gugur), in words */
    verdictText: string | null;
    /** Tes Tulis total and rank (Wawancara context) */
    tes: { total: number; rank: number | null; of: number } | null;
    concl: Record<string, string>;
    ba: string;
    other: string;
    catatan: {
        label: string | null;
        red: string[];
        plus: string[];
        final: string;
        notes: { who: string; text: string }[];
    } | null;
    /** The sheet's cards by group; answered and skipped only */
    groups: {
        label: string;
        items: { no: number; text: string; prio: string | null; answer: string; skipped: boolean }[];
    }[];
    cards: { total: number; answered: number; skipped: number };
    /**
     * Mengajar: what the pair wrote together. With it the paper has no mean, no scale and no table per examiner,
     * because Mengajar is decided on the conclusion.
     */
    ajar?: {
        varian: string | null;
        kesimpulan: string;
        tambahan: string;
        info: string;
        baris: { label: string; skor: string | null; teks: string }[];
        catatan: { t: string; text: string }[];
        kedua: { label: string; tanya: string[]; jawab: string }[];
    };
    /** When the paper is made (ISO) */
    madeAt: string;
}

const KATA = {
    id: {
        lab: "LABORATORIUM IRIS",
        rek: "Rekrutmen Asisten",
        judul: (s: string) => `Lembar Penilaian ${s}`,
        cand: "CaAs",
        nim: "NIM",
        kelas: "Kelas",
        slot: "Slot",
        booth: (n: number) => `Meja ${n}`,
        crew: "Penguji",
        verdict: "Keputusan",
        none: "Belum ada keputusan",
        mean: "Rata-rata",
        gap: "Selisih",
        gapWide: "Selisih lebar",
        sheets: "Lembar masuk",
        tes: "Tes Tulis",
        rank: (r: number, o: number) => `peringkat ${r} dari ${o}`,
        strip: "Rata-rata terhadap garis keputusan (skala 0 sampai 100)",
        lines: (a: number, b: number) => `Fix Lolos mulai ${a} · Ragu-ragu mulai ${b} · di bawahnya Fix Cut`,
        meanMark: "rata-rata",
        flag: "Bendera merah: Attitude atau Komitmen rendah, Fix Lolos ditahan di Ragu-ragu.",
        params: "Penilaian per parameter",
        param: "Parameter",
        weightOf: (w: number) => `bobot ${w}`,
        total: "Skor lembar",
        concl: "Kesimpulan bersama",
        levelKey: "Tingkat",
        edited: "Diubah setelah dikirim",
        sentAt: "Dikirim",
        catatan: "Catatan khusus",
        label: "Label",
        red: "Catatan merah",
        plus: "Poin plus",
        finalNote: "Kesimpulan akhir",
        notes: "Catatan penguji dan panitia",
        roles: { pjDalam: "PJ dalam", pjLuar: "PJ luar", lain: "Panitia lain" } as Record<string, string>,
        ba: "Berita Acara",
        other: "Catatan lain",
        answers: "Jawaban wawancara",
        answersMeng: "Isi lembar",
        cardsLine: (a: number, s: number, t: number) =>
            `${a} dari ${t} kartu terisi${s ? `, ${s} dilewati` : ""}. Kartu yang kosong tidak dicetak.`,
        skipped: "Dilewati penguji",
        noAnswer: "-",
        signoff: "Pengesahan penguji",
        signLine: "Tanda tangan",
        dateLine: "Tanggal",
        page: (a: number, b: number) => `Halaman ${a} dari ${b}`,
        internal: "Dokumen internal panitia. Jangan dibagikan ke CaAs.",
        made: (d: string) => `Dibuat dengan IRIS pada ${d}`,
        ajar: {
            varian: "Varian",
            kesimpulan: "Kesimpulan",
            tambahan: "Catatan tambahan",
            info: "Informasi tambahan",
            baris: "Penilaian mengajar",
            catatan: "Catatan saat mengajar",
            kedua: "Tahap Kedua",
        },
        prio: { wajib: "WAJIB", penting: "PENTING", lewat: "BISA DILEWATI" } as Record<string, string>,
    },
    en: {
        lab: "IRIS LABORATORY",
        rek: "Assistant Recruitment",
        judul: (s: string) => `${s} Assessment Sheet`,
        cand: "CaAs",
        nim: "NIM",
        kelas: "Class",
        slot: "Slot",
        booth: (n: number) => `Booth ${n}`,
        crew: "Examiners",
        verdict: "Decision",
        none: "No decision yet",
        mean: "Mean",
        gap: "Gap",
        gapWide: "Wide gap",
        sheets: "Sheets in",
        tes: "Written test",
        rank: (r: number, o: number) => `rank ${r} of ${o}`,
        strip: "Mean against the decision lines (scale 0 to 100)",
        lines: (a: number, b: number) => `Fix Lolos from ${a} · Ragu-ragu from ${b} · below that Fix Cut`,
        meanMark: "mean",
        flag: "Red flag: Attitude or Komitmen rated low, so a Fix Lolos is held at Ragu-ragu.",
        params: "Scores by parameter",
        param: "Parameter",
        weightOf: (w: number) => `weight ${w}`,
        total: "Sheet score",
        concl: "Shared conclusion",
        levelKey: "Levels",
        edited: "Changed after it was sent",
        sentAt: "Sent",
        catatan: "Special notes",
        label: "Label",
        red: "Red notes",
        plus: "Plus points",
        finalNote: "Final conclusion",
        notes: "Notes from examiners and committee",
        roles: { pjDalam: "PJ inside", pjLuar: "PJ outside", lain: "Other committee" } as Record<string, string>,
        ba: "Incident report (Berita Acara)",
        other: "Other notes",
        answers: "Interview answers",
        answersMeng: "Sheet content",
        cardsLine: (a: number, s: number, t: number) =>
            `${a} of ${t} cards filled${s ? `, ${s} skipped` : ""}. Empty cards are not printed.`,
        skipped: "Skipped by the examiners",
        noAnswer: "-",
        signoff: "Examiner sign-off",
        signLine: "Signature",
        dateLine: "Date",
        page: (a: number, b: number) => `Page ${a} of ${b}`,
        internal: "Internal committee document. Do not share with CaAs.",
        made: (d: string) => `Made with IRIS on ${d}`,
        ajar: {
            varian: "Variant",
            kesimpulan: "Conclusion",
            tambahan: "More notes",
            info: "More information",
            baris: "Teaching scores",
            catatan: "Notes while teaching",
            kedua: "Second part",
        },
        prio: { wajib: "MUST ASK", penting: "IMPORTANT", lewat: "SKIPPABLE" } as Record<string, string>,
    },
} as const;

const STAGE_CODE: Record<IvStage, string> = { wawancara: "WWC", mengajar: "MJR", tubes: "TBS" };

type Rgb = [number, number, number];
const A4: [number, number] = [595.28, 841.89];
const TEPI = 48;
const ATAS = A4[1] - 92; // content starts under the head
const BAWAH = 52; // and stops over the foot
const LEBAR = A4[0] - TEPI * 2;

const BIRU: Rgb = [0.059, 0.435, 0.702];
const TINTA: Rgb = [0.04, 0.05, 0.09];
const ABU: Rgb = [0.42, 0.45, 0.52];
const GARIS: Rgb = [0.8, 0.85, 0.91];
const LATAR: Rgb = [0.94, 0.965, 0.99];
const HIJAU: Rgb = [0.03, 0.5, 0.35];
const AMBER: Rgb = [0.7, 0.4, 0.05];
const MERAH: Rgb = [0.72, 0.13, 0.16];
const VERD: Record<Verdict, Rgb> = { lolos: HIJAU, ragu: AMBER, cut: MERAH };
const tint = (c: Rgb, a: number): Rgb => [1 - (1 - c[0]) * a, 1 - (1 - c[1]) * a, 1 - (1 - c[2]) * a];

/** Helvetica's WinAnsi set, near enough: anything else becomes "?". */

/** "Lembar_Wawancara_1301234567_Nama-Belakang.pdf" */
export function namaBerkasLembar(i: Pick<LembarPdfIsi, "stage" | "nim" | "nama">): string {
    const slug = winAnsi(i.nama)
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^A-Za-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    const stage = i.stage === "wawancara" ? "Wawancara" : i.stage === "mengajar" ? "Mengajar" : "Tubes";
    return `Lembar_${stage}_${i.nim}${slug ? `_${slug}` : ""}.pdf`;
}

/** Builds the paper; the bytes, so a caller can save or preview them. */
export async function buatPdfLembar(isi: LembarPdfIsi): Promise<Uint8Array> {
    const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
    const p = KATA[isi.lang];
    const kode = `IRIS-REK-${STAGE_CODE[isi.stage]}-${isi.nim}`;
    const doc = await PDFDocument.create();
    doc.setTitle(`${p.judul(isi.stageNama)} · ${isi.nama}`);
    doc.setAuthor("Laboratorium IRIS");
    doc.setCreator("IRIS");
    doc.setSubject(kode);

    const font = await doc.embedFont(StandardFonts.Helvetica);
    const tebal = await doc.embedFont(StandardFonts.HelveticaBold);
    const mono = await doc.embedFont(StandardFonts.Courier);
    const monoB = await doc.embedFont(StandardFonts.CourierBold);
    type F = typeof font;
    const warna = (w: Rgb) => rgb(w[0], w[1], w[2]);

    const logo = await embedLogo(doc);

    let page = doc.addPage(A4);
    let y = ATAS;
    const baru = () => {
        page = doc.addPage(A4);
        y = ATAS;
    };
    const butuh = (h: number) => {
        if (y - h < BAWAH) baru();
    };

    const LH = 1.42;
    /** A wrapped paragraph from the cursor; `bar` draws a rule down its left edge. */
    const para = (
        teks: string,
        o: { f?: F; size?: number; w?: Rgb; x?: number; max?: number; jarak?: number; bar?: Rgb } = {},
    ) => {
        const f = o.f ?? font;
        const size = o.size ?? 9.5;
        const x = o.x ?? TEPI;
        const max = o.max ?? LEBAR - (x - TEPI);
        const lh = size * LH;
        for (const l of wrapText(teks, f, size, max)) {
            butuh(lh);
            if (o.bar) page.drawRectangle({ x: x - 8, y: y - lh, width: 1.6, height: lh, color: warna(o.bar) });
            if (l) page.drawText(l, { x, y: y - size, size, font: f, color: warna(o.w ?? TINTA) });
            y -= lh;
        }
        y -= o.jarak ?? 0;
    };
    const tinggiTeks = (teks: string, f: F, size: number, max: number) =>
        wrapText(teks, f, size, max).length * size * LH;
    const teksDi = (s: string, x: number, yy: number, size: number, f: F, w: Rgb) =>
        page.drawText(winAnsi(s), { x, y: yy, size, font: f, color: warna(w) });
    const tengah = (s: string, cx: number, yy: number, size: number, f: F, w: Rgb) =>
        teksDi(s, cx - f.widthOfTextAtSize(winAnsi(s), size) / 2, yy, size, f, w);
    const kanan = (s: string, rx: number, yy: number, size: number, f: F, w: Rgb) =>
        teksDi(s, rx - f.widthOfTextAtSize(winAnsi(s), size), yy, size, f, w);
    const garis = (x1: number, y1: number, x2: number, y2: number, t = 0.5, w: Rgb = GARIS) =>
        page.drawLine({
            start: { x: x1, y: y1 },
            end: { x: x2, y: y2 },
            thickness: t,
            color: warna(w),
        });
    const num = (v: number | null) =>
        v === null
            ? "-"
            : (Math.round(v * 10) / 10).toLocaleString(isi.lang === "id" ? "id-ID" : "en-GB", {
                  maximumFractionDigits: 1,
              });
    const f1 = (v: number | null) =>
        v === null
            ? "-"
            : (Math.round(v * 10) / 10).toLocaleString(isi.lang === "id" ? "id-ID" : "en-GB", {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
              });

    /** A section title: a small blue square, the words, a hairline. */
    const bagian = (judul: string) => {
        y -= 8;
        butuh(78); // the title never stands alone at the foot of a page
        page.drawRectangle({ x: TEPI, y: y - 9, width: 7, height: 7, color: warna(BIRU) });
        teksDi(judul.toUpperCase(), TEPI + 14, y - 8.5, 9, tebal, BIRU);
        garis(
            TEPI + 14 + tebal.widthOfTextAtSize(winAnsi(judul.toUpperCase()), 9) + 8,
            y - 5.5,
            A4[0] - TEPI,
            y - 5.5,
            0.5,
            GARIS,
        );
        y -= 20;
    };

    /* ------------------------------------------------------ title block */
    teksDi(`${p.rek.toUpperCase()}  ·  ${isi.stageNama.toUpperCase()}`, TEPI, y - 8, 8, tebal, BIRU);
    y -= 18;
    para(p.judul(isi.stageNama), { f: tebal, size: 20, jarak: 2 });
    para(isi.nama, { f: tebal, size: 14, w: BIRU, max: LEBAR - 170, jarak: 8 });

    // Facts on the left, the decision box on the right.
    const boxW = 150;
    const boxH = 74;
    const top = y;
    const info: [string, string][] = [
        [p.nim, isi.nim],
        ...(isi.kelas ? ([[p.kelas, isi.kelas]] as [string, string][]) : []),
        ...(isi.when || isi.room
            ? ([[p.slot, [isi.room, isi.when, isi.booth ? p.booth(isi.booth) : null].filter(Boolean).join(" · ")]] as [
                  string,
                  string,
              ][])
            : []),
        [p.crew, isi.penguji.length ? isi.penguji.join(", ") : "-"],
        ...(isi.ajar?.varian ? ([[p.ajar.varian, isi.ajar.varian]] as [string, string][]) : []),
    ];
    const kW = 54;
    for (const [k, v] of info) {
        const h = Math.max(tinggiTeks(v, font, 9.5, LEBAR - boxW - 24 - kW), 9.5 * LH);
        butuh(h);
        teksDi(k.toUpperCase(), TEPI, y - 8.5, 7, tebal, ABU);
        para(v, { x: TEPI + kW, max: LEBAR - boxW - 24 - kW, jarak: 2 });
    }
    const kakiInfo = y;
    // the decision box
    const vk = isi.verdict ? VERD[isi.verdict] : ABU;
    const bx = A4[0] - TEPI - boxW;
    page.drawRectangle({
        x: bx,
        y: top - boxH,
        width: boxW,
        height: boxH,
        color: warna(tint(vk, 0.08)),
        borderColor: warna(vk),
        borderWidth: 1,
    });
    page.drawRectangle({ x: bx, y: top - boxH, width: 4, height: boxH, color: warna(vk) });
    teksDi(p.verdict.toUpperCase(), bx + 14, top - 16, 7, tebal, ABU);
    const vt = isi.verdictText ?? p.none;
    const vsz = tebal.widthOfTextAtSize(winAnsi(vt), 15) > boxW - 24 ? 11 : 15;
    teksDi(vt, bx + 14, top - 36, vsz, tebal, vk);
    if (!isi.ajar) {
        teksDi(f1(isi.mean), bx + 14, top - 64, 22, monoB, TINTA);
        teksDi(
            `/100  ${p.mean.toLowerCase()}`,
            bx + 14 + monoB.widthOfTextAtSize(f1(isi.mean), 22) + 4,
            top - 64,
            7.5,
            font,
            ABU,
        );
    }
    y = Math.min(kakiInfo, top - boxH) - 10;

    /* ---------------------------------------------------------- summary */
    const tiles: { k: string; v: string; sub?: string; w?: Rgb }[] = [
        { k: p.mean, v: f1(isi.mean) },
        {
            k: isi.wide ? p.gapWide : p.gap,
            v: num(isi.spread),
            sub: isi.spread === null ? undefined : `>= ${isi.wideAt}`,
            w: isi.wide ? MERAH : undefined,
        },
        { k: p.sheets, v: `${isi.sheets.length}/${isi.expected || isi.sheets.length}` },
        ...(isi.tes
            ? [
                  {
                      k: p.tes,
                      v: num(isi.tes.total),
                      sub: isi.tes.rank ? p.rank(isi.tes.rank, isi.tes.of) : undefined,
                  },
              ]
            : []),
    ];
    if (!isi.ajar) {
        const tw = LEBAR / tiles.length;
        butuh(52);
        page.drawRectangle({
            x: TEPI,
            y: y - 44,
            width: LEBAR,
            height: 44,
            color: warna(LATAR),
            borderColor: warna(GARIS),
            borderWidth: 0.6,
        });
        tiles.forEach((t, i) => {
            const x = TEPI + i * tw;
            if (i) garis(x, y - 6, x, y - 38, 0.5, GARIS);
            teksDi(t.k.toUpperCase(), x + 10, y - 13, 6.5, tebal, ABU);
            teksDi(t.v, x + 10, y - 31, 15, monoB, t.w ?? TINTA);
            if (t.sub) teksDi(t.sub, x + 10 + monoB.widthOfTextAtSize(winAnsi(t.v), 15) + 5, y - 31, 7, mono, ABU);
        });
        y -= 56;
    }

    /* ------------------------------------------------------- score strip */
    if (isi.sheets.length) {
        bagian(p.strip);
        butuh(86);
        const sx = TEPI + 6;
        const sw = LEBAR - 12;
        const sy = y - 34; // bottom of the bar
        const at = (v: number) => sx + (Math.max(0, Math.min(100, v)) / 100) * sw;
        const [hi, lo] = isi.cut;
        page.drawRectangle({
            x: sx,
            y: sy,
            width: at(lo) - sx,
            height: 12,
            color: warna(tint(MERAH, 0.14)),
        });
        page.drawRectangle({
            x: at(lo),
            y: sy,
            width: at(hi) - at(lo),
            height: 12,
            color: warna(tint(AMBER, 0.16)),
        });
        page.drawRectangle({
            x: at(hi),
            y: sy,
            width: sx + sw - at(hi),
            height: 12,
            color: warna(tint(HIJAU, 0.14)),
        });
        page.drawRectangle({
            x: sx,
            y: sy,
            width: sw,
            height: 12,
            borderColor: warna(GARIS),
            borderWidth: 0.6,
        });
        // ticks every 10, the labels every 20
        for (let v = 0; v <= 100; v += 10) {
            garis(at(v), sy, at(v), sy - (v % 20 === 0 ? 4 : 2.5), 0.5, ABU);
            if (v % 20 === 0) tengah(String(v), at(v), sy - 12, 6.5, mono, ABU);
        }
        // the two decision lines
        for (const v of [lo, hi]) {
            garis(at(v), sy - 2, at(v), sy + 15, 0.9, TINTA);
            tengah(String(v), at(v), sy + 18, 7.5, monoB, TINTA);
        }
        // the examiners as dots, the mean as a blue bar
        for (const s of isi.sheets) {
            page.drawCircle({
                x: at(s.score),
                y: sy + 6,
                size: 3.6,
                color: rgb(1, 1, 1),
                borderColor: warna(TINTA),
                borderWidth: 1.1,
            });
        }
        if (isi.mean !== null) {
            page.drawRectangle({
                x: at(isi.mean) - 1.2,
                y: sy - 3,
                width: 2.4,
                height: 18,
                color: warna(BIRU),
            });
        }
        y = sy - 20;
        const leg = [
            ...isi.sheets.map((s) => `${s.by} ${num(s.score)}`),
            ...(isi.mean !== null ? [`${p.meanMark} ${f1(isi.mean)}`] : []),
        ].join("    ");
        para(leg, { f: mono, size: 8, w: ABU });
        para(p.lines(hi, lo), { size: 7.5, w: ABU });
        if (isi.flag) para(p.flag, { size: 8, w: MERAH, f: tebal });
        y -= 2;
    }

    /* --------------------------------------------------------- parameters */
    if (isi.params.length && isi.sheets.length) {
        bagian(p.params);
        const n = isi.sheets.length;
        const cParam = 126;
        const cGap = 34;
        const cEx = Math.max(34, Math.min(60, (LEBAR - cParam - cGap - 120) / n));
        const cConcl = LEBAR - cParam - cGap - cEx * n;
        const xEx = (i: number) => TEPI + cParam + i * cEx;
        const xGap = TEPI + cParam + n * cEx;
        const xConcl = xGap + cGap;
        const kepala = () => {
            butuh(30);
            teksDi(p.param.toUpperCase(), TEPI + 4, y - 9, 6.5, tebal, ABU);
            isi.sheets.forEach((s, i) => tengah(s.by, xEx(i) + cEx / 2, y - 9, 8, monoB, TINTA));
            tengah(p.gap.toUpperCase(), xGap + cGap / 2, y - 9, 6.5, tebal, ABU);
            teksDi(p.concl.toUpperCase(), xConcl + 4, y - 9, 6.5, tebal, ABU);
            garis(TEPI, y - 14, A4[0] - TEPI, y - 14, 0.9, TINTA);
            y -= 14;
        };
        kepala();
        for (const prm of isi.params) {
            const concl = isi.concl[prm.key]?.trim() ?? "";
            const hP = tinggiTeks(prm.label, tebal, 8.5, cParam - 10);
            const hC = concl ? tinggiTeks(concl, font, 8, cConcl - 8) : 0;
            const h = Math.max(hP + 11, hC, 26) + 8;
            if (y - h < BAWAH) {
                baru();
                kepala();
            }
            const yr = y;
            let ly = y - 6;
            for (const l of wrapText(prm.label, tebal, 8.5, cParam - 10)) {
                teksDi(l, TEPI + 4, ly - 8.5, 8.5, tebal, TINTA);
                ly -= 8.5 * LH;
            }
            teksDi(p.weightOf(prm.weight), TEPI + 4, ly - 7.5, 6.5, mono, ABU);
            const vals: number[] = [];
            isi.sheets.forEach((s, i) => {
                const v = s.levels[prm.key];
                const cx = xEx(i) + cEx / 2;
                if (v == null) return tengah("-", cx, yr - 15, 9, mono, ABU);
                vals.push(v);
                tengah(`${v}/${prm.max}`, cx, yr - 14, 9, monoB, TINTA);
                // the level as segments, one per step
                const span = prm.max - prm.min + 1;
                const bw = Math.min(cEx - 12, 40);
                const sg = bw / span;
                for (let k = 0; k < span; k++)
                    page.drawRectangle({
                        x: cx - bw / 2 + k * sg + 0.5,
                        y: yr - 24,
                        width: sg - 1,
                        height: 3.2,
                        color: warna(k + prm.min <= v ? BIRU : GARIS),
                    });
            });
            const gap =
                vals.length === isi.sheets.length && vals.length > 1 ? Math.max(...vals) - Math.min(...vals) : null;
            tengah(gap === null ? "-" : String(gap), xGap + cGap / 2, yr - 15, 9, monoB, gap && gap >= 2 ? MERAH : ABU);
            let cy = yr - 6;
            for (const l of wrapText(concl || "-", font, 8, cConcl - 8)) {
                teksDi(l, xConcl + 4, cy - 8, 8, font, concl ? TINTA : ABU);
                cy -= 8 * LH;
            }
            y -= h;
            garis(TEPI, y, A4[0] - TEPI, y, 0.4, GARIS);
        }
        // the total
        butuh(28);
        page.drawRectangle({ x: TEPI, y: y - 22, width: LEBAR, height: 22, color: warna(LATAR) });
        teksDi(p.total.toUpperCase(), TEPI + 4, y - 14, 7, tebal, BIRU);
        isi.sheets.forEach((s, i) => tengah(num(s.score), xEx(i) + cEx / 2, y - 15, 10.5, monoB, TINTA));
        tengah(num(isi.spread), xGap + cGap / 2, y - 15, 10.5, monoB, isi.wide ? MERAH : TINTA);
        y -= 30;
        if (isi.levels.length)
            para(`${p.levelKey}: ${isi.levels.map((l, i) => `${i + 1} ${l}`).join(" · ")}`, {
                size: 7.5,
                w: ABU,
            });
        for (const s of isi.sheets) {
            if (s.sentAt) para(`${s.by}: ${p.sentAt} ${s.sentAt}`, { size: 7.5, w: ABU, f: mono });
        }
        const ed = isi.sheets.filter((s) => s.edited);
        if (ed.length) {
            y -= 4;
            butuh(30);
            para(p.edited, { f: tebal, size: 8, w: AMBER, x: TEPI + 10, bar: AMBER });
            for (const s of ed) para(`${s.by}  ${s.edited}`, { f: mono, size: 8, x: TEPI + 10, bar: AMBER });
        }
    }

    /* ---------------------------------------------------- catatan, notes */
    const ct = isi.catatan;
    if (ct && (ct.red.length || ct.plus.length || ct.final.trim() || ct.notes.length || ct.label)) {
        bagian(p.catatan);
        if (ct.label) para(`${p.label}: ${ct.label}`, { f: tebal, size: 10, w: BIRU, jarak: 3 });
        const daftar = (judul: string, items: string[], w: Rgb) => {
            if (!items.length) return;
            butuh(26);
            para(`${judul} (${items.length})`, { f: tebal, size: 8.5, w, jarak: 1 });
            for (const t of items) para(`• ${t}`, { size: 9, x: TEPI + 10, max: LEBAR - 10 });
            y -= 3;
        };
        daftar(p.red, ct.red, MERAH);
        daftar(p.plus, ct.plus, HIJAU);
        if (ct.final.trim()) {
            butuh(30);
            para(p.finalNote, { f: tebal, size: 8.5, w: BIRU, x: TEPI + 10, bar: BIRU });
            para(ct.final, { x: TEPI + 10, bar: BIRU, jarak: 4 });
        }
        if (ct.notes.length) {
            butuh(26);
            para(p.notes, { f: tebal, size: 8.5, w: ABU, jarak: 1 });
            for (const n of ct.notes) {
                butuh(24);
                para(n.who, { f: monoB, size: 8, w: BIRU, x: TEPI + 10, bar: GARIS });
                para(n.text, { x: TEPI + 10, bar: GARIS, jarak: 3 });
            }
        }
    }
    if (isi.ba.trim()) {
        bagian(p.ba);
        para(isi.ba, { x: TEPI + 10, bar: AMBER });
    }
    if (isi.other.trim()) {
        bagian(p.other);
        para(isi.other, { x: TEPI + 10, bar: BIRU });
    }

    /* ------------------------------------------------------------ Mengajar */
    if (isi.ajar) {
        const aj = isi.ajar;
        bagian(p.ajar.kesimpulan);
        para(aj.kesimpulan || p.noAnswer, { x: TEPI + 10, bar: BIRU });
        for (const k of ["tambahan", "info"] as const) {
            if (!aj[k]) continue;
            bagian(p.ajar[k]);
            para(aj[k], { x: TEPI + 10, bar: GARIS });
        }
        bagian(p.ajar.baris);
        for (const b of aj.baris) {
            const max = LEBAR - 110;
            butuh(tinggiTeks(b.label, tebal, 9.5, max) + 9);
            kanan(b.skor ?? p.noAnswer, A4[0] - TEPI, y - 9.5, 9, monoB, b.skor ? TINTA : ABU);
            para(b.label, { f: tebal, max });
            if (b.teks) para(b.teks, { size: 9, max });
            y -= 3;
            garis(TEPI, y, A4[0] - TEPI, y, 0.4, GARIS);
            y -= 5;
        }
        if (aj.catatan.length) {
            bagian(p.ajar.catatan);
            for (const c of aj.catatan) {
                butuh(9.5 * LH);
                teksDi(c.t, TEPI, y - 9.5, 8.5, monoB, BIRU);
                para(c.text, { x: TEPI + 44, jarak: 2 });
            }
        }
        if (aj.kedua.length) {
            bagian(p.ajar.kedua);
            for (const g of aj.kedua) {
                butuh(40);
                para(g.label, { f: tebal, w: BIRU, jarak: 1 });
                for (const q of g.tanya) para(`• ${q}`, { size: 9, x: TEPI + 10 });
                para(g.jawab || p.noAnswer, { x: TEPI + 10, bar: BIRU, jarak: 6 });
            }
        }
    }

    /* ------------------------------------------------------------ answers */
    if (isi.groups.length) {
        bagian(isi.stage === "wawancara" ? p.answers : p.answersMeng);
        para(p.cardsLine(isi.cards.answered, isi.cards.skipped, isi.cards.total), {
            size: 8,
            w: ABU,
            jarak: 4,
        });
        for (const g of isi.groups) {
            butuh(60);
            page.drawRectangle({ x: TEPI, y: y - 15, width: LEBAR, height: 15, color: warna(LATAR) });
            page.drawRectangle({ x: TEPI, y: y - 15, width: 3, height: 15, color: warna(BIRU) });
            teksDi(g.label.toUpperCase(), TEPI + 10, y - 10.5, 7.5, tebal, BIRU);
            y -= 22;
            for (const q of g.items) {
                butuh(9.5 * LH * 3 + 8);
                const no = String(q.no).padStart(2, "0");
                teksDi(no, TEPI, y - 9, 8.5, monoB, BIRU);
                const tag = q.prio ? p.prio[q.prio] : null;
                const maxQ = LEBAR - 26 - (tag ? tebal.widthOfTextAtSize(winAnsi(tag), 6.5) + 14 : 0);
                // the priority tag sits at the right of the question's first line
                if (tag) kanan(tag, A4[0] - TEPI, y - 9, 6.5, tebal, q.prio === "wajib" ? BIRU : ABU);
                para(q.text, { f: tebal, size: 9.5, x: TEPI + 26, max: maxQ });
                if (q.skipped && !q.answer.trim())
                    para(p.skipped, { size: 8.5, w: ABU, x: TEPI + 26, f: font, jarak: 5 });
                else para(q.answer.trim() || p.noAnswer, { size: 9.5, x: TEPI + 26, bar: BIRU, jarak: 6 });
            }
            y -= 4;
        }
    }

    /* ------------------------------------------------------------ sign-off */
    if (isi.penguji.length) {
        const rows = Math.ceil(isi.penguji.length / 3);
        const need = 36 + rows * 62;
        butuh(Math.min(need, 150));
        bagian(p.signoff);
        const colW = LEBAR / 3;
        isi.penguji.forEach((k, i) => {
            const col = i % 3;
            if (col === 0 && i) y -= 62;
            const x = TEPI + col * colW;
            butuh(62);
            garis(x, y - 40, x + colW - 18, y - 40, 0.7, TINTA);
            teksDi(k, x, y - 52, 9, monoB, TINTA);
            teksDi(
                `${p.signLine} · ${p.dateLine}`,
                x + monoB.widthOfTextAtSize(winAnsi(k), 9) + 8,
                y - 52,
                7,
                font,
                ABU,
            );
        });
        y -= 62;
    }

    /* ------------------------------------------------------ head and foot */
    const pages = doc.getPages();
    const waktuBuat = new Intl.DateTimeFormat(isi.lang === "id" ? "id-ID" : "en-GB", {
        timeZone: "Asia/Jakarta",
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    }).format(new Date(isi.madeAt));
    pages.forEach((pg, i) => {
        page = pg;
        const top0 = A4[1] - 34;
        let lx = TEPI;
        if (logo) {
            const h = 24;
            const w = (logo.width / logo.height) * h;
            pg.drawImage(logo, { x: TEPI, y: top0 - h, width: w, height: h });
            lx = TEPI + w + 9;
        }
        teksDi(p.lab, lx, top0 - 10, 9.5, tebal, TINTA);
        teksDi(`${p.rek}  ·  ${isi.stageNama}`, lx, top0 - 21, 7.5, font, ABU);
        kanan(kode, A4[0] - TEPI, top0 - 10, 8, monoB, BIRU);
        kanan(isi.nama, A4[0] - TEPI, top0 - 21, 7.5, font, ABU);
        // the dimension line: a blue rule with a tick every 12 pt, a long one every 60
        const ly = top0 - 34;
        garis(TEPI, ly, A4[0] - TEPI, ly, 1.1, BIRU);
        for (let x = TEPI, k = 0; x <= A4[0] - TEPI + 0.1; x += 12, k++)
            garis(x, ly, x, ly - (k % 5 === 0 ? 5 : 2.5), 0.5, BIRU);
        // foot
        garis(TEPI, 40, A4[0] - TEPI, 40, 0.5, GARIS);
        teksDi(p.internal, TEPI, 28, 7, font, ABU);
        kanan(p.page(i + 1, pages.length), A4[0] - TEPI, 28, 7.5, mono, TINTA);
        teksDi(p.made(waktuBuat), TEPI, 19, 6.5, font, ABU);
    });

    return doc.save();
}
