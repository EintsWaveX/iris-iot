/**
 * The Presentasi tables and their order, and the Ketua's own score in place of a group's.
 */
// ===== Imports =====

import { and, asc, eq, inArray, or } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import type { Db } from "../../../src/lib/db.js";
import { dealTeams, presentasiEvent } from "../../../src/lib/recruitment/tubes/tubes.js";
import { recSlot, recSlotAssignment, recTeam } from "../../../src/lib/schema.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatPelaku, wajibHak } from "./rights.js";
import {
    jawabTolak,
    muatMeja,
    nomor,
    plotTerkunci,
    tidakAda,
    Tolak,
    tulis,
    wajibHakPlot,
    waktuMeja,
} from "./tubes-common.js";
import { textIn } from "../../../src/lib/guards.js";
import { joined, muatTim } from "./tubes-teams.js";
import { muatKonteks } from "./tubes.js";

// ===== Helpers =====

const waktuIso = (v: unknown): Date | null => {
    if (typeof v !== "string") return null;
    const d = new Date(v);
    return Number.isFinite(d.getTime()) ? d : null;
};

const muatSlotMeja = (db: Db, edisiId: number) =>
    db
        .select()
        .from(recSlot)
        .where(and(eq(recSlot.editionId, edisiId), eq(recSlot.stage, "tubes")))
        .orderBy(asc(recSlot.id));

/** Seats groups at a table in this order, taking them away from any other. */
async function dudukkan(tx: Db, slotId: number, leaders: number[], nim: string) {
    await tx
        .delete(recSlotAssignment)
        .where(
            and(
                eq(recSlotAssignment.stage, "tubes"),
                or(
                    eq(recSlotAssignment.slotId, slotId),
                    leaders.length ? inArray(recSlotAssignment.candidateId, leaders) : undefined,
                ),
            ),
        );
    // One by one: the turn is the order of the ids.
    for (const candidateId of leaders)
        await tx.insert(recSlotAssignment).values({ slotId, candidateId, stage: "tubes", via: "panitia", by: nim });
}

// ===== Handlers =====

export async function handleOverride(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const teamId = nomor(b.teamId);
    const note = textIn(b.note, 300);
    const until = b.until === undefined || b.until === null ? null : waktuIso(b.until);
    if (!teamId) return void tolak(res, "data_salah", 400, { field: "teamId" });
    // The note is required: why this team may still send.
    if (!note || note.length < 5) return void tolak(res, "data_salah", 400, { field: "note" });
    if (b.until !== undefined && b.until !== null && !until)
        return void tolak(res, "data_salah", 400, { field: "until" });
    const c = await muatKonteks(res);
    if (!c) return;
    const p = await muatPelaku(c.db, c.edisiId, s.nim);
    if (!wajibHak(res, p, "cuttingLock")) return;
    const r = await c.db
        .update(recTeam)
        .set({ overrideNote: note, overrideBy: s.nim, overrideUntil: until, overrideAt: new Date() })
        .where(and(eq(recTeam.id, teamId), eq(recTeam.editionId, c.edisiId)))
        .returning({ id: recTeam.id });
    if (!r.length) return void tolak(res, "tidak_ada", 404);
    await writeAudit(s.nim, "rec_tubes_izin", { teamId, until: until?.toISOString() ?? null, note });
    res.status(200).json({ ok: true });
}

export async function handleOverrideHapus(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const teamId = nomor(jsonBody(req).teamId);
    if (!teamId) return void tolak(res, "data_salah", 400, { field: "teamId" });
    const c = await muatKonteks(res);
    if (!c) return;
    const p = await muatPelaku(c.db, c.edisiId, s.nim);
    if (!wajibHak(res, p, "cuttingLock")) return;
    await c.db
        .update(recTeam)
        .set({ overrideNote: null, overrideBy: null, overrideUntil: null, overrideAt: null })
        .where(and(eq(recTeam.id, teamId), eq(recTeam.editionId, c.edisiId)));
    await writeAudit(s.nim, "rec_tubes_izin_hapus", { teamId });
    res.status(200).json({ ok: true });
}

/** Sets how many tables there are (slots of stage tubes) and their hours; what stands at the others stays. */
export async function handleMejaBuat(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const n = Number(jsonBody(req).tables);
    if (!Number.isInteger(n) || n < 1 || n > 12) return void tolak(res, "data_salah", 400, { field: "tables" });
    const c = await wajibHakPlot(res, s);
    if (!c) return;
    const pres = presentasiEvent(c.events);
    if (!pres) return void tolak(res, "tidak_ada", 404);
    const { giliran, mulai, akhir } = await waktuMeja(c.db, pres);
    const isi = { eventId: pres.id, startsAt: mulai, endsAt: akhir, capacity: giliran };
    const r = await tulis(c, async (tx) => {
        const kunci = await plotTerkunci(tx, c.edisiId);
        if (kunci) return kunci;
        const ada = await muatSlotMeja(tx, c.edisiId);
        const lebih = ada.slice(n).map((x) => x.id);
        if (lebih.length) {
            const terisi = await tx
                .selectDistinct({ id: recSlotAssignment.slotId })
                .from(recSlotAssignment)
                .where(inArray(recSlotAssignment.slotId, lebih));
            if (terisi.length)
                return new Tolak("meja_terisi", 409, {
                    meja: ada.filter((x) => terisi.some((y) => y.id === x.id)).map((x) => x.room),
                });
            await tx.delete(recSlot).where(inArray(recSlot.id, lebih));
        }
        if (ada.length)
            await tx
                .update(recSlot)
                .set(isi)
                .where(and(eq(recSlot.editionId, c.edisiId), eq(recSlot.stage, "tubes")));
        for (let i = ada.length; i < n; i++)
            await tx.insert(recSlot).values({ ...isi, editionId: c.edisiId, stage: "tubes", room: `Meja ${i + 1}` });
        return null;
    });
    if (r) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_tubes_meja", { tables: n, turns: giliran });
    res.status(200).json({ ok: true, turns: giliran });
}

/** Deals every team (with a joined member) over the tables, replacing the order. */
export async function handleUrutanBagi(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const c = await wajibHakPlot(res, s);
    if (!c) return;
    const r = await tulis(c, async (tx) => {
        const kunci = await plotTerkunci(tx, c.edisiId);
        if (kunci) return kunci;
        const slots = await muatSlotMeja(tx, c.edisiId);
        if (!slots.length) return tidakAda();
        const tims = (await muatTim(tx, c.edisiId)).filter((t) => joined(t).length > 0);
        const bagi = dealTeams(
            tims.map((t) => t.team.leaderId),
            slots.length,
            Math.random,
        );
        for (const [i, x] of slots.entries()) await dudukkan(tx, x.id, bagi[i], s.nim);
        return { teams: tims.length, tables: slots.length };
    });
    if (r instanceof Tolak) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_tubes_urutan_bagi", r);
    res.status(200).json({ ok: true });
}

/** Sets one table's order: the teams in turn. A team named here leaves any other table. `dari` is the order the page showed. */
export async function handleUrutanAtur(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const slotId = nomor(b.slotId);
    const daftar = (v: unknown) => {
        const ids = Array.isArray(v) ? v.map(nomor) : [null];
        return ids.some((x) => !x) || new Set(ids).size !== ids.length ? null : (ids as number[]);
    };
    const [ids, dari] = [daftar(b.teamIds), daftar(b.dari)];
    if (!slotId || !ids || !dari) return void tolak(res, "data_salah", 400);
    const c = await wajibHakPlot(res, s);
    if (!c) return;
    const r = await tulis(c, async (tx) => {
        const kunci = await plotTerkunci(tx, c.edisiId);
        if (kunci) return kunci;
        const tims = await muatTim(tx, c.edisiId);
        const meja = (await muatMeja({ ...c, db: tx }, tims)).find((m) => m.slotId === slotId);
        const lead = ids.map((id) => tims.find((t) => t.team.id === id)?.team.leaderId);
        if (!meja || lead.some((x) => x === undefined)) return tidakAda();
        if (meja.teamIds.join() !== dari.join()) return new Tolak("berubah");
        await dudukkan(tx, slotId, lead as number[], s.nim);
        return null;
    });
    if (r) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_tubes_urutan", { slotId, teams: ids.length });
    res.status(200).json({ ok: true });
}
