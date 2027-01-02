/**
 * GET /api/session/laporan: one session's progress per group, attendance and who is stuck.
 * The running session, or any by ?sesiId=.
 */
// ===== Imports =====

import { and, asc, eq, gte, isNull, like, or } from "drizzle-orm";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { durasiSesi } from "../../../src/lib/schedule/timetable.js";
import {
    anggota,
    jawaban,
    kelompok,
    percobaanMasuk,
    sesi,
    sesiAnggota,
    sesiKejadian,
    sesiKelompok,
} from "../../../src/lib/schema.js";
import { dalamRentang } from "../../../src/lib/session/parallel.js";
import { currentSesi } from "../../../src/lib/session/sessions.js";
import { jumlahCelahModul, kodeModul } from "../module/active-code.js";
import { muatPengaturanJendela } from "../schedule/week.js";
import { klpGrup, klpPerNim } from "../seelabs/export.js";
import { pemilikKelompok } from "../session/assignment.js";
import { hakKendaliSesi } from "../session/control-rights.js";
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { ringkasTelemetriSesi, TELEMETRI_KOSONG } from "./report-telemetry.js";

// ===== Types =====

interface Anggota {
    kelompokId: number;
    nim: string;
    nama: string;
}

// ===== Helpers =====

export function rosterLaporan<G extends { id: number; nomor: number; aktif: boolean }>(
    semua: G[],
    live: Anggota[],
    snap: { nomor: number; nim: string; nama: string }[],
    s: { status: string; kelompokDari: number; jumlahKelompok: number },
): { groups: G[]; members: Anggota[] } {
    const milik = semua.filter((g) => dalamRentang(g.nomor, s));
    if (s.status === "berjalan" || !snap.length) return { groups: milik.filter((g) => g.aktif), members: live };
    const idOf = new Map(milik.map((g) => [g.nomor, g.id]));
    return {
        groups: milik.filter((g) => snap.some((x) => x.nomor === g.nomor)),
        members: snap.flatMap((x) =>
            idOf.has(x.nomor) ? [{ kelompokId: idOf.get(x.nomor)!, nim: x.nim, nama: x.nama }] : [],
        ),
    };
}

/** How an ended session ended, from its events, oldest first. Only Akhiri leaves a name; null when another start replaced it. */
export function akhirSesi(
    events: { jenis: string; aktorNim: string }[],
    s: { status: string; durasiDetik: number | null; durasiMenit: number },
): { cara: "asisten"; nim: string } | { cara: "waktu" } | null {
    if (s.status !== "selesai") return null;
    const last = events.filter((e) => e.jenis === "akhiri" || e.jenis === "lanjutkan").at(-1);
    if (last?.jenis === "akhiri") return { cara: "asisten", nim: last.aktorNim };
    return (s.durasiDetik ?? 0) >= durasiSesi(s) * 60 ? { cara: "waktu" } : null;
}

// ===== Handlers =====

/** Only answers and sign-ins of the session itself count, not what the same groups practised at home earlier. */
export async function handleLaporan(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const sesiIdParam = req.query.sesiId;
    const db = getDb();

    let running: NonNullable<Awaited<ReturnType<typeof currentSesi>>>;
    if (sesiIdParam != null) {
        const sesiId = Number(sesiIdParam);
        if (!Number.isInteger(sesiId) || sesiId <= 0) {
            res.status(200).json({ ok: false, kode: "format_salah" });
            return;
        }
        const [row] = await db.select().from(sesi).where(eq(sesi.id, sesiId)).limit(1);
        if (!row) {
            res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
            return;
        }
        running = row;
    } else {
        const found = await currentSesi();
        if (!found) {
            res.status(200).json({ ok: true, sesi: null, kelompok: [], stuck: [] });
            return;
        }
        running = found;
    }

    const prefix = `m${running.modul}.`;
    const startedAt = running.mulaiPada ?? running.dibuatPada;
    // Every read below depends only on the session, so they go out together
    // (the console polls this every 6 s; seven round trips in a row made its
    // first paint wait on the slowest chain, not the slowest query).
    const berakhir = running.status !== "berjalan";
    const [semuaGrup, live, overrides, jawabanRows, masukRows, telemetriGrup, limits, pemilikMap, snap, kejadian, hak] =
        await Promise.all([
            db.select().from(kelompok),
            db.select({ kelompokId: anggota.kelompokId, nim: anggota.nim, nama: anggota.nama }).from(anggota),
            db.select().from(sesiKelompok).where(eq(sesiKelompok.sesiId, running.id)),
            db
                .select({
                    kelompokId: jawaban.kelompokId,
                    soalKode: jawaban.soalKode,
                    benar: jawaban.benar,
                    percobaan: jawaban.percobaan,
                    diubahPada: jawaban.diubahPada,
                })
                .from(jawaban)
                .where(and(eq(jawaban.sesiId, running.id), like(jawaban.soalKode, `${prefix}%`))),
            // Old rows carry no session, so those count by the time they were written.
            db
                .select({ nim: percobaanMasuk.nim })
                .from(percobaanMasuk)
                .where(
                    and(
                        eq(percobaanMasuk.jenis, "praktikan"),
                        eq(percobaanMasuk.berhasil, true),
                        or(
                            eq(percobaanMasuk.sesiId, running.id),
                            and(isNull(percobaanMasuk.sesiId), gte(percobaanMasuk.pada, startedAt)),
                        ),
                    ),
                ),
            // Per-group telemetry count and delays for the report. Module 1
            // rows come from the group PC (Web Serial), 2 to 4 from the PC. Worked out in Postgres, one row per
            // group (api/_lib/reports/report-telemetry.ts), not read row by row: this report is polled every few seconds.
            ringkasTelemetriSesi(db, running.id),
            muatPengaturanJendela(db),
            // Group owners, so the board needs one poll only.
            pemilikKelompok(db, running.id),
            // An ended session: its own students, who ended it, and whether this Asisten may resume it.
            berakhir
                ? db
                      .select({
                          nomor: sesiAnggota.kelompokNomor,
                          nim: sesiAnggota.nim,
                          nama: sesiAnggota.nama,
                      })
                      .from(sesiAnggota)
                      .where(eq(sesiAnggota.sesiId, running.id))
                : [],
            berakhir
                ? db
                      .select({ jenis: sesiKejadian.jenis, aktorNim: sesiKejadian.aktorNim })
                      .from(sesiKejadian)
                      .where(eq(sesiKejadian.sesiId, running.id))
                      .orderBy(asc(sesiKejadian.id))
                : [],
            berakhir ? hakKendaliSesi(session.nim, running.id) : null,
        ]);
    const { groups, members } = rosterLaporan(semuaGrup, live, snap, running);
    const overrideByKelompokId = new Map(overrides.map((o) => [o.kelompokId, o]));
    const hadirNims = new Set(masukRows.map((r) => r.nim));
    const total = jumlahCelahModul(await kodeModul(running.modul));
    // The KLP badge (Spec 3, src/lib/session/parallel.ts).
    const klpNim = await klpPerNim(
        db,
        semesterDariTanggal(running.tanggal),
        members.map((m) => m.nim),
    );
    const daftarKelompok = groups
        .sort((a, b) => a.nomor - b.nomor)
        .map((g) => {
            const override = overrideByKelompokId.get(g.id);
            const anggotaKelompok = members.filter((m) => m.kelompokId === g.id);
            const jawabanKelompok = jawabanRows.filter((r) => r.kelompokId === g.id);
            const benar = jawabanKelompok.filter((r) => r.benar).length;
            const hadir = anggotaKelompok.filter((m) => hadirNims.has(m.nim)).length;
            return {
                id: g.id,
                nomor: g.nomor,
                nama: g.nama,
                sesiAktif: override?.aktif ?? true,
                catatan: override?.catatan ?? null,
                peran: override?.peran ?? null,
                anggotaTotal: anggotaKelompok.length,
                klp: klpGrup(
                    anggotaKelompok.map((m) => m.nim),
                    klpNim,
                ),
                hadir,
                benar,
                total,
                // Member names for the Kelompok tab's tiles -- this route is
                // asisten-only already (handleCurrent's own roster carries the same
                // NIMs), so adding names here breaks no new ground privacy-wise.
                anggota: anggotaKelompok.map((m) => ({
                    nim: m.nim,
                    nama: m.nama,
                    hadir: hadirNims.has(m.nim),
                })),
                // Per-blank attempts for the session report -- the live
                // console only ever needed the aggregate `benar` count above, but a
                // report needs to show which specific blanks a group struggled with.
                blankRinci: jawabanKelompok.map((r) => ({
                    soalKode: r.soalKode,
                    benar: r.benar,
                    percobaan: r.percobaan,
                    diubahPada: r.diubahPada,
                })),
                // Telemetri_log summary for this session's report. delayMs is
                // only ever populated for Module 4 (see telemetriLog's own schema
                // comment) -- min/median/max come back null for Modules 2-3, which
                // the report renders as "from your serial output", same wording the
                // live Ladder/GroupLive views already use for the same gap.
                telemetri: { ...(telemetriGrup.get(g.nomor) ?? TELEMETRI_KOSONG), silence: limits.silence },
            };
        });

    const kelompokNomorById = new Map(groups.map((g) => [g.id, g.nomor]));
    const stuck = jawabanRows
        .filter((r) => !r.benar && r.percobaan > 0)
        .map((r) => ({
            kelompokId: r.kelompokId,
            nomor: kelompokNomorById.get(r.kelompokId) ?? null,
            soalKode: r.soalKode,
            percobaan: r.percobaan,
        }))
        .sort((a, b) => b.percobaan - a.percobaan);

    // A "berjalan" session has no durasiDetik yet (only set on end/cancel), so
    // the report computes it live; any other status without one (batal, most
    // often) genuinely has no meaningful duration rather than "how long ago it
    // was cancelled", so it reports 0 instead of a nonsensical elapsed time.
    const durasiDetik =
        running.durasiDetik ??
        (running.status === "berjalan" ? Math.round((Date.now() - startedAt.getTime()) / 1000) : 0);

    const pemilik = Object.fromEntries(pemilikMap);

    res.status(200).json({
        ok: true,
        sesi: {
            id: running.id,
            modul: running.modul,
            tanggal: running.tanggal,
            mulai: running.mulai,
            status: running.status,
            kelas: running.kelas,
            // Enough to reopen an ended session's wrap up.
            mulaiPada: running.mulaiPada ? running.mulaiPada.toISOString() : null,
            selesaiPada: running.selesaiPada ? running.selesaiPada.toISOString() : null,
            slot: running.slot,
            jenis: running.jenis,
            butuhAp: running.butuhAp,
            durasiMenit: running.durasiMenit,
            jumlahKelompok: running.jumlahKelompok,
            durasiDetik,
            // The hand-over's kit count (Siapkan Sesi Berikutnya).
            kit: running.kit ?? null,
            kelompokDari: running.kelompokDari,
            ...(berakhir ? { akhir: akhirSesi(kejadian, running), kendali: hak === "ok" } : {}),
        },
        kelompok: daftarKelompok,
        stuck,
        pemilik,
    });
}
