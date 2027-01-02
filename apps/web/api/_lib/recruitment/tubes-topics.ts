/**
 * Tubes topics and the double roulette: the group, then its topic.
 */
// ===== Imports =====

import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import type { Db } from "../../../src/lib/db.js";
import { isObj, textIn } from "../../../src/lib/guards.js";
import { drawTopic } from "../../../src/lib/recruitment/tubes/tubes.js";
import { recTeam, recTubesTopic } from "../../../src/lib/schema.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatPelaku, wajibHak } from "./rights.js";
import { jawabTolak, nomor, tidakAda, Tolak, tulis } from "./tubes-common.js";
import { joined, muatTim, type Tim } from "./tubes-teams.js";
import { muatKonteks } from "./tubes.js";

// ===== Helpers =====

async function wajibHakTopik(res: ApiResponse, s: SessionPayload) {
    const c = await muatKonteks(res);
    if (!c) return null;
    const p = await muatPelaku(c.db, c.edisiId, s.nim);
    if (!wajibHak(res, p, "bank")) return null;
    return c;
}

export const muatTopik = (db: Db, edisiId: number) =>
    db
        .select()
        .from(recTubesTopic)
        .where(eq(recTubesTopic.editionId, edisiId))
        .orderBy(asc(recTubesTopic.sort), asc(recTubesTopic.id));

/** Teams per topic, counting the ones the roulette picked but did not reveal yet (they hold a seat too). */
const dipakaiTopik = (tims: readonly Tim[]) => {
    const out = new Map<number, number>();
    for (const t of tims) if (t.team.topicId) out.set(t.team.topicId, (out.get(t.team.topicId) ?? 0) + 1);
    return out;
};

// ===== Handlers =====

export async function handleTopikSimpan(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const title = textIn(b.title, 80);
    const brief = textIn(b.brief, 2000);
    const cap = Number(b.cap);
    if (!title) return void tolak(res, "data_salah", 400, { field: "title" });
    if (!brief) return void tolak(res, "data_salah", 400, { field: "brief" });
    if (!Number.isInteger(cap) || cap < 1 || cap > 40) return void tolak(res, "data_salah", 400, { field: "cap" });
    const c = await wajibHakTopik(res, s);
    if (!c) return;
    const id = b.id === undefined ? null : nomor(b.id);
    if (id) {
        const ini = and(eq(recTubesTopic.id, id), eq(recTubesTopic.editionId, c.edisiId));
        // `dari`: the topic as the form opened it. A colleague's newer text is not written over.
        const dari = isObj(b.dari) ? b.dari : null;
        const r = await c.db
            .update(recTubesTopic)
            .set({ title, brief, cap })
            .where(
                dari
                    ? and(
                          ini,
                          eq(recTubesTopic.title, String(dari.title)),
                          eq(recTubesTopic.brief, String(dari.brief)),
                          eq(recTubesTopic.cap, nomor(dari.cap) ?? 0),
                      )
                    : ini,
            )
            .returning({ id: recTubesTopic.id });
        if (!r.length) {
            const ada = await c.db.select({ id: recTubesTopic.id }).from(recTubesTopic).where(ini);
            return void (ada.length ? tolak(res, "berubah", 409) : tolak(res, "tidak_ada", 404));
        }
    } else {
        const [m] = await c.db
            .select({ n: sql<number>`coalesce(max(${recTubesTopic.sort}), 0)::int` })
            .from(recTubesTopic)
            .where(eq(recTubesTopic.editionId, c.edisiId));
        await c.db.insert(recTubesTopic).values({ editionId: c.edisiId, title, brief, cap, sort: (m?.n ?? 0) + 1 });
    }
    await writeAudit(s.nim, "rec_tubes_topik", { id, title });
    res.status(200).json({ ok: true });
}

export async function handleTopikHapus(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const id = nomor(jsonBody(req).id);
    if (!id) return void tolak(res, "data_salah", 400, { field: "id" });
    const c = await wajibHakTopik(res, s);
    if (!c) return;
    await tulis(c, async (tx) => {
        // Its groups wait for the wheel again: without this they would have no topic and never be drawn.
        await tx
            .update(recTeam)
            .set({ topicId: null, drawnAt: null })
            .where(and(eq(recTeam.topicId, id), eq(recTeam.editionId, c.edisiId)));
        await tx.delete(recTubesTopic).where(and(eq(recTubesTopic.id, id), eq(recTubesTopic.editionId, c.edisiId)));
    });
    await writeAudit(s.nim, "rec_tubes_topik_hapus", { id });
    res.status(200).json({ ok: true });
}

export async function handleTopikAtur(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const teamId = nomor(b.teamId);
    const topicId = b.topicId === null ? null : nomor(b.topicId);
    if (!teamId || (b.topicId !== null && !topicId)) return void tolak(res, "data_salah", 400);
    const c = await wajibHakTopik(res, s);
    if (!c) return;
    const r = await tulis(c, async (tx) => {
        if (topicId) {
            const [x] = await tx
                .select({ id: recTubesTopic.id })
                .from(recTubesTopic)
                .where(and(eq(recTubesTopic.id, topicId), eq(recTubesTopic.editionId, c.edisiId)));
            if (!x) return [];
        }
        return (
            tx
                .update(recTeam)
                // Panitia's own hand shows at once: it is an exception to the roulette, so nothing waits for a reveal.
                .set({ topicId, drawnAt: topicId ? new Date() : null })
                .where(and(eq(recTeam.id, teamId), eq(recTeam.editionId, c.edisiId)))
                .returning({ id: recTeam.id })
        );
    });
    if (!r.length) return void tolak(res, "tidak_ada", 404);
    await writeAudit(s.nim, "rec_tubes_topik_atur", { teamId, topicId });
    res.status(200).json({ ok: true });
}

/**
 * The double roulette, one spin: the server picks the group, then its topic (never the page). The topic stays
 * hidden from the members (drawnAt unset) until the reveal, so the wheels can finish before anyone sees it.
 * A pick that was never revealed (a closed tab) is handed back instead of re-rolled.
 */
export async function handleRoulette(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const c = await wajibHakTopik(res, s);
    if (!c) return;
    const pick = await tulis(c, async (tx) => {
        const [tims, topik] = [await muatTim(tx, c.edisiId), await muatTopik(tx, c.edisiId)];
        if (!topik.length) return tidakAda();
        // Two panels spinning at once get the same pick: the second finds the first one's, not revealed yet.
        const tunggu = tims.filter((t) => !t.team.drawnAt && joined(t).length > 0);
        if (!tunggu.length) return null;
        const left = tunggu.length;
        const tertunda = tunggu.find((t) => t.team.topicId);
        if (tertunda) return { teamId: tertunda.team.id, topicId: tertunda.team.topicId!, left };
        const { id } = tunggu[Math.floor(Math.random() * left)].team;
        const topicId = drawTopic(topik, dipakaiTopik(tims), Math.random())!;
        await tx.update(recTeam).set({ topicId }).where(eq(recTeam.id, id));
        return { teamId: id, topicId, left };
    });
    if (pick instanceof Tolak) return void jawabTolak(res, pick);
    if (pick) await writeAudit(s.nim, "rec_tubes_roulette", pick);
    res.status(200).json({ ok: true, pick });
}

/** The wheels stopped: the topic now shows to the group's members. */
export async function handleRouletteReveal(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const teamId = nomor(jsonBody(req).teamId);
    if (!teamId) return void tolak(res, "data_salah", 400, { field: "teamId" });
    const c = await wajibHakTopik(res, s);
    if (!c) return;
    const r = await c.db
        .update(recTeam)
        .set({ drawnAt: new Date() })
        .where(
            and(
                eq(recTeam.id, teamId),
                eq(recTeam.editionId, c.edisiId),
                isNull(recTeam.drawnAt),
                sql`${recTeam.topicId} is not null`,
            ),
        )
        .returning({ id: recTeam.id });
    if (!r.length) return void tolak(res, "tidak_ada", 404);
    await writeAudit(s.nim, "rec_tubes_roulette_reveal", { teamId });
    res.status(200).json({ ok: true });
}

/** The quick way out: every group still waiting gets its topic and the reveal in one go, with no wheels. */
export async function handleUndi(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const c = await wajibHakTopik(res, s);
    if (!c) return;
    const hasil = await tulis(c, async (tx) => {
        const [tims, topik] = [await muatTim(tx, c.edisiId), await muatTopik(tx, c.edisiId)];
        if (!topik.length) return tidakAda();
        const dipakai = dipakaiTopik(tims);
        const out: { teamId: number; topicId: number }[] = [];
        for (const { team } of tims.filter((t) => !t.team.drawnAt && joined(t).length > 0)) {
            const topicId = team.topicId ?? drawTopic(topik, dipakai, Math.random())!;
            if (!team.topicId) dipakai.set(topicId, (dipakai.get(topicId) ?? 0) + 1);
            await tx.update(recTeam).set({ topicId, drawnAt: new Date() }).where(eq(recTeam.id, team.id));
            out.push({ teamId: team.id, topicId });
        }
        return out;
    });
    if (hasil instanceof Tolak) return void jawabTolak(res, hasil);
    await writeAudit(s.nim, "rec_tubes_undi", { count: hasil.length });
    res.status(200).json({ ok: true, drawn: hasil });
}

export async function handleUndiUlang(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const c = await wajibHakTopik(res, s);
    if (!c) return;
    await tulis(c, (tx) =>
        tx.update(recTeam).set({ topicId: null, drawnAt: null }).where(eq(recTeam.editionId, c.edisiId)),
    );
    await writeAudit(s.nim, "rec_tubes_undi_ulang", {});
    res.status(200).json({ ok: true });
}
