/**
 * A session's incident log. System lines (start, pairing, SeeLabs account, raised hands) can't be changed.
 *
 * GET  /api/session/kejadian?sesiId=   one session's, or ?sesiIds=1,2,3 for several (oldest first)
 * POST /api/session/kejadian
 *      { aksi: "tambah", sesiId, teks, jam? }   jam "HH:MM" on the session day
 *      { aksi: "ubah", id, teks }
 *      { aksi: "hapus", id }                    the audit log keeps a copy
 *      { aksi: "pulih", sesiId, teks, pada, penulis }   Undo of a delete
 */
// ===== Imports =====

import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { kejadianAsisten } from "../../../src/lib/reports/reports.js";
import { audit, sesi, sesiKejadian } from "../../../src/lib/schema.js";
import { jsonBody, posInt, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { TIME_RE } from "../../../src/lib/guards.js";

// ===== Constants =====

const KEJADIAN_TEKS_MAKS = 1000;

/** How long Undo stays possible after a delete. */
const PULIH_MENIT = 15;

// ===== Helpers =====

/** "HH:MM" on the session's day, in WIB, as an instant. */
function jamSesi(tanggal: string, jam: string): Date {
    return new Date(`${tanggal}T${jam}:00+07:00`);
}

/**
 * Undo after deleting a note. The client sends only the deleted note's id;
 * the text, author, time and edit mark come back from the Audit copy the
 * delete wrote. Only the person who deleted it can undo, once, within
 * PULIH_MENIT minutes.
 */
async function pulihkan(body: Record<string, unknown>, res: ApiResponse, session: SessionPayload) {
    const id = posInt(body.id);
    if (!id) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const db = getDb();
    const sejak = new Date(Date.now() - PULIH_MENIT * 60_000);
    const [hapus] = await db
        .select()
        .from(audit)
        .where(
            and(
                eq(audit.aksi, "kejadian_hapus"),
                eq(audit.aktorNim, session.nim),
                gte(audit.pada, sejak),
                sql`(${audit.detail})::jsonb ->> 'id' = ${String(id)}`,
            ),
        )
        .orderBy(desc(audit.id))
        .limit(1);
    if (!hapus?.detail) {
        res.status(200).json({ ok: false, kode: "tidak_bisa_dipulihkan" });
        return;
    }
    const [sudah] = await db
        .select({ id: audit.id })
        .from(audit)
        .where(and(eq(audit.aksi, "kejadian_pulih"), sql`(${audit.detail})::jsonb ->> 'dari' = ${String(id)}`))
        .limit(1);
    if (sudah) {
        res.status(200).json({ ok: false, kode: "sudah_dipulihkan" });
        return;
    }
    const salinan = JSON.parse(hapus.detail) as {
        sesiId: number;
        teks: string;
        penulis: string;
        pada?: string;
        detail?: Record<string, unknown>;
    };
    const pada = salinan.pada ? new Date(salinan.pada) : hapus.pada;
    const [row] = await db
        .insert(sesiKejadian)
        .values({
            sesiId: salinan.sesiId,
            jenis: "catatan",
            detail: salinan.detail ?? { teks: salinan.teks },
            aktorNim: salinan.penulis,
            pada,
        })
        .returning();
    await writeAudit(session.nim, "kejadian_pulih", { sesiId: salinan.sesiId, id: row.id, dari: id });
    res.status(200).json({ ok: true, kejadian: row });
}

// ===== Handlers =====

export async function handleKejadianDaftar(req: ApiRequest, res: ApiResponse) {
    const raw =
        typeof req.query.sesiIds === "string"
            ? req.query.sesiIds.split(",")
            : req.query.sesiId != null
              ? [String(req.query.sesiId)]
              : [];
    const ids = raw.map(posInt);
    if (!ids.length || ids.length > 500 || ids.some((x) => x === null)) {
        res.status(400).json({ ok: false, kode: "format_salah" });
        return;
    }
    const rows = await getDb()
        .select()
        .from(sesiKejadian)
        .where(inArray(sesiKejadian.sesiId, ids as number[]))
        .orderBy(asc(sesiKejadian.pada), asc(sesiKejadian.id));
    res.status(200).json({ ok: true, kejadian: rows });
}

export async function handleKejadianPost(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const teks = typeof body.teks === "string" ? body.teks.trim() : "";
    const db = getDb();
    if (body.aksi === "tambah") {
        const sesiId = posInt(body.sesiId);
        const jam = typeof body.jam === "string" && TIME_RE.test(body.jam) ? body.jam : null;
        if (!sesiId || teks.length < 4 || teks.length > KEJADIAN_TEKS_MAKS) {
            res.status(200).json({ ok: false, kode: "format_salah" });
            return;
        }
        const [s] = await db
            .select({ tanggal: sesi.tanggal, status: sesi.status })
            .from(sesi)
            .where(eq(sesi.id, sesiId))
            .limit(1);
        if (!s) {
            res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
            return;
        }
        const [row] = await db
            .insert(sesiKejadian)
            .values({
                sesiId,
                jenis: "catatan",
                detail: { teks },
                aktorNim: session.nim,
                pada: jam ? jamSesi(s.tanggal, jam) : new Date(),
            })
            .returning();
        await writeAudit(session.nim, "kejadian_tambah", { sesiId, id: row.id, teks });
        res.status(200).json({ ok: true, kejadian: row });
        return;
    }
    if (body.aksi === "ubah" || body.aksi === "hapus") {
        const id = posInt(body.id);
        if (!id || (body.aksi === "ubah" && (teks.length < 4 || teks.length > KEJADIAN_TEKS_MAKS))) {
            res.status(200).json({ ok: false, kode: "format_salah" });
            return;
        }
        const [k] = await db.select().from(sesiKejadian).where(eq(sesiKejadian.id, id)).limit(1);
        if (!k) {
            res.status(200).json({ ok: false, kode: "tidak_ada" });
            return;
        }
        if (!kejadianAsisten(k)) {
            res.status(200).json({ ok: false, kode: "baris_sistem" });
            return;
        }
        const lama = (k.detail as { teks?: string }).teks ?? "";
        if (body.aksi === "hapus") {
            await db.delete(sesiKejadian).where(eq(sesiKejadian.id, id));
            // The Audit copy is also what Undo restores from: the client never
            // says who wrote the note or when.
            await writeAudit(session.nim, "kejadian_hapus", {
                sesiId: k.sesiId,
                id,
                teks: lama,
                penulis: k.aktorNim,
                pada: k.pada.toISOString(),
                detail: k.detail,
            });
            res.status(200).json({ ok: true });
            return;
        }
        const detail = {
            ...(k.detail as Record<string, unknown>),
            teks,
            diubahOleh: session.nim,
            diubahPada: new Date().toISOString(),
        };
        const [row] = await db.update(sesiKejadian).set({ detail }).where(eq(sesiKejadian.id, id)).returning();
        await writeAudit(session.nim, "kejadian_ubah", { sesiId: k.sesiId, id, dari: lama, ke: teks });
        res.status(200).json({ ok: true, kejadian: row });
        return;
    }
    if (body.aksi === "pulih") return pulihkan(body, res, session);
    res.status(200).json({ ok: false, kode: "format_salah" });
}
