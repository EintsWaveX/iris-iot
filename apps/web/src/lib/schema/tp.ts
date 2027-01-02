/**
 * Tugas Pendahuluan: files, windows, notices, scores and the question bank.
 */
import { boolean, index, integer, jsonb, pgTable, real, serial, text, timestamp, unique } from "drizzle-orm/pg-core";
import type { BahasaTp, VarianTp } from "../tp/tp.js";

/** One file entry of a TP submission (no bytes). */
export interface BerkasTp {
    nama: string;
    ukuran: number;
    mime: string;
    /** "iris:<tp_unggah id>": the file in R2. */
    url: string;
}

/**
 * A Praktikan's TP for one module: their current file (a pointer to
 * tp_unggah). A row with no file is an Asisten's mark (tanda "kosong": no
 * submission, scored 0).
 */
export const tpKiriman = pgTable(
    "tp_kiriman",
    {
        id: serial("id").primaryKey(),
        semester: text("semester").notNull(),
        modul: integer("modul").notNull(),
        nim: text("nim").notNull(),
        berkas: jsonb("berkas").$type<BerkasTp[]>().notNull().default([]),
        dikirimPada: timestamp("dikirim_pada", { withTimezone: true }),
        diambilPada: timestamp("diambil_pada", { withTimezone: true }),
        sinkronPada: timestamp("sinkron_pada", { withTimezone: true }),
        /** A late file the group's Asisten accepted (null: not decided). */
        terimaTelat: boolean("terima_telat"),
        tanda: text("tanda", { enum: ["kosong"] }),
        ditandaiOleh: text("ditandai_oleh"),
        /** Where the file was handed in: IRIS, or the LMS in older rows. */
        sumber: text("sumber", { enum: ["lms", "iris"] })
            .notNull()
            .default("iris"),
        unggahId: integer("unggah_id"),
    },
    (t) => [
        unique("tp_kiriman_unik").on(t.semester, t.modul, t.nim),
        index("tp_kiriman_modul_idx").on(t.semester, t.modul),
    ],
);

/**
 * Every TP file a Praktikan handed in, each version kept (in R2 under `kunci`; `asal` lms: brought over from the
 * LMS).
 */
export const tpUnggah = pgTable(
    "tp_unggah",
    {
        id: serial("id").primaryKey(),
        semester: text("semester").notNull(),
        modul: integer("modul").notNull(),
        nim: text("nim").notNull(),
        nama: text("nama").notNull(),
        ukuran: integer("ukuran").notNull(),
        sha256: text("sha256").notNull(),
        dibuatPada: timestamp("dibuat_pada", { withTimezone: true }).notNull().defaultNow(),
        /** The file's R2 key (src/lib/tp/r2.ts). */
        kunci: text("kunci"),
        mime: text("mime").notNull().default("application/pdf"),
        halaman: integer("halaman"),
        /** Who handed it in where: an upload in IRIS, or a file brought over
         *  from the LMS when IRIS stopped using it. */
        asal: text("asal", { enum: ["iris", "lms"] })
            .notNull()
            .default("iris"),
    },
    (t) => [index("tp_unggah_nim_idx").on(t.semester, t.modul, t.nim)],
);

/**
 * A Praktikan's own TP extension for one module (it lived in
 * the LMS before): their window closes at `sampai` instead.
 */
export const tpPerpanjang = pgTable(
    "tp_perpanjang",
    {
        id: serial("id").primaryKey(),
        semester: text("semester").notNull(),
        modul: integer("modul").notNull(),
        nim: text("nim").notNull(),
        sampai: timestamp("sampai", { withTimezone: true }).notNull(),
        alasan: text("alasan"),
        oleh: text("oleh").notNull(),
        pada: timestamp("pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [unique("tp_perpanjang_unik").on(t.semester, t.modul, t.nim)],
);

/**
 * A notice to Praktikan about TP (the LMS Pengumuman's, shown in
 * IRIS: the Dasbor and the module's TP step). Reguler reads `id`, INT `en`.
 * `belum` shows only to those who haven't handed in that module's TP.
 */
export const tpKabar = pgTable(
    "tp_kabar",
    {
        id: serial("id").primaryKey(),
        semester: text("semester").notNull(),
        /** null: about TP in general, shown on the Dasbor only. */
        modul: integer("modul"),
        jenis: text("jenis", { enum: ["bebas", "buka", "tutup", "nilai", "ingat", "pesan"] }).notNull(),
        sasaran: text("sasaran", { enum: ["semua", "belum", "satu"] })
            .notNull()
            .default("semua"),
        /** sasaran "satu": the one Praktikan a message is for. */
        nim: text("nim"),
        judul: jsonb("judul").$type<{ id: string; en: string }>().notNull(),
        isi: jsonb("isi").$type<{ id: string; en: string }>().notNull(),
        mulai: timestamp("mulai", { withTimezone: true }).notNull().defaultNow(),
        sampai: timestamp("sampai", { withTimezone: true }),
        oleh: text("oleh").notNull(),
        pada: timestamp("pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index("tp_kabar_semester_idx").on(t.semester, t.mulai)],
);

/** One question's score for one Praktikan's TP (0 to 10 each). */
export const tpNilai = pgTable(
    "tp_nilai",
    {
        id: serial("id").primaryKey(),
        semester: text("semester").notNull(),
        modul: integer("modul").notNull(),
        nim: text("nim").notNull(),
        nomor: integer("nomor").notNull(),
        skor: real("skor").notNull(),
        catatan: text("catatan"),
        diubahOleh: text("diubah_oleh").notNull(),
        diubahPada: timestamp("diubah_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
        unique("tp_nilai_unik").on(t.semester, t.modul, t.nim, t.nomor),
        index("tp_nilai_modul_idx").on(t.semester, t.modul),
    ],
);

/**
 * Every change to a Praktikan's TP file, oldest kept (the user
 * wants Baru Masuk's whole history, while tp_kiriman holds only the newest
 * file). baru: a first file; ganti: a newer one replaced it; tarik: taken
 * back in the LMS; unggah: uploaded in IRIS. File names and sizes only, no
 * links. Rows before 0037 were backfilled from tp_kiriman as one each.
 */
export const tpJejak = pgTable(
    "tp_jejak",
    {
        id: serial("id").primaryKey(),
        semester: text("semester").notNull(),
        modul: integer("modul").notNull(),
        nim: text("nim").notNull(),
        jenis: text("jenis", { enum: ["baru", "ganti", "tarik", "unggah"] }).notNull(),
        sumber: text("sumber", { enum: ["lms", "iris"] }).notNull(),
        berkas: jsonb("berkas").$type<{ nama: string; ukuran: number }[]>().notNull().default([]),
        /** When the student handed it in (the LMS's time, or the upload's). */
        dikirimPada: timestamp("dikirim_pada", { withTimezone: true }),
        /** When IRIS saw the change. */
        dicatatPada: timestamp("dicatat_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index("tp_jejak_modul_idx").on(t.semester, t.modul, t.dicatatPada)],
);

/**
 * A module's TP bank as Asisten edited it in Penilaian › Soal TP: its
 * variants (each ten questions in id and en with their keys), which
 * variant each number of the final set comes from, and the PDF's
 * instructions. No row: the default bank (api/_lib/tp/default-bank.ts). Not
 * personal data, so it outlives the semester's deletion.
 */
export const tpPaket = pgTable("tp_paket", {
    modul: integer("modul").primaryKey(),
    varian: jsonb("varian").$type<VarianTp[]>().notNull(),
    pilih: jsonb("pilih").$type<number[]>().notNull(),
    petunjuk: jsonb("petunjuk").$type<Record<BahasaTp, string>>().notNull(),
    versi: integer("versi").notNull().default(1),
    diubahOleh: text("diubah_oleh"),
    diubahPada: timestamp("diubah_pada", { withTimezone: true }).notNull().defaultNow(),
});
