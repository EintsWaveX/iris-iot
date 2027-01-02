/**
 * Cutting a stage, and the envelope with its result.
 */
// ===== Imports =====

import type { TesDetail } from "./exam/score-api.js";
import type { Ajar, RingkasAjar } from "./interview/teaching.js";
import type { Hadir } from "./tubes/scores.js";
import type { CandidateStatus, DocKind, DocVerdict } from "./types-candidate.js";
import type { EventKind, EventLite, StageKey } from "./types-edition.js";

// ===== Types =====

export type Proposal = (typeof PROPOSALS)[number];

/** What an envelope can hold: the proposals a lock lets through. */
export type FinalResult = Exclude<Proposal, "tahan">;

export type CutStage = (typeof CUT_STAGES)[number];

/** A row of the Cutting board. */
export interface CutRowView {
    id: number;
    nim: string;
    /** Kode CaAs */
    kode: string | null;
    nama: string;
    kelas: string | null;
    /** First Meet and Tes Tulis attendance */
    fm: boolean;
    tt: boolean;
    /** Logika, FITB, Debugging, Live Coding */
    parts: (number | null)[];
    total: number | null;
    /** Berkas only: the status and the optional score */
    berkas: { status: CandidateStatus; score: number | null; docs: number } | null;
    /** From the Berkas review, shown as reasons in every stage */
    ipk: number | null;
    potensiCut: boolean;
    revisions: number;
    /** The Catatan Panitia, first 140 characters; hasPanitiaNote says whether there is any */
    panitiaNote: string | null;
    hasPanitiaNote: boolean;
    proposal: Proposal | null;
    /** The proposer's 3-letter code */
    proposedBy: string | null;
    locked: boolean;
    note: string | null;
    /** The candidate opened their envelope (after the reveal) */
    opened: boolean | null;
    /** Wawancara and Mengajar only: what the examiners' sheets say */
    iv?: {
        mean: number | null;
        spread: number | null;
        wide: boolean;
        /** A red flag: Attitude or Komitmen rated low, so a Fix Lolos is held at Ragu-ragu */
        flag: boolean;
        /** Catatan Khusus: the label and how many red notes and plus points (null with no checklist) */
        label: "jago" | "perhatian" | "banyak" | "standar" | null;
        red: number;
        plus: number;
        verdict: "lolos" | "ragu" | "cut" | null;
        suggested: "lolos" | "ragu" | "cut" | null;
        sheets: number;
        expected: number;
        case: { kind: string; status: "susulan" | "gugur" | null } | null;
        /** Mengajar only: the interview score, for the order */
        waw?: number | null;
    } | null;
    /** Tubes only: the CaAs's team, its topic and how complete its submission is */
    tubes?: {
        team: string | null;
        topic: string | null;
        submission: "none" | "partial" | "complete" | "late" | "over" | null;
        hadir: Hadir | null;
    } | null;
}

export interface CutLock {
    /** Everyone on the board is locked */
    locked: boolean;
    /** Added after the lock and not locked yet; 0 while nobody is locked */
    sisa: number;
    lockedBy: string | null;
    lockedAt: string | null;
    /** When the envelopes open, once locked */
    revealAt: string | null;
    /** What locking would use now: the stage's Pengumuman start */
    defaultRevealAt: string | null;
    /** Past revealAt: unlocking is over */
    revealed: boolean;
    opened: number;
}

/** GET results?stage= (cuttingPropose) */
export interface CutBoardResponse {
    ok: true;
    stage: CutStage;
    rows: CutRowView[];
    tally: { lolos: number; gagal: number; tahan: number; belum: number; total: number };
    lock: CutLock;
    /** What the deck aims for, from PRD 3 targets, for the threshold card */
    target: { min: number; max: number } | null;
    /** What a score of this stage is out of */
    skala: number;
    /** Tes Tulis only: the scores are frozen by Finalkan (true) or still provisional (false) */
    scoreFinal?: boolean | null;
    /** Tubes and Mengajar only: the recap has not been sent, so the rows say nothing of it */
    belumDikirim?: boolean;
    /** Mengajar only: what its form calls Lolos, Ragu-ragu and Cut */
    hasil?: Ajar["hasil"];
    now: string;
}

/**
 * GET cutting-detail?id=&stage= (cuttingPropose): everything the Cutting drawer shows for one candidate, so
 * nobody has to open Kandidat, Berkas or Penilaian to see why a row sits where it does.
 */
export interface CutDetailResponse {
    ok: true;
    stage: CutStage;
    candidate: {
        id: number;
        nim: string;
        nama: string;
        kelas: string | null;
        angkatan: string | number | null;
        prodi: string | null;
        /** The Berkas status as stored */
        status: string;
        ipk: number | null;
        potensiCut: boolean;
        revisions: number;
        reviewNote: string | null;
        reviewedBy: string | null;
        reviewedAt: string | null;
        berkasScore: number | null;
        /** The whole Catatan Panitia */
        panitiaNote: string | null;
        /** The candidates right: may change the Catatan from here */
        canEditNote: boolean;
    };
    /** Files with Admin's verdicts; null without the documents right */
    files: { kind: DocKind; verdict: DocVerdict | null; note: string | null; replaced: boolean }[] | null;
    /** First Meet and test evenings so far: when and how they checked in, or that they did not */
    attendance: {
        title: string;
        stage: StageKey | null;
        kind: EventKind;
        on: string;
        at: string | null;
        via: string | null;
        by: string | null;
        reason: string | null;
    }[];
    /** The stages before this one: the result and score each gave */
    trail: {
        stage: CutStage;
        score: number | null;
        max: number;
        verdict: "lolos" | "ragu" | "cut" | null;
        proposal: Proposal | null;
        locked: boolean;
    }[];
    /** Wawancara, Tubes and Mengajar only */
    iv: {
        mean: number | null;
        spread: number | null;
        wide: boolean;
        flag: boolean;
        verdict: "lolos" | "ragu" | "cut" | null;
        suggested: "lolos" | "ragu" | "cut" | null;
        sheets: { by: string; score: number; editedAt?: string | null; edits?: number }[];
        expected: number;
        case: { kind: string; status: "susulan" | "gugur" | null } | null;
        /** The examiners' shared conclusion per parameter, empty text when none was written */
        conclusions: { label: { id: string; en: string }; text: string }[];
        /** Catatan Khusus written out: null when the template has no checklist */
        catatan: {
            label: "jago" | "perhatian" | "banyak" | "standar";
            /** The label was picked by hand */
            manual: boolean;
            red: { id: string; en: string }[];
            plus: { id: string; en: string }[];
            /** `who` is an examiner's code, or pjDalam, pjLuar, lain */
            notes: { who: string; text: string }[];
            final: string;
        } | null;
        /** Mengajar only: what the pair wrote */
        ajar?: RingkasAjar | null;
        /** Tubes only: what the total (`mean`) is made of; Sistem IoT and Bonus are the group's */
        tubes?: {
            hadir: Hadir | null;
            p: number | null;
            k: number | null;
            sistem: number | null;
            bonus: number | null;
        };
    } | null;
    /** Who proposed what and when in this stage, newest first */
    history: { proposal: Proposal | null; by: string; at: string; note: string | null }[];
    /**
     * Tes Tulis only: every part, question and Live Coding problem behind the score.
     * Null when the candidate never sat the test. Always absent in other stages.
     */
    tes?: TesDetail | null;
}

/** POST propose */
export interface ProposeRequest {
    stage: CutStage;
    /** Left out, the choice or the note stays as it is. `dari` is the note this one started from: another one there now refuses it (berubah). */
    items: { id: number; proposal?: Proposal | null; note?: string | null; dari?: string }[];
}

export interface ProposeResponse {
    ok: true;
    changed: number;
    /** Proposals by someone else that this call replaced */
    overwrote: { id: number; by: string }[];
    /** After the write: a board with a later `now` has it in */
    now: string;
}

export interface LockResponse {
    ok: true;
    locked: boolean;
    revealAt: string | null;
}

/** An envelope as the candidate's inbox sees it. */
export interface EnvelopeView {
    stage: CutStage;
    opened: boolean;
    /** Null until it is opened: a sealed envelope carries nothing about the result */
    result: FinalResult | null;
    /** When the envelope became available */
    revealAt: string;
    /** When the candidate opened it */
    openedAt: string | null;
    /** What they got through (stages passed), for the Gagal copy; no scores */
    through: StageKey[];
}

/** POST envelope-open */
export interface EnvelopeOpenResponse {
    ok: true;
    stage: CutStage;
    result: FinalResult;
    openedAt: string;
    /** The next event after a Lolos */
    next: EventLite | null;
}

// ===== Constants =====

/**
 * What a Panitia member proposes per candidate. "tahan" is a hold: not decided yet. It is never a result: a stage
 * cannot be locked while anyone is held, so a locked row, an envelope and the candidate's standing only ever
 * carry a FinalResult.
 */
export const PROPOSALS = ["lolos", "gagal", "tahan"] as const;

/** The stages that end in a Cutting and an envelope. */
export const CUT_STAGES = ["berkas", "tes_tulis", "wawancara", "tubes", "mengajar", "penerimaan"] as const;
