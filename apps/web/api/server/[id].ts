/**
 * GET    /api/server/:id   — assistant-only. Everything the server detail
 *   view needs in one call: the server row (with lokasi, catatan and the
 *   agent info, so the Settings form starts from the saved values), its
 *   latest heartbeat, its 20 most recent commands, and the running
 *   session's module (the Ready check's default).
 *
 * GET    /api/server/:id?aksi=perintah&sebelum=<id> — the next
 *   page of 20 commands older than command <id>, for "Semua perintah".
 *
 * DELETE /api/server/:id   — assistant-only. Removes a registered server;
 *   denyut/perangkat/perintah cascade with it (see schema.ts's onDelete).
 *   Mainly what makes agent/tools/uji_protokol.py self-cleaning: that tool
 *   registers a real, disposable server against the real database on every
 *   run, and without this route those rows would accumulate forever.
 *
 * POST   /api/server/:id   — assistant-only. Issues a fresh one-time
 *   enrollment token (30-minute TTL) and returns it once, the same shape
 *   POST /api/server gives at registration. Without it, a token that
 *   expired before the PC was set up, or a PC reinstalled from scratch
 *   (whose /etc/iris-agent/config.json went with it), could only be fixed
 *   by deleting the server and losing its whole history. Enrolling with
 *   the new token replaces the agent key, so an old install stops being
 *   accepted the moment the new one enrolls.
 *
 * GET    /api/server/:id?aksi=riwayat&rentang=1h|24h|7d — the
 *   server centre's Ringkasan tab: a downsampled denyut series plus reboot
 *   detection, offline gaps, availability % and a per-service status
 *   timeline, all computed in pc/uptime.ts.
 *
 * GET    /api/server/konsol — Konsol requests waiting on
 *   this DEV, for the nav's dot. GET ?aksi=konsol is one PC's console.
 * PATCH  /api/server/:id — assistant-only. Edits any subset of
 *   nama/lokasi/catatan/alamatLan (the server centre's Pengaturan tab).
 */
import { bacaRekamPasang, hapusRekamPasang } from "../_lib/pc/install.js";
import { handleKonsolGet, konsolMenunggu } from "../_lib/pc/pc-console.js";
import type { ApiRequest, ApiResponse } from "../_lib/shared/http.js";
import { cekHak, muatOrang } from "../_lib/shared/rights.js";
import { boleh } from "../../src/lib/rights.js";
import { BATAS_PC_AWAL, batasPcSah, KUNCI_BATAS_PC, saringKeluaran } from "../../src/lib/pc/server-facts.js";
import { jsonBody, noStore } from "../_lib/shared/http.js";
import { requireRole } from "../_lib/shared/session.js";
import { getDb } from "../../src/lib/db.js";
import { server, denyut, pengaturan, perintah } from "../../src/lib/schema.js";
import { writeAudit } from "../../src/lib/auth.js";
import { generateEnrollToken, enrollTokenExpiry, sha256, batasLuringDetik } from "../../src/lib/pc/registry.js";
import { rentangValid, RENTANG_DETIK } from "../../src/lib/pc/uptime.js";
import { sweepPerintahKedaluwarsa } from "../../src/lib/pc/commands.js";
import { currentSesi } from "../../src/lib/session/sessions.js";
import { desc, and, eq, inArray, lt, sql } from "drizzle-orm";
import { denganSiaran } from "../_lib/shared/broadcast.js";
import { bundelTerbaru } from "../_lib/pc/bundle.js";
import { kolomPerintah } from "../_lib/pc/command-columns.js";
import { ringkasRiwayat } from "../_lib/pc/history.js";

const MAX_TEXT_LEN = 500;
/** The row of `pengaturan` with the warning limits, one pair for every PC. */
const AKSI_TERAKHIR = [
    "diag.siap",
    "diag.rinci",
    "diag.journal",
    "diag.ringkas",
    "diag.jaringan",
    "diag.dmesg",
    "diag.log",
    "info.segarkan",
];
const PERINTAH_PER_HALAMAN = 20;

async function handleGet(_req: ApiRequest, res: ApiResponse, id: number, full: boolean) {
    const db = getDb();
    // A silent PC runs no sweep of its own: the page that asks at a
    // command's expiry sees it expired.
    await sweepPerintahKedaluwarsa();
    const [row] = await db.select().from(server).where(eq(server.id, id)).limit(1);
    if (!row) {
        res.status(200).json({ ok: false, kode: "tidak_ditemukan" });
        return;
    }

    const [denyutTerakhir] = await db
        .select()
        .from(denyut)
        .where(eq(denyut.serverId, id))
        .orderBy(desc(denyut.pada))
        .limit(1);

    const running = await currentSesi();
    const sesiMulaiPada = running ? (running.mulaiPada ?? running.dibuatPada) : null;

    const daftarPerintah = await db
        .select(kolomPerintah(full))
        .from(perintah)
        .where(eq(perintah.serverId, id))
        .orderBy(desc(perintah.id))
        .limit(PERINTAH_PER_HALAMAN);

    // Each diagnostic's newest finished result (per service for
    // diag.log), so a busy command list never pushes one off the page.
    const layananArg = sql<string>`coalesce(${perintah.argumen}->>'layanan', '')`;
    const terakhir = await db
        .selectDistinctOn([perintah.aksi, layananArg], kolomPerintah(full))
        .from(perintah)
        .where(
            and(
                eq(perintah.serverId, id),
                inArray(perintah.aksi, AKSI_TERAKHIR),
                inArray(perintah.status, ["selesai", "gagal"]),
            ),
        )
        .orderBy(perintah.aksi, layananArg, desc(perintah.id));
    const siapRiwayat = await db
        .select()
        .from(perintah)
        .where(
            and(
                eq(perintah.serverId, id),
                eq(perintah.aksi, "diag.siap"),
                inArray(perintah.status, ["selesai", "gagal"]),
            ),
        )
        .orderBy(desc(perintah.id))
        .limit(9);

    const [batas] = await db
        .select({ nilai: pengaturan.nilai })
        .from(pengaturan)
        .where(eq(pengaturan.kunci, KUNCI_BATAS_PC));

    res.status(200).json({
        ok: true,
        server: {
            id: row.id,
            nama: row.nama,
            kode: row.kode,
            alamatLan: row.alamatLan,
            lokasi: row.lokasi,
            catatan: row.catatan,
            penanggungJawab: row.penanggungJawab,
            agenVersi: row.agenVersi,
            infoSistem: row.infoSistem,
            infoSistemPada: row.infoSistemPada,
            kondisi: row.kondisi,
            kondisiPada: row.kondisiPada,
            riwayatSejak: row.riwayatSejak,
            terdaftar: row.terdaftarPada !== null,
            terdaftarPada: row.terdaftarPada,
        },
        // The one-line install's progress, for the wizard.
        pasang: await bacaRekamPasang(id),
        // What the Updates card compares the PC's bundle with. Set by
        // the server's deploy script (IRIS_BUILD_SHA); null in local runs, where
        // the card shows the SHA only.
        situsIot: process.env.IRIS_BUILD_SHA ?? null,
        // The newest bundle CI published, what Update installs.
        bundelTerbit: await bundelTerbaru(),
        batas: batasPcSah(batas?.nilai) ?? BATAS_PC_AWAL,
        denyutTerakhir: denyutTerakhir ?? null,
        batasLuringDetik: batasLuringDetik(denyutTerakhir?.pada ?? null, sesiMulaiPada),
        // Command output is for the full Server view, bar the Ready check's
        // and Sync Clock's.
        perintah: saringKeluaran(daftarPerintah, full),
        terakhir: saringKeluaran(terakhir, full),
        siapRiwayat,
        sesiModul: running?.modul ?? null,
    });
}

/** One page of older commands for "Semua perintah", keyed by id
 *  (ids only grow, so a page boundary never shifts while new commands are
 *  queued above it). `lagi` says whether another page exists. */
async function handlePerintah(_req: ApiRequest, res: ApiResponse, id: number, sebelum: number, full: boolean) {
    if (!Number.isInteger(sebelum) || sebelum <= 0) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const db = getDb();
    const rows = await db
        .select(kolomPerintah(full))
        .from(perintah)
        .where(and(eq(perintah.serverId, id), lt(perintah.id, sebelum)))
        .orderBy(desc(perintah.id))
        .limit(PERINTAH_PER_HALAMAN + 1);
    res.status(200).json({
        ok: true,
        perintah: saringKeluaran(rows.slice(0, PERINTAH_PER_HALAMAN), full),
        lagi: rows.length > PERINTAH_PER_HALAMAN,
    });
}

/**
 * GET /api/server/:id?aksi=riwayat&rentang=1h|24h|7d -- the server
 * centre's Ringkasan tab. Postgres reads every `denyut` row of the range and
 * hands back the chart points, the reboots, the gaps, the availability and
 * the service timeline (api/_lib/pc/history.ts); reboots, gaps and the
 * timeline come from ALL rows, not the downsampled series, so a short
 * reboot or gap is never blurred away.
 */
async function handleRiwayat(_req: ApiRequest, res: ApiResponse, id: number, rentang: string) {
    if (!rentangValid(rentang)) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const db = getDb();
    const mulai = new Date(Date.now() - RENTANG_DETIK[rentang] * 1000);
    const akhir = new Date();
    const [srv] = await db.select({ sejak: server.riwayatSejak }).from(server).where(eq(server.id, id)).limit(1);
    // Events before "Kosongkan log" stay out of the lists; the
    // chart series and availability still use every row.
    const sejak = srv?.sejak?.toISOString() ?? "";

    // Postgres scans the heartbeats; Node only gets what the page draws (api/_lib/pc/history.ts).
    const r = await ringkasRiwayat(db, id, mulai, akhir);

    res.status(200).json({
        ok: true,
        rentang,
        mulai: mulai.toISOString(),
        akhir: akhir.toISOString(),
        seri: r.seri,
        reboot: r.reboot.filter((x) => x.pada >= sejak),
        gap: r.gap.filter((g) => g.sampai >= sejak),
        ketersediaan: r.ketersediaan,
        timelineLayanan: r.timelineLayanan.filter((x) => x.dari >= sejak),
    });
}

/** PATCH /api/server/:id -- the server centre's Pengaturan tab. Any
 *  subset of the five editable fields may be present; an absent field is
 *  left alone (not cleared), a present one with an empty string clears it
 *  (catatan/lokasi/penanggungJawab/alamatLan are all nullable). */
interface ServerPatch {
    nama?: string;
    lokasi?: string | null;
    catatan?: string | null;
    penanggungJawab?: string | null;
    alamatLan?: string | null;
}

/** Reads and validates one optional string field from the PATCH body.
 *  Returns `undefined` when absent (leave the column alone), `null` when
 *  present but blank (clear a nullable column), the trimmed string
 *  otherwise, or throws a sentinel by returning the FORMAT_SALAH symbol
 *  when the raw value isn't a string or exceeds the length cap. */
const FORMAT_SALAH = Symbol("format_salah");
function readField(body: Record<string, unknown>, field: string): string | null | undefined | typeof FORMAT_SALAH {
    if (!(field in body)) return undefined;
    const raw = body[field];
    if (typeof raw !== "string" || raw.length > MAX_TEXT_LEN) return FORMAT_SALAH;
    const trimmed = raw.trim();
    return trimmed === "" ? null : trimmed;
}

/** The warning limits, from the same Pengaturan tab. */
async function handleBatas(res: ApiResponse, isi: unknown, aktorNim: string) {
    const nilai = batasPcSah(isi);
    if (!nilai) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    await getDb()
        .insert(pengaturan)
        .values({ kunci: KUNCI_BATAS_PC, nilai, diubahOleh: aktorNim })
        .onConflictDoUpdate({
            target: pengaturan.kunci,
            set: { nilai, diubahOleh: aktorNim, diubahPada: new Date() },
        });
    await writeAudit(aktorNim, "server_batas", nilai);
    res.status(200).json({ ok: true });
}

async function handlePatch(req: ApiRequest, res: ApiResponse, id: number, aktorNim: string) {
    const body = jsonBody(req);
    if ("batas" in body) return handleBatas(res, body.batas, aktorNim);
    const patch: ServerPatch = {};

    const nama = readField(body, "nama");
    // nama is not nullable -- an explicit blank, like an invalid value, is a
    // format error rather than a clear.
    if (nama === FORMAT_SALAH || nama === null) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    if (nama !== undefined) patch.nama = nama;

    for (const field of ["lokasi", "catatan", "penanggungJawab", "alamatLan"] as const) {
        const value = readField(body, field);
        if (value === FORMAT_SALAH) {
            res.status(200).json({ ok: false, kode: "format_salah" });
            return;
        }
        if (value !== undefined) patch[field] = value;
    }

    if (Object.keys(patch).length === 0) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }

    const db = getDb();
    const result = await db.update(server).set(patch).where(eq(server.id, id)).returning({ id: server.id });
    if (result.length === 0) {
        res.status(200).json({ ok: false, kode: "tidak_ditemukan" });
        return;
    }
    await writeAudit(aktorNim, "server_ubah", { id, ...patch });
    res.status(200).json({ ok: true });
}

async function handleDelete(_req: ApiRequest, res: ApiResponse, id: number, aktorNim: string) {
    const db = getDb();
    const result = await db.delete(server).where(eq(server.id, id)).returning({ kode: server.kode });
    if (result.length === 0) {
        res.status(200).json({ ok: false, kode: "tidak_ditemukan" });
        return;
    }
    await hapusRekamPasang(id);
    await writeAudit(aktorNim, "server_hapus", { id, kode: result[0].kode });
    res.status(200).json({ ok: true });
}

async function handleTokenBaru(_req: ApiRequest, res: ApiResponse, id: number, aktorNim: string) {
    const token = generateEnrollToken();
    const db = getDb();
    const result = await db
        .update(server)
        .set({ daftarTokenHash: sha256(token), daftarTokenExp: enrollTokenExpiry() })
        .where(eq(server.id, id))
        .returning({ kode: server.kode });
    if (result.length === 0) {
        res.status(200).json({ ok: false, kode: "tidak_ditemukan" });
        return;
    }
    await hapusRekamPasang(id);
    await writeAudit(aktorNim, "server_token_baru", { id, kode: result[0].kode });
    res.status(200).json({ ok: true, id, kode: result[0].kode, token });
}

async function handler(req: ApiRequest, res: ApiResponse) {
    noStore(res);

    const session = requireRole(req, res, "asisten");
    if (!session) return;

    // The nav's dot for DEVs, Konsol requests waiting on
    // them across every PC (0 for everyone else).
    if (req.query.id === "konsol" && req.method === "GET") {
        res.status(200).json({ ok: true, menunggu: await konsolMenunggu(session.nim) });
        return;
    }

    const id = Number(req.query.id);
    if (!Number.isInteger(id) || id <= 0) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }

    if (req.method === "GET") {
        const aksi = req.query.aksi;
        if (aksi === "riwayat") return handleRiwayat(req, res, id, String(req.query.rentang ?? ""));
        const orang = await muatOrang(session.nim);
        const full = !!orang && boleh(orang, "full");
        if (aksi === "perintah") return handlePerintah(req, res, id, Number(req.query.sebelum), full);
        if (aksi === "konsol") return handleKonsolGet(res, id, session.nim);
        return handleGet(req, res, id, full);
    }
    // Settings, removing a PC and new enrolment tokens are the full
    // Server view (Admin and DEV).
    if (!(await cekHak(res, session.nim, "full"))) return;
    if (req.method === "PATCH") return handlePatch(req, res, id, session.nim);
    if (req.method === "DELETE") return handleDelete(req, res, id, session.nim);
    if (req.method === "POST") return handleTokenBaru(req, res, id, session.nim);

    res.setHeader("Allow", "GET, PATCH, DELETE, POST");
    res.status(405).json({ ok: false, kode: "metode_tidak_diizinkan" });
}

// A successful write tells every open page what changed (_lib/shared/broadcast.ts).
export default denganSiaran("server", handler);
