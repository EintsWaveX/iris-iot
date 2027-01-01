/**
 * Tubes teams, read from the database (R5). Shared by the Tubes routes
 * (recruitment-s7.ts), the interview engine (a Presentasi turn belongs to a
 * team, keyed by its leader) and the Cutting (every member carries the
 * team's score). Writes live in recruitment-s7.ts.
 */
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb } from "../../src/lib/db.js";
import {
    praktikan,
    recAccount,
    recCandidate,
    recSlot,
    recSlotExaminer,
    recTeam,
    recTeamMember,
    type RecTeamRow,
} from "../../src/lib/schema.js";
import { pickEligible, standing } from "../../src/lib/recruitment/standing.js";
import type { Hadir } from "../../src/lib/recruitment/tubes-nilai.js";
import type { RecEvent } from "../../src/lib/recruitment/types.js";
import { muatHasilBanyak } from "./recruitment-data.js";

type Db = ReturnType<typeof getDb>;

interface Peserta {
    id: number;
    nim: string;
    nama: string;
    kelas: string;
}

export interface Anggota extends Peserta {
    status: "invited" | "joined";
    by: string;
    at: Date;
    hadir: Hadir | null;
}

export interface Tim {
    team: RecTeamRow;
    /** The leader first, then the other joined members, then the invited ones */
    members: Anggota[];
}

/** Names by NIM; the recruitment account's name wins over the class list's. */
export async function namaPerNim(db: Db, nims: string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    const unik = [...new Set(nims)];
    if (!unik.length) return out;
    for (const r of await db
        .select({ nim: praktikan.nim, nama: praktikan.nama })
        .from(praktikan)
        .where(inArray(praktikan.nim, unik)))
        out.set(r.nim, r.nama);
    for (const r of await db
        .select({ nim: recAccount.nim, nama: recAccount.nama })
        .from(recAccount)
        .where(inArray(recAccount.nim, unik)))
        if (r.nama) out.set(r.nim, r.nama);
    return out;
}

/** Everyone of the edition with a name, by candidate id. */
async function muatSemuaPeserta(
    db: Db,
    edisiId: number,
): Promise<Map<number, Peserta & { status: string; stage: string }>> {
    const rows = await db
        .select({
            id: recCandidate.id,
            nim: recCandidate.nim,
            bio: recCandidate.biodata,
            status: recCandidate.status,
            stage: recCandidate.currentStage,
        })
        .from(recCandidate)
        .where(eq(recCandidate.editionId, edisiId))
        .orderBy(asc(recCandidate.nim));
    const nama = await namaPerNim(
        db,
        rows.map((r) => r.nim),
    );
    return new Map(
        rows.map((r) => [
            r.id,
            {
                id: r.id,
                nim: r.nim,
                nama: nama.get(r.nim) ?? r.nim,
                kelas: r.bio.kelas,
                status: r.status,
                stage: r.stage,
            },
        ]),
    );
}

/**
 * The candidates who are in Tubes: they passed Wawancara (their envelope's reveal time has come) and
 * are still going. In Mode Latihan every approved sample CaAs counts, so the practice edition can try
 * the whole stage without waiting for real Cutting results.
 */
export async function muatKelayakan(
    db: Db,
    edisiId: number,
    events: readonly RecEvent[],
    now: Date,
    semua?: Map<number, Peserta & { status: string; stage: string }>,
): Promise<Peserta[]> {
    const peta = semua ?? (await muatSemuaPeserta(db, edisiId));
    const hasil = await muatHasilBanyak(db, [...peta.keys()]);
    const out: Peserta[] = [];
    for (const p of peta.values()) {
        if (p.status !== "approved") continue;
        // Practice follows the same rule as the real Oprec (5 Nov 2026): a sample CaAs reaches Tubes through
        // Lompat Tahap or by being passed on, not by a bypass.
        const st = standing(
            { status: p.status as never, currentStage: p.stage as never },
            hasil.get(p.id) ?? [],
            events,
            now,
        );
        if (!pickEligible(st, "tubes")) continue;
        out.push({ id: p.id, nim: p.nim, nama: p.nama, kelas: p.kelas });
    }
    return out;
}

/** Every team of the edition with its members. */
export async function muatTim(db: Db, edisiId: number): Promise<Tim[]> {
    const teams = await db.select().from(recTeam).where(eq(recTeam.editionId, edisiId)).orderBy(asc(recTeam.id));
    if (!teams.length) return [];
    const rows = await db
        .select()
        .from(recTeamMember)
        .where(
            inArray(
                recTeamMember.teamId,
                teams.map((t) => t.id),
            ),
        )
        .orderBy(asc(recTeamMember.id));
    const peserta = await muatSemuaPeserta(db, edisiId);
    return teams.map((team) => {
        const ms: Anggota[] = rows
            .filter((r) => r.teamId === team.id)
            .flatMap((r) => {
                const p = peserta.get(r.candidateId);
                // Who withdrew counts nowhere: not for the size, the sheets or the scores.
                return p && p.status !== "withdrawn"
                    ? [
                          {
                              id: p.id,
                              nim: p.nim,
                              nama: p.nama,
                              kelas: p.kelas,
                              status: r.status,
                              by: r.by,
                              at: r.at,
                              hadir: r.hadir,
                          },
                      ]
                    : [];
            });
        ms.sort(
            (a, b) =>
                Number(b.id === team.leaderId) - Number(a.id === team.leaderId) ||
                Number(b.status === "joined") - Number(a.status === "joined"),
        );
        return { team, members: ms };
    });
}

export const joined = (t: Tim) => t.members.filter((m) => m.status === "joined");

const depan = (nama: string) => nama.trim().split(/\s+/)[0] ?? nama;

/** The team's name: the one its leader gave, or "Tim" and the leader's first name. */
export function namaTim(t: Tim): string {
    if (t.team.name.trim()) return t.team.name.trim();
    const l = t.members.find((m) => m.id === t.team.leaderId);
    return `Tim ${l ? depan(l.nama) : t.team.id}`;
}

/** The PJ of the evening, in order. They hang on the first table: it is the one that is never removed. */
export async function muatPj(db: Db, edisiId: number): Promise<string[]> {
    const rows = await db
        .select({ nim: recSlotExaminer.asistenNim })
        .from(recSlotExaminer)
        .innerJoin(recSlot, eq(recSlot.id, recSlotExaminer.slotId))
        .where(and(eq(recSlot.editionId, edisiId), eq(recSlot.stage, "tubes"), eq(recSlotExaminer.role, "pj_dalam")))
        .orderBy(asc(recSlot.id), asc(recSlotExaminer.pos));
    return [...new Set(rows.map((r) => r.nim))];
}

/** The mentor is free text ("CAD", "CAD dan BAR", a name): whoever is called that way in it. */
export const mentori = (t: Tim, a: { kode: string; nama: string } | undefined) =>
    !!a &&
    t.team.mentor
        .toLowerCase()
        .split(/\s*(?:,|\/|&|\bdan\b|\band\b)\s*/)
        .some((x) => x === a.kode.toLowerCase() || x === a.nama.toLowerCase());
