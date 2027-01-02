/**
 * Taking Penerimaan back.
 *
 * POST pn-undo    { confirm, preview?, force?, hanya? }  open the final list again
 * POST pn-reopen  { confirm: true }                      Buka Kembali Edisi
 */
// ===== Imports =====

import { and, asc, eq, gt, inArray, isNotNull, like, ne } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { asistenBelumDipakai, konfirmasiCocok } from "../../../src/lib/recruitment/rollback.js";
import type { StatusOrang } from "../../../src/lib/rights.js";
import {
    asisten,
    audit,
    jabatanPemegang,
    recAcceptance,
    recCommittee,
    recEdition,
    recPair,
    recSlotExaminer,
    recStageResult,
    recTeamExaminer,
} from "../../../src/lib/schema.js";
import { tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { kembalikanKode, kunciKode } from "../team/assistant-code.js";
import { restoreAlumni, type BeforeAlumni } from "../team/team-roles.js";
import { auditOf, muatTutup } from "./admission-data.js";
import { antreCutting } from "./cutting-decide.js";
import { konteksLatihan } from "./practice-context.js";
import { awal, hitung, idKandidat, N, type Q } from "./rollback-plan.js";
import { bacaSetting, tulisSetting } from "./settings.js";
import { jawabTolak, Tolak } from "./tubes-common.js";

// ===== Helpers =====

/** Who became alumni with the accounts of this edition, and still is by that alone: what they were before. */
async function alumniOf(q: Q, edisiId: number): Promise<BeforeAlumni[]> {
    const lines = await auditOf(q, edisiId, ["rec_pn_alumni", "rec_rollback_pn"]);
    const since = lines
        .slice(lines.map((l) => l.aksi).lastIndexOf("rec_rollback_pn") + 1)
        .map((l) => ({ at: l.at, before: l.detail as unknown as BeforeAlumni }));
    if (!since.length) return [];
    const nims = since.map((l) => l.before.nim);
    const still = await q
        .select({ nim: asisten.nim })
        .from(asisten)
        .where(and(eq(asisten.status, "alumni"), inArray(asisten.nim, nims)));
    // A status somebody set in Tim afterwards is their decision, and stays.
    const byHand = await q
        .select({ at: audit.pada, detail: audit.detail })
        .from(audit)
        .where(and(eq(audit.aksi, "tim_ubah"), gt(audit.pada, since[0].at), like(audit.detail, '%"status":%')));
    return since
        .filter(({ at, before }) => !byHand.some((h) => h.at > at && h.detail!.includes(`"nim":"${before.nim}"`)))
        .map((l) => l.before)
        .filter((b) => still.some((o) => o.nim === b.nim));
}

/** What taking the final list back would undo, as it stands. */
async function rencanaBatal(q: Q, edisiId: number) {
    const semua = await idKandidat(q, edisiId);
    const dijadikan = semua.length
        ? await q
              .select({ cid: recAcceptance.candidateId, nim: recAcceptance.promotedNim })
              .from(recAcceptance)
              .where(and(inArray(recAcceptance.candidateId, semua), isNotNull(recAcceptance.promotedNim)))
        : [];
    const akhir = semua.length
        ? await q
              .select({
                  id: recStageResult.id,
                  buka: recStageResult.openedAt,
                  revealAt: recStageResult.revealAt,
              })
              .from(recStageResult)
              .where(and(inArray(recStageResult.candidateId, semua), eq(recStageResult.stage, "penerimaan")))
        : [];
    // Which Asisten may go: made by the activation, never used, and nothing hangs off them.
    const nims = dijadikan.map((d) => d.nim!).filter(Boolean);
    // The newest line about each says whether this edition's activation made them, or what they were before it.
    const asal = new Map<string, { baru: boolean; kode?: string; status?: StatusOrang }>();
    if (nims.length && !konteksLatihan()) {
        const baris = await q
            .select({ aksi: audit.aksi, detail: audit.detail })
            .from(audit)
            .where(inArray(audit.aksi, ["rec_pn_asisten", "rec_pn_kembali"]))
            .orderBy(asc(audit.id));
        for (const r of baris)
            try {
                const { nim, ...isi } = JSON.parse(r.detail ?? "{}");
                if (nim) asal.set(nim, { ...isi, baru: r.aksi === "rec_pn_asisten" });
            } catch {
                /* a line without detail names nobody */
            }
    }
    const hapus: string[] = [];
    const simpan: { nim: string; alasan: string }[] = [];
    for (const nim of nims) {
        if (konteksLatihan() || !asal.get(nim)?.baru) {
            simpan.push({ nim, alasan: konteksLatihan() ? "latihan" : "sudah_ada_sebelumnya" });
            continue;
        }
        const [r] = await q.select().from(asisten).where(eq(asisten.nim, nim)).limit(1);
        if (!r) continue;
        const dipakai =
            !asistenBelumDipakai(r) ||
            (await hitung(q.select({ n: N }).from(jabatanPemegang).where(eq(jabatanPemegang.nim, nim)))) > 0 ||
            (await hitung(q.select({ n: N }).from(recCommittee).where(eq(recCommittee.asistenNim, nim)))) > 0 ||
            (await hitung(q.select({ n: N }).from(recSlotExaminer).where(eq(recSlotExaminer.asistenNim, nim)))) > 0 ||
            (await hitung(q.select({ n: N }).from(recTeamExaminer).where(eq(recTeamExaminer.asistenNim, nim)))) > 0 ||
            (await hitung(q.select({ n: N }).from(recPair).where(eq(recPair.asistenNim, nim)))) > 0;
        if (dipakai) simpan.push({ nim, alasan: "sudah_dipakai" });
        else hapus.push(nim);
    }
    const kembali = simpan.flatMap(({ nim }) => {
        const dulu = asal.get(nim);
        return dulu && !dulu.baru ? [{ nim, ...dulu }] : [];
    });
    const alumni = nims.length && !konteksLatihan() ? await alumniOf(q, edisiId) : [];
    return {
        ...{ semua, dijadikan, akhir, hapus, kembali, alumni },
        ringkasan: {
            promoted: dijadikan.length,
            asistenDeleted: hapus.length,
            asistenKept: simpan,
            alumniBack: alumni.length,
            results: akhir.length,
            opened: akhir.filter((r) => r.buka).length,
        },
    };
}

// ===== Handlers =====

/**
 * POST pn-undo { confirm, preview?, force?, hanya? }: opens the final list again and takes back the accounts it made.
 * `hanya: "daftar"` is the plain way back of before the announcement: refused once there is more to it.
 */
export async function handleBatalAsisten(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const a = await awal(req, res, s, "accept");
    if (!a) return;
    const { db, edisi, b } = a;
    if (b.preview === true) {
        const { ringkasan } = await rencanaBatal(db, edisi.id);
        if (!ringkasan.promoted && !ringkasan.results) return void tolak(res, "belum_dijadikan", 409);
        return void res.status(200).json({ ok: true, preview: true, ...ringkasan });
    }
    if (!konfirmasiCocok(b.confirm, "penerimaan")) return void tolak(res, "perlu_konfirmasi", 400);
    const r = await db.transaction(async (tx) => {
        // Read after its turn has come: an account made a moment ago goes as well.
        await antreCutting(tx, edisi.id, "penerimaan");
        await kunciKode(tx);
        const { semua, akhir, hapus, kembali, alumni, ringkasan } = await rencanaBatal(tx, edisi.id);
        if (!ringkasan.promoted && !ringkasan.results) return new Tolak("belum_dijadikan");
        const now = new Date();
        if (b.hanya === "daftar" && (ringkasan.promoted || akhir.some((x) => x.revealAt && x.revealAt <= now)))
            return new Tolak("berubah");
        if (ringkasan.opened && b.force !== true)
            return new Tolak("amplop_sudah_dibuka", 409, { opened: ringkasan.opened });
        const bebas = hapus.length
            ? await tx.delete(asisten).where(inArray(asisten.nim, hapus)).returning({ kode: asisten.kode })
            : [];
        for (const k of kembali) {
            const kini = await tx.select({ kode: asisten.kode }).from(asisten).where(eq(asisten.nim, k.nim));
            bebas.push(...kini);
            // Their old code can be somebody else's by now: then they keep the one they have.
            const [dipakai] = await tx
                .select({ nim: asisten.nim })
                .from(asisten)
                .where(and(eq(asisten.kode, k.kode ?? ""), ne(asisten.nim, k.nim)))
                .limit(1);
            await tx
                .update(asisten)
                .set({ status: k.status, ...(dipakai ? {} : { kode: k.kode }) })
                .where(eq(asisten.nim, k.nim));
        }
        // Codes that came from somebody who had left go back to them.
        for (const { kode } of bebas) await kembalikanKode(tx, kode, s.nim);
        for (const before of alumni) await restoreAlumni(tx, before, s.nim);
        await tx
            .update(recAcceptance)
            .set({
                promotedNim: null,
                promotedAt: null,
                promotedBy: null,
                updatedBy: s.nim,
                updatedAt: now,
            })
            .where(and(inArray(recAcceptance.candidateId, semua), isNotNull(recAcceptance.promotedNim)));
        if (akhir.length)
            await tx.delete(recStageResult).where(
                inArray(
                    recStageResult.id,
                    akhir.map((x) => x.id),
                ),
            );
        return ringkasan;
    });
    if (r instanceof Tolak) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_rollback_pn", { edisi: edisi.id, n: r.asistenDeleted, ...r });
    res.status(200).json({ ok: true, ...r });
}

/** POST pn-reopen { confirm: true }: Buka Kembali Edisi. Exempt from the closed-edition guard. */
export async function handleBukaEdisi(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const a = await awal(req, res, s, "accept");
    if (!a) return;
    const { db, edisi, b } = a;
    if (b.confirm !== true) return void tolak(res, "perlu_konfirmasi", 400);
    const now = new Date();
    const t = await muatTutup(db, edisi.id, now);
    if (!t.closed) return void tolak(res, "belum_ditutup", 409);
    // A close by the clock would shut it again at once: turn automatic closing off as well.
    const otomatis = t.autoClose && t.closeAt !== null && new Date(t.closeAt) <= now;
    const cfg = await bacaSetting(db, "penerimaan");
    await db.transaction(async (tx) => {
        await tx.update(recEdition).set({ closedAt: null, closedBy: null }).where(eq(recEdition.id, edisi.id));
        if (otomatis) await tulisSetting(tx, "penerimaan", { ...cfg, autoClose: false }, s.nim);
    });
    await writeAudit(s.nim, "rec_rollback_buka_edisi", {
        year: edisi.year,
        wasClosedBy: t.closedBy,
        autoCloseOff: otomatis,
    });
    res.status(200).json({ ok: true, close: await muatTutup(db, edisi.id, now), autoCloseOff: otomatis });
}
