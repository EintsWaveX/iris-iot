/**
 * The lab PC: its heartbeats, commands and Konsol PC.
 */
import { sql } from "drizzle-orm";
import { boolean, check, index, integer, jsonb, pgTable, serial, text, timestamp, unique } from "drizzle-orm/pg-core";

/**
 * One row per registered PC. `alamatLan` is its address on the lab network. `agenKunciHash` is null until the agent
 * enrolls; `daftarTokenHash` and `daftarTokenExp` exist only until then and are cleared once used, so a token can
 * never be replayed.
 */
export const server = pgTable("server", {
    id: serial("id").primaryKey(),
    nama: text("nama").notNull(),
    kode: text("kode").notNull().unique(),
    alamatLan: text("alamat_lan"),
    agenKunciHash: text("agen_kunci_hash"),
    daftarTokenHash: text("daftar_token_hash"),
    daftarTokenExp: timestamp("daftar_token_exp", { withTimezone: true }),
    terdaftarPada: timestamp("terdaftar_pada", { withTimezone: true }),
    dibuatPada: timestamp("dibuat_pada", { withTimezone: true }).notNull().defaultNow(),
    // A free-text note and where the PC stands, set on the Servers page.
    catatan: text("catatan"),
    lokasi: text("lokasi"),
    // Who looks after this PC (a name, division or contact), set in the Pengaturan tab and shown beside Lokasi.
    penanggungJawab: text("penanggung_jawab"),
    // The bundle SHA pair the agent reads from its own BUNDLE.txt (see
    // pc/build_bundle.py and agent.py's _agen_versi()) and reports on
    // every heartbeat, so "is this PC actually running what I just shipped"
    // is answered by the dashboard instead of trusted on faith.
    agenVersi: text("agen_versi"),
    // The agent's hourly system info: kernel, OS, interfaces, service versions.
    infoSistem: jsonb("info_sistem").$type<Record<string, unknown>>(),
    infoSistemPada: timestamp("info_sistem_pada", { withTimezone: true }),
    // The latest `kondisi` block from the heartbeat (load average, memory, swap and disk in bytes, uplink traffic,
    // clock offset). Only the newest one is kept; the charts come from denyut.
    kondisi: jsonb("kondisi").$type<Record<string, unknown>>(),
    kondisiPada: timestamp("kondisi_pada", { withTimezone: true }),
    // "Kosongkan log" on the History dialog: events before this are hidden
    // (the denyut rows stay, the charts need them). The audit log keeps what
    // was cleared.
    riwayatSejak: timestamp("riwayat_sejak", { withTimezone: true }),
    // The Module 4 hunt's latest /ringkas.json, forwarded by the agent, for the Praktikan's Perburuan step. Only the
    // newest is kept.
    perburuan: jsonb("perburuan").$type<Record<string, unknown>>(),
    perburuanPada: timestamp("perburuan_pada", { withTimezone: true }),
    // The hotspot the PC runs for Module 4, read by the agent from its own
    // hostapd file at run time ({ ssid, sandi }), for the join QR.
    hotspot: jsonb("hotspot").$type<{ ssid: string; sandi: string | null }>(),
});

/**
 * One row per heartbeat. Grows without bound unless pruned — see
 * pruneOldHeartbeats() in pc/registry.ts, called probabilistically on write
 * rather than via a cron job, so the table stays bounded with no second
 * moving part to keep running.
 */
export const denyut = pgTable(
    "denyut",
    {
        id: serial("id").primaryKey(),
        serverId: integer("server_id")
            .notNull()
            .references(() => server.id, { onDelete: "cascade" }),
        pada: timestamp("pada", { withTimezone: true }).notNull().defaultNow(),
        cpu: integer("cpu"), // percent, 0-100
        memori: integer("memori"), // percent, 0-100
        disk: integer("disk"), // percent, 0-100
        suhu: integer("suhu"), // celsius
        // Network in + out, bytes per second, from `kondisi`.
        jaringan: integer("jaringan"),
        uptimeSec: integer("uptime_sec"),
        jamSelaras: boolean("jam_selaras").notNull().default(false),
        modeJaringan: text("mode_jaringan"), // "ethernet-router" | "ap-mandiri" | "ap+uplink" | "offline"
        layanan: jsonb("layanan").$type<Record<string, string>>(),
    },
    (t) => [
        index("denyut_server_pada_idx").on(t.serverId, t.pada),
        // The prune (pc/registry.ts) and the history charts' whole-table windows filter on `pada` alone.
        index("denyut_pada_idx").on(t.pada),
    ],
);

/**
 * A board the agent found on the lab network. Nothing adds to it any more (shared/retention.ts prunes it); the table stays because dropping
 * it would delete data.
 */
export const perangkat = pgTable(
    "perangkat",
    {
        id: serial("id").primaryKey(),
        serverId: integer("server_id")
            .notNull()
            .references(() => server.id, { onDelete: "cascade" }),
        mac: text("mac").notNull(),
        ip: text("ip"),
        vendor: text("vendor"),
        jenis: text("jenis"), // "esp32" | "pico-w" | "cosmic-lora" | "tidak-diketahui"
        nama: text("nama"),
        diadopsi: boolean("diadopsi").notNull().default(false),
        sumber: text("sumber").notNull(), // "arp" | "modul4" | "mosquitto"
        pertamaTerlihat: timestamp("pertama_terlihat", { withTimezone: true }).notNull().defaultNow(),
        terakhirTerlihat: timestamp("terakhir_terlihat", { withTimezone: true }).notNull().defaultNow(),
        // Which group's board this is, set by hand; null until somebody does.
        kelompokNomor: integer("kelompok_nomor"),
        // An assistant can hide a device that isn't actually a practicum board
        // (a router, a phone that walked through the AP's DHCP range) without
        // deleting its row, so rediscovering the same MAC doesn't just bring it
        // straight back.
        disembunyikan: boolean("disembunyikan").notNull().default(false),
    },
    (t) => [unique("perangkat_server_mac").on(t.serverId, t.mac)],
);

/**
 * A queued action for the agent to run. `aksi` is validated against the
 * fixed whitelist server-side (see agent-command.ts's AKSI enum) AND again
 * by the agent itself before it maps to an argv list — never trust one side
 * of a network boundary to have been the only thing enforcing a rule the
 * other side depends on.
 */
export const perintah = pgTable(
    "perintah",
    {
        id: serial("id").primaryKey(),
        serverId: integer("server_id")
            .notNull()
            .references(() => server.id, { onDelete: "cascade" }),
        aksi: text("aksi").notNull(),
        argumen: jsonb("argumen").$type<Record<string, string>>(),
        // "kedaluwarsa": claimed by the agent but never reported on (5 minutes), or never claimed (30 minutes); swept
        // by sweepPerintahKedaluwarsa() on every heartbeat.
        status: text("status", { enum: ["menunggu", "terkirim", "selesai", "gagal", "kedaluwarsa"] })
            .notNull()
            .default("menunggu"),
        dimintaOleh: text("diminta_oleh").notNull(), // NIM, matching audit.aktorNim's shape
        dimintaPada: timestamp("diminta_pada", { withTimezone: true }).notNull().defaultNow(),
        // When the agent claimed it (menunggu to terkirim): what the sweep measures from.
        terkirimPada: timestamp("terkirim_pada", { withTimezone: true }),
        selesaiPada: timestamp("selesai_pada", { withTimezone: true }),
        keluaran: text("keluaran"),
    },
    (t) => [index("perintah_server_status_idx").on(t.serverId, t.status)],
);

/**
 * Konsol PC, the terminal and the PC's screens in the Server page. Any active Asisten may ask; the Pencipta, the Inti
 * and DEV open without an approver (lib/pc/pc-console.ts). One row per request, from the ask to the end; `transkrip`
 * is the terminal output the PC's bridge kept (trimmed), reported on a later heartbeat. Approval, a forced open
 * during a session and every end reason are kept here and in Audit.
 */
export const konsolPc = pgTable(
    "konsol_pc",
    {
        id: serial("id").primaryKey(),
        serverId: integer("server_id")
            .notNull()
            .references(() => server.id, { onDelete: "cascade" }),
        nim: text("nim").notNull(),
        target: text("target", { enum: ["terminal", ":0", ":1"] }).notNull(),
        alasan: text("alasan").notNull(),
        status: text("status", {
            enum: ["diminta", "disetujui", "ditolak", "aktif", "selesai", "kedaluwarsa", "diputus"],
        })
            .notNull()
            .default("diminta"),
        // The relay room; a random id, never a secret (the tickets are).
        kanal: text("kanal").notNull().unique(),
        disetujuiOleh: text("disetujui_oleh"),
        // The Pencipta opens without an approver; the other DEVs are told.
        tanpaPersetujuan: boolean("tanpa_persetujuan").notNull().default(false),
        overrideSesiOleh: text("override_sesi_oleh"),
        overrideAlasan: text("override_alasan"),
        dimintaPada: timestamp("diminta_pada", { withTimezone: true }).notNull().defaultNow(),
        disetujuiPada: timestamp("disetujui_pada", { withTimezone: true }),
        mulai: timestamp("mulai", { withTimezone: true }),
        selesai: timestamp("selesai", { withTimezone: true }),
        alasanSelesai: text("alasan_selesai"),
        diputusOleh: text("diputus_oleh"),
        transkripBytes: integer("transkrip_bytes"),
        transkrip: text("transkrip"),
    },
    (t) => [
        index("konsol_pc_server_status_idx").on(t.serverId, t.status),
        check("konsol_pc_target", sql`${t.target} in ('terminal', ':0', ':1')`),
        check(
            "konsol_pc_status",
            sql`${t.status} in ('diminta', 'disetujui', 'ditolak', 'aktif', 'selesai', 'kedaluwarsa', 'diputus')`,
        ),
    ],
);

/**
 * Konsol PC: everyone besides the owner who is let into an open
 * console. The Pencipta, the Inti (Admin tier) and DEV join without asking
 * (tanpa_persetujuan); anyone else asks, and the owner or one of those
 * answers. Who controls inside the room is the relay's (apps/relay).
 */
export const konsolPeserta = pgTable(
    "konsol_peserta",
    {
        id: serial("id").primaryKey(),
        konsolId: integer("konsol_id")
            .notNull()
            .references(() => konsolPc.id, { onDelete: "cascade" }),
        nim: text("nim").notNull(),
        status: text("status", { enum: ["diminta", "disetujui", "ditolak"] })
            .notNull()
            .default("diminta"),
        alasan: text("alasan"),
        tanpaPersetujuan: boolean("tanpa_persetujuan").notNull().default(false),
        disetujuiOleh: text("disetujui_oleh"),
        dimintaPada: timestamp("diminta_pada", { withTimezone: true }).notNull().defaultNow(),
        dijawabPada: timestamp("dijawab_pada", { withTimezone: true }),
    },
    (t) => [
        unique("konsol_peserta_satu").on(t.konsolId, t.nim),
        check("konsol_peserta_status", sql`${t.status} in ('diminta', 'disetujui', 'ditolak')`),
    ],
);

/** Every ticket nonce issued for Konsol PC (the relay refuses a reused one). */
export const konsolTiketNonce = pgTable("konsol_tiket_nonce", {
    nonce: text("nonce").primaryKey(),
    konsolId: integer("konsol_id")
        .notNull()
        .references(() => konsolPc.id, { onDelete: "cascade" }),
    peran: text("peran", { enum: ["web", "pc"] }).notNull(),
    dibuatPada: timestamp("dibuat_pada", { withTimezone: true }).notNull().defaultNow(),
});

/** Questions and objections to a console the Pencipta opened (Ask, Reject). */
export const konsolKeberatan = pgTable(
    "konsol_keberatan",
    {
        id: serial("id").primaryKey(),
        konsolId: integer("konsol_id")
            .notNull()
            .references(() => konsolPc.id, { onDelete: "cascade" }),
        nim: text("nim").notNull(),
        jenis: text("jenis", { enum: ["oke", "tanya", "tolak"] }).notNull(),
        teks: text("teks"),
        dibuatPada: timestamp("dibuat_pada", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
        index("konsol_keberatan_konsol_idx").on(t.konsolId),
        check("konsol_keberatan_jenis", sql`${t.jenis} in ('oke', 'tanya', 'tolak')`),
    ],
);
