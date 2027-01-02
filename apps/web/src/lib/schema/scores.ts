/**
 * The session's scores.
 */
import { index, integer, jsonb, pgTable, serial, text, timestamp, unique } from "drizzle-orm/pg-core";
import { NILAI_KOMPONEN } from "../scores/components.js";
import { sesi } from "./session.js";

/**
 * "Lupa Input Nilai", a group whose scores were not both sent
 * (`kirim`) and saved to SeeLabs (`seelabs`) by 23:59:59 WIB on the session's
 * date. One row per (session, group), written by the nightly check; `nim` is
 * the holder at the deadline. `menyusulPada` is set when the gap is closed
 * later. A report only, never a cut.
 */
export const lupaNilai = pgTable(
    "lupa_nilai",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id")
            .notNull()
            .references(() => sesi.id, { onDelete: "cascade" }),
        kelompokNomor: integer("kelompok_nomor").notNull(),
        nim: text("nim").notNull(),
        kurang: jsonb("kurang").$type<("kirim" | "seelabs")[]>().notNull(),
        dicatatPada: timestamp("dicatat_pada", { withTimezone: true }).notNull().defaultNow(),
        menyusulPada: timestamp("menyusul_pada", { withTimezone: true }),
    },
    (t) => [unique("lupa_nilai_satu").on(t.sesiId, t.kelompokNomor), index("lupa_nilai_nim_idx").on(t.nim)],
);

// NILAI_KOMPONEN is imported (and re-exported for server-side callers, e.g.
// api/session/[aksi].ts) at the top of this file, not here -- see
// ./scores/components.ts's own header comment for why client code should
// import the component list from there directly instead of from this file.

/**
 * One row per (session, student, grading component) rather than one wide
 * row per student, so entering a single component for a single student is a
 * single upsert (this is what "autosave per field" needs) instead of a
 * read-modify-write of a whole-row JSON blob. Keyed by `nim` directly, not
 * `anggota.id` -- grading is a per-practicum-run event tied to who actually
 * sat the session, and a student's group membership can in principle change
 * between sessions without invalidating a grade already entered for one.
 */
export const nilai = pgTable(
    "nilai",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id")
            .notNull()
            .references(() => sesi.id, { onDelete: "cascade" }),
        nim: text("nim").notNull(),
        komponen: text("komponen", { enum: NILAI_KOMPONEN }).notNull(),
        skor: integer("skor").notNull(),
        diubahOleh: text("diubah_oleh").notNull(), // asisten NIM, matching audit.aktorNim's shape
        diubahPada: timestamp("diubah_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [unique("nilai_sesi_nim_komponen").on(t.sesiId, t.nim, t.komponen), index("nilai_sesi_idx").on(t.sesiId)],
);

/**
 * A Praktikan the scoring Asisten marked Tidak Hadir for one session: every
 * component starts at 0 (still editable), and Sama Rata entry skips them.
 */
export const nilaiAbsen = pgTable(
    "nilai_absen",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id")
            .notNull()
            .references(() => sesi.id, { onDelete: "cascade" }),
        nim: text("nim").notNull(),
        ditandaiOleh: text("ditandai_oleh").notNull(),
        ditandaiPada: timestamp("ditandai_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [unique("nilai_absen_sesi_nim").on(t.sesiId, t.nim)],
);

/**
 * Kirim Nilai: a group's scores sent by its Asisten once every
 * member is complete. Only then do its Praktikan see their own scores and
 * does the group earn its payment unit. Later edits stay allowed and show
 * at once; the row keeps who sent it first and when.
 */
export const nilaiKirim = pgTable(
    "nilai_kirim",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id")
            .notNull()
            .references(() => sesi.id, { onDelete: "cascade" }),
        kelompokNomor: integer("kelompok_nomor").notNull(),
        dikirimOleh: text("dikirim_oleh").notNull(),
        dikirimPada: timestamp("dikirim_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [unique("nilai_kirim_sesi_kelompok").on(t.sesiId, t.kelompokNomor)],
);
