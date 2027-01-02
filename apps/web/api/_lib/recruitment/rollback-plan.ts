/**
 * What a rollback takes with it. A candidate's standing is derived from their stage results (standing.ts), so rolling a stage
 * back edits those rows and deletes what hung off the stages after it: results, slot picks, attendance, sheets, makeups,
 * exam seats, Tubes teams, the acceptance. Every cascading action takes `preview: true` (counts only, nothing written) and,
 * to run, a typed `confirm` (the stage key, or the CaAs's NIM). Each runs in one transaction and audits what it did.
 */
// ===== Imports =====

import { and, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db, type Tx } from "../../../src/lib/db.js";
import { HITUNGAN_KOSONG, type Blokir, type HitunganRollback } from "../../../src/lib/recruitment/rollback.js";
import type { RecRights, StageKey } from "../../../src/lib/recruitment/types.js";
import {
    recAcceptance,
    recAttendance,
    recCandidate,
    recEvent,
    recExamRoom,
    recExamSeat,
    recKitLoan,
    recMakeup,
    recScoreFreeze,
    recSeatNote,
    recSheet,
    recSheetShared,
    recSlotAssignment,
    recSlotChange,
    recStageResult,
    recStageSent,
    recTeam,
    recTeamMember,
    recTeamSheet,
    recTubesState,
} from "../../../src/lib/schema.js";
import { jsonBody, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { wajibEdisi } from "./data.js";
import { muatPelaku, wajibHak } from "./rights.js";

// ===== Types =====

export type Q = Db | Tx;

interface Rencana {
    counts: HitunganRollback;
    blokir: Blokir[];
    /** Deletes everything counted; call it inside the transaction, and only with no blokir */
    jalankan: (tx: Tx) => Promise<void>;
}

// ===== Constants =====

export const N = sql<number>`count(*)::int`;

// ===== Functions =====

export const hitung = async (q: Promise<{ n: number }[]>): Promise<number> => (await q)[0]?.n ?? 0;

/** `col in (…)`, and false for an empty list instead of an error. */
const dalam = (col: Parameters<typeof inArray>[0], nilai: readonly (string | number)[]) =>
    nilai.length ? inArray(col, nilai as never[]) : sql`false`;

/** The edition, the actor's rights and the JSON body, or the refusal already sent and null. */
export async function awal(req: ApiRequest, res: ApiResponse, s: SessionPayload, hak: keyof RecRights) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return null;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, hak)) return null;
    return { db, edisi, b: jsonBody(req) };
}

export const idKandidat = async (q: Q, edisiId: number): Promise<number[]> =>
    (await q.select({ id: recCandidate.id }).from(recCandidate).where(eq(recCandidate.editionId, edisiId))).map(
        (r) => r.id,
    );

const ruangBerjalan = (st: { stage?: string; runs?: Record<string, unknown> }): boolean =>
    st.stage === "parts" || st.stage === "spin" || st.stage === "finished" || Object.keys(st.runs ?? {}).length > 0;

/**
 * What it takes to put `ids` back before the stages after them. `hasilDari`
 * are the stages whose result rows go; `peranDari` the stages whose
 * participation goes (picks, attendance, sheets, makeups, the exam seat, the
 * Tubes team, the acceptance). `edisiPenuh` is a whole-stage rollback, which
 * also lifts the Tes Tulis score freeze.
 */
export async function rencanakan(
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

export const ringkas = (c: HitunganRollback) => Object.fromEntries(Object.entries(c).filter(([, v]) => v > 0));
