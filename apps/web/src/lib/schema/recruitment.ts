/**
 * Open Recruitment: the edition, its committee and calendar, candidates and their documents, stage results, slots and the
 * final list.
 */
import { sql } from "drizzle-orm";
import {
    boolean,
    check,
    date,
    index,
    integer,
    jsonb,
    pgTable,
    serial,
    text,
    timestamp,
    unique,
    uniqueIndex,
} from "drizzle-orm/pg-core";
import {
    ATTENDANCE_VIA,
    AUDIENCES,
    CANDIDATE_STATUS,
    DIVISIONS,
    DOC_KINDS,
    DOC_VERDICTS,
    EDITION_STATUS,
    EVENT_KINDS,
    PROPOSALS,
    SLOT_CHANGE_STATUS,
    SLOT_VIA,
    STAGES,
    type Biodata,
    type GateKey,
} from "../recruitment/types.js";
import { asisten } from "./people.js";

/** Every row but the edition carries `edition_id`; a candidate is keyed by NIM. */

/** One recruitment edition (2026 is the first). */
export const recEdition = pgTable("rec_edition", {
    id: serial("id").primaryKey(),
    year: integer("year").notNull().unique(),
    title: text("title").notNull(),
    status: text("status", { enum: EDITION_STATUS }).notNull().default("draft"),
    createdBy: text("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Set when the Ketua closes the edition (or it closes itself N days after the reveal): read-only from then on */
    closedAt: timestamp("closed_at", { withTimezone: true }),
    closedBy: text("closed_by"),
});

/**
 * Who sits on the Panitia of an edition and where. Separate from the lab
 * divisions. One Ketua per edition and one Koordinator star per division.
 */
export const recCommittee = pgTable(
    "rec_committee",
    {
        id: serial("id").primaryKey(),
        editionId: integer("edition_id")
            .notNull()
            .references(() => recEdition.id, { onDelete: "cascade" }),
        asistenNim: text("asisten_nim")
            .notNull()
            .references(() => asisten.nim),
        division: text("division", { enum: DIVISIONS }).notNull(),
        isKoor: boolean("is_koor").notNull().default(false),
        /** Free text, e.g. "Sekretaris" */
        title: text("title"),
        seatedBy: text("seated_by").notNull(),
        seatedAt: timestamp("seated_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
        unique("rec_committee_unik").on(t.editionId, t.asistenNim),
        uniqueIndex("rec_committee_satu_ketua")
            .on(t.editionId)
            .where(sql`${t.division} = 'ketua'`),
        uniqueIndex("rec_committee_satu_koor")
            .on(t.editionId, t.division)
            .where(sql`${t.isKoor}`),
    ],
);

/**
 * A calendar event. Dates are WIB and inclusive; the daily window is WIB
 * HH:MM. An event's days open or close what it `gates`
 * (src/lib/recruitment/gates.ts); the calendar is the only switch.
 */
export const recEvent = pgTable(
    "rec_event",
    {
        id: serial("id").primaryKey(),
        editionId: integer("edition_id")
            .notNull()
            .references(() => recEdition.id, { onDelete: "cascade" }),
        kind: text("kind", { enum: EVENT_KINDS }).notNull(),
        title: text("title").notNull(),
        startsOn: date("starts_on", { mode: "string" }).notNull(),
        endsOn: date("ends_on", { mode: "string" }).notNull(),
        dayStart: text("day_start"),
        dayEnd: text("day_end"),
        place: text("place"),
        internal: boolean("internal").notNull().default(false),
        /** Who besides the Panitia sees a public event: all, own slot, or offered */
        audience: text("audience", { enum: AUDIENCES }).notNull().default("all"),
        gates: jsonb("gates").$type<GateKey[]>().notNull().default([]),
        /** The journey stage the event belongs to */
        stage: text("stage", { enum: STAGES }),
        color: text("color"),
        sort: integer("sort").notNull().default(0),
        updatedBy: text("updated_by"),
        updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
        index("rec_event_edition_idx").on(t.editionId, t.startsOn),
        check("rec_event_urut", sql`${t.endsOn} >= ${t.startsOn}`),
        check(
            "rec_event_jam",
            sql`(${t.dayStart} is null and ${t.dayEnd} is null) or (${t.dayStart} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and ${t.dayEnd} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and (${t.dayEnd} > ${t.dayStart} or (${t.kind} = 'pick' and ${t.endsOn} > ${t.startsOn})))`,
        ),
    ],
);

/**
 * Edits to an event whose stage had already started (and deletes). The
 * event id is not a foreign key: the log outlives a deleted event.
 */
export const recEventLog = pgTable(
    "rec_event_log",
    {
        id: serial("id").primaryKey(),
        editionId: integer("edition_id").notNull(),
        eventId: integer("event_id").notNull(),
        who: text("who").notNull(),
        before: jsonb("before"),
        after: jsonb("after"),
        at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index("rec_event_log_event_idx").on(t.eventId, t.at)],
);

/** One application. `anggotaId` links this semester's roster for reading only. */
export const recCandidate = pgTable(
    "rec_candidate",
    {
        id: serial("id").primaryKey(),
        editionId: integer("edition_id")
            .notNull()
            .references(() => recEdition.id, { onDelete: "cascade" }),
        nim: text("nim").notNull(),
        anggotaId: integer("anggota_id"),
        biodata: jsonb("biodata").$type<Biodata>().notNull(),
        status: text("status", { enum: CANDIDATE_STATUS }).notNull().default("applied"),
        currentStage: text("current_stage", { enum: STAGES }).notNull().default("berkas"),
        appliedAt: timestamp("applied_at", { withTimezone: true }).notNull().defaultNow(),
        /** The data use and 6 month retention consent, when it was given */
        consentAt: timestamp("consent_at", { withTimezone: true }).notNull().defaultNow(),
        reviewNote: text("review_note"),
        reviewedBy: text("reviewed_by"),
        reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
        /** Nilai Berkas, 0 to 100, optional. Whether Berkas gets a score is still open; Cutting ignores it. */
        berkasScore: integer("berkas_score"),
        /** Catatan Panitia: a free note only the Panitia see (never sent to the CaAs). */
        panitiaNote: text("panitia_note"),
        /** IPK times 100 (285 is 2.85), 0 to 400, optional: the sheet's IPK column. A first-year has none. */
        ipkX100: integer("ipk_x100"),
        /** Potensi Cut: a Panitia flag while checking the files; only a mark, Cutting still decides. */
        potensiCut: boolean("potensi_cut").notNull().default(false),
        /** How many times the Panitia asked for a revision (a second ask means it was resubmitted and still wrong). */
        revisionRound: integer("revision_round").notNull().default(0),
        /** Kode CaAs, what they sign in with beside the NIM (src/lib/recruitment/caas-code.ts). Null: none given yet. */
        kode: text("kode"),
    },
    (t) => [
        uniqueIndex("rec_candidate_kode").on(t.editionId, t.kode),
        check("rec_candidate_ipk", sql`${t.ipkX100} is null or (${t.ipkX100} between 0 and 400)`),
        check("rec_candidate_nilai_berkas", sql`${t.berkasScore} is null or (${t.berkasScore} between 0 and 100)`),
        unique("rec_candidate_unik").on(t.editionId, t.nim),
        index("rec_candidate_status_idx").on(t.editionId, t.status),
    ],
);

/**
 * An oprec account: the NIM, the name and the password a
 * would-be candidate sets on /recruitment, apart from the practicum sign-in.
 * Not per edition. `versi` is in every oprec cookie: Reset Akun (Admin) clears
 * the hash and bumps it, which signs every device out, and sets a one-time
 * claim code (hashed in `klaimHash`) the Admin hands to the NIM's owner, who
 * needs it to make the account again.
 */
export const recAccount = pgTable("rec_account", {
    nim: text("nim").primaryKey(),
    nama: text("nama").notNull(),
    passHash: text("pass_hash"),
    klaimHash: text("klaim_hash"),
    // Starts at the seconds since 2026, not at 1: an account deleted, or lost in a restore, and made again must not fit
    // the cookies of the one before. zsh-job.mjs counts the same way after a restore.
    versi: integer("versi")
        .notNull()
        .default(1)
        .$defaultFn(() => Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 1000)),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSigninAt: timestamp("last_signin_at", { withTimezone: true }),
});

/** A candidate's PDF in R2 (src/lib/tp/r2.ts keys under recruitment/). One per kind. */
export const recDocument = pgTable(
    "rec_document",
    {
        id: serial("id").primaryKey(),
        candidateId: integer("candidate_id")
            .notNull()
            .references(() => recCandidate.id, { onDelete: "cascade" }),
        kind: text("kind", { enum: DOC_KINDS }).notNull(),
        r2Key: text("r2_key").notNull(),
        size: integer("size").notNull(),
        sha256: text("sha256").notNull(),
        uploadedAt: timestamp("uploaded_at", { withTimezone: true }).notNull().defaultNow(),
        note: text("note"),
        /** Admin's check of this file: sesuai or perbaiki; cleared when the file is replaced */
        verdict: text("verdict", { enum: DOC_VERDICTS }),
        /** The file this one replaced after a revision ask, so Admin can compare V1 and V2 */
        prevR2Key: text("prev_r2_key"),
        prevSize: integer("prev_size"),
        prevSha256: text("prev_sha256"),
        prevUploadedAt: timestamp("prev_uploaded_at", { withTimezone: true }),
    },
    (t) => [unique("rec_document_unik").on(t.candidateId, t.kind)],
);

/** Cutting: the proposal and the lock for one candidate and stage. */
export const recStageResult = pgTable(
    "rec_stage_result",
    {
        id: serial("id").primaryKey(),
        candidateId: integer("candidate_id")
            .notNull()
            .references(() => recCandidate.id, { onDelete: "cascade" }),
        stage: text("stage", { enum: STAGES }).notNull(),
        proposal: text("proposal", { enum: PROPOSALS }),
        proposedBy: text("proposed_by"),
        note: text("note"),
        locked: boolean("locked").notNull().default(false),
        lockedBy: text("locked_by"),
        lockedAt: timestamp("locked_at", { withTimezone: true }),
        /** Copied from the Pengumuman event's start when the stage is locked */
        revealAt: timestamp("reveal_at", { withTimezone: true }),
        openedAt: timestamp("opened_at", { withTimezone: true }),
    },
    (t) => [unique("rec_stage_result_unik").on(t.candidateId, t.stage)],
);

/**
 * Cutting history: one row each time a candidate's proposal or note really changed.
 * `proposal` is null when the proposal was cleared. rec_stage_result keeps only the last writer;
 * this keeps who proposed what, when, and with which note. History starts the day it ships.
 */
export const recStageProposalLog = pgTable(
    "rec_stage_proposal_log",
    {
        id: serial("id").primaryKey(),
        candidateId: integer("candidate_id")
            .notNull()
            .references(() => recCandidate.id, { onDelete: "cascade" }),
        stage: text("stage", { enum: STAGES }).notNull(),
        proposal: text("proposal", { enum: PROPOSALS }),
        byNim: text("by_nim").notNull(),
        note: text("note"),
        at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index("rec_stage_proposal_log_idx").on(t.candidateId, t.stage, t.at)],
);

/** Attendance at an event, by QR or by hand. */
export const recAttendance = pgTable(
    "rec_attendance",
    {
        id: serial("id").primaryKey(),
        candidateId: integer("candidate_id")
            .notNull()
            .references(() => recCandidate.id, { onDelete: "cascade" }),
        eventId: integer("event_id")
            .notNull()
            .references(() => recEvent.id, { onDelete: "cascade" }),
        at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
        via: text("via", { enum: ATTENDANCE_VIA }).notNull(),
        by: text("by"),
        /** Why Admin marked someone by hand (a quick reason or a few words) */
        reason: text("reason"),
    },
    (t) => [unique("rec_attendance_unik").on(t.candidateId, t.eventId)],
);

/**
 * One room on one evening of a stage that has slots (Tes Tulis; later
 * Wawancara, Mengajar). `eventId` is the test, interview or teaching event
 * the slot belongs to; the candidate sees that event as their own.
 */
export const recSlot = pgTable(
    "rec_slot",
    {
        id: serial("id").primaryKey(),
        editionId: integer("edition_id")
            .notNull()
            .references(() => recEdition.id, { onDelete: "cascade" }),
        stage: text("stage", { enum: STAGES }).notNull(),
        eventId: integer("event_id").references(() => recEvent.id, { onDelete: "set null" }),
        room: text("room").notNull(),
        startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
        endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
        capacity: integer("capacity").notNull(),
        /** Examiners per CaAs for this slot's booths, in booth order; null follows the template's `per` (a short shift seats one) */
        crewSizes: jsonb("crew_sizes").$type<number[]>(),
    },
    (t) => [
        index("rec_slot_stage_idx").on(t.editionId, t.stage, t.startsAt),
        check("rec_slot_kapasitas", sql`${t.capacity} >= 0`),
        check("rec_slot_urut", sql`${t.endsAt} > ${t.startsAt}`),
    ],
);

/** Who sits in which slot. One row per candidate per stage; `via` says who put them there. */
export const recSlotAssignment = pgTable(
    "rec_slot_assignment",
    {
        id: serial("id").primaryKey(),
        slotId: integer("slot_id")
            .notNull()
            .references(() => recSlot.id, { onDelete: "cascade" }),
        candidateId: integer("candidate_id")
            .notNull()
            .references(() => recCandidate.id, { onDelete: "cascade" }),
        stage: text("stage", { enum: STAGES }).notNull(),
        via: text("via", { enum: SLOT_VIA }).notNull(),
        by: text("by"),
        at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
        /** Mengajar: the letter of the code variant this CaAs teaches with */
        varian: text("varian"),
    },
    (t) => [
        unique("rec_slot_assignment_unik").on(t.candidateId, t.stage),
        index("rec_slot_assignment_slot_idx").on(t.slotId),
    ],
);

/** A candidate's request for another slot, decided by Panitia with the Plotting right. */
export const recSlotChange = pgTable(
    "rec_slot_change",
    {
        id: serial("id").primaryKey(),
        candidateId: integer("candidate_id")
            .notNull()
            .references(() => recCandidate.id, { onDelete: "cascade" }),
        stage: text("stage", { enum: STAGES }).notNull(),
        fromSlot: integer("from_slot").references(() => recSlot.id, { onDelete: "set null" }),
        toSlot: integer("to_slot").references(() => recSlot.id, { onDelete: "set null" }),
        reason: text("reason").notNull(),
        status: text("status", { enum: SLOT_CHANGE_STATUS }).notNull().default("open"),
        decidedBy: text("decided_by"),
        decidedAt: timestamp("decided_at", { withTimezone: true }),
        /** What Panitia wrote when declining; the candidate reads it */
        note: text("note"),
        createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
        // One open request at a time per candidate and stage.
        uniqueIndex("rec_slot_change_satu_terbuka")
            .on(t.candidateId, t.stage)
            .where(sql`${t.status} = 'open'`),
        index("rec_slot_change_status_idx").on(t.status, t.createdAt),
    ],
);

export type RecEditionRow = typeof recEdition.$inferSelect;

export type RecEventRow = typeof recEvent.$inferSelect;

export type RecCandidateRow = typeof recCandidate.$inferSelect;

export type RecSlotRow = typeof recSlot.$inferSelect;

/**
 * Penerimaan: the Ketua's plan for each CaAs who passed Mengajar. The
 * code proposed for the new Asisten (unique, editable until confirmed), whether
 * they are accepted, and once Jadikan Asisten ran, the Asisten NIM it made.
 * `promotedAt` makes the promotion idempotent: a second run creates nobody.
 */
export const ACCEPT_DECISION = ["terima", "tolak"] as const;

/** Why a CaAs is not accepted; only Panitia see it. */
export const ACCEPT_REASON = ["Kuota", "Mundur", "Pleno", "Lain"] as const;

export const recAcceptance = pgTable(
    "rec_acceptance",
    {
        candidateId: integer("candidate_id")
            .primaryKey()
            .references(() => recCandidate.id, { onDelete: "cascade" }),
        editionId: integer("edition_id")
            .notNull()
            .references(() => recEdition.id, { onDelete: "cascade" }),
        code: text("code"),
        decision: text("decision", { enum: ACCEPT_DECISION }).notNull().default("terima"),
        reason: text("reason", { enum: ACCEPT_REASON }),
        /** The codes the CaAs asked the committee for, "ABC,DEF"; `usul_ditolak` beside it is unused since v2.3.0 */
        wanted: text("usul_kode"),
        /** Why the committee refused those; null while it did not */
        refused: text("usul_alasan"),
        /** When the CaAs chose `code` on their own page; null while it is the committee's */
        chosenAt: timestamp("usul_at", { withTimezone: true }),
        promotedNim: text("promoted_nim"),
        promotedAt: timestamp("promoted_at", { withTimezone: true }),
        promotedBy: text("promoted_by"),
        updatedBy: text("updated_by"),
        updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
        uniqueIndex("rec_acceptance_kode")
            .on(t.editionId, t.code)
            .where(sql`${t.code} is not null`),
    ],
);

export type RecAcceptanceRow = typeof recAcceptance.$inferSelect;
