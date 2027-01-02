/**
 * The live edition as a visitor, a candidate or an Asisten sees it.
 *
 * GET  banner    the Home banner, one shape per viewer (a signed out visitor gets dates only)
 * GET  edition   the live edition, the viewer's kind and rights
 * GET  calendar  the events this viewer may see
 */
// ===== Imports =====

import { and, count, eq, sql } from "drizzle-orm";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { susunBanner, type BannerViewer } from "../../../src/lib/recruitment/banner.js";
import { visibleEvents } from "../../../src/lib/recruitment/gates.js";
import { bolehUbah } from "../../../src/lib/recruitment/settings.js";
import {
    STAGES,
    type CandidateStatus,
    type CommitteeDivision,
    type EditionInfo,
    type RecEvent,
    type StageKey,
    type Viewer,
    type ViewerKind,
} from "../../../src/lib/recruitment/types.js";
import { recCandidate, recSlotChange, recStageResult } from "../../../src/lib/schema.js";
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { currentSession } from "../shared/session.js";
import { sesiOprec } from "./accounts.js";
import { acaraPjLuar } from "./attendance-qr.js";
import {
    adaEdisiDraft,
    muatAmplop,
    muatEdisiHidup,
    muatEvents,
    muatEventSendiri,
    muatKandidat,
    muatStanding,
    muatWaktuGagal,
    wajibEdisi,
} from "./data.js";
import { bolehSembunyikan, oprecTersembunyi } from "./hidden.js";
import { konteksLatihan } from "./practice.js";
import { anggotaPanitia, muatPelaku, type PelakuServer } from "./rights.js";
import { bacaSetting } from "./settings.js";

// ===== Constants =====

const LABEL_DIVISI: Record<CommitteeDivision, string> = {
    ketua: "Ketua",
    wakil: "Wakil",
    acara: "Acara",
    akademik: "Akademik",
    logistik: "Logistik",
    admin: "Admin",
    pdd: "PDD",
};

// ===== Helpers =====

/**
 * Who is asking and how the calendar sees them. An Asisten by their site
 * session; a candidate only by their oprec account (`o`): a practicum
 * Praktikan session alone is a visitor here.
 */
async function kenali(
    db: Db,
    edisi: EditionInfo,
    s: SessionPayload | null,
    o: SessionPayload | null,
): Promise<{ kind: ViewerKind; pelaku: PelakuServer | null; viewer: Viewer }> {
    if (s?.role !== "asisten") {
        if (!o) return { kind: "visitor", pelaku: null, viewer: { kind: "visitor" } };
        const k = await muatKandidat(db, edisi.id, o.nim);
        const kind: ViewerKind = k ? "candidate" : "praktikan";
        return { kind, pelaku: null, viewer: { kind } };
    }
    const pelaku = await muatPelaku(db, edisi.id, s.nim);
    const panitia = anggotaPanitia(pelaku);
    return {
        kind: panitia ? "panitia" : "asisten",
        pelaku,
        viewer: { kind: panitia ? "panitia" : "asisten", full: !!pelaku?.penuh },
    };
}

/** Open slot change requests of an edition (the Plotting badge in the navbar). */
async function mintaTerbuka(db: Db, editionId: number) {
    const [r] = await db
        .select({ n: count() })
        .from(recSlotChange)
        .innerJoin(recCandidate, eq(recCandidate.id, recSlotChange.candidateId))
        .where(and(eq(recCandidate.editionId, editionId), eq(recSlotChange.status, "open")));
    return r?.n ?? 0;
}

/** The stages whose results are locked, and those already announced (the rail of the Panitia's panel). */
async function kunciTahap(db: Db, editionId: number) {
    const rows = await db
        .select({
            stage: recStageResult.stage,
            umum: sql<boolean>`bool_or(${recStageResult.revealAt} <= ${new Date().toISOString()}::timestamptz)`,
        })
        .from(recStageResult)
        .innerJoin(recCandidate, eq(recCandidate.id, recStageResult.candidateId))
        .where(and(eq(recCandidate.editionId, editionId), eq(recStageResult.locked, true)))
        .groupBy(recStageResult.stage);
    return Object.fromEntries(rows.map((r) => [r.stage, r.umum ? "umum" : "kunci"]));
}

/**
 * The last stage, as an index into STAGES, whose dates this viewer may see.
 * Nobody signed in as a candidate (a visitor, a withdrawn CaAs) sees Berkas,
 * where registration lives. A cut CaAs sees up to the stage they reached.
 */
export function fogLimit(c: { status: CandidateStatus; stage: StageKey } | null): number {
    if (!c || c.status === "withdrawn") return 0;
    const i = STAGES.indexOf(c.stage);
    return i;
}

/** Events past the limit are dropped, except the ones this CaAs was plotted into. */
export function fogEvents<T extends Pick<RecEvent, "id" | "stage">>(
    events: readonly T[],
    limit: number,
    ownEventIds: readonly number[] = [],
): T[] {
    return events.filter((e) => !e.stage || STAGES.indexOf(e.stage) <= limit || ownEventIds.includes(e.id));
}

// ===== Handlers =====

/* ================================================================== GET */

export async function handleBanner(req: ApiRequest, res: ApiResponse) {
    const db = getDb();
    const s = currentSession(req);
    const now = new Date();
    const edisi = await muatEdisiHidup(db);
    if (!edisi) {
        return void res.status(200).json(
            susunBanner({
                edition: null,
                segera: await adaEdisiDraft(db),
                events: [],
                now,
                viewer: { kind: "visitor" },
            }),
        );
    }
    const events = await muatEvents(db, edisi.id);
    let viewer: BannerViewer = { kind: "visitor" };
    let berikutnya: string | null = null;
    const o = s?.role === "asisten" ? null : await sesiOprec(req, db);
    if (o) {
        const k = await muatKandidat(db, edisi.id, o.nim);
        // Their own page never spoils a sealed result: only opened ones count here.
        const lihat = k ? await muatStanding(db, events, k, now, true) : null;
        const amplop = k ? await muatAmplop(db, k.id, now) : null;
        berikutnya = amplop?.pending[0]?.revealAt ?? null;
        viewer = {
            kind: "praktikan",
            candidate: k
                ? {
                      status: lihat!.status,
                      stage: lihat!.stage,
                      cutAt: lihat!.status === "out" ? await muatWaktuGagal(db, k.id, now) : null,
                      ownEventIds: await muatEventSendiri(db, k.id, lihat!),
                      envelope: !!amplop?.envelopes.some((a) => !a.opened),
                  }
                : null,
        };
    } else if (s?.role === "asisten") {
        const p = await muatPelaku(db, edisi.id, s.nim);
        viewer = {
            kind: "asisten",
            panitia: anggotaPanitia(p),
            seat: p?.kursi ? LABEL_DIVISI[p.kursi.division] : null,
        };
    }
    const banner = susunBanner({
        edition: { title: edisi.title, status: "live" },
        segera: false,
        events,
        now,
        viewer,
    });
    // The banner refetches the moment the next locked reveal comes (it counts from this clock).
    res.status(200).json(
        banner.kind === "candidate" ? { ...banner, nextReveal: berikutnya, now: now.toISOString() } : banner,
    );
}

export async function handleEdisi(req: ApiRequest, res: ApiResponse) {
    const db = getDb();
    const s = currentSession(req);
    const o = s?.role === "asisten" ? null : await sesiOprec(req, db);
    const edisi = await muatEdisiHidup(db);
    if (!edisi) {
        return void res.status(200).json({
            ok: true,
            edition: null,
            viewer: s?.role === "asisten" ? "asisten" : o ? "praktikan" : "visitor",
            rights: null,
            seat: null,
        });
    }
    const { kind, pelaku } = await kenali(db, edisi, s, o);
    const bolehTambah = !!pelaku && (pelaku.penuh || pelaku.hak.documents);
    const kodeCaas = await bacaSetting(db, "kodeCaas");
    const { formulir, grupLine, dari, sampai, target } = await bacaSetting(db, "pendaftaran");
    // Codes given before the number of digits went down still need their boxes.
    const [terpanjang] = await db
        .select({ n: sql<number>`coalesce(max(length(${recCandidate.kode})), 0)::int` })
        .from(recCandidate)
        .where(eq(recCandidate.editionId, edisi.id));
    res.status(200).json({
        ok: true,
        edition: edisi,
        viewer: kind,
        rights: pelaku && anggotaPanitia(pelaku) ? pelaku.hak : null,
        seat: pelaku?.kursi ?? null,
        // An outside PJ of a shift may open that shift's QR screen without the attendance right.
        ...(pelaku &&
            !pelaku.hak.attendance && {
                qrShift: (await acaraPjLuar(db, edisi.id, pelaku.orang.nim)).size > 0,
            }),
        ...(konteksLatihan() && { latihan: konteksLatihan()!.mode }),
        // The Plotting count in the navbar: slot change requests nobody has decided yet.
        ...(pelaku &&
            anggotaPanitia(pelaku) &&
            pelaku.hak.plotting && {
                plotRequests: await mintaTerbuka(db, edisi.id),
            }),
        ...(pelaku && anggotaPanitia(pelaku) && { kunci: await kunciTahap(db, edisi.id) }),
        // The documents asked for (Atur Berkas): the candidate page and the Panitia read the same list.
        docs: await bacaSetting(db, "docs"),
        kodeCaas: {
            digit: Math.max(kodeCaas.digit, (terpanjang?.n ?? 0) - 1),
            jurusan: kodeCaas.jurusan.map((j) => ({ huruf: j.huruf, nama: j.nama })),
        },
        daftar: { formulir, grupLine },
        ...(pelaku?.hak.candidates && { target }),
        // Only an Asisten gets this far while it is on (the router answers everyone else).
        ...(s?.role === "asisten" && {
            hidden: await oprecTersembunyi(db),
            canHide: bolehSembunyikan(pelaku),
            canAdd: bolehTambah,
            ...(bolehTambah && {
                canDocs: bolehUbah("docs", pelaku!),
                angkatan: { dari, sampai },
                jurusan: kodeCaas.jurusan.map((k) => ({ prodi: k.prodi, nama: k.nama })),
            }),
        }),
    });
}

export async function handleKalender(req: ApiRequest, res: ApiResponse, s: SessionPayload | null) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const o = s?.role === "asisten" ? null : await sesiOprec(req, db);
    const { viewer } = await kenali(db, edisi, s, o);
    const events = await muatEvents(db, edisi.id);
    let tampil: RecEvent[];
    // The fog: a CaAs (or a visitor) gets the dates up to the next stage, never the rest.
    if (viewer.kind === "visitor" || viewer.kind === "praktikan" || viewer.kind === "candidate") {
        const k = o ? await muatKandidat(db, edisi.id, o.nim) : null;
        const lihat = k ? await muatStanding(db, events, k, new Date(), true) : null;
        const sendiri = k ? await muatEventSendiri(db, k.id, lihat!) : [];
        tampil = fogEvents(visibleEvents(events, { ...viewer, ownEventIds: sendiri }), fogLimit(lihat), sendiri);
    } else tampil = visibleEvents(events, viewer);
    res.status(200).json({
        ok: true,
        edition: edisi,
        events: tampil,
        now: new Date().toISOString(),
    });
}
