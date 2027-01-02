/**
 * The site itself: the Lab Profile, uploaded files and ZSH.
 */
import { sql } from "drizzle-orm";
import {
    boolean,
    customType,
    date,
    index,
    integer,
    jsonb,
    pgTable,
    serial,
    text,
    timestamp,
    uniqueIndex,
    type AnyPgColumn,
} from "drizzle-orm/pg-core";
import type { TeksTiga } from "../team/lab-profile.js";

/**
 * The Lab Profile on Home (src/lib/team/lab-profile.ts): one row per division once
 * an editor saved it. No row: the division's built-in texts and no photo.
 * The members come from asisten (division, position, status), never typed
 * here. Not personal data of a semester, so retention leaves it.
 */
export const profilDivisi = pgTable("profil_divisi", {
    divisi: text("divisi").primaryKey(),
    fotoUrl: text("foto_url"),
    fotoKecilUrl: text("foto_kecil_url"),
    /** One line under the name on its card. */
    baris: jsonb("baris").$type<TeksTiga>(),
    deskripsi: jsonb("deskripsi").$type<TeksTiga>(),
    diubahOleh: text("diubah_oleh"),
    diubahPada: timestamp("diubah_pada", { withTimezone: true }).notNull().defaultNow(),
});

/** One team photo per kepengurusan year ("2026/2027"), newest shown first. */
export const profilFotoBersama = pgTable("profil_foto_bersama", {
    id: serial("id").primaryKey(),
    tahun: text("tahun").notNull().unique(),
    fotoUrl: text("foto_url").notNull(),
    fotoKecilUrl: text("foto_kecil_url").notNull(),
    /** The caption, also the photo's alt text. */
    keterangan: jsonb("keterangan").$type<TeksTiga>().notNull(),
    diubahOleh: text("diubah_oleh"),
    diubahPada: timestamp("diubah_pada", { withTimezone: true }).notNull().defaultNow(),
});

/** One edition of a lab event: a Workshop, a ToT or a Rekruitasi. */
export const profilAcara = pgTable(
    "profil_acara",
    {
        id: serial("id").primaryKey(),
        jenis: text("jenis", { enum: ["workshop", "tot", "rekrutasi", "prestasi"] }).notNull(),
        judul: jsonb("judul").$type<TeksTiga>().notNull(),
        tempat: jsonb("tempat").$type<TeksTiga>().notNull(),
        ringkasan: jsonb("ringkasan").$type<TeksTiga>().notNull(),
        tanggal: date("tanggal", { mode: "string" }).notNull(),
        /** The photo shown on its card; null: the first photo. */
        sampulId: integer("sampul_id"),
        diubahOleh: text("diubah_oleh"),
        diubahPada: timestamp("diubah_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index("profil_acara_jenis_idx").on(t.jenis, t.tanggal)],
);

/** An edition's photos, in the editor's order. */
export const profilAcaraFoto = pgTable(
    "profil_acara_foto",
    {
        id: serial("id").primaryKey(),
        acaraId: integer("acara_id")
            .notNull()
            .references(() => profilAcara.id, { onDelete: "cascade" }),
        fotoUrl: text("foto_url").notNull(),
        fotoKecilUrl: text("foto_kecil_url").notNull(),
        /** Optional; without it the alt is the edition's title and the number. */
        alt: jsonb("alt").$type<TeksTiga>(),
        urutan: integer("urutan").notNull().default(0),
    },
    (t) => [index("profil_acara_foto_acara_idx").on(t.acaraId, t.urutan)],
);

/**
 * Uploaded files (photos, slides, schematics, report attachments). A row travels with the nightly encrypted backup
 * and every restore. The file is served at /f/<id>/<name> (server/app.ts); the id is random, so the address is the
 * capability. Never `select()` the whole row in a list: name the columns, `isi` is the file.
 */
export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
    dataType() {
        return "bytea";
    },
});

export const berkas = pgTable("berkas", {
    id: text("id").primaryKey(),
    nama: text("nama").notNull(),
    tipe: text("tipe").notNull(),
    ukuran: integer("ukuran").notNull(),
    isi: bytea("isi").notNull(),
    pemilik: text("pemilik"),
    dibuat: timestamp("dibuat", { withTimezone: true }).notNull().defaultNow(),
});

/** Sign-ins of ZSH; at most one is open. The browser has the token, this table only its hash. */
export const zshMasuk = pgTable(
    "zsh_masuk",
    {
        id: serial("id").primaryKey(),
        tokenHash: text("token_hash").notNull().unique(),
        mulai: timestamp("mulai", { withTimezone: true }).notNull(),
        /** The last thing the person did, and when they last gave a right code. */
        aktif: timestamp("aktif", { withTimezone: true }).notNull(),
        kodePada: timestamp("kode_pada", { withTimezone: true }).notNull(),
        /** The 30-second step of the last code used: that one and older ones never work again. */
        langkah: integer("langkah").notNull(),
        terkunci: boolean("terkunci").notNull().default(false),
        selesai: timestamp("selesai", { withTimezone: true }),
        ip: text("ip").notNull(),
    },
    (t) => [
        uniqueIndex("zsh_masuk_satu")
            .on(sql`(true)`)
            .where(sql`${t.selesai} is null`),
    ],
);

/** Every change made through ZSH, written in the same transaction as the change. Nothing in the panel can alter it. */
export const auditZsh = pgTable(
    "audit_zsh",
    {
        id: serial("id").primaryKey(),
        pada: timestamp("pada", { withTimezone: true }).notNull().defaultNow(),
        area: text("area", { enum: ["masuk", "db", "akun", "sistem"] }).notNull(),
        sasaran: text("sasaran").notNull(),
        /** What was done, as SQL or in words. */
        isi: text("isi").notNull(),
        sebelum: jsonb("sebelum"),
        sesudah: jsonb("sesudah"),
        /** False where putting it back would not bring everything back. */
        bisaUrung: boolean("bisa_urung").notNull().default(false),
        /** The row this one took back; unique, so nothing is undone twice. */
        urungDari: integer("urung_dari")
            .unique()
            .references((): AnyPgColumn => auditZsh.id, { onDelete: "set null" }),
        ip: text("ip").notNull(),
    },
    (t) => [index("audit_zsh_pada_idx").on(t.pada)],
);
