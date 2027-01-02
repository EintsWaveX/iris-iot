/**
 * Who attended an event. Who counts as present is decided here, never by the page: the event must be running now, the
 * candidate must have reached its stage (standing.ts), and on an evening they must hold a slot for, it must be that
 * evening's.
 *
 * POST attend         a candidate's scan
 * GET  attendance     an event's list for the Panitia
 * POST attend-manual  the Panitia marks somebody
 */
// ===== Imports =====

import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { attendEligible, standing } from "../../../src/lib/recruitment/admission/standing.js";
import { lite } from "../../../src/lib/recruitment/banner.js";
import { bebas } from "../../../src/lib/recruitment/free-mode.js";
import {
    absensiAkhir,
    absensiBuka,
    absensiBukaJam,
    eventHadir,
    eventLive,
    eventSegera,
    tanggalWib,
} from "../../../src/lib/recruitment/gates.js";
import { qrUntuk, type QrMap } from "../../../src/lib/recruitment/outside-qr.js";
import { acceptedPeriods, CODE_LENGTH } from "../../../src/lib/recruitment/qr.js";
import type { RecEvent } from "../../../src/lib/recruitment/types.js";
import {
    praktikan,
    recAccount,
    recAttendance,
    recCandidate,
    recPair,
    recSlot,
    recSlotAssignment,
    recSlotExaminer,
    recTeam,
    recTeamMember,
    recTubesSession,
} from "../../../src/lib/schema.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { namaKandidat } from "./accounts.js";
import { kodePerNim } from "./cutting.js";
import { muatEvents, muatHasilBanyak, muatKandidat, wajibEdisi } from "./data.js";
import { bacaToken, kodeKetik, rapikanKode } from "./qr-token.js";
import { muatPelaku, wajibHak } from "./rights.js";
import { bacaSetting } from "./settings.js";

// ===== Types =====

interface Peserta {
    candidateId: number;
    nim: string;
    nama: string;
}

interface Kursi {
    slotId: number;
    eventId: number | null;
    startsAt: Date;
}

// ===== Helpers =====

/** Events a QR makes sense for: a gathering (see eventHadir) and running right now. */
export const bisaDipindai = (e: RecEvent, now: Date): boolean => eventHadir(e) && (bebas() || eventLive(e, now));

/** Whether a scan counts now: running, and for a gathering in its closing window or opened by hand. */
export const absenBuka = (e: RecEvent, now: Date, map: QrMap | undefined, menit: number): boolean =>
    eventHadir(e) && absensiBuka(e, now, qrUntuk(map, e.id).buka === true, menit);

/** Test mode is on for this event (the `uji` flag of its qr setting): the Panitia try the wall and a scan before the real window. */
export const modeUji = (map: QrMap | undefined, eventId: number): boolean => qrUntuk(map, eventId).uji === true;

/** The event runs and its attendance is open for real, whatever the test mode says. */
const sungguhBuka = (e: RecEvent, now: Date, map: QrMap | undefined, menit: number): boolean =>
    bisaDipindai(e, now) && absenBuka(e, now, map, menit);

/** An event the wall may list for an Asisten: running, or starting within the lead days (to prepare the QR). */
export const bisaDisiapkan = (e: RecEvent, now: Date): boolean => eventHadir(e) && eventSegera(e, now);

/** Whether the event is one a candidate only attends with a slot of their own. */
const butuhSlot = (e: RecEvent) => e.audience === "own" || e.audience === "offered";

/** The slots each candidate holds, by candidate id. */
async function muatKursiPeserta(db: Db, ids: number[]): Promise<Map<number, Kursi[]>> {
    const peta = new Map<number, Kursi[]>();
    if (!ids.length) return peta;
    const rows = await db
        .select({
            c: recSlotAssignment.candidateId,
            slotId: recSlot.id,
            eventId: recSlot.eventId,
            startsAt: recSlot.startsAt,
        })
        .from(recSlotAssignment)
        .innerJoin(recSlot, eq(recSlot.id, recSlotAssignment.slotId))
        .where(inArray(recSlotAssignment.candidateId, ids));
    for (const r of rows) {
        const k = { slotId: r.slotId, eventId: r.eventId, startsAt: r.startsAt };
        const ada = peta.get(r.c);
        if (ada) ada.push(k);
        else peta.set(r.c, [k]);
    }
    return peta;
}

/**
 * The Tubes work evenings: a team picks one evening (rec_tubes_session), so a member is expected, and only counts,
 * on that evening. The set is the candidate ids whose team's evening falls on `hari` (WIB).
 */
const eventKerjaTubes = (e: RecEvent): boolean => e.kind === "work" && e.stage === "tubes";

async function anggotaSesiHariIni(
    db: Db,
    edisiId: number,
    hari: string,
): Promise<{ hariIni: Set<number>; sesiKu: Map<number, Date> }> {
    const rows = await db
        .select({
            c: recTeamMember.candidateId,
            startsAt: recTubesSession.startsAt,
        })
        .from(recTeamMember)
        .innerJoin(recTeam, eq(recTeam.id, recTeamMember.teamId))
        .innerJoin(recTubesSession, eq(recTubesSession.id, recTeam.sessionId))
        .where(and(eq(recTeam.editionId, edisiId), eq(recTeamMember.status, "joined")));
    const hariIni = new Set<number>();
    const sesiKu = new Map<number, Date>();
    for (const r of rows) {
        sesiKu.set(r.c, r.startsAt);
        if (tanggalWib(r.startsAt).tanggal === hari) hariIni.add(r.c);
    }
    return { hariIni, sesiKu };
}

/** Does a candidate hold a seat in this event today? Their own evening. */
const adaKursiHariIni = (kursi: Kursi[] | undefined, e: RecEvent, hari: string): boolean =>
    (kursi ?? []).some((k) => k.eventId === e.id && tanggalWib(k.startsAt).tanggal === hari);

/** Everyone who is expected at an event, as the server counts them. */
export async function muatDiharapkan(
    db: Db,
    edisiId: number,
    e: RecEvent,
    events: RecEvent[],
    now: Date,
): Promise<Peserta[]> {
    const kand = await db
        .select({
            id: recCandidate.id,
            nim: recCandidate.nim,
            nama: namaKandidat,
            status: recCandidate.status,
            stage: recCandidate.currentStage,
        })
        .from(recCandidate)
        .leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))
        .leftJoin(praktikan, eq(praktikan.nim, recCandidate.nim))
        .where(eq(recCandidate.editionId, edisiId))
        .orderBy(asc(recCandidate.nim));
    const ids = kand.map((k) => k.id);
    const hasil = await muatHasilBanyak(db, ids);
    const kursi = butuhSlot(e) ? await muatKursiPeserta(db, ids) : new Map<number, Kursi[]>();
    const hari = tanggalWib(now).tanggal;
    const tubes = eventKerjaTubes(e) ? await anggotaSesiHariIni(db, edisiId, hari) : null;
    return kand
        .filter((k) => {
            const st = standing({ status: k.status, currentStage: k.stage }, hasil.get(k.id) ?? [], events, now);
            if (!attendEligible(st, e.stage)) return false;
            if (tubes) return tubes.hariIni.has(k.id);
            return !butuhSlot(e) || adaKursiHariIni(kursi.get(k.id), e, hari);
        })
        .map((k) => ({ candidateId: k.id, nim: k.nim, nama: k.nama ?? "" }));
}

/** Who is present at an event. Test scans only count while the test mode is on, so they never leak into the real number. */
export async function hitungHadir(db: Db, eventId: number, denganUji = false): Promise<number> {
    const rows = await db
        .select({ id: recAttendance.id })
        .from(recAttendance)
        .where(
            denganUji
                ? eq(recAttendance.eventId, eventId)
                : and(eq(recAttendance.eventId, eventId), ne(recAttendance.via, "uji")),
        );
    return rows.length;
}

/** How many test scans an event holds (what Reset Data Uji removes). */
export async function hitungUji(db: Db, eventId: number): Promise<number> {
    const rows = await db
        .select({ id: recAttendance.id })
        .from(recAttendance)
        .where(and(eq(recAttendance.eventId, eventId), eq(recAttendance.via, "uji")));
    return rows.length;
}

/**
 * Whether this Asisten examines (any role) a slot of the event that this very candidate
 * sits in. An examiner's reach stops at their own room.
 */
async function penguji(db: Db, edisiId: number, nim: string, eventId: number, candidateId: number) {
    const [r] = await db
        .select({ slotId: recSlotExaminer.slotId })
        .from(recSlotExaminer)
        .innerJoin(recSlot, eq(recSlot.id, recSlotExaminer.slotId))
        .innerJoin(recSlotAssignment, eq(recSlotAssignment.slotId, recSlot.id))
        .where(
            and(
                eq(recSlotExaminer.asistenNim, nim),
                eq(recSlot.eventId, eventId),
                eq(recSlot.editionId, edisiId),
                eq(recSlotAssignment.candidateId, candidateId),
            ),
        )
        .limit(1);
    if (r) return true;
    const sebaris = alias(recSlotAssignment, "sebaris");
    const [q] = await db
        .select({ slotId: recPair.slotId })
        .from(recPair)
        .innerJoin(recSlot, eq(recSlot.id, recPair.slotId))
        // A pair whose own CaAs moved away gives no right over who sits there now.
        .innerJoin(sebaris, and(eq(sebaris.slotId, recPair.slotId), eq(sebaris.candidateId, recPair.candidateId)))
        .innerJoin(recSlotAssignment, eq(recSlotAssignment.slotId, recSlot.id))
        .where(
            and(
                eq(recPair.asistenNim, nim),
                eq(recSlot.eventId, eventId),
                eq(recSlot.editionId, edisiId),
                eq(recSlotAssignment.candidateId, candidateId),
            ),
        )
        .limit(1);
    return !!q;
}

// ===== Handlers =====

/** POST attend { token | code }: a candidate's scan. */
export async function handleHadir(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const k = await muatKandidat(db, edisi.id, s.nim);
    if (!k) return void tolak(res, "tidak_ditemukan", 404);
    const now = new Date();
    const events = await muatEvents(db, edisi.id);
    const periode = acceptedPeriods(now.getTime());
    const qrMap = await bacaSetting(db, "qr");
    const { menit } = await bacaSetting(db, "kehadiran");

    let e: RecEvent | undefined;
    if (b.token !== undefined) {
        const t = bacaToken(b.token);
        if (!t) return void tolak(res, "qr_berganti", 400);
        e = events.find((v) => v.id === t.eventId);
        if (!periode.includes(t.period)) {
            // That scan counted and only its answer was lost: trying again says so, and writes nothing.
            const [ada] = await db
                .select({ id: recAttendance.id })
                .from(recAttendance)
                .where(
                    and(
                        eq(recAttendance.candidateId, k.id),
                        eq(recAttendance.eventId, t.eventId),
                        eq(recAttendance.via, "qr"),
                    ),
                )
                .limit(1);
            if (!ada || !e) return void tolak(res, "qr_berganti", 409);
            return void res.status(200).json({ ok: true, sudah: true, event: lite(e) });
        }
    } else {
        const kode = rapikanKode(b.code);
        if (kode.length !== CODE_LENGTH) return void tolak(res, "data_salah", 400, { field: "code" });
        // A typed code finds its event among those running, or in test mode (which counts as running)
        e = events.find(
            (v) =>
                (bisaDipindai(v, now) || (eventHadir(v) && modeUji(qrMap, v.id))) &&
                periode.some((p) => kodeKetik(v.id, p) === kode),
        );
        if (!e) return void tolak(res, "qr_berganti", 409);
    }
    if (!e || e.internal) return void tolak(res, "tidak_ditemukan", 404);
    const uji = eventHadir(e) && modeUji(qrMap, e.id);
    if (!uji && !bisaDipindai(e, now)) return void tolak(res, "jendela_tutup", 409);
    // A gathering takes attendance at its end, so a scan before then is turned away.
    if (!uji && !absenBuka(e, now, qrMap, menit))
        return void tolak(res, "absensi_belum", 409, { opensAt: absensiBukaJam(e, menit) });
    // A scan is a real one whenever the real window is open, even with test mode still on; otherwise it is a test.
    const via = sungguhBuka(e, now, qrMap, menit) ? "qr" : "uji";

    const hasil = await muatHasilBanyak(db, [k.id]);
    const st = standing(k, hasil.get(k.id) ?? [], events, now);
    if (!attendEligible(st, e.stage)) return void tolak(res, "bukan_tahapmu", 403);
    if (bebas()) {
        // Free mode (Mode Latihan): any evening, with or without the seat or the Tubes session.
    } else if (eventKerjaTubes(e)) {
        // Only on the evening the team picked.
        const t = await anggotaSesiHariIni(db, edisi.id, tanggalWib(now).tanggal);
        if (!t.hariIni.has(k.id))
            return void tolak(res, "bukan_jadwalmu", 403, {
                mine: t.sesiKu.get(k.id)?.toISOString() ?? null,
            });
    } else if (butuhSlot(e)) {
        const kursi = (await muatKursiPeserta(db, [k.id])).get(k.id);
        if (!adaKursiHariIni(kursi, e, tanggalWib(now).tanggal)) {
            const sendiri = (kursi ?? []).find((v) => v.eventId === e!.id);
            return void tolak(res, "bukan_jadwalmu", 403, {
                mine: sendiri ? sendiri.startsAt.toISOString() : null,
            });
        }
    }
    const [lama] = await db
        .select({ id: recAttendance.id, via: recAttendance.via })
        .from(recAttendance)
        .where(and(eq(recAttendance.candidateId, k.id), eq(recAttendance.eventId, e.id)))
        .limit(1);
    // A leftover test scan must never stand in for the real one: the real window is open, so the test row goes.
    const basi = lama !== undefined && lama.via === "uji" && via === "qr";
    if (basi) await db.delete(recAttendance).where(eq(recAttendance.id, lama.id));
    const ada = basi ? undefined : lama;
    if (!ada)
        await db
            .insert(recAttendance)
            .values({ candidateId: k.id, eventId: e.id, at: now, via, by: null })
            .onConflictDoNothing();
    res.status(200).json({ ok: true, sudah: !!ada, event: lite(e) });
}

/** GET attendance?event=: the Kehadiran drawer's list. */
export async function handleKehadiran(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const id = Number(req.query.event);
    if (!Number.isInteger(id) || id <= 0) return void tolak(res, "data_salah", 400, { field: "event" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "attendance")) return;
    const now = new Date();
    const events = await muatEvents(db, edisi.id);
    const e = events.find((v) => v.id === id);
    if (!e) return void tolak(res, "tidak_ditemukan", 404);
    const diharapkan = await muatDiharapkan(db, edisi.id, e, events, now);
    const qrMap = await bacaSetting(db, "qr");
    const { menit } = await bacaSetting(db, "kehadiran");
    const uji = eventHadir(e) && modeUji(qrMap, e.id);
    const hadir = (await db.select().from(recAttendance).where(eq(recAttendance.eventId, e.id))).filter(
        // Test scans show here only while the test mode is on
        (h) => uji || h.via !== "uji",
    );
    const peta = new Map(hadir.map((h) => [h.candidateId, h]));
    const dikenal = new Set(diharapkan.map((d) => d.candidateId));
    // Someone present who is no longer expected (marked by hand) still shows.
    const lainnya = hadir.filter((h) => !dikenal.has(h.candidateId));
    const tambahan = lainnya.length
        ? await db
              .select({ id: recCandidate.id, nim: recCandidate.nim, nama: namaKandidat })
              .from(recCandidate)
              .leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))
              .leftJoin(praktikan, eq(praktikan.nim, recCandidate.nim))
              .where(
                  inArray(
                      recCandidate.id,
                      lainnya.map((h) => h.candidateId),
                  ),
              )
        : [];
    const semua = [...diharapkan, ...tambahan.map((t) => ({ candidateId: t.id, nim: t.nim, nama: t.nama ?? "" }))];
    const kode = await kodePerNim(
        db,
        hadir.map((h) => h.by ?? ""),
    );
    res.status(200).json({
        ok: true,
        event: lite(e),
        live: uji || bisaDipindai(e, now),
        opensAt: absensiAkhir(e) ? absensiBukaJam(e, menit) : null,
        rows: semua.map((d) => {
            const h = peta.get(d.candidateId);
            return {
                id: d.candidateId,
                nim: d.nim,
                nama: d.nama,
                present: !!h,
                via: h?.via ?? null,
                reason: h?.reason ?? null,
                by: kode.get(h?.by ?? "") ?? null,
                at: h ? h.at.toISOString() : null,
            };
        }),
    });
}

/** POST attend-manual { id, event, reason?, undo? }: Admin or the room's examiner marks someone, or takes a manual mark back. */
export async function handleHadirManual(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const id = Number(b.id);
    const eventId = Number(b.event);
    if (!Number.isInteger(id) || id <= 0) return void tolak(res, "data_salah", 400, { field: "id" });
    if (!Number.isInteger(eventId) || eventId <= 0) return void tolak(res, "data_salah", 400, { field: "event" });
    let alasan: string | null = null;
    if (b.reason !== undefined && b.reason !== null) {
        if (typeof b.reason !== "string" || b.reason.trim().length > 60)
            return void tolak(res, "data_salah", 400, { field: "reason" });
        alasan = b.reason.trim() || null;
    }
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    // Attendance keepers always may. So may an Asisten who examines a slot of this very event:
    // when a QR will not scan on exam night, the room's own staff signs the candidate in.
    // The examiner's reach is their own room's candidates, and only the marks they made.
    // Whoever holds rollback (Ketua, Akademik, Admin) may also take back any mark, a scan too, with force.
    const kendali = b.undo === true && b.force === true && p?.hak.cuttingLock === true;
    const hanyaPenguji = !p?.hak.attendance && !kendali;
    if (hanyaPenguji && !(p && (await penguji(db, edisi.id, s.nim, eventId, id))))
        return void res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "attendance" });
    const now = new Date();
    const events = await muatEvents(db, edisi.id);
    const e = events.find((v) => v.id === eventId);
    if (!e) return void tolak(res, "tidak_ditemukan", 404);
    const [k] = await db
        .select({ id: recCandidate.id, nim: recCandidate.nim })
        .from(recCandidate)
        .where(and(eq(recCandidate.id, id), eq(recCandidate.editionId, edisi.id)))
        .limit(1);
    if (!k) return void tolak(res, "tidak_ditemukan", 404);
    const [ada] = await db
        .select()
        .from(recAttendance)
        .where(and(eq(recAttendance.candidateId, k.id), eq(recAttendance.eventId, e.id)))
        .limit(1);

    if (b.undo === true) {
        if (!ada) return void tolak(res, "tidak_ditemukan", 404);
        // A scan is the candidate's own word; only a hand mark can be taken back, unless a rollback holder forces it.
        if (ada.via !== "manual" && !kendali) return void tolak(res, "tidak_bisa_batal", 409);
        if (hanyaPenguji && ada.by !== s.nim)
            return void res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "attendance" });
        await db.delete(recAttendance).where(and(eq(recAttendance.candidateId, k.id), eq(recAttendance.eventId, e.id)));
        await writeAudit(s.nim, "rec_hadir_batal", {
            id: k.id,
            event: e.id,
            ...(ada.via !== "manual" ? { via: ada.via, forced: true } : {}),
        });
        return void res.status(200).json({ ok: true, present: false });
    }
    // Marking someone before the event began makes no sense.
    if (e.startsOn > tanggalWib(now).tanggal && !bebas()) return void tolak(res, "jendela_tutup", 409);
    if (!ada) {
        await db
            .insert(recAttendance)
            .values({
                candidateId: k.id,
                eventId: e.id,
                at: now,
                via: "manual",
                by: s.nim,
                reason: alasan,
            })
            .onConflictDoNothing();
        await writeAudit(s.nim, "rec_hadir_manual", { id: k.id, event: e.id, reason: alasan });
    }
    res.status(200).json({ ok: true, present: true, sudah: !!ada });
}
