/**
 * Tubes, the Panitia's side (Open Recruitment R5): the board, building and
 * locking the groups (each with its own size), topics and the double roulette
 * (the group, then its topic), the Ketua's override and the Presentasi order.
 * The CaAs's side is recruitment-s7.ts.
 *
 * Rights (no new ones): topics and the roulette follow `bank` (Ketua, Akademik),
 * teams and the order follow `plotting` (Ketua, Akademik, Admin), the
 * override is the Ketua's (`cuttingLock`). Anyone on the committee reads the
 * board. Who examines a group is in recruitment-tubes-plot.ts.
 */
import { and, asc, eq, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import type { SessionPayload } from "../../src/lib/auth.js";
import { writeAudit } from "../../src/lib/auth.js";
import {
    recAttendance,
    recSlot,
    recSlotAssignment,
    recTeam,
    recTeamExaminer,
    recTeamMember,
    recTeamSheet,
    recTubesState,
    recTubesTopic,
} from "../../src/lib/schema.js";
import {
    dealTeams,
    drawTopic,
    eventStart,
    groupLeftovers,
    presentasiEvent,
    submissionStatus,
    teamSizeProblem,
} from "../../src/lib/recruitment/tubes.js";
import { jamGiliran, masalahPlot, type Hadir } from "../../src/lib/recruitment/tubes-nilai.js";
import type { TubesBoard, TubesBoardTable, TubesBoardTeam, TubesGalat } from "../../src/lib/recruitment/tubes-api.js";
import type { RecError, RecEvent } from "../../src/lib/recruitment/types.js";
import type { ApiRequest, ApiResponse } from "./http.js";
import { jsonBody, tolak } from "./http.js";
import { muatKolam, type Db } from "./recruitment-data.js";
import { bebas } from "../../src/lib/recruitment/bebas.js";
import { konteksLatihan } from "./recruitment-latihan-ctx.js";
import { lepasTimLama } from "./recruitment-latihan-contoh.js";
import { muatPelaku, wajibHak, anggotaPanitia } from "./recruitment-rights.js";
import { isObj } from "../../src/lib/guards.js";
import { antreTahap, bolehNilai, tahapTerkirim } from "./recruitment-s4.js";
import { bacaSetting } from "./recruitment-settings.js";
import { joined, muatKelayakan, muatPj, muatTim, namaTim, type Tim } from "./recruitment-tim.js";
import {
    handleBacaFile,
    muatFile,
    muatKonteks,
    muatState,
    overrideDari,
    waktu,
    type H,
    type Konteks,
} from "./recruitment-s7.js";

export const nomor = (v: unknown): number | null => {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : null;
};

/** A group size Panitia set: 1 to 8, or null to follow the Akademik's range; undefined when it is not a size. */
const ukuran = (v: unknown): number | null | undefined =>
    v === undefined || v === null
        ? null
        : typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 8
          ? v
          : undefined;

const teks = (v: unknown, max: number): string | null =>
    typeof v === "string" && v.trim().length > 0 && v.trim().length <= max ? v.trim() : null;

/** The Presentasi tables: the slots of stage tubes (the presentation event's), each with its teams in order. */
async function muatMeja(
    c: Konteks,
    tims: readonly Tim[],
): Promise<(Omit<TubesBoardTable, "lewat"> & { ids: number[] })[]> {
    const slots = await c.db
        .select()
        .from(recSlot)
        .where(and(eq(recSlot.editionId, c.edisiId), eq(recSlot.stage, "tubes")))
        .orderBy(asc(recSlot.id));
    if (!slots.length) return [];
    const asg = await c.db
        .select()
        .from(recSlotAssignment)
        .where(
            and(
                inArray(
                    recSlotAssignment.slotId,
                    slots.map((s) => s.id),
                ),
                eq(recSlotAssignment.stage, "tubes"),
            ),
        )
        .orderBy(asc(recSlotAssignment.id));
    const timDariPemimpin = new Map(tims.map((t) => [t.team.leaderId, t.team.id]));
    return slots.map((s) => {
        const ids = asg
            .filter((a) => a.slotId === s.id)
            .map((a) => timDariPemimpin.get(a.candidateId))
            .filter((x): x is number => x !== undefined);
        return {
            slotId: s.id,
            room: s.room,
            startsAt: s.startsAt.toISOString(),
            endsAt: s.endsAt.toISOString(),
            capacity: s.capacity,
            teamIds: ids,
            ids,
        };
    });
}

/** The hours of the Presentasi, and how many turns of a table fit in them. */
async function waktuMeja(db: Db, pres: Omit<RecEvent, "id" | "sort" | "versi">) {
    const { minutes, jeda } = await bacaSetting(db, "tubesNilai");
    const mulai = eventStart(pres);
    const akhir = new Date(`${pres.startsOn}T${pres.dayEnd ?? "21:00"}:00+07:00`);
    const menit = (akhir.getTime() - mulai.getTime()) / 60_000;
    const giliran = Math.max(1, Math.floor((menit + jeda) / (minutes + jeda)));
    return {
        giliran,
        mulai,
        akhir: new Date(mulai.getTime() + (giliran * (minutes + jeda) - jeda) * 60_000),
    };
}

/** The Presentasi moved in the Kalender: its tables, and so every turn, move along. */
export async function geserMeja(db: Db, edisiId: number, pres: Parameters<typeof waktuMeja>[1]) {
    const { giliran, mulai, akhir } = await waktuMeja(db, pres);
    await db
        .update(recSlot)
        .set({ startsAt: mulai, endsAt: akhir, capacity: giliran })
        .where(and(eq(recSlot.editionId, edisiId), eq(recSlot.stage, "tubes")));
}

/** Every write on groups, topics and the order: one after the other, each on what is there by then. */
export const tulis = <X>(c: Konteks, f: (tx: Db) => Promise<X>): Promise<X> =>
    c.db.transaction(async (tx) => {
        await antreTahap(tx, c.edisiId, "tubes");
        return f(tx as unknown as Db);
    });

/** Why a write was refused; `tolakan` answers it. */
export class Tolak {
    constructor(
        readonly kode: RecError | TubesGalat,
        readonly status = 409,
        readonly extra: Record<string, unknown> = {},
    ) {}
}
export const tidakAda = () => new Tolak("tidak_ada", 404);
export const dataSalah = (field: string) => new Tolak("data_salah", 400, { field });
export const jawabTolak = (res: ApiResponse, t: Tolak) => tolak(res, t.kode, t.status, t.extra);

/** Everything about the evening: whose turn is when, who examines whom, who came, and what is still wrong with it. */
export async function muatPlot(c: Konteks, tims: readonly Tim[]) {
    const pres = presentasiEvent(c.events);
    const [meja, aturan, penguji, scan, state] = await Promise.all([
        muatMeja(c, tims),
        bacaSetting(c.db, "tubesNilai"),
        tims.length
            ? c.db
                  .select()
                  .from(recTeamExaminer)
                  .where(
                      inArray(
                          recTeamExaminer.teamId,
                          tims.map((t) => t.team.id),
                      ),
                  )
                  .orderBy(asc(recTeamExaminer.pos))
            : [],
        pres
            ? c.db
                  .select({ id: recAttendance.candidateId })
                  .from(recAttendance)
                  .where(and(eq(recAttendance.eventId, pres.id), ne(recAttendance.via, "uji")))
            : [],
        muatState(c.db, c.edisiId),
    ]);
    const datang = new Set(scan.map((x) => x.id));
    const grup = new Map(
        tims.map((t) => {
            const m = meja.find((x) => x.teamIds.includes(t.team.id));
            const pos = m ? m.teamIds.indexOf(t.team.id) : 0;
            return [
                t.team.id,
                {
                    penguji: penguji.filter((x) => x.teamId === t.team.id).map((x) => x.asistenNim),
                    meja: m ? { slotId: m.slotId, pos, room: m.room } : null,
                    giliran: m ? jamGiliran(new Date(m.startsAt), pos, aturan) : null,
                },
            ] as const;
        }),
    );
    return {
        meja,
        aturan,
        grup,
        hadir: (m: { id: number; hadir: Hadir | null }): Hadir | null => m.hadir ?? (datang.has(m.id) ? "hadir" : null),
        kunci: state?.plotLockedAt ? { at: state.plotLockedAt, by: state.plotLockedBy ?? "" } : null,
        masalah: masalahPlot(
            tims.filter((t) => joined(t).length).map((t) => ({ id: t.team.id, ...grup.get(t.team.id)! })),
            aturan.penguji,
        ),
    };
}

/** The order and the examiners stand still once the plotting is locked. */
const plotTerkunci = async (tx: Db, edisiId: number) =>
    (await muatState(tx, edisiId))?.plotLockedAt ? new Tolak("terkunci") : null;

async function handleBoard(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const c = await muatKonteks(res);
    if (!c) return;
    const p = await muatPelaku(c.db, c.edisiId, s.nim);
    if (!anggotaPanitia(p)) return void tolak(res, "tanpa_hak", 403);
    const [layak, tims, topik, asisten, pj] = await Promise.all([
        muatKelayakan(c.db, c.edisiId, c.events, c.now),
        muatTim(c.db, c.edisiId),
        muatTopik(c.db, c.edisiId),
        muatKolam(c.db),
        muatPj(c.db, c.edisiId),
    ]);
    const files = await muatFile(
        c.db,
        tims.map((t) => t.team.id),
    );
    const plot = await muatPlot(c, tims);
    const kode = new Map(asisten.map((a) => [a.nim, a.kode]));
    const teamsBoard: TubesBoardTeam[] = tims.map((t) => {
        const berkas = files.filter((f) => f.teamId === t.team.id);
        const ov = overrideDari(t);
        const { meja, giliran, penguji } = plot.grup.get(t.team.id)!;
        const times = waktu(c, ov ? { until: ov.until ? new Date(ov.until) : null } : null);
        return {
            id: t.team.id,
            name: namaTim(t),
            mentor: t.team.mentor,
            members: joined(t).map((m) => ({
                candidateId: m.id,
                nim: m.nim,
                nama: m.nama,
                leader: m.id === t.team.leaderId,
                hadir: plot.hadir(m),
            })),
            size: joined(t).length,
            target: t.team.size,
            problem: teamSizeProblem(joined(t).length, c.setting, t.team.size),
            topicId: t.team.topicId,
            drawn: !!t.team.drawnAt,
            files: berkas.map((f) => ({
                part: f.part,
                kind: f.kind,
                name: f.name,
                size: f.size,
                url: f.kind === "link" ? f.url : null,
                at: f.at.toISOString(),
                by: f.by,
            })),
            status: submissionStatus(new Set(berkas.map((f) => f.part)), c.setting, times.submit, !!ov),
            override: ov && { ...ov, by: kode.get(ov.by) ?? ov.by },
            table: meja && { slotId: meja.slotId, pos: meja.pos },
            giliran: giliran && [giliran[0].toISOString(), giliran[1].toISOString()],
            penguji,
        };
    });
    const dalamTim = new Map<number, number>();
    for (const t of tims) for (const m of joined(t)) dalamTim.set(m.id, t.team.id);
    const pres = presentasiEvent(c.events);
    const muat = pres ? (await waktuMeja(c.db, pres)).giliran : 0;
    const body: TubesBoard = {
        ok: true,
        setting: c.setting,
        times: waktu(c, null),
        teamsLock: c.state?.teamsLock ?? null,
        rights: {
            topics: !!p?.hak.bank,
            teams: !!p?.hak.plotting,
            override: !!p?.hak.cuttingLock,
            config: !!p && (p.penuh || ["ketua", "akademik"].includes(p.kursi?.division ?? "")),
            order: !!p?.hak.plotting,
            penguji: !!p?.hak.plotPengawas,
            recap: bolehNilai(p),
        },
        candidates: layak.map((x) => ({
            id: x.id,
            nim: x.nim,
            nama: x.nama,
            kelas: x.kelas,
            teamId: dalamTim.get(x.id) ?? null,
        })),
        teams: teamsBoard,
        topics: topik.map((x) => ({
            id: x.id,
            title: x.title,
            brief: x.brief,
            cap: x.cap,
            used: tims.filter((t) => t.team.topicId === x.id).length,
        })),
        tables: plot.meja.map(({ ids: _ids, ...m }) => ({
            ...m,
            lewat: Math.max(0, m.teamIds.length - muat),
        })),
        asisten,
        pj,
        plot: plot.kunci && {
            at: plot.kunci.at.toISOString(),
            by: kode.get(plot.kunci.by) ?? plot.kunci.by,
        },
        masalah: plot.masalah,
        presentasiEventId: pres?.id ?? null,
        turnMinutes: plot.aturan.minutes,
        jeda: plot.aturan.jeda,
        practice: !!konteksLatihan(),
    };
    res.status(200).json(body);
}

/* ------------------------------------------------------------ teams */

async function wajibHakPlot(res: ApiResponse, s: SessionPayload) {
    const c = await muatKonteks(res);
    if (!c) return null;
    const p = await muatPelaku(c.db, c.edisiId, s.nim);
    if (!wajibHak(res, p, "plotting")) return null;
    return c;
}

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

async function handleTimAdmin(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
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
async function handleTimOtomatis(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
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
async function handleKunciTim(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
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

/* ------------------------------------------------------------ topics */

async function wajibHakTopik(res: ApiResponse, s: SessionPayload) {
    const c = await muatKonteks(res);
    if (!c) return null;
    const p = await muatPelaku(c.db, c.edisiId, s.nim);
    if (!wajibHak(res, p, "bank")) return null;
    return c;
}

async function handleTopikSimpan(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const title = teks(b.title, 80);
    const brief = teks(b.brief, 2000);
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

async function handleTopikHapus(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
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

async function handleTopikAtur(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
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

const muatTopik = (db: Db, edisiId: number) =>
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

/**
 * The double roulette, one spin: the server picks the group, then its topic (never the page). The topic stays
 * hidden from the members (drawnAt unset) until the reveal, so the wheels can finish before anyone sees it.
 * A pick that was never revealed (a closed tab) is handed back instead of re-rolled.
 */
async function handleRoulette(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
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
async function handleRouletteReveal(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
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
async function handleUndi(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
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

async function handleUndiUlang(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const c = await wajibHakTopik(res, s);
    if (!c) return;
    await tulis(c, (tx) =>
        tx.update(recTeam).set({ topicId: null, drawnAt: null }).where(eq(recTeam.editionId, c.edisiId)),
    );
    await writeAudit(s.nim, "rec_tubes_undi_ulang", {});
    res.status(200).json({ ok: true });
}

const waktuIso = (v: unknown): Date | null => {
    if (typeof v !== "string") return null;
    const d = new Date(v);
    return Number.isFinite(d.getTime()) ? d : null;
};

/* ------------------------------------------------------------ the Ketua's override */

async function handleOverride(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const teamId = nomor(b.teamId);
    const note = teks(b.note, 300);
    const until = b.until === undefined || b.until === null ? null : waktuIso(b.until);
    if (!teamId) return void tolak(res, "data_salah", 400, { field: "teamId" });
    // The note is required: why this team may still send.
    if (!note || note.length < 5) return void tolak(res, "data_salah", 400, { field: "note" });
    if (b.until !== undefined && b.until !== null && !until)
        return void tolak(res, "data_salah", 400, { field: "until" });
    const c = await muatKonteks(res);
    if (!c) return;
    const p = await muatPelaku(c.db, c.edisiId, s.nim);
    if (!wajibHak(res, p, "cuttingLock")) return;
    const r = await c.db
        .update(recTeam)
        .set({ overrideNote: note, overrideBy: s.nim, overrideUntil: until, overrideAt: new Date() })
        .where(and(eq(recTeam.id, teamId), eq(recTeam.editionId, c.edisiId)))
        .returning({ id: recTeam.id });
    if (!r.length) return void tolak(res, "tidak_ada", 404);
    await writeAudit(s.nim, "rec_tubes_izin", { teamId, until: until?.toISOString() ?? null, note });
    res.status(200).json({ ok: true });
}

async function handleOverrideHapus(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const teamId = nomor(jsonBody(req).teamId);
    if (!teamId) return void tolak(res, "data_salah", 400, { field: "teamId" });
    const c = await muatKonteks(res);
    if (!c) return;
    const p = await muatPelaku(c.db, c.edisiId, s.nim);
    if (!wajibHak(res, p, "cuttingLock")) return;
    await c.db
        .update(recTeam)
        .set({ overrideNote: null, overrideBy: null, overrideUntil: null, overrideAt: null })
        .where(and(eq(recTeam.id, teamId), eq(recTeam.editionId, c.edisiId)));
    await writeAudit(s.nim, "rec_tubes_izin_hapus", { teamId });
    res.status(200).json({ ok: true });
}

/* ------------------------------------------------------------ the Presentasi order */

const muatSlotMeja = (db: Db, edisiId: number) =>
    db
        .select()
        .from(recSlot)
        .where(and(eq(recSlot.editionId, edisiId), eq(recSlot.stage, "tubes")))
        .orderBy(asc(recSlot.id));

/** Seats groups at a table in this order, taking them away from any other. */
async function dudukkan(tx: Db, slotId: number, leaders: number[], nim: string) {
    await tx
        .delete(recSlotAssignment)
        .where(
            and(
                eq(recSlotAssignment.stage, "tubes"),
                or(
                    eq(recSlotAssignment.slotId, slotId),
                    leaders.length ? inArray(recSlotAssignment.candidateId, leaders) : undefined,
                ),
            ),
        );
    // One by one: the turn is the order of the ids.
    for (const candidateId of leaders)
        await tx.insert(recSlotAssignment).values({ slotId, candidateId, stage: "tubes", via: "panitia", by: nim });
}

/** Sets how many tables there are (slots of stage tubes) and their hours; what stands at the others stays. */
async function handleMejaBuat(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const n = Number(jsonBody(req).tables);
    if (!Number.isInteger(n) || n < 1 || n > 12) return void tolak(res, "data_salah", 400, { field: "tables" });
    const c = await wajibHakPlot(res, s);
    if (!c) return;
    const pres = presentasiEvent(c.events);
    if (!pres) return void tolak(res, "tidak_ada", 404);
    const { giliran, mulai, akhir } = await waktuMeja(c.db, pres);
    const isi = { eventId: pres.id, startsAt: mulai, endsAt: akhir, capacity: giliran };
    const r = await tulis(c, async (tx) => {
        const kunci = await plotTerkunci(tx, c.edisiId);
        if (kunci) return kunci;
        const ada = await muatSlotMeja(tx, c.edisiId);
        const lebih = ada.slice(n).map((x) => x.id);
        if (lebih.length) {
            const terisi = await tx
                .selectDistinct({ id: recSlotAssignment.slotId })
                .from(recSlotAssignment)
                .where(inArray(recSlotAssignment.slotId, lebih));
            if (terisi.length)
                return new Tolak("meja_terisi", 409, {
                    meja: ada.filter((x) => terisi.some((y) => y.id === x.id)).map((x) => x.room),
                });
            await tx.delete(recSlot).where(inArray(recSlot.id, lebih));
        }
        if (ada.length)
            await tx
                .update(recSlot)
                .set(isi)
                .where(and(eq(recSlot.editionId, c.edisiId), eq(recSlot.stage, "tubes")));
        for (let i = ada.length; i < n; i++)
            await tx.insert(recSlot).values({ ...isi, editionId: c.edisiId, stage: "tubes", room: `Meja ${i + 1}` });
        return null;
    });
    if (r) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_tubes_meja", { tables: n, turns: giliran });
    res.status(200).json({ ok: true, turns: giliran });
}

/** Deals every team (with a joined member) over the tables, replacing the order. */
async function handleUrutanBagi(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const c = await wajibHakPlot(res, s);
    if (!c) return;
    const r = await tulis(c, async (tx) => {
        const kunci = await plotTerkunci(tx, c.edisiId);
        if (kunci) return kunci;
        const slots = await muatSlotMeja(tx, c.edisiId);
        if (!slots.length) return tidakAda();
        const tims = (await muatTim(tx, c.edisiId)).filter((t) => joined(t).length > 0);
        const bagi = dealTeams(
            tims.map((t) => t.team.leaderId),
            slots.length,
            Math.random,
        );
        for (const [i, x] of slots.entries()) await dudukkan(tx, x.id, bagi[i], s.nim);
        return { teams: tims.length, tables: slots.length };
    });
    if (r instanceof Tolak) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_tubes_urutan_bagi", r);
    res.status(200).json({ ok: true });
}

/** Sets one table's order: the teams in turn. A team named here leaves any other table. `dari` is the order the page showed. */
async function handleUrutanAtur(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const slotId = nomor(b.slotId);
    const daftar = (v: unknown) => {
        const ids = Array.isArray(v) ? v.map(nomor) : [null];
        return ids.some((x) => !x) || new Set(ids).size !== ids.length ? null : (ids as number[]);
    };
    const [ids, dari] = [daftar(b.teamIds), daftar(b.dari)];
    if (!slotId || !ids || !dari) return void tolak(res, "data_salah", 400);
    const c = await wajibHakPlot(res, s);
    if (!c) return;
    const r = await tulis(c, async (tx) => {
        const kunci = await plotTerkunci(tx, c.edisiId);
        if (kunci) return kunci;
        const tims = await muatTim(tx, c.edisiId);
        const meja = (await muatMeja({ ...c, db: tx }, tims)).find((m) => m.slotId === slotId);
        const lead = ids.map((id) => tims.find((t) => t.team.id === id)?.team.leaderId);
        if (!meja || lead.some((x) => x === undefined)) return tidakAda();
        if (meja.teamIds.join() !== dari.join()) return new Tolak("berubah");
        await dudukkan(tx, slotId, lead as number[], s.nim);
        return null;
    });
    if (r) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_tubes_urutan", { slotId, teams: ids.length });
    res.status(200).json({ ok: true });
}

/* ------------------------------------------------------------ routes */

export const S7_GET: Record<string, H> = {
    "tubes-board": handleBoard,
};
export const S7_BERSAMA_GET: Record<string, H> = {
    "tubes-file": handleBacaFile,
};
export const S7_POST: Record<string, H> = {
    "tubes-team-admin": handleTimAdmin,
    "tubes-team-auto": handleTimOtomatis,
    "tubes-team-lock": handleKunciTim,
    "tubes-topic-save": handleTopikSimpan,
    "tubes-topic-delete": handleTopikHapus,
    "tubes-topic-set": handleTopikAtur,
    "tubes-roulette": handleRoulette,
    "tubes-roulette-reveal": handleRouletteReveal,
    "tubes-draw": handleUndi,
    "tubes-draw-reset": handleUndiUlang,
    "tubes-override": handleOverride,
    "tubes-override-clear": handleOverrideHapus,
    "tubes-tables-make": handleMejaBuat,
    "tubes-order-deal": handleUrutanBagi,
    "tubes-order-set": handleUrutanAtur,
};
