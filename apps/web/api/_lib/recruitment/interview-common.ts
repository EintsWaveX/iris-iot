/**
 * What every interview action needs: the slots with their examiners, and one CaAs's sheet with the caller's place in it.
 */
// ===== Imports =====

import { and, asc, eq, inArray, isNotNull, ne, or } from "drizzle-orm";
import { getDb, type Db } from "../../../src/lib/db.js";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { bebas } from "../../../src/lib/recruitment/free-mode.js";
import {
    crewOf,
    formOf,
    type IvStage,
    type IvTemplate,
    type LembarStage,
} from "../../../src/lib/recruitment/interview/interview.js";
import { KURSI_KENDALI } from "../../../src/lib/recruitment/rights.js";
import { bolehUbah } from "../../../src/lib/recruitment/settings.js";
import type { Biodata } from "../../../src/lib/recruitment/types.js";
import {
    recAttendance,
    recCandidate,
    recPair,
    recSheet,
    recSheetShared,
    recSlot,
    recSlotAssignment,
    recSlotExaminer,
    recStageResult,
    recStageSent,
    type SheetCase,
} from "../../../src/lib/schema.js";
import { tolak, type ApiResponse } from "../shared/http.js";
import { antre } from "./accounts.js";
import { muatEvents, muatKolam, wajibEdisi } from "./data.js";
import { diHariSusulan, muatMakeupCtx, type MakeupCtx } from "./makeup-offer.js";
import { muatPelaku } from "./rights.js";
import { bacaSetting } from "./settings.js";
import { namaPerNim } from "./tubes-teams.js";

// ===== Types =====

export interface Booth {
    id: number;
    nim: string;
    kode: string | null;
    nama: string;
    kelas: string;
    /** Who examines this CaAs (booth mode) */
    pair: string[];
    /** Who put them here, and Mengajar's code variant */
    via?: string;
    varian?: string | null;
    /** Withdrew, and nobody has taken them off the seat yet */
    mundur?: boolean;
}

export interface SlotCrew {
    id: number;
    room: string;
    startsAt: Date;
    endsAt: Date;
    capacity: number;
    booths: Booth[];
    /** Panel mode: who examines. Booth mode: who stands by. */
    penguji: string[];
    pjOut: string[];
    pjIn: string[];
    /** Jobs only Mengajar has, by key */
    lain: Record<string, string[]>;
    eventId: number | null;
}

export interface Akses {
    t: IvTemplate;
    edisiId: number;
    kandidat: { id: number; nim: string; kode: string | null; bio: Biodata };
    /** Null when the CaAs left the shift after a sheet was sent: the sheet stays */
    tempat: Awaited<ReturnType<typeof tempatKandidat>>;
    /** Who examines them now, or who sent a sheet when they sit nowhere */
    crew: string[];
    penuh: boolean;
    penguji: boolean;
    terkunci: boolean;
    /** The recap of the stage went to the Cutting: its sheets stand still */
    tahap: boolean;
    /** May read what the code variants change */
    varian: boolean;
    /** Mengajar: the reasons that count as an Izin today */
    alasan: string[];
}

// ===== Constants =====

export const ROLES = ["penguji", "pj_luar", "pj_dalam"];

/** A new editing sitting starts when the last edit mark is older than this. */
const SITTING_MS = 10 * 60_000;

// ===== Functions =====

/** Who may read Penilaian: the Ketua, Akademik and Admin seats, and hakPenuh. */
export const bolehNilai = (p: Awaited<ReturnType<typeof muatPelaku>>): boolean =>
    !!p && (p.penuh || (!!p.kursi && ["ketua", "akademik", "admin"].includes(p.kursi.division)));

/** Who may open any sheet to read or fix it (and take back another examiner's): the control seats. */
const bolehSemua = (p: Awaited<ReturnType<typeof muatPelaku>>): boolean =>
    !!p && (p.penuh || (!!p.kursi && (KURSI_KENDALI as readonly string[]).includes(p.kursi.division)));

/** The stages with this sheet. Tubes scores a group on a sheet of its own (recruitment/tubes-scores.ts). */
export const tahapLembar = (v: unknown): v is LembarStage => v === "wawancara" || v === "mengajar";

/** Every slot of a stage with its candidates (in booth order) and its crew. */
export async function muatSlotCrew(db: Db, edisiId: number, stage: LembarStage): Promise<SlotCrew[]> {
    const slots = await db
        .select()
        .from(recSlot)
        .where(and(eq(recSlot.editionId, edisiId), eq(recSlot.stage, stage)))
        .orderBy(asc(recSlot.startsAt), asc(recSlot.room), asc(recSlot.id));
    if (!slots.length) return [];
    const ids = slots.map((s) => s.id);
    const asg = await db
        .select({
            id: recSlotAssignment.id,
            slotId: recSlotAssignment.slotId,
            cid: recCandidate.id,
            via: recSlotAssignment.via,
            varian: recSlotAssignment.varian,
            nim: recCandidate.nim,
            kode: recCandidate.kode,
            bio: recCandidate.biodata,
            status: recCandidate.status,
        })
        .from(recSlotAssignment)
        .innerJoin(recCandidate, eq(recCandidate.id, recSlotAssignment.candidateId))
        .where(and(inArray(recSlotAssignment.slotId, ids), eq(recSlotAssignment.stage, stage)))
        .orderBy(asc(recSlotAssignment.id));
    const nama = await namaPerNim(
        db,
        asg.map((a) => a.nim),
    );
    const ex = await db
        .select()
        .from(recSlotExaminer)
        .where(inArray(recSlotExaminer.slotId, ids))
        .orderBy(asc(recSlotExaminer.pos), asc(recSlotExaminer.asistenNim));
    const pair = await db
        .select()
        .from(recPair)
        .where(inArray(recPair.slotId, ids))
        .orderBy(asc(recPair.pos), asc(recPair.asistenNim));
    return slots.map((s) => ({
        id: s.id,
        room: s.room,
        startsAt: s.startsAt,
        endsAt: s.endsAt,
        capacity: s.capacity,
        booths: asg
            .filter((a) => a.slotId === s.id)
            .map((a) => ({
                id: a.cid,
                nim: a.nim,
                kode: a.kode,
                nama: nama.get(a.nim) ?? a.nim,
                kelas: a.bio.kelas,
                pair: pair.filter((x) => x.slotId === s.id && x.candidateId === a.cid).map((x) => x.asistenNim),
                via: a.via,
                varian: a.varian,
                mundur: a.status === "withdrawn",
            })),
        penguji: ex.filter((e) => e.slotId === s.id && e.role === "penguji").map((e) => e.asistenNim),
        pjOut: ex.filter((e) => e.slotId === s.id && e.role === "pj_luar").map((e) => e.asistenNim),
        pjIn: ex.filter((e) => e.slotId === s.id && e.role === "pj_dalam").map((e) => e.asistenNim),
        lain: ex
            .filter((e) => e.slotId === s.id && !ROLES.includes(e.role))
            .reduce<Record<string, string[]>>(
                (out, e) => ({ ...out, [e.role]: [...(out[e.role] ?? []), e.asistenNim] }),
                {},
            ),
        eventId: s.eventId,
    }));
}

/** The slot a candidate sits in for a stage, the booth index and the examiners of that booth. */
export async function tempatKandidat(db: Db, edisiId: number, stage: LembarStage, kandidatId: number, t: IvTemplate) {
    const semua = await muatSlotCrew(db, edisiId, stage);
    for (const s of semua) {
        const i = s.booths.findIndex((b) => b.id === kandidatId);
        if (i >= 0) return { slot: s, index: i, crew: crewOf(s, s.booths[i], t) };
    }
    return null;
}

export const kodeMap = async (db: Db): Promise<Map<string, string>> =>
    new Map((await muatKolam(db)).map((a) => [a.nim, a.kode]));

/**
 * When each CaAs came to the session they sit in now. An arrival belongs to its event: who came on the first day and was
 * moved to the Susulan has not come there yet.
 */
export async function muatTiba(
    db: Db,
    edisiId: number,
    stage: LembarStage,
    duduk: readonly { id: number; eventId: number | null }[],
): Promise<Map<number, string>> {
    const acara = (await muatEvents(db, edisiId)).filter((e) => e.stage === stage).map((e) => e.id);
    if (!duduk.length || !acara.length) return new Map();
    const rows = await db
        .select({ id: recAttendance.candidateId, event: recAttendance.eventId, at: recAttendance.at })
        .from(recAttendance)
        .where(
            and(
                inArray(
                    recAttendance.candidateId,
                    duduk.map((x) => x.id),
                ),
                inArray(recAttendance.eventId, acara),
                // A test scan (via "uji", from the QR wall's test mode) is never real attendance
                ne(recAttendance.via, "uji"),
            ),
        )
        .orderBy(asc(recAttendance.at));
    return new Map(
        duduk.flatMap((x) => {
            const r = rows.find((y) => y.id === x.id && (x.eventId === null || y.event === x.eventId));
            return r ? [[x.id, r.at.toISOString()] as const] : [];
        }),
    );
}

/** The case a page shows: one that led to the Susulan is behind them once they sit there. */
export const kasusTampil = (info: SheetCase | null | undefined, ctx: MakeupCtx, startsAt: Date) =>
    info && !(info.status === "susulan" && diHariSusulan(ctx, startsAt))
        ? { kind: info.kind, minutes: info.minutes, why: info.why, status: info.status }
        : null;

/** A locked stage closes its sheets for writing; free mode (Mode Latihan) keeps them open. */
export const sheetTertutup = (tulis: boolean, terkunci: boolean): boolean => tulis && terkunci && !bebas();

/** A sheet goes in only when no level is missing; free mode lets it go as it is. */
export const sheetBolehKirim = (kurang: readonly unknown[]): boolean => kurang.length === 0 || bebas();

/** The CaAs's seat and what this person may do with the sheet; answers the refusal itself. */
export async function bukaAkses(
    res: ApiResponse,
    s: SessionPayload,
    stageRaw: unknown,
    idRaw: unknown,
    tulis: boolean,
    /** Mengajar: PJ Shift, the attendance keepers and who plots may record who came */
    datang = false,
): Promise<Akses | null> {
    if (!tahapLembar(stageRaw)) {
        tolak(res, "data_salah", 400);
        return null;
    }
    const id = Number(idRaw);
    if (!Number.isInteger(id) || id <= 0) {
        tolak(res, "data_salah", 400);
        return null;
    }
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return null;
    const p = await muatPelaku(db, edisi.id, s.nim);
    const [k] = await db
        .select({
            id: recCandidate.id,
            nim: recCandidate.nim,
            kode: recCandidate.kode,
            bio: recCandidate.biodata,
        })
        .from(recCandidate)
        .where(and(eq(recCandidate.id, id), eq(recCandidate.editionId, edisi.id)))
        .limit(1);
    if (!k) {
        tolak(res, "kandidat_tidak_ada", 404);
        return null;
    }
    const t = await bacaSetting(db, stageRaw);
    const tempat = await tempatKandidat(db, edisi.id, stageRaw, k.id, t);
    const [bersama] = await db
        .select({ form: recSheetShared.form })
        .from(recSheetShared)
        .where(and(eq(recSheetShared.candidateId, k.id), eq(recSheetShared.stage, stageRaw)))
        .limit(1);
    // Who sent a sheet keeps it, also after somebody took their place or the CaAs left the shift; a sheet taken back
    // is no longer sent, but it bears the mark of having been.
    const kirim = tempat?.crew.includes(s.nim)
        ? []
        : (
              await db
                  .select({ nim: recSheet.graderNim })
                  .from(recSheet)
                  .where(
                      and(
                          eq(recSheet.candidateId, k.id),
                          eq(recSheet.stage, stageRaw),
                          or(isNotNull(recSheet.sentAt), isNotNull(recSheet.editedAt)),
                      ),
                  )
          ).map((x) => x.nim);
    const crew = tempat?.crew ?? kirim;
    const penguji = crew.includes(s.nim) || kirim.includes(s.nim);
    const penuh = bolehSemua(p);
    const pencatat =
        datang &&
        stageRaw === "mengajar" &&
        (!!p?.hak.attendance || !!p?.hak.plotPengawas || !!tempat?.slot.pjOut.includes(s.nim));
    if ((!tempat && !kirim.length && !bersama) || (!penguji && !penuh && !pencatat)) {
        tolak(res, "tanpa_hak", 403);
        return null;
    }
    const [hasil] = await db
        .select({ locked: recStageResult.locked })
        .from(recStageResult)
        .where(and(eq(recStageResult.candidateId, k.id), eq(recStageResult.stage, stageRaw)))
        .limit(1);
    const terkunci = !!hasil?.locked;
    if (sheetTertutup(tulis, terkunci)) {
        tolak(res, "terkunci", 409);
        return null;
    }
    const tahap = await tahapTerkirim(db, edisi.id, stageRaw);
    if (tulis && tahap) {
        tolak(res, "tahap_terkirim", 409);
        return null;
    }
    return {
        t: formOf(t, bersama?.form),
        edisiId: edisi.id,
        kandidat: k,
        tempat,
        crew,
        penuh,
        penguji,
        terkunci,
        tahap,
        varian: !!tempat?.crew.includes(s.nim) || bolehUbah("varian", p),
        alasan: t.ajar?.alasan.map((x) => x.key) ?? [],
    };
}

/** The recap of this stage is with the Cutting. */
export const tahapTerkirim = async (db: Pick<Db, "select">, edisiId: number, stage: IvStage): Promise<boolean> =>
    (
        await db
            .select({ at: recStageSent.sentAt })
            .from(recStageSent)
            .where(and(eq(recStageSent.editionId, edisiId), eq(recStageSent.stage, stage)))
    ).length > 0;

/** Whether anybody's result of this stage is locked in the Cutting. */
export const adaTerkunci = async (db: Pick<Db, "select">, edisiId: number, stage: IvStage): Promise<boolean> =>
    (
        await db
            .select({ id: recStageResult.id })
            .from(recStageResult)
            .innerJoin(recCandidate, eq(recCandidate.id, recStageResult.candidateId))
            .where(
                and(
                    eq(recCandidate.editionId, edisiId),
                    eq(recStageResult.stage, stage),
                    eq(recStageResult.locked, true),
                ),
            )
            .limit(1)
    ).length > 0;

/** Sending or opening a sheet, recording a case and sending the recap of a stage happen one after another. */
export const antreTahap = (tx: Pick<Db, "execute">, edisiId: number, stage: IvStage) =>
    antre(tx, `rec-tahap:${edisiId}:${stage}`);

/**
 * The edit mark of a sheet changed after it was sent: when, and how many sittings. Typing for ten minutes is
 * one sitting (autosave must not count each keystroke), coming back later is another.
 */
export function tandaiEdit(
    prev: { editedAt: Date | null; editCount: number },
    now: Date,
): { editedAt: Date; editCount: number } {
    const baru = !prev.editedAt || now.getTime() - prev.editedAt.getTime() > SITTING_MS;
    return { editedAt: now, editCount: prev.editCount + (baru ? 1 : 0) };
}

/** Whether the CaAs has their seat in the Susulan. */
export async function duduksusulan(a: Akses, stage: LembarStage): Promise<boolean> {
    if (!a.tempat) return false;
    const ctx = await muatMakeupCtx(getDb(), a.edisiId, stage as Parameters<typeof muatMakeupCtx>[2]);
    return diHariSusulan(ctx, a.tempat.slot.startsAt);
}
