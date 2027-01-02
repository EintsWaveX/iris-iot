/**
 * Live Coding as the committee's room console sees it: the judge's state and queue, and every seat's progress.
 */
// ===== Imports =====

import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { bonusWorth } from "../../../src/lib/recruitment/exam/bonus.js";
import { capsOf, penaltyOf, problemWorth } from "../../../src/lib/recruitment/exam/config.js";
import { belumDikirim } from "../../../src/lib/recruitment/exam/marking.js";
import type { LccRoom, LccRoomSeat } from "../../../src/lib/recruitment/livecode/api.js";
import { livecodeResult } from "../../../src/lib/recruitment/livecode/c-problem.js";
import {
    praktikan,
    recAccount,
    recCandidate,
    recCDraft,
    recCProblem,
    recCSubmission,
    recExamRoom,
    recExamSeat,
    server,
} from "../../../src/lib/schema.js";
import { jsonBody, noStore, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { namaKandidat } from "./accounts.js";
import { wajibEdisi } from "./data.js";
import { nomorKursi, ruangDinilai } from "./livecode-common.js";
import { sapuJudgeMati, sapuKlaim } from "./livecode-judge.js";
import { muatPelaku } from "./rights.js";
import { bacaConfig } from "./room-common.js";
import { denganKunciNilai, nilaiBeku } from "./score-data.js";
import { bacaSetting } from "./settings.js";

// ===== Functions =====

/** The lab PC's judge gave a sign of life within `penilaian.judgeDiam` seconds. */
export async function judgeSiap(db: Db, now = Date.now()): Promise<boolean> {
    const { judgeDiam } = await bacaSetting(db, "penilaian");
    const [r] = await db
        .select({ id: server.id })
        .from(server)
        .where(
            and(
                sql`${server.infoSistem} -> 'judge' = 'true'::jsonb`,
                gt(server.kondisiPada, new Date(now - judgeDiam * 1000)),
            ),
        )
        .limit(1);
    return !!r;
}

/**
 * `GET lcc-judge`: whether the lab PC's judge answers, with no room needed, for the Oprec panel's
 * header. `ageSec` is how long ago the newest judge heartbeat came, null when none ever did.
 */
export async function bacaJudge(res: ApiResponse, s: SessionPayload) {
    noStore(res);
    if (s.role !== "asisten") return void tolak(res, "tanpa_hak", 403);
    const db = getDb();
    const [r] = await db
        .select({ at: server.kondisiPada })
        .from(server)
        .where(sql`${server.infoSistem} -> 'judge' = 'true'::jsonb`)
        .orderBy(desc(server.kondisiPada))
        .limit(1);
    // The newest judged job is the proof the compiler and the sandbox really worked, not just that the PC is on.
    const [j] = await db
        .select({ at: sql<Date | null>`max(${recCSubmission.finishedAt})` })
        .from(recCSubmission)
        .where(eq(recCSubmission.status, "selesai"));
    const { judgeDiam } = await bacaSetting(db, "penilaian");
    const now = Date.now();
    const ageSec = r?.at ? Math.max(0, Math.round((now - r.at.getTime()) / 1000)) : null;
    const lastAt = j?.at ? new Date(j.at).getTime() : null;
    const lastJudgedSec =
        lastAt !== null && Number.isFinite(lastAt) ? Math.max(0, Math.round((now - lastAt) / 1000)) : null;
    res.status(200).json({
        ok: true,
        judgeReady: ageSec !== null && ageSec < judgeDiam,
        ageSec,
        lastJudgedSec,
    });
}

/**
 * What the Judge card says about the judge: the lab PC's name, its compiler and sandbox when it reports them,
 * the workers the exam config asks for, the typical time of a judged run (the last 60) and the program limits.
 */
async function infoJudge(db: Db, edisiId: number, workers: number): Promise<Omit<LccRoom["info"], "canWorkers">> {
    const [[pc], waktu, batas] = await Promise.all([
        db
            .select({ nama: server.nama, info: server.infoSistem })
            .from(server)
            .where(sql`${server.infoSistem} -> 'judge' = 'true'::jsonb`)
            .orderBy(desc(server.kondisiPada))
            .limit(1),
        db.execute(
            sql`select coalesce(avg(extract(epoch from (finished_at - claimed_at)) * 1000), 0)::int as ms, count(*)::int as n
          from (select finished_at, claimed_at from rec_c_submission
                where status = 'selesai' and finished_at is not null and claimed_at is not null
                order by id desc limit 60) x`,
        ),
        db
            .select({ limits: recCProblem.limits })
            .from(recCProblem)
            .where(and(eq(recCProblem.editionId, edisiId), eq(recCProblem.status, "ready"))),
    ]);
    const rows = (Array.isArray(waktu) ? waktu : ((waktu as { rows?: unknown[] } | undefined)?.rows ?? [])) as {
        ms: number;
        n: number;
    }[];
    const w = rows[0];
    const sys = (pc?.info ?? {}) as Record<string, unknown>;
    const teks = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
    const lim = batas.map((b) => b.limits as { timeMs?: number; memKb?: number });
    return {
        host: pc?.nama ?? null,
        gcc: teks(sys.gcc),
        sandbox: teks(sys.sandbox),
        workers,
        avgMs: w && w.n > 0 ? w.ms : null,
        timeMs: lim.length ? Math.max(...lim.map((x) => x.timeMs ?? 1000)) : null,
        memKb: lim.length ? Math.max(...lim.map((x) => x.memKb ?? 65536)) : null,
    };
}

/**
 * `POST lcc-flush { id }`: Tutup Antrean. For a finished room whose Live Coding jobs the lab PC never
 * answered: they go down with `judge_mati` now instead of after the grace time, so Finalkan can go on.
 * The same people may press it as may press Finalkan (the bank right).
 *
 * `POST lcc-rejudge { id }`: the way back. Submits of a finished room the judge never answered wait for
 * it again, with their code as it was sent; not once the scores are final.
 */
export async function aturAntrean(
    req: ApiRequest,
    res: ApiResponse,
    s: SessionPayload,
    aksi: "lcc-flush" | "lcc-rejudge",
) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    noStore(res);
    if (s.role !== "asisten") return void tolak(res, "tanpa_hak", 403);
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!p || !(p.penuh || p.hak.bank)) return void tolak(res, "tanpa_hak", 403, { hak: "bank" });
    const id = Number(jsonBody(req).id);
    if (!Number.isInteger(id) || id <= 0) return void tolak(res, "data_salah", 400, { field: "id" });
    const [room] = await db
        .select({ id: recExamRoom.id, state: recExamRoom.state, rehearsal: recExamRoom.rehearsal })
        .from(recExamRoom)
        .where(and(eq(recExamRoom.id, id), eq(recExamRoom.editionId, edisi.id)))
        .limit(1);
    if (!room) return void tolak(res, "tidak_ditemukan", 404);
    if (room.state.stage !== "finished") return void tolak(res, "tahap_salah", 409);
    if (aksi === "lcc-rejudge") {
        const lagi = await denganKunciNilai(db, edisi.id, async (tx) => {
            if (!room.rehearsal && (await nilaiBeku(tx, edisi.id))) return null;
            return tx
                .update(recCSubmission)
                .set({
                    status: "antre",
                    kode: null,
                    claimedAt: null,
                    serverId: null,
                    finishedAt: null,
                    retried: false,
                    requeuedAt: new Date(),
                })
                .where(
                    and(
                        // By the seats in the room now, as they are counted: one may have moved here.
                        inArray(
                            recCSubmission.seatId,
                            tx.select({ id: recExamSeat.id }).from(recExamSeat).where(eq(recExamSeat.roomId, room.id)),
                        ),
                        eq(recCSubmission.kind, "submit"),
                        eq(recCSubmission.status, "gagal"),
                        inArray(recCSubmission.kode, ["judge_mati", "agen_diam"]),
                    ),
                )
                .returning({ id: recCSubmission.id });
        });
        if (!lagi) return void tolak(res, "nilai_final", 409);
        await writeAudit(s.nim, "rec_antrean_ulang", { id: room.id, count: lagi.length });
        return void res.status(200).json({ ok: true, count: lagi.length });
    }
    const count = await sapuJudgeMati(db, { roomId: room.id, paksa: true });
    await writeAudit(s.nim, "rec_antrean_tutup", { id: room.id, count });
    res.status(200).json({ ok: true, count });
}

export async function bacaRuang(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    noStore(res);
    if (s.role !== "asisten") return void tolak(res, "tanpa_hak", 403);
    const p = await muatPelaku(db, edisi.id, s.nim);
    const room = await ruangDinilai(db, edisi.id, Number(req.query.id), p, s.nim);
    if (!room) return void tolak(res, "tanpa_hak", 403);
    const config = await bacaConfig(db, edisi.id);
    await sapuKlaim(db);
    await sapuJudgeMati(db);
    const seats = await db.select().from(recExamSeat).where(eq(recExamSeat.roomId, room.id));
    const ids = seats.map((x) => x.id);
    const [nomor, kand, problems, subs, queue, draf] = await Promise.all([
        nomorKursi(db, room),
        ids.length
            ? db
                  .select({ id: recCandidate.id, nama: namaKandidat })
                  .from(recCandidate)
                  .leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))
                  .leftJoin(praktikan, eq(praktikan.nim, recCandidate.nim))
                  .where(
                      inArray(
                          recCandidate.id,
                          seats.map((x) => x.candidateId),
                      ),
                  )
            : [],
        db
            .select({
                id: recCProblem.id,
                title: recCProblem.title,
                tier: recCProblem.tier,
                body: recCProblem.body,
            })
            .from(recCProblem)
            .where(eq(recCProblem.editionId, edisi.id)),
        ids.length ? db.select().from(recCSubmission).where(inArray(recCSubmission.seatId, ids)) : [],
        db
            .select({ status: recCSubmission.status, n: sql<number>`count(*)::int` })
            .from(recCSubmission)
            .where(sql`${recCSubmission.status} in ('antre', 'diambil')`)
            .groupBy(recCSubmission.status),
        ids.length ? db.select().from(recCDraft).where(inArray(recCDraft.seatId, ids)) : [],
    ]);
    const nama = new Map(kand.map((k) => [k.id, k.nama ?? ""]));
    const info = new Map(problems.map((x) => [x.id, x]));
    const submit = subs.filter((x) => x.kind === "submit");
    const hilang = (x: (typeof subs)[number]) =>
        x.kind === "submit" && (x.kode === "judge_mati" || x.kode === "agen_diam");
    const out: LccRoomSeat[] = seats.map((seat) => {
        const lcDraw = (seat.draw as { livecode?: { problems?: number[]; bonus?: number[] } }).livecode;
        const bonusIds = new Set(lcDraw?.bonus ?? []);
        const dealt = [...(lcDraw?.problems ?? []), ...(lcDraw?.bonus ?? [])];
        const mine = subs.filter((x) => x.seatId === seat.id);
        const hand = dealt.flatMap((id) => {
            const pr = info.get(id);
            return pr
                ? [
                      {
                          problemId: id,
                          points: bonusIds.has(id)
                              ? bonusWorth(problemWorth(config, pr.tier, pr.body.points), config.bonus.nilaiPersen)
                              : problemWorth(config, pr.tier, pr.body.points),
                          title: pr.title,
                      },
                  ]
                : [];
        });
        const live = livecodeResult(
            hand.map((h) => ({
                problemId: h.problemId,
                points: h.points,
                runs: mine
                    .filter(
                        (x) => x.problemId === h.problemId && x.kind === "submit" && x.status === "selesai" && x.total,
                    )
                    .map((x) => ({
                        passed: x.passed ?? 0,
                        total: x.total ?? 0,
                        at: x.requestedAt.getTime(),
                        auto: x.otomatis,
                    })),
            })),
            penaltyOf(config),
        );
        return {
            seatId: seat.id,
            no: nomor.get(seat.id) ?? null,
            nama: nama.get(seat.candidateId) ?? "",
            dealt: dealt.length > 0,
            problems: live.problems.map((pr, i) => ({
                problemId: pr.problemId,
                title: hand[i].title,
                points: pr.points,
                got: pr.got,
                passed: pr.best?.passed ?? null,
                total: pr.best?.total ?? null,
                fails: pr.fails,
                lost: pr.lost,
            })),
            got: live.total,
            waiting: mine.filter((x) => x.status === "antre" || x.status === "diambil").length,
            macet: mine.filter(hilang).length,
            lastAt: mine.length ? Math.max(...mine.map((x) => x.requestedAt.getTime())) : null,
            draf: belumDikirim(
                draf.filter((x) => x.seatId === seat.id),
                submit.filter((x) => x.seatId === seat.id),
                new Map(dealt.map((id) => [id, info.get(id)?.body.starter ?? ""])),
            ).length,
        };
    });
    const infoJ = await infoJudge(db, edisi.id, config.livecode.workers);
    const body: LccRoom = {
        judgeReady: await judgeSiap(db),
        info: { ...infoJ, canWorkers: p?.hak.bank === true },
        queue: {
            waiting: queue.find((q) => q.status === "antre")?.n ?? 0,
            running: queue.find((q) => q.status === "diambil")?.n ?? 0,
        },
        cap: capsOf(config).livecode,
        macet: subs.filter(hilang).length,
        seats: out.sort((a, b) => (a.no ?? 1e9) - (b.no ?? 1e9) || a.seatId - b.seatId),
    };
    res.status(200).json({ ok: true, ...body });
}
