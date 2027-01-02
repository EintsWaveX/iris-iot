/**
 * What only Mengajar (Tes Teaching) has beside the interview engine (recruitment/interviews.ts): the code variant each CaAs
 * teaches with, and the recap that goes to the Cutting.
 *
 * GET  /api/recruitment/mg-rekap   every CaAs with their pair, how far the sheet is, and what a sent one says
 * POST /api/recruitment/mg-varian   { id, slotId, huruf | null, dari }  one letter; `dari` is the one the screen showed
 * POST /api/recruitment/mg-varian   { bagi: true }  letters for everybody without one, or with one that is taken twice,
 *      in the sessions that are not over
 * POST /api/recruitment/stage-send  { stage, on }   Kirim ke Cutting, and taking it back until the Cutting is locked
 */
// ===== Imports =====

import { and, eq, inArray, isNull } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { formOf } from "../../../src/lib/recruitment/interview/interview.js";
import { bagiVarian, ringkasAjar, type RekapResponse } from "../../../src/lib/recruitment/interview/teaching.js";
import type { RecError } from "../../../src/lib/recruitment/types.js";
import { recSheetShared, recSlot, recSlotAssignment, recStageSent } from "../../../src/lib/schema.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatEvents, wajibEdisi } from "./data.js";
import { adaTerkunci, antreTahap, bolehNilai, kodeMap, muatSlotCrew, tahapTerkirim } from "./interview-common.js";
import { muatNilaiTahap } from "./interview-scores.js";
import { konteksLatihan } from "./practice-context.js";
import { muatPelaku, wajibHak } from "./rights.js";
import { bacaSetting } from "./settings.js";
import { muatPeserta } from "./slots.js";
import { kirimTubes } from "./tubes-scores.js";
import { muatKonteks, type Konteks } from "./tubes.js";
import type { Handler } from "../shared/actions.js";

// ===== Constants =====

const M = "mengajar";

export const MG_GET: Record<string, Handler> = {
    "mg-rekap": handleRekap,
};

export const MG_POST: Record<string, Handler> = {
    "mg-varian": handleVarian,
    "stage-send": handleTahap,
};

// ===== Helpers =====

/** Why the recap of Mengajar cannot go on yet. */
async function kirimMengajar(c: Konteks): Promise<{ kode: string; nama?: string[] } | null> {
    const rows = await muatNilaiTahap(c.db, c.edisiId, M);
    if (!rows.length) return { kode: "kosong" };
    // Out is out; anybody else owes a sheet, also who still has a Susulan to come.
    const belum = rows.filter((r) => !r.dikirim && r.case?.status !== "gugur");
    return belum.length && !konteksLatihan() ? { kode: "belum_lengkap", nama: belum.map((r) => r.nama) } : null;
}

// ===== Handlers =====

async function handleVarian(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "plotPengawas")) return;
    const { varian, acak } = (await bacaSetting(db, M)).ajar!;
    if (b.bagi === true) {
        const n = await db.transaction(async (tx) => {
            await antreTahap(tx, edisi.id, M);
            const kini = (await muatSlotCrew(tx as unknown as Db, edisi.id, M)).filter((x) => x.endsAt > new Date());
            const baru = kini.flatMap((x) => [
                ...bagiVarian(
                    x.booths.map((c) => ({ id: c.id, varian: c.varian ?? null })),
                    varian,
                    acak,
                ),
            ]);
            for (const [id, huruf] of baru)
                await tx
                    .update(recSlotAssignment)
                    .set({ varian: huruf })
                    .where(and(eq(recSlotAssignment.candidateId, id), eq(recSlotAssignment.stage, M)));
            return baru.length;
        });
        if (n) await writeAudit(s.nim, "rec_mg_varian", { bagi: n });
        return void res.status(200).json({ ok: true, n });
    }
    const huruf = b.huruf === null ? null : String(b.huruf);
    const dari = b.dari === null ? null : String(b.dari);
    const id = Number(b.id);
    const slotId = Number(b.slotId);
    if (!Number.isInteger(id) || !Number.isInteger(slotId) || (huruf !== null && huruf.length !== 1))
        return void tolak(res, "data_salah", 400);
    if (huruf !== null && !varian.includes(huruf)) return void tolak(res, "data_salah", 400, { field: "huruf" });
    const [slot] = await db
        .select({ id: recSlot.id })
        .from(recSlot)
        .where(and(eq(recSlot.id, slotId), eq(recSlot.editionId, edisi.id), eq(recSlot.stage, M)));
    if (!slot) return void tolak(res, "slot_tidak_ada", 404);
    const ubah = await db.transaction(async (tx) => {
        await antreTahap(tx, edisi.id, M);
        return tx
            .update(recSlotAssignment)
            .set({ varian: huruf })
            .where(
                and(
                    eq(recSlotAssignment.candidateId, id),
                    eq(recSlotAssignment.slotId, slotId),
                    dari === null ? isNull(recSlotAssignment.varian) : eq(recSlotAssignment.varian, dari),
                ),
            )
            .returning({ id: recSlotAssignment.id });
    });
    if (!ubah.length) return void tolak(res, "berubah", 409);
    await writeAudit(s.nim, "rec_mg_varian", { candidateId: id, slotId, dari, huruf });
    return void res.status(200).json({ ok: true });
}

async function handleRekap(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    if (!bolehNilai(await muatPelaku(db, edisi.id, s.nim))) return void tolak(res, "tanpa_hak", 403);
    const t = await bacaSetting(db, M);
    const nilai = await muatNilaiTahap(db, edisi.id, M);
    const kursi = new Map(
        (await muatSlotCrew(db, edisi.id, M)).flatMap((sl) =>
            sl.booths.map((b) => [b.id, { ...b, room: sl.room, startsAt: sl.startsAt.toISOString() }]),
        ),
    );
    const shared = new Map(
        (nilai.length
            ? await db
                  .select()
                  .from(recSheetShared)
                  .where(
                      and(
                          eq(recSheetShared.stage, M),
                          inArray(
                              recSheetShared.candidateId,
                              nilai.map((r) => r.id),
                          ),
                      ),
                  )
            : []
        ).map((r) => [r.candidateId, r]),
    );
    const [kirim] = await db
        .select()
        .from(recStageSent)
        .where(and(eq(recStageSent.editionId, edisi.id), eq(recStageSent.stage, M)));
    const kode = await kodeMap(db);
    const siapa = (nim: string) => kode.get(nim) ?? nim;
    const peserta = await muatPeserta(db, edisi.id, M, await muatEvents(db, edisi.id), new Date());
    const body: RekapResponse = {
        ok: true,
        hasil: t.ajar!.hasil,
        alasan: t.ajar!.alasan,
        terkirim: kirim ? { at: kirim.sentAt.toISOString(), by: siapa(kirim.sentBy) } : null,
        terkunci: await adaTerkunci(db, edisi.id, M),
        ...(konteksLatihan() && { latihan: true as const }),
        tanpaSesi: peserta.filter((x) => !nilai.some((r) => r.id === x.candidateId)).map((x) => x.nama || x.nim),
        rows: nilai.map((r) => {
            const k = kursi.get(r.id);
            const sd = shared.get(r.id);
            const params = formOf(t, sd?.form).params;
            const lembar = sd?.sentAt ? ringkasAjar(params, sd) : null;
            const info = sd?.caseInfo;
            return {
                id: r.id,
                nim: r.nim,
                nama: r.nama,
                kode: k?.kode ?? null,
                room: k?.room ?? null,
                startsAt: k?.startsAt ?? null,
                // Who sent it examined; until then it is whoever is set.
                penguji: k && !sd?.sentAt ? k.pair.map(siapa) : r.sheets.map((x) => x.by),
                // What is not sent may still change, so it is not told yet.
                verdict: lembar ? r.verdict : null,
                case: r.case && {
                    ...r.case,
                    ...(info?.minutes && { minutes: info.minutes }),
                    ...(info?.why && { why: info.why }),
                },
                dikirim: sd?.sentAt ? { at: sd.sentAt.toISOString(), by: siapa(sd.sentBy ?? "") } : null,
                diisi: lembar ? lembar.baris.filter((x) => x.skor !== null).length : 0,
                dari: params.length,
                lembar,
            };
        }),
    };
    return void res.status(200).json(body);
}

/** Kirim ke Cutting and Tarik Kembali, for the stages whose scores go on as one recap. */
async function handleTahap(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const { stage, on } = b;
    if ((stage !== M && stage !== "tubes") || typeof on !== "boolean") return void tolak(res, "data_salah", 400);
    const c = await muatKonteks(res);
    if (!c) return;
    const { db, edisiId } = c;
    const p = await muatPelaku(db, edisiId, s.nim);
    if (!bolehNilai(p)) return void tolak(res, "tanpa_hak", 403);
    const gagal = await db.transaction(async (tx) => {
        await antreTahap(tx, edisiId, stage);
        if ((await tahapTerkirim(tx, edisiId, stage)) === on) return null;
        if (on) {
            const kurang = await (stage === M ? kirimMengajar : kirimTubes)({
                ...c,
                db: tx as unknown as Db,
            });
            if (kurang) return kurang;
            await tx.insert(recStageSent).values({ editionId: edisiId, stage, sentAt: new Date(), sentBy: s.nim });
            return null;
        }
        if (await adaTerkunci(tx, edisiId, stage)) return { kode: "terkunci" };
        await tx.delete(recStageSent).where(and(eq(recStageSent.editionId, edisiId), eq(recStageSent.stage, stage)));
        return null;
    });
    if (gagal) {
        const { kode, ...lain } = gagal;
        return void tolak(res, kode as RecError, 409, lain);
    }
    await writeAudit(s.nim, "rec_tahap_kirim", { stage, on });
    return void res.status(200).json({ ok: true });
}
