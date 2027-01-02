/**
 * Exam rooms and the Master console: which action goes where, and what the console reads.
 * The rules (the timer, what the Master may do) are in src/lib/recruitment/exam/room.ts.
 *
 * GET  rooms                the rooms the caller may watch, and the slots with no room
 * GET  room?id=             the console: state, seats, notes, hotspots, the bank's readiness
 * GET  room-log?id=         the room's actions, newest first
 * GET  room-ticket?id=      a relay ticket for the Panitia's socket
 * POST room-setup, room-delete                                    room-setup.ts
 * POST room-act, room-master                                      room-control.ts
 * POST room-note, -help, -strike, -warn, -hold, -penalty, -seat-reset   room-seats.ts
 *
 * The API is the truth: every accepted action is logged to rec_exam_log and sent to the relay room
 * (`ruang` to everyone, the rest to the Panitia or the one seat). A seat only ever receives RoomPublic:
 * no Master, no names, no other seat's extra time.
 */
// ===== Imports =====

import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { acakId } from "../../../src/lib/live/tickets.js";
import type { PendingSlot, RoomLogLine, RoomRow, RoomsResponse } from "../../../src/lib/recruitment/exam/room-api.js";
import { ruangUjian, tandaTiketUjian, UJIAN_TIKET_DETIK } from "../../../src/lib/recruitment/exam/room-relay.js";
import { roomView } from "../../../src/lib/recruitment/exam/room.js";
import {
    praktikan,
    recAccount,
    recCandidate,
    recExamLog,
    recExamRoom,
    recSlot,
    recSlotAssignment,
} from "../../../src/lib/schema.js";
import { ruangEnv } from "../pc/pc-console.js";
import { alamatRuang } from "../shared/broadcast-bridge.js";
import { tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { namaKandidat } from "./accounts.js";
import { muatKolam as muatDaftarAsisten, wajibEdisi } from "./data.js";
import { muatPelaku } from "./rights.js";
import {
    bisaMenonton,
    bisaSetup,
    idOk,
    muatPengawas,
    muatRuang,
    namaAsisten,
    slotInfo,
    type Ctx,
    type Pengawas,
} from "./room-common.js";
import { hitungKursiRuang, susunKonsol } from "./room-console.js";
import { aksiMaster, aksiRuang } from "./room-control.js";
import { catat, jawabPanggilan, maafkan, peringatkan, putuskanPotongan, resetKursi, tahanKursi } from "./room-seats.js";
import { aturRuang, hapusRuang } from "./room-setup.js";

// ===== Helpers =====

async function daftarRuang({ res, db, edisi, p, s }: Ctx) {
    const now = Date.now();
    const rows = await db
        .select({ room: recExamRoom, slot: recSlot })
        .from(recExamRoom)
        .leftJoin(recSlot, eq(recSlot.id, recExamRoom.slotId))
        .where(eq(recExamRoom.editionId, edisi.id))
        .orderBy(asc(recSlot.startsAt), asc(recExamRoom.id));
    const rooms = rows.map((r) => ({ room: r.room, slot: r.slot ?? null }));
    const hitung = await hitungKursiRuang(db, rooms);
    const peng = new Map<number, Pengawas[]>();
    for (const { room } of rooms) peng.set(room.id, await muatPengawas(db, room));
    const lihat = bisaMenonton(p, [], s.nim);
    const namaMaster = await namaAsisten(
        db,
        rooms.flatMap((r) => (r.room.state.master ? [r.room.state.master.nim] : [])),
    );
    const out: RoomRow[] = [];
    for (const { room, slot } of rooms) {
        const pe = peng.get(room.id) ?? [];
        if (!lihat && !pe.some((x) => x.nim === s.nim)) continue;
        const v = roomView(room.state, now);
        const h = hitung.get(room.id)!;
        const m = room.state.master;
        out.push({
            id: room.id,
            title: room.title,
            rehearsal: room.rehearsal,
            slot: slot ? slotInfo(slot) : null,
            view: v.view,
            part: v.part,
            seats: h.seats,
            checkedIn: h.masuk,
            master: m
                ? {
                      nim: m.nim,
                      nama: pe.find((x) => x.nim === m.nim)?.nama ?? namaMaster.get(m.nim)?.nama ?? m.nim,
                      kode: pe.find((x) => x.nim === m.nim)?.kode ?? namaMaster.get(m.nim)?.kode ?? "",
                  }
                : null,
            pengawas: pe.map((x) => ({ nim: x.nim, nama: x.nama, kode: x.kode })),
            mine: pe.some((x) => x.nim === s.nim),
        });
    }
    let pending: PendingSlot[] = [];
    if (bisaSetup(p)) {
        const dipakai = new Set(rooms.flatMap((r) => (r.slot ? [r.slot.id] : [])));
        const slots = await db
            .select()
            .from(recSlot)
            .where(and(eq(recSlot.editionId, edisi.id), eq(recSlot.stage, "tes_tulis")))
            .orderBy(asc(recSlot.startsAt), asc(recSlot.room));
        const sisa = slots.filter((x) => !dipakai.has(x.id));
        const n = sisa.length
            ? await db
                  .select({ slotId: recSlotAssignment.slotId, n: sql<number>`count(*)::int` })
                  .from(recSlotAssignment)
                  .where(
                      inArray(
                          recSlotAssignment.slotId,
                          sisa.map((x) => x.id),
                      ),
                  )
                  .groupBy(recSlotAssignment.slotId)
            : [];
        pending = sisa.map((x) => ({
            ...slotInfo(x),
            seats: n.find((y) => y.slotId === x.id)?.n ?? 0,
        }));
    }
    const body: RoomsResponse = {
        ok: true,
        now,
        rooms: out,
        adaNyata: rooms.some((r) => !r.room.rehearsal),
        pending,
        canSetup: bisaSetup(p),
        ...(bisaSetup(p) ? { people: await muatDaftarAsisten(db) } : {}),
    };
    res.status(200).json(body);
}

async function bacaRuang({ req, res, db, edisi, p, s }: Ctx) {
    const id = Number(req.query.id);
    if (!idOk(id)) return void tolak(res, "data_salah", 400, { field: "id" });
    const r = await muatRuang(db, edisi.id, id);
    if (!r) return void tolak(res, "tidak_ditemukan", 404);
    const pengawas = await muatPengawas(db, r.room);
    if (!bisaMenonton(p, pengawas, s.nim)) return void tolak(res, "tanpa_hak", 403);
    const now = Date.now();
    const view = await susunKonsol(db, edisi.id, r.room, r.slot, pengawas, p, s.nim, now);
    res.status(200).json(view);
}

async function bacaLog({ req, res, db, edisi, p, s }: Ctx) {
    const id = Number(req.query.id);
    if (!idOk(id)) return void tolak(res, "data_salah", 400, { field: "id" });
    const r = await muatRuang(db, edisi.id, id);
    if (!r) return void tolak(res, "tidak_ditemukan", 404);
    const pengawas = await muatPengawas(db, r.room);
    if (!bisaMenonton(p, pengawas, s.nim)) return void tolak(res, "tanpa_hak", 403);
    const rows = await db
        .select()
        .from(recExamLog)
        .where(eq(recExamLog.roomId, id))
        .orderBy(desc(recExamLog.at), desc(recExamLog.id))
        .limit(200);
    const nama = await namaAsisten(
        db,
        rows.map((x) => x.who),
    );
    // A CaAs who pressed Panggil Asisten: the log holds only the id
    const caasDari = (x: (typeof rows)[number]) =>
        x.act === "panggil" ? Number((x.params as { candidateId?: number })?.candidateId) : 0;
    const ids = [...new Set(rows.map(caasDari).filter(idOk))];
    const caas = new Map(
        ids.length
            ? (
                  await db
                      .select({ id: recCandidate.id, nama: namaKandidat })
                      .from(recCandidate)
                      .leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))
                      .leftJoin(praktikan, eq(praktikan.nim, recCandidate.nim))
                      .where(inArray(recCandidate.id, ids))
              ).map((c) => [c.id, c.nama])
            : [],
    );
    const log: RoomLogLine[] = rows.map((x) => ({
        id: x.id,
        at: x.at.getTime(),
        who: x.who,
        nama: caas.get(caasDari(x)) ?? nama.get(x.who)?.nama ?? x.who,
        act: x.act,
        params: x.params,
        seq: x.seq,
    }));
    res.status(200).json({ ok: true, log });
}

async function tiket({ req, res, db, edisi, p, s }: Ctx) {
    const id = Number(req.query.id);
    if (!idOk(id)) return void tolak(res, "data_salah", 400, { field: "id" });
    const r = await muatRuang(db, edisi.id, id);
    if (!r) return void tolak(res, "tidak_ditemukan", 404);
    const pengawas = await muatPengawas(db, r.room);
    if (!bisaMenonton(p, pengawas, s.nim)) return void tolak(res, "tanpa_hak", 403);
    const env = ruangEnv();
    if (!env) return void res.status(200).json({ ok: false, kode: "relay_belum_diatur" });
    const ruang = ruangUjian(id);
    const t = await tandaTiketUjian(
        {
            v: 1,
            p: "ujian",
            r: ruang,
            peran: "panitia",
            s: null,
            u: s.nim,
            exp: Math.floor(Date.now() / 1000) + UJIAN_TIKET_DETIK,
            n: acakId(),
        },
        env.secret,
    );
    const url = alamatRuang(req, "ujian", ruang, env.relay, req.query.lama === "1");
    if (!url) return void res.status(200).json({ ok: false, kode: "relay_belum_diatur" });
    res.status(200).json({ ok: true, url, tiket: t });
}

// ===== Handlers =====

export async function handleRoom(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const aksi = String(req.query.aksi ?? "");
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!p) return void tolak(res, "tanpa_hak", 403);
    const ctx: Ctx = { req, res, s, db, edisi, p };
    switch (aksi) {
        case "rooms":
            return daftarRuang(ctx);
        case "room":
            return bacaRuang(ctx);
        case "room-log":
            return bacaLog(ctx);
        case "room-ticket":
            return tiket(ctx);
        case "room-setup":
            return aturRuang(ctx);
        case "room-delete":
            return hapusRuang(ctx);
        case "room-act":
            return aksiRuang(ctx);
        case "room-master":
            return aksiMaster(ctx);
        case "room-note":
            return catat(ctx);
        case "room-strike":
            return maafkan(ctx);
        case "room-help":
            return jawabPanggilan(ctx);
        case "room-warn":
            return peringatkan(ctx);
        case "room-hold":
            return tahanKursi(ctx);
        case "room-penalty":
            return putuskanPotongan(ctx);
        case "room-seat-reset":
            return resetKursi(ctx);
    }
    return void tolak(res, "aksi_tidak_dikenal", 404);
}
