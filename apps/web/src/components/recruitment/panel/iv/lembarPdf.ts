/**
 * The Lembar PDF of one CaAs in Penilaian: gathers what the screen already holds (the Penilaian row with every
 * examiner's levels, the Catatan Khusus and the conclusions) and the one thing it does not (the interview cards
 * and their answers, from the read-only sheet), then hands it to the PDF builder and saves the file.
 *
 * The paper is in the language of the screen.
 */
import { localeOf } from "../../../../lib/app";
import { isFail } from "../../../../lib/recruitment/client";
import { fetchIvSheet, type IvNilaiResponse, type IvNilaiRow } from "../../../../lib/recruitment/iv-client";
import type { IvStage } from "../../../../lib/recruitment/interview";
import { buatPdfLembar, namaBerkasLembar, type LembarPdfIsi } from "../../../../lib/recruitment/iv-lembar-pdf";
import type { Lang } from "../../../../lib/kelas";
import { ringkasAjar, type RekapRow } from "../../../../lib/recruitment/mengajar";
import { CK } from "./catatanStrings";
import { fmtEdit } from "./editedStrings";
import { IV, bi } from "./ivStrings";

const wib = (iso: string, lang: "id" | "en", o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(localeOf(lang), { timeZone: "Asia/Jakarta", ...o }).format(new Date(iso));

/** "Senin, 30 November 2026 · 09:40 WIB" */
const slotWhen = (iso: string, lang: "id" | "en") =>
    `${wib(iso, lang, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · ${wib(iso, "en", { hour: "2-digit", minute: "2-digit", hour12: false })} WIB`;

/** "Senin 09:58" */
const sentAt = (iso: string, lang: "id" | "en") =>
    `${wib(iso, lang, { weekday: "long" })} ${wib(iso, "en", { hour: "2-digit", minute: "2-digit", hour12: false })}`;

/** The paper's data for one row, or null when the sheet could not be read. */
async function kumpulLembarPdf(
    r: IvNilaiRow,
    d: IvNilaiResponse,
    stage: IvStage,
    screenLang: Lang,
): Promise<LembarPdfIsi | null> {
    const lang = screenLang === "id" ? "id" : "en";
    const sheet = await fetchIvSheet(stage, r.id);
    if (isFail(sheet)) return null;
    const w = IV(lang);
    const ck = CK[lang];
    const shared = sheet.shared;
    const answers = shared?.answers ?? {};
    const skipped = new Set(shared?.skipped ?? []);

    // The cards in the template's order, numbered as the sheet numbers them; only those with an answer or a skip.
    const qs = sheet.template.questions;
    const groups = sheet.template.groups
        .map((g) => ({
            label: bi(g.label, lang),
            items: qs.flatMap((q, i) => {
                if (q.g !== g.key) return [];
                const answer = answers[q.id] ?? "";
                const skip = skipped.has(q.id);
                if (!answer.trim() && !skip) return [];
                return [{ no: i + 1, text: bi(q.t, lang), prio: q.prio ?? null, answer, skipped: skip }];
            }),
        }))
        .filter((g) => g.items.length);
    const items = groups.flatMap((g) => g.items);
    const answered = items.filter((x) => x.answer.trim()).length;
    const skippedN = items.filter((x) => x.skipped && !x.answer.trim()).length;

    const ct = r.ct;
    const tagLabel = (kind: "red" | "plus", key: string) => {
        const t = d.tags?.[kind].find((x) => x.key === key);
        return t ? bi(t.label, lang) : key;
    };
    const verdictText = r.case?.status ? w.nilai.case[r.case.status] : r.verdict ? w.nilai.verdict[r.verdict] : null;

    return {
        lang,
        stage,
        stageNama: w.title[stage],
        nama: r.nama,
        nim: r.nim,
        kelas: sheet.candidate.kelas || null,
        room: sheet.slot?.room || r.room,
        when: sheet.slot?.startsAt ? slotWhen(sheet.slot?.startsAt, lang) : null,
        booth: sheet.slot?.booth || r.booth,
        penguji: sheet.pair.map((x) => x.kode),
        params: (r.params ?? d.params).map((x) => ({
            key: x.key,
            label: bi(x.label, lang),
            min: x.min,
            max: x.max,
            weight: x.weight,
        })),
        levels: d.levels.map((x) => bi(x, lang)),
        cut: d.cut,
        wideAt: d.wide,
        sheets: r.sheets.map((s) => {
            const at = r.detail.find((x) => x.by === s.by);
            return {
                by: s.by,
                score: s.score,
                levels: at?.levels ?? {},
                sentAt: at?.at ? sentAt(at.at, lang) : null,
                edited: s.editedAt ? `${fmtEdit(s.editedAt, lang)} (${s.edits || 1}x)` : null,
            };
        }),
        expected: r.expected,
        mean: r.mean,
        spread: r.spread,
        wide: r.wide,
        flag: r.flag,
        verdict: r.case?.status ? null : r.verdict,
        verdictText,
        tes:
            stage === "wawancara" && r.total !== null
                ? { total: r.total, rank: sheet.scores?.rank ?? null, of: sheet.scores?.of ?? 0 }
                : null,
        concl: r.concl,
        ba: r.ba,
        other: shared?.other ?? "",
        catatan: ct
            ? {
                  label: r.label ? ck.labels[r.label] : null,
                  red: ct.red.map((k) => tagLabel("red", k)),
                  plus: ct.plus.map((k) => tagLabel("plus", k)),
                  final: ct.final,
                  notes: ct.notes.map((n) => ({ who: ck.roles[n.who] ?? n.who, text: n.text })),
              }
            : null,
        groups,
        cards: { total: qs.length, answered, skipped: skippedN },
        madeAt: new Date().toISOString(),
    };
}

/** Saves the paper in the browser. Returns false when the sheet could not be read. */
export async function unduhLembarPdf(
    r: IvNilaiRow,
    d: IvNilaiResponse,
    stage: IvStage,
    screenLang: Lang,
): Promise<boolean> {
    const isi = await kumpulLembarPdf(r, d, stage, screenLang);
    if (!isi) return false;
    await simpan(isi);
    return true;
}

async function simpan(isi: LembarPdfIsi) {
    const bytes = await buatPdfLembar(isi);
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = namaBerkasLembar(isi);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** The paper of one sent sheet of Mengajar; `hasil` is what its form calls the result. False when it could not be read. */
export async function unduhLembarMengajar(r: RekapRow, hasil: string | null, screenLang: Lang): Promise<boolean> {
    const stage = "mengajar";
    const lang = screenLang === "id" ? "id" : "en";
    const sheet = await fetchIvSheet(stage, r.id);
    if (isFail(sheet) || !sheet.shared) return false;
    const { template: t, shared, slot } = sheet;
    const isi = ringkasAjar(t.params, shared);
    await simpan({
        lang,
        stage,
        stageNama: IV(lang).title[stage],
        nama: r.nama,
        nim: r.nim,
        kelas: sheet.candidate.kelas || null,
        room: slot?.room ?? r.room,
        when: slot ? slotWhen(slot.startsAt, lang) : null,
        booth: null,
        penguji: sheet.pair.map((x) => x.kode),
        params: [],
        levels: [],
        cut: t.cut,
        wideAt: t.wide,
        sheets: [],
        expected: 0,
        mean: null,
        spread: null,
        wide: false,
        flag: false,
        verdict: r.verdict,
        verdictText: hasil,
        tes: null,
        concl: {},
        ba: "",
        other: "",
        catatan: null,
        groups: [],
        cards: { total: 0, answered: 0, skipped: 0 },
        ajar: {
            ...isi,
            varian: sheet.varian?.huruf ?? null,
            baris: isi.baris.map((x) => ({
                label: bi(x.label, lang),
                skor: x.skor === null ? null : `${x.skor} ${bi(t.levels[x.skor - 1] ?? { id: "", en: "" }, lang)}`,
                teks: x.teks,
            })),
            kedua: t.groups
                .map((g) => ({
                    label: bi(g.label, lang),
                    tanya: t.questions
                        .filter((q) => q.g === g.key && shared.answers[`_t:${q.id}`])
                        .map((q) => bi(q.t, lang)),
                    jawab: (shared.answers[`_j:${g.key}`] ?? "").trim(),
                }))
                .filter((g) => g.tanya.length || g.jawab),
        },
        madeAt: new Date().toISOString(),
    });
    return true;
}
