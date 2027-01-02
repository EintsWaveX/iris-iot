/**
 * Tubes: topics, teams, examiners and files.
 */
import { sql } from "drizzle-orm";
import {
    check,
    index,
    integer,
    jsonb,
    pgTable,
    primaryKey,
    serial,
    text,
    timestamp,
    unique,
    uniqueIndex,
} from "drizzle-orm/pg-core";
import { HADIR, type AturTubes, type DeskripsiTb, type IsiTb, type TanyaTb } from "../recruitment/tubes/scores.js";
import { asisten } from "./people.js";
import { recCandidate, recEdition } from "./recruitment.js";

export const TEAM_MEMBER_STATUS = ["invited", "joined"] as const;

export const TEAM_LOCK = ["open", "closed"] as const;

export const TUBES_FILE_KIND = ["file", "link"] as const;

/**
 * The topics of Tubes (Akademik edits them). A team gets one from the roulette
 * at Techmeet; `cap` is the most teams it may go to.
 */
export const recTubesTopic = pgTable(
    "rec_tubes_topic",
    {
        id: serial("id").primaryKey(),
        editionId: integer("edition_id")
            .notNull()
            .references(() => recEdition.id, { onDelete: "cascade" }),
        title: text("title").notNull(),
        brief: text("brief").notNull(),
        cap: integer("cap").notNull().default(3),
        sort: integer("sort").notNull().default(0),
    },
    (t) => [index("rec_tubes_topic_idx").on(t.editionId, t.sort), check("rec_tubes_topic_cap", sql`${t.cap} >= 1`)],
);

/**
 * One lab evening of the Pengerjaan: a team picks exactly one. Seats count
 * people, so a team takes as many as it has members.
 */
export const recTubesSession = pgTable(
    "rec_tubes_session",
    {
        id: serial("id").primaryKey(),
        editionId: integer("edition_id")
            .notNull()
            .references(() => recEdition.id, { onDelete: "cascade" }),
        startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
        endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
        capacity: integer("capacity").notNull(),
        place: text("place").notNull().default("Lab IRIS"),
    },
    (t) => [
        index("rec_tubes_session_idx").on(t.editionId, t.startsAt),
        check("rec_tubes_session_kapasitas", sql`${t.capacity} >= 0`),
        check("rec_tubes_session_urut", sql`${t.endsAt} > ${t.startsAt}`),
    ],
);

/**
 * A Tubes team: the unit of the topic, the session, the submission, the
 * Presentasi and the score. The leader's candidate id is the team's key in
 * the interview sheets and the Presentasi slots; every member carries the
 * team's score into the Cutting.
 */
export const recTeam = pgTable(
    "rec_team",
    {
        id: serial("id").primaryKey(),
        editionId: integer("edition_id")
            .notNull()
            .references(() => recEdition.id, { onDelete: "cascade" }),
        leaderId: integer("leader_id")
            .notNull()
            .references(() => recCandidate.id, { onDelete: "cascade" }),
        name: text("name").notNull().default(""),
        /** How many CaAs Panitia want in this group; null follows the Akademik's range */
        size: integer("size"),
        /** The assistant who mentors this group through the Pengerjaan ("" until Panitia set one) */
        mentor: text("mentor").notNull().default(""),
        topicId: integer("topic_id").references(() => recTubesTopic.id, { onDelete: "set null" }),
        /** Revealed by the roulette at Techmeet: the topic only shows to the team once it was revealed */
        drawnAt: timestamp("drawn_at", { withTimezone: true }),
        sessionId: integer("session_id").references(() => recTubesSession.id, { onDelete: "set null" }),
        createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
        /** The Ketua let a late submission through: why, who, until when, and when */
        overrideNote: text("override_note"),
        overrideBy: text("override_by"),
        overrideUntil: timestamp("override_until", { withTimezone: true }),
        overrideAt: timestamp("override_at", { withTimezone: true }),
        /** What the group builds, agreed after the Q&A of the Techmeet; its members read it */
        deskripsi: jsonb("deskripsi").$type<DeskripsiTb>(),
        /** Questions about this group's own topic: its examiners and the committee only */
        tanya: jsonb("tanya").$type<TanyaTb[]>(),
        /** Scores the two examiners agreed on, by the name `gabung` gives them */
        sepakat: jsonb("sepakat").$type<Record<string, number>>().notNull().default({}),
    },
    (t) => [
        unique("rec_team_pemimpin_unik").on(t.editionId, t.leaderId),
        check("rec_team_ukuran", sql`${t.size} is null or ${t.size} between 1 and 8`),
    ],
);

/** The leader is a member too (status joined). An invited candidate is not yet in the team. */
export const recTeamMember = pgTable(
    "rec_team_member",
    {
        id: serial("id").primaryKey(),
        teamId: integer("team_id")
            .notNull()
            .references(() => recTeam.id, { onDelete: "cascade" }),
        candidateId: integer("candidate_id")
            .notNull()
            .references(() => recCandidate.id, { onDelete: "cascade" }),
        status: text("status", { enum: TEAM_MEMBER_STATUS }).notNull().default("invited"),
        /** Who put them here: the leader's NIM, or a Panitia's */
        by: text("by").notNull(),
        at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
        /** Whether they came to the Presentasi; null until somebody notes it */
        hadir: text("hadir", { enum: HADIR }),
    },
    (t) => [
        unique("rec_team_member_unik").on(t.teamId, t.candidateId),
        uniqueIndex("rec_team_member_satu_tim")
            .on(t.candidateId)
            .where(sql`${t.status} = 'joined'`),
    ],
);

/** Who examines a group, set per group. */
export const recTeamExaminer = pgTable(
    "rec_team_examiner",
    {
        teamId: integer("team_id")
            .notNull()
            .references(() => recTeam.id, { onDelete: "cascade" }),
        asistenNim: text("asisten_nim")
            .notNull()
            .references(() => asisten.nim),
        pos: integer("pos").notNull().default(0),
    },
    (t) => [primaryKey({ columns: [t.teamId, t.asistenNim] })],
);

/** One examiner's scores of one group and its members. Keyed by the group, so a new leader or table changes nothing. */
export const recTeamSheet = pgTable(
    "rec_team_sheet",
    {
        teamId: integer("team_id")
            .notNull()
            .references(() => recTeam.id, { onDelete: "cascade" }),
        graderNim: text("grader_nim").notNull(),
        isi: jsonb("isi").$type<IsiTb>().notNull(),
        /** The rules as they were when this sheet began */
        form: jsonb("form").$type<AturTubes>(),
        sentAt: timestamp("sent_at", { withTimezone: true }),
        editedAt: timestamp("edited_at", { withTimezone: true }),
        updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [primaryKey({ columns: [t.teamId, t.graderNim] })],
);

/** One row per edition: when the topics were published, and whether Panitia forced the team lock. */
export const recTubesState = pgTable("rec_tubes_state", {
    editionId: integer("edition_id")
        .primaryKey()
        .references(() => recEdition.id, { onDelete: "cascade" }),
    topicsPublishedAt: timestamp("topics_published_at", { withTimezone: true }),
    topicsPublishedBy: text("topics_published_by"),
    /** null: follows the clock (locks at Techmeet). open or closed: forced by Panitia */
    teamsLock: text("teams_lock", { enum: TEAM_LOCK }),
    /** The examiners and turns are final: groups and examiners read them */
    plotLockedAt: timestamp("plot_locked_at", { withTimezone: true }),
    plotLockedBy: text("plot_locked_by"),
});

/** A team's submission, one row per part (code, report, demo). A file lives in R2; a link is just the address. */
export const recTubesFile = pgTable(
    "rec_tubes_file",
    {
        id: serial("id").primaryKey(),
        teamId: integer("team_id")
            .notNull()
            .references(() => recTeam.id, { onDelete: "cascade" }),
        part: text("part").notNull(),
        kind: text("kind", { enum: TUBES_FILE_KIND }).notNull(),
        key: text("key"),
        url: text("url"),
        name: text("name").notNull(),
        size: integer("size").notNull().default(0),
        sha256: text("sha256"),
        at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
        by: text("by").notNull(),
    },
    (t) => [unique("rec_tubes_file_unik").on(t.teamId, t.part)],
);

export type RecTubesTopicRow = typeof recTubesTopic.$inferSelect;

export type RecTubesStateRow = typeof recTubesState.$inferSelect;

export type RecTubesSessionRow = typeof recTubesSession.$inferSelect;

export type RecTeamRow = typeof recTeam.$inferSelect;

export type RecTeamMemberRow = typeof recTeamMember.$inferSelect;

export type RecTubesFileRow = typeof recTubesFile.$inferSelect;
