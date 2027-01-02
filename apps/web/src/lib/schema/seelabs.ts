/**
 * SeeLabs: what was sent, the robot's accounts and jobs, and what was read back.
 */
import { sql } from "drizzle-orm";
import {
    boolean,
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
import type { CaraSelesai } from "../seelabs/gate.js";
import type { NilaiTersimpan } from "../seelabs/readback.js";
import { asisten } from "./people.js";
import { sesi } from "./session.js";

/**
 * Each time a group's scores went to SeeLabs and, once confirmed, were saved there. The payload hash tells a later
 * send whether the scores changed since.
 */
export const seelabsEkspor = pgTable(
    "seelabs_ekspor",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id")
            .notNull()
            .references(() => sesi.id, { onDelete: "cascade" }),
        kelompokNomor: integer("kelompok_nomor").notNull(),
        klp: text("klp"),
        modul: integer("modul").notNull(),
        akunNim: text("akun_nim").notNull(),
        payloadHash: text("payload_hash").notNull(),
        disalinPada: timestamp("disalin_pada", { withTimezone: true }).notNull().defaultNow(),
        disimpanPada: timestamp("disimpan_pada", { withTimezone: true }),
        /**
         * How it reached SeeLabs: "robot" (the PC saved it and read it back, or read a SeeLabs change back into IRIS)
         * or "tangan" (marked by hand, in older rows).
         */
        cara: text("cara", { enum: ["robot", "tangan"] }),
        /** What SeeLabs held after this save, per NIM: the read-back compares
         *  against it. Null for saves before it and by hand. */
        nilai: jsonb("nilai").$type<Record<string, NilaiTersimpan>>(),
    },
    (t) => [index("seelabs_ekspor_sesi_idx").on(t.sesiId)],
);

/**
 * An Asisten's SeeLabs password, sealed in their browser to the robot PC's
 * RSA key (RSA-OAEP-256 over {nim, sandi}). The site can't open it; only
 * that PC can, for one job at a time. A new PC key turns every row into
 * kunci_lain until its owner connects again.
 */
export const seelabsAkses = pgTable("seelabs_akses", {
    nim: text("nim")
        .primaryKey()
        .references(() => asisten.nim, { onDelete: "cascade" }),
    segel: text("segel").notNull(),
    sidikKunci: text("sidik_kunci").notNull(),
    /** menunggu_uji until the first sign-in worked, then aktif; ditolak when
     *  SeeLabs refused the password; kunci_lain when the PC key changed. */
    status: text("status", { enum: ["menunggu_uji", "aktif", "ditolak", "kunci_lain"] })
        .notNull()
        .default("menunggu_uji"),
    /** Laboran's default (NIM+1715) or the Asisten's own; never the value. */
    bawaan: boolean("bawaan").notNull().default(true),
    galat: text("galat"),
    /** The Input Jaga slots last sent, so the daily check only signs in on a change. */
    jagaSidik: text("jaga_sidik"),
    dibuatPada: timestamp("dibuat_pada", { withTimezone: true }).notNull().defaultNow(),
    diujiPada: timestamp("diuji_pada", { withTimezone: true }),
    berhasilPada: timestamp("berhasil_pada", { withTimezone: true }),
});

/**
 * Who used SeeLabs through the gate, from when to when. Nothing about SeeLabs itself is kept.
 * At most one row is open. `kunci` seals that turn's cookies and is emptied when the turn ends, which ends them too.
 */
export const seelabsGiliran = pgTable(
    "seelabs_giliran",
    {
        id: serial("id").primaryKey(),
        nim: text("nim")
            .notNull()
            .references(() => asisten.nim, { onDelete: "cascade" }),
        kunci: text("kunci"),
        mulai: timestamp("mulai", { withTimezone: true }).notNull(),
        /** The last key or click, the last sign of life, and when the last tab closed. */
        aktif: timestamp("aktif", { withTimezone: true }).notNull(),
        denyut: timestamp("denyut", { withTimezone: true }).notNull(),
        tutup: timestamp("tutup", { withTimezone: true }),
        selesai: timestamp("selesai", { withTimezone: true }),
        cara: text("cara").$type<CaraSelesai>(),
        /** Who released it, when that was somebody else. */
        oleh: text("oleh"),
    },
    (t) => [
        uniqueIndex("seelabs_giliran_satu")
            .on(sql`(true)`)
            .where(sql`${t.selesai} is null`),
        index("seelabs_giliran_mulai_idx").on(t.mulai),
    ],
);

/**
 * The robot's queue. `isi` holds only what SeeLabs needs and nothing secret
 * (class, KLP, module, rows, slots); the seal is joined in when the PC claims
 * the job. A failure that a retry can fix (tak_terjangkau, seelabs_galat)
 * goes back to antre with a later `jalanPada`; anything else stays gagal.
 */
export const seelabsTugas = pgTable(
    "seelabs_tugas",
    {
        id: serial("id").primaryKey(),
        jenis: text("jenis", { enum: ["uji", "nilai", "jaga", "kelompok", "baca"] }).notNull(),
        sesiId: integer("sesi_id").references(() => sesi.id, { onDelete: "cascade" }),
        kelompokNomor: integer("kelompok_nomor"),
        klp: text("klp"),
        akunNim: text("akun_nim")
            .notNull()
            .references(() => asisten.nim, { onDelete: "cascade" }),
        isi: jsonb("isi").$type<Record<string, unknown>>().notNull().default({}),
        /** sidikPayload of the scores sent (nilai only), to mark seelabs_ekspor. */
        sidik: text("sidik"),
        /** Token Khusus typed by the Asisten for this job; cleared once it ends. */
        token: text("token"),
        status: text("status", { enum: ["antre", "diambil", "selesai", "gagal", "batal"] })
            .notNull()
            .default("antre"),
        percobaan: integer("percobaan").notNull().default(0),
        galatKode: text("galat_kode"),
        galatRinci: text("galat_rinci"),
        bukti: jsonb("bukti").$type<Record<string, unknown>>(),
        oleh: text("oleh").notNull(),
        serverId: integer("server_id"),
        dibuat: timestamp("dibuat", { withTimezone: true }).notNull().defaultNow(),
        jalanPada: timestamp("jalan_pada", { withTimezone: true }).notNull().defaultNow(),
        diambil: timestamp("diambil", { withTimezone: true }),
        selesai: timestamp("selesai", { withTimezone: true }),
    },
    (t) => [
        index("seelabs_tugas_status_idx").on(t.status, t.jalanPada),
        index("seelabs_tugas_sesi_idx").on(t.sesiId, t.kelompokNomor),
        // One waiting job per thing: a newer send replaces the waiting one.
        uniqueIndex("seelabs_tugas_satu_antre")
            .on(
                t.jenis,
                t.akunNim,
                sql`coalesce(${t.sesiId}, 0)`,
                sql`coalesce(${t.kelompokNomor}, 0)`,
                sql`coalesce(${t.klp}, '')`,
            )
            .where(sql`${t.status} = 'antre'`),
    ],
);

/**
 * What the last read of SeeLabs found for one IRIS group: sama (agrees),
 * beda (a mean or an unbased score differs; the Asisten fixes it), hilang
 * (a verified save gone from SeeLabs) or hanya_seelabs (scored only in
 * SeeLabs). `seelabs` holds the values read, so screens show both sides.
 */
export const seelabsBaca = pgTable(
    "seelabs_baca",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id")
            .notNull()
            .references(() => sesi.id, { onDelete: "cascade" }),
        kelompokNomor: integer("kelompok_nomor").notNull(),
        akunNim: text("akun_nim").notNull(),
        status: text("status", { enum: ["sama", "beda", "hilang", "hanya_seelabs"] }).notNull(),
        seelabs: jsonb("seelabs").$type<Record<string, NilaiTersimpan>>().notNull().default({}),
        dibacaPada: timestamp("dibaca_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [unique("seelabs_baca_kelompok").on(t.sesiId, t.kelompokNomor)],
);

/**
 * A day and shift where Rekap BAP and IRIS's pay units through that account
 * disagree: hanya_iris (IRIS pays it, SeeLabs has no BAP row) or
 * hanya_seelabs (the other way). Flags only; Bayar never changes from it.
 */
export const seelabsBapBeda = pgTable(
    "seelabs_bap_beda",
    {
        id: serial("id").primaryKey(),
        akunNim: text("akun_nim").notNull(),
        praktikum: integer("praktikum").notNull(),
        tanggal: text("tanggal").notNull(),
        shift: integer("shift").notNull(),
        jenis: text("jenis", { enum: ["hanya_iris", "hanya_seelabs"] }).notNull(),
        /** The scorers of IRIS's units that day and shift (empty for hanya_seelabs). */
        penilai: text("penilai")
            .array()
            .notNull()
            .default(sql`'{}'::text[]`),
        dibacaPada: timestamp("dibaca_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [unique("seelabs_bap_beda_unik").on(t.akunNim, t.praktikum, t.tanggal, t.shift)],
);

/** A SeeLabs score with no IRIS session to land in: listed for the Admins. */
export const seelabsLepas = pgTable(
    "seelabs_lepas",
    {
        id: serial("id").primaryKey(),
        akunNim: text("akun_nim").notNull(),
        praktikum: integer("praktikum").notNull(),
        klp: integer("klp").notNull(),
        modul: integer("modul").notNull(),
        nim: text("nim").notNull(),
        nilai: jsonb("nilai").$type<NilaiTersimpan>().notNull(),
        dibacaPada: timestamp("dibaca_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [unique("seelabs_lepas_unik").on(t.akunNim, t.praktikum, t.modul, t.nim)],
);
