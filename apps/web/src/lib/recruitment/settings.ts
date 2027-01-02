/**
 * Editable oprec settings (anything that can reasonably be
 * edited is editable by the right Panitia role). One registry: each key has a
 * default, a checker that returns the cleaned value or null, and the right (Hak
 * Akses) its editors hold. The values live in `pengaturan` (no
 * migration); no row means the default. Pure, so the API and the pages share
 * the checks. The API (api/_lib/recruitment/settings.ts) writes an audit line
 * with the before and after of every change.
 *
 * Events (Kalender), rooms (Plotting), the exam parts config and the bank
 * already have their own edit surfaces; this registry holds the rest.
 */
// ===== Imports =====

import { isObj, wholeIn } from "../guards.js";
import { NEAR_LINE } from "./admission/cutting.js";
import { cekKodeCaas, KODE_CAAS_DEF, type KodeCaas } from "./caas-code.js";
import { EXAM_BATAS } from "./exam/config.js";
import { checkKonsol, KONSOL_DEFAULT, type KonsolSetting } from "./exam/console.js";
import { checkPenilaian, PENILAIAN_DEFAULT, type PenilaianSetting } from "./exam/marking.js";
import { TOTAL_SCORE } from "./exam/types.js";
import { AKHIR_MENIT } from "./gates.js";
import { checkTemplate, IV_DEFAULT, type IvTemplate } from "./interview/interview.js";
import { cekMengajar, cekVarian, type VarianSetting } from "./interview/teaching.js";
import { cekQrMap, QR_DEFAULT, type QrMap } from "./outside-qr.js";
import { cekPendaftaran, PENDAFTARAN_DEF, type PendaftaranSetting } from "./registration.js";
import { checkPlotting, PLOTTING_DEFAULT, type PlottingSetting } from "./slots.js";
import { TUBES_NILAI } from "./tubes/defaults.js";
import { cekTubesNilai, type AturTubes } from "./tubes/scores.js";
import { checkTubes, TUBES_DEFAULT, type TubesSetting } from "./tubes/tubes.js";
import { CODE_WINDOW_OFF, checkCodeWindow, type CodeWindow } from "../team/assistant-code.js";
import type { DocKind, RecRights } from "./types.js";

// ===== Types =====

export type SettingKey =
    | "docs"
    | "words"
    | "cutting"
    | "wawancara"
    | "mengajar"
    | "varian"
    | "tubes"
    | "tubesNilai"
    | "tim"
    | "penerimaan"
    | "qr"
    | "kodeCaas"
    | "plotting"
    | "konsol"
    | "penilaian"
    | "pendaftaran"
    | "kehadiran"
    | "codeWindow";

export interface DocSetting {
    /** One of DOC_KINDS; the `kind` stored with an upload. The keys never change once stored. */
    kind: DocKind;
    label: { id: string; en: string };
    required: boolean;
    /** "pdf" is uploaded; "typed" is written in the form. */
    mode: "pdf" | "typed";
    maxMb: number;
}

/**
 * One envelope's wording in one language: the heading and the line for a CaAs
 * who passed and for one who did not. A missing field keeps the built-in text.
 * `{nama}` in a line becomes the CaAs's first name.
 */
export interface WordSide {
    lolosTitle?: string;
    lolosLine?: string;
    gagalTitle?: string;
    gagalLine?: string;
}

export interface WordSetting {
    id?: WordSide;
    en?: WordSide;
}

export type WordField = (typeof WORD_FIELDS)[number];

/**
 * Where a Cutting starts: the Top N and the minimum score the threshold card
 * opens on, and the range of CaAs the deck aims to pass.
 */
export interface CuttingSetting {
    top: number;
    minScore: number;
    targetMin: number;
    targetMax: number;
    /** How many places either side of the line are told as near it */
    near: number;
}

export type EnvelopeKey = (typeof ENVELOPE_KEYS)[number];

export type CuttingStageKey = (typeof CUTTING_STAGES)[number];

export interface SettingMap {
    /** The letters and the number of digits of a Kode CaAs, and with them the list of jurusan */
    kodeCaas: KodeCaas;
    docs: DocSetting[];
    words: Partial<Record<EnvelopeKey, WordSetting>>;
    cutting: Record<string, CuttingSetting>;
    wawancara: IvTemplate;
    mengajar: IvTemplate;
    /** What is different in the code of each variant letter of Mengajar: an answer key */
    varian: VarianSetting;
    /** The Presentasi rubric (the interview engine's template for the Tubes stage) */
    tubes: IvTemplate;
    /** How Tubes is scored: weights, levels, rubric, questions, the length of a turn */
    tubesNilai: AturTubes;
    /** Tubes teams, the topic mode and the submission's parts */
    tim: TubesSetting;
    penerimaan: AcceptSetting;
    /** Which QR each event shows: the IRIS one or one made from a pasted link (recruitment/outside-qr.ts) */
    qr: QrMap;
    /** What a new room starts from, and until when a CaAs may ask or answer */
    plotting: PlottingSetting;
    konsol: KonsolSetting;
    penilaian: PenilaianSetting;
    pendaftaran: PendaftaranSetting;
    /** How many minutes before its end a gathering starts to take attendance */
    kehadiran: { menit: number };
    /** When every Asisten may ask for another code */
    codeWindow: CodeWindow;
}

export type KeepUnit = keyof typeof KEEP_MAX;

/** Penerimaan: the target number of new Asisten, when the edition closes by itself, and how long the data is kept. */
export interface AcceptSetting {
    /** About how many new Asisten (shown in Tinjau as a target, never a limit) */
    quota: number;
    /** The edition closes by itself this many days after the final reveal */
    closeDays: number;
    /** Documents and answers are kept this long after it closed */
    keep: number;
    keepUnit: KeepUnit;
    /** Whether the edition closes by itself closeDays after the reveal (the Ketua can always close it sooner) */
    autoClose: boolean;
    /** How many days after the reveal a new Asisten may choose their code; 0 offers none */
    proposeDays: number;
    /** Making the new accounts turns Asisten in this year on campus, or a later one, into alumni; 0 nobody */
    alumniYear: number;
}

interface SettingDef<K extends SettingKey> {
    key: K;
    /** Short name for the audit line and the edit surface. */
    label: { id: string; en: string };
    /** The right that lets somebody change it, so Hak Akses decides this too. */
    hak: keyof RecRights;
    /** The value used while no row exists. */
    def: SettingMap[K];
    /** The cleaned value, or null when the input is not acceptable. */
    check: (v: unknown) => SettingMap[K] | null;
    /** An answer key: only who may change it reads it, and the audit names no value. */
    rahasia?: true;
}

// ===== Constants =====

export const SETTING_PREFIX = "rec_cfg_";

export const WORD_FIELDS = ["lolosTitle", "lolosLine", "gagalTitle", "gagalLine"] as const;

/** The longest heading and line an editor may write. */
export const WORD_MAX: Record<WordField, number> = {
    lolosTitle: 60,
    lolosLine: 400,
    gagalTitle: 60,
    gagalLine: 400,
};

const ENVELOPE_KEYS = ["berkas", "tulis", "wawancara", "tubes", "mengajar", "penerimaan"] as const;

export const CUTTING_STAGES = ["berkas", "tes_tulis", "wawancara", "tubes", "mengajar"] as const;

/** The fewest and the most minutes of `kehadiran`. */
export const HADIR_MENIT = [5, 240] as const;

/** How long an edition's data may be kept, in either unit: five years. */
export const KEEP_MAX = { hari: 1825, bulan: 60 } as const;

export const ACCEPT_DEFAULT: AcceptSetting = {
    quota: 24,
    closeDays: 14,
    keep: 6,
    keepUnit: "bulan",
    autoClose: true,
    proposeDays: 7,
    alumniYear: 4,
};

const DOC_LABELS: Partial<Record<DocKind, [string, string]>> = {
    biodata: ["Biodata", "Biodata"],
    cv: ["CV ATS", "ATS CV"],
    vision: ["Visi Misi", "Vision and Mission"],
    khs: ["KHS", "KHS"],
    ksm: ["KSM", "KSM"],
    ktm: ["KTM", "KTM"],
    portofolio: ["Portofolio", "Portfolio"],
};

/** The documents of the 2026 edition (types.ts DOC_KINDS and DOC_REQUIRED), as editable defaults. */
export const DOCS_DEFAULT: DocSetting[] = (Object.entries(DOC_LABELS) as [DocKind, [string, string]][]).map(
    ([kind, [id, en]]) => ({
        kind,
        label: { id, en },
        required: kind !== "portofolio",
        mode: "pdf",
        maxMb: 5,
    }),
);

/** The built-in start of each Cutting (the 2026 numbers, PRD 3 Targets). */
export const CUTTING_DEFAULT: Record<(typeof CUTTING_STAGES)[number], CuttingSetting> = {
    berkas: { top: 90, minScore: 0, targetMin: 80, targetMax: 100, near: NEAR_LINE },
    tes_tulis: { top: 60, minScore: 2000, targetMin: 60, targetMax: 80, near: NEAR_LINE },
    // Wawancara and Mengajar score out of 100 (the examiners' sheets); the Mengajar start is the top 24.
    wawancara: { top: 40, minScore: 50, targetMin: 40, targetMax: 50, near: NEAR_LINE },
    tubes: { top: 35, minScore: 0, targetMin: 30, targetMax: 40, near: NEAR_LINE },
    mengajar: { top: 24, minScore: 52, targetMin: 20, targetMax: 23, near: NEAR_LINE },
};

export const SETTINGS: { [K in SettingKey]: SettingDef<K> } = {
    docs: {
        key: "docs",
        label: { id: "Dokumen yang dikirim CaAs", en: "Documents a CaAs sends" },
        hak: "approve",
        def: DOCS_DEFAULT,
        check: checkDocs,
    },
    words: {
        key: "words",
        label: { id: "Teks amplop", en: "Envelope wording" },
        hak: "bank",
        def: {},
        check: checkWords,
    },
    cutting: {
        key: "cutting",
        label: { id: "Titik awal Cutting", en: "Cutting starting point" },
        hak: "bank",
        def: {},
        check: checkCutting,
    },
    wawancara: {
        key: "wawancara",
        label: { id: "Template wawancara", en: "Interview template" },
        hak: "bank",
        def: IV_DEFAULT.wawancara,
        check: checkTemplate,
    },
    mengajar: {
        key: "mengajar",
        label: { id: "Template mengajar", en: "Teaching template" },
        hak: "bank",
        def: IV_DEFAULT.mengajar,
        check: cekMengajar,
    },
    varian: {
        key: "varian",
        label: { id: "Konfigurasi varian mengajar", en: "Teaching variant configuration" },
        hak: "bank",
        def: { isi: {} },
        check: cekVarian,
        rahasia: true,
    },
    tubes: {
        key: "tubes",
        label: { id: "Rubrik presentasi Tubes", en: "Tubes presentation rubric" },
        hak: "bank",
        def: IV_DEFAULT.tubes,
        check: checkTemplate,
    },
    tubesNilai: {
        key: "tubesNilai",
        label: { id: "Penilaian Tubes", en: "Tubes scoring" },
        hak: "bank",
        def: TUBES_NILAI,
        check: cekTubesNilai,
    },
    tim: {
        key: "tim",
        label: { id: "Tim dan pengumpulan Tubes", en: "Tubes teams and submission" },
        hak: "bank",
        def: TUBES_DEFAULT,
        check: checkTubes,
    },
    penerimaan: {
        key: "penerimaan",
        label: { id: "Penerimaan dan penutupan edisi", en: "Acceptance and closing the edition" },
        hak: "accept",
        def: ACCEPT_DEFAULT,
        check: checkAccept,
    },
    qr: {
        key: "qr",
        label: { id: "QR absensi per acara", en: "Attendance QR per event" },
        hak: "attendance",
        def: QR_DEFAULT,
        check: cekQrMap,
    },
    kodeCaas: {
        key: "kodeCaas",
        label: { id: "Kode CaAs dan jurusan", en: "CaAs codes and programmes" },
        hak: "approve",
        def: KODE_CAAS_DEF,
        check: cekKodeCaas,
    },
    plotting: {
        key: "plotting",
        label: { id: "Aturan Plotting", en: "Plotting rules" },
        hak: "plotting",
        def: PLOTTING_DEFAULT,
        check: checkPlotting,
    },
    konsol: {
        key: "konsol",
        label: { id: "Pilihan cepat Konsol tes", en: "Quick choices of the test console" },
        hak: "plotting",
        def: KONSOL_DEFAULT,
        check: checkKonsol,
    },
    penilaian: {
        key: "penilaian",
        label: { id: "Aturan Penilaian", en: "Scoring rules" },
        hak: "bank",
        def: PENILAIAN_DEFAULT,
        check: checkPenilaian,
    },
    pendaftaran: {
        key: "pendaftaran",
        label: { id: "Formulir pendaftaran", en: "Registration form" },
        hak: "approve",
        def: PENDAFTARAN_DEF,
        check: cekPendaftaran,
    },
    kehadiran: {
        key: "kehadiran",
        label: { id: "Aturan Kehadiran", en: "Attendance rules" },
        hak: "attendance",
        def: { menit: AKHIR_MENIT },
        check: (v) => {
            const menit = isObj(v) ? wholeIn(v.menit, ...HADIR_MENIT) : null;
            return menit === null ? null : { menit };
        },
    },
    codeWindow: {
        key: "codeWindow",
        label: { id: "Ganti kode asisten", en: "Changing an assistant code" },
        hak: "accept",
        def: CODE_WINDOW_OFF,
        check: checkCodeWindow,
    },
};

export const SETTING_KEYS = Object.keys(SETTINGS) as SettingKey[];

// ===== Functions =====

function checkAccept(v: unknown): AcceptSetting | null {
    if (!isObj(v)) return null;
    const quota = wholeIn(v.quota, 1, 200);
    const closeDays = wholeIn(v.closeDays, 0, 365);
    // Rows saved before the unit existed count in months.
    const keepUnit = (v.keepUnit ?? "bulan") as KeepUnit;
    if (keepUnit !== "hari" && keepUnit !== "bulan") return null;
    const keep = wholeIn(v.keep ?? v.retentionMonths, 1, KEEP_MAX[keepUnit]);
    // Rows saved before the last three existed have none of them: the default stands in.
    const proposeDays = wholeIn(v.proposeDays ?? ACCEPT_DEFAULT.proposeDays, 0, 60);
    const alumniYear = wholeIn(v.alumniYear ?? ACCEPT_DEFAULT.alumniYear, 0, 8);
    if (quota === null || closeDays === null || keep === null || proposeDays === null || alumniYear === null)
        return null;
    if (v.autoClose !== undefined && typeof v.autoClose !== "boolean") return null;
    return { quota, closeDays, keep, keepUnit, autoClose: v.autoClose ?? true, proposeDays, alumniYear };
}

const txt = (v: unknown, max: number): string | null => {
    if (typeof v !== "string") return null;
    const t = v.trim();
    return t.length > 0 && t.length <= max ? t : null;
};

function checkDocs(v: unknown): DocSetting[] | null {
    if (!Array.isArray(v) || v.length < 1 || v.length > 20) return null;
    const out: DocSetting[] = [];
    const seen = new Set<string>();
    for (const r of v) {
        if (!isObj(r) || !isObj(r.label)) return null;
        const kind = typeof r.kind === "string" && /^[a-z][a-z0-9_]{1,23}$/.test(r.kind) ? r.kind : null;
        const id = txt(r.label.id, 40);
        const en = txt(r.label.en, 40);
        const maxMb = wholeIn(r.maxMb, 1, 25);
        if (!kind || !id || !en || maxMb === null || seen.has(kind)) return null;
        if (typeof r.required !== "boolean" || (r.mode !== "pdf" && r.mode !== "typed")) return null;
        seen.add(kind);
        out.push({
            kind: kind as DocKind,
            label: { id, en },
            required: r.required,
            mode: r.mode,
            maxMb,
        });
    }
    return out;
}

function checkSide(s: unknown): WordSide | null {
    if (!isObj(s)) return null;
    const out: WordSide = {};
    for (const [k, v] of Object.entries(s)) {
        if (!(WORD_FIELDS as readonly string[]).includes(k)) return null;
        const t = txt(v, WORD_MAX[k as WordField]);
        if (t === null) return null;
        out[k as WordField] = t;
    }
    return out;
}

function checkWords(v: unknown): SettingMap["words"] | null {
    if (!isObj(v)) return null;
    const out: SettingMap["words"] = {};
    for (const [k, w] of Object.entries(v)) {
        if (!(ENVELOPE_KEYS as readonly string[]).includes(k) || !isObj(w)) return null;
        const entry: WordSetting = {};
        for (const lang of ["id", "en"] as const) {
            if (w[lang] === undefined) continue;
            const side = checkSide(w[lang]);
            if (!side) return null;
            if (Object.keys(side).length) entry[lang] = side;
        }
        if (entry.id || entry.en) out[k as EnvelopeKey] = entry;
    }
    return out;
}

/** The setting key of a stage's envelope (the Written Test is "tulis"). */
export const envelopeKey = (stage: string): EnvelopeKey | null =>
    stage === "tes_tulis"
        ? "tulis"
        : (ENVELOPE_KEYS as readonly string[]).includes(stage)
          ? (stage as EnvelopeKey)
          : null;

/** The wording the editors set for one stage's envelope in one language; empty where the built-in text stands. */
export function wordsFor(words: SettingMap["words"] | undefined, stage: string, lang: "id" | "en"): WordSide {
    const k = envelopeKey(stage);
    return (k && words?.[k]?.[lang]) || {};
}

/** A line with `{nama}` filled in. */
export const isiNama = (line: string, nama: string): string => line.replaceAll("{nama}", nama);

function checkCutting(v: unknown): SettingMap["cutting"] | null {
    if (!isObj(v)) return null;
    const out: SettingMap["cutting"] = {};
    for (const [stage, c] of Object.entries(v)) {
        if (!(CUTTING_STAGES as readonly string[]).includes(stage) || !isObj(c)) return null;
        const top = wholeIn(c.top, 1, 500);
        const minScore = wholeIn(c.minScore, 0, EXAM_BATAS.total[1]);
        const targetMin = wholeIn(c.targetMin, 1, 500);
        const targetMax = wholeIn(c.targetMax, 1, 500);
        const near = wholeIn(c.near ?? NEAR_LINE, 0, 50);
        if (top === null || minScore === null || targetMin === null || targetMax === null || near === null) return null;
        if (targetMin > targetMax) return null;
        out[stage] = { top, minScore, targetMin, targetMax, near };
    }
    return out;
}

/**
 * The start of one Cutting: what the editors set, or the built-in numbers; null where a stage has none.
 * `total`: what the test is out of, which the built-in line of Tes Tulis is a half of.
 */
export function cuttingFor(
    map: SettingMap["cutting"] | undefined,
    stage: string,
    total: number = TOTAL_SCORE,
): CuttingSetting | null {
    if (!(CUTTING_STAGES as readonly string[]).includes(stage)) return null;
    const k = stage as (typeof CUTTING_STAGES)[number];
    // A setting saved before `near` existed has none.
    const bawaan = { ...CUTTING_DEFAULT[k] };
    if (k === "tes_tulis") bawaan.minScore = Math.round((bawaan.minScore * total) / TOTAL_SCORE);
    return { ...bawaan, ...map?.[k] };
}

export const isSettingKey = (k: unknown): k is SettingKey =>
    typeof k === "string" && (SETTING_KEYS as string[]).includes(k);

export const settingRow = (k: SettingKey) => `${SETTING_PREFIX}${k}`;

/** Whether somebody with these rights may change this setting. */
export const bolehUbah = (k: SettingKey, p: { hak: RecRights } | null): boolean => !!p && p.hak[SETTINGS[k].hak];
