/**
 * What the Tubes files of the Panitia share: the plotting (groups and their tables), the refusals and the plotting right.
 */
// ===== Imports =====

import { and, asc, eq, inArray, ne } from "drizzle-orm";
import type { SessionPayload } from "../../../src/lib/auth.js";
import type { Db } from "../../../src/lib/db.js";
import type { TubesBoardTable, TubesGalat } from "../../../src/lib/recruitment/tubes/api.js";
import { jamGiliran, masalahPlot, type Hadir } from "../../../src/lib/recruitment/tubes/scores.js";
import { eventStart, presentasiEvent } from "../../../src/lib/recruitment/tubes/tubes.js";
import type { RecError, RecEvent } from "../../../src/lib/recruitment/types.js";
import { recAttendance, recSlot, recSlotAssignment, recTeamExaminer } from "../../../src/lib/schema.js";
import { tolak, type ApiResponse } from "../shared/http.js";
import { antreTahap } from "./interview-common.js";
import { muatPelaku, wajibHak } from "./rights.js";
import { bacaSetting } from "./settings.js";
import { joined, type Tim } from "./tubes-teams.js";
import { muatKonteks, muatState, type Konteks } from "./tubes.js";
import { textIn } from "../../../src/lib/guards.js";

// ===== Functions =====

export const nomor = (v: unknown): number | null => {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : null;
};

/** A group size Panitia set: 1 to 8, or null to follow the Akademik's range; undefined when it is not a size. */
export const ukuran = (v: unknown): number | null | undefined =>
    v === undefined || v === null
        ? null
        : typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 8
          ? v
          : undefined;

/** The Presentasi tables: the slots of stage tubes (the presentation event's), each with its teams in order. */
export async function muatMeja(
    c: Konteks,
    tims: readonly Tim[],
): Promise<(Omit<TubesBoardTable, "lewat"> & { ids: number[] })[]> {
    const slots = await c.db
        .select()
        .from(recSlot)
        .where(and(eq(recSlot.editionId, c.edisiId), eq(recSlot.stage, "tubes")))
        .orderBy(asc(recSlot.id));
    if (!slots.length) return [];
    const asg = await c.db
        .select()
        .from(recSlotAssignment)
        .where(
            and(
                inArray(
                    recSlotAssignment.slotId,
                    slots.map((s) => s.id),
                ),
                eq(recSlotAssignment.stage, "tubes"),
            ),
        )
        .orderBy(asc(recSlotAssignment.id));
    const timDariPemimpin = new Map(tims.map((t) => [t.team.leaderId, t.team.id]));
    return slots.map((s) => {
        const ids = asg
            .filter((a) => a.slotId === s.id)
            .map((a) => timDariPemimpin.get(a.candidateId))
            .filter((x): x is number => x !== undefined);
        return {
            slotId: s.id,
            room: s.room,
            startsAt: s.startsAt.toISOString(),
            endsAt: s.endsAt.toISOString(),
            capacity: s.capacity,
            teamIds: ids,
            ids,
        };
    });
}

/** The hours of the Presentasi, and how many turns of a table fit in them. */
export async function waktuMeja(db: Db, pres: Omit<RecEvent, "id" | "sort" | "versi">) {
    const { minutes, jeda } = await bacaSetting(db, "tubesNilai");
    const mulai = eventStart(pres);
    const akhir = new Date(`${pres.startsOn}T${pres.dayEnd ?? "21:00"}:00+07:00`);
    const menit = (akhir.getTime() - mulai.getTime()) / 60_000;
    const giliran = Math.max(1, Math.floor((menit + jeda) / (minutes + jeda)));
    return {
        giliran,
        mulai,
        akhir: new Date(mulai.getTime() + (giliran * (minutes + jeda) - jeda) * 60_000),
    };
}

/** The Presentasi moved in the Kalender: its tables, and so every turn, move along. */
export async function geserMeja(db: Db, edisiId: number, pres: Parameters<typeof waktuMeja>[1]) {
    const { giliran, mulai, akhir } = await waktuMeja(db, pres);
    await db
        .update(recSlot)
        .set({ startsAt: mulai, endsAt: akhir, capacity: giliran })
        .where(and(eq(recSlot.editionId, edisiId), eq(recSlot.stage, "tubes")));
}

/** Every write on groups, topics and the order: one after the other, each on what is there by then. */
export const tulis = <X>(c: Konteks, f: (tx: Db) => Promise<X>): Promise<X> =>
    c.db.transaction(async (tx) => {
        await antreTahap(tx, c.edisiId, "tubes");
        return f(tx as unknown as Db);
    });

/** Why a write was refused; `tolakan` answers it. */
export class Tolak {
    constructor(
        readonly kode: RecError | TubesGalat,
        readonly status = 409,
        readonly extra: Record<string, unknown> = {},
    ) {}
}

export const tidakAda = () => new Tolak("tidak_ada", 404);

export const dataSalah = (field: string) => new Tolak("data_salah", 400, { field });

export const jawabTolak = (res: ApiResponse, t: Tolak) => tolak(res, t.kode, t.status, t.extra);

/** Everything about the evening: whose turn is when, who examines whom, who came, and what is still wrong with it. */
export async function muatPlot(c: Konteks, tims: readonly Tim[]) {
    const pres = presentasiEvent(c.events);
    const [meja, aturan, penguji, scan, state] = await Promise.all([
        muatMeja(c, tims),
        bacaSetting(c.db, "tubesNilai"),
        tims.length
            ? c.db
                  .select()
                  .from(recTeamExaminer)
                  .where(
                      inArray(
                          recTeamExaminer.teamId,
                          tims.map((t) => t.team.id),
                      ),
                  )
                  .orderBy(asc(recTeamExaminer.pos))
            : [],
        pres
            ? c.db
                  .select({ id: recAttendance.candidateId })
                  .from(recAttendance)
                  .where(and(eq(recAttendance.eventId, pres.id), ne(recAttendance.via, "uji")))
            : [],
        muatState(c.db, c.edisiId),
    ]);
    const datang = new Set(scan.map((x) => x.id));
    const grup = new Map(
        tims.map((t) => {
            const m = meja.find((x) => x.teamIds.includes(t.team.id));
            const pos = m ? m.teamIds.indexOf(t.team.id) : 0;
            return [
                t.team.id,
                {
                    penguji: penguji.filter((x) => x.teamId === t.team.id).map((x) => x.asistenNim),
                    meja: m ? { slotId: m.slotId, pos, room: m.room } : null,
                    giliran: m ? jamGiliran(new Date(m.startsAt), pos, aturan) : null,
                },
            ] as const;
        }),
    );
    return {
        meja,
        aturan,
        grup,
        hadir: (m: { id: number; hadir: Hadir | null }): Hadir | null => m.hadir ?? (datang.has(m.id) ? "hadir" : null),
        kunci: state?.plotLockedAt ? { at: state.plotLockedAt, by: state.plotLockedBy ?? "" } : null,
        masalah: masalahPlot(
            tims.filter((t) => joined(t).length).map((t) => ({ id: t.team.id, ...grup.get(t.team.id)! })),
            aturan.penguji,
        ),
    };
}

/** The order and the examiners stand still once the plotting is locked. */
export const plotTerkunci = async (tx: Db, edisiId: number) =>
    (await muatState(tx, edisiId))?.plotLockedAt ? new Tolak("terkunci") : null;

export async function wajibHakPlot(res: ApiResponse, s: SessionPayload) {
    const c = await muatKonteks(res);
    if (!c) return null;
    const p = await muatPelaku(c.db, c.edisiId, s.nim);
    if (!wajibHak(res, p, "plotting")) return null;
    return c;
}
