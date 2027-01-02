/**
 * Who examines which slot, and an examiner's own list.
 *
 * GET  iv-crew?stage=   slots with each CaAs's pair, the PJ, and the pool to pick from
 * POST iv-pair          { stage, pairs: [{ slotId, id, nims, dari? }] }  plotPengawas (Ketua, Akademik)
 * POST iv-crew-set      { stage, slotIds, role, nims }  the PJ, who stands by, or a teaching panel
 * POST iv-standin       { stage, slotId, from }  the inside PJ takes the seat of an examiner who did not come
 * GET  iv-mine?stage=   my slots, the booths and the sheet states
 */
// ===== Imports =====

import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "../../../src/lib/db.js";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { crewOf, examinersOf, rolesIn, type LembarStage } from "../../../src/lib/recruitment/interview/interview.js";
import {
    recCommittee,
    recPair,
    recSheet,
    recSheetShared,
    recSlot,
    recSlotAssignment,
    recSlotExaminer,
} from "../../../src/lib/schema.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatKolam, wajibEdisi } from "./data.js";
import { kasusTampil, kodeMap, muatSlotCrew, muatTiba, ROLES, tahapLembar, type SlotCrew } from "./interview-common.js";
import { muatMakeupCtx } from "./makeup-offer.js";
import { anggotaPanitia, muatPelaku, wajibHak } from "./rights.js";
import { bacaSetting } from "./settings.js";

// ===== Constants =====

const MAX_PAIR = 8;

// ===== Helpers =====

/** Whether each CaAs of these slots came, and the case that was recorded (Mengajar). */
async function muatTanda(db: Db, edisiId: number, stage: LembarStage, slots: readonly SlotCrew[]) {
    const duduk = slots.flatMap((x) => x.booths.map((b) => ({ id: b.id, eventId: x.eventId, startsAt: x.startsAt })));
    const [tiba, ctx, lembar] = await Promise.all([
        muatTiba(db, edisiId, stage, duduk),
        muatMakeupCtx(db, edisiId, stage as Parameters<typeof muatMakeupCtx>[2]),
        duduk.length
            ? db
                  .select({ id: recSheetShared.candidateId, info: recSheetShared.caseInfo })
                  .from(recSheetShared)
                  .where(
                      and(
                          inArray(
                              recSheetShared.candidateId,
                              duduk.map((x) => x.id),
                          ),
                          eq(recSheetShared.stage, stage),
                      ),
                  )
            : [],
    ]);
    return new Map(
        duduk.map((x) => [
            x.id,
            {
                here: tiba.get(x.id) ?? null,
                case: kasusTampil(lembar.find((r) => r.id === x.id)?.info, ctx, x.startsAt),
            },
        ]),
    );
}

// ===== Handlers =====

export async function handleCrew(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const stage = String(req.query?.stage ?? "");
    if (!tahapLembar(stage)) return void tolak(res, "data_salah", 400);
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!anggotaPanitia(p)) return void tolak(res, "tanpa_hak", 403);
    const t = await bacaSetting(db, stage);
    const [slots, pool, seats] = await Promise.all([
        muatSlotCrew(db, edisi.id, stage),
        muatKolam(db),
        db
            .select({ nim: recCommittee.asistenNim, division: recCommittee.division })
            .from(recCommittee)
            .where(eq(recCommittee.editionId, edisi.id)),
    ]);
    // Mengajar keeps the arrivals on the same page.
    const tanda = t.ajar ? await muatTanda(db, edisi.id, stage, slots) : null;
    // The pool chips wear their division's colour (the mockup's Penguji card).
    const divisi = new Map(seats.map((x) => [x.nim, x.division]));
    return void res.status(200).json({
        ok: true,
        template: {
            mode: t.mode,
            per: t.per,
            pjOut: t.pjOut,
            pjIn: t.pjIn,
            minutes: t.minutes,
            maxMinutes: t.maxMinutes,
            gap: t.gap,
            late: t.late,
            ...(t.ajar && {
                excuse: t.excuse,
                ajar: {
                    peran: t.ajar.peran,
                    varian: t.ajar.varian,
                    alasan: t.ajar.alasan,
                    bukti: t.ajar.bukti,
                },
            }),
        },
        slots: slots.map((x) => ({
            ...x,
            startsAt: x.startsAt.toISOString(),
            endsAt: x.endsAt.toISOString(),
            booths: x.booths.map((b) => ({ ...b, ...tanda?.get(b.id) })),
        })),
        pool: pool.map((x) => ({ ...x, div: divisi.get(x.nim) ?? null })),
    });
}

/**
 * Who stands by, or is PJ, over some rooms: { stage, slotIds, role, nims } sets the whole list,
 * { …, tambah, lepas } changes single names, so two people at work never undo each other.
 */
export async function handleCrewSet(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    if (!tahapLembar(b.stage)) return void tolak(res, "data_salah", 400);
    const slotIds = Array.isArray(b.slotIds)
        ? [...new Set(b.slotIds.map(Number))].filter((n) => Number.isInteger(n) && n > 0)
        : [];
    const nama = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
    const ubah = !Array.isArray(b.nims);
    const lepas = new Set(nama(b.lepas));
    const nims = nama(ubah ? b.tambah : b.nims);
    if (!slotIds.length || slotIds.length > 20 || nims.length > 40) return void tolak(res, "data_salah", 400);
    if (ubah && !nims.length && !lepas.size) return void tolak(res, "data_salah", 400);
    if (new Set(nims).size !== nims.length) return void tolak(res, "data_salah", 400, { field: "nims" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "plotPengawas")) return;
    const slots = await db
        .select({ id: recSlot.id })
        .from(recSlot)
        .where(and(eq(recSlot.editionId, edisi.id), eq(recSlot.stage, b.stage), inArray(recSlot.id, slotIds)));
    if (slots.length !== slotIds.length) return void tolak(res, "slot_tidak_ada", 404);
    const kolam = new Set((await muatKolam(db)).map((a) => a.nim));
    if (nims.some((n) => !kolam.has(n))) return void tolak(res, "bukan_asisten", 400);
    const role = String(b.role);
    const peranSendiri = (await bacaSetting(db, b.stage)).ajar?.peran ?? [];
    if (!ROLES.includes(role) && !peranSendiri.some((x) => x.key === role))
        return void tolak(res, "data_salah", 400, { field: "role" });
    await db.transaction(async (tx) => {
        await tx
            .select({ id: recSlot.id })
            .from(recSlot)
            .where(inArray(recSlot.id, slotIds))
            .orderBy(asc(recSlot.id))
            .for("update");
        const peran = and(inArray(recSlotExaminer.slotId, slotIds), eq(recSlotExaminer.role, role));
        const ada = ubah ? await tx.select().from(recSlotExaminer).where(peran).orderBy(asc(recSlotExaminer.pos)) : [];
        await tx.delete(recSlotExaminer).where(peran);
        const baris = slotIds.flatMap((slotId) => {
            const tetap = ada.filter((x) => x.slotId === slotId && !lepas.has(x.asistenNim));
            return [...new Set([...tetap.map((x) => x.asistenNim), ...nims])].map((nim, pos) => ({
                slotId,
                asistenNim: nim,
                role,
                pos,
            }));
        });
        if (baris.length) await tx.insert(recSlotExaminer).values(baris);
    });
    await writeAudit(s.nim, "rec_iv_crew", {
        stage: b.stage,
        slotIds,
        role,
        ...(ubah ? { tambah: nims, lepas: [...lepas] } : { nims }),
    });
    return void res.status(200).json({ ok: true });
}

/**
 * Who examines which CaAs, whole pairs at a time: { stage, pairs: [{ slotId, id, nims, dari? }] }. Moving or
 * swapping somebody between two CaAs is one request, so it is all there or not at all. `dari` is the pair the
 * screen showed; another one by now is refused.
 */
export async function handlePair(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    if (!tahapLembar(b.stage) || !Array.isArray(b.pairs) || !b.pairs.length || b.pairs.length > 40)
        return void tolak(res, "data_salah", 400);
    const stage = b.stage;
    const daftar = (v: unknown) => (Array.isArray(v) ? v.map(String) : null);
    const pairs = (b.pairs as Record<string, unknown>[]).map((x) => ({
        slotId: Number(x?.slotId),
        id: Number(x?.id),
        nims: daftar(x?.nims),
        dari: x?.dari === undefined ? undefined : daftar(x.dari),
    }));
    const bulat = (n: number) => Number.isInteger(n) && n > 0;
    if (
        pairs.some((x) => !bulat(x.slotId) || !bulat(x.id) || !x.nims || x.dari === null) ||
        pairs.some((x) => x.nims!.length > MAX_PAIR || new Set(x.nims).size !== x.nims!.length)
    )
        return void tolak(res, "data_salah", 400, { field: "nims" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "plotPengawas")) return;
    const t = await bacaSetting(db, stage);
    if (t.mode === "panel") return void tolak(res, "data_salah", 400, { field: "stage" });
    const kolam = new Set((await muatKolam(db)).map((a) => a.nim));
    if (pairs.some((x) => x.nims!.some((n) => !kolam.has(n)))) return void tolak(res, "bukan_asisten", 400);
    const slotIds = [...new Set(pairs.map((x) => x.slotId))].sort((a, c) => a - c);
    const gagal = await db.transaction(async (tx) => {
        // The slots in one order, so two people changing the same shift wait for each other.
        const slots = await tx
            .select({ id: recSlot.id })
            .from(recSlot)
            .where(and(eq(recSlot.editionId, edisi.id), eq(recSlot.stage, stage), inArray(recSlot.id, slotIds)))
            .orderBy(asc(recSlot.id))
            .for("update");
        if (slots.length !== slotIds.length) return ["slot_tidak_ada", 404] as const;
        const duduk = await tx
            .select({ slotId: recSlotAssignment.slotId, id: recSlotAssignment.candidateId })
            .from(recSlotAssignment)
            .where(inArray(recSlotAssignment.slotId, slotIds));
        if (pairs.some((x) => !duduk.some((d) => d.slotId === x.slotId && d.id === x.id)))
            return ["kandidat_tidak_ada", 404] as const;
        const kini = await tx
            .select()
            .from(recPair)
            .where(inArray(recPair.slotId, slotIds))
            .orderBy(asc(recPair.pos), asc(recPair.asistenNim));
        // Every check before the first write: a refusal here still ends in a commit.
        const adaDi = (x: (typeof pairs)[number]) =>
            kini.filter((r) => r.slotId === x.slotId && r.candidateId === x.id).map((r) => r.asistenNim);
        if (pairs.some((x) => x.dari && x.dari.join() !== adaDi(x).join())) return ["berubah", 409] as const;
        for (const x of pairs) {
            await tx.delete(recPair).where(and(eq(recPair.slotId, x.slotId), eq(recPair.candidateId, x.id)));
            if (x.nims!.length)
                await tx.insert(recPair).values(
                    x.nims!.map((asistenNim, pos) => ({
                        slotId: x.slotId,
                        candidateId: x.id,
                        asistenNim,
                        pos,
                    })),
                );
        }
        return null;
    });
    if (gagal) return void tolak(res, gagal[0], gagal[1]);
    await writeAudit(s.nim, "rec_iv_pasangan", {
        stage,
        pairs: pairs.map(({ slotId, id, nims }) => ({ slotId, id, nims })),
    });
    return void res.status(200).json({ ok: true });
}

/**
 * Gantikan Pewawancara: an examiner suddenly does not show, and the PJ who sits inside the room takes their
 * seat (same position, so the booth and the partner stay as they were). Only that slot's inside PJ may do it;
 * one who excused themselves the day before is replaced in Plotting instead.
 */
export async function handleStandIn(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const slotId = Number(b.slotId);
    const from = typeof b.from === "string" ? b.from : "";
    if (!tahapLembar(b.stage) || !Number.isInteger(slotId) || slotId <= 0 || !from)
        return void tolak(res, "data_salah", 400);
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const [slot] = await db
        .select({ id: recSlot.id })
        .from(recSlot)
        .where(and(eq(recSlot.id, slotId), eq(recSlot.editionId, edisi.id), eq(recSlot.stage, b.stage)));
    if (!slot) return void tolak(res, "slot_tidak_ada", 404);
    const t = await bacaSetting(db, b.stage);
    const crew = await db.select().from(recSlotExaminer).where(eq(recSlotExaminer.slotId, slotId));
    // A pair stays behind when its CaAs moves away; only who still sits here counts.
    const pair = await db
        .select({ asistenNim: recPair.asistenNim })
        .from(recPair)
        .innerJoin(
            recSlotAssignment,
            and(eq(recSlotAssignment.slotId, recPair.slotId), eq(recSlotAssignment.candidateId, recPair.candidateId)),
        )
        .where(eq(recPair.slotId, slotId));
    const menguji =
        t.mode === "panel"
            ? crew.filter((x) => x.role === "penguji").map((x) => x.asistenNim)
            : pair.map((x) => x.asistenNim);
    const dalam = crew.some((x) => x.role === "pj_dalam" && x.asistenNim === s.nim);
    if (!dalam) return void tolak(res, "tanpa_hak", 403);
    if (menguji.includes(s.nim)) return void tolak(res, "sudah_penguji", 409);
    if (!menguji.includes(from)) return void tolak(res, "bukan_penguji", 404);
    await db.transaction(async (tx) => {
        if (t.mode === "panel")
            await tx
                .update(recSlotExaminer)
                .set({ asistenNim: s.nim })
                .where(
                    and(
                        eq(recSlotExaminer.slotId, slotId),
                        eq(recSlotExaminer.asistenNim, from),
                        eq(recSlotExaminer.role, "penguji"),
                    ),
                );
        else
            await tx
                .update(recPair)
                .set({ asistenNim: s.nim })
                .where(and(eq(recPair.slotId, slotId), eq(recPair.asistenNim, from)));
        await tx
            .delete(recSlotExaminer)
            .where(
                and(
                    eq(recSlotExaminer.slotId, slotId),
                    eq(recSlotExaminer.asistenNim, s.nim),
                    eq(recSlotExaminer.role, "pj_dalam"),
                ),
            );
    });
    await writeAudit(s.nim, "rec_iv_standin", { stage: b.stage, slotId, from });
    return void res.status(200).json({ ok: true });
}

export async function handleMine(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const stage = String(req.query?.stage ?? "");
    if (!tahapLembar(stage)) return void tolak(res, "data_salah", 400);
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!anggotaPanitia(p) && !s.nim) return void tolak(res, "tanpa_hak", 403);
    const t = await bacaSetting(db, stage);
    const slots = await muatSlotCrew(db, edisi.id, stage);
    const mine = slots
        .map((x) => {
            const penguji = examinersOf(x, t);
            // A job that left the template is nobody's any more.
            const lain = Object.fromEntries(
                (t.ajar?.peran ?? []).flatMap((r) => (x.lain[r.key] ? [[r.key, x.lain[r.key]]] : [])),
            );
            return { ...x, penguji, siaga: x.penguji.filter((n) => !penguji.includes(n)), lain };
        })
        .filter((x) => rolesIn(x, s.nim).length);
    const kode = await kodeMap(db);
    const kandIds = mine.flatMap((x) => x.booths.map((b) => b.id));
    const sheets = kandIds.length
        ? await db
              .select()
              .from(recSheet)
              .where(and(inArray(recSheet.candidateId, kandIds), eq(recSheet.stage, stage)))
        : [];
    const shared = kandIds.length
        ? await db
              .select()
              .from(recSheetShared)
              .where(and(inArray(recSheetShared.candidateId, kandIds), eq(recSheetShared.stage, stage)))
        : [];
    const tanda = await muatTanda(db, edisi.id, stage, mine);
    return void res.status(200).json({
        ok: true,
        me: { nim: s.nim, kode: kode.get(s.nim) ?? null },
        template: {
            mode: t.mode,
            per: t.per,
            minutes: t.minutes,
            maxMinutes: t.maxMinutes,
            gap: t.gap,
            // The template has Catatan Khusus checklists: the PJ's room list then offers a note button per CaAs
            catatan: !!t.tags,
            siap: t.siap,
            tugasLuar: t.tugasLuar,
            tugasDalam: t.tugasDalam,
            // The rubric is still the sample one: the page shows a "Rubrik Contoh" badge until Akademik replaces it
            example: t.params.some((p) => p.example),
            ...(t.ajar && {
                late: t.late,
                excuse: t.excuse,
                ajar: {
                    peran: t.ajar.peran,
                    datang: t.ajar.datang,
                    hasil: t.ajar.hasil,
                    alasan: t.ajar.alasan,
                    bukti: t.ajar.bukti,
                },
            }),
        },
        // One card per role: a person may examine and be PJ in the same slot, so a slot can come back more than once.
        slots: mine.flatMap((x) =>
            rolesIn(x, s.nim).map((role) => {
                return {
                    id: x.id,
                    room: x.room,
                    startsAt: x.startsAt.toISOString(),
                    endsAt: x.endsAt.toISOString(),
                    role,
                    eventId: x.eventId,
                    penguji: x.penguji.map((n) => ({ nim: n, kode: kode.get(n) ?? n })),
                    siaga: x.siaga.map((n) => kode.get(n) ?? n),
                    pjOut: x.pjOut.map((n) => kode.get(n) ?? n),
                    pjIn: x.pjIn.map((n) => kode.get(n) ?? n),
                    booths: x.booths.map((bth, i) => {
                        const crew = crewOf(x, bth, t);
                        const mineBooth = crew.includes(s.nim);
                        const sh = sheets.filter((r) => r.candidateId === bth.id);
                        const sd = shared.find((r) => r.candidateId === bth.id);
                        return {
                            index: i,
                            candidate: (role === "penguji" ? !mineBooth : role !== "pj_luar" && role !== "pj_dalam")
                                ? null
                                : {
                                      id: bth.id,
                                      nim: bth.nim,
                                      kode: bth.kode,
                                      nama: bth.nama,
                                      kelas: bth.kelas,
                                  },
                            mine: mineBooth,
                            pair: crew.map((n) => kode.get(n) ?? n),
                            ...tanda.get(bth.id)!,
                            sent: sh.filter((r) => r.sentAt && crew.includes(r.graderNim)).length,
                            need: crew.length,
                            // Mengajar: the pair's one sheet, also for who took a place in it later.
                            mineSent: t.ajar ? !!sd?.sentAt : !!sh.find((r) => r.graderNim === s.nim)?.sentAt,
                            varian: bth.varian,
                            verdict: sd?.verdict ?? null,
                        };
                    }),
                };
            }),
        ),
    });
}
