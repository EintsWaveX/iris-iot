/**
 * Feedback after a practicum: once per Praktikan per session, at any later time.
 *
 * POST /api/session/feedback { asistenNim, ratingAsisten, ... }   a Praktikan's
 * GET  /api/session/feedback?scope=mine|lab&sesiId=   an Asisten reads their own ratings, or everyone's Lab ratings. Never a NIM.
 */
// ===== Imports =====

import { and, eq, inArray } from "drizzle-orm";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { asisten, sesi, umpanBalik } from "../../../src/lib/schema.js";
import { ringkas, sejakBulanLalu, validasiUmpanBalik } from "../../../src/lib/session/feedback.js";
import { jsonBody, posInt, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { sesiPraktikan } from "./my-sessions.js";

// ===== Handlers =====

export async function handleFeedbackPost(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const s = await sesiPraktikan(session, body.sesiId);
    if (!s || s.status === "batal" || s.status === "terjadwal") {
        res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
        return;
    }
    // Feedback is about a practicum the student has finished.
    if (s.status !== "selesai") {
        res.status(200).json({ ok: false, kode: "belum_selesai" });
        return;
    }
    const db = getDb();
    // The form sends the assistant's code, never their NIM (a NIM is the
    // assistant's login name, so students are never shown one).
    if (typeof body.asistenKode === "string" && body.asistenNim === undefined) {
        const [k] = await db
            .select({ nim: asisten.nim })
            .from(asisten)
            .where(eq(asisten.kode, body.asistenKode.trim().toUpperCase()))
            .limit(1);
        body.asistenNim = k?.nim ?? "";
    }
    const v = validasiUmpanBalik(body);
    if (!v.ok) {
        if (v.kode === "butuh_alasan") {
            res.status(200).json({ ok: false, kode: v.kode, bagian: v.bagian });
            return;
        }
        return tolak(res, "format_salah");
    }
    const [ada] = await db
        .select({ nim: asisten.nim })
        .from(asisten)
        .where(eq(asisten.nim, v.nilai.asistenNim))
        .limit(1);
    if (!ada) {
        res.status(200).json({ ok: false, kode: "asisten_tidak_ada" });
        return;
    }
    const inserted = await db
        .insert(umpanBalik)
        .values({ sesiId: s.id, nim: session.nim, ...v.nilai })
        .onConflictDoNothing()
        .returning({ id: umpanBalik.id });
    if (inserted.length === 0) {
        res.status(200).json({ ok: false, kode: "sudah_dikirim" });
        return;
    }
    res.status(200).json({ ok: true });
}

export async function handleFeedbackGet(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const scope = req.query.scope === "lab" ? "lab" : "mine";
    const sesiId = req.query.sesiId === undefined ? null : posInt(req.query.sesiId);
    if (req.query.sesiId !== undefined && !sesiId) return tolak(res, "format_salah");
    // Reports › Lab Feedback: the sessions the filter bar shows.
    const sesiIds =
        typeof req.query.sesiIds === "string" ? req.query.sesiIds.split(",").filter(Boolean).map(posInt) : null;
    if (sesiIds && (sesiIds.length > 1000 || sesiIds.some((x) => !x))) return tolak(res, "format_salah");
    const db = getDb();
    const kondisi = [
        scope === "mine" ? eq(umpanBalik.asistenNim, session.nim) : undefined,
        sesiId ? eq(umpanBalik.sesiId, sesiId) : undefined,
        sesiIds ? inArray(umpanBalik.sesiId, sesiIds.length ? (sesiIds as number[]) : [0]) : undefined,
    ].filter((x): x is NonNullable<typeof x> => !!x);
    const rows = await db
        .select({
            ratingAsisten: umpanBalik.ratingAsisten,
            komentarAsisten: umpanBalik.komentarAsisten,
            chipsAsisten: umpanBalik.chipsAsisten,
            ratingLab: umpanBalik.ratingLab,
            komentarLab: umpanBalik.komentarLab,
            chipsLab: umpanBalik.chipsLab,
            pada: umpanBalik.dibuatPada,
            modul: sesi.modul,
        })
        .from(umpanBalik)
        .leftJoin(sesi, eq(sesi.id, umpanBalik.sesiId))
        .where(kondisi.length ? and(...kondisi) : undefined);
    // Never select nim; Lab scope never exposes the Asisten half.
    const milik = rows.map((r) => ({
        rating: r.ratingAsisten,
        komentar: r.komentarAsisten,
        chips: r.chipsAsisten,
        pada: r.pada,
        modul: r.modul,
    }));
    const ringkasan =
        scope === "mine"
            ? { ...ringkas(milik), sejakBulanLalu: sejakBulanLalu(milik) }
            : ringkas(
                  rows.map((r) => ({
                      rating: r.ratingLab,
                      komentar: r.komentarLab,
                      chips: r.chipsLab,
                      pada: r.pada,
                  })),
              );
    res.status(200).json({ ok: true, scope, ringkasan });
}
