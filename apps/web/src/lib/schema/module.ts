/**
 * The modules: a group's answers, hints, slides, schematics, published code, captures and telemetry.
 */
import { sql } from "drizzle-orm";
import {
    boolean,
    check,
    index,
    integer,
    jsonb,
    pgTable,
    real,
    serial,
    text,
    timestamp,
    unique,
    uniqueIndex,
} from "drizzle-orm/pg-core";
import type { KodeBerkas } from "../module/journal-code.js";
import { server } from "./server.js";
import { kelompok, sesi } from "./session.js";

/**
 * One answer of a group to one numbered question or blank. By group (not `anggota.id`), so removing a member never
 * cascades into answers. `soalKode` is the `kode` a journal's `#jawab()` helper carries for an analysis answer (prose
 * or a diagram), or a code blank's own module/file/number address: the one source the PDF and these rows agree on.
 * `versi` only detects a stale write (the last write of a row wins, nothing is merged).
 *
 * `benar` and `percobaan` are for code blanks only (an analysis answer is never "correct" in this sense): whether
 * `isi` matches the stored answer now, and how many checks were made, which feeds the "Perlu bantuan" list.
 *
 * `sesiId` is null for an answer given outside a session. A plain unique constraint treats every NULL as distinct, so
 * the second, partial index below is what enforces "one row per group per code blank" there.
 */
export const jawaban = pgTable(
    "jawaban",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id").references(() => sesi.id, { onDelete: "cascade" }),
        kelompokId: integer("kelompok_id")
            .notNull()
            .references(() => kelompok.id, { onDelete: "cascade" }),
        soalKode: text("soal_kode").notNull(),
        isi: text("isi").notNull().default(""),
        benar: boolean("benar").notNull().default(false),
        percobaan: integer("percobaan").notNull().default(0),
        /** Wrong checks only; two open the blank's hint (SALAH_UNTUK_BANTUAN). */
        salah: integer("salah").notNull().default(0),
        versi: integer("versi").notNull().default(0),
        diubahOleh: text("diubah_oleh"), // NIM, matching audit.aktorNim's shape
        diubahPada: timestamp("diubah_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
        unique("jawaban_sesi_kelompok_soal").on(t.sesiId, t.kelompokId, t.soalKode),
        uniqueIndex("jawaban_kelompok_soal_tanpa_sesi")
            .on(t.kelompokId, t.soalKode)
            .where(sql`${t.sesiId} is null`),
        index("jawaban_sesi_idx").on(t.sesiId),
    ],
);

/**
 * Hints an Asisten writes for one group's blank: either a reply to the
 * group's Minta Petunjuk (dimintaOleh set) or sent unasked from the Konsol
 * (dimintaOleh null). The written hint after two wrong tries lives in the
 * code version itself (Celah.bantuan), not here.
 */
export const petunjukMinta = pgTable(
    "petunjuk_minta",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id").references(() => sesi.id, { onDelete: "cascade" }),
        kelompokId: integer("kelompok_id")
            .notNull()
            .references(() => kelompok.id, { onDelete: "cascade" }),
        soalKode: text("soal_kode").notNull(),
        catatan: text("catatan").notNull().default(""),
        dimintaOleh: text("diminta_oleh"), // NIM of the Praktikan who asked
        dimintaPada: timestamp("diminta_pada", { withTimezone: true }).notNull().defaultNow(),
        teks: text("teks"), // the Asisten's hint, null while waiting
        dijawabOleh: text("dijawab_oleh"), // Asisten NIM
        dijawabPada: timestamp("dijawab_pada", { withTimezone: true }),
        batal: boolean("batal").notNull().default(false),
    },
    (t) => [
        index("petunjuk_minta_sesi_idx").on(t.sesiId),
        index("petunjuk_minta_kelompok_soal_idx").on(t.kelompokId, t.soalKode),
    ],
);

/**
 * The assistant-uploaded presentation library. A small library
 * rather than a single replace-on-upload slot -- several PDFs can exist at
 * once, with at most one `aktif` at a time via the partial unique index
 * below (a partial unique index on a boolean filtered to `true` is exactly
 * "at most one row may have this true", the same idiom `sesi_slot_unik`
 * uses for its own exclusion rule). Not tied to any session or module: the
 * praktikan dashboard's presentation card always shows whichever one is
 * active, persisted for everyone rather than scoped to who happens to be
 * looking.
 */
export const presentasi = pgTable(
    "presentasi",
    {
        id: serial("id").primaryKey(),
        /** The module the deck belongs to; null for a deck from before decks
         *  went per module, waiting for an Asisten to give it one. */
        modul: integer("modul"),
        namaBerkas: text("nama_berkas").notNull(),
        url: text("url").notNull(), // the file's address (/f/...), or the Canva link (jenis tautan)
        /** An uploaded PDF (berkas) or a Canva view link (tautan). */
        jenis: text("jenis", { enum: ["berkas", "tautan"] })
            .notNull()
            .default("berkas"),
        diunggahOleh: text("diunggah_oleh").notNull(), // NIM, matching audit.aktorNim's shape
        diunggahPada: timestamp("diunggah_pada", { withTimezone: true }).notNull().defaultNow(),
        aktif: boolean("aktif").notNull().default(false),
        /** A Canva link is per class, Reguler (id) or
         *  Internasional (en); a PDF stays id, one per module. */
        bahasa: text("bahasa", { enum: ["id", "en"] })
            .notNull()
            .default("id"),
    },
    // One active per module, kind and class language, like skema: a PDF and
    // a Canva link may both be active, and the Praktikan switches between them.
    (t) => [
        uniqueIndex("presentasi_aktif_per_modul_jenis")
            .on(t.modul, t.jenis, t.bahasa)
            .where(sql`${t.aktif} = true`),
    ],
);

/**
 * Assistant-uploaded wiring schematics, one small library per
 * module with the same shape and the same "at most one aktif" rule as
 * `presentasi` above, except that the rule is per module: the partial unique
 * index is on `modul` filtered to `aktif = true`. A module with no active
 * upload falls back to the schematic bundled with the site
 * (`bundled/schematics/Module N.png`, served by GET /api/presentasi/skema-bawaan), so an empty table is a valid state.
 */
export const skema = pgTable(
    "skema",
    {
        id: serial("id").primaryKey(),
        modul: integer("modul").notNull(),
        namaBerkas: text("nama_berkas").notNull(),
        url: text("url").notNull(), // the file's address (/f/...), or an embed link (jenis tautan)
        /** An uploaded image (berkas) or a Wokwi, Tinkercad or Canva
         *  link, or a direct image address (tautan), checked on save. */
        jenis: text("jenis", { enum: ["berkas", "tautan"] })
            .notNull()
            .default("berkas"),
        diunggahOleh: text("diunggah_oleh").notNull(),
        diunggahPada: timestamp("diunggah_pada", { withTimezone: true }).notNull().defaultNow(),
        aktif: boolean("aktif").notNull().default(false),
    },
    // One active per module and kind: an image and a link (a Wokwi project,
    // say) may both be active, and the Praktikan switches between them.
    (t) => [
        uniqueIndex("skema_aktif_per_modul_jenis")
            .on(t.modul, t.jenis)
            .where(sql`${t.aktif} = true`),
    ],
);

/**
 * Journal code, managed in the app by ASO and Admins. One row
 * is one version of a module's code files: every file's complete id and en
 * text plus the shared blanks (src/lib/module/journal-code.ts KodeBerkas[]). Per
 * module at most one draft (shared by every editor) and one published
 * version; publishing archives the previous one. A module with no published
 * row serves version 1 from the bundled files (api/_lib/module/active-code.ts).
 */
export const kodeVersi = pgTable(
    "kode_versi",
    {
        id: serial("id").primaryKey(),
        modul: integer("modul").notNull(),
        /** Set on publish: 1, 2, 3 ... per module. Null while a draft. */
        nomor: integer("nomor"),
        status: text("status", { enum: ["draf", "terbit", "arsip"] }).notNull(),
        berkas: jsonb("berkas").$type<KodeBerkas[]>().notNull(),
        catatan: text("catatan"),
        dibuatOleh: text("dibuat_oleh").notNull(),
        dibuatPada: timestamp("dibuat_pada", { withTimezone: true }).notNull().defaultNow(),
        diubahOleh: text("diubah_oleh").notNull(),
        diubahPada: timestamp("diubah_pada", { withTimezone: true }).notNull().defaultNow(),
        terbitOleh: text("terbit_oleh"),
        terbitPada: timestamp("terbit_pada", { withTimezone: true }),
    },
    (t) => [
        uniqueIndex("kode_versi_nomor").on(t.modul, t.nomor),
        uniqueIndex("kode_versi_draf")
            .on(t.modul)
            .where(sql`${t.status} = 'draf'`),
        uniqueIndex("kode_versi_terbit")
            .on(t.modul)
            .where(sql`${t.status} = 'terbit'`),
    ],
);

/**
 * The newest telemetry row per (module, group): what the live views poll. Upserted on every heartbeat that carries
 * one (the unique pair below), so it stays one row per key; telemetriLog is the append-only side.
 *
 * `tx` and `rx` are "HH:MM:SS:MS" strings in the module's own on-device print format. Modules 2 and 3 only ever see
 * the arrival (the PC cannot know when an ESP32 or Pico W sent), so `tx` and `delayMs` stay null for both and the
 * page labels their delay column "from your serial output". Module 4's hunter and beacon exchange both sides over
 * LoRa, so there all three are filled.
 */
export const telemetriTerkini = pgTable(
    "telemetri_terkini",
    {
        id: serial("id").primaryKey(),
        serverId: integer("server_id")
            .notNull()
            .references(() => server.id, { onDelete: "cascade" }),
        modul: integer("modul").notNull(), // 2, 3, or 4; Module 1 rows live only in telemetri_log
        kelompokNomor: integer("kelompok_nomor").notNull(),
        seq: integer("seq").notNull(),
        tx: text("tx"),
        rx: text("rx"),
        delayMs: integer("delay_ms"),
        rssi: integer("rssi"), // Module 4 only
        snr: real("snr"), // Module 4 only, dB as the Hunter prints it (0017: was an integer that dropped 7.5)
        // The reading itself, per module. M2 {suhu, lembap}, M3 {posisi}, M4 {rssiHalus, jarak, tren, hilang}. Shape:
        // TelemetriNilai.
        nilai: jsonb("nilai").$type<Record<string, number>>(),
        diperbaruiPada: timestamp("diperbarui_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [unique("telemetri_terkini_server_modul_kelompok").on(t.serverId, t.modul, t.kelompokNomor)],
);

/**
 * Append-only history of every telemetry row that has ever arrived, for
 * /reports' per-session telemetry summary -- pruned the same way
 * `denyut` is (see
 * pruneOldTelemetryOccasionally() in pc/telemetry.ts), since a full
 * practicum day's worth of per-message rows across five groups and three
 * live modules would otherwise grow without bound. `sesiId` is nullable
 * for the same reason `jawaban.sesiId` is: telemetry collected outside a
 * tracked session (a dry run, a fixture script) still has somewhere to go.
 */
export const telemetriLog = pgTable(
    "telemetri_log",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id").references(() => sesi.id, { onDelete: "cascade" }),
        // Which PC sent this row; null once that PC is no longer registered (the row outlives it).
        serverId: integer("server_id").references(() => server.id, { onDelete: "set null" }),
        modul: integer("modul").notNull(),
        kelompokNomor: integer("kelompok_nomor").notNull(),
        seq: integer("seq").notNull(),
        tx: text("tx"),
        rx: text("rx"),
        delayMs: integer("delay_ms"),
        rssi: integer("rssi"),
        snr: real("snr"),
        nilai: jsonb("nilai").$type<Record<string, number>>(),
        // When the agent measured this, not when the row was written (dicatatPada): a PC that was offline sends its
        // readings late, all in one heartbeat.
        diukurPada: timestamp("diukur_pada", { withTimezone: true }),
        dicatatPada: timestamp("dicatat_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
        index("telemetri_log_sesi_modul_kelompok_idx").on(t.sesiId, t.modul, t.kelompokNomor),
        // The prune (pc/telemetry.ts, rows past their week) filters on this alone.
        index("telemetri_log_dicatat_idx").on(t.dicatatPada),
    ],
);

/**
 * "Tangkap 5 Data Terakhir" from the Live room, saved to the group's journal. One row per save: the paper table's
 * rows exactly as the capture showed them (`jenis` "paket" = the module's message table, 5 rows; "jarak" = Module 4's
 * Near / Middle / Far table, 3 rows). `nim` is whoever pressed Save (a Praktikan, or the paired Asisten acting as the
 * group).
 */
export const jurnalTangkapan = pgTable(
    "jurnal_tangkapan",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id").references(() => sesi.id, { onDelete: "cascade" }),
        kelompokId: integer("kelompok_id")
            .notNull()
            .references(() => kelompok.id, { onDelete: "cascade" }),
        modul: integer("modul").notNull(),
        jenis: text("jenis", { enum: ["paket", "jarak"] }).notNull(),
        baris: jsonb("baris").$type<Record<string, string | number | boolean | null>[]>().notNull(),
        nim: text("nim").notNull(),
        dibuatPada: timestamp("dibuat_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
        index("jurnal_tangkapan_kelompok_idx").on(t.kelompokId, t.modul),
        index("jurnal_tangkapan_sesi_idx").on(t.sesiId),
        check("jurnal_tangkapan_jenis", sql`${t.jenis} in ('paket', 'jarak')`),
        check("jurnal_tangkapan_modul", sql`${t.modul} between 1 and 4`),
    ],
);

/**
 * The Asisten's serial mirror. The group laptop forwards its boards' raw lines (rate-limited) so the Asisten sees
 * them without standing at the desk. Only the running session's rows are read, and each group keeps its newest few
 * hundred.
 */
export const serialCermin = pgTable(
    "serial_cermin",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id")
            .notNull()
            .references(() => sesi.id, { onDelete: "cascade" }),
        kelompokNomor: integer("kelompok_nomor").notNull(),
        sumber: text("sumber").notNull(),
        teks: text("teks").notNull(),
        /** Milliseconds since midnight, from the line's own stamp or its arrival. */
        t: integer("t").notNull(),
        dibuatPada: timestamp("dibuat_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index("serial_cermin_sesi_kelompok_idx").on(t.sesiId, t.kelompokNomor, t.id)],
);
