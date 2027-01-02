/**
 * Building and locking the Tubes groups, each with its own size.
 */
// ===== Imports =====

import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import type { Db } from "../../../src/lib/db.js";
import { bebas } from "../../../src/lib/recruitment/free-mode.js";
import { dealTeams, groupLeftovers } from "../../../src/lib/recruitment/tubes/tubes.js";
import { recSlotAssignment, recTeam, recTeamMember, recTeamSheet, recTubesState } from "../../../src/lib/schema.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { tahapTerkirim } from "./interview-common.js";
import { lepasTimLama } from "./practice-samples.js";
import { dataSalah, jawabTolak, nomor, tidakAda, Tolak, tulis, ukuran, wajibHakPlot } from "./tubes-common.js";
import { joined, muatKelayakan, muatTim } from "./tubes-teams.js";
import type { Konteks } from "./tubes.js";

// ===== Helpers =====

/** The lowest number no group of the edition is called by. */
const nomorBaru = (nama: readonly string[]) => {
    let n = 1;
    while (nama.includes(`Kelompok ${n}`)) n++;
    return `Kelompok ${n}`;
};

/** Whether a sheet that was sent scores this group (or, with `id`, this member). */
const adaNilai = async (tx: Db, teamId: number, id?: number) =>
    (
        await tx
            .select({ isi: recTeamSheet.isi })
            .from(recTeamSheet)
            .where(and(eq(recTeamSheet.teamId, teamId), isNotNull(recTeamSheet.sentAt)))
    ).some((r) => id === undefined || Object.keys(r.isi.m[id] ?? {}).length > 0);

const sudahDikirim = (tx: Db, c: Konteks) => tahapTerkirim(tx, c.edisiId, "tubes");

// ===== Handlers =====

export async function handleTimAdmin(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const op = String(b.op ?? "");
    const c = await wajibHakPlot(res, s);
    if (!c) return;
    const size = ukuran(b.size);
    if (size === undefined && (op === "make" || op === "size")) return void jawabTolak(res, dataSalah("size"));
    const layak = await muatKelayakan(c.db, c.edisiId, c.events, c.now);
    const orang = layak.find((x) => x.id === nomor(b.candidateId));
    const r = await tulis(c, async (tx): Promise<Tolak | number> => {
        // Who is in which group carries a score once the recap is with the Cutting.
        if (["make", "add", "remove", "disband"].includes(op) && (await sudahDikirim(tx, c)))
            return new Tolak("tahap_terkirim");
        const tims = await muatTim(tx, c.edisiId);
        const satuTim = (id: number) => tims.some((t) => joined(t).some((m) => m.id === id));
        /** Puts a CaAs without a group into one. Free mode (Mode Latihan) takes them out of theirs first. */
        const masuk = async (id: number, teamId: () => Promise<number>) => {
            if (bebas()) await lepasTimLama(tx, id);
            else if (satuTim(id)) return new Tolak("sudah_punya_tim");
            const tim = await teamId();
            await tx
                .delete(recTeamMember)
                .where(and(eq(recTeamMember.candidateId, id), eq(recTeamMember.status, "invited")));
            await tx.insert(recTeamMember).values({ teamId: tim, candidateId: id, status: "joined", by: s.nim });
            return tim;
        };
        if (op === "make") {
            if (!orang) return tidakAda();
            const name = nomorBaru(tims.map((t) => t.team.name));
            return masuk(orang.id, async () => {
                const [t] = await tx
                    .insert(recTeam)
                    .values({ editionId: c.edisiId, leaderId: orang.id, size, name })
                    .returning({ id: recTeam.id });
                return t.id;
            });
        }
        const t = tims.find((x) => x.team.id === nomor(b.teamId));
        if (!t) return tidakAda();
        const id = nomor(b.candidateId);
        const ubah = (v: Partial<typeof recTeam.$inferInsert>) =>
            tx.update(recTeam).set(v).where(eq(recTeam.id, t.team.id));
        if (op === "rename") {
            const nama = typeof b.name === "string" ? b.name.trim() : null;
            if (nama === null || nama.length > 40) return dataSalah("name");
            await ubah({ name: nama });
        } else if (op === "mentor") {
            const mentor = typeof b.mentor === "string" ? b.mentor.trim() : null;
            if (mentor === null || mentor.length > 24) return dataSalah("mentor");
            await ubah({ mentor });
        } else if (op === "size") {
            await ubah({ size });
        } else if (op === "add") {
            if (!orang) return tidakAda();
            // Panitia may go past the size the Akademik set (the board warns); never past what a table of this size can seat.
            if (joined(t).length >= 8) return new Tolak("penuh");
            return masuk(orang.id, () => Promise.resolve(t.team.id));
        } else if (op === "remove") {
            if (!id || !t.members.some((m) => m.id === id)) return tidakAda();
            if (id === t.team.leaderId) return new Tolak("bukan_pemimpin");
            if (await adaNilai(tx, t.team.id, id)) return new Tolak("ada_nilai");
            await tx
                .delete(recTeamMember)
                .where(and(eq(recTeamMember.teamId, t.team.id), eq(recTeamMember.candidateId, id)));
        } else if (op === "leader") {
            if (!id || !joined(t).some((m) => m.id === id)) return tidakAda();
            // The turn is kept under the leader's id: it goes to the new one, in its place.
            await tx
                .update(recSlotAssignment)
                .set({ candidateId: id })
                .where(and(eq(recSlotAssignment.candidateId, t.team.leaderId), eq(recSlotAssignment.stage, "tubes")));
            await ubah({ leaderId: id });
        } else if (op === "disband") {
            if (await adaNilai(tx, t.team.id)) return new Tolak("ada_nilai");
            await tx
                .delete(recSlotAssignment)
                .where(and(eq(recSlotAssignment.candidateId, t.team.leaderId), eq(recSlotAssignment.stage, "tubes")));
            await tx.delete(recTeam).where(eq(recTeam.id, t.team.id));
        } else return dataSalah("op");
        return t.team.id;
    });
    if (r instanceof Tolak) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_tim_admin", { op, team: r, id: b.candidateId ?? null });
    res.status(200).json({ ok: true, teamId: r });
}

/** Everyone in Tubes without a team is grouped into teams of the size the Akademik set (each group keeps the size it got). */
export async function handleTimOtomatis(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const c = await wajibHakPlot(res, s);
    if (!c) return;
    const layak = await muatKelayakan(c.db, c.edisiId, c.events, c.now);
    const r = await tulis(c, async (tx) => {
        if (await sudahDikirim(tx, c)) return new Tolak("tahap_terkirim");
        const tims = await muatTim(tx, c.edisiId);
        const punya = new Set(tims.flatMap((t) => joined(t).map((m) => m.id)));
        const sisa = layak.filter((x) => !punya.has(x.id)).map((x) => x.id);
        const [urut] = dealTeams(sisa, 1, Math.random);
        const grup = groupLeftovers(urut, c.setting.teamMin, c.setting.teamMax);
        const nama = tims.map((t) => t.team.name);
        for (const g of grup) {
            nama.push(nomorBaru(nama));
            const [t] = await tx
                .insert(recTeam)
                .values({ editionId: c.edisiId, leaderId: g[0], size: g.length, name: nama.at(-1) })
                .returning({ id: recTeam.id });
            await tx
                .delete(recTeamMember)
                .where(and(inArray(recTeamMember.candidateId, g), eq(recTeamMember.status, "invited")));
            await tx
                .insert(recTeamMember)
                .values(g.map((id) => ({ teamId: t.id, candidateId: id, status: "joined" as const, by: s.nim })));
        }
        return { teams: grup.length, people: sisa.length };
    });
    if (r instanceof Tolak) return void jawabTolak(res, r);
    if (r.teams) await writeAudit(s.nim, "rec_tim_otomatis", r);
    res.status(200).json({ ok: true, made: r.teams });
}

/** Lock (closed) the groups so every CaAs sees theirs, or open them again (open) / hand the choice back (null). */
export async function handleKunciTim(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const mode = b.mode === null ? null : b.mode === "open" || b.mode === "closed" ? b.mode : undefined;
    if (mode === undefined) return void tolak(res, "data_salah", 400, { field: "mode" });
    const c = await wajibHakPlot(res, s);
    if (!c) return;
    await c.db
        .insert(recTubesState)
        .values({ editionId: c.edisiId, teamsLock: mode })
        .onConflictDoUpdate({ target: recTubesState.editionId, set: { teamsLock: mode } });
    await writeAudit(s.nim, "rec_tim_kunci", { mode });
    res.status(200).json({ ok: true });
}
