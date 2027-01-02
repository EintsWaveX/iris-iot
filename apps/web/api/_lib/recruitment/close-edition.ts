/**
 * The end of an edition: what the lab promised to keep only for a while is deleted by hand once that time is over
 * (Penerimaan, Tutup Edisi). Gone: every CaAs with their documents, answers, sheets, scores, recordings and group
 * files, and their Kode CaAs account. Kept: the seats, the calendar, the settings, the bank, the audit, and the
 * accounts of who became an Asisten.
 *
 * POST edition-purge { preview: true }     how much there is and from when it may go, also in the editions before (`lama`)
 * POST edition-purge { confirm: "2026" }   deletes it; the edition's year, typed by whoever does it
 *                    { year: 2026, … }     the same for an edition that is not the live one any more
 *
 * The files go first: when the store does not answer nothing else is touched, and pressing again finishes the job.
 */
import { and, count, desc, eq, inArray, lt, max, ne, notInArray, or, sql } from "drizzle-orm";
import { getDb, type Db } from "../../../src/lib/db.js";
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { jsonBody, tolak } from "../shared/http.js";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import {
    recAccount,
    recCandidate,
    recDocument,
    recEdition,
    recEvent,
    recExamLog,
    recExamRoom,
    recRubric,
    recRubricScore,
    recScoreFreeze,
    recTeam,
    recTubesFile,
} from "../../../src/lib/schema.js";
import { awalanPelamar } from "../../../src/lib/tp/r2.js";
import { wajibEdisi } from "./data.js";
import { kosongkanRuang, type RuangDb } from "./delete-rooms.js";
import { konteksLatihan } from "./practice-context.js";
import { muatPelaku, wajibHak } from "./rights.js";
import { muatTutup } from "./admission-data.js";
import { simpanSampai } from "../../../src/lib/recruitment/admission/admission.js";
import { SimpanGalat, hapusAwalan, simpanSiap } from "../tp/storage.js";

/** Until when an edition's data is kept, and what there is of it. One that is over without ever being closed counts from its last day. */
async function periksa(db: Db, e: { id: number; hidup: boolean }, now: Date) {
    const t = await muatTutup(db, e.id, now);
    let sampai = t.keepUntil;
    if (!sampai && !e.hidup) {
        const [x] = await db
            .select({ d: max(recEvent.endsOn) })
            .from(recEvent)
            .where(eq(recEvent.editionId, e.id));
        if (x?.d) sampai = simpanSampai(new Date(`${x.d}T23:59:00+07:00`), t.keep, t.keepUnit).toISOString();
    }
    return {
        sampai,
        closeAt: t.closeAt,
        boleh: (t.closed || !e.hidup) && !!sampai && new Date(sampai) <= now,
    };
}
async function hitung(db: Db, id: number) {
    const milik = eq(recCandidate.editionId, id);
    const [[k], [d], [f]] = await Promise.all([
        db.select({ n: count() }).from(recCandidate).where(milik),
        db
            .select({ n: count() })
            .from(recDocument)
            .innerJoin(recCandidate, eq(recCandidate.id, recDocument.candidateId))
            .where(milik),
        db
            .select({ n: count() })
            .from(recTubesFile)
            .innerJoin(recTeam, eq(recTeam.id, recTubesFile.teamId))
            .where(eq(recTeam.editionId, id)),
    ]);
    return { n: k.n, berkas: d.n + f.n };
}

async function handleHapusEdisi(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    if (konteksLatihan()) return void tolak(res, "latihan_tidak_bisa", 403);
    const db = getDb();
    const kini = await wajibEdisi(res, db);
    if (!kini) return;
    if (!wajibHak(res, await muatPelaku(db, kini.id, s.nim), "accept")) return;
    const b = jsonBody(req);
    const now = new Date();
    const lain = await db
        .select({ id: recEdition.id, year: recEdition.year })
        .from(recEdition)
        .where(and(lt(recEdition.year, kini.year), ne(recEdition.status, "latihan")))
        .orderBy(desc(recEdition.year));
    const pilih = [{ ...kini, hidup: true }, ...lain.map((e) => ({ ...e, hidup: false }))];
    const edisi = b.year === undefined ? pilih[0]! : pilih.find((e) => e.year === b.year);
    if (!edisi) return void tolak(res, "tidak_ada_edisi", 404);
    const { sampai, boleh, closeAt } = await periksa(db, edisi, now);
    if (b.preview === true) {
        const lama = [];
        for (const e of pilih.slice(1)) {
            const isi = await hitung(db, e.id);
            if (isi.n)
                lama.push({
                    year: e.year,
                    ...isi,
                    ...(({ sampai, boleh }) => ({ sampai, boleh }))(await periksa(db, e, now)),
                });
        }
        return void res
            .status(200)
            .json({ ok: true, year: edisi.year, ...(await hitung(db, edisi.id)), sampai, boleh, lama });
    }
    if (b.confirm !== String(edisi.year)) return void tolak(res, "perlu_konfirmasi", 400);
    if (!boleh) return void tolak(res, "belum_waktunya", 409, { sampai });
    if (!simpanSiap()) return void tolak(res, "penyimpanan_mati", 503);
    let berkas = 0;
    try {
        for (const awalan of awalanPelamar(edisi.id)) berkas += await hapusAwalan(awalan);
    } catch (e) {
        if (e instanceof SimpanGalat) return void tolak(res, "penyimpanan_mati", 503);
        throw e;
    }
    const n = await db.transaction(async (tx) => {
        // The closing day came from the final envelopes, which go now: without a day of its own the edition would open again.
        await tx
            .update(recEdition)
            .set({ closedAt: sql`coalesce(${recEdition.closedAt}, ${closeAt ?? now.toISOString()})` })
            .where(eq(recEdition.id, edisi.id));
        const ruang = tx.select({ id: recExamRoom.id }).from(recExamRoom).where(eq(recExamRoom.editionId, edisi.id));
        await tx.delete(recExamLog).where(inArray(recExamLog.roomId, ruang));
        await kosongkanRuang(tx as unknown as RuangDb, { editionId: edisi.id });
        const rubrik = tx.select({ id: recRubric.id }).from(recRubric).where(eq(recRubric.editionId, edisi.id));
        await tx.delete(recRubricScore).where(inArray(recRubricScore.rubricId, rubrik));
        await tx.delete(recScoreFreeze).where(eq(recScoreFreeze.editionId, edisi.id));
        const pergi = await tx
            .delete(recCandidate)
            .where(eq(recCandidate.editionId, edisi.id))
            .returning({ nim: recCandidate.nim });
        // Also the account of a CaAs who was taken off earlier. Who applies in another edition keeps theirs, and so does
        // one made since this edition closed.
        await tx.delete(recAccount).where(
            and(
                or(
                    inArray(
                        recAccount.nim,
                        pergi.map((x) => x.nim),
                    ),
                    lt(
                        recAccount.createdAt,
                        tx.select({ d: recEdition.closedAt }).from(recEdition).where(eq(recEdition.id, edisi.id)),
                    ),
                ),
                notInArray(recAccount.nim, tx.select({ nim: recCandidate.nim }).from(recCandidate)),
            ),
        );
        return pergi.length;
    });
    await writeAudit(s.nim, "rec_edisi_hapus", { year: edisi.year, n, berkas });
    return void res.status(200).json({ ok: true, n, berkas });
}

export const PURGE_POST = {
    "edition-purge": handleHapusEdisi,
};
