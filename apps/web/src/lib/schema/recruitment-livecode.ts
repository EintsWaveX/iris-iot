/**
 * Live Coding: problems, submissions and the judge's jobs.
 */
import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, primaryKey, serial, text, timestamp } from "drizzle-orm/pg-core";
import { TIERS as C_TIERS, PROTOCOLS } from "../recruitment/exam/types.js";
import type { CProblemBody, CProblemLimits, CSample, CTest, Outcome } from "../recruitment/livecode/c-problem.js";
import { QUESTION_STATUS, recExamRoom, recExamSeat } from "./recruitment-exam.js";
import { recEdition } from "./recruitment.js";
import type { RerollReason } from "../recruitment/exam/room-api.js";

/** A topic is dealt only when it is ready; a draft is being written. */
export const TOPIC_STATUS = ["draft", "ready"] as const;

/** HTTP/WebSocket seats pick one of the two in the editor (9.1). */
export const LC_VARIANTS = ["http", "ws"] as const;

/** The chips a board can be (9.3a) and the arduino-cli targets they build for. */
export const CHIPS = ["esp32", "esp32s3"] as const;

/** The template keys: one per protocol, two for HTTP/WebSocket (9.3). */
export const TEMPLATE_KEYS = ["ble", "http", "ws", "mqtt"] as const;
export type Chip = (typeof CHIPS)[number];

/** The reasons a Master gives for a re-roll (11.3, a fixed list; recruitment/exam/room-api.ts owns it). */
export type RerollWhy = RerollReason;

/** One entry of the seat's spin log. */
export interface LcSpin {
    at: number;
    what: "topic" | "protocol";
    /** Topic id or protocol key */
    value: number | string;
    by: "seat" | "auto" | "master";
    /** For a re-roll: the fixed reason, shown to the seat as "oleh pengawas" */
    reason?: RerollWhy;
}

/** One board's editor state (9.3a). */
export interface LcBoard {
    n: 1 | 2;
    chip: Chip;
    code: string;
    rev: number;
    /** The hotspot the Master moved this board to, else null (the plan decides) */
    moved?: string | null;
}

/** A compile or flash the seat did; the newest 50 are kept (9.1). */
export interface LcRun {
    at: number;
    kind: "compile" | "flash";
    board: 1 | 2;
    ok: boolean;
    ms: number;
    kode?: string;
    job?: number;
    chip?: string;
}

/** The seat's MQTT account; the password is sealed with shared/secrets.ts. */
export interface LcMqtt {
    u: string;
    p: string;
}

/** Compile job states (9.4). */
export const JOB_STATUS = ["antre", "diambil", "selesai", "gagal"] as const;

/** A Live Coding topic. `hints` is for graders only; `icon` is a kit icon name for the reel. */
export const recLcTopic = pgTable(
    "rec_lc_topic",
    {
        id: serial("id").primaryKey(),
        editionId: integer("edition_id")
            .notNull()
            .references(() => recEdition.id, { onDelete: "cascade" }),
        title: text("title").notNull(),
        brief: text("brief").notNull(),
        fits: text("fits").array().notNull(),
        parts: text("parts")
            .array()
            .notNull()
            .default(sql`'{}'::text[]`),
        libs: text("libs")
            .array()
            .notNull()
            .default(sql`'{}'::text[]`),
        hints: text("hints").notNull().default(""),
        icon: text("icon").notNull().default("chip"),
        status: text("status", { enum: TOPIC_STATUS }).notNull().default("ready"),
        sample: boolean("sample").notNull().default(false),
        updatedBy: text("updated_by"),
        updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index("rec_lc_topic_edition_idx").on(t.editionId, t.status)],
);

/** The starting sketch of each protocol (`ble`, `http`, `ws`, `mqtt`). */
export const recLcTemplate = pgTable(
    "rec_lc_template",
    {
        editionId: integer("edition_id")
            .notNull()
            .references(() => recEdition.id, { onDelete: "cascade" }),
        key: text("key", { enum: TEMPLATE_KEYS }).notNull(),
        code: text("code").notNull(),
        sample: boolean("sample").notNull().default(false),
        updatedBy: text("updated_by"),
        updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [primaryKey({ columns: [t.editionId, t.key] })],
);

/** One row per seat that reached the spins: the deal, the boards' code, the runs, the MQTT account. */
export const recLivecode = pgTable(
    "rec_livecode",
    {
        seatId: integer("seat_id")
            .primaryKey()
            .references(() => recExamSeat.id, { onDelete: "cascade" }),
        editionId: integer("edition_id")
            .notNull()
            .references(() => recEdition.id, { onDelete: "cascade" }),
        roomId: integer("room_id")
            .notNull()
            .references(() => recExamRoom.id),
        topicId: integer("topic_id").references(() => recLcTopic.id),
        protocol: text("protocol", { enum: PROTOCOLS }),
        variant: text("variant", { enum: LC_VARIANTS }),
        spins: jsonb("spins").$type<LcSpin[]>().notNull().default([]),
        boards: jsonb("boards").$type<LcBoard[]>().notNull().default([]),
        /** The newest 50 compile and flash events */
        runs: jsonb("runs").$type<LcRun[]>().notNull().default([]),
        /** Sealed with rahasia.ts; deleted from the broker at Finish */
        mqtt: jsonb("mqtt").$type<LcMqtt>(),
        trafficKey: text("traffic_key"),
        createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
        updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index("rec_livecode_room_idx").on(t.roomId)],
);

/** The compile queue for the PC Server agent. */
export const recCompileJob = pgTable(
    "rec_compile_job",
    {
        id: serial("id").primaryKey(),
        /** Null for a warm-up job */
        seatId: integer("seat_id").references(() => recExamSeat.id, { onDelete: "cascade" }),
        roomId: integer("room_id")
            .notNull()
            .references(() => recExamRoom.id),
        board: integer("board").notNull().default(1),
        status: text("status", { enum: JOB_STATUS }).notNull().default("antre"),
        sketch: text("sketch").notNull(),
        header: text("header").notNull().default(""),
        fqbn: text("fqbn").notNull(),
        libs: text("libs")
            .array()
            .notNull()
            .default(sql`'{}'::text[]`),
        requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
        claimedAt: timestamp("claimed_at", { withTimezone: true }),
        /** Handed back to the queue once after 180 s unanswered, then agen_diam */
        retried: boolean("retried").notNull().default(false),
        serverId: integer("server_id"),
        finishedAt: timestamp("finished_at", { withTimezone: true }),
        ok: boolean("ok"),
        log: text("log"),
        binKey: text("bin_key"),
        binSize: integer("bin_size"),
        sha256: text("sha256"),
        ms: integer("ms"),
        kode: text("kode"),
    },
    (t) => [
        index("rec_compile_job_queue_idx").on(t.status, t.requestedAt),
        index("rec_compile_job_seat_idx").on(t.seatId, t.board, t.status),
    ],
);

/**
 * Account jobs for the exam's own Mosquitto: the PC agent claims them on
 * its heartbeat and answers `hasilMqtt`. `akun` holds sealed passwords until
 * the job is done, then it is emptied.
 */
export const recMqttJob = pgTable(
    "rec_mqtt_job",
    {
        id: serial("id").primaryKey(),
        roomId: integer("room_id")
            .notNull()
            .references(() => recExamRoom.id),
        op: text("op", { enum: ["set", "clear"] as const }).notNull(),
        akun: jsonb("akun").$type<{ u: string; p: string }[]>().notNull().default([]),
        status: text("status", { enum: JOB_STATUS }).notNull().default("antre"),
        requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
        claimedAt: timestamp("claimed_at", { withTimezone: true }),
        finishedAt: timestamp("finished_at", { withTimezone: true }),
        ok: boolean("ok"),
        kode: text("kode"),
    },
    (t) => [index("rec_mqtt_job_queue_idx").on(t.status, t.requestedAt)],
);

/** What a Live Coding submission in C is for: Run Sample, Submit, or the Akademik's reference check. */
export const C_SUB_KINDS = ["run", "submit", "check"] as const;

/**
 * A Live Coding problem in C. The hidden tests and the
 * reference solution are read only by the server and handed to the judge, never
 * to a candidate. The default problems carry `sample` and only get a Bawaan badge.
 */
export const recCProblem = pgTable(
    "rec_c_problem",
    {
        id: serial("id").primaryKey(),
        editionId: integer("edition_id")
            .notNull()
            .references(() => recEdition.id, { onDelete: "cascade" }),
        title: text("title").notNull(),
        tier: text("tier", { enum: C_TIERS }).notNull(),
        body: jsonb("body").$type<CProblemBody>().notNull(),
        limits: jsonb("limits")
            .$type<CProblemLimits>()
            .notNull()
            .default(sql`'{"timeMs":1000,"memKb":65536}'::jsonb`),
        samples: jsonb("samples")
            .$type<CSample[]>()
            .notNull()
            .default(sql`'[]'::jsonb`),
        tests: jsonb("tests")
            .$type<CTest[]>()
            .notNull()
            .default(sql`'[]'::jsonb`),
        reference: text("reference").notNull().default(""),
        /** The last time the reference solution ran against the tests, and whether every test passed */
        checkedAt: timestamp("checked_at", { withTimezone: true }),
        checkOk: boolean("check_ok"),
        status: text("status", { enum: QUESTION_STATUS }).notNull().default("draft"),
        sample: boolean("sample").notNull().default(false),
        version: integer("version").notNull().default(1),
        /** First real draw containing it: its tests are locked from then on, like a question's structure */
        shownAt: timestamp("shown_at", { withTimezone: true }),
        createdBy: text("created_by"),
        updatedBy: text("updated_by"),
        updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index("rec_c_problem_pool_idx").on(t.editionId, t.tier, t.status)],
);

/**
 * One Run Sample, Submit or reference check, and the judge queue entry that
 * carries it: the PC agent claims rows still `antre` on its heartbeat and
 * answers with the outcome. A seat has at most one waiting row per problem and
 * kind: sending again while it waits replaces its code.
 */
export const recCSubmission = pgTable(
    "rec_c_submission",
    {
        id: serial("id").primaryKey(),
        kind: text("kind", { enum: C_SUB_KINDS }).notNull(),
        /** Null for a reference check */
        seatId: integer("seat_id").references(() => recExamSeat.id, { onDelete: "cascade" }),
        roomId: integer("room_id").references(() => recExamRoom.id),
        problemId: integer("problem_id")
            .notNull()
            .references(() => recCProblem.id, { onDelete: "cascade" }),
        code: text("code").notNull(),
        status: text("status", { enum: JOB_STATUS }).notNull().default("antre"),
        requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
        claimedAt: timestamp("claimed_at", { withTimezone: true }),
        /** Handed back to the queue once when the agent went quiet, then agen_diam */
        retried: boolean("retried").notNull().default(false),
        /** Handed in by itself from the draft when the room was finished; never a failed Submit */
        otomatis: boolean("otomatis").notNull().default(false),
        /** The committee sent it to the judge again after the judge gave no answer */
        requeuedAt: timestamp("requeued_at", { withTimezone: true }),
        serverId: integer("server_id"),
        finishedAt: timestamp("finished_at", { withTimezone: true }),
        /** The judge's answer; null until finished */
        outcome: jsonb("outcome").$type<Outcome>(),
        /** Tests passed and tests run (submit and check only), kept apart from `outcome` to sort and sum */
        passed: integer("passed"),
        total: integer("total"),
        kode: text("kode"),
    },
    (t) => [
        index("rec_c_submission_queue_idx").on(t.status, t.requestedAt),
        index("rec_c_submission_seat_idx").on(t.seatId, t.problemId, t.kind, t.status),
    ],
);

/**
 * Live Coding code as it is typed, one per seat and problem: what a changed laptop finds again.
 * When the room is finished, what no Submit carries is handed in from here (`livecode.autoSubmit`). `rev` and `tab` work as in rec_answer.
 */
export const recCDraft = pgTable(
    "rec_c_draft",
    {
        seatId: integer("seat_id")
            .notNull()
            .references(() => recExamSeat.id, { onDelete: "cascade" }),
        problemId: integer("problem_id")
            .notNull()
            .references(() => recCProblem.id, { onDelete: "cascade" }),
        code: text("code").notNull(),
        rev: integer("rev").notNull().default(1),
        tab: text("tab"),
        at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [primaryKey({ columns: [t.seatId, t.problemId] }), index("rec_c_draft_problem_idx").on(t.problemId)],
);

export type RecLcTopicRow = typeof recLcTopic.$inferSelect;

export type RecLivecodeRow = typeof recLivecode.$inferSelect;

export type RecCompileJobRow = typeof recCompileJob.$inferSelect;

export type RecCSubmissionRow = typeof recCSubmission.$inferSelect;

export type RecCProblemRow = typeof recCProblem.$inferSelect;
