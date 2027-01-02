/**
 * The boards' readings, for the live views of the module pages.
 *
 * GET  telemetry?modul=N&kelompok=M  an Asisten, or a Praktikan for their own group
 * POST telemetry { readings }        Module 1's readings, from the group PC's Web Serial link
 */
// ===== Imports =====

import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { nilaiOrNull } from "../../../src/lib/pc/telemetry.js";
import { telemetriLog } from "../../../src/lib/schema.js";
import { sesiBerjalanSemua, sesiUntukNomor } from "../../../src/lib/session/sessions.js";
import { antreSesi } from "../pc/streams.js";
import { jsonBody, type ApiRequest, type ApiResponse } from "../shared/http.js";

// ===== Constants =====

const TELEMETRI_BACA_MAKS = 60;

const MODUL1_BATCH_MAX = 50;

const MODUL1_TS_RE = /^\d{2}:\d{2}:\d{2}:\d{3}$/;

// ===== Handlers =====

/** One group's newest readings. `reading: null` means none has arrived yet, and the page shows the simulator. */
export async function handleTelemetry(req: ApiRequest, res: ApiResponse, who: SessionPayload) {
    const modul = Number(req.query.modul);
    const kelompok = Number(req.query.kelompok);

    // A Praktikan reads their own group's readings only.
    if (who.role === "praktikan" && kelompok !== who.kelompokNomor) {
        res.status(200).json({ ok: true, reading: null, readings: [] });
        return;
    }
    if (![1, 2, 3, 4].includes(modul) || !Number.isInteger(kelompok) || kelompok < 1) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }

    const db = getDb();
    // One URL per module and group, so the CDN serves every viewer of a group
    // the same response; clients merge the list by `id`.
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=2, stale-while-revalidate=4");

    // Module 1 has no PC: its rows come from the group PC's browser (see
    // handleTelemetryModul1) and carry no seq of their own, so the log id is
    // its seq. Modules 2 to 4 keep the board's own seq.
    const running = await sesiUntukNomor(kelompok);
    if (modul === 1 && (!running || running.modul !== 1)) {
        res.status(200).json({ ok: true, reading: null, readings: [] });
        return;
    }
    const rows = await db
        .select({
            id: telemetriLog.id,
            seq: telemetriLog.seq,
            tx: telemetriLog.tx,
            rx: telemetriLog.rx,
            delayMs: telemetriLog.delayMs,
            rssi: telemetriLog.rssi,
            snr: telemetriLog.snr,
            nilai: telemetriLog.nilai,
            diperbaruiPada: telemetriLog.dicatatPada,
        })
        .from(telemetriLog)
        .where(
            and(
                // During a session its rows carry its id (the indexed path); outside
                // one, a dry run's rows have none.
                running ? eq(telemetriLog.sesiId, running.id) : isNull(telemetriLog.sesiId),
                eq(telemetriLog.modul, modul),
                eq(telemetriLog.kelompokNomor, kelompok),
                // Anything older than a few heartbeats is no longer live.
                gte(telemetriLog.dicatatPada, sql`now() - interval '2 minutes'`),
            ),
        )
        .orderBy(desc(telemetriLog.id))
        .limit(TELEMETRI_BACA_MAKS);

    const readings = rows.reverse().map((r) => (modul === 1 ? { ...r, seq: r.id } : r));
    res.status(200).json({ ok: true, reading: readings.at(-1) ?? null, readings });
}

/** POST /api/session/telemetry { readings: [{ tx, rx, delayMs }] } --
 *  praktikan only. Module 1's readings, parsed from the central board's
 *  Serial output in the group PC's browser (src/lib/live/serial-module1.ts).
 *  Accepted only into the running Module 1 session the student signed in
 *  to, and always under the student's own group. */
export async function handleTelemetryModul1(req: ApiRequest, res: ApiResponse, who: SessionPayload) {
    const running = (await sesiBerjalanSemua()).find((x) => x.id === who.sesiId);
    if (!running || running.modul !== 1 || !who.kelompokNomor) {
        res.status(200).json({ ok: false, kode: "tidak_ada_sesi" });
        return;
    }
    const body = jsonBody(req);
    const readings = Array.isArray(body.readings) ? body.readings : null;
    if (!readings || readings.length === 0 || readings.length > MODUL1_BATCH_MAX) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const ts = (v: unknown) => (typeof v === "string" && MODUL1_TS_RE.test(v) ? v : null);
    const rows = [];
    for (const r of readings as Record<string, unknown>[]) {
        const delay = r?.delayMs;
        const delayMs =
            Number.isInteger(delay) && (delay as number) >= 0 && (delay as number) <= 600_000
                ? (delay as number)
                : null;
        const tx = ts(r?.tx);
        const rx = ts(r?.rx);
        if (!tx && !rx) continue;
        rows.push({
            sesiId: running.id,
            serverId: null,
            modul: 1,
            kelompokNomor: who.kelompokNomor,
            seq: 0,
            tx,
            rx,
            delayMs: rx ? delayMs : null,
            nilai: nilaiOrNull(r?.nilai),
            diukurPada: new Date(),
        });
    }
    const disimpan = rows.length
        ? await getDb().insert(telemetriLog).values(rows).returning({
              id: telemetriLog.id,
              tx: telemetriLog.tx,
              rx: telemetriLog.rx,
              delayMs: telemetriLog.delayMs,
              nilai: telemetriLog.nilai,
          })
        : [];
    res.status(200).json({ ok: true, diterima: rows.length });
    // The laptop says when its room socket is down: the room hears it here.
    if (body.siar === true && disimpan.length)
        antreSesi(res, running.id, [
            {
                j: "tel",
                g: who.kelompokNomor,
                d: disimpan.map((r) => ({ ...r, seq: r.id, rssi: null, snr: null })),
            },
        ]);
}
