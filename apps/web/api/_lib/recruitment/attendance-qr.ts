/**
 * The projector at /recruitment/qr: a token that changes every 20 seconds, and who scanned it last. A second scan by the same
 * candidate lands on the one attendance row (unique per candidate and event) and answers "sudah".
 *
 * GET  qr-events      the events that can be shown
 * GET  qr-token       the current token and its typed code
 * GET  qr-recent      the newest scans, also from an outside sheet
 * POST qr-test-reset  deletes an event's test scans
 */
// ===== Imports =====

import { and, eq } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { lite } from "../../../src/lib/recruitment/banner.js";
import { absensiAkhir, absensiBukaJam, eventHadir } from "../../../src/lib/recruitment/gates.js";
import {
    bacaSheet,
    parseCsv,
    qrUntuk,
    scanTerbaru,
    sheetCsvUrl,
    type ScanBaru,
} from "../../../src/lib/recruitment/outside-qr.js";
import { periodAt, periodEnd } from "../../../src/lib/recruitment/qr.js";
import { recAttendance, recSlot, recSlotExaminer } from "../../../src/lib/schema.js";
import { siarkan } from "../shared/broadcast.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import {
    absenBuka,
    bisaDipindai,
    bisaDisiapkan,
    hitungHadir,
    hitungUji,
    modeUji,
    muatDiharapkan,
} from "./attendance.js";
import { muatEvents, wajibEdisi } from "./data.js";
import { buatToken, kodeKetik } from "./qr-token.js";
import { muatPelaku, wajibHak } from "./rights.js";
import { bacaSetting } from "./settings.js";
import { buatPantau } from "./sheet-watch.js";

// ===== Constants =====

const SHEET_TTL_MS = 5_000;

const sheetCache = new Map<string, { at: number; scans: ScanBaru[] }>();

/**
 * While a QR wall or a Kehadiran drawer is looking at a responses sheet, the server reads it every few seconds
 * itself and tells every page (`recqr`) the moment a new scan shows up (api/_lib/recruitment/sheet-watch.ts). Off until the
 * server turns it on (`pantauScan.aktif = true`).
 */
export const pantauScan = buatPantau<ScanBaru[]>({
    baca: async (link) => {
        const sh = bacaSheet(link);
        if (sh) sheetCache.delete(sheetCsvUrl(sh));
        return bacaScanSheet(link);
    },
    kabari: () => siarkan(["recqr"]),
});

// ===== Helpers =====

/**
 * The events whose QR screen this Asisten may open without holding the attendance right:
 * the shifts where they are the outside PJ. Their reach stops at their own shifts.
 */
export async function acaraPjLuar(db: Db, edisiId: number, nim: string): Promise<Set<number>> {
    const rows = await db
        .select({ eventId: recSlot.eventId })
        .from(recSlotExaminer)
        .innerJoin(recSlot, eq(recSlot.id, recSlotExaminer.slotId))
        .where(
            and(
                eq(recSlotExaminer.asistenNim, nim),
                eq(recSlotExaminer.role, "pj_luar"),
                eq(recSlot.editionId, edisiId),
            ),
        );
    return new Set(rows.flatMap((r) => (r.eventId === null ? [] : [r.eventId])));
}

/** The newest rows of a responses sheet, read from Google's CSV export; cached for a few seconds. */
async function bacaScanSheet(link: string): Promise<ScanBaru[] | null> {
    const sh = bacaSheet(link);
    if (!sh) return null;
    const url = sheetCsvUrl(sh);
    const hit = sheetCache.get(url);
    if (hit && Date.now() - hit.at < SHEET_TTL_MS) return hit.scans;
    try {
        const r = await fetch(url, { signal: AbortSignal.timeout(6000), redirect: "follow" });
        const ct = r.headers.get("content-type") ?? "";
        // A sheet that is not shared by link answers with a sign-in page, not a CSV.
        if (!r.ok || !ct.includes("csv")) return null;
        const text = (await r.text()).slice(0, 2_000_000);
        const scans = scanTerbaru(parseCsv(text));
        sheetCache.set(url, { at: Date.now(), scans });
        return scans;
    } catch {
        return null;
    }
}

// ===== Handlers =====

/** GET qr-events: what the projector may show right now, with the counts. */
export async function handleQrAcara(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    // The attendance keepers see every live event; an outside PJ sees only their own shifts' events.
    const sendiri = p && !p.hak.attendance ? await acaraPjLuar(db, edisi.id, s.nim) : null;
    if (!sendiri) {
        if (!wajibHak(res, p, "attendance")) return;
    } else if (sendiri.size === 0) {
        return void res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "attendance" });
    }
    const now = new Date();
    const events = await muatEvents(db, edisi.id);
    const qrMap = await bacaSetting(db, "qr");
    const { menit } = await bacaSetting(db, "kehadiran");
    // An event in test mode is listed wherever it is on the calendar, so the Panitia can find it to turn the mode off.
    const hidup = events.filter(
        (e) => (bisaDisiapkan(e, now) || (eventHadir(e) && modeUji(qrMap, e.id))) && (!sendiri || sendiri.has(e.id)),
    );
    const daftar = [];
    for (const e of hidup) {
        const q = qrUntuk(qrMap, e.id);
        const uji = q.uji === true;
        // Test mode makes the event behave as running and open; the real rules are untouched underneath
        const live = uji || bisaDipindai(e, now);
        daftar.push({
            ...lite(e),
            qr: { mode: q.mode, link: q.mode === "luar" ? q.link : "", sheet: q.sheet },
            // Attendance counts only inside its window: for a gathering its closing minutes (or opened by hand)
            open: uji || absenBuka(e, now, qrMap, menit),
            opensAt: absensiAkhir(e) ? absensiBukaJam(e, menit) : null,
            manual: q.buka === true,
            test: uji,
            testCount: await hitungUji(db, e.id),
            stage: e.stage,
            live,
            // Counts only mean something while it runs; an event still to come is just to prepare
            here: live ? await hitungHadir(db, e.id, uji) : 0,
            expected: live ? (await muatDiharapkan(db, edisi.id, e, events, now)).length : 0,
        });
    }
    // Running first, then the soonest to start
    daftar.sort((a, b) => Number(b.live) - Number(a.live) || a.startsOn.localeCompare(b.startsOn));
    res.status(200).json({ ok: true, events: daftar, now: now.toISOString() });
}

/** GET qr-token?event=: the token and the code for the current period. */
export async function handleQrToken(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const id = Number(req.query.event);
    if (!Number.isInteger(id) || id <= 0) return void tolak(res, "data_salah", 400, { field: "event" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (p && !p.hak.attendance) {
        // Not an attendance keeper: only the outside PJ of a shift of this very event may.
        if (!(await acaraPjLuar(db, edisi.id, s.nim)).has(id))
            return void res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "attendance" });
    } else if (!wajibHak(res, p, "attendance")) return;
    const now = new Date();
    const events = await muatEvents(db, edisi.id);
    const e = events.find((v) => v.id === id);
    if (!e) return void tolak(res, "tidak_ditemukan", 404);
    const qrMap = await bacaSetting(db, "qr");
    const { menit } = await bacaSetting(db, "kehadiran");
    // Test mode: the Panitia try the wall before the real window, so the two window checks are skipped
    const uji = eventHadir(e) && modeUji(qrMap, e.id);
    if (!uji && !bisaDipindai(e, now)) return void tolak(res, "jendela_tutup", 409);
    // A gathering takes attendance at its end: no code before then (the wall shows when it opens).
    if (!uji && !absenBuka(e, now, qrMap, menit))
        return void tolak(res, "absensi_belum", 409, { opensAt: absensiBukaJam(e, menit) });
    // An event that shows a QR made from a pasted link has no IRIS token to hand out.
    if (qrUntuk(qrMap, e.id).mode === "luar") return void tolak(res, "qr_luar", 409);
    const period = periodAt(now.getTime());
    res.status(200).json({
        ok: true,
        token: buatToken(e.id, period),
        code: kodeKetik(e.id, period),
        period,
        until: new Date(periodEnd(period)).toISOString(),
        now: now.toISOString(),
        event: lite(e),
        here: await hitungHadir(db, e.id, uji),
        expected: (await muatDiharapkan(db, edisi.id, e, events, now)).length,
    });
}

/** GET qr-recent?event=: the last four who scanned, read from the event's responses sheet. */
export async function handleQrTerbaru(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const id = Number(req.query.event);
    if (!Number.isInteger(id) || id <= 0) return void tolak(res, "data_salah", 400, { field: "event" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (p && !p.hak.attendance) {
        if (!(await acaraPjLuar(db, edisi.id, s.nim)).has(id))
            return void res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "attendance" });
    } else if (!wajibHak(res, p, "attendance")) return;
    const q = qrUntuk(await bacaSetting(db, "qr"), id);
    if (q.mode !== "luar" || !q.sheet) return void tolak(res, "tidak_ditemukan", 404);
    const scans = await bacaScanSheet(q.sheet);
    if (!scans) return void tolak(res, "sheet_tertutup", 502);
    pantauScan.diminta(q.sheet, scans);
    res.status(200).json({ ok: true, scans, now: new Date().toISOString() });
}

/**
 * POST qr-test-reset { event }: removes the test scans (via "uji") of one event, and nothing else. The attendance
 * keepers press it between test rounds and before the real attendance, so the real count starts clean. Real and
 * hand-marked attendance rows are never touched.
 */
export async function handleQrUjiReset(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const id = Number(jsonBody(req).event);
    if (!Number.isInteger(id) || id <= 0) return void tolak(res, "data_salah", 400, { field: "event" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "attendance")) return;
    const events = await muatEvents(db, edisi.id);
    if (!events.some((v) => v.id === id)) return void tolak(res, "tidak_ditemukan", 404);
    const dihapus = await db
        .delete(recAttendance)
        .where(and(eq(recAttendance.eventId, id), eq(recAttendance.via, "uji")))
        .returning({ id: recAttendance.id });
    await writeAudit(s.nim, "rec_hadir_uji_reset", { event: id, removed: dihapus.length });
    res.status(200).json({ ok: true, removed: dihapus.length });
}
