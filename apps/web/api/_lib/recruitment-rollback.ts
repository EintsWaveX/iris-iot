/**
 * Rollback for the Oprec panel (5 Nov 2026), for testing and quick fixes of a
 * slip. The Ketua, Akademik and Admin seats (and hakPenuh) hold it: the
 * cuttingLock right for Cutting and CaAs, the accept right for Penerimaan.
 *
 * A candidate's standing is derived from their stage results (standing.ts),
 * so rolling a stage back edits those rows and deletes what hung off the
 * stages after it: results, slot picks, attendance, sheets, makeups, exam
 * seats, Tubes teams, the acceptance. Every cascading action takes
 * `preview: true` (counts only, nothing written) and, to run, a typed
 * `confirm` (the stage key, or the CaAs's NIM). Each runs in one transaction
 * and audits what it did. Practice is scoped by wajibEdisi like every route.
 *
 *   POST cut-unlock-force   { stage, confirm, preview? }   unlock a stage, even after its reveal
 *   POST cut-clear          { stage, confirm }             empty the proposals of an unlocked stage
 *   POST envelope-reset     { stage, candidateId? }        seal an opened envelope again
 *   POST pn-undo            { confirm, preview?, force?, hanya? }  open the final list again
 *   POST pn-reopen          { confirm: true }              Buka Kembali Edisi
 *   POST candidate-reinstate{ id }                         a withdrawn CaAs back in
 *   POST candidate-reset    { id, toStage, confirm, preview? }  one CaAs back to a stage
 */
import { and, asc, eq, gt, inArray, isNotNull, like, ne, sql } from "drizzle-orm";
import type { ApiRequest, ApiResponse } from "./http.js";
import { jsonBody, tolak } from "./http.js";
import { writeAudit, type SessionPayload } from "../../src/lib/auth.js";
import { getDb } from "../../src/lib/db.js";
import type { StatusOrang } from "../../src/lib/hak.js";
import {
    asisten,
    audit,
    jabatanPemegang,
    recAcceptance,
    recAttendance,
    recCandidate,
    recCommittee,
    recEdition,
    recEvent,
    recExamRoom,
    recExamSeat,
    recKitLoan,
    recMakeup,
    recScoreFreeze,
    recSeatNote,
    recSheet,
    recSheetShared,
    recStageSent,
    recSlotAssignment,
    recSlotChange,
    recPair,
    recSlotExaminer,
    recTeamExaminer,
    recStageResult,
    recTeam,
    recTeamMember,
    recTeamSheet,
    recTubesState,
} from "../../src/lib/schema.js";
import { CUT_STAGES, STAGES, type CutStage, type RecRights, type StageKey } from "../../src/lib/recruitment/types.js";
import {
    HITUNGAN_KOSONG,
    asistenBelumDipakai,
    konfirmasiCocok,
    tahapMulai,
    tahapSesudah,
    type Blokir,
    type HitunganRollback,
} from "../../src/lib/recruitment/rollback.js";
import { antreCutting } from "./recruitment-cutting.js";
import { kembalikanKode, kunciKode } from "./kode-asisten.js";
import { wajibEdisi, type Db } from "./recruitment-data.js";
import { muatPelaku, wajibHak } from "./recruitment-rights.js";
import { konteksLatihan } from "./recruitment-latihan-ctx.js";
import { auditOf, muatTutup } from "./recruitment-s5.js";
import { restoreAlumni, type BeforeAlumni } from "./tim.js";
import { jawabTolak, Tolak } from "./recruitment-s7-panel.js";
import { bacaSetting, tulisSetting } from "./recruitment-settings.js";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Q = Db | Tx;

const N = sql<number>`count(*)::int`;
const hitung = async (q: Promise<{ n: number }[]>): Promise<number> => (await q)[0]?.n ?? 0;
/** `col in (…)`, and false for an empty list instead of an error. */
const dalam = (col: Parameters<typeof inArray>[0], nilai: readonly (string | number)[]) =>
    nilai.length ? inArray(col, nilai as never[]) : sql`false`;

const tahapCut = (v: unknown): CutStage | null =>
    typeof v === "string" && (CUT_STAGES as readonly string[]).includes(v) ? (v as CutStage) : null;
const tahapApa = (v: unknown): StageKey | null =>
    typeof v === "string" && (STAGES as readonly string[]).includes(v) ? (v as StageKey) : null;

/** The edition, the actor's rights and the JSON body, or the refusal already sent and null. */
async function awal(req: ApiRequest, res: ApiResponse, s: SessionPayload, hak: keyof RecRights) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return null;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, hak)) return null;
    return { db, edisi, b: jsonBody(req) };
}

const idKandidat = async (q: Q, edisiId: number): Promise<number[]> =>
    (await q.select({ id: recCandidate.id }).from(recCandidate).where(eq(recCandidate.editionId, edisiId))).map(
        (r) => r.id,
    );

/* ------------------------------------------------------- the cascade */

interface Rencana {
    counts: HitunganRollback;
    blokir: Blokir[];
    /** Deletes everything counted; call it inside the transaction, and only with no blokir */
    jalankan: (tx: Tx) => Promise<void>;
}

const ruangBerjalan = (st: { stage?: string; runs?: Record<string, unknown> }): boolean =>
    st.stage === "parts" || st.stage === "spin" || st.stage === "finished" || Object.keys(st.runs ?? {}).length > 0;

/**
 * What it takes to put `ids` back before the stages after them. `hasilDari`
 * are the stages whose result rows go; `peranDari` the stages whose
 * participation goes (picks, attendance, sheets, makeups, the exam seat, the
 * Tubes team, the acceptance). `edisiPenuh` is a whole-stage rollback, which
 * also lifts the Tes Tulis score freeze.
 */
async function rencanakan(
    q: Q,
    edisiId: number,
    ids: number[],
    hasilDari: readonly StageKey[],
    peranDari: readonly StageKey[],
    edisiPenuh: boolean,
): Promise<Rencana> {
    const c: HitunganRollback = { ...HITUNGAN_KOSONG };
    const blokir: Blokir[] = [];
    const langkah: ((tx: Tx) => Promise<void>)[] = [];
    if (!ids.length) return { counts: c, blokir, jalankan: async () => {} };

    // Results.
    const hasil = and(inArray(recStageResult.candidateId, ids), dalam(recStageResult.stage, hasilDari));
    c.results = await hitung(q.select({ n: N }).from(recStageResult).where(hasil));
    c.opened = await hitung(
        q
            .select({ n: N })
            .from(recStageResult)
            .where(and(hasil, isNotNull(recStageResult.openedAt))),
    );
    langkah.push(async (tx) => void (await tx.delete(recStageResult).where(hasil)));

    if (peranDari.length) {
        // Slot picks and change requests.
        const pick = and(inArray(recSlotAssignment.candidateId, ids), dalam(recSlotAssignment.stage, peranDari));
        c.picks = await hitung(q.select({ n: N }).from(recSlotAssignment).where(pick));
        langkah.push(async (tx) => void (await tx.delete(recSlotAssignment).where(pick)));
        const minta = and(inArray(recSlotChange.candidateId, ids), dalam(recSlotChange.stage, peranDari));
        c.pickRequests = await hitung(q.select({ n: N }).from(recSlotChange).where(minta));
        langkah.push(async (tx) => void (await tx.delete(recSlotChange).where(minta)));

        // Attendance at events of those stages.
        const acara = q
            .select({ id: recEvent.id })
            .from(recEvent)
            .where(and(eq(recEvent.editionId, edisiId), dalam(recEvent.stage, peranDari)));
        const hadir = and(inArray(recAttendance.candidateId, ids), inArray(recAttendance.eventId, acara));
        // A test scan (via "uji") is never real attendance, so it is not counted; it goes with the rest.
        c.attendance = await hitung(
            q
                .select({ n: N })
                .from(recAttendance)
                .where(and(hadir, ne(recAttendance.via, "uji"))),
        );
        langkah.push(async (tx) => void (await tx.delete(recAttendance).where(hadir)));

        // Interview and teaching sheets, makeups.
        const lembar = and(inArray(recSheet.candidateId, ids), dalam(recSheet.stage, peranDari));
        const bersama = and(inArray(recSheetShared.candidateId, ids), dalam(recSheetShared.stage, peranDari));
        c.sheets =
            (await hitung(q.select({ n: N }).from(recSheet).where(lembar))) +
            (await hitung(q.select({ n: N }).from(recSheetShared).where(bersama)));
        langkah.push(async (tx) => {
            await tx.delete(recSheet).where(lembar);
            await tx.delete(recSheetShared).where(bersama);
            if (edisiPenuh)
                await tx
                    .delete(recStageSent)
                    .where(and(eq(recStageSent.editionId, edisiId), dalam(recStageSent.stage, peranDari)));
        });
        const susulan = and(inArray(recMakeup.candidateId, ids), dalam(recMakeup.stage, peranDari));
        c.makeups = await hitung(q.select({ n: N }).from(recMakeup).where(susulan));
        langkah.push(async (tx) => void (await tx.delete(recMakeup).where(susulan)));
    }

    // The written test: seats (answers, strikes and Live Coding go with them), kit loans, notes.
    if (peranDari.includes("tes_tulis")) {
        const kursi = and(
            eq(recExamSeat.editionId, edisiId),
            inArray(recExamSeat.candidateId, ids),
            eq(recExamSeat.rehearsal, false),
        );
        const baris = await q.select({ room: recExamSeat.roomId }).from(recExamSeat).where(kursi);
        c.examSeats = baris.length;
        const ruangIds = [...new Set(baris.map((b) => b.room).filter((r): r is number => r !== null))];
        if (ruangIds.length) {
            const ruang = await q
                .select({ id: recExamRoom.id, state: recExamRoom.state, rehearsal: recExamRoom.rehearsal })
                .from(recExamRoom)
                .where(inArray(recExamRoom.id, ruangIds));
            const berjalan = ruang.filter((r) => !r.rehearsal && ruangBerjalan(r.state as never));
            if (berjalan.length) blokir.push({ kode: "ruang_sudah_dipakai", n: berjalan.length });
            const ruangNyata = ruang.filter((r) => !r.rehearsal).map((r) => r.id);
            if (ruangNyata.length) {
                const pinjam = and(inArray(recKitLoan.candidateId, ids), inArray(recKitLoan.roomId, ruangNyata));
                c.kitLoans = await hitung(q.select({ n: N }).from(recKitLoan).where(pinjam));
                langkah.push(async (tx) => void (await tx.delete(recKitLoan).where(pinjam)));
                const catat = and(inArray(recSeatNote.candidateId, ids), inArray(recSeatNote.roomId, ruangNyata));
                c.seatNotes = await hitung(q.select({ n: N }).from(recSeatNote).where(catat));
                langkah.push(async (tx) => void (await tx.delete(recSeatNote).where(catat)));
            }
        }
        langkah.push(async (tx) => void (await tx.delete(recExamSeat).where(kursi)));
        if (edisiPenuh) {
            const beku = and(eq(recScoreFreeze.editionId, edisiId), eq(recScoreFreeze.stage, "tes_tulis"));
            c.freezes = await hitung(q.select({ n: N }).from(recScoreFreeze).where(beku));
            langkah.push(async (tx) => void (await tx.delete(recScoreFreeze).where(beku)));
        }
    }

    // Tubes teams: a member leaves; a team with nobody left (or led by someone going, alone) goes.
    if (peranDari.includes("tubes")) {
        const ada = new Set(ids);
        const tim = await q
            .select({ id: recTeam.id, pemimpin: recTeam.leaderId })
            .from(recTeam)
            .where(eq(recTeam.editionId, edisiId));
        const anggota = tim.length
            ? await q
                  .select({ tim: recTeamMember.teamId, cid: recTeamMember.candidateId })
                  .from(recTeamMember)
                  .where(
                      inArray(
                          recTeamMember.teamId,
                          tim.map((t) => t.id),
                      ),
                  )
            : [];
        const hapusTim: number[] = [];
        let pemimpinTertahan = 0;
        for (const t of tim) {
            const dia = anggota.filter((a) => a.tim === t.id);
            const masuk = dia.filter((a) => ada.has(a.cid));
            const keluar = dia.filter((a) => !ada.has(a.cid));
            if (!masuk.length && !ada.has(t.pemimpin)) continue;
            if (!keluar.length) {
                hapusTim.push(t.id);
                c.teams += 1;
                c.teamMembers += dia.length;
            } else if (ada.has(t.pemimpin)) {
                pemimpinTertahan += 1;
            } else {
                c.teamMembers += masuk.length;
            }
        }
        if (pemimpinTertahan) blokir.push({ kode: "pemimpin_tim", n: pemimpinTertahan });
        if (hapusTim.length)
            c.sheets += await hitung(
                q.select({ n: N }).from(recTeamSheet).where(inArray(recTeamSheet.teamId, hapusTim)),
            );
        langkah.push(async (tx) => {
            if (hapusTim.length) await tx.delete(recTeam).where(inArray(recTeam.id, hapusTim));
            await tx.delete(recTeamMember).where(inArray(recTeamMember.candidateId, ids));
            if (edisiPenuh) await tx.delete(recTubesState).where(eq(recTubesState.editionId, edisiId));
        });
    }

    // The acceptance: it cannot go once the CaAs was made an Asisten (Batalkan Jadikan Asisten first).
    if (peranDari.includes("penerimaan") || hasilDari.includes("penerimaan")) {
        const terima = inArray(recAcceptance.candidateId, ids);
        c.acceptance = await hitung(q.select({ n: N }).from(recAcceptance).where(terima));
        const dijadikan = await hitung(
            q
                .select({ n: N })
                .from(recAcceptance)
                .where(and(terima, isNotNull(recAcceptance.promotedNim))),
        );
        if (dijadikan) blokir.push({ kode: "sudah_dijadikan", n: dijadikan });
        langkah.push(async (tx) => void (await tx.delete(recAcceptance).where(terima)));
    }

    return {
        counts: c,
        blokir,
        jalankan: async (tx) => {
            for (const l of langkah) await l(tx);
        },
    };
}

const ringkas = (c: HitunganRollback) => Object.fromEntries(Object.entries(c).filter(([, v]) => v > 0));

/* ---------------------------------------------------------- Cutting */

/** POST cut-unlock-force { stage, confirm, preview? }: unlock a locked stage at any time. */
async function handleBukaPaksa(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const a = await awal(req, res, s, "cuttingLock");
    if (!a) return;
    const { db, edisi, b } = a;
    const stage = tahapCut(b.stage);
    if (!stage) return void tolak(res, "data_salah", 400, { field: "stage" });
    // Penerimaan made Asisten rows: that one has its own undo.
    if (stage === "penerimaan") return void tolak(res, "pakai_pn_undo", 409);
    const semua = await idKandidat(db, edisi.id);
    const kunci = semua.length
        ? await db
              .select({
                  id: recStageResult.id,
                  cid: recStageResult.candidateId,
                  buka: recStageResult.openedAt,
              })
              .from(recStageResult)
              .where(
                  and(
                      inArray(recStageResult.candidateId, semua),
                      eq(recStageResult.stage, stage),
                      eq(recStageResult.locked, true),
                  ),
              )
        : [];
    if (!kunci.length) return void tolak(res, "belum_dikunci", 409);
    const ids = kunci.map((r) => r.cid);
    const rencana = await rencanakan(db, edisi.id, ids, tahapSesudah(stage), tahapSesudah(stage), true);
    rencana.counts.opened += kunci.filter((r) => r.buka).length;
    // The final list hangs on every stage before it: that one is opened first (pn-undo).
    const akhir = (q: Q) =>
        hitung(
            q
                .select({ n: N })
                .from(recStageResult)
                .where(
                    and(
                        inArray(recStageResult.candidateId, semua),
                        eq(recStageResult.stage, "penerimaan"),
                        eq(recStageResult.locked, true),
                    ),
                ),
        );
    const dikonfirmasi = await akhir(db);
    if (dikonfirmasi) rencana.blokir.push({ kode: "penerimaan_terkunci", n: dikonfirmasi });
    if (b.preview === true)
        return void res.status(200).json({
            ok: true,
            preview: true,
            stage,
            locked: kunci.length,
            counts: rencana.counts,
            blocked: rencana.blokir,
        });
    if (!konfirmasiCocok(b.confirm, stage)) return void tolak(res, "perlu_konfirmasi", 400);
    if (rencana.blokir.length) return void tolak(res, "terblokir", 409, { blocked: rencana.blokir });
    const dibuka = await db.transaction(async (tx) => {
        // After whoever is confirming the final list this moment.
        await antreCutting(tx, edisi.id, "penerimaan");
        if (await akhir(tx)) return false;
        await rencana.jalankan(tx);
        await tx
            .update(recStageResult)
            .set({ locked: false, lockedBy: null, lockedAt: null, revealAt: null, openedAt: null })
            .where(
                inArray(
                    recStageResult.id,
                    kunci.map((r) => r.id),
                ),
            );
        return true;
    });
    if (!dibuka) return void tolak(res, "penerimaan_terkunci", 409);
    await writeAudit(s.nim, "rec_rollback_buka", {
        stage,
        n: kunci.length,
        counts: ringkas(rencana.counts),
    });
    res.status(200).json({ ok: true, stage, unlocked: kunci.length, counts: rencana.counts });
}

/** POST cut-clear { stage, confirm }: empty every proposal of a stage that is not locked. */
async function handleKosongkan(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const a = await awal(req, res, s, "cuttingLock");
    if (!a) return;
    const { db, edisi, b } = a;
    const stage = tahapCut(b.stage);
    if (!stage) return void tolak(res, "data_salah", 400, { field: "stage" });
    if (!konfirmasiCocok(b.confirm, stage)) return void tolak(res, "perlu_konfirmasi", 400);
    const semua = await idKandidat(db, edisi.id);
    const kosong = await db.transaction(async (tx) => {
        // After whoever is locking or proposing: a locked row never loses its decision.
        await antreCutting(tx, edisi.id, stage);
        const di = semua.length
            ? await tx
                  .select({
                      id: recStageResult.id,
                      locked: recStageResult.locked,
                      p: recStageResult.proposal,
                  })
                  .from(recStageResult)
                  .where(and(inArray(recStageResult.candidateId, semua), eq(recStageResult.stage, stage)))
            : [];
        if (di.some((r) => r.locked)) return null;
        const isi = di.filter((r) => r.p !== null);
        if (isi.length)
            await tx
                .update(recStageResult)
                .set({ proposal: null, proposedBy: null, note: null })
                .where(
                    inArray(
                        recStageResult.id,
                        isi.map((r) => r.id),
                    ),
                );
        return isi.length;
    });
    if (kosong === null) return void tolak(res, "terkunci", 409);
    await writeAudit(s.nim, "rec_rollback_kosong", { stage, n: kosong });
    res.status(200).json({ ok: true, stage, cleared: kosong });
}

/** POST envelope-reset { stage, candidateId? }: seal opened envelopes again, one CaAs or the whole stage. */
async function handleResetAmplop(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const a = await awal(req, res, s, "cuttingLock");
    if (!a) return;
    const { db, edisi, b } = a;
    const stage = tahapCut(b.stage);
    if (!stage) return void tolak(res, "data_salah", 400, { field: "stage" });
    let ids = await idKandidat(db, edisi.id);
    if (b.candidateId !== undefined) {
        const id = Number(b.candidateId);
        if (!Number.isInteger(id) || !ids.includes(id)) return void tolak(res, "tidak_ditemukan", 404);
        ids = [id];
    }
    const buka = ids.length
        ? await db
              .update(recStageResult)
              .set({ openedAt: null })
              .where(
                  and(
                      inArray(recStageResult.candidateId, ids),
                      eq(recStageResult.stage, stage),
                      isNotNull(recStageResult.openedAt),
                  ),
              )
              .returning({ id: recStageResult.id })
        : [];
    await writeAudit(s.nim, "rec_rollback_amplop", {
        stage,
        candidateId: b.candidateId ?? null,
        n: buka.length,
    });
    res.status(200).json({ ok: true, stage, sealed: buka.length });
}

/* ------------------------------------------------------ Penerimaan */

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

/**
 * POST pn-undo { confirm, preview?, force?, hanya? }: opens the final list again and takes back the accounts it made.
 * `hanya: "daftar"` is the plain way back of before the announcement: refused once there is more to it.
 */
async function handleBatalAsisten(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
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
async function handleBukaEdisi(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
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

/* ------------------------------------------------------- Candidates */

/** POST candidate-reinstate { id }: a withdrawn CaAs back in, where they were. */
async function handlePulihkan(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const a = await awal(req, res, s, "cuttingLock");
    if (!a) return;
    const { db, edisi, b } = a;
    const id = Number(b.id);
    if (!Number.isInteger(id) || id <= 0) return void tolak(res, "data_salah", 400, { field: "id" });
    const [k] = await db
        .select({ id: recCandidate.id, nim: recCandidate.nim, status: recCandidate.status })
        .from(recCandidate)
        .where(and(eq(recCandidate.id, id), eq(recCandidate.editionId, edisi.id)))
        .limit(1);
    if (!k) return void tolak(res, "tidak_ditemukan", 404);
    if (k.status !== "withdrawn") return void tolak(res, "status_salah", 409);
    // One who already holds a locked result was approved on the way; the rest wait for review again.
    const sudahMaju = await hitung(
        db
            .select({ n: N })
            .from(recStageResult)
            .where(and(eq(recStageResult.candidateId, k.id), eq(recStageResult.locked, true))),
    );
    const status = sudahMaju > 0 ? "approved" : "applied";
    await db.update(recCandidate).set({ status }).where(eq(recCandidate.id, k.id));
    await writeAudit(s.nim, "rec_rollback_pulihkan", { id: k.id, nim: k.nim, status });
    res.status(200).json({ ok: true, status });
}

/** POST candidate-reset { id, toStage, confirm, preview? }: one CaAs back to a stage, without its outcome. */
async function handleResetKandidat(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const a = await awal(req, res, s, "cuttingLock");
    if (!a) return;
    const { db, edisi, b } = a;
    const id = Number(b.id);
    const tahap = tahapApa(b.toStage);
    if (!Number.isInteger(id) || id <= 0) return void tolak(res, "data_salah", 400, { field: "id" });
    if (!tahap) return void tolak(res, "data_salah", 400, { field: "toStage" });
    const [k] = await db
        .select({ id: recCandidate.id, nim: recCandidate.nim })
        .from(recCandidate)
        .where(and(eq(recCandidate.id, id), eq(recCandidate.editionId, edisi.id)))
        .limit(1);
    if (!k) return void tolak(res, "tidak_ditemukan", 404);
    // Their outcome at `tahap` and everything after it goes; what they did AT `tahap` stays.
    const rencana = await rencanakan(db, edisi.id, [k.id], tahapMulai(tahap), tahapSesudah(tahap), false);
    if (b.preview === true)
        return void res.status(200).json({
            ok: true,
            preview: true,
            nim: k.nim,
            toStage: tahap,
            counts: rencana.counts,
            blocked: rencana.blokir,
        });
    if (!konfirmasiCocok(b.confirm, k.nim)) return void tolak(res, "perlu_konfirmasi", 400);
    if (rencana.blokir.length) return void tolak(res, "terblokir", 409, { blocked: rencana.blokir });
    await db.transaction(async (tx) => rencana.jalankan(tx));
    await writeAudit(s.nim, "rec_rollback_kandidat", {
        id: k.id,
        nim: k.nim,
        toStage: tahap,
        counts: ringkas(rencana.counts),
    });
    res.status(200).json({ ok: true, toStage: tahap, counts: rencana.counts });
}

export const ROLLBACK_POST: Record<string, (req: ApiRequest, res: ApiResponse, s: SessionPayload) => Promise<void>> = {
    "cut-unlock-force": handleBukaPaksa,
    "cut-clear": handleKosongkan,
    "envelope-reset": handleResetAmplop,
    "pn-undo": handleBatalAsisten,
    "pn-reopen": handleBukaEdisi,
    "candidate-reinstate": handlePulihkan,
    "candidate-reset": handleResetKandidat,
};
