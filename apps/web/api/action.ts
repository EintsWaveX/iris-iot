/**
 * POST /api/action: what an Asisten asks of the PC.
 *
 * { tipe: "kirim", serverId, aksi, argumen }   queue one command
 * { tipe: "perintah_ulang", id }               run it again, as a new row
 * { tipe: "perintah_batal", id }
 * { tipe: "perintah_hapus", serverId }         clear the finished commands
 * { tipe: "riwayat_hapus", serverId }          hide the PC's history so far
 * { tipe: "konsol_*", ... }                    Konsol PC (_lib/pc/pc-console-actions.ts, rights by badge there)
 *
 * "kirim" checks `aksi` against the same AKSI_PERINTAH list the agent checks before it maps an action to an argv list
 * (src/lib/pc/commands.ts): an action neither side knows is refused at both ends, on purpose. Delivery happens on the agent's
 * next heartbeat (api/agent/index.ts); there is no inbound path to the PC.
 */
// ===== Imports =====

import { and, asc, desc, eq, gte, notInArray } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../src/lib/auth.js";
import { getDb } from "../src/lib/db.js";
import { aksiValid, layananValid, unitDiagValid } from "../src/lib/pc/commands.js";
import {
    AKSI_FULL,
    apSumberValid,
    CATATAN_BATAL,
    journalArgValid,
    modulSiapValid,
    saringKeluaran,
} from "../src/lib/pc/server-facts.js";
import { bangunTimelineLayanan, detectGaps, detectReboots, RENTANG_DETIK } from "../src/lib/pc/uptime.js";
import { denyut, perintah, server } from "../src/lib/schema.js";
import { currentSesi } from "../src/lib/session/sessions.js";
import { bundelTerbaru } from "./_lib/pc/bundle.js";
import { handleKonsolAksi } from "./_lib/pc/pc-console-actions.js";
import { denganSiaran } from "./_lib/shared/broadcast.js";
import {
    jsonBody,
    noStore,
    pgErrorCode,
    requireMethod,
    type ApiRequest,
    type ApiResponse,
} from "./_lib/shared/http.js";
import { cekHak } from "./_lib/shared/rights.js";
import { requireRole } from "./_lib/shared/session.js";
import { isObj } from "../src/lib/guards.js";

// ===== Constants =====

/** Rows an audit copy keeps; a cleared log longer than this keeps its newest. */
const SALINAN_MAKS = 500;

/** Commands any Asisten may send while running a slot. */
// layanan.mulai: the start check offers it for a stopped
// practicum service; stopping and restarting still need the Server right.
const AKSI_SLOT = new Set(["ap.nyala", "ap.mati", "jam.selaraskan", "diag.siap", "layanan.mulai"]);

// ===== Helpers =====

/** Checks one command and queues it: a first send, or a retry of `asalId`. */
async function antrekan(
    res: ApiResponse,
    session: SessionPayload,
    minta: { serverId?: unknown; aksi?: unknown; argumen?: unknown },
    asalId?: number,
) {
    const serverId = Number(minta.serverId);
    const aksi = minta.aksi;
    let argumen = isObj(minta.argumen) ? (minta.argumen as Record<string, string>) : {};

    if (!Number.isInteger(serverId) || serverId <= 0 || !aksiValid(aksi)) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    // Konsol PC opens only through its own approved ticket flow.
    if (aksi === "konsol.buka") {
        res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "konsol" });
        return;
    }
    if (aksi.startsWith("layanan.") && !layananValid(argumen.layanan)) {
        res.status(200).json({ ok: false, kode: "layanan_tidak_dikenal" });
        return;
    }
    if (aksi === "diag.log" && !unitDiagValid(argumen.layanan)) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    if (aksi === "diag.siap" && !modulSiapValid(argumen.modul ?? "")) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    if (aksi === "diag.journal" && !journalArgValid(argumen)) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    if (aksi === "ap.sumber") {
        if (!apSumberValid(argumen.sumber)) {
            res.status(200).json({ ok: false, kode: "format_salah" });
            return;
        }
        argumen = { sumber: argumen.sumber };
    }
    // The Updates card: services restart while it installs, so never during
    // a session, and the bundle is always the one CI published last.
    if (aksi === "pembaruan.bundel" || aksi === "pembaruan.apt") {
        if (await currentSesi()) {
            res.status(200).json({ ok: false, kode: "sesi_berjalan" });
            return;
        }
        if (aksi === "pembaruan.bundel") {
            const terbit = await bundelTerbaru();
            if (!terbit) {
                res.status(200).json({ ok: false, kode: "bundel_belum_ada" });
                return;
            }
            argumen = { sha256: terbit.sha256 };
        } else {
            argumen = {};
        }
    }

    try {
        const db = getDb();
        const [target] = await db.select({ id: server.id }).from(server).where(eq(server.id, serverId)).limit(1);
        if (!target) {
            res.status(200).json({ ok: false, kode: "server_tidak_ada" });
            return;
        }

        const [row] = await db
            .insert(perintah)
            .values({ serverId, aksi, argumen, dimintaOleh: session.nim })
            .returning({ id: perintah.id });

        if (asalId) await writeAudit(session.nim, "perintah_ulang", { asalId, perintahId: row.id });
        else
            await writeAudit(session.nim, "perintah_kirim", {
                serverId,
                aksi,
                argumen,
                perintahId: row.id,
            });
        res.status(200).json({ ok: true, id: row.id });
    } catch (err) {
        console.error("[api/action kirim] unexpected error:", err);
        res.status(200).json({
            ok: false,
            kode: pgErrorCode(err) === "23503" ? "server_tidak_ada" : "galat_server",
        });
    }
}

// ===== Handlers =====

async function handleKirim(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    return antrekan(res, session, body);
}

/**
 * "perintah_ulang": re-queues a finished command's exact aksi and
 * argumen as a brand new `menunggu` row rather than resetting the old
 * one's status -- the original stays in the log exactly as it happened,
 * and the retry gets its own id, timestamps and eventual outcome. Only
 * offered for a command that is actually done trying (gagal/kedaluwarsa);
 * retrying one still selesai or in flight makes no sense.
 */
async function handlePerintahUlang(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }

    const db = getDb();
    const [asal] = await db.select().from(perintah).where(eq(perintah.id, id)).limit(1);
    if (!asal) {
        res.status(200).json({ ok: false, kode: "tidak_ditemukan" });
        return;
    }
    if (asal.status !== "gagal" && asal.status !== "kedaluwarsa") {
        res.status(200).json({ ok: false, kode: "tidak_bisa_diulang" });
        return;
    }

    // A retry passes the checks of a first send: its right, no update during a session, the newest bundle.
    if (AKSI_FULL.has(asal.aksi) && !(await cekHak(res, session.nim, "full"))) return;
    return antrekan(res, session, asal, id);
}

/**
 * "perintah_batal": only ever cancels a command still `menunggu` --
 * one already claimed (`terkirim`) may be mid-execution on the PC right
 * now, and there is no way to interrupt a subprocess that is already
 * running there, so pretending to cancel it here would just lie about
 * what actually happens.
 */
async function handlePerintahBatal(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }

    const db = getDb();
    const result = await db
        .update(perintah)
        .set({ status: "gagal", selesaiPada: new Date(), keluaran: CATATAN_BATAL })
        .where(and(eq(perintah.id, id), eq(perintah.status, "menunggu")))
        .returning({ id: perintah.id });

    if (result.length === 0) {
        res.status(200).json({ ok: false, kode: "tidak_bisa_dibatalkan" });
        return;
    }
    await writeAudit(session.nim, "perintah_batal", { id });
    res.status(200).json({ ok: true });
}

/**
 * "perintah_hapus": "Kosongkan log" on All commands.
 * Removes the server's finished commands (one still queued or on its way to
 * the PC stays, its result has to land somewhere), after a compact copy of
 * them goes into the audit log.
 */
async function handlePerintahHapus(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const serverId = Number(jsonBody(req).serverId);
    if (!Number.isInteger(serverId) || serverId <= 0) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const db = getDb();
    const selesai = notInArray(perintah.status, ["menunggu", "terkirim"]);
    const lama = await db
        .select()
        .from(perintah)
        .where(and(eq(perintah.serverId, serverId), selesai))
        .orderBy(desc(perintah.id))
        .limit(SALINAN_MAKS);
    await writeAudit(session.nim, "perintah_hapus", {
        serverId,
        salinan: saringKeluaran(lama, true).map((p) => ({
            id: p.id,
            aksi: p.aksi,
            argumen: p.argumen,
            status: p.status,
            oleh: p.dimintaOleh,
            pada: p.dimintaPada,
            keluaran: p.keluaran?.slice(0, 200) ?? null,
        })),
    });
    const hapus = await db
        .delete(perintah)
        .where(and(eq(perintah.serverId, serverId), selesai))
        .returning({ id: perintah.id });
    res.status(200).json({ ok: true, jumlah: hapus.length });
}

/**
 * "riwayat_hapus": "Kosongkan log" on the History dialog.
 * The events come from denyut rows the charts still need, so nothing is
 * deleted: server.riwayat_sejak hides what came before, and the audit log
 * keeps the events that were showing.
 */
async function handleRiwayatHapus(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const serverId = Number(jsonBody(req).serverId);
    if (!Number.isInteger(serverId) || serverId <= 0) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const db = getDb();
    const [row] = await db.select({ sejak: server.riwayatSejak }).from(server).where(eq(server.id, serverId)).limit(1);
    if (!row) {
        res.status(200).json({ ok: false, kode: "server_tidak_ada" });
        return;
    }
    const dari = row.sejak ?? new Date(Date.now() - RENTANG_DETIK["7d"] * 1000);
    const seri = (
        await db
            .select({ pada: denyut.pada, uptimeSec: denyut.uptimeSec, layanan: denyut.layanan })
            .from(denyut)
            .where(and(eq(denyut.serverId, serverId), gte(denyut.pada, dari)))
            .orderBy(asc(denyut.pada))
    ).map((r) => ({ ...r, pada: r.pada.toISOString() }));
    await writeAudit(session.nim, "riwayat_hapus", {
        serverId,
        dari: dari.toISOString(),
        reboot: detectReboots(seri),
        gap: detectGaps(seri),
        layanan: bangunTimelineLayanan(seri).slice(-SALINAN_MAKS),
    });
    await db.update(server).set({ riwayatSejak: new Date() }).where(eq(server.id, serverId));
    res.status(200).json({ ok: true });
}

async function handler(req: ApiRequest, res: ApiResponse) {
    noStore(res);
    if (!requireMethod(req, res, "POST")) return;

    const session = requireRole(req, res, "asisten");
    if (!session) return;

    const body = jsonBody(req);
    // Konsol PC checks its own rights (the DEV badge, the Pencipta).
    if (typeof body.tipe === "string" && body.tipe.startsWith("konsol_"))
        return handleKonsolAksi(req, res, session, body.tipe);
    // Commands need the Server right, except the few an Asisten
    // needs to run their own slot (hotspot, clock, Ready check).
    // The Full view's reads and clearing a log need the full right.
    const kunci =
        body.tipe === "kirim" && AKSI_SLOT.has(String(body.aksi))
            ? "own"
            : (body.tipe === "kirim" && AKSI_FULL.has(String(body.aksi))) ||
                body.tipe === "perintah_hapus" ||
                body.tipe === "riwayat_hapus"
              ? "full"
              : "server";
    if (!(await cekHak(res, session.nim, kunci))) return;
    if (body.tipe === "kirim") return handleKirim(req, res, session);
    if (body.tipe === "perintah_ulang") return handlePerintahUlang(req, res, session);
    if (body.tipe === "perintah_batal") return handlePerintahBatal(req, res, session);
    if (body.tipe === "perintah_hapus") return handlePerintahHapus(req, res, session);
    if (body.tipe === "riwayat_hapus") return handleRiwayatHapus(req, res, session);

    res.status(200).json({ ok: false, kode: "format_salah" });
}

// A successful write tells every open page what changed (_lib/shared/broadcast.ts).
export default denganSiaran("action", handler);
