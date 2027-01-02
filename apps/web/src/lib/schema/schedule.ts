/**
 * The weekly schedule: slots, who teaches on a date, izin, and each slot's roster.
 */
// ===== Imports =====

import { boolean, index, integer, jsonb, pgTable, serial, text, timestamp, unique } from "drizzle-orm/pg-core";
import { KELAS } from "../language.js";
import { asisten, praktikan } from "./people.js";

// ===== Constants =====

/**
 * The teaching schedule, imported by pasting the "JADWAL NGAJAR"
 * sheet. One row per scheduled slot in a semester; slots the sheet shades as
 * unavailable simply have no row. `asisten` is the default assistant codes
 * (asisten.kode) in group order, so the first code holds K1; `pengganti` is
 * the ranked substitute list, each with an optional informational tag
 * ("fit" = Ngajar FIT, "a24" = Angkatan 24; labels only, never a block).
 * `status` "segera" is a slot the sheet marks "Soon": shown, never prefilled.
 */
export const jadwal = pgTable(
    "jadwal",
    {
        id: serial("id").primaryKey(),
        semester: text("semester").notNull(), // e.g. "2026-ganjil"
        hari: integer("hari").notNull(), // 1 = Senin ... 6 = Sabtu
        slot: integer("slot").notNull(), // 1-4, see SLOT_MULAI
        kelas: text("kelas", { enum: KELAS }).notNull().default("reguler"),
        // "kosong" = no practicum in this slot all semester, shown in
        // the sheet's orange or red (warna_kosong; both mean the same). A
        // holiday is one date only (libur_tanggal), so it isn't a status.
        status: text("status", { enum: ["aktif", "segera", "kosong"] })
            .notNull()
            .default("aktif"),
        warnaKosong: text("warna_kosong", { enum: ["oranye", "merah"] }),
        liburTanggal: text("libur_tanggal"),
        asisten: jsonb("asisten").$type<string[]>().notNull().default([]),
        // Jadwal › Per Modul: a module's own pairing, keyed "1" to "4", one code
        // per group like `asisten`. Used only while the semester's switch
        // (pengaturan "pasangan_modul") is on; a module without one uses the
        // default above.
        asistenModul: jsonb("asisten_modul").$type<Partial<Record<string, string[]>>>().notNull().default({}),
        pengganti: jsonb("pengganti").$type<{ kode: string; tag: "fit" | "a24" | null }[]>().notNull().default([]),
        // The slot's roster shape (Preparation) and its own start
        // window, minutes before the slot (5 to 30; null = the general default
        // in pengaturan "jendela_mulai_default").
        jumlahKelompok: integer("jumlah_kelompok").notNull().default(5),
        anggotaPerKelompok: integer("anggota_per_kelompok").notNull().default(4),
        jendelaMulaiMenit: integer("jendela_mulai_menit"),
        jendelaDiaturOleh: text("jendela_diatur_oleh"),
        // The slot's Penanggung Jawab for attendance (an Asisten code,
        // null = none).
        pj: text("pj"),
        diubahOleh: text("diubah_oleh"),
        diubahPada: timestamp("diubah_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [unique("jadwal_slot_unik").on(t.semester, t.hari, t.slot)],
);
export type JadwalRow = typeof jadwal.$inferSelect;

/**
 * Who teaches a slot on one date, beyond the semester's
 * default pairing in `jadwal.asisten`. One row per person per date:
 * - jenis "pengganti": covers a group this date (often for an izin);
 * - jenis "sukarela": a volunteer outside the schedule ("Saya Bantu");
 * - jenis "tetap": the slot's own Asisten, only when something about them
 *   is recorded for the date (hadir).
 * status: diminta (asked or offered, waiting), diterima, ditolak. A row with
 * no kelompok_nomor helps the slot without holding a group.
 */
export const penugasanSlot = pgTable(
    "penugasan_slot",
    {
        id: serial("id").primaryKey(),
        jadwalId: integer("jadwal_id")
            .notNull()
            .references(() => jadwal.id, { onDelete: "cascade" }),
        tanggal: text("tanggal").notNull(),
        kelompokNomor: integer("kelompok_nomor"),
        nim: text("nim")
            .notNull()
            .references(() => asisten.nim, { onDelete: "cascade" }),
        jenis: text("jenis", { enum: ["tetap", "pengganti", "sukarela"] }).notNull(),
        tag: text("tag", { enum: ["fit", "a24"] }),
        status: text("status", { enum: ["diminta", "diterima", "ditolak"] })
            .notNull()
            .default("diterima"),
        hadir: boolean("hadir"),
        masukPada: timestamp("masuk_pada", { withTimezone: true }),
        dimintaOleh: text("diminta_oleh").notNull(),
        dikonfirmasiOleh: text("dikonfirmasi_oleh"),
        dibuatPada: timestamp("dibuat_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
        unique("penugasan_slot_orang").on(t.jadwalId, t.tanggal, t.nim),
        index("penugasan_slot_tanggal_idx").on(t.tanggal),
    ],
);

/**
 * An Asisten excused from their slot on one date. While
 * `pengganti_nim` is null the group needs cover ("dicari" shows it to every
 * free Asisten in Saya Bantu).
 */
export const izin = pgTable(
    "izin",
    {
        id: serial("id").primaryKey(),
        nim: text("nim")
            .notNull()
            .references(() => asisten.nim, { onDelete: "cascade" }),
        jadwalId: integer("jadwal_id")
            .notNull()
            .references(() => jadwal.id, { onDelete: "cascade" }),
        tanggal: text("tanggal").notNull(),
        alasan: text("alasan"),
        status: text("status", { enum: ["aktif", "dicari", "dibatalkan"] })
            .notNull()
            .default("aktif"),
        penggantiNim: text("pengganti_nim"),
        dibuatOleh: text("dibuat_oleh").notNull(),
        dibuatPada: timestamp("dibuat_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [unique("izin_satu").on(t.nim, t.jadwalId, t.tanggal)],
);

/**
 * One group of a weekly slot's roster: whether it runs and its SeeLabs KLP
 * number. The group count itself is jadwal.jumlah_kelompok.
 */
export const rosterKelompok = pgTable(
    "roster_kelompok",
    {
        id: serial("id").primaryKey(),
        semester: text("semester").notNull(),
        hari: integer("hari").notNull(),
        slot: integer("slot").notNull(),
        nomor: integer("nomor").notNull(),
        aktif: boolean("aktif").notNull().default(true),
        klpSeelabs: text("klp_seelabs"),
    },
    (t) => [unique("roster_kelompok_unik").on(t.semester, t.hari, t.slot, t.nomor)],
);

/**
 * Who sits in which group of a weekly slot. Rosters belong to the slot and
 * are reused every week; a Praktikan is in one slot per semester.
 */
export const rosterSlot = pgTable(
    "roster_slot",
    {
        id: serial("id").primaryKey(),
        semester: text("semester").notNull(),
        hari: integer("hari").notNull(),
        slot: integer("slot").notNull(),
        kelompokNomor: integer("kelompok_nomor").notNull(),
        nim: text("nim")
            .notNull()
            .references(() => praktikan.nim, { onDelete: "cascade" }),
        urutan: integer("urutan").notNull().default(0),
    },
    (t) => [
        unique("roster_slot_satu_slot").on(t.semester, t.nim),
        index("roster_slot_slot_idx").on(t.semester, t.hari, t.slot),
    ],
);
