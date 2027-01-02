/**
 * Who uses the site: Asisten and their posts, Praktikan, sign-ins, the audit log, and the settings (`pengaturan`).
 */
// ===== Imports =====

import { sql } from "drizzle-orm";
import { boolean, index, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { KELAS } from "../language.js";
import type { StatusOrang, Tier } from "../rights.js";

// ===== Constants =====

/**
 * The 25 lab assistants, seeded from Module - IRIS IoT/data_asisten.typ by
 * scripts/seed_asisten.py — never hand-edited. `nim` is the primary key
 * rather than a surrogate id because the handbook already treats it as the
 * unique identifier and nothing here needs a second one.
 *
 * Phone numbers and Line IDs from the source file are deliberately NOT
 * imported: nothing on this site has a legitimate reason to display them,
 * and importing data nobody reads is how a "closed" school project quietly
 * grows into a bigger privacy surface than it needs to be.
 */
export const asisten = pgTable("asisten", {
    nim: text("nim").primaryKey(),
    nama: text("nama").notNull(),
    kode: text("kode").notNull(),
    divisiId: text("divisi_id").notNull(),
    divisiEn: text("divisi_en").notNull(),
    // Null until the assistant completes the first-login set-password flow,
    // during which they still authenticate on the derived nim+"1715" scheme
    // (see auth.ts's header comment). Once set, this hash is the ONLY thing
    // checked for that assistant -- the derived scheme stops working for them
    // entirely, which is the point of moving off it.
    passwordHash: text("password_hash"),
    passwordDiaturPada: timestamp("password_diatur_pada", { withTimezone: true }),
    // Roles (lib/rights.ts). The tier follows the position: it is recomputed whenever a head role changes hands
    // (jabatan_pemegang).
    /** ASO, ARD, ADS, ADC, AER or ARM; null for the Inti. */
    divisi: text("divisi"),
    tier: text("tier").$type<Tier>().notNull().default("asisten"),
    /** "dev" and/or "pencipta". */
    badges: jsonb("badges").$type<string[]>().notNull().default([]),
    status: text("status").$type<StatusOrang>().notNull().default("aktif"),
    /** The SeeLabs username. Never a password. */
    seelabsAkun: text("seelabs_akun"),
    /** An Admin's per-person overrides of single rights: { jadwal: true }. */
    hakOverride: jsonb("hak_override").$type<Record<string, boolean>>().notNull().default({}),
    /** Last seen with the app open (the signed-in page's /now poll, written at
     *  most once a minute); online while recent (lib/team/presence.ts). */
    terakhirAktif: timestamp("terakhir_aktif", { withTimezone: true }),
    /**
     * The person's photo on the Lab Profile (Home), long edge 1600 and a 480 thumbnail (/f/...). Public with name,
     * code, division and position; the NIM never is.
     */
    fotoUrl: text("foto_url"),
    fotoKecilUrl: text("foto_kecil_url"),
    /** An inactive Asisten the Lab Profile still shows; set in /lab-profile. Active ones always show. */
    tampilProfil: boolean("tampil_profil").notNull().default(false),
});

/**
 * Who holds each of the ten head roles (lib/rights.ts KATEGORI), and since
 * when. One open row per role: the partial unique index makes a second
 * holder impossible, so whoever held it first keeps it until a handover
 * closes their row (selesai) and opens the next one in one transaction.
 * Division members have no row; their division is asisten.divisi.
 */
export const jabatanPemegang = pgTable(
    "jabatan_pemegang",
    {
        id: serial("id").primaryKey(),
        kategori: text("kategori").notNull(),
        nim: text("nim")
            .notNull()
            .references(() => asisten.nim),
        mulai: timestamp("mulai", { withTimezone: true }).notNull().defaultNow(),
        selesai: timestamp("selesai", { withTimezone: true }),
        /** NIM of whoever assigned it; null for the handbook import. */
        diberikanOleh: text("diberikan_oleh"),
    },
    (t) => [
        uniqueIndex("jabatan_pemegang_satu_pemegang")
            .on(t.kategori)
            .where(sql`${t.selesai} IS NULL`),
        index("jabatan_pemegang_nim").on(t.nim),
    ],
);

/**
 * A request to move a head role from its holder to someone else
 * ("Minta Serah Terima"). The holder or an Admin accepts or declines;
 * until then the holder keeps the role.
 */
export const serahTerima = pgTable(
    "serah_terima",
    {
        id: serial("id").primaryKey(),
        kategori: text("kategori").notNull(),
        dariNim: text("dari_nim").notNull(),
        keNim: text("ke_nim").notNull(),
        /** menunggu, diterima, ditolak or dibatalkan */
        status: text("status").notNull().default("menunggu"),
        dimintaOleh: text("diminta_oleh").notNull(),
        diputusOleh: text("diputus_oleh"),
        dibuatPada: timestamp("dibuat_pada", { withTimezone: true }).notNull().defaultNow(),
        diputusPada: timestamp("diputus_pada", { withTimezone: true }),
    },
    (t) => [
        uniqueIndex("serah_terima_satu_menunggu")
            .on(t.kategori)
            .where(sql`${t.status} = 'menunggu'`),
    ],
);

/** Every Asisten action, ever, with the NIM that did it: whatever happens on the site can be traced to a person. */
export const audit = pgTable(
    "audit",
    {
        id: serial("id").primaryKey(),
        pada: timestamp("pada", { withTimezone: true }).notNull().defaultNow(),
        aktorNim: text("aktor_nim").notNull(),
        aksi: text("aksi").notNull(),
        detail: text("detail"), // free-form JSON string; no fixed shape needed yet
    },
    (t) => [
        index("audit_pada_idx").on(t.pada),
        // "latest row of this action" (handleWaspada and the report lookups).
        index("audit_aksi_id_idx").on(t.aksi, t.id),
    ],
);

/**
 * Settings that do not deserve a table of their own, one row per key (`modul_terbuka`, `tp_jendela`, ...). `nilai` is
 * jsonb because their shapes have nothing in common; each feature checks its own.
 */
export const pengaturan = pgTable("pengaturan", {
    kunci: text("kunci").primaryKey(),
    nilai: jsonb("nilai").notNull(),
    diubahOleh: text("diubah_oleh"), // NIM, matching audit.aktorNim's shape; null for a seeded default
    diubahPada: timestamp("diubah_pada", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * The semester's Praktikan list (Preparation, right pane): everyone who may
 * be placed in a slot roster, from the XLSX import or added by hand.
 */
export const praktikan = pgTable(
    "praktikan",
    {
        nim: text("nim").primaryKey(),
        nama: text("nama").notNull(),
        kelas: text("kelas", { enum: KELAS }).notNull().default("reguler"),
        semester: text("semester").notNull(),
        dibuatOleh: text("dibuat_oleh"),
        dibuatPada: timestamp("dibuat_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index("praktikan_semester_idx").on(t.semester)],
);

/** Sign-ins of this person from before `sejak` are void (ZSH's Keluarkan, a password set by its link). `siapa` is the NIM. */
export const sesiPutus = pgTable("sesi_putus", {
    siapa: text("siapa").primaryKey(),
    sejak: timestamp("sejak", { withTimezone: true }).notNull(),
});

/**
 * An Asisten who asked for another code, and what was decided (api/_lib/recruitment/code-requests.ts). One row each:
 * asking again starts it over. It waits while `decidedAt` is null; after that `reason` says why not, and without a
 * reason they got a code.
 */
export const codeRequest = pgTable("code_request", {
    nim: text("nim")
        .primaryKey()
        .references(() => asisten.nim, { onDelete: "cascade" }),
    /** "ABC,DEF", the most wanted first; empty when the committee set a code nobody asked for */
    wanted: text("wanted").notNull(),
    askedAt: timestamp("asked_at", { withTimezone: true }).notNull().defaultNow(),
    reason: text("reason"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedBy: text("decided_by"),
});
