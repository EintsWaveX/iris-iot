/**
 * Wawancara and Mengajar: the sheets, recordings and makeups.
 */
import {
    boolean,
    index,
    integer,
    jsonb,
    pgTable,
    primaryKey,
    serial,
    text,
    timestamp,
    unique,
} from "drizzle-orm/pg-core";
import type { Catatan, IvForm } from "../recruitment/interview/interview.js";
import { STAGES } from "../recruitment/types.js";
import { recCandidate, recEdition } from "./recruitment.js";
import { bytea } from "./site.js";

/**
 * Interview and teaching sheets (Wawancara and Mengajar). A pair or panel fills
 * ONE document for a CaAs (`rec_sheet_shared`); each examiner's 1 to 5 level per
 * parameter is their own row (`rec_sheet`), private until every sheet is sent.
 */
export const SHEET_VERDICTS = ["lolos", "ragu", "cut"] as const;

export const SHEET_CASE_STATUS = ["susulan", "gugur"] as const;

export interface SheetCase {
    kind: string;
    /** Minutes late, for kind "telat" */
    minutes?: number;
    /** The reason the examiner picked (class, misfortune, none; or the excuse for an absence) */
    why?: string;
    /** What the rule decided: an offer of the makeup, gugur, or carry on (null) */
    status: (typeof SHEET_CASE_STATUS)[number] | null;
    note: string;
    by: string;
    at: string;
}

export const recSheet = pgTable(
    "rec_sheet",
    {
        id: serial("id").primaryKey(),
        candidateId: integer("candidate_id")
            .notNull()
            .references(() => recCandidate.id, { onDelete: "cascade" }),
        stage: text("stage", { enum: STAGES }).notNull(),
        graderNim: text("grader_nim").notNull(),
        /** Level per parameter key */
        levels: jsonb("levels").$type<Record<string, number>>().notNull().default({}),
        sentAt: timestamp("sent_at", { withTimezone: true }),
        /**
         * The last time this sheet was changed after it was sent, or pulled back to be edited (and sent again).
         * editCount counts editing sittings, not saves: a new sitting starts when the last mark is 10 minutes old.
         */
        editedAt: timestamp("edited_at", { withTimezone: true }),
        editCount: integer("edit_count").notNull().default(0),
        updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [unique("rec_sheet_unik").on(t.candidateId, t.stage, t.graderNim)],
);

export const recSheetShared = pgTable(
    "rec_sheet_shared",
    {
        id: serial("id").primaryKey(),
        candidateId: integer("candidate_id")
            .notNull()
            .references(() => recCandidate.id, { onDelete: "cascade" }),
        stage: text("stage", { enum: STAGES }).notNull(),
        /** Answer text per question id */
        answers: jsonb("answers").$type<Record<string, string>>().notNull().default({}),
        skipped: jsonb("skipped").$type<string[]>().notNull().default([]),
        /** Conclusion per parameter key */
        concl: jsonb("concl").$type<Record<string, string>>().notNull().default({}),
        other: text("other").notNull().default(""),
        verdict: text("verdict", { enum: SHEET_VERDICTS }),
        /** The berita acara */
        ba: text("ba").notNull().default(""),
        recording: boolean("recording").notNull().default(false),
        startedAt: timestamp("started_at", { withTimezone: true }),
        caseInfo: jsonb("case_info").$type<SheetCase | null>(),
        /**
         * Catatan Khusus (the interview workbook): red notes, plus points, a label picked by hand, notes by who
         * wrote them and the committee's conclusion. Kept apart from the sheet so a PJ can write without one.
         */
        catatan: jsonb("catatan").$type<Partial<Catatan>>().notNull().default({}),
        /** The form this CaAs is interviewed on, kept from Mulai (or the first send) on; null follows the template */
        form: jsonb("form").$type<IvForm | null>(),
        /** Bumps on every write, so two examiners saving at once are told */
        version: integer("version").notNull().default(1),
        updatedBy: text("updated_by"),
        updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
        /** Mengajar: the pair sends one sheet together, and it is closed from then on */
        sentAt: timestamp("sent_at", { withTimezone: true }),
        sentBy: text("sent_by"),
    },
    (t) => [unique("rec_sheet_shared_unik").on(t.candidateId, t.stage)],
);

/** The recap of a stage that went to the Cutting; until it is taken back its sheets stand still. */
export const recStageSent = pgTable(
    "rec_stage_sent",
    {
        editionId: integer("edition_id")
            .notNull()
            .references(() => recEdition.id, { onDelete: "cascade" }),
        stage: text("stage", { enum: STAGES }).notNull(),
        sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
        sentBy: text("sent_by").notNull(),
    },
    (t) => [primaryKey({ columns: [t.editionId, t.stage] })],
);

/**
 * Susulan of Wawancara and Mengajar: the offer made to a CaAs whose
 * sheet says "Susulan", and the answer. A row exists once Panitia confirmed
 * and offered it. `status` is what was last answered (tawar: no answer yet,
 * ya, mundur); an offer nobody answered by the deadline counts as withdrawn
 * when it is read (src/lib/recruitment/interview/makeup.ts), and where the CaAs sits in
 * the Susulan is their slot assignment, not a column here. `via` and `note`
 * keep an answer Panitia recorded for someone who replied in a chat app.
 */
export const MAKEUP_STATUS = ["tawar", "ya", "mundur"] as const;

export const MAKEUP_VIA = ["web", "line", "wa", "telp", "langsung", "lain"] as const;

export const recMakeup = pgTable(
    "rec_makeup",
    {
        id: serial("id").primaryKey(),
        candidateId: integer("candidate_id")
            .notNull()
            .references(() => recCandidate.id, { onDelete: "cascade" }),
        stage: text("stage").notNull(),
        /** The slot the CaAs held when the offer was made: where they go back to if they give up the Susulan seat */
        fromSlotId: integer("from_slot_id"),
        status: text("status", { enum: MAKEUP_STATUS }).notNull().default("tawar"),
        via: text("via", { enum: MAKEUP_VIA }).notNull().default("web"),
        note: text("note").notNull().default(""),
        /** Panitia who recorded the answer or reinstated the CaAs; null for the CaAs's own answer */
        answeredBy: text("answered_by"),
        offeredBy: text("offered_by").notNull(),
        offeredAt: timestamp("offered_at", { withTimezone: true }).notNull().defaultNow(),
        answeredAt: timestamp("answered_at", { withTimezone: true }),
        /** Set when Panitia reinstated a withdrawn CaAs: the deadline no longer applies to this row */
        reinstatedAt: timestamp("reinstated_at", { withTimezone: true }),
    },
    (t) => [unique("rec_makeup_unik").on(t.candidateId, t.stage)],
);

export type RecMakeupRow = typeof recMakeup.$inferSelect;

export type RecSheetRow = typeof recSheet.$inferSelect;

export type RecSheetSharedRow = typeof recSheetShared.$inferSelect;

/**
 * The voice recording of a Wawancara, kept as evidence for Penilaian to hear. The examiner's browser records
 * in parts of a few minutes (each part plays on its own, so a crash or a closed tab costs at most the part
 * in progress) and uploads each one as it ends; a CaAs's recording is its parts in order. The bytes live here
 * (like `berkas`) and are served only through iv-audio, never by an open address: Never `select()` the whole
 * row in a list, `isi` is the audio.
 */
export const recIvAudio = pgTable(
    "rec_iv_audio",
    {
        id: serial("id").primaryKey(),
        candidateId: integer("candidate_id")
            .notNull()
            .references(() => recCandidate.id, { onDelete: "cascade" }),
        stage: text("stage", { enum: STAGES }).notNull(),
        /** The examiner whose device recorded it */
        recordedBy: text("recorded_by").notNull(),
        mime: text("mime").notNull(),
        durationMs: integer("duration_ms").notNull(),
        size: integer("size").notNull(),
        isi: bytea("isi").notNull(),
        /** When the part began, by the recording device's clock */
        startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
        createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index("rec_iv_audio_kandidat_idx").on(t.candidateId, t.stage, t.startedAt)],
);
