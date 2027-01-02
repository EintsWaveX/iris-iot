/**
 * The Master's controls. The reducer in src/lib/recruitment/exam/room.ts decides; this file builds the context it
 * cannot know and stores the result under `WHERE state->>'seq' = $seen`, so of two presses at once one wins.
 *
 * POST room-act     { id, seq, act, ...params }
 * POST room-master  { id, act: claim | ask | give | decline | release | ping, to? }
 */
// ===== Imports =====

import { and, eq, sql } from "drizzle-orm";
import type { Db } from "../../../src/lib/db.js";
import type { PesanAliran } from "../../../src/lib/live/session-stream.js";
import { REROLL_REASONS } from "../../../src/lib/recruitment/exam/room-api.js";
import { ruangUjian, type PesanUjian } from "../../../src/lib/recruitment/exam/room-relay.js";
import { act, normalize, type Action, type Effect, MASTER_ACTS } from "../../../src/lib/recruitment/exam/room.js";
import type { PartKey, RoomState } from "../../../src/lib/recruitment/exam/types.js";
import {
    recExamConfig,
    recExamLog,
    recExamRoom,
    recExamSeat,
    type RecExamRoomRow,
    type RecSlotRow,
} from "../../../src/lib/schema.js";
import { terbitkan } from "../pc/streams.js";
import { jsonBody, tolak, type ApiResponse } from "../shared/http.js";
import {
    antreUjian,
    bisaJadiMaster,
    bisaMenonton,
    idOk,
    isHariIni,
    MASTER_BASI_MS,
    muatConfig,
    muatKesiapan,
    muatPengawas,
    muatRuang,
    namaAsisten,
    nimOk,
    pesanRuang,
    roomHooks,
    statusUntuk,
    sudahMasuk,
    tutupRuangUjian,
    type Ctx,
    type Pengawas,
} from "./room-common.js";
import { bacaSetting } from "./settings.js";

// ===== Constants =====

const AKSI_KONTROL = new Set([
    "open",
    "start",
    "pause",
    "resume",
    "skip",
    "reopen",
    "time",
    "seat-time",
    "finish",
    "reroll",
]);

// ===== Functions =====

export class Kalah extends Error {}

/** Everything `act()` needs besides the action. */
export async function konteksAksi(
    db: Db,
    edisiId: number,
    room: RecExamRoomRow,
    slot: RecSlotRow | null,
    pengawas: Pengawas[],
    nim: string,
    extraNim: string | null,
    now: number,
) {
    const config = await muatConfig(db, edisiId);
    const bisa = new Map<string, boolean>();
    for (const n of [nim, ...(extraNim ? [extraNim] : [])])
        bisa.set(n, await bisaJadiMaster(db, edisiId, room, pengawas, n));
    const seats = await db
        .select({ id: recExamSeat.id, checkin: recExamSeat.checkin })
        .from(recExamSeat)
        .where(eq(recExamSeat.roomId, room.id));
    const kolam = await muatKesiapan(db, edisiId, config);
    const topik = await roomHooks.topikSiap(db, edisiId);
    return {
        now,
        nim,
        canBeMaster: (n: string) => bisa.get(n) ?? false,
        masterStale:
            !!room.state.master && (room.masterSeenAt === null || now - room.masterSeenAt.getTime() > MASTER_BASI_MS),
        isToday: isHariIni(slot, room.rehearsal, now),
        rehearsal: room.rehearsal,
        seatsIn: seats.filter((x) => sudahMasuk(x.checkin)).map((x) => x.id),
        poolOk: (part: PartKey) => (part === "livecode" ? topik : (kolam[part]?.ok ?? false)),
        config,
    };
}

const intOr = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The body of room-act as an Action, or the field that is wrong. */
export function bacaAksi(
    b: Record<string, unknown>,
    /** The committee's own reasons for another Live Coding hand */
    alasan: readonly string[] = [],
): { ok: true; action: Action; note?: string } | { ok: false; field: string } {
    const seq = intOr(b.seq) ?? undefined;
    const nama = String(b.act ?? "");
    switch (nama) {
        case "open":
        case "start":
        case "pause":
        case "resume":
        case "skip":
            return { ok: true, action: { act: nama, seq } };
        case "reopen": {
            const addMs = intOr(b.addMs);
            return addMs === null ? { ok: false, field: "addMs" } : { ok: true, action: { act: "reopen", addMs, seq } };
        }
        case "time": {
            const deltaMs = intOr(b.deltaMs);
            return deltaMs === null
                ? { ok: false, field: "deltaMs" }
                : { ok: true, action: { act: "time", deltaMs, seq } };
        }
        case "seat-time": {
            const deltaMs = intOr(b.deltaMs);
            const seatId = intOr(b.seatId);
            if (seatId === null || deltaMs === null)
                return { ok: false, field: seatId === null ? "seatId" : "deltaMs" };
            return { ok: true, action: { act: "seat-time", seatId, deltaMs, seq } };
        }
        case "finish": {
            const reason = typeof b.reason === "string" ? b.reason.slice(0, 300) : undefined;
            return { ok: true, action: { act: "finish", early: b.early === true, reason, seq } };
        }
        case "reroll": {
            const seatId = intOr(b.seatId);
            if (seatId === null) return { ok: false, field: "seatId" };
            if (b.what !== "topic" && b.what !== "protocol") return { ok: false, field: "what" };
            // The built-in reasons, or one the committee wrote (setting "konsol")
            if (!(REROLL_REASONS as readonly string[]).includes(String(b.reason)) && !alasan.includes(String(b.reason)))
                return { ok: false, field: "reason" };
            return {
                ok: true,
                action: { act: "reroll", seatId, what: b.what, reason: String(b.reason), seq },
                note: typeof b.note === "string" ? b.note.slice(0, 300) : undefined,
            };
        }
    }
    return { ok: false, field: "act" };
}

/** Stores an accepted action: the room under its version guard, the log, and what else the action does. */
async function simpanAksi(
    db: Db,
    room: RecExamRoomRow,
    next: RoomState,
    nim: string,
    actName: string,
    params: unknown,
    opts: { master?: boolean; ping?: boolean; reopenPart?: PartKey | null; lockConfig?: boolean },
    now: number,
) {
    await db.transaction((tx) => tulisAksi(tx, room, next, nim, actName, params, opts, now));
}

/** simpanAksi inside a transaction the caller holds; throws Kalah when somebody else wrote the room first. */
export async function tulisAksi(
    tx: Pick<Db, "update" | "insert">,
    room: RecExamRoomRow,
    next: RoomState,
    nim: string,
    actName: string,
    params: unknown,
    opts: { master?: boolean; ping?: boolean; reopenPart?: PartKey | null; lockConfig?: boolean },
    now: number,
) {
    const guard = sql`(${recExamRoom.state}->>'seq')::int = ${room.state.seq}`;
    const upd = await tx
        .update(recExamRoom)
        .set({
            state: next,
            updatedAt: new Date(now),
            ...(opts.master ? { masterSeenAt: new Date(now) } : {}),
        })
        .where(and(eq(recExamRoom.id, room.id), guard))
        .returning({ id: recExamRoom.id });
    if (!upd.length) throw new Kalah();
    await tx.insert(recExamLog).values({
        roomId: room.id,
        at: new Date(now),
        who: nim,
        act: actName,
        params: params ?? null,
        seq: next.seq,
    });
    if (opts.reopenPart)
        await tx
            .update(recExamSeat)
            .set({ done: sql`${recExamSeat.done} - ${opts.reopenPart}::text` })
            .where(eq(recExamSeat.roomId, room.id));
    if (opts.lockConfig)
        await tx
            .update(recExamConfig)
            .set({ lockedAt: new Date(now) })
            .where(and(eq(recExamConfig.editionId, room.editionId), sql`${recExamConfig.lockedAt} is null`));
}

/** What `act()` asked for besides the new state. */
async function jalankanEfek(
    db: Db,
    roomId: number,
    effects: Effect[],
    action: Action,
    pesan: PesanUjian[],
    res: ApiResponse,
) {
    let tutup = false;
    for (const e of effects) {
        if (e.kind === "spin-rest") await roomHooks.spinRest(db, roomId);
        else if (e.kind === "lc-close") {
            await roomHooks.lcClose(db, roomId);
            tutup = true;
        } else if (e.kind === "reroll") await roomHooks.reroll(db, roomId, e.seatId, e.what, e.reason);
    }
    void action;
    if (!tutup) return void antreUjian(res, roomId, pesan);
    // The last frames go out before the sockets are closed, not after the answer.
    await terbitkan(ruangUjian(roomId), pesan as unknown as PesanAliran[]);
    await tutupRuangUjian(roomId);
}

export async function aksiRuang({ req, res, s, db, edisi, p }: Ctx) {
    const b = jsonBody(req);
    const id = Number(b.id);
    if (!idOk(id)) return void tolak(res, "data_salah", 400, { field: "id" });
    if (!AKSI_KONTROL.has(String(b.act)))
        return void tolak(res, MASTER_ACTS.has(String(b.act)) ? "pakai_room_master" : "data_salah", 400, {
            field: "act",
        });
    const alasan = b.act === "reroll" ? (await bacaSetting(db, "konsol")).alasan : null;
    const baca = bacaAksi(b, alasan ?? []);
    if (!baca.ok) return void tolak(res, "data_salah", 400, { field: baca.field });
    const r = await muatRuang(db, edisi.id, id);
    if (!r) return void tolak(res, "tidak_ditemukan", 404);
    const pengawas = await muatPengawas(db, r.room);
    if (!bisaMenonton(p, pengawas, s.nim)) return void tolak(res, "tanpa_hak", 403);
    const now = Date.now();
    const ctx = await konteksAksi(db, edisi.id, r.room, r.slot, pengawas, s.nim, null, now);
    const hasil = act(r.room.state, baca.action, ctx);
    if (!hasil.ok) return void tolak(res, hasil.kode, statusUntuk(hasil.kode));
    const next = hasil.state;
    const { act: namaAksi, seq: _seq, ...params } = baca.action as Action & { seq?: number };
    void _seq;
    const reopenPart = baca.action.act === "reopen" && r.room.state.cur ? r.room.state.cur : null;
    // Extra time after everybody's end sets the part running again: a held seat's credit leaves the gap out.
    const lalu = normalize(r.room.state, now);
    const berakhir = baca.action.act === "seat-time" && lalu.cur && lalu.runs[lalu.cur]?.endedAt;
    try {
        await simpanAksi(
            db,
            r.room,
            next,
            s.nim,
            namaAksi,
            {
                ...params,
                ...(next.cur && { part: next.cur }),
                ...(berakhir && { berakhir }),
                ...(baca.note && { note: baca.note }),
            },
            {
                reopenPart,
                lockConfig: baca.action.act === "start" && !r.room.rehearsal,
            },
            now,
        );
    } catch (e) {
        if (e instanceof Kalah) return void tolak(res, "versi_lama", 409);
        throw e;
    }
    const pesan: PesanUjian[] = [pesanRuang(id, next, now)];
    if (baca.action.act === "seat-time") {
        const a = baca.action;
        const run = next.cur ? next.runs[next.cur] : undefined;
        pesan.push({
            j: "kursi",
            s: a.seatId,
            d: { seq: next.seq, extraMs: run?.extra[String(a.seatId)] ?? 0 },
        });
    }
    if (reopenPart) {
        const sudah = await db.select({ id: recExamSeat.id }).from(recExamSeat).where(eq(recExamSeat.roomId, id));
        for (const x of sudah) pesan.push({ j: "kursi", s: x.id, d: { seq: next.seq, done: {} } });
    }
    if (baca.action.act === "reroll") {
        const a = baca.action;
        pesan.push({
            j: "kursi",
            s: a.seatId,
            d: { seq: next.seq, reroll: { what: a.what, reason: a.reason } },
        });
    }
    await jalankanEfek(db, id, hasil.effects, baca.action, pesan, res);
    res.status(200).json({ ok: true, state: next });
}

export async function aksiMaster({ req, res, s, db, edisi, p }: Ctx) {
    const b = jsonBody(req);
    const id = Number(b.id);
    const nama = String(b.act ?? "");
    if (!idOk(id)) return void tolak(res, "data_salah", 400, { field: "id" });
    if (nama !== "ping" && !MASTER_ACTS.has(nama)) return void tolak(res, "data_salah", 400, { field: "act" });
    const to = nama === "give" ? b.to : undefined;
    if (nama === "give" && !nimOk(to)) return void tolak(res, "data_salah", 400, { field: "to" });
    for (let coba = 0; coba < 3; coba++) {
        const r = await muatRuang(db, edisi.id, id);
        if (!r) return void tolak(res, "tidak_ditemukan", 404);
        const pengawas = await muatPengawas(db, r.room);
        if (!bisaMenonton(p, pengawas, s.nim)) return void tolak(res, "tanpa_hak", 403);
        const now = Date.now();
        if (nama === "ping") {
            if (r.room.state.master?.nim !== s.nim) return void tolak(res, "bukan_master", 403);
            await db
                .update(recExamRoom)
                .set({ masterSeenAt: new Date(now) })
                .where(eq(recExamRoom.id, id));
            return void res.status(200).json({ ok: true, master: r.room.state.master, ask: r.room.state.ask });
        }
        const ctx = await konteksAksi(
            db,
            edisi.id,
            r.room,
            r.slot,
            pengawas,
            s.nim,
            typeof to === "string" ? to : null,
            now,
        );
        const action: Action = nama === "give" ? { act: "give", to: to as string } : ({ act: nama } as Action);
        const hasil = act(r.room.state, action, ctx);
        if (!hasil.ok) return void tolak(res, hasil.kode, statusUntuk(hasil.kode));
        try {
            await simpanAksi(
                db,
                r.room,
                hasil.state,
                s.nim,
                nama,
                nama === "give" ? { to } : null,
                { master: nama === "claim" || nama === "give" },
                now,
            );
        } catch (e) {
            // Someone else wrote first: look again, and the guards say what is true now.
            if (e instanceof Kalah) continue;
            throw e;
        }
        const nm = await namaAsisten(db, [
            ...(hasil.state.master ? [hasil.state.master.nim] : []),
            ...(hasil.state.ask ? [hasil.state.ask.nim] : []),
        ]);
        antreUjian(res, id, [
            pesanRuang(id, hasil.state, now),
            {
                j: "master",
                s: null,
                d: {
                    master: hasil.state.master
                        ? {
                              ...hasil.state.master,
                              nama: nm.get(hasil.state.master.nim)?.nama ?? hasil.state.master.nim,
                              kode: nm.get(hasil.state.master.nim)?.kode ?? "",
                          }
                        : null,
                    ask: hasil.state.ask
                        ? {
                              ...hasil.state.ask,
                              nama: nm.get(hasil.state.ask.nim)?.nama ?? hasil.state.ask.nim,
                              kode: nm.get(hasil.state.ask.nim)?.kode ?? "",
                          }
                        : null,
                },
            },
        ]);
        return void res.status(200).json({ ok: true, master: hasil.state.master, ask: hasil.state.ask });
    }
    tolak(res, "versi_lama", 409);
}
