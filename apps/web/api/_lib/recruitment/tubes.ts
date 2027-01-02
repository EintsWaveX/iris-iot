/**
 * Tubes, the CaAs's side and what the Panitia's side shares. The rules are in src/lib/recruitment/tubes/tubes.ts; the answers' shapes in
 * recruitment/tubes/api.ts. The Panitia's board and writes are in recruitment/tubes-panel.ts.
 *
 * A CaAs never makes, joins or leaves a team and never picks a topic: Panitia
 * build and lock the groups, and the roulette hands out the topics. The CaAs
 * only reads and submits:
 *   GET  tubes                waiting, or the team, its topic and submission
 *   POST tubes-file-ticket    { part, name, size, sha256 }  where to PUT one file
 *   POST tubes-file-save      { part, ticket } or { part, link }
 *   POST tubes-file-delete    { part, at? }  at: the submission time of the file they saw
 *   GET  tubes-file           ?team=&part=  a read link (the team's members and examiners, or Panitia)
 */
// ===== Imports =====

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getSessionSecret, writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { bacaTanda, tandaiJson } from "../../../src/lib/live/tickets.js";
import { bebas } from "../../../src/lib/recruitment/free-mode.js";
import type {
    TubesFileLink,
    TubesFileView,
    TubesMine,
    TubesTeamView,
    TubesTimes,
} from "../../../src/lib/recruitment/tubes/api.js";
import {
    checkFile,
    checkLink,
    eventStart,
    presentasiEvent,
    submissionCloseAt,
    submissionOpenAt,
    submissionStatus,
    submitAllowed,
    submitState,
    teamsLocked,
    techmeetEvent,
    type TubesPart,
    type TubesSetting,
} from "../../../src/lib/recruitment/tubes/tubes.js";
import type { RecEvent } from "../../../src/lib/recruitment/types.js";
import {
    asisten,
    recSlot,
    recSlotAssignment,
    recTeam,
    recTeamExaminer,
    recTubesFile,
    recTubesState,
    recTubesTopic,
    type RecTubesStateRow,
} from "../../../src/lib/schema.js";
import { kunciTubes, TP_MIME } from "../../../src/lib/tp/r2.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { SimpanGalat, simpanSiap, tiketUnggah, urlBaca } from "../tp/storage.js";
import { muatEvents, muatKandidat, muatKolam, tahuSampai, wajibEdisi } from "./data.js";
import { pastikanTim } from "./practice-samples.js";
import { anggotaPanitia, muatPelaku } from "./rights.js";
import { bacaSetting } from "./settings.js";
import { joined, mentori, muatKelayakan, muatPj, muatTim, namaTim, type Tim } from "./tubes-teams.js";
import { depNyata } from "./uploads.js";
import { SHA256_RE } from "../../../src/lib/guards.js";
import type { Handler } from "../shared/actions.js";

// ===== Types =====

/* ------------------------------------------------------------ shared reading */

export interface Konteks {
    db: Db;
    edisiId: number;
    events: RecEvent[];
    now: Date;
    setting: TubesSetting;
    state: RecTubesStateRow | null;
}

/* ------------------------------------------------------------ a CaAs reads */

type Dalam = { c: Konteks; k: NonNullable<Awaited<ReturnType<typeof muatKandidat>>>; tims: Tim[] };

/* ------------------------------------------------------------ the submission */

interface TiketTubes {
    j: "tubes-ok";
    k: string;
    n: number;
    s: string;
    team: number;
    ed: number;
    part: string;
    nim: string;
    t: number;
}

// ===== Constants =====

const TIKET_TUBES_DETIK = 25 * 60;

export const S7_OPREC_GET: Record<string, Handler> = { tubes: handleMine };

export const S7_OPREC_POST: Record<string, Handler> = {
    "tubes-file-ticket": handleTiketFile,
    "tubes-file-save": handleSimpanFile,
    "tubes-file-delete": handleHapusFile,
};

// ===== Helpers =====

export async function muatState(db: Db, edisiId: number): Promise<RecTubesStateRow | null> {
    const [r] = await db.select().from(recTubesState).where(eq(recTubesState.editionId, edisiId));
    return r ?? null;
}

/** A handed-in file as a page shows it; only a link carries its address, a stored file is fetched with a ticket. */
export const fileView = (f: typeof recTubesFile.$inferSelect): TubesFileView => ({
    part: f.part,
    kind: f.kind,
    name: f.name,
    size: f.size,
    url: f.kind === "link" ? f.url : null,
    at: f.at.toISOString(),
    by: f.by,
});

export async function muatKonteks(res: ApiResponse): Promise<Konteks | null> {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return null;
    const [events, setting, state] = await Promise.all([
        muatEvents(db, edisi.id),
        bacaSetting(db, "tim"),
        muatState(db, edisi.id),
    ]);
    return { db, edisiId: edisi.id, events, now: new Date(), setting, state };
}

export function waktu(c: Konteks, override: { until: Date | null } | null): TubesTimes {
    const tm = techmeetEvent(c.events);
    const pres = presentasiEvent(c.events);
    const open = submissionOpenAt(c.events);
    const close = submissionCloseAt(c.events);
    return {
        now: c.now.toISOString(),
        locked: teamsLocked(c.state?.teamsLock),
        openAt: open ? open.toISOString() : null,
        closeAt: close ? close.toISOString() : null,
        submit: submitState(close, open, c.now, override),
        techmeetAt: tm ? eventStart(tm).toISOString() : null,
        presentasiAt: pres ? eventStart(pres).toISOString() : null,
    };
}

export async function muatFile(db: Db, teamIds: number[]) {
    if (!teamIds.length) return [];
    return db.select().from(recTubesFile).where(inArray(recTubesFile.teamId, teamIds));
}

export const overrideDari = (t: Tim) =>
    t.team.overrideNote && t.team.overrideBy && t.team.overrideAt
        ? {
              note: t.team.overrideNote,
              by: t.team.overrideBy,
              until: t.team.overrideUntil ? t.team.overrideUntil.toISOString() : null,
              at: t.team.overrideAt.toISOString(),
          }
        : null;

/** The Presentasi turn of a team (`menit` from one turn to the next): its table, the start of its turn and the room the calendar gives the Presentasi. */
async function giliranTim(
    db: Db,
    edisiId: number,
    leaderId: number,
    menit: number,
    place: string,
): Promise<{ table: string; startsAt: string; place: string; pos: number; slotId: number } | null> {
    const [a] = await db
        .select({ slotId: recSlotAssignment.slotId, id: recSlotAssignment.id })
        .from(recSlotAssignment)
        .innerJoin(recSlot, eq(recSlot.id, recSlotAssignment.slotId))
        .where(
            and(
                eq(recSlotAssignment.candidateId, leaderId),
                eq(recSlotAssignment.stage, "tubes"),
                eq(recSlot.editionId, edisiId),
            ),
        )
        .limit(1);
    if (!a) return null;
    const [slot] = await db.select().from(recSlot).where(eq(recSlot.id, a.slotId));
    const urut = await db
        .select({ id: recSlotAssignment.id })
        .from(recSlotAssignment)
        .where(and(eq(recSlotAssignment.slotId, a.slotId), eq(recSlotAssignment.stage, "tubes")))
        .orderBy(asc(recSlotAssignment.id));
    const pos = Math.max(
        0,
        urut.findIndex((x) => x.id === a.id),
    );
    return {
        table: slot.room,
        startsAt: new Date(slot.startsAt.getTime() + pos * menit * 60_000).toISOString(),
        place,
        pos,
        slotId: slot.id,
    };
}

/**
 * What the Tubes Cutting shows beside the Presentasi mean, by candidate id: the team, its topic and how complete its
 * submission is. Earlier stage totals stay context only.
 */
export async function muatTubesCutting(c: Konteks): Promise<
    Map<
        number,
        {
            team: string | null;
            topic: string | null;
            submission: "none" | "partial" | "complete" | "late" | "over" | null;
        }
    >
> {
    const tims = await muatTim(c.db, c.edisiId);
    const topik = await c.db.select().from(recTubesTopic).where(eq(recTubesTopic.editionId, c.edisiId));
    const files = await muatFile(
        c.db,
        tims.map((t) => t.team.id),
    );
    const out = new Map<
        number,
        {
            team: string | null;
            topic: string | null;
            submission: "none" | "partial" | "complete" | "late" | "over" | null;
        }
    >();
    for (const t of tims) {
        const o = overrideDari(t);
        const times = waktu(c, o ? { until: o.until ? new Date(o.until) : null } : null);
        const parts = new Set(files.filter((f) => f.teamId === t.team.id).map((f) => f.part));
        const submission = submissionStatus(parts, c.setting, times.submit, !!o);
        const topic = topik.find((x) => x.id === t.team.topicId)?.title ?? null;
        for (const m of joined(t))
            out.set(m.id, {
                team: namaTim(t),
                topic,
                submission,
            });
    }
    return out;
}

/** The CaAs's candidate row, checked to be in Tubes; the 4xx answer is written here. */
async function wajibLayak(res: ApiResponse, s: SessionPayload): Promise<Dalam | null> {
    const c = await muatKonteks(res);
    if (!c) return null;
    const k = await muatKandidat(c.db, c.edisiId, s.nim);
    if (!k) return (void tolak(res, "tidak_ditemukan", 404), null);
    const layak = await muatKelayakan(c.db, c.edisiId, c.events, c.now);
    if (!layak.some((x) => x.id === k.id) || !(await tahuSampai(c.db, c.events, k, "tubes", c.now)))
        return (void tolak(res, "bukan_tahap", 403), null);
    return { c, k, tims: await muatTim(c.db, c.edisiId) };
}

const milikKu = (tims: readonly Tim[], id: number) =>
    tims.find((t) => t.members.some((m) => m.id === id && m.status === "joined")) ?? null;

/** "WAS, BAR": the examiners of a group, in order. */
const kodePenguji = async (db: Db, teamId: number) =>
    (
        await db
            .select({ kode: asisten.kode })
            .from(recTeamExaminer)
            .innerJoin(asisten, eq(asisten.nim, recTeamExaminer.asistenNim))
            .where(eq(recTeamExaminer.teamId, teamId))
            .orderBy(asc(recTeamExaminer.pos))
    )
        .map((x) => x.kode)
        .join(", ");

async function bacaTiketTubes(token: unknown): Promise<TiketTubes | null> {
    if (typeof token !== "string" || !token) return null;
    const r = await bacaTanda(token, getSessionSecret());
    if (!r.ok || !r.isi || typeof r.isi !== "object") return null;
    const t = r.isi as Partial<TiketTubes>;
    if (t.j !== "tubes-ok" || typeof t.t !== "number") return null;
    if (Math.floor(Date.now() / 1000) - t.t > TIKET_TUBES_DETIK) return null;
    if (
        typeof t.k !== "string" ||
        typeof t.n !== "number" ||
        typeof t.s !== "string" ||
        typeof t.team !== "number" ||
        typeof t.ed !== "number" ||
        typeof t.part !== "string" ||
        typeof t.nim !== "string"
    )
        return null;
    return t as TiketTubes;
}

/** The team of the CaAs and whether the submission is open for it; the refusal is written here. */
async function wajibKirim(
    res: ApiResponse,
    s: SessionPayload,
): Promise<{ d: Dalam; t: Tim; part: (key: unknown) => TubesPart | undefined } | null> {
    const d = await wajibLayak(res, s);
    if (!d) return null;
    // Free mode: with no team, one is made so there is somewhere to put the files.
    if (bebas() && !milikKu(d.tims, d.k.id)) {
        await pastikanTim(d.c.db, d.c.edisiId, d.k.id, d.k.nim);
        d.tims = await muatTim(d.c.db, d.c.edisiId);
    }
    const t = teamsLocked(d.c.state?.teamsLock) ? milikKu(d.tims, d.k.id) : null;
    if (!t) return (void tolak(res, "belum_punya_tim", 409), null);
    const o = overrideDari(t);
    const state = waktu(d.c, o ? { until: o.until ? new Date(o.until) : null } : null).submit;
    if (!submitAllowed(state)) {
        tolak(res, state === "belum" ? "belum_buka" : "tutup", 409);
        return null;
    }
    return { d, t, part: (key) => d.c.setting.parts.find((p) => p.key === key) };
}

// ===== Handlers =====

/** Until Panitia lock the groups a CaAs gets no team, only the news that they are waiting. */
async function handleMine(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const c = await muatKonteks(res);
    if (!c) return;
    const k = await muatKandidat(c.db, c.edisiId, s.nim);
    const kosong = (eligible: boolean): TubesMine => ({
        ok: true,
        eligible,
        setting: c.setting,
        times: waktu(c, null),
        team: null,
    });
    if (!k) return void res.status(200).json(kosong(false));
    const layak = await muatKelayakan(c.db, c.edisiId, c.events, c.now);
    if (!layak.some((x) => x.id === k.id) || !(await tahuSampai(c.db, c.events, k, "tubes", c.now)))
        return void res.status(200).json(kosong(false));
    if (!teamsLocked(c.state?.teamsLock)) return void res.status(200).json(kosong(true));

    let tims = await muatTim(c.db, c.edisiId);
    // Free mode (Mode Latihan): a practicing CaAs with no team gets one, so there is always something to try.
    if (bebas() && !milikKu(tims, k.id)) {
        await pastikanTim(c.db, c.edisiId, k.id, k.nim);
        tims = await muatTim(c.db, c.edisiId);
    }
    const t = milikKu(tims, k.id);
    if (!t) return void res.status(200).json(kosong(true));

    const files = await muatFile(c.db, [t.team.id]);
    const parts = new Set(files.map((f) => f.part));
    const o = overrideDari(t);
    const times = waktu(c, o ? { until: o.until ? new Date(o.until) : null } : null);
    const [tp] = t.team.topicId
        ? await c.db.select().from(recTubesTopic).where(eq(recTubesTopic.id, t.team.topicId))
        : [];
    // The roulette reveals a topic by setting drawnAt: before that the team knows nothing of it.
    const tampil = !!tp && !!t.team.drawnAt;
    const { minutes, jeda } = await bacaSetting(c.db, "tubesNilai");
    const turn = await giliranTim(
        c.db,
        c.edisiId,
        t.team.leaderId,
        minutes + jeda,
        presentasiEvent(c.events)?.place ?? "",
    );
    const team: TubesTeamView = {
        id: t.team.id,
        name: namaTim(t),
        mentor: t.team.mentor || (c.state?.plotLockedAt ? await kodePenguji(c.db, t.team.id) : ""),
        deskripsi: tampil ? t.team.deskripsi : null,
        members: joined(t).map((m) => ({
            candidateId: m.id,
            nim: m.nim,
            nama: m.nama,
            kelas: m.kelas,
            leader: m.id === t.team.leaderId,
            me: m.id === k.id,
        })),
        size: joined(t).length,
        topic: tampil && tp ? { id: tp.id, title: tp.title, brief: tp.brief } : null,
        files: files.map(fileView),
        status: submissionStatus(parts, c.setting, times.submit, !!o),
        override: o,
        turn: turn ? { table: turn.table, startsAt: turn.startsAt, place: turn.place } : null,
    };
    res.status(200).json({
        ok: true,
        eligible: true,
        setting: c.setting,
        times,
        team,
    } satisfies TubesMine);
}

async function handleTiketFile(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const w = await wajibKirim(res, s);
    if (!w) return;
    const part = w.part(b.part);
    const name = typeof b.name === "string" ? b.name : "";
    const size = typeof b.size === "number" && Number.isInteger(b.size) ? b.size : -1;
    const sha = typeof b.sha256 === "string" ? b.sha256.toLowerCase() : "";
    if (!SHA256_RE.test(sha) || !name || name.length > 160) return void tolak(res, "data_salah", 400);
    const bad = checkFile(part, name, size);
    if (bad) return void tolak(res, bad === "ekstensi" ? "ekstensi" : bad, 400);
    if (!simpanSiap()) return void tolak(res, "belum_diatur", 503);
    const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
    const key = kunciTubes(w.d.c.edisiId, w.t.team.id, part!.key, sha, ext);
    const [ada] = await w.d.c.db
        .select()
        .from(recTubesFile)
        .where(and(eq(recTubesFile.teamId, w.t.team.id), eq(recTubesFile.part, part!.key)));
    if (ada?.sha256 === sha && ada.key === key)
        return void res.status(200).json({ ok: true, sama: true, url: null, ticket: "", key });
    const put = await tiketUnggah({ kunci: key, ukuran: size, sha256: sha, halaman: 1 });
    const tiket = await tandaiJson(
        {
            j: "tubes-ok",
            k: key,
            n: size,
            s: sha,
            team: w.t.team.id,
            ed: w.d.c.edisiId,
            part: part!.key,
            nim: s.nim,
            t: Math.floor(Date.now() / 1000),
        } satisfies TiketTubes,
        getSessionSecret(),
    );
    res.status(200).json({ ok: true, sama: false, url: put.url, ticket: tiket, key });
}

async function handleSimpanFile(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const w = await wajibKirim(res, s);
    if (!w) return;
    const part = w.part(b.part);
    if (!part) return void tolak(res, "bagian_salah", 400);
    const db = w.d.c.db;
    if (b.link !== undefined) {
        if (!part.link) return void tolak(res, "bagian_salah", 400);
        const url = checkLink(b.link);
        if (!url) return void tolak(res, "link_salah", 400);
        await db
            .insert(recTubesFile)
            .values({
                teamId: w.t.team.id,
                part: part.key,
                kind: "link",
                url,
                key: null,
                sha256: null,
                name: new URL(url).hostname,
                size: 0,
                by: s.nim,
            })
            .onConflictDoUpdate({
                target: [recTubesFile.teamId, recTubesFile.part],
                set: {
                    kind: "link",
                    url,
                    key: null,
                    sha256: null,
                    name: new URL(url).hostname,
                    size: 0,
                    at: new Date(),
                    by: s.nim,
                },
            });
        await writeAudit(s.nim, "rec_tubes_file", { team: w.t.team.id, part: part.key, link: true });
        return void res.status(200).json({ ok: true });
    }
    const t = await bacaTiketTubes(b.ticket);
    if (!t || t.nim !== s.nim || t.team !== w.t.team.id || t.ed !== w.d.c.edisiId || t.part !== part.key)
        return void tolak(res, "data_salah", 400, { field: "ticket" });
    if (!simpanSiap()) return void tolak(res, "belum_diatur", 503);
    const h = await depNyata
        .kepala(t.k)
        .catch(() => ({ ada: false }) as { ada: boolean; ukuran?: number; sha256?: string | null });
    if (!h.ada) return void tolak(res, "berkas_hilang", 409);
    if (h.ukuran !== t.n || h.sha256 !== t.s) return void tolak(res, "berkas_beda", 409);
    const nama = typeof b.name === "string" && b.name.trim() ? b.name.trim().slice(0, 160) : t.k.split("/").pop()!;
    await db
        .insert(recTubesFile)
        .values({
            teamId: w.t.team.id,
            part: part.key,
            kind: "file",
            key: t.k,
            url: null,
            sha256: t.s,
            name: nama,
            size: t.n,
            by: s.nim,
        })
        .onConflictDoUpdate({
            target: [recTubesFile.teamId, recTubesFile.part],
            set: {
                kind: "file",
                key: t.k,
                url: null,
                sha256: t.s,
                name: nama,
                size: t.n,
                at: new Date(),
                by: s.nim,
            },
        });
    await writeAudit(s.nim, "rec_tubes_file", { team: w.t.team.id, part: part.key, size: t.n });
    res.status(200).json({ ok: true });
}

async function handleHapusFile(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const w = await wajibKirim(res, s);
    if (!w) return;
    const b = jsonBody(req);
    const part = w.part(b.part);
    if (!part) return void tolak(res, "bagian_salah", 400);
    const at = typeof b.at === "string" && !Number.isNaN(Date.parse(b.at)) ? b.at : null;
    const hapus = await w.d.c.db
        .delete(recTubesFile)
        .where(
            and(
                eq(recTubesFile.teamId, w.t.team.id),
                eq(recTubesFile.part, part.key),
                // The page's time has milliseconds, the column microseconds
                at ? sql`date_trunc('milliseconds', ${recTubesFile.at}) = ${at}::timestamptz` : undefined,
            ),
        )
        .returning({ id: recTubesFile.id });
    // A teammate replaced or deleted it while this person was being asked
    if (at && !hapus.length) return void tolak(res, "sudah_diganti", 409);
    await writeAudit(s.nim, "rec_tubes_file_hapus", { team: w.t.team.id, part: part.key });
    res.status(200).json({ ok: true });
}

/** A read link for one part: the team's own members and the Panitia (an Asisten session). */
export async function handleBacaFile(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const teamId = Number(req.query.team);
    const partKey = String(req.query.part ?? "");
    if (!Number.isInteger(teamId) || teamId <= 0 || !partKey) return void tolak(res, "data_salah", 400);
    const c = await muatKonteks(res);
    if (!c) return;
    if (s.role === "asisten") {
        const p = await muatPelaku(c.db, c.edisiId, s.nim);
        // Panitia read every group's files; who examines, mentors or is PJ of the evening those they are shown.
        if (!anggotaPanitia(p)) {
            const [[uji], pj, tims, kolam] = await Promise.all([
                c.db
                    .select({ id: recTeamExaminer.teamId })
                    .from(recTeamExaminer)
                    .where(and(eq(recTeamExaminer.teamId, teamId), eq(recTeamExaminer.asistenNim, s.nim))),
                muatPj(c.db, c.edisiId),
                muatTim(c.db, c.edisiId),
                muatKolam(c.db),
            ]);
            const [t, aku] = [tims.find((x) => x.team.id === teamId), kolam.find((x) => x.nim === s.nim)];
            if (!uji && !pj.includes(s.nim) && !(t && mentori(t, aku))) return void tolak(res, "tanpa_hak", 403);
        }
    } else {
        const k = await muatKandidat(c.db, c.edisiId, s.nim);
        const tims = await muatTim(c.db, c.edisiId);
        const mine = k ? milikKu(tims, k.id) : null;
        if (!mine || mine.team.id !== teamId) return void tolak(res, "tanpa_hak", 403);
    }
    const [f] = await c.db
        .select({ f: recTubesFile, edition: recTeam.editionId })
        .from(recTubesFile)
        .innerJoin(recTeam, eq(recTeam.id, recTubesFile.teamId))
        .where(and(eq(recTubesFile.teamId, teamId), eq(recTubesFile.part, partKey)));
    if (!f || f.edition !== c.edisiId) return void tolak(res, "tidak_ada", 404);
    if (f.f.kind === "link" && f.f.url)
        return void res.status(200).json({
            ok: true,
            url: f.f.url,
            kind: "link",
            name: f.f.name,
            mime: null,
        } satisfies TubesFileLink);
    if (!f.f.key) return void tolak(res, "tidak_ada", 404);
    if (!simpanSiap()) return void tolak(res, "belum_diatur", 503);
    const ext = f.f.name.slice(f.f.name.lastIndexOf(".") + 1).toLowerCase();
    const mime = (TP_MIME as Record<string, string>)[ext] ?? TP_MIME.bin;
    try {
        const url = await urlBaca({ kunci: f.f.key, nama: f.f.name, mime, unduh: true });
        res.status(200).json({ ok: true, url, kind: "file", name: f.f.name, mime } satisfies TubesFileLink);
    } catch (e) {
        if (e instanceof SimpanGalat) return void tolak(res, "belum_diatur", 503);
        throw e;
    }
}
