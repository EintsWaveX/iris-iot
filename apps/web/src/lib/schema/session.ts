/**
 * A session: its groups and members, a makeup session's own roster, who holds the groups, its incident log, feedback, who
 * taught, and the sign-ins that fell in it.
 */
// ===== Imports =====

import { sql } from "drizzle-orm";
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
    uniqueIndex,
    type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { KELAS } from "../language.js";
import { asisten } from "./people.js";
import { jadwal } from "./schedule.js";

// ===== Types =====

/**
 * One practicum session: a single module, on a single day, at a single
 * start time. Mirrors the shape iris-iot-modul4/server.py already proved out for
 * Module 4 (JADWAL_MULAI, SESI_DURASI_SEC), generalised to any module so
 * the same table serves Modules 1-3 as well once their content phase lands.
 *
 * `mulaiPada`/`selesaiPada`/`durasiDetik` are the real lifecycle timestamps,
 * separate from `tanggal`/`mulai` (the *scheduled* date and clock time used
 * for the slot uniqueness check below) — a session that starts late or runs
 * over should never retroactively change which slot it occupied.
 *
 * The slot-uniqueness index is partial (`WHERE status <> 'batal'`) rather
 * than a plain UNIQUE, so cancelling a mis-created session frees its slot
 * for a replacement instead of leaving it permanently unusable — the
 * failure mode a plain unique constraint on this trio produced before.
 */
/** sesi.kit: the hand-over count of kits (one per group). */
export interface KitSesi {
    kembali: number;
    rusak: number;
    total: number;
    oleh: string;
    pada: string;
}

// ===== Constants =====

export const sesi = pgTable(
    "sesi",
    {
        id: serial("id").primaryKey(),
        tanggal: text("tanggal").notNull(), // ISO date, e.g. "2026-09-19"
        mulai: text("mulai").notNull(), // "HH:MM", local lab time
        modul: integer("modul").notNull(), // 1-4
        status: text("status", { enum: ["terjadwal", "berjalan", "selesai", "batal"] })
            .notNull()
            .default("terjadwal"),
        mulaiPada: timestamp("mulai_pada", { withTimezone: true }),
        selesaiPada: timestamp("selesai_pada", { withTimezone: true }),
        durasiDetik: integer("durasi_detik"),
        // Which of the day's four fixed starts (06:30, 09:30, 12:30, 15:30) this session holds, 1 to 4; null for one
        // outside them.
        slot: integer("slot"),
        // True only for Module 4, whose hunt needs its own network.
        butuhAp: boolean("butuh_ap").notNull().default(false),
        // The broadcast: a short message to every signed-in Praktikan, through their /api/session/now poll.
        // `pengumumanPada` is what a page compares to know whether it has shown this one, so the same text sent twice
        // shows twice.
        pengumuman: text("pengumuman"),
        pengumumanPada: timestamp("pengumuman_pada", { withTimezone: true }),
        // Which of the two class types this session teaches. It sets
        // the default UI language for everyone in it (reguler = Indonesian,
        // internasional = English); each person can still override their own.
        // Filled from the jadwal slot at start time, defaulting to reguler for
        // sessions created before the schedule existed.
        kelas: text("kelas", { enum: KELAS }).notNull().default("reguler"),
        // Each session sets its own length (30 to 150 minutes; 150
        // leaves 30 minutes before the next slot) and group count (1 to 10).
        // A susulan (makeup) session is free of the schedule window; one made
        // by "Siapkan Sesi Berikutnya" points back at the session it carries
        // unfinished groups from. A susulan draft waits as status terjadwal.
        // A tot session is the Asisten's practice run with the
        // dummy Praktikan of Mode TOT (src/lib/session/tot.ts), kept out of pay,
        // SeeLabs and the real reports.
        durasiMenit: integer("durasi_menit").notNull().default(150),
        jenis: text("jenis", { enum: ["reguler", "susulan", "tot"] })
            .notNull()
            .default("reguler"),
        jumlahKelompok: integer("jumlah_kelompok").notNull().default(5),
        // Groups of a session started alongside others are stored after this
        // number (src/lib/session/parallel.ts); 0 for every other session.
        kelompokDari: integer("kelompok_dari").notNull().default(0),
        // When this session's pay units were last rebuilt (null: never).
        bayarSinkronPada: timestamp("bayar_sinkron_pada", { withTimezone: true }),
        lanjutanDari: integer("lanjutan_dari").references((): AnyPgColumn => sesi.id, {
            onDelete: "set null",
        }),
        // Kits back and broken when the room was handed over, of `total` (the session's group count).
        kit: jsonb("kit").$type<KitSesi>(),
        dibuatPada: timestamp("dibuat_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
        // The same slot (module, day, start time) is never scheduled twice by
        // any session that isn't cancelled — this is what a re-submitted or
        // double-clicked "create session" form must fail against, rather than
        // silently producing a duplicate.
        uniqueIndex("sesi_slot_unik")
            .on(t.tanggal, t.modul, t.mulai)
            .where(sql`${t.status} <> 'batal'`),
        index("sesi_tanggal_idx").on(t.tanggal),
        // currentSesi() asks for the one running session on almost every request.
        index("sesi_berjalan_idx")
            .on(t.dibuatPada)
            .where(sql`${t.status} = 'berjalan'`),
    ],
);
export type SesiRow = typeof sesi.$inferSelect;

/**
 * The master roster's group list, scoped to the whole practicum rather than
 * to one session — this is what makes "one roster, four modules" possible.
 * `nomor` is the human-facing group number shown on the roster paste box and
 * the scoreboard.
 */
export const kelompok = pgTable("kelompok", {
    id: serial("id").primaryKey(),
    nomor: integer("nomor").notNull().unique(),
    nama: text("nama").notNull(),
    aktif: boolean("aktif").notNull().default(true),
    /** The group's KLP number in SeeLabs, copied from the slot
     *  roster when a session starts (see roster_kelompok). */
    klpSeelabs: text("klp_seelabs"),
    dibuatPada: timestamp("dibuat_pada", { withTimezone: true }).notNull().defaultNow(),
});

/** A Praktikan in exactly one group for the whole practicum: `unique(nim)`. */
export const anggota = pgTable("anggota", {
    id: serial("id").primaryKey(),
    kelompokId: integer("kelompok_id")
        .notNull()
        .references(() => kelompok.id, { onDelete: "cascade" }),
    nim: text("nim").notNull().unique(),
    nama: text("nama").notNull(),
});

/**
 * Per-session exclusions and role overrides on top of the master roster. Sparse by design: a group with no row here
 * is active with no special role, so leaving out Module 4's beacon group is one row.
 */
export const sesiKelompok = pgTable(
    "sesi_kelompok",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id")
            .notNull()
            .references(() => sesi.id, { onDelete: "cascade" }),
        kelompokId: integer("kelompok_id")
            .notNull()
            .references(() => kelompok.id, { onDelete: "cascade" }),
        aktif: boolean("aktif").notNull().default(true),
        peran: text("peran", { enum: ["beacon", "hunter"] }),
        catatan: text("catatan"),
        // "Minta bantuan" (raise hand): set by a Praktikan of this group, cleared by them or by any Asisten. A time
        // rather than a flag, so the board can show how long the group has waited.
        mintaBantuanPada: timestamp("minta_bantuan_pada", { withTimezone: true }),
    },
    (t) => [unique("sesi_kelompok_unik").on(t.sesiId, t.kelompokId)],
);

/**
 * Which assistant is responsible for which group in one session.
 * One row per (session, group); the same assistant may hold several groups
 * (the schedule has slots with fewer than five assistants, e.g. the
 * International class on Thursday slot 2 has three). The assigned assistant
 * is the only one who may write that group's scores; everyone else reads
 * them live. Prefilled from `jadwal` when the session starts, then changed
 * by claim / reassign / take over, each of which is audited.
 */
export const sesiAsisten = pgTable(
    "sesi_asisten",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id")
            .notNull()
            .references(() => sesi.id, { onDelete: "cascade" }),
        kelompokId: integer("kelompok_id")
            .notNull()
            .references(() => kelompok.id, { onDelete: "cascade" }),
        asistenNim: text("asisten_nim")
            .notNull()
            .references(() => asisten.nim, { onDelete: "cascade" }),
        diubahPada: timestamp("diubah_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [unique("sesi_asisten_unik").on(t.sesiId, t.kelompokId)],
);

/**
 * One Asisten's teaching attendance for one slot on one date.
 * `kunci` names the slot: "j:<jadwalId>:<tanggal>" for a scheduled slot,
 * "s:<sesiId>" for a Susulan, so a row can exist before its session does
 * (`sesiId` stays null until it starts). `diharapkan` is set when the person
 * was seated that date, which is what makes them judged. The clock decides
 * the result from `hadirPada`; `ubahStatus` / `ubahMenit` are a PJ's
 * override (null = follow the clock). Written by the Asisten checking in,
 * by the automatic start (actor "otomatis") and by the PJ.
 */
export const hadirMengajar = pgTable(
    "hadir_mengajar",
    {
        id: serial("id").primaryKey(),
        kunci: text("kunci").notNull(),
        tanggal: text("tanggal").notNull(),
        jadwalId: integer("jadwal_id").references(() => jadwal.id, { onDelete: "set null" }),
        sesiId: integer("sesi_id").references(() => sesi.id, { onDelete: "cascade" }),
        nim: text("nim")
            .notNull()
            .references(() => asisten.nim, { onDelete: "cascade" }),
        diharapkan: boolean("diharapkan").notNull().default(false),
        hadirPada: timestamp("hadir_pada", { withTimezone: true }),
        ubahStatus: text("ubah_status", { enum: ["tepat", "telat", "mm", "mangkir", "izin"] }),
        ubahMenit: integer("ubah_menit"),
        hitungMangkir: boolean("hitung_mangkir").notNull().default(true),
        alasan: text("alasan"),
        ambilAlihDijawab: boolean("ambil_alih_dijawab").notNull().default(false),
        diubahOleh: text("diubah_oleh"),
        diubahPada: timestamp("diubah_pada", { withTimezone: true }).notNull().defaultNow(),
        // Written when Bayar rebuilds the session: what the status cost then,
        // so a later rate change leaves a settled session alone.
        potongTercatat: integer("potong_tercatat"),
        nolkanTercatat: boolean("nolkan_tercatat"),
        unitHilang: integer("unit_hilang"),
        tarifTercatat: jsonb("tarif_tercatat").$type<{ perMenit: number; maks: number }>(),
    },
    (t) => [
        unique("hadir_mengajar_satu").on(t.kunci, t.nim),
        index("hadir_mengajar_nim_idx").on(t.nim),
        index("hadir_mengajar_tanggal_idx").on(t.tanggal),
        index("hadir_mengajar_sesi_idx").on(t.sesiId),
    ],
);

/**
 * A PJ's shift of one slot's clock, keyed like `hadirMengajar.kunci`.
 * `baseMenit` is the new base in minutes after 00:00 WIB, `dariMenit` the base
 * it replaced, so the change can be shown and undone. Absent = the slot's
 * normal time minus five minutes.
 */
export const hadirJam = pgTable("hadir_jam", {
    kunci: text("kunci").primaryKey(),
    baseMenit: integer("base_menit").notNull(),
    dariMenit: integer("dari_menit").notNull(),
    alasan: text("alasan").notNull(),
    oleh: text("oleh").notNull(),
    pada: timestamp("pada", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * One praktikan's feedback for one session, in the journal's two
 * sections (Asisten and Lab). `nim` is stored only to enforce one row per
 * student per session; it is never returned to an assistant. The Asisten
 * half is readable only by `asistenNim` (the assessed assistant); the Lab
 * half is readable by every assistant, in aggregate.
 */
export const umpanBalik = pgTable(
    "umpan_balik",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id")
            .notNull()
            .references(() => sesi.id, { onDelete: "cascade" }),
        nim: text("nim").notNull(),
        asistenNim: text("asisten_nim")
            .notNull()
            .references(() => asisten.nim, { onDelete: "cascade" }),
        ratingAsisten: integer("rating_asisten").notNull(),
        komentarAsisten: text("komentar_asisten"),
        chipsAsisten: jsonb("chips_asisten").$type<string[]>().notNull().default([]),
        ratingLab: integer("rating_lab").notNull(),
        komentarLab: text("komentar_lab"),
        chipsLab: jsonb("chips_lab").$type<string[]>().notNull().default([]),
        dibuatPada: timestamp("dibuat_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [unique("umpan_balik_sesi_nim").on(t.sesiId, t.nim), index("umpan_balik_asisten_idx").on(t.asistenNim)],
);

/**
 * The first roster, per session; `kelompok` and `anggota` above replaced it. Nothing reads or writes either table:
 * they stay here so that `db:generate` does not propose to drop them.
 */
export const arsipRegu = pgTable(
    "arsip_regu",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id")
            .notNull()
            .references(() => sesi.id, { onDelete: "cascade" }),
        nomor: integer("nomor").notNull(),
        nama: text("nama").notNull(),
        aktif: boolean("aktif").notNull().default(true),
    },
    (t) => [unique("arsip_regu_nomor_per_sesi").on(t.sesiId, t.nomor)],
);

export const arsipPraktikan = pgTable(
    "arsip_praktikan",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id")
            .notNull()
            .references(() => sesi.id, { onDelete: "cascade" }),
        reguId: integer("regu_id")
            .notNull()
            .references(() => arsipRegu.id, { onDelete: "cascade" }),
        tanggal: text("tanggal").notNull(),
        nim: text("nim").notNull(),
        nama: text("nama").notNull(),
    },
    (t) => [
        unique("arsip_praktikan_nim_per_hari").on(t.tanggal, t.nim),
        index("arsip_praktikan_sesi_idx").on(t.sesiId),
    ],
);

/**
 * The groups as they were when a session started, so past sessions keep
 * their own groups after the next session rewrites kelompok and anggota.
 */
export const sesiAnggota = pgTable(
    "sesi_anggota",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id")
            .notNull()
            .references(() => sesi.id, { onDelete: "cascade" }),
        kelompokNomor: integer("kelompok_nomor").notNull(),
        nim: text("nim").notNull(),
        nama: text("nama").notNull(),
    },
    (t) => [unique("sesi_anggota_unik").on(t.sesiId, t.nim), index("sesi_anggota_sesi_idx").on(t.sesiId)],
);

/**
 * The Asisten's own Ringkasan (Brief) per module and language, shown over
 * the handbook's text on the module page.
 */
export const modulBrief = pgTable(
    "modul_brief",
    {
        modul: integer("modul").notNull(),
        bahasa: text("bahasa").notNull(),
        isi: jsonb("isi").$type<{ ringkasan: string; langkah: string[] }>().notNull(),
        diubahOleh: text("diubah_oleh").notNull(),
        diubahPada: timestamp("diubah_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [primaryKey({ columns: [t.modul, t.bahasa] })],
);

/**
 * What happened during a session that Reports needs later: pairing changes
 * (a group's assistant swapped), extensions, a borrowed SeeLabs account,
 * the carry into a susulan, the room handover.
 */
export const sesiKejadian = pgTable(
    "sesi_kejadian",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id")
            .notNull()
            .references(() => sesi.id, { onDelete: "cascade" }),
        jenis: text("jenis").notNull(),
        detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
        aktorNim: text("aktor_nim").notNull(),
        pada: timestamp("pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index("sesi_kejadian_sesi_idx").on(t.sesiId)],
);

/**
 * Every sign-in attempt, successful or not: what the lockouts count, and who attended a session. Only the last few
 * minutes matter to a lockout.
 */
export const percobaanMasuk = pgTable(
    "percobaan_masuk",
    {
        id: serial("id").primaryKey(),
        pada: timestamp("pada", { withTimezone: true }).notNull().defaultNow(),
        nim: text("nim").notNull(),
        ip: text("ip").notNull(),
        // "kode": a wrong session code, kept apart so the code's
        // own two-tries lock counts only those (plain text column, no migration).
        // "buka": an Asisten lifted that lock; the count starts over
        // from it like from a sign-in. Never a sign-in itself.
        // "oprec": a recruitment account sign-in or sign-up, apart
        // from the practicum's so neither lockout counts the other's attempts.
        // "zsh": a wrong password or code at the ZSH panel (api/_lib/zsh/session.ts).
        jenis: text("jenis", {
            enum: ["asisten", "praktikan", "kode", "buka", "oprec", "zsh"],
        }).notNull(),
        berhasil: boolean("berhasil").notNull(),
        // The session running at the moment of this attempt, null when none was: who attended a given session, apart
        // from somebody whose cookie carried over from the one before. Set null, not cascade: an attempt outlives its
        // session.
        sesiId: integer("sesi_id").references(() => sesi.id, { onDelete: "set null" }),
    },
    (t) => [
        index("percobaan_nim_idx").on(t.nim, t.pada),
        index("percobaan_ip_idx").on(t.ip, t.pada),
        // Per-session counts (waspada, lab, beranda, reports); also the FK's set-null scan.
        index("percobaan_sesi_idx").on(t.sesiId),
    ],
);

/** A Praktikum Susulan's one-off roster, on its draft session. */
export const rosterSusulan = pgTable(
    "roster_susulan",
    {
        id: serial("id").primaryKey(),
        sesiId: integer("sesi_id")
            .notNull()
            .references(() => sesi.id, { onDelete: "cascade" }),
        kelompokNomor: integer("kelompok_nomor").notNull(),
        nim: text("nim").notNull(),
        nama: text("nama").notNull(),
        urutan: integer("urutan").notNull().default(0),
    },
    (t) => [unique("roster_susulan_unik").on(t.sesiId, t.nim)],
);
