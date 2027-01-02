/**
 * A candidate: status, biodata, documents, their account, and the Panitia's list and review.
 */
// ===== Imports =====

import type { PnAkhir } from "./admission/api.js";
import type { SettingMap } from "./settings.js";
import type { CutStage, EnvelopeView } from "./types-cutting.js";
import type { EditionInfo, StageKey } from "./types-edition.js";

// ===== Types =====

export type CandidateStatus = (typeof CANDIDATE_STATUS)[number];

export type DocKind = (typeof DOC_KINDS)[number];

/** A key of the `kodeCaas` setting's jurusan; PRODI are the three it starts with */
export type Prodi = string;

export type DocVerdict = (typeof DOC_VERDICTS)[number];

export interface Biodata {
    /** Entry year, e.g. 2025 */
    angkatan: number;
    /** e.g. TT-49-03 */
    kelas: string;
    /** Digits, with an optional leading + */
    phone: string;
    lineId: string;
    /** Address in Bandung. Only the in-IRIS form asked for it. */
    address?: string;
    /** One line. Only the in-IRIS form asked for it. */
    motivation?: string;
    /** The Google Form's answers, on candidates the Panitia added by hand */
    prodi?: Prodi;
    /** Takes the IoT course */
    mkIot?: boolean;
    /** Takes the IoT practicum; asked of Teknik Elektro only, null for the others */
    praktikumIot?: boolean | null;
}

export interface RecDocument {
    kind: DocKind;
    size: number;
    uploadedAt: string;
    note: string | null;
    /** The Admin's check of this file, shown to the CaAs only while a revision is asked */
    verdict?: DocVerdict | null;
}

export interface CandidateSelf {
    id: number;
    status: CandidateStatus;
    stage: StageKey;
    appliedAt: string;
    biodata: Biodata;
    /** The note Admin left when asking for a revision */
    reviewNote: string | null;
}

/** GET me (Praktikan only) */
/** A CaAs signed in with NIM and Kode CaAs, apart from the practicum sign-in */
export interface OprecAccount {
    nim: string;
    nama: string;
    /** Null when the Panitia took the CaAs out of the edition, or never gave a code */
    kode: string | null;
}

/** GET account; POST account-signin answers the same shape */
export interface AccountResponse {
    ok: true;
    account: OprecAccount | null;
}

/** POST account-reset: a new Kode CaAs; every device is signed out */
export interface AccountResetResponse {
    ok: true;
    kode: string;
}

/** POST account-codes: codes for every CaAs without one */
export interface AccountCodesResponse {
    ok: true;
    dibuat: number;
    /** Still without: no jurusan on file, or its letter is full */
    tanpa: { id: number; nim: string }[];
}

export interface MeResponse {
    ok: true;
    edition: EditionInfo | null;
    candidate: CandidateSelf | null;
    /** Their own, with the id berkas needs to open one */
    documents: (RecDocument & { id: number })[];
    /** Revealed envelopes only; a sealed one carries no result (see EnvelopeView) */
    envelopes: EnvelopeView[];
    /** Locked but not yet revealed: stage and time only */
    pending: { stage: CutStage; revealAt: string }[];
    /** Accepted, and they opened the envelope that says so: their code */
    akhir: PnAkhir | null;
    /** Whether Daftar is open right now (the server's own gate check) */
    daftarOpen: boolean;
    /** The envelope wording the editors changed (Ubah Teks Amplop); an envelope not listed keeps the built-in text */
    words?: SettingMap["words"];
    /** Server clock, ISO: the envelope timer counts from it, never from the device clock */
    now: string;
}

export interface CandidateRow {
    id: number;
    nim: string;
    /** Kode CaAs; null when none was given yet */
    kode: string | null;
    nama: string;
    kelas: string | null;
    angkatan: number | null;
    status: CandidateStatus;
    stage: StageKey;
    appliedAt: string;
    /** How many of the required documents are uploaded */
    docs: number;
    /** The Google Form's prodi, on candidates the Panitia added by hand; null otherwise */
    prodi: Prodi | null;
    /** IPK as a number, null when none was entered */
    ipk: number | null;
    /** Potensi Cut: flagged by the Panitia while checking the files */
    potensiCut: boolean;
    /** How many times a revision was asked; with the status "applied" it means "resubmitted, check again" */
    revisions: number;
}

/** GET candidates (Panitia). Query: stage, status, q. */
export interface CandidatesResponse {
    ok: true;
    candidates: CandidateRow[];
}

/** GET candidate?id= (Panitia). biodata and documents are null without the documents right. */
export interface CandidateDetailResponse {
    ok: true;
    candidate: CandidateRow & {
        /** The practicum roster's name for this NIM, null when it is not on the roster */
        namaRoster: string | null;
        reviewNote: string | null;
        reviewedBy: string | null;
        reviewedAt: string | null;
        /** Nilai Berkas, only with the documents right */
        berkasScore: number | null;
        /** Catatan Panitia: only the Panitia see it */
        panitiaNote: string | null;
    };
    biodata: Biodata | null;
    documents: BerkasFile[] | null;
    /** The Cutting of Berkas is locked for them: no more revision, and an approval stays */
    berkasLocked: boolean;
    /** What happened so far, oldest first; a result only once it was announced */
    riwayat: {
        apa: "daftar" | "berkas" | "hadir" | "alpa" | "lolos" | "gagal";
        stage: StageKey | null;
        /** The event's name, for attendance */
        judul: string | null;
        /** An instant; for an absence the day */
        at: string;
        /** Code of the Asisten who did it */
        by: string | null;
    }[];
}

export type TicketResponse = { ok: true; sama: true } | { ok: true; sama: false; url: string; tiket: string };

export interface DocumentResponse {
    ok: true;
    document: RecDocument;
    /** applied again after a revision upload */
    status: CandidateStatus;
}

export interface CandidateAddResponse {
    ok: true;
    /** `kode` is what they sign in with; null when their jurusan has no letter */
    candidate: { id: number; nim: string; nama: string; kode: string | null };
}

/** POST withdraw */
export interface WithdrawResponse {
    ok: true;
    status: "withdrawn";
}

/** POST review */
interface ReviewRequest {
    id: number;
    /** `mark` keeps the marks and the score as they are made, and decides nothing */
    decision: "approve" | "revision" | "withdraw" | "mark";
    /** Required with a revision */
    note?: string;
    /** uploadedAt of each file as it was read; a file replaced meanwhile answers 409 `berubah` */
    seen?: Partial<Record<DocKind, string>>;
}

export interface ReviewResponse {
    ok: true;
    status: "approved" | "revision" | "applied";
}

/** One file as Admin sees it while checking Berkas. GET berkas?id=[&unduh=1][&v=1] opens it (v=1 is the file a re-upload replaced). */
export interface BerkasFile {
    id: number;
    kind: DocKind;
    size: number;
    uploadedAt: string;
    note: string | null;
    verdict: DocVerdict | null;
    /** A re-upload replaced an earlier file (V1); V2 is this one */
    hasPrev: boolean;
    prevUploadedAt: string | null;
}

/** POST review also takes a score and a verdict per file. */
export interface ReviewRequestS2 extends ReviewRequest {
    /** 0 to 100, or null to clear; ignored by Cutting */
    score?: number | null;
    files?: Partial<Record<DocKind, DocVerdict | null>>;
}

// ===== Constants =====

export const CANDIDATE_STATUS = ["applied", "revision", "approved", "withdrawn", "out", "accepted"] as const;

/**
 * Every PDF kind a candidate may have. The keys never change once stored;
 * `letter` and `other` are not asked for by default.
 */
export const DOC_KINDS = ["cv", "letter", "vision", "biodata", "other", "ktm", "khs", "ksm", "portofolio"] as const;

/**
 * Keys for a document added in Atur Berkas (Tambah Berkas), after the
 * defaults are all in the list: the retired `letter` and `other`. The upload
 * relay's key pattern (tp/r2.ts) lists the kinds, so a new key needs the
 * relay redeployed; these two already pass. The key never changes once stored.
 */
export const DOC_SPARE: readonly DocKind[] = ["letter", "other"];

/**
 * The PDFs an application needs, the team's own list: Biodata, CV ATS, Visi Misi (with Motivasi and Ide Inovasi),
 * KHS, KSM and KTM.
 */
export const DOC_REQUIRED: readonly DocKind[] = ["biodata", "cv", "vision", "khs", "ksm", "ktm"];

/** The three study programmes the oprec is open to: S1 Teknik Elektro, Telekomunikasi, Biomedis. */
export const PRODI = ["te", "tt", "tb"] as const;

/** Admin's check of one uploaded file. */
export const DOC_VERDICTS = ["ok", "fix"] as const;

/** PDF only, 5 MB each. */
export const DOC_MAX_BYTES = 5 * 1024 * 1024;
