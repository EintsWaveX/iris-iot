/**
 * Pilih Jadwal: a stage's slots, and a candidate picking their own while the pick window is open. The rules are in
 * src/lib/recruitment/slots.ts; this file reads the rows, calls them, and does the one thing a pure function cannot: count the
 * seats of a slot inside a transaction that holds the slot's row lock, so two candidates racing for the last seat cannot
 * both win.
 *
 * A candidate only ever receives seat counts, never another candidate's name or number.
 *
 * GET  slots      the stage's slots; the Panitia also gets the people
 * POST slot-pick
 */
// ===== Imports =====

import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { pickEligible, reached, standing } from "../../../src/lib/recruitment/admission/standing.js";
import { bebas } from "../../../src/lib/recruitment/free-mode.js";
import {
    bisaDipilih,
    canChange,
    changeCutoff,
    judgePick,
    pickEvent,
    pickOpen,
    pickWindow,
    slotSusulan,
    type SlotInfo,
} from "../../../src/lib/recruitment/slots.js";
import {
    STAGES,
    type BoardRequest,
    type CandidateSlotsStage,
    type PickWindowInfo,
    type RecEvent,
    type SlotSeat,
    type SlotVia,
    type StageKey,
} from "../../../src/lib/recruitment/types.js";
import {
    praktikan,
    recAccount,
    recAttendance,
    recCandidate,
    recEvent,
    recSlot,
    recSlotAssignment,
    recSlotChange,
    type RecSlotRow,
} from "../../../src/lib/schema.js";
import { jsonBody, pgErrorCode, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { antre, namaKandidat } from "./accounts.js";
import { muatEvents, muatHasilBanyak, muatKandidat, muatKolam, wajibEdisi } from "./data.js";
import { muatPelaku, wajibHak } from "./rights.js";
import { sinkronKursi } from "./room-seats.js";
import { bacaSetting } from "./settings.js";

// ===== Constants =====

const KODE_PILIH: Record<string, number> = {
    bukan_peserta: 403,
    slot_salah: 404,
    jendela_tutup: 409,
    sudah_pilih: 409,
    penuh: 409,
};

// ===== Helpers =====

export const tahap = (v: unknown): StageKey | null =>
    typeof v === "string" && (STAGES as readonly string[]).includes(v) ? (v as StageKey) : null;

export const info = (r: RecSlotRow): SlotInfo => ({
    id: r.id,
    stage: r.stage,
    eventId: r.eventId,
    room: r.room,
    startsAt: r.startsAt.toISOString(),
    endsAt: r.endsAt.toISOString(),
    capacity: r.capacity,
});

export const waktu = (v: unknown): Date | null => {
    if (typeof v !== "string") return null;
    const t = new Date(v);
    return Number.isNaN(t.getTime()) ? null : t;
};

/** Everything the committee writes in one stage's Plotting stands in one queue; a CaAs who picks waits only for the room's row. */
export const antrePlotting = (tx: Pick<Db, "execute">, edisiId: number, stage: StageKey) =>
    antre(tx, `rec-plotting|${edisiId}|${stage}`);

/** The slots of a stage, each with its seat count. */
async function muatKursi(db: Db, edisiId: number, stage: StageKey): Promise<SlotSeat[]> {
    const slots = await db
        .select()
        .from(recSlot)
        .where(and(eq(recSlot.editionId, edisiId), eq(recSlot.stage, stage)))
        .orderBy(asc(recSlot.startsAt), asc(recSlot.room), asc(recSlot.id));
    const ids = slots.map((r) => r.id);
    const hitung = ids.length
        ? await db
              .select({ slotId: recSlotAssignment.slotId, n: sql<number>`count(*)::int` })
              .from(recSlotAssignment)
              .where(inArray(recSlotAssignment.slotId, ids))
              .groupBy(recSlotAssignment.slotId)
        : [];
    const peta = new Map(hitung.map((h) => [h.slotId, h.n]));
    return slots.map((r) => ({ ...info(r), taken: peta.get(r.id) ?? 0 }));
}

function jendela(events: RecEvent[], stage: StageKey, now: Date): PickWindowInfo | null {
    const e = pickEvent(events, stage);
    if (!e) return null;
    const w = pickWindow(e);
    return {
        stage,
        eventId: e.id,
        opensAt: w.opensAt.toISOString(),
        closesAt: w.closesAt.toISOString(),
        open: pickOpen(events, stage, now),
    };
}

/** Where a candidate stands as far as they know: nothing in an answer may tell what a closed envelope holds. */
export async function posisi(
    db: Db,
    events: RecEvent[],
    k: Parameters<typeof standing>[0] & { id: number },
    now: Date,
) {
    const hasil = await muatHasilBanyak(db, [k.id]);
    return standing(k, hasil.get(k.id) ?? [], events, now, { seen: true });
}

/** Everyone in a stage who may pick its slots (the server's standing). */
export async function muatPeserta(
    db: Db,
    edisiId: number,
    stage: StageKey,
    events: RecEvent[],
    now: Date,
): Promise<{ candidateId: number; nim: string; kode: string | null; nama: string }[]> {
    const kand = await db
        .select({
            id: recCandidate.id,
            nim: recCandidate.nim,
            kode: recCandidate.kode,
            nama: namaKandidat,
            status: recCandidate.status,
            stage: recCandidate.currentStage,
        })
        .from(recCandidate)
        .leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))
        .leftJoin(praktikan, eq(praktikan.nim, recCandidate.nim))
        .where(eq(recCandidate.editionId, edisiId))
        .orderBy(asc(recCandidate.nim));
    const hasil = await muatHasilBanyak(
        db,
        kand.map((k) => k.id),
    );
    return kand
        .filter((k) =>
            pickEligible(
                standing({ status: k.status, currentStage: k.stage }, hasil.get(k.id) ?? [], events, now),
                stage,
            ),
        )
        .map((k) => ({ candidateId: k.id, nim: k.nim, kode: k.kode, nama: k.nama ?? "" }));
}

// ===== Handlers =====

/** GET slots: the candidate's own stages, or (Plotting right) the Panitia board. */
export async function handleSlot(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const now = new Date();
    const events = await muatEvents(db, edisi.id);

    if (s.role === "praktikan") {
        const k = await muatKandidat(db, edisi.id, s.nim);
        if (!k) return void res.status(200).json({ ok: true, stages: [], now: now.toISOString() });
        const st = await posisi(db, events, k, now);
        const [kursi, datang, minta] = await Promise.all([
            db.select().from(recSlotAssignment).where(eq(recSlotAssignment.candidateId, k.id)),
            db
                .select({ stage: recEvent.stage })
                .from(recAttendance)
                .innerJoin(recEvent, eq(recEvent.id, recAttendance.eventId))
                .where(and(eq(recAttendance.candidateId, k.id), ne(recAttendance.via, "uji"))),
            db
                .select()
                .from(recSlotChange)
                .where(eq(recSlotChange.candidateId, k.id))
                .orderBy(desc(recSlotChange.createdAt)),
        ]);
        const { ubahHari, alasanMin } = await bacaSetting(db, "plotting");
        const { ajar, late, excuse } = await bacaSetting(db, "mengajar");
        const tata = { datang: ajar!.datang, late, excuse, bukti: ajar!.bukti };
        const stages: CandidateSlotsStage[] = [];
        for (const stage of STAGES) {
            const punya = kursi.find((a) => a.stage === stage) ?? null;
            const w = jendela(events, stage, now);
            // Someone not in the stage and with no seat there sees nothing of it; a seat in a stage they do not know they reached waits too.
            if (punya ? !reached(st, stage) : !w || !pickEligible(st, stage)) continue;
            const slots = await muatKursi(db, edisi.id, stage);
            const milik = punya ? slots.find((x) => x.id === punya.slotId) : undefined;
            const terakhir = minta.find((m) => m.stage === stage) ?? null;
            stages.push({
                stage,
                window: w,
                // The room of a request still waiting is named on their page, also once it began.
                slots: slots.filter(
                    (x) =>
                        x === milik ||
                        bisaDipilih(x, events, now) ||
                        (terakhir?.status === "open" && x.id === terakhir.toSlot),
                ),
                mine: punya ? { slotId: punya.slotId, via: punya.via, at: punya.at.toISOString() } : null,
                changeUntil: milik ? changeCutoff(milik, ubahHari).toISOString() : null,
                canChange: !!milik && canChange(milik, now, ubahHari),
                alasanMin,
                change: terakhir
                    ? {
                          id: terakhir.id,
                          toSlot: terakhir.toSlot,
                          reason: terakhir.reason,
                          status: terakhir.status,
                          note: terakhir.note,
                          decidedAt: terakhir.decidedAt ? terakhir.decidedAt.toISOString() : null,
                      }
                    : null,
                hadir: datang.some((x) => x.stage === stage),
                ...(stage === "mengajar" && milik && { tata }),
            });
        }
        return void res.status(200).json({ ok: true, stages, now: now.toISOString() });
    }

    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "plotting")) return;
    const stage = tahap(req.query.stage) ?? "tes_tulis";
    const slots = await muatKursi(db, edisi.id, stage);
    const duduk = slots.length
        ? await db
              .select({
                  slotId: recSlotAssignment.slotId,
                  candidateId: recSlotAssignment.candidateId,
                  via: recSlotAssignment.via,
                  nim: recCandidate.nim,
                  kode: recCandidate.kode,
                  nama: namaKandidat,
              })
              .from(recSlotAssignment)
              .innerJoin(recCandidate, eq(recCandidate.id, recSlotAssignment.candidateId))
              .leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))
              .leftJoin(praktikan, eq(praktikan.nim, recCandidate.nim))
              .where(
                  inArray(
                      recSlotAssignment.slotId,
                      slots.map((x) => x.id),
                  ),
              )
              .orderBy(asc(recCandidate.nim))
        : [];
    const peserta = await muatPeserta(db, edisi.id, stage, events, now);
    const ditempatkan = new Set(duduk.map((d) => d.candidateId));
    const minta = await db
        .select({
            m: recSlotChange,
            nim: recCandidate.nim,
            kode: recCandidate.kode,
            nama: namaKandidat,
        })
        .from(recSlotChange)
        .innerJoin(recCandidate, eq(recCandidate.id, recSlotChange.candidateId))
        .leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))
        .leftJoin(praktikan, eq(praktikan.nim, recCandidate.nim))
        .where(and(eq(recCandidate.editionId, edisi.id), eq(recSlotChange.stage, stage)))
        // The open ones first: however many were decided, none that waits is left out.
        .orderBy(sql`${recSlotChange.status} = 'open' desc`, desc(recSlotChange.createdAt))
        .limit(80);
    const kolam = new Map((await muatKolam(db)).map((a) => [a.nim, a.kode]));
    const requests: BoardRequest[] = minta.map(({ m, nim, nama, kode }) => ({
        id: m.id,
        candidateId: m.candidateId,
        nim,
        kode,
        nama: nama ?? "",
        fromSlot: m.fromSlot,
        toSlot: m.toSlot,
        reason: m.reason,
        status: m.status,
        note: m.note,
        createdAt: m.createdAt.toISOString(),
        decidedBy: m.decidedBy && (kolam.get(m.decidedBy) ?? null),
        decidedAt: m.decidedAt ? m.decidedAt.toISOString() : null,
    }));
    // Someone with two slots at once (this stage or another) is marked in the board, as the mockup does.
    const lain = duduk.length
        ? await db
              .select({
                  candidateId: recSlotAssignment.candidateId,
                  slotId: recSlot.id,
                  stage: recSlot.stage,
                  room: recSlot.room,
                  startsAt: recSlot.startsAt,
                  endsAt: recSlot.endsAt,
              })
              .from(recSlotAssignment)
              .innerJoin(recSlot, eq(recSlot.id, recSlotAssignment.slotId))
              .where(
                  and(
                      eq(recSlot.editionId, edisi.id),
                      inArray(
                          recSlotAssignment.candidateId,
                          duduk.map((d) => d.candidateId),
                      ),
                  ),
              )
        : [];
    const bentrok = (d: (typeof duduk)[number], x: (typeof slots)[number]) => {
        const o = lain.find(
            (l) =>
                l.candidateId === d.candidateId &&
                l.slotId !== x.id &&
                l.startsAt.getTime() < Date.parse(x.endsAt) &&
                Date.parse(x.startsAt) < l.endsAt.getTime(),
        );
        return o
            ? {
                  stage: o.stage,
                  room: o.room,
                  startsAt: o.startsAt.toISOString(),
                  endsAt: o.endsAt.toISOString(),
              }
            : null;
    };
    res.status(200).json({
        ok: true,
        stage,
        window: jendela(events, stage, now),
        slots: slots.map((x) => ({
            ...x,
            susulan: slotSusulan(x, events),
            seats: duduk
                .filter((d) => d.slotId === x.id)
                .map((d) => ({
                    candidateId: d.candidateId,
                    nim: d.nim,
                    kode: d.kode,
                    nama: d.nama ?? "",
                    via: d.via as SlotVia,
                    clash: bentrok(d, x),
                })),
        })),
        unplaced: peserta.filter((c) => !ditempatkan.has(c.candidateId)),
        requests,
        aturan: await bacaSetting(db, "plotting"),
        now: now.toISOString(),
    });
}

/** POST slot-pick { slotId }: first come first served, one transaction. */
export async function handlePilih(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const slotId = Number(jsonBody(req).slotId);
    if (!Number.isInteger(slotId) || slotId <= 0) return void tolak(res, "data_salah", 400, { field: "slotId" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const k = await muatKandidat(db, edisi.id, s.nim);
    if (!k) return void tolak(res, "tidak_ditemukan", 404);
    const now = new Date();
    const events = await muatEvents(db, edisi.id);
    const st = await posisi(db, events, k, now);

    let kode = "ok";
    let kursiTetap = false;
    try {
        await db.transaction(async (tx) => {
            // The row lock is what makes the count below true for this transaction alone.
            const [slot] = await tx
                .select()
                .from(recSlot)
                .where(and(eq(recSlot.id, slotId), eq(recSlot.editionId, edisi.id)))
                .for("update");
            const [{ n }] = slot
                ? await tx
                      .select({ n: sql<number>`count(*)::int` })
                      .from(recSlotAssignment)
                      .where(eq(recSlotAssignment.slotId, slot.id))
                : [{ n: 0 }];
            const [punya] = slot
                ? await tx
                      .select({ id: recSlotAssignment.id })
                      .from(recSlotAssignment)
                      .where(and(eq(recSlotAssignment.candidateId, k.id), eq(recSlotAssignment.stage, slot.stage)))
                      .limit(1)
                : [];
            const stage = slot?.stage ?? "tes_tulis";
            const milih = slot && info(slot);
            kode = judgePick({
                open: pickOpen(events, stage, now),
                eligible: pickEligible(st, stage),
                hasPick: !!punya,
                slot: milih && bisaDipilih(milih, events, now) ? milih : null,
                stage,
                taken: n,
            });
            if (kode !== "ok") return;
            // Free mode (Mode Latihan): a pick they already hold is replaced, so a CaAs can try slot after slot.
            if (bebas() && punya)
                await tx
                    .update(recSlotAssignment)
                    .set({ slotId, via: "self", by: s.nim, at: now })
                    .where(eq(recSlotAssignment.id, punya.id));
            else
                await tx
                    .insert(recSlotAssignment)
                    .values({ slotId, candidateId: k.id, stage, via: "self", by: s.nim, at: now });
            if (stage === "tes_tulis" && (await sinkronKursi(tx, k.id, slotId)).tetap) kursiTetap = true;
        });
    } catch (e) {
        if (pgErrorCode(e) === "23505") return void tolak(res, "sudah_pilih", 409);
        throw e;
    }
    if (kode !== "ok") return void tolak(res, kode, KODE_PILIH[kode] ?? 409);
    await writeAudit(s.nim, "rec_pilih", { slotId, ...(kursiTetap ? { kursiTetap: true } : {}) });
    const [slot] = await db.select().from(recSlot).where(eq(recSlot.id, slotId)).limit(1);
    res.status(200).json({ ok: true, slotId, stage: slot?.stage ?? null });
}
