/**
 * Deciding a stage: the Panitia propose Lolos or Gagal per candidate, and the Ketua locks the stage with the reveal time
 * copied from its Pengumuman (src/lib/recruitment/admission/cutting.ts).
 *
 * POST propose, lock, unlock
 */
// ===== Imports =====

import { and, eq, inArray } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { canLock, canUnlock, revealAtFor } from "../../../src/lib/recruitment/admission/cutting.js";
import { bebas } from "../../../src/lib/recruitment/free-mode.js";
import { PROPOSALS, type CutStage, type Proposal, type ProposeRequest } from "../../../src/lib/recruitment/types.js";
import { recCandidate, recStageProposalLog, recStageResult } from "../../../src/lib/schema.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { antre } from "./accounts.js";
import { kodePerNim, muatPool, pakaiRekap, tahapDari } from "./cutting.js";
import { muatEvents, wajibEdisi } from "./data.js";
import { antreTahap, tahapTerkirim } from "./interview-common.js";
import { lengkapiUsulan } from "./practice-samples.js";
import { muatPelaku, wajibHak } from "./rights.js";

// ===== Helpers =====

/** Somebody else changed a row between our read and our write. */
class Keduluan extends Error {}

/** Runs the writes in one transaction; false, with nothing written, when one threw `Keduluan`. */
const semuaAtauBatal = (db: Db, tulis: (tx: Parameters<Parameters<Db["transaction"]>[0]>[0]) => Promise<void>) =>
    db.transaction(tulis).then(
        () => true,
        (e) => {
            if (e instanceof Keduluan) return false;
            throw e;
        },
    );

/** What decides on one stage goes one at a time (proposing, locking, emptying), so each sees what the one before it did. */
export const antreCutting = (tx: Pick<Db, "execute">, edisiId: number, stage: CutStage) =>
    antre(tx, `rec-cutting|${edisiId}|${stage}`);

// ===== Handlers =====

/** POST propose { stage, items: [{ id, proposal?, note? }] }: what is left out stays as it is. */
export async function handleUsul(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const stage = tahapDari(b.stage);
    if (!stage) return void tolak(res, "data_salah", 400, { field: "stage" });
    const items = Array.isArray(b.items) ? b.items : null;
    if (!items || !items.length || items.length > 300) return void tolak(res, "data_salah", 400, { field: "items" });
    const bersih: ProposeRequest["items"] = [];
    const dilihat = new Set<number>();
    for (const it of items as Record<string, unknown>[]) {
        const id = Number(it?.id);
        if (!Number.isInteger(id) || id <= 0 || dilihat.has(id))
            return void tolak(res, "data_salah", 400, { field: "items" });
        dilihat.add(id);
        if (it.proposal === undefined && it.note === undefined)
            return void tolak(res, "data_salah", 400, { field: "items" });
        if (it.proposal != null && !(PROPOSALS as readonly unknown[]).includes(it.proposal))
            return void tolak(res, "data_salah", 400, { field: "proposal" });
        let catatan = it.note as string | null | undefined;
        if (it.note !== undefined && it.note !== null) {
            if (typeof it.note !== "string" || it.note.trim().length > 200)
                return void tolak(res, "data_salah", 400, { field: "note" });
            catatan = it.note.trim() || null;
        }
        bersih.push({
            id,
            proposal: it.proposal as Proposal | null | undefined,
            note: catatan,
            dari: typeof it.dari === "string" ? it.dari.trim() : undefined,
        });
    }
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "cuttingPropose")) return;
    const now = new Date();
    const events = await muatEvents(db, edisi.id);
    const pool = await muatPool(db, edisi.id, stage, events, now);
    const ada = new Set(pool.map((r) => r.id));
    if (bersih.some((i) => !ada.has(i.id))) return void tolak(res, "tidak_ditemukan", 404);

    const ditimpa: { id: number; by: string }[] = [];
    let catatanBaru: string | null = null;
    const tertulis = await semuaAtauBatal(db, async (tx) => {
        await antreCutting(tx, edisi.id, stage);
        const kini = new Map(
            (
                await tx
                    .select()
                    .from(recStageResult)
                    .where(
                        and(
                            inArray(
                                recStageResult.candidateId,
                                bersih.map((i) => i.id),
                            ),
                            eq(recStageResult.stage, stage),
                        ),
                    )
            ).map((r) => [r.candidateId, r]),
        );
        for (const i of bersih) {
            const lama = kini.get(i.id);
            // Only the locked ones refuse: somebody added after the lock can still be decided. Free mode takes every one.
            if (lama?.locked && !bebas()) throw new Keduluan();
            // A note never goes over what a colleague wrote after this one was opened.
            const catatan = lama?.note ?? "";
            if (i.dari !== undefined && i.dari !== catatan && i.note !== (catatan || null)) {
                catatanBaru = catatan;
                throw new Keduluan();
            }
            if (
                i.proposal !== undefined &&
                lama?.proposal &&
                lama.proposedBy &&
                lama.proposedBy !== s.nim &&
                lama.proposal !== i.proposal
            )
                ditimpa.push({ id: i.id, by: lama.proposedBy });
            const nilai = {
                ...(i.proposal !== undefined && {
                    proposal: i.proposal,
                    proposedBy: i.proposal ? s.nim : null,
                }),
                ...(i.note !== undefined && { note: i.note }),
            };
            await tx
                .insert(recStageResult)
                .values({ candidateId: i.id, stage, ...nilai })
                .onConflictDoUpdate({
                    target: [recStageResult.candidateId, recStageResult.stage],
                    set: nilai,
                });
            // History: only a real change is written (the sheet's "Terapkan" resends untouched rows).
            const dulu = { proposal: lama?.proposal ?? null, note: lama?.note ?? null };
            const proposal = i.proposal === undefined ? dulu.proposal : i.proposal;
            const note = i.note === undefined ? dulu.note : i.note;
            if (proposal !== dulu.proposal || note !== dulu.note)
                await tx.insert(recStageProposalLog).values({ candidateId: i.id, stage, proposal, byNim: s.nim, note });
        }
    });
    if (!tertulis)
        return void (catatanBaru === null
            ? tolak(res, "terkunci", 409)
            : tolak(res, "berubah", 409, { note: catatanBaru }));
    const kode = await kodePerNim(
        db,
        ditimpa.map((d) => d.by),
    );
    await writeAudit(s.nim, "rec_usul", { stage, n: bersih.length, ditimpa: ditimpa.length });
    res.status(200).json({
        ok: true,
        changed: bersih.length,
        overwrote: ditimpa.map((d) => ({ id: d.id, by: kode.get(d.by) ?? "" })),
        now: new Date().toISOString(),
    });
}

/** POST lock { stage, revealAt? } (Ketua): everyone not locked yet; those added after a lock open with the others. */
export async function handleKunci(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const stage = tahapDari(b.stage);
    if (!stage) return void tolak(res, "data_salah", 400, { field: "stage" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "cuttingLock")) return;
    const now = new Date();
    const events = await muatEvents(db, edisi.id);
    const pool = await muatPool(db, edisi.id, stage, events, now);
    // Tubes and Mengajar are decided on their recap, and that must not be on its way back while the lock goes on.
    const perluRekap = pakaiRekap(stage) && !bebas();
    if (perluRekap && !(await tahapTerkirim(db, edisi.id, stage))) return void tolak(res, "rekap_belum", 409);
    // Free mode: locking a locked stage locks it again, and a lock with proposals missing fills them first.
    const dulu = bebas() ? null : (pool.find((r) => r.result?.locked)?.result ?? null);
    const sisa = dulu ? pool.filter((r) => !r.result?.locked) : pool;
    if (dulu && !sisa.length) return void tolak(res, "terkunci", 409);
    const cek = canLock(sisa.map((r) => ({ proposal: r.result?.proposal ?? null })));
    // Someone on Tahan has not been decided yet, so the stage cannot go to its announcement (in every mode).
    if (cek.tahan > 0) return void tolak(res, "ada_tahan", 409, { tahan: cek.tahan });
    if (!cek.ok) return void tolak(res, "belum_lengkap", 409, { missing: cek.missing });
    if (bebas())
        await lengkapiUsulan(
            db,
            stage,
            pool.map((r) => r.id),
            s.nim,
        );

    // Free mode: the envelopes open as it locks, not on the Pengumuman day.
    let buka = bebas() ? now : (dulu?.revealAt ?? revealAtFor(events, stage));
    if (!dulu && b.revealAt !== undefined) {
        // A rehearsal: the Ketua brings the reveal to a time of their choosing, never to the past.
        const t = typeof b.revealAt === "string" ? new Date(b.revealAt) : null;
        if (!t || Number.isNaN(t.getTime()) || t.getTime() < now.getTime() - 60_000)
            return void tolak(res, "data_salah", 400, { field: "revealAt" });
        buka = t;
    }
    if (!buka) return void tolak(res, "tanpa_pengumuman", 409);
    const nilai = { locked: true, lockedBy: s.nim, lockedAt: now, revealAt: buka };
    const milik = and(
        inArray(
            recStageResult.candidateId,
            sisa.map((r) => r.id),
        ),
        eq(recStageResult.stage, stage),
    );
    const terkunci = await semuaAtauBatal(db, async (tx) => {
        if (!sisa.length) return;
        if (perluRekap) {
            await antreTahap(tx, edisi.id, stage);
            if (!(await tahapTerkirim(tx, edisi.id, stage))) throw new Keduluan();
        }
        await antreCutting(tx, edisi.id, stage);
        // A proposal may have been taken back, or put on Tahan, since it was read above.
        const jadi = await tx
            .update(recStageResult)
            .set(nilai)
            .where(
                and(
                    milik,
                    inArray(recStageResult.proposal, ["lolos", "gagal"]),
                    bebas() ? undefined : eq(recStageResult.locked, false),
                ),
            )
            .returning({ id: recStageResult.id });
        if (jadi.length !== sisa.length) throw new Keduluan();
    });
    if (!terkunci) return void tolak(res, "belum_lengkap", 409);
    await writeAudit(s.nim, "rec_kunci", { stage, n: sisa.length, revealAt: buka.toISOString() });
    res.status(200).json({ ok: true, locked: true, revealAt: buka.toISOString() });
}

/** POST unlock { stage } (Ketua), only before the reveal time. */
export async function handleBukaKunci(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const stage = tahapDari(b.stage);
    if (!stage) return void tolak(res, "data_salah", 400, { field: "stage" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "cuttingLock")) return;
    const now = new Date();
    const events = await muatEvents(db, edisi.id);
    const pool = await muatPool(db, edisi.id, stage, events, now);
    const terkunci = pool.filter((r) => r.result?.locked);
    if (!terkunci.length) return void tolak(res, "belum_dikunci", 409);
    // One row past its time ends the chance for the whole stage: the envelopes may be out.
    if (terkunci.some((r) => !canUnlock({ locked: true, revealAt: r.result!.revealAt }, now)))
        return void tolak(res, "lewat_waktu", 409);
    // The final list hangs on it: that one is opened first (pn-undo).
    if (stage === "mengajar") {
        const [akhir] = await db
            .select({ id: recStageResult.id })
            .from(recStageResult)
            .innerJoin(recCandidate, eq(recCandidate.id, recStageResult.candidateId))
            .where(
                and(
                    eq(recCandidate.editionId, edisi.id),
                    eq(recStageResult.stage, "penerimaan"),
                    eq(recStageResult.locked, true),
                ),
            )
            .limit(1);
        if (akhir) return void tolak(res, "penerimaan_terkunci", 409);
    }
    await db
        .update(recStageResult)
        .set({
            locked: false,
            lockedBy: null,
            lockedAt: null,
            revealAt: null,
            // Free mode: an unlock after the reveal also seals the envelopes again.
            ...(bebas() ? { openedAt: null } : {}),
        })
        .where(
            and(
                inArray(
                    recStageResult.candidateId,
                    terkunci.map((r) => r.id),
                ),
                eq(recStageResult.stage, stage),
            ),
        );
    await writeAudit(s.nim, "rec_buka_kunci", { stage });
    res.status(200).json({ ok: true, locked: false, revealAt: null });
}
