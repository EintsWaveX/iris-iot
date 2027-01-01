/**
 * Tubes, the evening of the Presentasi: who examines which group, the lock on that plotting, who came, and what each group
 * builds. A group is examined by the Asisten named for it, not by those of a table, so nothing here follows the leader or
 * the order.
 *
 * Rights: the examiners, the PJ and the lock follow `plotPengawas`. Attendance is noted by the group's examiners, the PJ of
 * the evening, the control seats and whoever holds `attendance`; the description and the questions by its examiners, its mentor and `plotting`. The
 * questions never reach a CaAs, and nobody reads another examiner's sheet here.
 */
import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";
import type { SessionPayload } from "../../src/lib/auth.js";
import { writeAudit } from "../../src/lib/auth.js";
import {
    recSlot,
    recSlotExaminer,
    recTeam,
    recTeamExaminer,
    recTeamMember,
    recTeamSheet,
    recTubesState,
    recTubesTopic,
} from "../../src/lib/schema.js";
import { canon } from "../../src/lib/recruitment/bank-rules.js";
import { bebas } from "../../src/lib/recruitment/bebas.js";
import { tanggalWib } from "../../src/lib/recruitment/gates.js";
import { eventStart, presentasiEvent } from "../../src/lib/recruitment/tubes.js";
import type { TubesGiliran, TubesGiliranJawab } from "../../src/lib/recruitment/tubes-api.js";
import { cekDeskripsi, cekTanya, HADIR, TANYA_GRUP_MAX } from "../../src/lib/recruitment/tubes-nilai.js";
import type { ApiRequest, ApiResponse } from "./http.js";
import { jsonBody, tolak } from "./http.js";
import { muatKolam } from "./recruitment-data.js";
import { anggotaPanitia, muatPelaku, wajibHak } from "./recruitment-rights.js";
import { bolehNilai, tahapTerkirim } from "./recruitment-s4.js";
import { muatFile, muatKonteks, muatState, type H } from "./recruitment-s7.js";
import { dataSalah, jawabTolak, muatPlot, nomor, tidakAda, Tolak, tulis } from "./recruitment-s7-panel.js";
import { joined, mentori, muatPj, muatTim, namaTim, type Tim } from "./recruitment-tim.js";

const PENGUJI_MAX = 6;

type Pelaku = Awaited<ReturnType<typeof muatPelaku>>;
type Asisten = Awaited<ReturnType<typeof muatKolam>>[number];

/** What this Asisten may do with one group. */
function hakGrup(p: Pelaku, t: Tim, penguji: readonly string[], aku: Asisten | undefined, pj: readonly string[]) {
    const periksa = !!aku && penguji.includes(aku.nim);
    const mentor = mentori(t, aku);
    const jaga = !!aku && pj.includes(aku.nim);
    return {
        periksa,
        baca: periksa || mentor || jaga || anggotaPanitia(p),
        catat: periksa || jaga || bolehNilai(p) || !!p?.hak.attendance,
        tulis: periksa || mentor || !!p?.hak.plotting,
    };
}

async function handleGiliran(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const c = await muatKonteks(res);
    if (!c) return;
    const [p, tims, kolam, topik, terkirim, pj] = await Promise.all([
        muatPelaku(c.db, c.edisiId, s.nim),
        muatTim(c.db, c.edisiId),
        muatKolam(c.db),
        c.db.select().from(recTubesTopic).where(eq(recTubesTopic.editionId, c.edisiId)),
        tahapTerkirim(c.db, c.edisiId, "tubes"),
        muatPj(c.db, c.edisiId),
    ]);
    const plot = await muatPlot(c, tims);
    const orang = new Map(kolam.map((a) => [a.nim, a]));
    const siapa = (nim: string) => orang.get(nim) ?? { nim, kode: nim, nama: nim };
    const milik = tims.flatMap((t) => {
        const g = plot.grup.get(t.team.id)!;
        const hak = hakGrup(p, t, g.penguji, orang.get(s.nim), pj);
        return hak.baca && joined(t).length ? [{ t, g, hak }] : [];
    });
    const ids = milik.map((x) => x.t.team.id);
    const files = await muatFile(c.db, ids);
    const lembar = ids.length
        ? await c.db
              .select({ id: recTeamSheet.teamId, sentAt: recTeamSheet.sentAt })
              .from(recTeamSheet)
              .where(and(inArray(recTeamSheet.teamId, ids), eq(recTeamSheet.graderNim, s.nim)))
        : [];
    const jam = (g: (typeof milik)[number]["g"]) => g.giliran?.[0].getTime() ?? Infinity;
    milik.sort((a, b) =>
        jam(a.g) === jam(b.g)
            ? (a.g.meja?.slotId ?? 0) - (b.g.meja?.slotId ?? 0) || a.t.team.id - b.t.team.id
            : jam(a.g) - jam(b.g),
    );
    const pres = presentasiEvent(c.events);
    res.status(200).json({
        ok: true,
        panitia: anggotaPanitia(p),
        plot: plot.kunci && {
            at: plot.kunci.at.toISOString(),
            by: orang.get(plot.kunci.by)?.kode ?? plot.kunci.by,
        },
        terkirim,
        place: pres?.place ?? "",
        parts: c.setting.parts,
        minutes: plot.aturan.minutes,
        presentasiAt: pres ? eventStart(pres).toISOString() : null,
        pj: pj.map(siapa),
        groups: milik.map(({ t, g, hak }): TubesGiliran => {
            // The wheel shows a topic by setting drawnAt: until then nobody outside the board knows it.
            const tp = t.team.drawnAt ? topik.find((x) => x.id === t.team.topicId) : undefined;
            const sheet = lembar.find((x) => x.id === t.team.id);
            return {
                id: t.team.id,
                name: namaTim(t),
                mentor: t.team.mentor,
                topic: tp ? { title: tp.title, brief: tp.brief } : null,
                penguji: g.penguji.map(siapa),
                table: g.meja?.room ?? null,
                giliran: g.giliran && [g.giliran[0].toISOString(), g.giliran[1].toISOString()],
                anggota: joined(t).map((m) => ({
                    candidateId: m.id,
                    nim: m.nim,
                    nama: m.nama,
                    leader: m.id === t.team.leaderId,
                    hadir: plot.hadir(m),
                })),
                files: files
                    .filter((f) => f.teamId === t.team.id)
                    .map((f) => ({
                        part: f.part,
                        kind: f.kind,
                        name: f.name,
                        size: f.size,
                        url: f.kind === "link" ? f.url : null,
                        at: f.at.toISOString(),
                        by: f.by,
                    })),
                deskripsi: t.team.deskripsi,
                tanya: t.team.tanya,
                periksa: hak.periksa,
                catat: hak.catat,
                tulis: hak.tulis,
                sheet: sheet ? { sent: !!sheet.sentAt } : null,
            };
        }),
    } satisfies TubesGiliranJawab);
}

const daftarNim = (v: unknown): string[] | null =>
    Array.isArray(v) && v.length <= PENGUJI_MAX && v.every((x) => typeof x === "string") && new Set(v).size === v.length
        ? (v as string[])
        : null;

/** Names the examiners of one group, in order. `dari` is what the page showed. */
async function handlePenguji(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const teamId = nomor(b.teamId);
    const [nims, dari] = [daftarNim(b.nims), daftarNim(b.dari)];
    if (!teamId || !nims || !dari) return void tolak(res, "data_salah", 400);
    const c = await muatKonteks(res);
    if (!c) return;
    if (!wajibHak(res, await muatPelaku(c.db, c.edisiId, s.nim), "plotPengawas")) return;
    const r = await tulis(c, async (tx) => {
        if ((await muatState(tx, c.edisiId))?.plotLockedAt) return new Tolak("terkunci");
        const t = (await muatTim(tx, c.edisiId)).find((x) => x.team.id === teamId);
        if (!t) return tidakAda();
        const kini = (await muatPlot({ ...c, db: tx }, [t])).grup.get(teamId)!.penguji;
        if (kini.join() !== dari.join()) return new Tolak("berubah");
        const boleh = new Set((await muatKolam(tx)).map((a) => a.nim));
        if (nims.some((n) => !boleh.has(n) && !kini.includes(n))) return new Tolak("bukan_asisten", 400);
        const lepas = kini.filter((n) => !nims.includes(n));
        // Scores that were sent count: whoever sent them stays until the sheet is emptied.
        if (lepas.length) {
            const ada = await tx
                .select({ nim: recTeamSheet.graderNim })
                .from(recTeamSheet)
                .where(
                    and(
                        eq(recTeamSheet.teamId, teamId),
                        inArray(recTeamSheet.graderNim, lepas),
                        isNotNull(recTeamSheet.sentAt),
                    ),
                );
            if (ada.length) return new Tolak("ada_nilai");
        }
        await tx.delete(recTeamExaminer).where(eq(recTeamExaminer.teamId, teamId));
        if (nims.length)
            await tx.insert(recTeamExaminer).values(nims.map((asistenNim, pos) => ({ teamId, asistenNim, pos })));
        return null;
    });
    if (r) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_tubes_penguji", { teamId, nims, dari });
    res.status(200).json({ ok: true });
}

/** Names the PJ of the evening. Not part of the plotting's lock: somebody can fall ill on the day itself. */
async function handlePj(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const [nims, dari] = [daftarNim(b.nims), daftarNim(b.dari)];
    if (!nims || !dari) return void tolak(res, "data_salah", 400);
    const c = await muatKonteks(res);
    if (!c) return;
    if (!wajibHak(res, await muatPelaku(c.db, c.edisiId, s.nim), "plotPengawas")) return;
    const r = await tulis(c, async (tx) => {
        const slots = await tx
            .select({ id: recSlot.id })
            .from(recSlot)
            .where(and(eq(recSlot.editionId, c.edisiId), eq(recSlot.stage, "tubes")))
            .orderBy(asc(recSlot.id));
        if (!slots.length) return tidakAda();
        const kini = await muatPj(tx, c.edisiId);
        if (kini.join() !== dari.join()) return new Tolak("berubah");
        const boleh = new Set((await muatKolam(tx)).map((a) => a.nim));
        if (nims.some((n) => !boleh.has(n) && !kini.includes(n))) return new Tolak("bukan_asisten", 400);
        await tx.delete(recSlotExaminer).where(
            and(
                inArray(
                    recSlotExaminer.slotId,
                    slots.map((x) => x.id),
                ),
                eq(recSlotExaminer.role, "pj_dalam"),
            ),
        );
        if (nims.length)
            await tx.insert(recSlotExaminer).values(
                nims.map((asistenNim, pos) => ({
                    slotId: slots[0].id,
                    asistenNim,
                    role: "pj_dalam",
                    pos,
                })),
            );
        return null;
    });
    if (r) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_tubes_pj", { nims, dari });
    res.status(200).json({ ok: true });
}

/** Makes the plotting final, or opens it again until the recap went on to the Cutting. */
async function handleKunciPlot(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const on = jsonBody(req).on;
    if (typeof on !== "boolean") return void tolak(res, "data_salah", 400, { field: "on" });
    const c = await muatKonteks(res);
    if (!c) return;
    if (!wajibHak(res, await muatPelaku(c.db, c.edisiId, s.nim), "plotPengawas")) return;
    const r = await tulis(c, async (tx) => {
        if (await tahapTerkirim(tx, c.edisiId, "tubes")) return new Tolak("tahap_terkirim");
        if (on) {
            const { masalah: list, grup } = await muatPlot({ ...c, db: tx }, await muatTim(tx, c.edisiId));
            if (list.length) return new Tolak("masalah", 409, { list });
            if (!grup.size) return tidakAda();
        }
        const v = { plotLockedAt: on ? new Date() : null, plotLockedBy: on ? s.nim : null };
        await tx
            .insert(recTubesState)
            .values({ editionId: c.edisiId, ...v })
            .onConflictDoUpdate({ target: recTubesState.editionId, set: v });
        return null;
    });
    if (r) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_tubes_kunci_plot", { on });
    res.status(200).json({ ok: true });
}

/** Notes whether a member came; null takes the note back, so the scan counts again. */
async function handleHadir(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const [teamId, id] = [nomor(b.teamId), nomor(b.id)];
    const kata = (v: unknown) => (v === null ? null : HADIR.find((h) => h === v));
    const [hadir, dari] = [kata(b.hadir), kata(b.dari)];
    if (!teamId || !id || hadir === undefined || dari === undefined) return void tolak(res, "data_salah", 400);
    const c = await muatKonteks(res);
    if (!c) return;
    const [p, kolam] = await Promise.all([muatPelaku(c.db, c.edisiId, s.nim), muatKolam(c.db)]);
    const pres = presentasiEvent(c.events);
    const r = await tulis(c, async (tx) => {
        const t = (await muatTim(tx, c.edisiId)).find((x) => x.team.id === teamId);
        if (!t) return tidakAda();
        const plot = await muatPlot({ ...c, db: tx }, [t]);
        const aku = kolam.find((a) => a.nim === s.nim);
        const pj = await muatPj(tx, c.edisiId);
        if (!hakGrup(p, t, plot.grup.get(teamId)!.penguji, aku, pj).catat) return new Tolak("tanpa_hak", 403);
        if (await tahapTerkirim(tx, c.edisiId, "tubes")) return new Tolak("tahap_terkirim");
        const m = joined(t).find((x) => x.id === id);
        if (!m) return tidakAda();
        // A leave can be known before the day; coming or staying away cannot.
        const belum = !pres || pres.startsOn > tanggalWib(c.now).tanggal;
        if (belum && !bebas() && (hadir === "hadir" || hadir === "alpa")) return new Tolak("belum_buka");
        if (plot.hadir(m) !== dari) return new Tolak("berubah");
        await tx
            .update(recTeamMember)
            .set({ hadir })
            .where(and(eq(recTeamMember.teamId, teamId), eq(recTeamMember.candidateId, id)));
        return null;
    });
    if (r) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_tubes_hadir", { teamId, id, hadir, dari });
    res.status(200).json({ ok: true });
}

/** Writes the description of a group, or the questions about it. `dari` is what the page opened. */
async function handleDesk(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const teamId = nomor(b.teamId);
    const bagian = b.bagian === "deskripsi" || b.bagian === "tanya" ? b.bagian : null;
    const isi = bagian === "tanya" ? cekTanya(b.isi, TANYA_GRUP_MAX) : cekDeskripsi(b.isi);
    if (!teamId || !bagian) return void tolak(res, "data_salah", 400);
    if (!isi) return void jawabTolak(res, dataSalah("isi"));
    const c = await muatKonteks(res);
    if (!c) return;
    const [p, kolam] = await Promise.all([muatPelaku(c.db, c.edisiId, s.nim), muatKolam(c.db)]);
    const r = await tulis(c, async (tx) => {
        const t = (await muatTim(tx, c.edisiId)).find((x) => x.team.id === teamId);
        if (!t) return tidakAda();
        const penguji = (await muatPlot({ ...c, db: tx }, [t])).grup.get(teamId)!.penguji;
        const aku = kolam.find((a) => a.nim === s.nim);
        if (!hakGrup(p, t, penguji, aku, []).tulis) return new Tolak("tanpa_hak", 403);
        if (canon(t.team[bagian]) !== canon(b.dari ?? null)) return new Tolak("berubah");
        await tx
            .update(recTeam)
            .set({ [bagian]: isi })
            .where(eq(recTeam.id, teamId));
        return null;
    });
    if (r) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_tubes_desk", { teamId, bagian });
    res.status(200).json({ ok: true });
}

export const PLOT_GET: Record<string, H> = {
    "tubes-giliran": handleGiliran,
};
export const PLOT_POST: Record<string, H> = {
    "tubes-penguji": handlePenguji,
    "tubes-pj": handlePj,
    "tubes-plot-lock": handleKunciPlot,
    "tubes-hadir": handleHadir,
    "tubes-desk": handleDesk,
};
