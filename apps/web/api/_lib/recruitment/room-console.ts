/**
 * The committee's room console: every seat of an exam room as it stands now.
 */
// ===== Imports =====

import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import type { Db } from "../../../src/lib/db.js";
import { planHotspots, toView, type SeatLoan } from "../../../src/lib/recruitment/exam/hotspot.js";
import { kejadianPerSeat, type StrikeRow } from "../../../src/lib/recruitment/exam/incidents.js";
import type {
    ConsoleNote,
    ConsolePerson,
    ConsoleSeat,
    ConsoleView,
} from "../../../src/lib/recruitment/exam/room-api.js";
import { budget, roomView } from "../../../src/lib/recruitment/exam/room.js";
import { isAnswered } from "../../../src/lib/recruitment/exam/seat-answers.js";
import { PART_KEYS, type PartKey } from "../../../src/lib/recruitment/exam/types.js";
import { perluKeputusan, seatViolations } from "../../../src/lib/recruitment/exam/violations.js";
import { bolehDuduk, bolehJadiMaster } from "../../../src/lib/recruitment/rights.js";
import { bolehUbah } from "../../../src/lib/recruitment/settings.js";
import {
    praktikan,
    recAccount,
    recAnswer,
    recAttendance,
    recCandidate,
    recExamSeat,
    recKitLoan,
    recSeatNote,
    recSeatPenalty,
    recSeatWarning,
    recSlotAssignment,
    recStrike,
    type RecExamRoomRow,
    type RecSlotRow,
} from "../../../src/lib/schema.js";
import { namaKandidat } from "./accounts.js";
import type { PelakuServer } from "./rights.js";
import {
    bisaJadiMaster,
    bisaSetup,
    isHariIni,
    MASTER_BASI_MS,
    ms,
    muatConfig,
    muatKesiapan,
    namaAsisten,
    roomHooks,
    slotInfo,
    sudahMasuk,
    type Pengawas,
} from "./room-common.js";
import { bacaSetting } from "./settings.js";

// ===== Functions =====

export async function hitungKursiRuang(
    db: Db,
    rooms: { room: RecExamRoomRow; slot: RecSlotRow | null }[],
): Promise<Map<number, { seats: number; masuk: number }>> {
    const out = new Map<number, { seats: number; masuk: number }>();
    for (const { room } of rooms) out.set(room.id, { seats: 0, masuk: 0 });
    const slotIds = rooms.flatMap((r) => (r.slot ? [r.slot.id] : []));
    if (slotIds.length) {
        const a = await db
            .select({ slotId: recSlotAssignment.slotId, n: sql<number>`count(*)::int` })
            .from(recSlotAssignment)
            .where(inArray(recSlotAssignment.slotId, slotIds))
            .groupBy(recSlotAssignment.slotId);
        for (const { room, slot } of rooms)
            out.get(room.id)!.seats = a.find((x) => slot && x.slotId === slot.id)?.n ?? 0;
    }
    if (rooms.length) {
        const seats = await db
            .select({ roomId: recExamSeat.roomId, checkin: recExamSeat.checkin })
            .from(recExamSeat)
            .where(
                inArray(
                    recExamSeat.roomId,
                    rooms.map((r) => r.room.id),
                ),
            );
        const latihan = new Set(rooms.filter((r) => r.room.slotId === null).map((r) => r.room.id));
        for (const x of seats) {
            const o = out.get(x.roomId);
            if (!o) continue;
            if (sudahMasuk(x.checkin)) o.masuk++;
            // A practice room has no slot assignments, so its seats are the headcount.
            if (latihan.has(x.roomId)) o.seats++;
        }
    }
    return out;
}

export async function susunKonsol(
    db: Db,
    edisiId: number,
    room: RecExamRoomRow,
    slot: RecSlotRow | null,
    pengawas: Pengawas[],
    p: PelakuServer,
    nim: string,
    now: number,
): Promise<ConsoleView> {
    const config = await muatConfig(db, edisiId);
    const v = roomView(room.state, now);
    const cur = room.state.cur;
    const run = cur ? room.state.runs[cur] : undefined;

    // Who sits here: the slot's assignments, and any seat moved in (a practice room).
    const duduk = slot
        ? await db
              .select({ candidateId: recSlotAssignment.candidateId })
              .from(recSlotAssignment)
              .where(eq(recSlotAssignment.slotId, slot.id))
        : [];
    const seats = await db.select().from(recExamSeat).where(eq(recExamSeat.roomId, room.id));
    const ids = [...new Set([...duduk.map((d) => d.candidateId), ...seats.map((x) => x.candidateId)])];
    const kand = ids.length
        ? await db
              .select({ id: recCandidate.id, nim: recCandidate.nim, nama: namaKandidat })
              .from(recCandidate)
              .leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))
              .leftJoin(praktikan, eq(praktikan.nim, recCandidate.nim))
              .where(inArray(recCandidate.id, ids))
              .orderBy(asc(recCandidate.nim))
        : [];
    const seatIds = seats.map((x) => x.id);
    const hadir =
        slot?.eventId && ids.length
            ? await db
                  .select({
                      candidateId: recAttendance.candidateId,
                      // The query leaves test scans out, so the console only ever meets these two
                      via: sql<"qr" | "manual">`${recAttendance.via}`,
                      by: recAttendance.by,
                      reason: recAttendance.reason,
                  })
                  .from(recAttendance)
                  .where(
                      and(
                          eq(recAttendance.eventId, slot.eventId),
                          inArray(recAttendance.candidateId, ids),
                          // A test scan (via "uji") never marks a seat as present
                          ne(recAttendance.via, "uji"),
                      ),
                  )
            : [];
    const [strikes, warns, decisions, kits, notes, jawab, protokol] = await Promise.all([
        db.select().from(recStrike).where(eq(recStrike.roomId, room.id)).orderBy(asc(recStrike.at)),
        seatIds.length
            ? db
                  .select()
                  .from(recSeatWarning)
                  .where(inArray(recSeatWarning.seatId, seatIds))
                  .orderBy(asc(recSeatWarning.at))
            : Promise.resolve([] as (typeof recSeatWarning.$inferSelect)[]),
        seatIds.length
            ? db.select().from(recSeatPenalty).where(inArray(recSeatPenalty.seatId, seatIds))
            : Promise.resolve([] as (typeof recSeatPenalty.$inferSelect)[]),
        db.select().from(recKitLoan).where(eq(recKitLoan.roomId, room.id)),
        db.select().from(recSeatNote).where(eq(recSeatNote.roomId, room.id)).orderBy(asc(recSeatNote.at)),
        cur && cur !== "livecode" && seatIds.length
            ? db
                  .select({ seatId: recAnswer.seatId, q: recAnswer.questionId, value: recAnswer.value })
                  .from(recAnswer)
                  .where(and(inArray(recAnswer.seatId, seatIds), eq(recAnswer.part, cur)))
            : Promise.resolve([] as { seatId: number; q: number; value: unknown }[]),
        roomHooks.protokol(db, room.id),
    ]);
    const rows: StrikeRow[] = strikes.map((x) => ({
        id: x.clientId,
        seatId: x.seatId,
        part: x.part,
        kinds: x.kinds,
        at: x.at.getTime(),
        backAt: ms(x.backAt),
        excused: x.excusedAt
            ? { by: x.excusedBy ?? "", reason: x.excuseReason ?? null, at: x.excusedAt.getTime() }
            : null,
    }));
    // A strike still open after its part's run ended was left by a page that closed: its time stops there
    const ends: Partial<Record<PartKey, number>> = {};
    for (const part of PART_KEYS) {
        const r = room.state.runs[part];
        if (r?.state === "ended" && r.endedAt != null) ends[part] = r.endedAt;
        else if (room.state.finishedAt != null) ends[part] = room.state.finishedAt;
    }
    const kej = kejadianPerSeat(rows, now, ends);
    // Who excused, warned or decided is shown by name, not by NIM
    const siapa = await namaAsisten(db, [
        ...strikes.flatMap((x) => (x.excusedBy ? [x.excusedBy] : [])),
        ...warns.flatMap((w) => (w.byNim ? [w.byNim] : [])),
        ...decisions.map((d) => d.byNim),
        ...hadir.flatMap((h) => (h.by ? [h.by] : [])),
    ]);
    const who = (nim: string) => siapa.get(nim)?.nama ?? nim;
    const tiles: ConsoleSeat[] = kand.map((c, i) => {
        const seat = seats.find((x) => x.candidateId === c.id) ?? null;
        const k = seat ? kej[seat.id] : undefined;
        const kit = kits.find((x) => x.candidateId === c.id) ?? null;
        const items = (cur && cur !== "livecode" && seat?.draw[cur]?.items) || [];
        const soal = new Set(items.map((x) => x.q));
        const violations = seat
            ? seatViolations(
                  (k?.list ?? []).map((x) => ({ part: x.part, kinds: x.kinds, excused: !!x.excused })),
                  seat.strikeOverflow ?? {},
                  config.violations,
              )
            : {};
        const putusan = decisions.filter((d) => d.seatId === seat?.id);
        const tanda = hadir.find((h) => h.candidateId === c.id);
        return {
            candidateId: c.id,
            seatId: seat?.id ?? null,
            no: i + 1,
            nim: c.nim,
            nama: c.nama ?? "",
            checkin: seat?.checkin ?? {},
            checkedIn: sudahMasuk(seat?.checkin),
            done: seat?.done ?? {},
            // Of the questions dealt: a bonus answer or a cleared one is not among them.
            answered: jawab.filter((a) => a.seatId === seat?.id && soal.has(a.q) && isAnswered(a.value)).length,
            total: items.length,
            extraMs: seat && run ? (run.extra[String(seat.id)] ?? 0) : 0,
            count: k?.count ?? 0,
            excused: k?.excused ?? 0,
            awayMs: k?.awayMs ?? 0,
            outSince: k?.open?.at ?? null,
            kejadian: (k?.list ?? []).map((x) => ({
                id: x.id,
                part: x.part,
                kinds: x.kinds,
                at: x.at,
                backAt: x.backAt,
                excused: x.excused ? { ...x.excused, by: who(x.excused.by) } : null,
            })),
            violations,
            pending: PART_KEYS.filter((x) =>
                perluKeputusan(
                    violations[x]?.cut ?? 0,
                    putusan.find((d) => d.part === x),
                ),
            ),
            overflow: seat?.strikeOverflow ?? {},
            heldAt: ms(seat?.heldAt),
            warnings: seat
                ? warns
                      .filter((w) => w.seatId === seat.id)
                      .map((w) => ({
                          id: w.id,
                          part: w.part,
                          source: w.source,
                          level: w.level,
                          text: w.text,
                          by: w.byNim ? who(w.byNim) : null,
                          at: w.at.getTime(),
                          seen: !!w.seenAt,
                      }))
                : [],
            penalties: Object.fromEntries(
                putusan.map((d) => [
                    d.part,
                    {
                        state: d.state,
                        pct: d.pct,
                        saran: d.saran,
                        by: who(d.byNim),
                        note: d.note,
                        at: d.at.getTime(),
                    },
                ]),
            ),
            kit: kit ? { code: kit.kitCode, boards: kit.boards, returnedAt: ms(kit.returnedAt) } : null,
            lastSeenAt: ms(seat?.lastSeenAt),
            present: tanda
                ? {
                      via: tanda.via,
                      by: tanda.by && who(tanda.by),
                      reason: tanda.reason,
                      aku: tanda.by === nim,
                  }
                : null,
        };
    });

    const loans: SeatLoan[] = tiles.flatMap((t) =>
        t.seatId !== null && t.kit && !t.kit.returnedAt
            ? [{ seatId: t.seatId, boards: t.kit.boards, protocol: protokol.get(t.seatId) ?? null }]
            : [],
    );
    const plan = planHotspots(room.hotspots, loans);

    const penjaga = await namaAsisten(db, [
        ...(room.state.master ? [room.state.master.nim] : []),
        ...(room.state.ask ? [room.state.ask.nim] : []),
        ...notes.map((n) => n.authorNim),
    ]);
    const orangDari = (n: string) => penjaga.get(n) ?? pengawas.find((x) => x.nim === n) ?? { nama: n, kode: "" };
    const nama = (n: string) => orangDari(n).nama;
    const orang: ConsolePerson[] = [];
    for (const x of pengawas)
        orang.push({
            nim: x.nim,
            nama: x.nama,
            kode: x.kode,
            canBeMaster: room.rehearsal
                ? bolehDuduk(x.status)
                : bolehJadiMaster({ badges: x.badges, status: x.status ?? undefined }),
        });
    const stale =
        !!room.state.master && (room.masterSeenAt === null || now - room.masterSeenAt.getTime() > MASTER_BASI_MS);
    const isMaster = room.state.master?.nim === nim;
    const isPengawas = pengawas.some((x) => x.nim === nim);
    const catatan: ConsoleNote[] = notes.map((n) => ({
        candidateId: n.candidateId,
        authorNim: n.authorNim,
        authorNama: nama(n.authorNim),
        text: n.text,
        at: n.updatedAt.getTime(),
        mine: n.authorNim === nim,
    }));
    return {
        ok: true,
        now,
        room: {
            id: room.id,
            title: room.title,
            rehearsal: room.rehearsal,
            slot: slot ? slotInfo(slot) : null,
            isToday: isHariIni(slot, room.rehearsal, now),
            eventId: slot?.eventId ?? null,
        },
        state: room.state,
        view: v.view,
        part: v.part,
        config,
        budget: budget(room.state, config, now),
        pool: await muatKesiapan(db, edisiId, config),
        seats: tiles,
        notes: catatan,
        master: room.state.master
            ? {
                  nim: room.state.master.nim,
                  nama: nama(room.state.master.nim),
                  kode: orangDari(room.state.master.nim).kode,
                  since: room.state.master.since,
                  stale,
              }
            : null,
        ask: room.state.ask
            ? {
                  nim: room.state.ask.nim,
                  nama: nama(room.state.ask.nim),
                  kode: orangDari(room.state.ask.nim).kode,
                  at: room.state.ask.at,
              }
            : null,
        pengawas: orang,
        atur: await bacaSetting(db, "konsol"),
        hotspots: room.hotspots.map(toView),
        plan,
        me: {
            nim,
            isMaster,
            canBeMaster: await bisaJadiMaster(db, edisiId, room, pengawas, nim),
            isPengawas,
            canSetup: bisaSetup(p),
            canKit: p.penuh || p.hak.kitLoans,
            canMove: p.penuh || p.hak.plotting,
            canPenalty: p.penuh || p.hak.board,
            canReset: p.hak.cuttingLock,
            canAtur: bolehUbah("konsol", p),
            canHadir: p.hak.attendance,
            // The rule of `bolehMenilai`, which this file cannot import.
            canJudge: p.penuh || p.hak.bank || (isPengawas && room.slotId !== null),
        },
    };
}
