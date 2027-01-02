/**
 * Tubes, the Panitia's side: the board, and the table of its actions. The CaAs's side is tubes.ts; who examines a group is
 * tubes-plotting.ts.
 *
 * Rights: topics and the roulette follow `bank` (Ketua, Akademik), teams and the order follow `plotting` (Ketua, Akademik,
 * Admin), the override is the Ketua's (`cuttingLock`). Anyone on the committee reads the board.
 */
// ===== Imports =====

import type { SessionPayload } from "../../../src/lib/auth.js";
import type { TubesBoard, TubesBoardTeam } from "../../../src/lib/recruitment/tubes/api.js";
import { presentasiEvent, submissionStatus, teamSizeProblem } from "../../../src/lib/recruitment/tubes/tubes.js";
import { tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatKolam } from "./data.js";
import { bolehNilai } from "./interview-common.js";
import { konteksLatihan } from "./practice-context.js";
import { anggotaPanitia, muatPelaku } from "./rights.js";
import { muatPlot, waktuMeja } from "./tubes-common.js";
import { handleKunciTim, handleTimAdmin, handleTimOtomatis } from "./tubes-groups.js";
import {
    handleMejaBuat,
    handleOverride,
    handleOverrideHapus,
    handleUrutanAtur,
    handleUrutanBagi,
} from "./tubes-order.js";
import { joined, muatKelayakan, muatPj, muatTim, namaTim } from "./tubes-teams.js";
import {
    handleRoulette,
    handleRouletteReveal,
    handleTopikAtur,
    handleTopikHapus,
    handleTopikSimpan,
    handleUndi,
    handleUndiUlang,
    muatTopik,
} from "./tubes-topics.js";
import { fileView, handleBacaFile, muatFile, muatKonteks, overrideDari, waktu } from "./tubes.js";
import { type Handler } from "../shared/actions.js";

// ===== Constants =====

export const S7_GET: Record<string, Handler> = {
    "tubes-board": handleBoard,
};

export const S7_BERSAMA_GET: Record<string, Handler> = {
    "tubes-file": handleBacaFile,
};

export const S7_POST: Record<string, Handler> = {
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

// ===== Handlers =====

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
            files: berkas.map(fileView),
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
